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
 *  Het aantal vakken van het rad. Het rad bestaat uit wiggen van dezelfde
 *  grootte, afgewisseld PRIJS en JAMMER, net als een naamrad.
 *
 *  Het maximum is 20: bij 20 vakken is één PRIJS-vak precies 5%, de laagste
 *  kans die het spel kent. Met meer vakken zou het rad een lagere kans tonen
 *  dan de ondergrens van 5%.
 */
export const MIN_POCKET_COUNT = 8;
export const MAX_POCKET_COUNT = 20;
export const DEFAULT_POCKET_COUNT = 20;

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
 *  wijzer nooit precies op een grens tussen twee vakken terecht.
 */
const EDGE_MARGIN_RATIO = 0.15;

export type PocketKind = 'prize' | 'jammer';

/*
 *  Eén vak van het rad: een wig met één kleur. Twee vakken van dezelfde soort
 *  mogen aan elkaar grenzen; elk blijft een eigen zichtbaar vak.
 */
export type WheelPocket = {
  /*  De positie van het vak in het rad, vanaf 0. */
  index: number;
  kind: PocketKind;
  /*  De hoek in graden waarmee het vak begint. */
  startAngle: number;
  /*  De hoek in graden waarmee het vak eindigt. */
  endAngle: number;
  /*  De grootte van het vak in graden. */
  sweep: number;
};

