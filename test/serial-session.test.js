import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { SerialSession } from '../backend/serial-session.js';

function createSession({ resetDelayMs = 1500, errorDelayMs = 6000 } = {}) {
  const broadcasts = [];
  const logs = [];
  const statuses = [];
  let parser = null;

  const port = new EventEmitter();
  port.isOpen = true;
  /*
   *  De mock moet DTR/RTS kunnen aansturen, anders slaagt resetDevice()
   *  niet en wordt de watchdog nooit geactiveerd.
   */
  const sets = [];
  port.set = (opts) => sets.push(opts);
  port.close = (callback) => {
    port.isOpen = false;
    if (callback) callback();
    port.emit('close');
  };
  port.pipe = (p) => {
    parser = p;
    return p;
  };

  const session = new SerialSession({
    createPort: () => port,
    createParser: () => {
      const p = new EventEmitter();
      parser = p;
      return p;
    },
    onStatus: (status) => statuses.push(status),
    onBroadcast: (payload) => broadcasts.push(payload),
    onLog: (log) => logs.push(log),
    resetDelayMs,
    errorDelayMs
  });

  return {
    session,
    broadcasts,
    logs,
    statuses,
    port,
    emitLine: (line) => parser.emit('data', line),
    emitOpen: () => port.emit('open')
  };
}

test('een open poort is nog geen verbonden ESP32', () => {
  const { session, emitOpen, emitLine } = createSession();
  session.open('COM8');
  emitOpen();

  assert.equal(session.status.status, 'opening');
  assert.notEqual(session.status.status, 'connected');

  emitLine('HELLO');
  assert.equal(session.status.status, 'connected');
  assert.equal(session.status.message, 'ESP32 verbonden');
});

test('vreemde firmware maakt de status nooit connected', () => {
  const { session, emitOpen, emitLine } = createSession();
  session.open('COM8');
  emitOpen();

  emitLine('DEBUG | 23:54 [NimbleBluetooth] heartbeat');
  emitLine('INFO  | 23:54 [DeviceTelemetry] Send packet to phone');

  assert.equal(session.status.status, 'opening');
  assert.equal(session.diagnostics().foreignLineCount, 2);
});

test('vreemde firmware waarschuwt de gebruiker', () => {
  const { session, emitOpen, emitLine, broadcasts } = createSession();
  session.open('COM8');
  emitOpen();

  emitLine('DEBUG | 23:54 [Power] Battery: usbPower=1');

  const warning = broadcasts.find((m) => m.type === 'serial_warning');
  assert.ok(warning, 'verwacht een serial_warning');
  assert.match(warning.message, /christmas_button/);
});

test('BUTTON_PRESS wordt doorgestuurd naar de clients', () => {
  const { session, emitOpen, emitLine, broadcasts } = createSession();
  session.open('COM8');
  emitOpen();
  emitLine('HELLO');

  emitLine('BUTTON_PRESS');

  const press = broadcasts.filter((m) => m.type === 'button_press');
  assert.equal(press.length, 1);
  assert.equal(session.status.status, 'connected');
});

test('vreemde debugregels worden niet als knop doorgestuurd', () => {
  const { session, emitOpen, emitLine, broadcasts } = createSession();
  session.open('COM8');
  emitOpen();
  emitLine('HELLO');

  emitLine('DEBUG | 23:54 [NimbleBluetooth] Got client heartbeat');
  emitLine('BUTTON_PRESSED');

  assert.equal(broadcasts.filter((m) => m.type === 'button_press').length, 0);
});

test('het log bewaart de laatste regels met hun soort', () => {
  const { session, emitOpen, emitLine, logs } = createSession();
  session.open('COM8');
  emitOpen();
  emitLine('HELLO');
  emitLine('BUTTON_PRESS');
  emitLine('DEBUG | onbekend');

  const laatste = logs.at(-1);
  assert.equal(laatste[0].kind, 'foreign');
  assert.equal(laatste[1].kind, 'button');
  assert.equal(laatste[2].kind, 'protocol');
});

test('het log is begrensd op 12 regels', () => {
  const { session, emitOpen, emitLine, logs } = createSession();
  session.open('COM8');
  emitOpen();

  for (let i = 0; i < 40; i += 1) emitLine(`HEARTBEAT ${i}`);

  assert.equal(logs.at(-1).length, 12);
});

test('de bootloader-uitvoer wordt genegeerd', () => {
  const { session, emitOpen, emitLine, broadcasts, logs } = createSession();
  session.open('COM8');
  emitOpen();

  emitLine('ets Jul 29 2019 12:21:46');
  emitLine('rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)');
  emitLine('load:0x3fff0030,len:4876');

  assert.equal(session.diagnostics().foreignLineCount, 0);
  assert.equal(logs.length, 0);
  assert.equal(broadcasts.filter((m) => m.type === 'serial_warning').length, 0);
});

