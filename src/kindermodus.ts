/*
 *  De kindermodus: een makkelijker versie van het spel voor één ronde.
 *
 *  Net als prizes.ts en reel.ts is deze module vrij van React en van het DOM,
 *  zodat alle regels los te testen zijn.
 *
 *  De kindermodus heeft drie verschillen met de gewone modus:
 *
 *  1.  De kansverlaging per seconde afwijking is lager. Kinderen tellen
 *      minder nauwkeurig, dus ze verdienen het sneller.
 *  2.  Er is een eigen prijzenlijst met kindvriendelijke prijzen.
 *  3.  Er is geen hoofdprijs: die is alleen voor de volwassen modus.
 */

import type { PrizeList } from './prizes.ts';

/*
 *  De kindermodus.
 */
export type KidsMode = {
  /*  De eigen prijzenlijst van de kindermodus. */
  prizes: PrizeList;
  /*
   *  De kansverlaging per seconde afwijking.
   *
   *  Bij de gewone modus is dat 200: je verliest 2 procent per seconde
   *  dat je afwijkt. Bij kinderen is dat veel minder, zodat ze vaker
   *  winnen.
   */
  coefficient: number;
  /*
   *  Hoeveel seconden je maximaal mag afwijken en nog de hoofdprijs wint.
   *
   *  In de kindermodus is er geen hoofdprijs, dus dit staat op 0.
   */
  mainPrizeTolerance: number;
};

/*
 *  De standaard prijzen voor kinderen: klein, eenvoudig en meteen te
 *  begrijpen.
 */
export const DEFAULT_KIDS_PRIZE_LIST: PrizeList = {
  prizes: [
    { id: 'k1', name: 'Snoep', chance: null },
    { id: 'k2', name: 'Sticker', chance: null },
    { id: 'k3', name: 'Speelgoed', chance: null }
  ],
  manual: false
};

/*
 *  De kansverlaging per seconde afwijking in de kindermodus.
 *
 *  50 betekent: je verliest 50 procent per seconde afwijking. Bij een
 *  afwijking van 1 seconde heb je dan nog 50% kans. Dat is een stuk
 *  makkelijker dan de 200 van de gewone modus.
 */
export const DEFAULT_KIDS_COEFFICIENT = 50;

/*  De kindermodus zoals die van begin af is. */
export const DEFAULT_KIDS_MODE: KidsMode = {
  prizes: DEFAULT_KIDS_PRIZE_LIST,
  coefficient: DEFAULT_KIDS_COEFFICIENT,
  mainPrizeTolerance: 0
};

/*
 *  Is dit een geldige kindermodus?
 *
 *  Komt de instelling uit een oudere versie van het spel, dan vullen we
 *  de ontbrekende delen aan met de standaardwaarden.
 */
export function readKidsMode(saved: unknown): KidsMode {
  if (!saved || typeof saved !== 'object') return DEFAULT_KIDS_MODE;

  const value = saved as Partial<KidsMode>;
  const prizes = value.prizes;

  return {
    prizes:
      prizes && Array.isArray(prizes.prizes) && prizes.prizes.length > 0
        ? prizes
        : DEFAULT_KIDS_PRIZE_LIST,
    coefficient:
      typeof value.coefficient === 'number' && Number.isFinite(value.coefficient)
        ? Math.max(1, value.coefficient)
        : DEFAULT_KIDS_COEFFICIENT,
    mainPrizeTolerance: 0
  };
}

/*
 *  De kans op "iets winnen" in de kindermodus.
 *
 *  Net als in de gewone modus geldt: hoe dichterbij je stopt, hoe groter
 *  de kans. Alleen is de kansverlaging lager.
 */
export function calculateKidsWinChance(deviation: number, coefficient: number): number {
  const raw = 100 - coefficient * Math.abs(deviation);
  return Math.min(100, Math.max(5, raw));
}
