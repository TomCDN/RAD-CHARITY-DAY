import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildWheel,
  calculateWinChance,
  computeSpinPlan,
  computeWheelLabels,
  decideWinner,
  defaultRandom,
  labelRotation,
  DEFAULT_POCKET_COUNT,
  MAX_POCKET_COUNT,
  MIN_POCKET_COUNT,
  type EasingCurve,
  type PocketLabel,
  type Wheel
} from './wheel-spin';

/*  Een label van een radvak, op de juiste plek en passend geschaald. */
function WheelLabel(props: {
  text: PocketLabel;
  fill: string;
  children: string;
}) {
  const radians = (props.text.angle - 90) * Math.PI / 180;
  const x = 250 + props.text.radius * Math.cos(radians);
  const y = 250 + props.text.radius * Math.sin(radians);
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="middle"
      transform={`rotate(${labelRotation(props.text)} ${x} ${y})`}
      fill={props.fill}
      className="wheel-text"
      style={{ fontSize: `${props.text.fontSize}px` }}
    >
      {props.children}
    </text>
  );
}

type GameState = 'READY' | 'RUNNING' | 'RESULT' | 'SPINNING' | 'FINISHED';
type SerialStatus = {
  status: 'disconnected' | 'opening' | 'connected' | 'error';
  message: string;
  path?: string | null;
};
type Settings = {
  target: number;
  coefficient: number;
  spinDuration: number;
  snow: boolean;
  sound: boolean;
  testMode: boolean;
  hideTimerDuringRun: boolean;
  pocketCount: number;
};
type Round = {
  number: number;
  time: number;
  deviation: number;
  chance: number;
  won: boolean;
};

const defaultSettings: Settings = {
  target: 10,
  coefficient: 200,
  spinDuration: 4.5,
  snow: true,
  sound: true,
  testMode: false,
  hideTimerDuringRun: true,
  pocketCount: DEFAULT_POCKET_COUNT
};

function readSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem('c10-settings') || '{}');
    const settings = { ...defaultSettings, ...saved };
    if (saved.coefficient === 50) settings.coefficient = defaultSettings.coefficient;
    return settings;
  } catch {
    return defaultSettings;
  }
}

function readRounds(): Round[] {
  try {
    return JSON.parse(localStorage.getItem('c10-rounds') || '[]');
  } catch {
    return [];
  }
}

function formatTime(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const secs = safe - minutes * 60;
  return `${minutes.toString().padStart(2, '0')}:${secs.toFixed(2).padStart(5, '0')}`;
}

