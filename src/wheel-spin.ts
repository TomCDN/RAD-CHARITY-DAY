/*
 *  Wiskunde van het rad: winkans, trekking en het spinverloop.
 *
 *  Deze module is bewust vrij van React en van het DOM. Daardoor kunnen de
 *  regels los getest worden in test/wheel-spin.test.js, terwijl App.tsx alleen
 *  nog de uitkomst aan het scherm hoeft te geven.
 */

export type RandomSource = () => number;
export type EasingCurve = readonly [number, number, number, number];

export const MIN_WIN_CHANCE = 5;
export const MAX_WIN_CHANCE = 100;

/*
 *  Het aantal stukjes waarover het rad wordt verdeeld. Meer stukjes betekent
 *  een fijnere verdeling van PRIJS en JAMMER.
 */
export const MIN_SEGMENT_COUNT = 8;
export const MAX_SEGMENT_COUNT = 24;
export const DEFAULT_SEGMENT_COUNT = 16;

/*
 *  Remcurves voor het rad. Alle control points liggen tussen 0 en 1, zodat
 *  het rad nooit voorbij zijn eindstand doorschiet. Elke trekking kiest een
 *  eigen curve, waardoor het afremmen niet steeds hetzelfde voelt.
 */
export const EASING_CURVES: readonly EasingCurve[] = [
  [0.12, 0.58, 0.12, 1],
  [0.05, 0.8, 0.1, 1],
  [0.15, 0.7, 0.2, 1],
  [0.08, 0.9, 0.12, 1],
  [0.2, 0.6, 0.25, 1],
  [0.02, 0.95, 0.15, 1]
];

const TICKS_PER_TURN = 10;
const MIN_TICK_GAP_MS = 35;
const MAX_TICKS = 70;

/*
 *  Hoeveel ruimte vanaf de rand van een vak de landing vasthoudt. Zo komt de
 *  wijzer nooit precies op een grens tussen PRIJS en JAMMER terecht.
 */
const EDGE_MARGIN_RATIO = 0.15;

/*
 *  De gewenste lengte van een run, in stukjes. Met runs van ongeveer drie
 *  stukjes ziet het rad eruit als een klassiek prijsrad met meerdere vakken,
 *  maar blijft er voldoende ruimte over om elk vak te labelen.
 */
const TARGET_RUN_LENGTH = 3;

export type SegmentKind = 'prize' | 'jammer';

export type WheelSegment = {
  /*  De positie van het stukje in het rad, vanaf 0. */
  index: number;
  kind: SegmentKind;
  /*  De hoek in graden waarmee het stukje begint. */
  startAngle: number;
  /*  De hoek in graden waarmee het stukje eindigt. */
  endAngle: number;
  /*  De grootte van het stukje in graden. */
  sweep: number;
  /*  De run waarin dit stukje ligt. */
  runIndex: number;
};

export type WheelRun = {
  index: number;
  kind: SegmentKind;
  startAngle: number;
  endAngle: number;
  sweep: number;
  segments: WheelSegment[];
};

export type Wheel = {
  segments: WheelSegment[];
  runs: WheelRun[];
  /*  Het aantal stukjes van elke soort. */
  prizeCount: number;
  jammerCount: number;
};

export type SpinPlan = {
  /*  De hoek in graden waarop de wijzer stopt, gemeten in het lokale rad. */
  landing: number;
  /*  De uiteindelijke rotatie van het rad, in graden. */
  targetRotation: number;
  /*  Duur van de draai in milliseconden. */
  durationMs: number;
  /*  Het aantal volledige omwentelingen. */
  turns: number;
  /*  De gekozen remcurve. */
  curve: EasingCurve;
  /*  De momenten (in ms) waarop het rad ratelt. */
  ticks: number[];
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/*
 *  Willekeurige waarde tussen 0 (inclusief) en 1 (exclusief), uit de
 *  cryptografische generator van de browser. Zo is de trekking niet te
 *  voorspellen en niet te herhalen door een slimme speler.
 */
export function defaultRandom(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] / 4294967296;
}