test('regels met een afsluitende carriage return worden herkend', () => {
  const { session, emitOpen, emitLine, broadcasts } = createSession();
  session.open('COM8');
  emitOpen();

  // De ESP32-bootloader gebruikt \r\n; de parser splitst alleen op \n.
  emitLine('HELLO\r');

  assert.equal(session.status.status, 'connected');
  assert.equal(broadcasts.filter((m) => m.type === 'button_press').length, 0);
});

test('een BUTTON_PRESS met carriage return werkt ook', () => {
  const { session, emitOpen, emitLine, broadcasts } = createSession();
  session.open('COM8');
  emitOpen();
  emitLine('HELLO\r');
  emitLine('BUTTON_PRESS\r');

  assert.equal(broadcasts.filter((m) => m.type === 'button_press').length, 1);
});

test('resetten van de kaart stuurt DTR en RTS aan', () => {
  const { session, emitOpen, port } = createSession();
  session.open('COM8');
  emitOpen();

  const sets = [];
  port.set = (opts) => sets.push(opts);

  assert.equal(session.resetDevice(), true);
  assert.equal(sets.length, 1);
  assert.equal(sets[0].dtr, false);
  assert.equal(sets[0].rts, true);
});

test('bij het resetten blijft IO0 hoog zodat de kaart de app start', async () => {
  const { session, emitOpen, port } = createSession();
  session.open('COM8');
  emitOpen();

  const sets = [];
  port.set = (opts) => sets.push(opts);

  session.resetDevice();
  await new Promise((resolve) => setTimeout(resolve, 200));

  /*
   *  IO0 laag (DTR geassert) zet de kaart in downloadmodus: hij blijft dan
   *  volledig stil en de backend ontvangt nooit een HELLO. Daarom moet DTR
   *  bij het vrijgeven van EN ook gede-assert blijven.
   */
  const laatste = sets.at(-1);
  assert.equal(laatste.dtr, false, 'DTR moet laag blijven zodat IO0 hoog is');
  assert.equal(laatste.rts, false, 'RTS moet hoog zodat EN loslat');
});

test('de kaart wordt na het openen vrijgegeven', () => {
  const { session, emitOpen, port } = createSession();

  const sets = [];
  port.set = (opts) => sets.push(opts);

  session.open('COM8');
  emitOpen();

  /*
   *  Bij het openen staan DTR en RTS standaard geassert. Dan staat de kaart
   *  in reset (RTS) of zelfs in downloadmodus (DTR) en stuurt ze niets.
   */
  assert.equal(sets.length, 1);
  assert.equal(sets[0].dtr, false);
  assert.equal(sets[0].rts, false);
});

test('resetten lukt niet als de poort gesloten is', () => {
  const { session } = createSession();
  assert.equal(session.resetDevice(), false);
});

test('zonder reactie wordt de kaart automatisch opnieuw gestart', async () => {
  const { session, emitOpen, port } = createSession({ resetDelayMs: 20 });
  session.open('COM8');
  emitOpen();

  const sets = [];
  port.set = (opts) => sets.push(opts);

  await new Promise((resolve) => setTimeout(resolve, 80));

  assert.ok(sets.length > 0, 'de kaart had opnieuw gestart moeten worden');
  assert.equal(session.status.status, 'opening');
});

test('een reagerende kaart wordt niet opnieuw gestart', async () => {
  const { session, emitOpen, emitLine, port } = createSession({ resetDelayMs: 20 });
  session.open('COM8');
  emitOpen();
  emitLine('HELLO');

  const sets = [];
  port.set = (opts) => sets.push(opts);

  await new Promise((resolve) => setTimeout(resolve, 80));

  assert.equal(sets.length, 0, 'de kaart had niet opnieuw gestart moeten worden');
  assert.equal(session.status.status, 'connected');
});

test('een bootloader die draait maar geen app krijgt een duidelijke melding', async () => {
  const { session, emitOpen, emitLine } = createSession({ resetDelayMs: 20, errorDelayMs: 20 });
  session.open('COM8');
  emitOpen();

  // De bootloader draait, maar de applicatie start niet.
  emitLine('ets Jul 29 2019 12:21:46');
  emitLine('entry 0x400805b4');

  await new Promise((resolve) => setTimeout(resolve, 200));

  assert.equal(session.status.status, 'error');
  assert.match(session.status.message, /bootloader/);
  assert.match(session.status.message, /BOOT/);
  assert.equal(session.diagnostics().bootloaderSeen, true);
});

test('zonder bootloader-uitvoer blijft de melding generiek', async () => {
  const { session, emitOpen } = createSession({ resetDelayMs: 20, errorDelayMs: 20 });
  session.open('COM8');
  emitOpen();

  await new Promise((resolve) => setTimeout(resolve, 200));

  assert.equal(session.status.status, 'error');
  assert.doesNotMatch(session.status.message, /bootloader/);
  assert.equal(session.diagnostics().bootloaderSeen, false);
});