function polarToCartesian(cx: number, cy: number, r: number, angle: number) {
  const radians = (angle - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(radians), y: cy + r * Math.sin(radians) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(readSettings);
  const [gameState, setGameState] = useState<GameState>('READY');
  const [elapsed, setElapsed] = useState(0);
  const [measured, setMeasured] = useState<number | null>(null);
  const [chance, setChance] = useState(100);
  const [won, setWon] = useState<boolean | null>(null);
  const [wheel, setWheel] = useState<Wheel>(() => buildWheel({ prizePercent: 100, pocketCount: DEFAULT_POCKET_COUNT }));
  const [wheelRotation, setWheelRotation] = useState(0);
  const [spinCurve, setSpinCurve] = useState<EasingCurve>([0.12, 0.58, 0.12, 1]);
  const [spinDurationMs, setSpinDurationMs] = useState(4500);
  const [rounds, setRounds] = useState<Round[]>(readRounds);
  const [serial, setSerial] = useState<SerialStatus>({
    status: 'disconnected',
    message: 'ESP32 niet verbonden'
  });
  const [ports, setPorts] = useState<Array<{ path: string; manufacturer: string }>>([]);
  const [serialLog, setSerialLog] = useState<Array<{ kind: string; text: string; at: number }>>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [simulateSeconds, setSimulateSeconds] = useState('10');
  /*
   *  Zit er een backend achter de app? Op een statische website (zoals
   *  Vercel) is er geen backend en dus ook geen ESP32-knop.
   *
   *  De build van de website zet VITE_BACKEND op 'nee'; dan vragen we
   *  helemaal niet naar de API en blijft de console schoon.
   */
  const heeftBackend = import.meta.env.VITE_BACKEND !== 'nee';
  const [backendBereikbaar, setBackendBereikbaar] = useState(heeftBackend);
  const backendBereikbaarRef = useRef(heeftBackend);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const resultTimerRef = useRef<number | null>(null);
  const actionLockRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
    const handleButtonRef = useRef<() => void>(() => {});

  useEffect(() => {
    localStorage.setItem('c10-settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('c10-rounds', JSON.stringify(rounds));
  }, [rounds]);

  useEffect(() => {
      /*
       *  Op een statische website draait er geen backend. Dan slaan we de
       *  hele API- en WebSocket-kant over: het spel werkt dan met de grote
       *  knop, spatie of de muis.
       */
      if (!heeftBackend) {
        setSerial({ status: 'disconnected', message: 'Zonder ESP32' });
        return;
      }

      let socket: WebSocket | null = null;
      let retryTimer: number | null = null;
      let closed = false;

      const connect = () => {
        if (closed || !backendBereikbaarRef.current) return;
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        socket = new WebSocket(`${protocol}//${location.host}/ws`);

        socket.onmessage = (event) => {
          const message = JSON.parse(event.data);
          if (message.type === 'serial_status') setSerial(message);
          if (message.type === 'serial_log') setSerialLog(message.log || []);
          if (message.type === 'button_press') handleButtonRef.current();
        };

        socket.onclose = () => {
          if (closed || !backendBereikbaarRef.current) return;
          retryTimer = window.setTimeout(connect, 1500);
        };

        socket.onerror = () => socket?.close();
    };

      /*
       *  De statusvraag bepaalt of er echt een backend is. Faalt die, dan
       *  stoppen we met verbinden in plaats van het elke 1,5 seconde opnieuw
       *  te proberen.
       */
      fetch('/api/serial/status')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('geen backend'))))
        .then((status) => {
          backendBereikbaarRef.current = true;
          setBackendBereikbaar(true);
          setSerial(status);
          refreshPorts();
          connect();
        })
        .catch(() => {
          backendBereikbaarRef.current = false;
          setBackendBereikbaar(false);
          setSerial({ status: 'disconnected', message: 'Zonder ESP32' });
        });

      return () => {
        closed = true;
        if (retryTimer !== null) window.clearTimeout(retryTimer);
        socket?.close();
      };
  }, [heeftBackend]);

  useEffect(() => {
    if (gameState !== 'RUNNING') return;
    const tick = (now: number) => {
      if (startRef.current !== null) setElapsed((now - startRef.current) / 1000);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [gameState]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      event.preventDefault();
      handleButton();
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });

  async function refreshPorts() {
    try {
      const response = await fetch('/api/serial/ports');
      const data = await response.json();
      setPorts(data.ports || []);
    } catch {
      setPorts([]);
    }
  }

  async function openPort(serialPath: string) {
    setSerial({ status: 'opening', message: 'Verbinding wordt geopend...', path: serialPath });
    await fetch('/api/serial/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: serialPath })
    });
  }

  async function closePort() {
    await fetch('/api/serial/close', { method: 'POST' });
  }

    async function resetPort() {
      setSerial((current) => ({ ...current, status: 'opening', message: 'ESP32 opnieuw starten...' }));
      await fetch('/api/serial/reset', { method: 'POST' });
    }

  function tone(frequency: number, duration = 0.12, volume = 0.08) {
    if (!settings.sound) return;
    const AudioContextClass = window.AudioContext;
    if (!audioRef.current) audioRef.current = new AudioContextClass();
    const context = audioRef.current;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }

  const handleButton = useCallback(() => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    window.setTimeout(() => { actionLockRef.current = false; }, 200);

    if (gameState === 'READY') {
      startRef.current = performance.now();
      setElapsed(0);
      setMeasured(null);
      setWon(null);
      setWheelRotation(0);
      setGameState('RUNNING');
      tone(420, 0.1);
    } else if (gameState === 'RUNNING') {
      const stopped = startRef.current === null ? 0 : (performance.now() - startRef.current) / 1000;
      const deviation = Math.abs(stopped - settings.target);
      const exactChance = calculateWinChance(deviation, settings.coefficient);

      /*
       *  Het rad bepaalt de werkelijke kans: het aantal PRIJS-vakken gedeeld
       *  door het totale aantal vakken. We tonen die kans en gebruiken die ook
       *  voor de trekking. Zo kunnen het scherm en het rad nooit tegen elkaar in
       *  lopen.
       */
      const wheel = buildWheel({ prizePercent: exactChance, pocketCount: settings.pocketCount });
      const displayChance = Math.round(wheel.actualChance);

      setElapsed(stopped);
      setMeasured(stopped);
      setChance(displayChance);
      setWheel(wheel);
      tone(620, 0.12);

      const isWinner = decideWinner(wheel.actualChance);
      setWon(isWinner);
      setGameState('RESULT');

      resultTimerRef.current = window.setTimeout(() => {
        spinWheel(isWinner, wheel, stopped);
      }, 1200);
    } else if (gameState === 'FINISHED') {
      resetGame();
    }
  }, [gameState, settings]);

  useEffect(() => {
    handleButtonRef.current = handleButton;
  }, [handleButton]);

  function spinWheel(isWinner: boolean, wheel: Wheel, finalMeasuredTime: number) {
    setGameState('SPINNING');

    const plan = computeSpinPlan({
      isWinner,
      wheel,
      currentRotation: wheelRotation,
      baseDurationMs: settings.spinDuration * 1000,
      random: defaultRandom
    });

    setSpinCurve(plan.curve);
    setSpinDurationMs(plan.durationMs);
    setWheelRotation(plan.targetRotation);

    const finish = () => {
      const round: Round = {
        number: rounds.length + 1,
        time: finalMeasuredTime,
        deviation: Math.abs(finalMeasuredTime - settings.target),
        chance: Math.round(wheel.actualChance),
        won: isWinner
      };
      setRounds((current) => [...current, round]);
      setGameState('FINISHED');
      tone(isWinner ? 880 : 180, isWinner ? 0.5 : 0.35);
    };

    if (settings.sound) {
      plan.ticks.forEach((offset) => {
        window.setTimeout(() => tone(1500, 0.03, 0.04), offset);
      });
    }

    const wheelTimer = window.setTimeout(finish, plan.durationMs);
    void wheelTimer;
  }

  function resetGame() {
    if (resultTimerRef.current) window.clearTimeout(resultTimerRef.current);
    setGameState('READY');
    setElapsed(0);
    setMeasured(null);
    setWon(null);
    setWheelRotation(0);
    setChance(100);
    setWheel(buildWheel({ prizePercent: 100, pocketCount: settings.pocketCount }));
  }

  function simulateResult() {
    const seconds = Number(simulateSeconds);
    if (!Number.isFinite(seconds) || seconds < 0) return;
    setElapsed(seconds);
    setMeasured(seconds);

    const exactChance = calculateWinChance(Math.abs(seconds - settings.target), settings.coefficient);
    const wheel = buildWheel({ prizePercent: exactChance, pocketCount: settings.pocketCount });
    setChance(Math.round(wheel.actualChance));
    setWheel(wheel);

    const result = decideWinner(wheel.actualChance);
    setWon(result);
    setGameState('RESULT');
    resultTimerRef.current = window.setTimeout(() => spinWheel(result, wheel, seconds), 900);
  }

  const prizePercent = chance;
  const wheelLabels = computeWheelLabels(wheel);
  const stats = {
    best: rounds.length ? Math.min(...rounds.map((r) => r.deviation)) : null,
    wins: rounds.filter((r) => r.won).length,
    average: rounds.length
      ? rounds.reduce((sum, r) => sum + r.deviation, 0) / rounds.length
      : null
  };

  return (
    <main className={`app state-${gameState.toLowerCase()} ${settings.snow ? 'snow-on' : ''}`}>
      {settings.snow && <div className="snow" aria-hidden="true" />}
      <div className="lights" aria-hidden="true">{Array.from({ length: 16 }).map((_, i) => <i key={i} />)}</div>

      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">10</span>
          <div>
            <strong>CHRISTMAS</strong>
            <small>10 SECONDS</small>
          </div>
        </div>
        <div className="top-actions">
          {backendBereikbaar && (
            <button className={`connection ${serial.status}`} onClick={() => setSettingsOpen(true)}>
              <span className="status-dot" />
              {serial.message}
            </button>
          )}
          <button className="icon-button" aria-label="Statistieken" onClick={() => setStatsOpen(true)}>▥</button>
          <button className="icon-button" aria-label="Instellingen" onClick={() => setSettingsOpen(true)}>⚙</button>
        </div>
      </header>

      <section className="game-layout">
        <div className="timer-panel">
          <p className="eyebrow">
            {gameState === 'READY' && 'Wachtstand'}
            {gameState === 'RUNNING' && 'Tijd loopt'}
            {gameState === 'RESULT' && 'Jouw resultaat'}
            {gameState === 'SPINNING' && 'De trekking'}
            {gameState === 'FINISHED' && 'Uitslag'}
          </p>
          <div className={`timer ${gameState === 'RUNNING' ? 'running' : ''}`}>
            {gameState === 'RUNNING' && settings.hideTimerDuringRun
              ? '--:--.--'
              : formatTime(gameState === 'READY' ? 0 : elapsed)}
          </div>
          {gameState === 'READY' && (
            <div className="instruction">
              <h1>Klaar voor de uitdaging?</h1>
              <p>Druk op de knop om te beginnen!</p>
            </div>
          )}
          {gameState === 'RUNNING' && (
            <div className="instruction pulse">
              <p>Tel in je hoofd tot exact</p>
              <h1>{settings.target.toFixed(2).replace('.', ',')} seconden</h1>
            </div>
          )}
          {(gameState === 'RESULT' || gameState === 'SPINNING') && measured !== null && (
            <div className="result-card">
              <div><small>JOUW TIJD</small><strong>{measured.toFixed(2).replace('.', ',')} sec</strong></div>
              <div><small>AFWIJKING</small><strong>{Math.abs(measured - settings.target).toFixed(2).replace('.', ',')} sec</strong></div>
              <div><small>WINKANS</small><strong>{chance}%</strong></div>
            </div>
          )}
        </div>

        <div className="wheel-stage">
          <div className="pointer" aria-hidden="true" />
          <div
            className={`wheel ${gameState === 'SPINNING' ? 'spinning' : ''}`}
            style={{
              transform: `rotate(${wheelRotation}deg)`,
              transitionDuration: `${gameState === 'SPINNING' ? spinDurationMs : 0}ms`,
              transitionTimingFunction: `cubic-bezier(${spinCurve.join(',')})`
            }}
          >
            <svg viewBox="0 0 500 500" role="img" aria-label={`Rad: ${prizePercent}% prijs en ${100 - prizePercent}% jammer`}>
              {/*
                *  Elk vak is een eigen wig met één kleur en één eigen label,
                *  net als op een naamrad.
                */}
              {wheel.pockets.map((pocket) => (
                <path
                  key={pocket.index}
                  d={describeArc(250, 250, 236, pocket.startAngle, pocket.endAngle)}
                  fill={pocket.kind === 'prize' ? '#D8AC4B' : '#8F202B'}
                  stroke="#10251D"
                  strokeWidth="1.5"
                />
              ))}
              {wheel.pockets.map((pocket, index) => (
                <WheelLabel
                  key={`label-${pocket.index}`}
                  text={wheelLabels[index]}
                  fill={pocket.kind === 'prize' ? '#103D2D' : '#FFF8E9'}
                >
                  {pocket.kind === 'prize' ? 'PRIJS' : 'JAMMER'}
                </WheelLabel>
              ))}
              <circle cx="250" cy="250" r="46" fill="#10251D" stroke="#D8AC4B" strokeWidth="7" />
              <circle cx="250" cy="250" r="8" fill="#FFF8E9" />
            </svg>
          </div>
        </div>
      </section>

      {gameState === 'READY' && (
        <button className="physical-button" onClick={handleButton}>
          <span>DRUK</span>
        </button>
      )}
      {gameState === 'FINISHED' && (
        won && (
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 44 }, (_, i) => (
              <i
                key={i}
                className={`confetti-piece shape-${i % 3} drift-${i % 4}`}
                style={{
                  left: `${(i * 41) % 100}%`,
                  animationDelay: `${-((i * 13) % 40) / 10}s`,
                  animationDuration: `${5 + (i % 6) * 0.6}s`,
                  backgroundColor: ['#D8AC4B', '#B52532', '#FFF8E9', '#78B894'][i % 4]
                }}
              />
            ))}
          </div>
        )
      )}
      {gameState === 'FINISHED' && (
        <div className={`finish-overlay ${won ? 'win' : 'lose'}`}>
          {won ? (
            <>
              <h1>GEFELICITEERD!</h1>
              <p>JE HEBT EEN PRIJS GEWONNEN!</p>
            </>
          ) : (
            <>
              <h1>JAMMER!</h1>
              <p>VOLGENDE KEER BETER!</p>
            </>
          )}
          <button className="primary-button" onClick={resetGame}>OPNIEUW SPELEN</button>
        </div>
      )}

      <footer className="statusbar">
        <span>TOESTAND: <strong>{gameState}</strong></span>
        <span>SPI J {rounds.length + 1}</span>
        <span>{backendBereikbaar ? 'SPATIE = FYSIEKE KNOP' : 'SPATIE = KNOP'}</span>
      </footer>

      {settingsOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSettingsOpen(false)}>
          <section className="modal">
            <header><h2>Instellingen</h2><button onClick={() => setSettingsOpen(false)}>×</button></header>
            <label>Doeltijd in seconden
              <input type="number" min="1" max="60" step="0.1" value={settings.target}
                onChange={(event) => setSettings({ ...settings, target: Number(event.target.value) })} />
            </label>
            <label>Kansverlaging per seconde afwijking
              <input type="number" min="1" max="300" value={settings.coefficient}
                onChange={(event) => setSettings({ ...settings, coefficient: Number(event.target.value) })} />
              <small>P = max(5, 100 - {settings.coefficient} × |tijd - doel|)</small>
            </label>
            <label>Aantal vakken op het rad
              <input type="range" min={MIN_POCKET_COUNT} max={MAX_POCKET_COUNT} step="1" value={settings.pocketCount}
                onChange={(event) => setSettings({ ...settings, pocketCount: Number(event.target.value) })} />
              <small>{settings.pocketCount} vakken, afwisselend PRIJS en JAMMER</small>
            </label>
            <label>Animatieduur rad
              <input type="range" min="2" max="8" step="0.5" value={settings.spinDuration}
                onChange={(event) => setSettings({ ...settings, spinDuration: Number(event.target.value) })} />
              <small>{settings.spinDuration.toFixed(1)} seconden</small>
            </label>
            <label className="toggle-row">Sneeuwanimatie
              <input type="checkbox" checked={settings.snow} onChange={(event) => setSettings({ ...settings, snow: event.target.checked })} />
            </label>
            <label className="toggle-row">Geluidseffecten
              <input type="checkbox" checked={settings.sound} onChange={(event) => setSettings({ ...settings, sound: event.target.checked })} />
            </label>
            <label className="toggle-row">Tijd verbergen tijdens het tellen
              <input type="checkbox" checked={settings.hideTimerDuringRun}
                onChange={(event) => setSettings({ ...settings, hideTimerDuringRun: event.target.checked })} />
            </label>
            <label className="toggle-row">Testmodus
              <input type="checkbox" checked={settings.testMode} onChange={(event) => setSettings({ ...settings, testMode: event.target.checked })} />
            </label>

            {backendBereikbaar ? (
              <div className="serial-panel">
                <h3>ESP32 / USB</h3>
                <p><span className={`status-dot ${serial.status}`} /> {serial.message}</p>
                <select value={serial.path || ''} onChange={(event) => event.target.value && openPort(event.target.value)}>
                  <option value="">Kies een seriële poort</option>
                  {ports.map((item) => <option key={item.path} value={item.path}>{item.path}{item.manufacturer ? ` — ${item.manufacturer}` : ''}</option>)}
                </select>
                <div className="button-row">
                  <button onClick={refreshPorts}>Poorten zoeken</button>
                  <button onClick={resetPort} disabled={serial.status === 'disconnected'}>Herstart ESP32</button>
                  <button onClick={closePort} disabled={serial.status !== 'connected'}>Verbreek verbinding</button>
                </div>
                {serialLog.length > 0 && (
                  <div className="serial-log">
                    <small>LAATSTE SERIËLE REGELS</small>
                    {serialLog.map((entry, index) => (
                      <div key={`${entry.at}-${index}`} className={`log-${entry.kind}`}>{entry.text}</div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="serial-panel">
                <h3>ESP32-knop</h3>
                <p>Deze website draait zonder backend, dus de ESP32-knop is hier niet beschikbaar. Speel met de grote knop op het scherm of met de spatiebalk.</p>
              </div>
            )}

            {settings.testMode && (
              <div className="simulation-panel">
                <h3>Simuleer tijd</h3>
                <input type="number" min="0" max="30" step="0.01" value={simulateSeconds}
                  onChange={(event) => setSimulateSeconds(event.target.value)} />
                <button onClick={simulateResult}>Voer resultaat uit</button>
              </div>
            )}
            <button className="primary-button" onClick={() => { setSettingsOpen(false); document.documentElement.requestFullscreen?.(); }}>
              Volledig scherm
            </button>
          </section>
        </div>
      )}

      {statsOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setStatsOpen(false)}>
          <section className="modal stats-modal">
            <header><h2>Statistieken</h2><button onClick={() => setStatsOpen(false)}>×</button></header>
            <div className="stat-grid">
              <div><small>Gespeelde rondes</small><strong>{rounds.length}</strong></div>
              <div><small>Gewonnen prijzen</small><strong>{stats.wins}</strong></div>
              <div><small>Kleinste afwijking</small><strong>{stats.best === null ? '—' : `${stats.best.toFixed(2)} s`}</strong></div>
              <div><small>Gemiddelde afwijking</small><strong>{stats.average === null ? '—' : `${stats.average.toFixed(2)} s`}</strong></div>
            </div>
            <div className="rounds">
              {rounds.slice(-8).reverse().map((round) => (
                <div key={round.number}>
                  <span>#{round.number}</span><strong>{round.time.toFixed(2)} s</strong>
                  <span>{round.chance}% kans</span><b className={round.won ? 'win-text' : 'lose-text'}>{round.won ? 'PRIJS' : 'JAMMER'}</b>
                </div>
              ))}
            </div>
            <button className="danger-button" onClick={() => { setRounds([]); }}>Statistieken resetten</button>
          </section>
        </div>
      )}
    </main>
  );
}