/*
 *  De winkans: hoe dichterbij de speler zit, hoe groter de kans op een prijs.
 *  Onder de 5% wordt de kans niet kleiner, zodat er altijd iets te winnen valt.
 */
export function calculateWinChance(deviation: number, coefficient: number): number {
  const raw = 100 - coefficient * Math.abs(deviation);
  return clamp(raw, MIN_WIN_CHANCE, MAX_WIN_CHANCE);
}

/*
 *  De trekking zelf. De kans wordt met volledige nauwkeurigheid gebruikt;
 *  alleen de weergave wordt afgerond.
 */
export function decideWinner(chancePercent: number, random: RandomSource = defaultRandom): boolean {
  const chance = clamp(chancePercent, 0, MAX_WIN_CHANCE);
  return random() < chance / 100;
}

/*  Kiest een remcurve. */
export function pickEasing(random: RandomSource = defaultRandom): EasingCurve {
  const index = clamp(Math.floor(random() * EASING_CURVES.length), 0, EASING_CURVES.length - 1);
  return EASING_CURVES[index];
}

/*
 *  Verdeelt het rad in kleinere stukjes.
 *
 *  Het rad bestaat uit een aantal runs: stukjes van dezelfde soort die naast
 *  elkaar liggen. De verhouding tussen het aantal PRIJS- en JAMMER-stukjes
 *  komt exact overeen met de winkans. Daardoor blijft de kans op een prijs
 *  gelijk aan wat de speler te horen krijgt, en ziet het rad er toch
 *  onderbroken uit in plaats van als twee grote sectoren.
 */
export function buildWheel(options: {
  prizePercent: number;
  segmentCount?: number;
  random?: RandomSource;
}): Wheel {
  const random = options.random ?? defaultRandom;
  const total = clamp(Math.round(options.segmentCount ?? DEFAULT_SEGMENT_COUNT), MIN_SEGMENT_COUNT, MAX_SEGMENT_COUNT);
  const prizePercent = clamp(options.prizePercent, 0, MAX_WIN_CHANCE);

  /*
   *  Het aantal stukjes van elke soort. We sturen af op het exacte percentage
   *  door de rest over de grootste soort te verdelen.
   */
  const exactPrize = (total * prizePercent) / 100;
  let prizeCount = Math.round(exactPrize);
  let jammerCount = total - prizeCount;

  /*  Zorg dat beide soorten minstens één stukje krijgen, zolang de kans dat toelaat. */
  if (prizeCount === 0 && prizePercent > 0) {
    prizeCount = 1;
    jammerCount = total - 1;
  }
  if (jammerCount === 0 && prizePercent < 100) {
    jammerCount = 1;
    prizeCount = total - 1;
  }

  /*
   *  Het aantal runs per soort. Een run is een groep stukjes van dezelfde
   *  soort die naast elkaar liggen. Met ongeveer drie stukjes per run ziet het
   *  rad eruit als een klassiek prijsrad, maar blijft elk vak groot genoeg
   *  om een label te dragen.
   */
  const runCountFor = (count: number) => clamp(Math.round(count / TARGET_RUN_LENGTH), 1, count);
  const prizeRuns = runCountFor(prizeCount);
  const jammerRuns = runCountFor(jammerCount);

  /*  Verdeel de stukjes over de runs: eerst gelijk, daarna de rest één voor één. */
  const splitLengths = (count: number, runCount: number) => {
    const perRun = Math.floor(count / runCount);
    const remainder = count % runCount;
    return Array.from({ length: runCount }, (_, i) => perRun + (i < remainder ? 1 : 0));
  };

  const lengthsByKind: Record<SegmentKind, number[]> = {
    prize: splitLengths(prizeCount, prizeRuns),
    jammer: splitLengths(jammerCount, jammerRuns)
  };

  /*
   *  Schuif de soorten door elkaar heen, zodat PRIJS en JAMMER elkaar
   *  afwisselen in plaats van in twee blokken bij elkaar te liggen.
   */
  const order: SegmentKind[] = [];
  const queues: Record<SegmentKind, SegmentKind[]> = {
    prize: Array.from({ length: prizeRuns }, () => 'prize'),
    jammer: Array.from({ length: jammerRuns }, () => 'jammer')
  };
  while (queues.prize.length > 0 || queues.jammer.length > 0) {
    if (queues.prize.length > 0) order.push(queues.prize.pop() as SegmentKind);
    if (queues.jammer.length > 0) order.push(queues.jammer.pop() as SegmentKind);
  }

  /*  Leg de runs in die volgorde over het rad. */
  const runs: WheelRun[] = [];
  const cursor: Record<SegmentKind, number> = { prize: 0, jammer: 0 };
  let angle = 0;

  for (const kind of order) {
    const lengths = lengthsByKind[kind];
    const length = lengths[cursor[kind]] ?? 1;
    cursor[kind] += 1;

    const sweep = (length / total) * 360;
    const segments: WheelSegment[] = Array.from({ length }, (_, i) => ({
      index: 0,
      kind,
      startAngle: angle + (i * sweep) / length,
      endAngle: angle + ((i + 1) * sweep) / length,
      sweep: sweep / length,
      runIndex: runs.length
    }));

    runs.push({
      index: runs.length,
      kind,
      startAngle: angle,
      endAngle: angle + sweep,
      sweep,
      segments
    });

    angle += sweep;
  }

  /*  Nummer de stukjes oplopend. */
  const segments: WheelSegment[] = [];
  for (const run of runs) {
    for (const segment of run.segments) {
      segments.push({ ...segment, index: segments.length, runIndex: run.index });
    }
  }

  return {
    segments,
    runs,
    prizeCount,
    jammerCount
  };
}