export type Wheel = {
  /*  De vakken van het rad, in volgorde met de klok mee. */
  pockets: WheelPocket[];
  /*  Het aantal vakken van elke soort. */
  prizeCount: number;
  jammerCount: number;
  /*
   *  De kans die het rad daadwerkelijk weergeeft: het aantal PRIJS-vakken
   *  gedeeld door het totale aantal vakken. Dit is de waarheid: het scherm
   *  toont deze kans en de trekking gebruikt dezelfde waarde.
   */
  actualChance: number;
  /*
   *  Heeft het minimum een rol gespeeld? Dan stond het rad op meer PRIJS-
   *  vakken dan de winkans uit de timing vroeg. Dat is nuttig om te weten:
   *  zonder dit verschil te tonen lijkt het alsof het spel je een kans
   *  gaf die je niet verdiende.
   */
  raisedToMinimum: boolean;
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
 *  Verdeelt het rad in wiggen.
 *
 *  Alle vakken zijn even groot. Het aantal PRIJS-vakken volgt uit de winkans,
 *  waarna de soort met de minste vakken gelijkmatig over het rad wordt
 *  verdeeld met de andere soort ertussen. Zo wisselen PRIJS en JAMMER elkaar
 *  af, net als op een naamrad.
 *
 *  De kans die het rad weergeeft is het aantal PRIJS-vakken gedeeld door het
 *  totale aantal vakken. Dat is de enige waarheid: het scherm toont deze
 *  kans en de trekking gebruikt dezelfde waarde. Zo kan het scherm en het rad
 *  nooit tegen elkaar in lopen.
 */
export function buildWheel(options: {
  prizePercent: number;
  pocketCount?: number;
  /*
   *  De kleinste kans aan PRIJS-vakken die het rad mag hebben, in procenten.
   *
   *  Tel je verkeerd, dan vraagt de timing om weinig PRIJS-vakken. Met dit
   *  minimum krijgt het rad er alsnog meer. Zo blijft er ook bij slecht
   *  tellen iets te winnen.
   */
  minimumPrizePercent?: number;
}): Wheel {
  const total = clamp(Math.round(options.pocketCount ?? DEFAULT_POCKET_COUNT), MIN_POCKET_COUNT, MAX_POCKET_COUNT);
  const prizePercent = clamp(options.prizePercent, 0, MAX_WIN_CHANCE);

  /*
   *  Het minimum wordt begrensd op het aantal vakken dat het rad heeft.
   *  Vraag je meer dan 100%, dan kan het rad dat niet waarmaken.
   */
  const minimumPercent = clamp(options.minimumPrizePercent ?? 0, 0, MAX_WIN_CHANCE);

  /*  Het aantal vakken van elke soort. */
  let prizeCount = Math.round((total * prizePercent) / 100);
  let jammerCount = total - prizeCount;

  if (prizePercent >= 100) {
    prizeCount = total;
    jammerCount = 0;
  } else if (prizePercent > 0) {
    /*
     *  Er is altijd minstens één PRIJS-vak. Bij 20 vakken is dat precies 5%,
     *  de laagste kans die het spel kent; bij minder vakken ligt de kans van
     *  één vak hoger.
     */
    if (prizeCount === 0) {
      prizeCount = 1;
      jammerCount = total - 1;
    }
  } else {
    prizeCount = 0;
    jammerCount = total;
  }

  /*
   *  Het minimum: het rad krijgt minstens zoveel PRIJS-vakken als het
   *  minimum vraagt.
   */
  const minimumCount = Math.round((total * minimumPercent) / 100);
  let raisedToMinimum = false;
  if (minimumCount > prizeCount) {
    prizeCount = minimumCount;
    jammerCount = total - prizeCount;
    raisedToMinimum = true;
  }

  const actualChance = (prizeCount / total) * 100;

  /*  Alle vakken zijn even groot. */
  const pocketAngle = 360 / total;

  /*
   *  De volgorde. De soort met de minste vakken wordt gelijkmatig verspreid,
   *  met de andere soort ertussen.
   */
  const minority = prizeCount <= jammerCount ? 'prize' : 'jammer';
  const minorityCount = minority === 'prize' ? prizeCount : jammerCount;
  const majority = minority === 'prize' ? 'jammer' : 'prize';

  const order: PocketKind[] = new Array(total).fill(majority);

  if (minorityCount > 0) {
    const stap = total / minorityCount;
    for (let k = 0; k < minorityCount; k += 1) {
      const positie = Math.floor((k + 0.5) * stap);
      order[Math.min(positie, total - 1)] = minority;
    }
  }

  /*  Leg de vakken in die volgorde over het rad. */
  const pockets: WheelPocket[] = [];
  let angle = 0;

  for (const kind of order) {
    pockets.push({
      index: pockets.length,
      kind,
      startAngle: angle,
      endAngle: angle + pocketAngle,
      sweep: pocketAngle
    });

    angle += pocketAngle;
  }

  return {
    pockets,
    prizeCount,
    jammerCount,
    actualChance,
    raisedToMinimum
  };
}

/*
 *  De plek waar het rad stopt.
 *
 *  De landing ligt willekeurig binnen een vak van de juiste soort, maar
 *  nooit op de rand. Zo ziet elke trekking er anders uit en blijft de
 *  uitkomst gegarandeerd het vak dat daadwerkelijk gewonnen is.
 */
export function landingAngle(options: {
  isWinner: boolean;
  wheel: Wheel;
  random?: RandomSource;
}): number {
  const random = options.random ?? defaultRandom;
  const kind: PocketKind = options.isWinner ? 'prize' : 'jammer';
  const candidates = options.wheel.pockets.filter((pocket) => pocket.kind === kind);

  if (candidates.length === 0) {
    /*  Er is geen vak van deze soort; de landing valt op de eerste plek. */
    return 0;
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
  wheel: Wheel;
  currentRotation: number;
  baseDurationMs: number;
  random?: RandomSource;
}): SpinPlan {
  const random = options.random ?? defaultRandom;
  const landing = landingAngle({
    isWinner: options.isWinner,
    wheel: options.wheel,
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
 *  In welk vak staat de wijzer bij een gegeven rotatie?
 *  Geeft null terug als de hoek net op een grens tussen twee vakken ligt.
 */
export function pocketAtAngle(wheel: Wheel, angle: number): WheelPocket | null {
  const normalized = ((angle % 360) + 360) % 360;
  for (const pocket of wheel.pockets) {
    if (normalized >= pocket.startAngle && normalized < pocket.endAngle) return pocket;
  }
  return null;
}

/*
 *  Bepaalt hoe het label van een vak geplaatst moet worden.
 *
 *  Een breed vak krijgt de tekst dwars over de boog ("tangential"). Bij een
 *  smal vak past die tekst niet; dan loopt het label radiaal: van het midden
 *  van het rad naar de rand toe, zoals de namen op een naamrad.
 */
export type TextOrientation = 'tangential' | 'radial';

export type PocketLabel = {
  /*  De hoek in graden van het midden van het vak. */
  angle: number;
  /*  De afstand tot het midden van het rad. */
  radius: number;
  /*  De lettergrootte. */
  fontSize: number;
  /*  De richting waarin het label staat. */
  orientation: TextOrientation;
};

const HUB_RADIUS = 46;
const OUTER_RADIUS = 236;
const MAX_FONT_SIZE = 26;
const MIN_FONT_SIZE = 11;
const BASE_RADIUS = 150;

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
 *  Past het label dwars over het vak? Dat is alleen zo als er ook echt een
 *  leesbare lettergrootte in past.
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
}): PocketLabel {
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

  /*
   *  Radiaal: het label loopt van het midden naar de rand. De lettergrootte
   *  wordt begrensd door de hoogte van het vak, zodat de tekst niet buiten
   *  het vak komt te staan.
   */
  const radius = HUB_RADIUS + (OUTER_RADIUS - HUB_RADIUS) / 2;
  const available = OUTER_RADIUS - HUB_RADIUS;
  const roomteInVak = chordWidth(sweep, radius) * 0.8;
  const fontSize = Math.max(
    MIN_FONT_SIZE,
    Math.min(MAX_FONT_SIZE, available / textWidthPerFontSize(options.label), roomteInVak)
  );

  return {
    angle: middle,
    radius,
    fontSize,
    orientation: 'radial'
  };
}

/*
 *  De labels van alle vakken van het rad.
 *
 *  Elk vak krijgt zijn eigen label, net als op een naamrad. Een breed vak
 *  krijgt de tekst dwars over de boog; een smal vak krijgt de tekst radiaal.
 */
export function computeWheelLabels(wheel: Wheel): PocketLabel[] {
  return wheel.pockets.map((pocket) => {
    const label = pocket.kind === 'prize' ? 'PRIJS' : 'JAMMER';
    const orientation: TextOrientation = fitsTangential(pocket.sweep, label) ? 'tangential' : 'radial';

    return layoutLabel({
      startAngle: pocket.startAngle,
      endAngle: pocket.endAngle,
      label,
      orientation
    });
  });
}

/*
 *  De draaihoek van het label in SVG-graden.
 *
 *  Bij een radiaal label loopt de tekst van het midden naar de rand toe; bij
 *  een dwars label staat de tekst zoals op een echt rad. Op de onderste
 *  helft wordt het label omgedraaid, zodat het nooit ondersteboven staat.
 */
export function labelRotation(label: PocketLabel): number {
  const raw = label.orientation === 'radial'
    /*  Radiaal: op de onderste helft loopt de tekst de andere kant op. */
    ? (label.angle > 90 && label.angle < 270 ? label.angle + 90 : label.angle - 90)
    /*  Dwars: op de onderste helft staat de tekst omgedraaid. */
    : (label.angle > 90 && label.angle < 270 ? label.angle + 180 : label.angle);

  return ((raw % 360) + 360) % 360;
}