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
 *  De y-waarden blijven bewust laag: met een hoge y-waarde is het meeste
 *  van de beweging al voorbij na een kwart van de tijd, en voelt de rol
 *  sneller aan dan hij is. Met deze curves loopt de rol rustig door en komt
 *  hij pas op het einde echt tot stilstand.
 */
export const REEL_CURVES: readonly (readonly [number, number, number, number])[] = [
  [0.25, 0.45, 0.35, 1],
  [0.2, 0.5, 0.3, 1],
  [0.3, 0.35, 0.4, 1],
  [0.35, 0.25, 0.4, 1],
  [0.28, 0.4, 0.32, 1],
  [0.32, 0.3, 0.45, 1],
  [0.4, 0.2, 0.45, 1],
  [0.38, 0.28, 0.42, 1]
];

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
 */
export function buildReelPlan(options: {
  winnerOffset: number;
  windowWidth: number;
  durationMs: number;
  random?: () => number;
}): ReelPlan {
  const random = options.random ?? Math.random;

  if (options.windowWidth <= 0) {
    return { items: [], durationMs: 0, endOffset: 0, curve: REEL_CURVES[0] };
  }

  const curveIndex = Math.min(REEL_CURVES.length - 1, Math.floor(random() * REEL_CURVES.length));

  return {
    items: [],
    durationMs: Math.max(1200, options.durationMs),
    endOffset: reelEndOffset({
      winnerOffset: options.winnerOffset,
      windowWidth: options.windowWidth
    }),
    curve: REEL_CURVES[curveIndex]
  };
}

/*
 *  De snelheid van de rol, in pixels per seconde.
 *
 *  De rol schuurt met deze snelheid door de namen. De duur bepaalt daarmee
 *  hoeveel prijzen er voorbijkomen: een langere rol toont meer namen.
 */
export const REEL_SPEED_PX_PER_SEC = 520;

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
   *  De afstand die de rol aflegt in de gegeven tijd, plus het venster zelf:
   *  de rol moet het venster volledig voorbijschuiven.
   */
  const distance = (durationMs / 1000) * REEL_SPEED_PX_PER_SEC;
  const nodig = distance + windowWidth;

  const namen = Math.ceil(nodig / itemWidth);
  const blokken = Math.ceil(namen / itemCount);

  /*
   *  Minstens twee blokken, zodat de winnaar niet meteen al in beeld is.
   */
  return Math.max(2, Math.min(blokken, 200));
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