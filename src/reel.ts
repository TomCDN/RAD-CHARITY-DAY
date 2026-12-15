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
 */
export const REEL_CURVES: readonly (readonly [number, number, number, number])[] = [
  [0.15, 0.85, 0.25, 1],
  [0.08, 0.92, 0.2, 1],
  [0.22, 0.75, 0.3, 1],
  [0.05, 0.95, 0.15, 1]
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
 *  venster staat. Dat betekent: de rol schuift precies zover dat het middelpunt
 *  van het venster op het middelpunt van de winnende naam valt.
 *
 *  De rij bestaat uit herhaalde blokken met alle prijzen. De winnaar komt in
 *  het laatste blok te staan, zodat de rol genoeg te scrollen heeft.
 *
 *  `itemWidth` is de breedte van één naam en `windowWidth` de breedte van het
 *  rolvenster. Die waarden komen uit de browser, want ze hangen af van de
 *  schermgrootte.
 */
export function reelEndOffset(options: {
  items: ReelItem[];
  winnerIndex: number;
  itemWidth: number;
  windowWidth: number;
}): number {
  const { items, winnerIndex, itemWidth, windowWidth } = options;

  if (items.length === 0 || winnerIndex < 0) return 0;

  /*
   *  Het midden van de winnende naam, gemeten vanaf het begin van de rij.
   */
  const winnerCentre = winnerIndex * itemWidth + itemWidth / 2;

  /*
   *  De rol moet het midden van het venster precies op dat punt zetten. De
   *  strip wordt met translateX naar links geschoven, dus de te verschuiven
   *  afstand is het midden van de winnaar min het midden van het venster.
   */
  return winnerCentre - windowWidth / 2;
}

/*
 *  Maakt het volledige plan voor de rol.
 */
export function buildReelPlan(options: {
  items: ReelItem[];
  winnerIndex: number;
  durationMs: number;
  itemWidth: number;
  windowWidth: number;
  random?: () => number;
}): ReelPlan {
  const random = options.random ?? Math.random;
  const items = options.items;

  if (items.length === 0) {
    return { items, durationMs: 0, endOffset: 0, curve: REEL_CURVES[0] };
  }

  const curveIndex = Math.min(REEL_CURVES.length - 1, Math.floor(random() * REEL_CURVES.length));

  return {
    items,
    durationMs: Math.max(1200, options.durationMs),
    endOffset: reelEndOffset({
      items,
      winnerIndex: options.winnerIndex,
      itemWidth: options.itemWidth,
      windowWidth: options.windowWidth
    }),
    curve: REEL_CURVES[curveIndex]
  };
}

/*
 *  De namen die op de rol staan, in de volgorde waarin ze verschijnen.
 *
 *  De rij wordt herhaald tot er minstens drie volle blokken zijn, zodat de
 *  rol genoeg te scrollen heeft. De winnende prijs komt in het laatste blok.
 */
export function reelSequence(items: ReelItem[], minBlocks = 3): ReelItem[] {
  if (items.length === 0) return [];

  const blocks = Math.max(minBlocks, items.length);
  const sequence: ReelItem[] = [];

  for (let block = 0; block < blocks; block += 1) {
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