/*
 *  De plek waar het rad stopt.
 *
 *  De landing ligt willekeurig binnen een stukje van de juiste soort, maar
 *  nooit op de rand. Zo ziet elke trekking er anders uit en blijft de
 *  uitkomst gegarandeerd het vak dat daadwerkelijk gewonnen is.
 */
export function landingAngle(options: {
  isWinner: boolean;
  prizePercent: number;
  segmentCount?: number;
  random?: RandomSource;
}): number {
  const random = options.random ?? defaultRandom;
  const wheel = buildWheel({
    prizePercent: options.prizePercent,
    segmentCount: options.segmentCount,
    random
  });

  const kind: SegmentKind = options.isWinner ? 'prize' : 'jammer';
  const candidates = wheel.segments.filter((segment) => segment.kind === kind);

  if (candidates.length === 0) {
    const start = options.isWinner ? 0 : wheel.runs.find((run) => run.kind === 'jammer')?.startAngle ?? 0;
    return start + 90;
  }

  const chosen = candidates[Math.floor(random() * candidates.length) % candidates.length];
  const margin = chosen.sweep * EDGE_MARGIN_RATIO;

  return chosen.startAngle + margin + random() * (chosen.sweep - 2 * margin);
}

/*  Het onderdeel van een cubic-bezier op een gegeven parameter t. */
function bezier(t: number, p1: number, p2: number): number {
  const inverse = 1 - t;
  return 3 * inverse * inverse * t * p1 + 3 * inverse * t * t * p2 + t * t * t;
}

/*  De waarde van de remcurve op een gegeven voortgang x (0 tot en met 1). */
export function easingValue(x: number, curve: EasingCurve): number {
  const [x1, y1, x2, y2] = curve;
  let t = x;
  for (let i = 0; i < 8; i += 1) {
    const slope = 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (slope === 0) break;
    t -= (bezier(t, x1, x2) - x) / slope;
    t = clamp(t, 0, 1);
  }
  return bezier(t, y1, y2);
}

/*
 *  Zoekt de voortgang x waarvoor de remcurve de gevraagde waarde bereikt.
 *  Nodig om te bepalen wanneer het rad een bepaalde hoek passeert.
 */
export function invertEasing(progress: number, curve: EasingCurve): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (easingValue(mid, curve) < progress) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/*
 *  De momenten waarop het rad ratelt. Het rad tikt bij elke tiende deel van een
 *  omwenteling; doordat het rad steeds langzamer gaat, klinkt het ratelen
 *  eerst snel en daarna steeds trager.
 */
