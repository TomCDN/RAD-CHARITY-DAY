import { classifyLine } from './serial-protocol.js';

export const RECENT_LOG_LIMIT = 12;

/**
 * Beheert de levenscyclus van de seriële poort en de interpretatie van de
 * inkomende regels. De poort wordt via een factory geopend zodat de sessie
 * zonder echte hardware getest kan worden.
 */
export class SerialSession {
  constructor({
    createPort,
    createParser,
    onStatus,
    onBroadcast,
    onLog,
    resetDelayMs = 1500,
    errorDelayMs = 6000
  }) {
    this.createPort = createPort;
    this.createParser = createParser;
    this.onStatus = onStatus;
    this.onBroadcast = onBroadcast;
    this.onLog = onLog;
    this.resetDelayMs = resetDelayMs;
    this.errorDelayMs = errorDelayMs;
    this.port = null;
    this.parser = null;
        this.silentTimer = null;
    this.log = [];
    this.foreignLineCount = 0;
    this.lastProtocolAt = 0;
    /*
     *  De bootloader van de ESP32 meldt zich met regels als
     *  "ets Jul 29 2019 ...". Die uitvoer betekent dat de chip opstart maar
     *  zijn programma niet start. Dat is belangrijk om te weten: dan is de
     *  firmware vastgelopen of niet correct geflasht.
     */
    this.bootloaderSeen = false;
    this.status = { status: 'disconnected', message: 'ESP32 niet verbonden', path: null };
  }

  get isOpen() {
    return Boolean(this.port?.isOpen);
  }

  open(serialPath) {
    if (this.port?.isOpen) this.port.close(() => {});

    this.log = [];
    this.foreignLineCount = 0;
    this.lastProtocolAt = 0;
    this.bootloaderSeen = false;
    this.setStatus('opening', `Poort ${serialPath} wordt geopend...`, serialPath);

    try {
      this.port = this.createPort(serialPath);
      this.parser = this.port.pipe(this.createParser());

      this.port.on('open', () => {
              this.setStatus('opening', `Poort ${serialPath} open, wachten op de ESP32...`, serialPath);
              /*
               *  Zonder dit blijven DTR en RTS geassert, waardoor de kaart in
               *  reset of downloadmodus staat en niets stuurt.
               */
              this.releaseDevice();
              this.startSilentWatchdog(serialPath);
            });
      this.port.on('error', (error) => this.setStatus('error', `Fout bij verbinden: ${error.message}`, serialPath));
            this.port.on('close', () => {
              this.stopSilentWatchdog();
              this.setStatus('disconnected', 'Verbinding verbroken', serialPath);
            });
      this.parser.on('data', (line) => this.handleLine(line, serialPath));
      return { ok: true };
    } catch (error) {
      this.setStatus('error', `Fout bij verbinden: ${error.message}`, serialPath);
      throw error;
    }
  }

