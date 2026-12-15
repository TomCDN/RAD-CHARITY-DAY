/*
 *  De woordrol: de rij prijsnamen die over het scherm scrolt.
 *
 *  Net als prizes.ts is deze module vrij van React. De wiskunde is los
 *  getest; alleen het meten van de breedtes gebeurt in de browser.
 */

import type { ReelItem } from './prizes';

export type ReelPlan = {
  /*  De rij die over het scherm scrolt. */
  items: ReelItem[];
  /*  De totale duur van de rol in milliseconden. */
  durationMs: number;
  /*  De eindstand, in pixels. */
  endOffset: number;
  /*  De remcurve (cubic-bezier) waarmee de rol afremt. */
  curve: readonly [number, number, number, number];
};

/*
 *  De remcurves van de rol. De rol moet er niet altijd hetzelfde uitzien,
 *  dus elke trekking kiest een eigen curve.
 *
 *  De curves hebben allemaal een vlak begin (y1 ≈ x1): de rol begint meteen
 *  op volle snelheid, zodat de woorden snel langs gaan. Aan het einde loopt
 *  de curve flink terug (y2 ruim onder 1): dat is de rem, waarmee de rol
 *  landt.
 *
 *  Met een vlak begin is na een kwart van de tijd al ongeveer een derde
 *  van de weg afgelegd, en blijft de rol daarna netjes doorrollen tot hij
 *  in de laatste seconden afremt.
 */
export const REEL_CURVES: readonly (readonly [number, number, number, number])[] = [
  [0.4, 0.45, 0.6, 1],
  [0.45, 0.5, 0.62, 1],
  [0.35, 0.4, 0.58, 1],
  [0.5, 0.55, 0.65, 1],
  [0.42, 0.48, 0.63, 1],
  [0.38, 0.42, 0.56, 1],
  [0.48, 0.52, 0.68, 1],
  [0.32, 0.36, 0.54, 1]
];

/*
 *  Kiest een remcurve voor de rol.
 *
 *  Elke trekking krijgt een eigen curve, zodat de rol niet elke keer hetzelfde
 *  eruitziet.
 */
export function pickReelCurve(
  random: () => number = Math.random
): readonly [number, number, number, number] {
  const index = Math.min(REEL_CURVES.length - 1, Math.max(0, Math.floor(random() * REEL_CURVES.length)));
  return REEL_CURVES[index];
}

/*
 *  Het onderdeel van een cubic-bezier op een gegeven parameter t.
 */
function bezier(t: number, p1: number, p2: number): number {
  const c = 1 - t;
  return 3 * c * c * t * p1 + 3 * c * t * t * p2 + t * t * t;
}

/*
 *  De voortgang van de rol op een gegeven moment.
 *
 *  Net als het rad remt ook de rol af: hij schiet eerst snel door de prijzen
 *  en komt langzaam tot stilstand.
 */
export function reelProgress(progress: number, curve: readonly [number, number, number, number]): number {
  const [x1, y1, x2, y2] = curve;
  const clamped = Math.min(1, Math.max(0, progress));

  let t = clamped;

  for (let i = 0; i < 8; i += 1) {
    const slope = 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (slope === 0) break;
    t -= (bezier(t, x1, x2) - clamped) / slope;
    t = Math.min(1, Math.max(0, t));
  }

  return bezier(t, y1, y2);
}

/*
 *  De eindstand van de rol.
 *
 *  De rol stopt zo dat de winnende prijs precies in het midden van het
 *  venster staat. De rol wordt met translateX naar links geschoven, dus de
 *  te verschuiven afstand is:
 *
 *      midden van de winnaar − midden van het venster
 *
 *  `winnerOffset` is de positie van het midden van de winnende naam, gemeten
 *  in de DOM. Die waarde is altijd kloppen: de CSS bepaalt hoe breed een
 *  naam is, niet de wiskunde.
 */
export function reelEndOffset(options: {
  winnerOffset: number;
  windowWidth: number;
}): number {
  const { winnerOffset, windowWidth } = options;

  if (windowWidth <= 0) return 0;

  return winnerOffset - windowWidth / 2;
}

/*
 *  Maakt het volledige plan voor de rol.
 *
 *  De curve kan meegegeven worden. Die is al gekozen toen de rij werd
 *  samengesteld, want die bepaalt hoeveel de rol aflegt in de gegeven tijd.
 */
export function buildReelPlan(options: {
  winnerOffset: number;
  windowWidth: number;
  durationMs: number;
  curve?: readonly [number, number, number, number];
  random?: () => number;
}): ReelPlan {
  const random = options.random ?? Math.random;

  if (options.windowWidth <= 0) {
    return { items: [], durationMs: 0, endOffset: 0, curve: REEL_CURVES[0] };
  }

  const curve = options.curve ?? pickReelCurve(random);

  return {
    items: [],
    durationMs: Math.max(1200, options.durationMs),
    endOffset: reelEndOffset({
      winnerOffset: options.winnerOffset,
      windowWidth: options.windowWidth
    }),
    curve
  };
}

/*
 *  De snelheid van de rol, in pixels per seconde.
 *
 *  De rol schuurt met deze snelheid door de namen. De duur bepaalt daarmee
 *  hoeveel prijzen er voorbijkomen: een langere rol toont meer namen.
 *
 *  Dit is de snelheid in het rechte deel van de rol. Hij is gekozen op
 *  ongeveer drie namen per seconde: snel genoeg om echt te scrollen,
 *  maar de woorden blijven leesbaar.
 */