export function buildTickSchedule(durationMs: number, totalAngle: number, curve: EasingCurve): number[] {
  const ticks: number[] = [];
  const step = 360 / TICKS_PER_TURN;
  let previous = Number.NEGATIVE_INFINITY;

  for (let angle = step; angle < totalAngle; angle += step) {
    const offset = Math.round(invertEasing(angle / totalAngle, curve) * durationMs);
    if (offset - previous < MIN_TICK_GAP_MS) continue;
    ticks.push(offset);
    previous = offset;
    if (ticks.length >= MAX_TICKS) break;
  }

  return ticks;
}

/*
 *  Maakt het volledige plan voor een draai: waar het rad stopt, hoe lang het
 *  draait, hoeveel omwentelingen het maakt, met welke remcurve en wanneer
 *  het ratelt.
 */
export function computeSpinPlan(options: {
  isWinner: boolean;
  prizePercent: number;
  currentRotation: number;
  baseDurationMs: number;
  segmentCount?: number;
  random?: RandomSource;
}): SpinPlan {
  const random = options.random ?? defaultRandom;
  const landing = landingAngle({
    isWinner: options.isWinner,
    prizePercent: options.prizePercent,
    segmentCount: options.segmentCount,
    random
  });

  const desiredMod = (((360 - landing) % 360) + 360) % 360;
  const currentMod = (((options.currentRotation % 360) + 360) % 360);
  const delta = (desiredMod - currentMod + 360) % 360;

  const turns = 4 + Math.floor(random() * 5);
  const jitter = (random() - 0.5) * 0.24;
  const durationMs = Math.round(clamp(options.baseDurationMs * (1 + jitter), 2000, 9000));
  const curve = pickEasing(random);
  const totalAngle = turns * 360 + delta;

  return {
    landing,
    targetRotation: options.currentRotation + turns * 360 + delta,
    durationMs,
    turns,
    curve,
    ticks: buildTickSchedule(durationMs, totalAngle, curve)
  };
}

/*
 *  De hoek van het vak waarin de wijzer staat bij een gegeven rotatie.
 *  0 graden is de bovenkant; de hoek loopt met de klok mee.
 */
export function pointerAngle(rotation: number): number {
  return (((360 - (rotation % 360)) % 360) + 360) % 360;
}

/*
 *  In welk stukje staat de wijzer bij een gegeven rotatie?
 *  Geeft null terug als de hoek net op een grens tussen twee stukjes ligt.
 */
export function segmentAtAngle(wheel: Wheel, angle: number): WheelSegment | null {
  const normalized = ((angle % 360) + 360) % 360;
  for (const segment of wheel.segments) {
    if (normalized >= segment.startAngle && normalized < segment.endAngle) return segment;
  }
  return null;
}

/*
 *  Bepaalt hoe het label van een vak geplaatst moet worden.
 *
 *  Bij een smal vak (dus een lage winkans) past de tekst niet op de normale
 *  plek. Dan schaalt het label mee en komt het iets verder naar buiten te
 *  staan, zodat het altijd binnen het vak blijft en leesbaar is.
 */
/*
 *  Bepaalt hoe het label van een vak geplaatst moet worden.
 *
 *  Een breed vak krijgt de tekst dwars over de boog ("tangential"). Bij een
 *  smal vak — dus een lage winkans — past die tekst niet. Dan loopt het label
 *  radiaal: van het midden van het rad naar de rand toe. Dat gebruikt de
 *  radiale ruimte, die altijd lang genoeg is, en blijft dus leesbaar.
 */
export type TextOrientation = 'tangential' | 'radial';

export type SegmentText = {
  /*  De hoek in graden van het midden van het vak. */
  angle: number;
  /*  De afstand tot het midden van het rad. */
  radius: number;
  /*  De lettergrootte. */
  fontSize: number;
  /*  De richting waarin het label staat. */
  orientation: TextOrientation;
};

const HUB_RADIUS = 58;
const OUTER_RADIUS = 220;
const MAX_FONT_SIZE = 34;
const MIN_FONT_SIZE = 16;
const BASE_RADIUS = 100;

/*  Een ruwe schatting van de tekstbreedte per fontgrootte. */
function textWidthPerFontSize(label: string) {
  const characters = Math.max(1, label.length);
  return characters * 0.62 + (characters - 1) * 0.12;
}

