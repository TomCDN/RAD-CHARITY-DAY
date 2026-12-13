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
 *  De plek waar het rad stopt. Het winnende vak loopt van `start` tot `end`
 *  in graden, met 0 degraad aan de bovenkant en met de klok mee.
 *
 *  De landing ligt willekeurig binnen het vak, maar niet op de rand. Zo ziet
 *  elke trekking er anders uit en blijft de uitkomst gegarandeerd het vak dat
 *  daadwerkelijk gewonnen is.
 */
export function landingAngle(options: {
  isWinner: boolean;
  prizePercent: number;
  random?: RandomSource;
}): number {
  const random = options.random ?? defaultRandom;
  const prizeSweep = clamp(options.prizePercent, 0, 100) * 3.6;
  const start = options.isWinner ? 0 : prizeSweep;
  const end = options.isWinner ? prizeSweep : 360;
  const size = end - start;

  if (size <= 0.5) return (start + end) / 2;

  const margin = size * EDGE_MARGIN_RATIO;
  return start + margin + random() * (size - 2 * margin);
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
  random?: RandomSource;
}): SpinPlan {
  const random = options.random ?? defaultRandom;
  const landing = landingAngle({
    isWinner: options.isWinner,
    prizePercent: options.prizePercent,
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
 *  Past het label dwars over de boog van het vak?
 *
 *  De marge zorgt dat de rechte tekst niet netjes tegen de rand van het vak
 *  aan ligt: op een gebogen vak steekt een rechte tekst anders toch een
 *  stukje uit.
 */
function fitsTangential(sweep: number, label: string) {
  const arcLength = (sweep * Math.PI) / 180 * BASE_RADIUS;
  return textWidthPerFontSize(label) * MAX_FONT_SIZE <= arcLength * 0.9;
}

/*
 *  Legt één label neer. De richting wordt al door de caller bepaald, zodat
 *  beide labels van het rad dezelfde stijl hebben.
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
    const arcLength = (sweep * Math.PI) / 180 * BASE_RADIUS;
    const fontSize = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, arcLength / textWidthPerFontSize(options.label)));
    return { angle: middle, radius: BASE_RADIUS, fontSize, orientation: 'tangential' };
  }

  /*  Radiaal: het label loopt van het midden naar de rand. */
  const available = OUTER_RADIUS - HUB_RADIUS;
  const fontSize = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, available / textWidthPerFontSize(options.label)));
  return {
    angle: middle,
    radius: HUB_RADIUS + available / 2,
    fontSize,
    orientation: 'radial'
  };
}

/*
 *  Bepaalt de labels van beide vakken.
 *
 *  Elk vak kiest zelf zijn richting. Een breed vak krijgt de tekst dwars over
 *  de boog; een smal vak krijgt de tekst radiaal, omdat er dan simpelweg
 *  geen ruimte is om dwars te schrijven.
 */
export function computeWheelLabels(prizePercent: number): { prize: SegmentText; jammer: SegmentText } {
  const prizeSweep = clamp(prizePercent, 0, 100) * 3.6;
  const jammerSweep = 360 - prizeSweep;

  const orientationFor = (sweep: number, label: string): TextOrientation =>
    fitsTangential(sweep, label) ? 'tangential' : 'radial';

  return {
    prize: layoutLabel({
      startAngle: 0,
      endAngle: prizeSweep,
      label: 'PRIJS',
      orientation: orientationFor(prizeSweep, 'PRIJS')
    }),
    jammer: layoutLabel({
      startAngle: prizeSweep,
      endAngle: 360,
      label: 'JAMMER',
      orientation: orientationFor(jammerSweep, 'JAMMER')
    })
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