export const REEL_SPEED_PX_PER_SEC = 900;

/*
 *  Het deel van de topsnelheid dat de rol gemiddeld moet halen.
 *
 *  De rol remt af, dus hij is niet de hele tijd even snel. Dit getal geeft
 *  aan hoe snel hij gemiddeld moet zijn om echt te voelen alsof hij
 *  schuurt. De curve zorgt ervoor dat hij in het midden zelfs nog sneller
 *  is dan dit gemiddelde.
 */
export const REEL_MIN_AVERAGE_FACTOR = 0.7;

/*
 *  Het aantal blokken dat de rol nodig heeft voor een gegeven duur.
 *
 *  Bij drie prijzen is een blok maar drie namen. Zonder deze berekening zou
 *  de rol bij een korte duur in een halve seconde door het venster zijn. Met
 *  deze berekening schuurt de rol netjes lang door, ongeacht het aantal
 *  prijzen.
 */
export function reelBlocksForDuration(options: {
  durationMs: number;
  itemWidth: number;
  windowWidth: number;
  itemCount: number;
}): number {
  const { durationMs, itemWidth, windowWidth, itemCount } = options;

  /*
   *  Zonder bruikbare maten kunnen we niets berekenen. Dan nemen we een
   *  verstandig aantal blokken, zodat de rol altijd bruikbaar is.
   */
  if (itemCount <= 0) return 0;
  if (itemWidth <= 0 || windowWidth <= 0) return 8;

  /*
   *  De afstand die de rol nodig heeft om in de gegeven tijd snel genoeg
   *  te schuuren, plus het venster zelf: de rol moet het venster volledig
   *  voorbijschuiven.
   */
  const nodig = reelMinimumDistance(durationMs) + windowWidth;

  const namen = Math.ceil(nodig / itemWidth);
  const blokken = Math.ceil(namen / itemCount);

  /*
   *  Minstens twee blokken, zodat de winnaar niet meteen al in beeld is.
   */
  return Math.max(2, Math.min(blokken, 200));
}

/*
 *  De afstand die de rol minimaal moet afleggen in de gegeven tijd.
 *
 *  Wil je dat de rol lang duurt én dat de woorden snel langs gaan, dan moet
 *  hij genoeg weg afleggen. Hij remt onderweg af, dus hij haalt niet de
 *  volle snelheid: gemiddeld moet hij `REEL_MIN_AVERAGE_FACTOR` van de
 *  topsnelheid halen.
 */
export function reelMinimumDistance(durationMs: number): number {
  return (durationMs / 1000) * REEL_SPEED_PX_PER_SEC * REEL_MIN_AVERAGE_FACTOR;
}

/*
 *  De namen die op de rol staan, in de volgorde waarin ze verschijnen.
 *
 *  De rij bestaat uit de prijsnamen, herhaald tot er genoeg namen zijn voor
 *  de gewenste duur.
 *
 *  De winnaar komt in het laatste blok. Daarvoor komt er een extra blok
 *  zonder winnaar: anders staat de winnende prijs bij het begin al in beeld
 *  en weet je de uitkomst voordat de rol klaar is met draaien.
 */
export function reelSequence(items: ReelItem[], minBlocks = 8): ReelItem[] {
  if (items.length === 0) return [];

  const blocks = Math.max(minBlocks, items.length);
  const sequence: ReelItem[] = [];

  /*
   *  De aanloop: een heel blok met alleen de prijzen, zonder winnaar. Hier
   *  zie je nog niet welke prijs het gaat worden.
   */
  sequence.push(...items.map((item) => ({ label: item.label, winner: false })));

  /*
   *  Daarna de blokken met de winnaar erin. De winnaar komt in het laatste
   *  blok, zodat de rol nog kan doorschuiven.
   */
  for (let block = 1; block <= blocks; block += 1) {
    sequence.push(...items);
  }

  return sequence;
}

/*
 *  Op welke index staat de winnende prijs in de rij?
 *
 *  Bij een herhaalde rij staat de winnaar meerdere keren in de rij. We pakken
 *  de laatste, zodat de rol op de prijs kan stoppen in plaats van meteen
 *  al voorbij te schuiven.
 *
 *  Geeft -1 terug als er geen winnaar is.
 */
export function winnerPosition(items: ReelItem[]): number {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (items[i].winner) return i;
  }
  return -1;
}

/*
 *  Welke naam staat het dichtst bij het midden van het venster?
 *
 *  De app meet de namen in de DOM en geeft hier de middelpunten mee. Zo
 *  rekenen we de winnaar op één plek, en niet in de browser zelf.
 *
 *  Geeft -1 terug als de rij leeg is.
 */
export function closestToCenter(centers: number[], windowCenter: number): number {
  if (centers.length === 0) return -1;

  let beste = 0;
  let besteAfstand = Number.POSITIVE_INFINITY;

  for (let i = 0; i < centers.length; i += 1) {
    const afstand = Math.abs(centers[i] - windowCenter);
    if (afstand < besteAfstand) {
      besteAfstand = afstand;
      beste = i;
    }
  }

  return beste;
}