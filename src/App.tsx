import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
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
import {
  DEFAULT_MAIN_PRIZE,
  DEFAULT_PRIZE_LIST,
  MAIN_PRIZE_ID,
  MAX_MAIN_PRIZE_CHANCE,
  NO_MAIN_PRIZE,
  balanceChances,
  buildReel,
  effectiveChances,
  hasMainPrize,
  mainPrizeChance,
  makePrizeId,
  namedPrizes,
  pickPrize,
  readMainPrize,
  resolvedChances,
  setPrizeChance,
  totalChance,
  updatePrizeChance,
  useAutoChances,
  useManualChances,
  winsMainPrize,
  type MainPrize,
  type Prize,
  type PrizeList,
  type ReelItem
} from './prizes';
import {
  buildReelPlan,
  closestToCenter,
  pickReelCurve,
  reelBlocksForDuration,
  reelProgress,
  reelSequence,
  winnerPosition,
  REEL_CURVES
} from './reel';
import {
  DEFAULT_KIDS_MODE,
  calculateKidsWinChance,
  readKidsMode,
  type KidsMode
} from './kindermodus';
import { buildSnow, type SnowFlake } from './snow';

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

type GameState = 'READY' | 'RUNNING' | 'RESULT' | 'SPINNING' | 'REELING' | 'FINISHED';

/*
 *  De sneeuw op de achtergrond.
 *
 *  De vlokken worden één keer berekend en daarna alleen hertekend. Ze
 *  vallen met CSS, dus de animatie kost geen JavaScript.
 */
function SnowLayer() {
  const [flakes, setFlakes] = useState<SnowFlake[]>([]);

  useEffect(() => {
    setFlakes(buildSnow());
  }, []);

  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((flake) => (
        <i
          key={flake.id}
          className={`snow-flake depth-${flake.depth} tone-${flake.tone}${flake.sparkle ? ' sparkle' : ''}`}
          style={{
            left: `${flake.left}%`,
            width: `${flake.size.toFixed(2)}px`,
            /*
             *  Een snelle vlok wordt een streep: hij is hoger dan breed.
             *  Dat is de bewegingsonscherpte van de camera.
             */
            height: `${(flake.size * flake.stretch).toFixed(2)}px`,
            opacity: flake.opacity,
            filter: flake.blur > 0 ? `blur(${flake.blur.toFixed(2)}px)` : undefined,
            animationDuration: `${flake.duration.toFixed(2)}s`,
            animationDelay: `${flake.delay.toFixed(2)}s`,
            '--sway': `${flake.sway.toFixed(1)}px`,
            '--sway-duration': `${flake.swayDuration.toFixed(2)}s`,
            '--wind': `${flake.wind.toFixed(2)}vh`,
            '--spin': `${flake.spin.toFixed(0)}deg`,
            '--twinkle-duration': `${flake.twinkleDuration.toFixed(2)}s`,
            /*
             *  De schittering begint op een eigen moment, anders knipperen
             *  alle schitterende vlokken tegelijk.
             */
            '--twinkle-delay': `${(-flake.delay * 2.3 % flake.twinkleDuration).toFixed(2)}s`
          } as CSSProperties}
        />
      ))}
    </div>
  );
}

/*
 *  De prijzenlijst in de instellingen.
 *
 *  Dezelfde lijst wordt gebruikt voor de gewone prijzen en voor de
 *  kindermodus, dus staat hij in een apart onderdeel.
 */