  /**
   * Zet de poort in de toestand waarin de kaart gewoon mag draaien.
   *
   * Bij het openen van een seriële poort staan DTR en RTS standaard
   * "geassert". Op een ESP32 betekent dat:
   *
   *   - RTS geassert -> EN laag -> de kaart blijft in RESET staan
   *   - DTR geassert -> IO0 laag -> de kaart start in DOWNLOADMODUS
   *
   * In downloadmodus is de kaart volledig stil, dus de backend zou nooit
   * een HELLO ontvangen. Daarom de-asserten we beide lijnen direct na het
   * openen: EN hoog (de kaart mag draaien) en IO0 hoog (normale app-start).
   */
  releaseDevice() {
    if (!this.port?.isOpen) return false;

    try {
      this.port.set({ dtr: false, rts: false });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Reset de kaart via de DTR/RTS-lijnen van de USB-serialepoort.
   *
   * De ESP32 start normaal in de applicatiemodus. De firmware stuurt dan
   * geen HELLO, waardoor de backend de kaart niet kan herkennen. Met een
   * reset start de chip opnieuw op en komt de HELLO wel binnen.
   *
   * LET OP: tijdens de reset moet IO0 HOOG blijven. Wordt IO0 laag, dan
   * start de kaart in downloadmodus en blijft ze stil.
   *
   * Dit werkt bij een ESP32 met een USB-serialadapter (CH340/CP2102) en bij
   * de native USB-poort van de ESP32-S3/C3.
   */
  resetDevice() {
    if (!this.port?.isOpen) return false;

    try {
      // IO0 hoog (DTR niet geassert) en EN laag (RTS geassert): de kaart reset.
      this.port.set({ dtr: false, rts: true });
      setTimeout(() => {
        try {
          // EN hoog, IO0 blijft hoog: de kaart start de applicatie.
          this.port?.set({ dtr: false, rts: false });
        } catch {
          // de poort is ondertussen gesloten
        }
      }, 120);
      return true;
    } catch {
      return false;
    }
  }

  close() {
      this.stopSilentWatchdog();

    if (!this.port?.isOpen) {
      this.setStatus('disconnected', 'ESP32 niet verbonden');
      return;
    }
    this.port.close((error) => {
      if (error) return;
      this.setStatus('disconnected', 'ESP32 niet verbonden');
    });
  }

  handleLine(line, serialPath) {
      /*
       *  De parser splitst op '\n', maar de ESP32-bootloader gebruikt '\r\n'.
       *  Daardoor blijft er een '\r' aan het begin van elke regel staan.
       *  Die weghalen is noodzakelijk, anders wordt "HELLO" niet herkend.
       */
      const schoon = String(line ?? '').replace(/\r+$/, '');
      const { type, kind, text } = classifyLine(schoon);
    if (type === 'empty') return;

      /*
       * De bootloader-uitvoer ontstaat tijdens het opstarten van de kaart.
       * Die is geen fout, maar wel rommel die de gebruiker niet hoeft te zien.
       * We onthouden wel dat de bootloader draaide: dat helpt bij de
       * diagnose als de applicatie daarna niets meer doet.
       */
      if (type === 'bootloader') {
        this.bootloaderSeen = true;
        return;
      }

    if (type === 'button_press') {
      this.pushLog(kind, text);
      this.onBroadcast({ type: 'button_press' });
      return;
    }

    if (type === 'protocol') {
      this.lastProtocolAt = Date.now();
      this.pushLog(kind, text);
      if (this.status.status !== 'connected') {
            this.stopSilentWatchdog();
        this.setStatus('connected', 'ESP32 verbonden', serialPath);
      }
      return;
    }

    this.foreignLineCount += 1;
    this.pushLog(kind, text);
    if (this.foreignLineCount === 1 || this.foreignLineCount % 25 === 0) {
      this.onBroadcast({
        type: 'serial_warning',
        message: `Onbekende data op de poort (${this.foreignLineCount}x): "${text.slice(0, 60)}". Is de juiste firmware (christmas_button) geüpload?`
      });
    }
  }

    /**
     * Start de watchdog die de kaart reset als er te lang niets binnenkomt.
     *
     * Een ESP32 die al draait stuurt geen nieuwe HELLO. De backend zou hem
     * dan nooit herkennen. Na een korte stilte resetten we de kaart, zodat de
     * firmware opnieuw start en de HELLO wel binnenkomt.
     */
    startSilentWatchdog(serialPath) {
      this.stopSilentWatchdog();

      this.silentTimer = setTimeout(() => {
        if (this.lastProtocolAt) return;   // de kaart praat al
        if (!this.port?.isOpen) return;

        this.setStatus('opening', 'Geen reactie van de ESP32, kaart opnieuw starten...', serialPath);
        if (!this.resetDevice()) return;

        /*
         *  Na de reset wachten we op de HELLO. Komt die niet binnen, dan is
         *  de kaart niet in staat om zijn programma te starten.
         */
        this.silentTimer = setTimeout(() => {
          if (this.lastProtocolAt) return;

          /*
           *  Als de bootloader wél draaide maar de applicatie niet, weten
           *  we dat de chip opstart maar zijn programma niet haalt. Dat is
           *  vrijwel altijd een firmware die vastloopt of half is geflasht.
           */
          const melding = this.bootloaderSeen
            ? 'De ESP32 start de bootloader, maar de firmware start niet. ' +
              'Flash de firmware opnieuw: houd BOOT ingedrukt, tik op EN, ' +
              'laat beide los en klik op Upload.'
            : 'De ESP32 start niet door. Flash de firmware opnieuw ' +
              '(BOOT ingedrukt houden tijdens het uploaden).';

          this.setStatus('error', melding, serialPath);
        }, this.errorDelayMs);
      }, this.resetDelayMs);
    }

    stopSilentWatchdog() {
      if (this.silentTimer) {
        clearTimeout(this.silentTimer);
        this.silentTimer = null;
      }
    }

  pushLog(kind, text) {
    this.log = [{ kind, text, at: Date.now() }, ...this.log].slice(0, RECENT_LOG_LIMIT);
    this.onLog(this.log);
  }

  setStatus(status, message, serialPath = this.status.path) {
    this.status = { status, message, path: serialPath };
    this.onStatus(this.status);
  }

  diagnostics() {
    return {
      status: this.status,
      log: this.log,
      foreignLineCount: this.foreignLineCount,
      lastProtocolAt: this.lastProtocolAt,
      protocolIdleMs: this.lastProtocolAt ? Date.now() - this.lastProtocolAt : null,
      bootloaderSeen: this.bootloaderSeen
    };
  }
}