/*
 *  De breedte van een rechte tekststuk over de boog van een vak.
 *
 *  De tekst is rechtop gezet op een cirkel. Op een gebogen vak steekt een
 *  rechte tekst daarom altijd een stukje uit. Daarom rekenen we met de
 *  koorde (de rechte lijn tussen twee punten op de cirkel) en niet met de
 *  booglengte.
 */
function chordWidth(sweep: number, radius: number) {
  return 2 * radius * Math.sin((Math.abs(sweep) * Math.PI) / 360);
}

/*
 *  Past het label dwars over het vak?
 *
 *  Dat is alleen zo als er ook echt een leesbare lettergrootte in past.
 */
function fitsTangential(sweep: number, label: string) {
  return textWidthPerFontSize(label) * MIN_FONT_SIZE <= chordWidth(sweep, BASE_RADIUS) * 0.92;
}

/*
 *  Legt één label neer. De richting wordt al door de caller bepaald.
 */
function layoutLabel(options: {
  startAngle: number;
  endAngle: number;
  label: string;
  orientation: TextOrientation;
}): SegmentText {
  const sweep = Math.abs(options.endAngle - options.startAngle);
  const middle = (options.startAngle + options.endAngle) / 2;

  if (options.orientation === 'tangential') {
    const available = chordWidth(sweep, BASE_RADIUS) * 0.92;
    const fontSize = Math.max(
      MIN_FONT_SIZE,
      Math.min(MAX_FONT_SIZE, available / textWidthPerFontSize(options.label))
    );
    return { angle: middle, radius: BASE_RADIUS, fontSize, orientation: 'tangential' };
  }

  /*  Radiaal: het label loopt van het midden naar de rand. */
  const available = OUTER_RADIUS - HUB_RADIUS;
  const fontSize = Math.max(
    MIN_FONT_SIZE,
    Math.min(MAX_FONT_SIZE, available / textWidthPerFontSize(options.label))
  );
  return {
    angle: middle,
    radius: HUB_RADIUS + available / 2,
    fontSize,
    orientation: 'radial'
  };
}

/*
 *  Bepaalt de labels van beide soorten vakken.
 *
 *  Met kleine stukjes past de tekst niet in elk stukje. Daarom krijgt elke
 *  *run* — een groep stukjes van dezelfde soort — één label. Zo blijft het
 *  rad overzichtelijk en is de tekst goed leesbaar.
 */
export function computeWheelLabels(wheel: Wheel): { prize: SegmentText; jammer: SegmentText } {
  const largestRun = (kind: SegmentKind) =>
    wheel.runs.filter((run) => run.kind === kind).reduce<WheelRun | null>(
      (best, run) => (best === null || run.sweep > best.sweep ? run : best),
      null
    );

  const prizeRun = largestRun('prize');
  const jammerRun = largestRun('jammer');

  const labelFor = (run: WheelRun | null, label: string): SegmentText => {
    if (run === null) {
      return { angle: 180, radius: BASE_RADIUS, fontSize: MAX_FONT_SIZE, orientation: 'tangential' };
    }

    const middle = (run.startAngle + run.endAngle) / 2;
    const orientation: TextOrientation = fitsTangential(run.sweep, label) ? 'tangential' : 'radial';
    return layoutLabel({
      startAngle: run.startAngle,
      endAngle: run.endAngle,
      label,
      orientation
    });
  };

  return {
    prize: labelFor(prizeRun, 'PRIJS'),
    jammer: labelFor(jammerRun, 'JAMMER')
  };
}

/*
 *  De draaihoek van het label in SVG-graden.
 *
 *  Bij een radiaal label loopt de tekst van het midden naar de rand toe; bij
 *  een dwars label staat de tekst zoals op een echt rad. Op de linkerhelft
 *  wordt het label omgedraaid, zodat het nooit ondersteboven staat.
 */
export function labelRotation(text: SegmentText): number {
  if (text.orientation === 'radial') return text.angle - 90;

  const flipped = text.angle > 90 && text.angle < 270;
  return flipped ? text.angle + 180 : text.angle;
}