function PrizeEditor(props: {
  prizes: PrizeList;
  onChange: (next: PrizeList) => void;
  /*  Toon per prijs de kans zoals die in het spel telt. */
  effectieveKansen?: number[];
  /*  Is er een hoofdprijs? Dan veranderen de kansen. */
  hoofdprijsAanwezig?: boolean;
}) {
  const { prizes, onChange, effectieveKansen, hoofdprijsAanwezig } = props;
  const kansen = resolvedChances(prizes);

  return (
    <>
      <div className="prize-list">
        {prizes.prizes.map((prize, index) => {
          const kans = kansen[index];
          const automatisch = prize.chance === null;
          const effectief = effectieveKansen?.[index] ?? kans;

          return (
            <div key={prize.id} className="prize-row">
              <input
                type="text"
                className="prize-name"
                placeholder={`Prijs ${index + 1}`}
                value={prize.name}
                onChange={(event) => onChange({
                  ...prizes,
                  prizes: prizes.prizes.map((item) =>
                    item.id === prize.id ? { ...item, name: event.target.value } : item
                  )
                })}
              />
              <div className="prize-chance">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  disabled={automatisch}
                  value={automatisch ? '' : (prize.chance ?? '')}
                  placeholder="auto"
                  onChange={(event) => {
                    const waarde = Number(event.target.value);
                    if (!Number.isFinite(waarde)) return;
                    onChange(balanceChances(updatePrizeChance(prizes, prize.id, waarde)));
                  }}
                />
                <span className="prize-percent">%</span>
              </div>
              {hoofdprijsAanwezig && Math.abs(effectief - kans) > 0.05 && (
                <span className="prize-effective" title="Zo groot is de kans in het spel, na aftrek van de hoofdprijs">
                  {effectief.toFixed(1)}%
                </span>
              )}
              <button
                type="button"
                className="prize-auto"
                title={automatisch ? 'Handmatige kans' : 'Automatische kans'}
                onClick={() => onChange(balanceChances(setPrizeChance(
                  prizes,
                  prize.id,
                  automatisch ? Math.round(kans * 10) / 10 : null
                )))}
              >
                {automatisch ? 'auto' : 'vast'}
              </button>
              <button
                type="button"
                className="prize-remove"
                title="Prijs verwijderen"
                disabled={prizes.prizes.length <= 1}
                onClick={() => onChange({
                  ...prizes,
                  prizes: prizes.prizes.filter((item) => item.id !== prize.id)
                })}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      <div className="button-row">
        <button
          onClick={() => onChange({
            ...prizes,
            prizes: [...prizes.prizes, { id: makePrizeId(prizes.prizes), name: '', chance: null }]
          })}
        >
          + Prijs toevoegen
        </button>
      </div>

      <div className="prize-summary">
        {prizes.manual ? (
          <>
            <span className={`prize-total ${Math.round(totalChance(prizes)) === 100 ? 'ok' : 'warn'}`}>
              Totaal: {Math.round(totalChance(prizes) * 10) / 10}%
            </span>
            <button onClick={() => onChange(useAutoChances(prizes))}>
              Automatisch verdelen
            </button>
          </>
        ) : (
          <>
            <span className="prize-total ok">
              Automatisch: elke prijs {Math.round((100 / Math.max(1, namedPrizes(prizes.prizes).length)) * 10) / 10}%
            </span>
            <button onClick={() => onChange(useManualChances(prizes))}>
              Kansen zelf instellen
            </button>
          </>
        )}
      </div>
    </>
  );
}

/*
 *  Hoelang de rol stil blijft staan voordat de popup komt.
 *
 *  Zonder die pauze flitst de winnaar voorbij: de rol stopt, en in hetzelfde
 *  moment verschijnt de popup over de rol heen. Met de pauze staat de
 *  winnende prijs eerst even stil te schitteren.
 */
const REEL_REVEAL_MS = 1400;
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
  prizes: PrizeList;
  /*  Hoelang de rol met de prijzen doorgaat, in seconden. */
  reelDuration: number;
  /*
   *  De hoofdprijs: die krijg je als je precies op de doeltijd stopt.
   */
  mainPrize: MainPrize;
  /*
   *  Hoeveel seconden je maximaal mag afwijken en nog de hoofdprijs krijgt.
   */
  mainPrizeTolerance: number;
  /*
   *  De kindermodus: eigen prijzen en een eigen kansverlaging.
   */
  kidsMode: KidsMode;
  /*  Zet de confetti bij een winst uit? */
  confetti: boolean;
  /*  Zet de kerstlampjes bovenin het scherm uit? */
  lights: boolean;
  /*  Zet de uitlegteksten op het scherm uit? */
  instructions: boolean;
  /*
   *  De kleinste kans aan PRIJS-vakken die het rad mag hebben, in procenten.
   *
   *  Tel je verkeerd, dan heeft het rad alsnog deze kans. Zo blijft er ook
   *  bij slecht tellen iets te winnen.
   */
  minimumPrizePercent: number;
};
type Round = {
  number: number;
  time: number;
  deviation: number;
  chance: number;
  won: boolean;
  /*  Welke prijs je won. Leeg als je niets won. */
  prize?: string;
  /*  Kreeg je de hoofdprijs? */
  mainPrize?: boolean;
};

const defaultSettings: Settings = {
  target: 10,
  coefficient: 200,
  spinDuration: 4.5,
  snow: true,
  sound: true,
  testMode: false,
  hideTimerDuringRun: true,
  pocketCount: DEFAULT_POCKET_COUNT,
  prizes: DEFAULT_PRIZE_LIST,
  reelDuration: 10,
  mainPrize: DEFAULT_MAIN_PRIZE,
  mainPrizeTolerance: 0.05,
  kidsMode: DEFAULT_KIDS_MODE,
  confetti: true,
  lights: true,
  instructions: true,
  minimumPrizePercent: 0
};

function readSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem('c10-settings') || '{}');
    const settings = { ...defaultSettings, ...saved };
    if (saved.coefficient === 50) settings.coefficient = defaultSettings.coefficient;
    /*
     *  Oude installaties hebben nog geen prijzenlijst. Die vullen we met de
     *  standaardprijzen, zodat het spel meteen werkt.
     */
    if (!saved.prizes || !Array.isArray(saved.prizes.prizes)) {
      settings.prizes = DEFAULT_PRIZE_LIST;
    }
    /*
     *  De kindermodus komt uit een eigen stuk instellingen. Oude
     *  installaties hebben die nog niet: die krijgen de standaardwaarden.
     */
    settings.kidsMode = readKidsMode(saved.kidsMode);
    /*
     *  De hoofdprijs heeft een vinkje gekregen. Oude installaties hebben
     *  dat nog niet: daar was de hoofdprijs actief als er een naam stond.
     */
    settings.mainPrize = readMainPrize(saved.mainPrize);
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
  /*  De prijs die je won. Leeg zolang de rol nog niet is stilstaan. */
  const [wonPrize, setWonPrize] = useState<string>('');
  /*  Heb je de hoofdprijs gewonnen? */
  const [wonMainPrize, setWonMainPrize] = useState(false);
  /*  De prijsnamen die op de rol staan: één blok met alle prijzen. */
  const [reelBase, setReelBase] = useState<ReelItem[]>([]);
  /*  De rij prijsnamen die over het scherm scrolt, herhaald tot ze lang genoeg is. */
  const [reelItems, setReelItems] = useState<ReelItem[]>([]);
  /*  De prijs waar de rol op stilstaat. */
  const [landedPrize, setLandedPrize] = useState<string>('');
  /*
   *  Op welke plek in de rij de rol stilstaat.
   *
   *  Die plek licht pas op als de rol stilstaat. Daarvoor is de winnaar
   *  tijdens het draaien niet te zien: je hoort de uitkomst pas te weten
   *  als de rol stopt.
   */
  const [landedIndex, setLandedIndex] = useState(-1);
  /*  Hoever de rol is doorgedraaid, in pixels. */
  const [reelOffset, setReelOffset] = useState(0);
  /*  Hoelang de rol doorgaat. */
  const [reelDurationMs, setReelDurationMs] = useState(6000);
  /*
   *  De remcurve van de rol. Die bepaalt hoe snel de woorden langs gaan en
   *  hoe de rol afremt.
   */
  const [reelCurve, setReelCurve] = useState<readonly [number, number, number, number]>(REEL_CURVES[0]);
  /*  Is de rol zichtbaar? */
  const [reelVisible, setReelVisible] = useState(false);
  /*
   *  Staat de kindermodus klaar om te spelen?
   *
   *  Die wordt aangezet met de K-toets en geldt voor één ronde: zodra die
   *  ronde begint, is de kindermodus verbruikt en is het spel weer normaal.
   */
  const [kidsModeQueued, setKidsModeQueued] = useState(false);
  /*
   *  Speelt de lopende ronde in de kindermodus?
   *
   *  Die stand wordt vastgelegd als de ronde begint. Zo heeft een K-toets
   *  tijdens het tellen geen invloed meer op de lopende ronde: die geldt
   *  voor de volgende.
   */
  const [kidsModeRonde, setKidsModeRonde] = useState(false);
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
  const onthulTimerRef = useRef<number | null>(null);
  const actionLockRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
    const handleButtonRef = useRef<() => void>(() => {});

  useEffect(() => {
    localStorage.setItem('c10-settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('c10-rounds', JSON.stringify(rounds));
  }, [rounds]);

  /*
   *  Controleren of er een nieuwere build op de server staat.
   *
   *  Tijdens het ontwikkelen wil je niet telkens de pagina handmatig
   *  verversen. De bestanden in assets hebben een hash in hun naam, dus
   *  die veranderen bij elke build. Vergelijken we die hash met wat er nu
   *  geladen is, dan weten we dat er iets nieuws is.
   */
  useEffect(() => {
    if (!heeftBackend) return;

    let cancelled = false;

    const controleer = async () => {
      try {
        const response = await fetch('/index.html', { cache: 'no-store' });
        if (!response.ok) return;

        const html = await response.text();
        const nieuw = html.match(/assets\/index-[\w-]+\.js/)?.[0];
        if (!nieuw) return;

        const huidig = [...document.querySelectorAll('script[src]')]
          .map((script) => script.getAttribute('src') ?? '')
          .find((src) => src.includes('index-'));

        /*
         *  Staat er een ander bestand? Dan draait de browser nog de oude
         *  build en herladen we de pagina.
         */
        if (!huidig || !huidig.endsWith(nieuw)) {
          if (!cancelled) location.reload();
        }
      } catch {
        /*  Geen verbinding: dan is er niets te controleren. */
      }
    };

    /*
     *  Controleer bij het laden en bij elke keer dat je het tabblad weer
     *  opent. Zo hoeft een oud tabblad niet met de hand ververst te
     *  worden na een nieuwe build.
     */
    const opFocus = () => { void controleer(); };

    void controleer();
    window.addEventListener('focus', opFocus);
    document.addEventListener('visibilitychange', opFocus);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', opFocus);
      document.removeEventListener('visibilitychange', opFocus);
    };
  }, [heeftBackend]);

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

  /*
   *  De rol draait door tot hij stilstaat. Pas als de rol stilstaat, weten we
   *  welke prijs je landt en komt de popup te staan.
   *
   *  De eerste stap is de rij samenstellen. De rij wordt herhaald tot er
   *  genoeg namen zijn voor de gewenste duur: met drie prijzen is een blok
   *  maar drie namen, en zonder deze berekening schuurt de rol in een halve
   *  seconde door het venster.
   */
  useEffect(() => {
    if (gameState !== 'REELING' || reelBase.length === 0) return;

    /*
     *  Zonder winnaar heeft de rol geen zin: er is geen prijs om op te
     *  landen. We sluiten de ronde dan meteen af met JAMMER.
     */
    if (winnerPosition(reelBase) < 0) {
      setGameState('FINISHED');
      return;
    }

    const meting = measureReel();

    /*
     *  De curve bepaalt hoe de rol afremt. Elke trekking krijgt een eigen
     *  curve, zodat de rol niet elke keer hetzelfde eruitziet.
     */
    const curve = pickReelCurve(defaultRandom);

    const blokken = reelBlocksForDuration({
      durationMs: reelDurationMs,
      itemWidth: meting.itemWidth,
      windowWidth: meting.windowWidth,
      itemCount: reelBase.length
    });

    setReelCurve(curve);
    setReelItems(reelSequence(reelBase, blokken));
  }, [gameState, reelBase, reelDurationMs]);

  /*
   *  De rol zelf draait. Dit effect wacht tot de rij staat, zodat de
   *  eindstand op de juiste rij berekend kan worden.
   */
  useEffect(() => {
    if (gameState !== 'REELING' || reelItems.length === 0) return;

    const meting = measureReel();

    /*
     *  De positie van de winnaar meten we in de DOM. De CSS bepaalt hoe
     *  breed een naam is, niet de wiskunde: meten is dus altijd kloppen.
     */
    const winnaarOffset = meetWinnaar();
    if (winnaarOffset === null) {
      setGameState('FINISHED');
      return;
    }

    const rolPlan = buildReelPlan({
      winnerOffset: winnaarOffset,
      windowWidth: meting.windowWidth,
      durationMs: reelDurationMs,
      curve: reelCurve
    });

    const start = performance.now();
    let frame = 0;

    const move = (now: number) => {
      const voortgang = Math.min(1, (now - start) / reelDurationMs);
      setReelOffset(rolPlan.endOffset * reelProgress(voortgang, rolPlan.curve));

      if (voortgang < 1) {
        frame = requestAnimationFrame(move);
        return;
      }

      /*
       *  De rol staat stil. De prijs waar hij op stilstaat is de winnaar.
       *  Die naam lezen we uit de DOM, zodat het altijd klopt met wat er
       *  zichtbaar is.
       *
       *  Pas nu de winnaar laten oplichten. Tijdens het draaien stond de
       *  uitkomst niet in beeld: je hoort de prijs pas te weten als de rol
       *  stopt.
       */
      const geland = gelandePrijs();
      setLandedIndex(geland.index);
      setLandedPrize(geland.label);
      setWonPrize(geland.label);

      /*
       *  De rol blijft even staan voordat de popup komt. Anders flitst de
       *  winnaar voorbij en weet niemand welke prijs het was.
       */
      onthulTimerRef.current = window.setTimeout(() => {
        setGameState('FINISHED');

        /*
         *  Pas nu de ronde afsluiten: de prijs is pas bekend als de rol
         *  stilstaat.
         */
        setRounds((current) => current.map((round, index) =>
          index === current.length - 1 ? { ...round, prize: geland.label } : round
        ));
      }, REEL_REVEAL_MS);
    };

    frame = requestAnimationFrame(move);
    return () => {
      cancelAnimationFrame(frame);
      if (onthulTimerRef.current) window.clearTimeout(onthulTimerRef.current);
    };
  }, [gameState, reelItems, reelDurationMs]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;

      /*
       *  De K-toets zet de kindermodus aan voor de volgende ronde. Dat is
       *  handig als er een kind meedoet: die speelt een makkelijkere ronde.
       */
      if (event.code === 'KeyK') {
        event.preventDefault();
        toggleKidsMode();
        return;
      }

      if (event.code !== 'Space') return;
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

  /*
   *  De prijzenlijst aanpassen. De lijst staat in de instellingen, zodat ze
   *  bewaard blijft tussen de rondes door.
   */
  function setPrizes(next: PrizeList) {
    setSettings((current) => ({ ...current, prizes: next }));
  }

  /*
   *  De prijzenlijst van de kindermodus aanpassen.
   */
  function setKidsPrizes(next: PrizeList) {
    setSettings((current) => ({
      ...current,
      kidsMode: { ...current.kidsMode, prizes: next }
    }));
  }

  /*
   *  De kindermodus aan- of uitzetten.
   *
   *  De kindermodus geldt voor één ronde. Je zet hem klaar met de K-toets,
   *  en zodra de volgende ronde begint speelt die in de kindermodus.
   */
  function toggleKidsMode() {
    setKidsModeQueued((current) => !current);
    tone(700, 0.08);
  }

  /*
   *  Welke prijs staat in het midden van het rolvenster?
   *
   *  We meten het midden van elke naam en rekenen uit welke het dichtst bij
   *  het midden van het venster staat. Zo klopt de popup altijd met wat de
   *  speler ziet, ook als de schermgrootte verandert.
   *
   *  Geeft de index in de rij terug, plus de naam. Met de index kunnen we
   *  de naam laten oplichten zodra de rol stilstaat.
   */
  function gelandePrijs(): { index: number; label: string } {
    const venster = document.querySelector('.reel-window');
    if (!venster) return { index: -1, label: '' };

    const vensterBox = venster.getBoundingClientRect();
    const midden = vensterBox.left + vensterBox.width / 2;
    const namen = [...document.querySelectorAll('.reel-item')];

    const middelpunten = namen.map((naam) => {
      const box = naam.getBoundingClientRect();
      return box.left + box.width / 2;
    });

    const index = closestToCenter(middelpunten, midden);

    return { index, label: index >= 0 ? (namen[index].textContent ?? '') : '' };
  }

  /*
   *  Meet waar de winnende prijs staat, ten opzichte van het begin van de
   *  strip.
   *
   *  Dat is precies de afstand die de rol moet afleggen. Omdat we de echte
   *  DOM gebruiken, klopt het altijd: de CSS bepaalt de breedte van een
   *  naam, niet de wiskunde.
   *
   *  De winnaar herkennen we aan het data-kenmerk, niet aan de kleur: de
   *  kleur is pas zichtbaar als de rol stilstaat.
   */
  function meetWinnaar(): number | null {
    const strip = document.querySelector('.reel-strip');
    if (!strip) return null;

    const winnaars = [...document.querySelectorAll('.reel-item[data-winner="true"]')];
    if (winnaars.length === 0) return null;

    /*  De laatste winnaar: daar stopt de rol. */
    const laatste = winnaars[winnaars.length - 1];
    const stripStart = strip.getBoundingClientRect().left;
    const box = laatste.getBoundingClientRect();

    return box.left + box.width / 2 - stripStart;
  }

  /*
   *  Meet de breedte van één naam en van het rolvenster.
   *
   *  Die waarden zijn nodig om te berekenen hoe ver de rol moet schuiven om
   *  precies op de winnende prijs te stoppen.
   *
   *  De breedte van een naam zit in de CSS, niet in de tekst zelf. Daarom
   *  meten we de eerste naam; die heeft de volledige breedte.
   */
  function measureReel() {
    const venster = document.querySelector('.reel-window');
    const naam = document.querySelector('.reel-item');

    const windowWidth = venster?.getBoundingClientRect().width ?? 0;
    const itemWidth = naam?.getBoundingClientRect().width ?? 0;

    /*
     *  Zonder meting kunnen we niet verder schuiven. Dan blijft de rol staan
     *  waar hij staat, in plaats van op een verkeerde plek te stoppen.
     */
    if (itemWidth <= 0 || windowWidth <= 0) {
      return { itemWidth: 0, windowWidth: 0 };
    }

    return { itemWidth, windowWidth };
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
      /*
       *  De stand van de kindermodus wordt vastgelegd bij het begin van de
       *  ronde. Een K-toets tijdens het tellen geldt voor de volgende ronde.
       *
       *  De wachtrij wordt hier verbruikt: de kindermodus is vanaf nu voor
       *  deze ronde. Een K-toets die je later indrukt, zet hem weer klaar
       *  voor de ronde daarna.
       */
      setKidsModeRonde(kidsModeQueued);
      setKidsModeQueued(false);
      setGameState('RUNNING');
      tone(420, 0.1);
    } else if (gameState === 'RUNNING') {      const stopped = startRef.current === null ? 0 : (performance.now() - startRef.current) / 1000;
      const deviation = Math.abs(stopped - settings.target);

      /*
       *  In de kindermodus gelden andere instellingen: een lagere
       *  kansverlaging, eigen prijzen en geen hoofdprijs.
       */
      const kind = kidsModeRonde;
      const coefficient = kind ? settings.kidsMode.coefficient : settings.coefficient;
      const prizes = kind ? settings.kidsMode.prizes : settings.prizes;
      const mainPrize = kind ? NO_MAIN_PRIZE : settings.mainPrize;
      const mainPrizeTolerance = kind ? 0 : settings.mainPrizeTolerance;

      const exactChance = kind
        ? calculateKidsWinChance(deviation, coefficient)
        : calculateWinChance(deviation, coefficient);

      /*
       *  Stuit je precies genoeg op de doeltijd? Dan krijg je de hoofdprijs,
       *  ongeacht het rad.
       */
      const hoofdPrijs = winsMainPrize({
        deviation: stopped - settings.target,
        main: mainPrize,
        tolerance: mainPrizeTolerance
      });

      /*
       *  Het rad bepaalt de werkelijke kans: het aantal PRIJS-vakken gedeeld
       *  door het totale aantal vakken. We tonen die kans en gebruiken die ook
       *  voor de trekking. Zo kunnen het scherm en het rad nooit tegen elkaar in
       *  lopen.
       *
       *  De hoofdprijs telt mee binnen de winnende trekkingen: bij een kans
       *  van 1% gaat 1% van de winnende trekkingen naar de hoofdprijs. Het
       *  rad zelf verandert niet: dat blijft de kans op "iets winnen".
       */
      const mainChance = hoofdPrijs ? 0 : mainPrizeChance(mainPrize);
      const wheel = buildWheel({
        prizePercent: exactChance,
        pocketCount: settings.pocketCount,
        minimumPrizePercent: settings.minimumPrizePercent
      });
      const displayChance = Math.round(wheel.actualChance);

      setElapsed(stopped);
      setMeasured(stopped);
      setChance(displayChance);
      setWheel(wheel);
      tone(620, 0.12);

      /*
       *  Met de hoofdprijs wint je altijd: die kans is zeker. Zonder
       *  hoofdprijs beslist het rad.
       */
      const isWinner = hoofdPrijs || decideWinner(wheel.actualChance);
      setWon(isWinner);
      setGameState('RESULT');

      resultTimerRef.current = window.setTimeout(() => {
        spinWheel(isWinner, wheel, stopped, hoofdPrijs, prizes, mainPrize);
      }, 1200);
    } else if (gameState === 'FINISHED') {
      resetGame();
    }
  }, [gameState, settings, kidsModeQueued]);

  useEffect(() => {
    handleButtonRef.current = handleButton;
  }, [handleButton]);

  function spinWheel(
    isWinner: boolean,
    wheel: Wheel,
    finalMeasuredTime: number,
    isMainPrize = false,
    prizes: PrizeList = settings.prizes,
    mainPrize: MainPrize = settings.mainPrize
  ) {
    setGameState('SPINNING');

    /*
     *  Heb je gewonnen? Dan bepalen we welke prijs je krijgt. De kans op
     *  "iets winnen" komt uit het rad; welke prijs het is, hangt af van de
     *  kansen die je bij de prijzen hebt ingesteld.
     *
     *  Met de hoofdprijs wint je die altijd. Anders loopt de trekking
     *  via het rad: met de kans per prijs, waarbij de kans op de gewone
     *  prijzen procentueel is verkleind om ruimte te maken voor de
     *  hoofdprijs.
     *
     *  In de kindermodus gelden de kindersprijzen.
     */
    const prijs = isWinner
      ? (isMainPrize
        ? { id: MAIN_PRIZE_ID, name: mainPrize.name.trim(), chance: mainPrize.chance }
        : pickPrize(prizes, defaultRandom, mainPrize))
      : null;

    /*
     *  De rol toont de prijsnamen. De winnende prijs komt op een willekeurige
     *  plek, zodat het er telkens anders uitziet. Hoeveel namen erop staan
     *  bepaalt het effect op de rol: het hangt af van de duur.
     */
    const rolItems = buildReel(prizes, prijs?.id ?? null, defaultRandom, mainPrize);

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
    setReelBase(rolItems);
    /*
     *  De eerste rij staat er meteen, zodat de breedte van een naam gemeten
     *  kan worden. Het effect op de rol zet daarna de lange rij neer.
     */
    setReelItems(rolItems);
    setReelOffset(0);
    setLandedIndex(-1);
    setLandedPrize('');
    setWonMainPrize(isMainPrize);
    /*
     *  De rol blijft verborgen tot hij echt gaat draaien. Anders zie je de
     *  prijsnamen al staan voordat het rad klaar is met draaien.
     */
    setReelVisible(false);

    /*
     *  Zodra het rad stilstaat, gaat de rol verder. De rol duurt langer dan
     *  het rad, zodat je lekker kunt zien welke prijzen er voorbij komen.
     *
     *  Heb je niet gewonnen, dan is er geen prijs om op te landen. De rol
     *  blijft dan staan: zonder winnaar heeft een rol geen betekenis.
     */
    const reelTimer = window.setTimeout(() => {
      setReelDurationMs(Math.round(settings.reelDuration * 1000));
      setReelVisible(isWinner && rolItems.length > 0);
      setGameState('REELING');
    }, plan.durationMs);

    /*
     *  De ronde wordt pas afgesloten als de rol stilstaat. Dat gebeurt in het
     *  effect op de rol.
     */
    const finish = () => {
      const round: Round = {
        number: rounds.length + 1,
        time: finalMeasuredTime,
        deviation: Math.abs(finalMeasuredTime - settings.target),
        chance: Math.round(wheel.actualChance),
        won: isWinner,
        prize: '',
        mainPrize: isMainPrize
      };
      setRounds((current) => [...current, round]);
      tone(isWinner ? 880 : 180, isWinner ? 0.5 : 0.35);
    };

    if (settings.sound) {
      plan.ticks.forEach((offset) => {
        window.setTimeout(() => tone(1500, 0.03, 0.04), offset);
      });
    }

    const wheelTimer = window.setTimeout(finish, plan.durationMs);
    void wheelTimer;
    void reelTimer;
  }

  function resetGame() {
    if (resultTimerRef.current) window.clearTimeout(resultTimerRef.current);
    if (onthulTimerRef.current) window.clearTimeout(onthulTimerRef.current);
    /*
     *  De kindermodus geldt voor één ronde. Na de ronde is het spel weer
     *  normaal.
     *
     *  De wachtrij blijft wel staan: als je tijdens de ronde op K hebt
     *  gedrukt, speelt de volgende ronde in de kindermodus.
     */
    setKidsModeRonde(false);
    setGameState('READY');
    setElapsed(0);
    setMeasured(null);
    setWon(null);
    setWonPrize('');
    setWonMainPrize(false);
    setLandedPrize('');
    setReelBase([]);
    setReelItems([]);
    setReelOffset(0);
    setLandedIndex(-1);
    setReelVisible(false);
    setWheelRotation(0);
    setChance(100);
    setWheel(buildWheel({ prizePercent: 100, pocketCount: settings.pocketCount }));
  }

  function simulateResult() {
    const seconds = Number(simulateSeconds);
    if (!Number.isFinite(seconds) || seconds < 0) return;
    setElapsed(seconds);
    setMeasured(seconds);

    /*
     *  In de kindermodus gelden de kindersinstellingen.
     */
    const kind = kidsModeQueued || kidsModeRonde;
    const coefficient = kind ? settings.kidsMode.coefficient : settings.coefficient;
    const prizes = kind ? settings.kidsMode.prizes : settings.prizes;
    const mainPrize = kind ? NO_MAIN_PRIZE : settings.mainPrize;
    const mainPrizeTolerance = kind ? 0 : settings.mainPrizeTolerance;

    const exactChance = kind
      ? calculateKidsWinChance(Math.abs(seconds - settings.target), coefficient)
      : calculateWinChance(Math.abs(seconds - settings.target), coefficient);

    /*
     *  Ook in de simulatie geldt: precies genoeg op de doeltijd geeft de
     *  hoofdprijs.
     */
    const hoofdPrijs = winsMainPrize({
      deviation: seconds - settings.target,
      main: mainPrize,
      tolerance: mainPrizeTolerance
    });

    const mainChance = hoofdPrijs ? 0 : mainPrizeChance(mainPrize);
    const wheel = buildWheel({
      prizePercent: Math.min(100, exactChance + mainChance),
      pocketCount: settings.pocketCount,
      minimumPrizePercent: settings.minimumPrizePercent
    });
    setChance(Math.round(wheel.actualChance));
    setWheel(wheel);

    const result = hoofdPrijs || decideWinner(wheel.actualChance);
    setWon(result);
    setGameState('RESULT');
    resultTimerRef.current = window.setTimeout(
      () => spinWheel(result, wheel, seconds, hoofdPrijs, prizes, mainPrize),
      900
    );
  }

  const prizePercent = chance;
  /*
   *  De kansen van de gewone prijzen, zoals ze in het spel tellen. Met een
   *  hoofdprijs wordt de kans op de gewone prijzen evenredig kleiner.
   */
  const effectiveKansen = effectiveChances(settings.prizes, settings.mainPrize);
  /*  Is er een hoofdprijs? Dan verandert de verdeling van de prijzen. */
  const hoofdprijsAanwezig = hasMainPrize(settings.mainPrize);
  const wheelLabels = computeWheelLabels(wheel);
  const stats = {
    best: rounds.length ? Math.min(...rounds.map((r) => r.deviation)) : null,
    wins: rounds.filter((r) => r.won).length,
    average: rounds.length
      ? rounds.reduce((sum, r) => sum + r.deviation, 0) / rounds.length
      : null
  };

  /*
   *  Klikken op het scherm telt als een knopdruk.
   *
   *  Handig op een touchscreen of als de host met de muis werkt. De klik
   *  moet wel op het speelveld landen: klikken op een knop of op de
   *  instellingen hoort bij die knop, niet bij de timer.
   *
   *  Alleen tijdens de wachtstand en het tellen telt een klik mee. Anders
   *  zou een tik na de uitslag de ronde zomaar resetten.
   */
  function handleScreenClick(event: MouseEvent<HTMLElement>) {
    if (gameState !== 'READY' && gameState !== 'RUNNING') return;

    const doel = event.target as Element;

    /*  Knoppen en invoervelden regelen zichzelf af. */
    if (doel.closest('button, a, input, select, textarea, label')) return;

    /*  De popup en de instellingen hebben eigen knoppen. */
    if (doel.closest('.modal-backdrop, .finish-overlay')) return;

    handleButton();
  }

  /*
   *  Kun je het scherm nu indrukken? Alleen tijdens de wachtstand (om te
   *  beginnen) en tijdens het tellen (om te stoppen).
   */
  const schermKlikbaar = gameState === 'READY' || gameState === 'RUNNING';

  return (
    <main
      className={`app state-${gameState.toLowerCase()} ${settings.snow ? 'snow-on' : ''} ${schermKlikbaar ? 'clickable' : ''}`}
      onClick={handleScreenClick}
    >
      {settings.snow && <SnowLayer />}
      {settings.lights && (
        <div className="lights" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>
      )}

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
            {gameState === 'REELING' && 'De prijzen rol(len)'}
            {gameState === 'FINISHED' && 'Uitslag'}
            {kidsModeRonde && (
              <strong className="kids-badge kids-badge-large">KINDERMODUS</strong>
            )}
            {kidsModeQueued && (
              <strong className="kids-badge kids-badge-large">KINDERMODUS (VOLGENDE RONDE)</strong>
            )}
          </p>
          <div className={`timer ${gameState === 'RUNNING' ? 'running' : ''}`}>
            {gameState === 'RUNNING' && settings.hideTimerDuringRun
              ? '--:--.--'
              : formatTime(gameState === 'READY' ? 0 : elapsed)}
          </div>
          {settings.instructions && gameState === 'READY' && (
            <div className="instruction">
              <h1>Klaar voor de uitdaging?</h1>
              <p>Druk op de knop om te beginnen!</p>
            </div>
          )}
          {settings.instructions && gameState === 'RUNNING' && (
            <div className="instruction pulse">
              <p>Tel in je hoofd tot exact</p>
              <h1>{settings.target.toFixed(2).replace('.', ',')} seconden</h1>
            </div>
          )}
          {gameState === 'RUNNING' && (
            /*
             *  De aanwijzing dat je het scherm kunt indrukken. Zonder die
             *  weet een speler met de muis niet wat hij moet doen.
             */
            <p className="click-hint">Klik op het scherm om te stoppen</p>
          )}
          {(gameState === 'RESULT' || gameState === 'SPINNING') && measured !== null && (
            <div className="result-card">
              <div><small>JOUW TIJD</small><strong>{measured.toFixed(2).replace('.', ',')} sec</strong></div>
              <div><small>AFWIJKING</small><strong>{Math.abs(measured - settings.target).toFixed(2).replace('.', ',')} sec</strong></div>
              <div><small>WINKANS</small><strong>{chance}%</strong></div>
              {wheel.raisedToMinimum && (
                /*
                 *  Het minimum heeft het rad opgekleurd. Zonder dit lijkt het
                 *  alsof de timing meer kans gaf dan hij echt gaf.
                 */
                <p className="result-note">
                  Het rad heeft minimaal {Math.round(settings.minimumPrizePercent)}% PRIJS-vakken.
                </p>
              )}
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

      {/*
        *  De woordrol. Die verschijnt als het rad klaar is met draaien en
        *  toont de prijsnamen. De winnende prijs komt in het midden van het
        *  venster te staan.
        *
        *  De rol staat altijd in de DOM, ook als hij niet zichtbaar is. Zo
        *  kunnen we de breedtes meten en weet de rol precies hoe ver hij
        *  moet schuiven.
        */}
      <div
        className={`reel ${gameState === 'FINISHED' ? 'reel-done' : ''} ${
          landedIndex >= 0 && gameState !== 'FINISHED' ? 'reel-revealing' : ''
        } ${reelVisible ? '' : 'reel-hidden'}`}
      >
        <div className="reel-window">
          <span className="reel-marker" aria-hidden="true" />
          <div className="reel-strip" style={{ transform: `translateX(${-reelOffset}px)` }}>
            {reelItems.map((item, index) => (
              <span
                key={`${item.label}-${index}`}
                className={`reel-item ${index === landedIndex ? 'reel-winner' : ''}`}
                data-winner={item.winner ? 'true' : 'false'}
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {gameState === 'READY' && (
        <button className="physical-button" onClick={handleButton}>
          <span>DRUK</span>
        </button>
      )}
      {gameState === 'FINISHED' && (
        won && settings.confetti && (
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
        <div className={`finish-overlay ${won ? 'win' : 'lose'} ${wonMainPrize ? 'main' : ''}`}>
          {won ? (
            <>
              <h1>{wonMainPrize ? 'HOOFDPRIJS!' : 'GEFELICITEERD!'}</h1>
              {landedPrize ? <p className="won-prize">{landedPrize}</p> : <p>JE HEBT EEN PRIJS GEWONNEN!</p>}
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
        <span>
          TOESTAND: <strong>{gameState}</strong>
          {kidsModeRonde && <strong className="kids-badge">KINDERMODUS</strong>}
          {kidsModeQueued && <strong className="kids-badge">KINDERMODUS (VOLGENDE RONDE)</strong>}
        </span>
        <span>SPI J {rounds.length + 1}</span>
        <span>
          {backendBereikbaar ? 'SPATIE = FYSIEKE KNOP' : 'SPATIE = KNOP'}
          {' · KLIK OP HET SCHERM'}
        </span>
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
            <label>Minimale kans PRIJS op het rad
              <input type="range" min="0" max="100" step="5" value={settings.minimumPrizePercent}
                onChange={(event) => setSettings({ ...settings, minimumPrizePercent: Number(event.target.value) })} />
              <small>
                {settings.minimumPrizePercent === 0
                  ? 'Geen minimum: het rad volgt je timing helemaal.'
                  : `Het rad heeft altijd minstens ${settings.minimumPrizePercent}% PRIJS-vakken, ook bij slecht tellen.`}
              </small>
            </label>
            <label>Animatieduur rad
              <input type="range" min="2" max="8" step="0.5" value={settings.spinDuration}
                onChange={(event) => setSettings({ ...settings, spinDuration: Number(event.target.value) })} />
              <small>{settings.spinDuration.toFixed(1)} seconden</small>
            </label>
            <label>Animatieduur prijsrol
              <input type="range" min="5" max="30" step="1" value={settings.reelDuration}
                onChange={(event) => setSettings({ ...settings, reelDuration: Number(event.target.value) })} />
              <small>{settings.reelDuration.toFixed(0)} seconden</small>
            </label>
            <label className="toggle-row">Sneeuwanimatie
              <input type="checkbox" checked={settings.snow} onChange={(event) => setSettings({ ...settings, snow: event.target.checked })} />
            </label>
            <label className="toggle-row">Geluidseffecten
              <input type="checkbox" checked={settings.sound} onChange={(event) => setSettings({ ...settings, sound: event.target.checked })} />
            </label>
            <label className="toggle-row">Kerstlampjes
              <input type="checkbox" checked={settings.lights} onChange={(event) => setSettings({ ...settings, lights: event.target.checked })} />
            </label>
            <label className="toggle-row">Confetti bij een winst
              <input type="checkbox" checked={settings.confetti} onChange={(event) => setSettings({ ...settings, confetti: event.target.checked })} />
            </label>
            <label className="toggle-row">Uitlegteksten op het scherm
              <input type="checkbox" checked={settings.instructions} onChange={(event) => setSettings({ ...settings, instructions: event.target.checked })} />
            </label>
            <label className="toggle-row">Tijd verbergen tijdens het tellen
              <input type="checkbox" checked={settings.hideTimerDuringRun}
                onChange={(event) => setSettings({ ...settings, hideTimerDuringRun: event.target.checked })} />
            </label>
            <label className="toggle-row">Testmodus
              <input type="checkbox" checked={settings.testMode} onChange={(event) => setSettings({ ...settings, testMode: event.target.checked })} />
            </label>

            {/*
              *  De hoofdprijs. Die krijg je als je precies genoeg op de
              *  doeltijd stopt. De kans telt mee met het rad: de overige
              *  prijzen worden procentueel evenredig kleiner gemaakt.
              */}
            <div className={`prize-panel main-prize-panel${settings.mainPrize.enabled ? '' : ' uit'}`}>
              <h3>Hoofdprijs</h3>
              <p className="prize-help">
                Stopt je precies op de doeltijd, dan krijg je deze prijs. De kans
                telt mee met het rad: de overige prijzen worden evenredig kleiner.
              </p>

              <label className="toggle-row main-prize-enabled">
                Hoofdprijs gebruiken
                <input
                  type="checkbox"
                  checked={settings.mainPrize.enabled}
                  onChange={(event) => setSettings({
                    ...settings,
                    mainPrize: { ...settings.mainPrize, enabled: event.target.checked }
                  })}
                />
              </label>

              <label className="main-prize-name">
                Naam van de hoofdprijs
                <input
                  type="text"
                  placeholder="Bijvoorbeeld: Hooftprijs"
                  disabled={!settings.mainPrize.enabled}
                  value={settings.mainPrize.name}
                  onChange={(event) => setSettings({
                    ...settings,
                    mainPrize: { ...settings.mainPrize, name: event.target.value }
                  })}
                />
              </label>

              <label className="main-prize-chance">
                Kans op de hoofdprijs
                <div className="prize-chance">
                  <input
                    type="number"
                    min="0"
                    max={MAX_MAIN_PRIZE_CHANCE}
                    step="0.1"
                    disabled={!settings.mainPrize.enabled || settings.mainPrize.name.trim().length === 0}
                    value={settings.mainPrize.chance}
                    onChange={(event) => {
                      const waarde = Number(event.target.value);
                      if (!Number.isFinite(waarde)) return;
                      setSettings({
                        ...settings,
                        mainPrize: { ...settings.mainPrize, chance: Math.min(MAX_MAIN_PRIZE_CHANCE, Math.max(0, waarde)) }
                      });
                    }}
                  />
                  <span className="prize-percent">%</span>
                </div>
              </label>

              <label className="main-prize-tolerance">
                Maximaal afwijken
                <div className="prize-chance">
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.01"
                    disabled={!settings.mainPrize.enabled || settings.mainPrize.name.trim().length === 0}
                    value={settings.mainPrizeTolerance}
                    onChange={(event) => {
                      const waarde = Number(event.target.value);
                      if (!Number.isFinite(waarde)) return;
                      setSettings({
                        ...settings,
                        mainPrizeTolerance: Math.min(1, Math.max(0, waarde))
                      });
                    }}
                  />
                  <span className="prize-percent">sec</span>
                </div>
              </label>

              <small className="main-prize-note">
                {!settings.mainPrize.enabled
                  ? 'De hoofdprijs is uitgeschakeld.'
                  : settings.mainPrize.name.trim().length === 0
                    ? 'Zonder naam is er geen hoofdprijs.'
                    : `Je wint de hoofdprijs bij een afwijking tot ${settings.mainPrizeTolerance.toFixed(2)} seconden.`}
              </small>
            </div>

            {/*
              *  De prijzen. Per prijs kun je een kans instellen. Laat je die
              *  leeg, dan verdeelt het spel de kans automatisch over alle
              *  prijzen, zodat het totaal op 100% uitkomt.
              */}
            <div className="prize-panel">
              <h3>Prijzen</h3>
              <p className="prize-help">
                Na een winst draait de rol langs deze prijsnamen. De kans op "iets
                winnen" komt uit je timing; hier stel je in welke prijs je
                waarschijnlijk wint.
              </p>

              <PrizeEditor
                prizes={settings.prizes}
                onChange={setPrizes}
                effectieveKansen={effectiveKansen}
                hoofdprijsAanwezig={hoofdprijsAanwezig}
              />
            </div>

            {/*
              *  De kindermodus. Die zet je aan met de K-toets en geldt voor
              *  één ronde: een kind speelt dan een makkelijkere ronde met
              *  eigen prijzen.
            */}
            <div className="prize-panel kids-panel">
              <h3>Kindermodus</h3>
              <p className="prize-help">
                Druk op <strong>K</strong> om de kindermodus aan te zetten. Die
                geldt voor één ronde: daarna is het spel weer normaal. Kinderen
                tellen minder nauwkeurig, dus hun kansverlaging per seconde
                afwijking is lager.
              </p>

              <label className="kids-coefficient">
                Kansverlaging per seconde afwijking
                <div className="prize-chance">
                  <input
                    type="number"
                    min="1"
                    max="200"
                    step="5"
                    value={settings.kidsMode.coefficient}
                    onChange={(event) => {
                      const waarde = Number(event.target.value);
                      if (!Number.isFinite(waarde)) return;
                      setSettings({
                        ...settings,
                        kidsMode: {
                          ...settings.kidsMode,
                          coefficient: Math.min(200, Math.max(1, waarde))
                        }
                      });
                    }}
                  />
                  <span className="prize-percent">%</span>
                </div>
              </label>

              <small className="main-prize-note">
                P = max(5, 100 − {settings.kidsMode.coefficient} × |tijd − doel|)
                {' · '}bij 1 seconde afwijking heb je nog {Math.max(5, Math.round(100 - settings.kidsMode.coefficient))}% kans
              </small>

              <div className="kids-prizes">
                <h4>Prijzen in de kindermodus</h4>
                <PrizeEditor
                  prizes={settings.kidsMode.prizes}
                  onChange={setKidsPrizes}
                />
              </div>
            </div>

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
                  <span>{round.chance}% kans</span>
                  <b className={round.won ? (round.mainPrize ? 'main-text' : 'win-text') : 'lose-text'}>
                    {round.won ? (round.prize || 'PRIJS') : 'JAMMER'}
                  </b>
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
