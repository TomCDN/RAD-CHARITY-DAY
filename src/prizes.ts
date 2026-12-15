/*
 *  Prijzen en de woordrol.
 *
 *  Deze module is net als wheel-spin.ts vrij van React en van het DOM, zodat
 *  alle regels los te testen zijn.
 *
 *  De speler beheert zelf een lijst met prijzen. Per prijs kan hij een kans
 *  instellen. Laat hij die kans leeg, dan verdeelt het spel de kans
 *  automatisch: elke prijs krijgt evenveel, en de totalen komen op 100%.
 */

export type RandomSource = () => number;

/*  De maximale kans van één prijs. */
export const MAX_PRIZE_CHANCE = 100;

/*
 *  Eén prijs die je kunt winnen.
 */
export type Prize = {
  /*  De id van de prijs. Uniek binnen de lijst. */
  id: string;
  /*  De naam die op de woordrol verschijnt. */
  name: string;
  /*
   *  De kans op deze prijs, in procenten.
   *
   *  `null` betekent: het spel verdeelt de kans automatisch over de prijzen
   *  zonder eigen kans. Zulke prijzen krijgen allemaal evenveel.
   */
  chance: number | null;
};

/*
 *  De lijst met prijzen zoals die in de instellingen staat.
 */
export type PrizeList = {
  /*  De prijzen zelf. */
  prizes: Prize[];
  /*
   *  Zijn de kansen handmatig ingevuld? Zo nee, dan verdeelt het spel ze
   *  automatisch.
   */
  manual: boolean;
};

/*  De prijzen waarmee het spel begint. */
export const DEFAULT_PRIZES: Prize[] = [
  { id: 'p1', name: 'Kerstbol', chance: null },
  { id: 'p2', name: 'Kerstster', chance: null },
  { id: 'p3', name: 'Sinterklaas', chance: null }
];

export const DEFAULT_PRIZE_LIST: PrizeList = {
  prizes: DEFAULT_PRIZES,
  manual: false
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/*
 *  Maakt een uniek id voor een nieuwe prijs.
 */
export function makePrizeId(existing: Prize[]): string {
  let index = existing.length + 1;
  const taken = new Set(existing.map((prize) => prize.id));
  while (taken.has(`p${index}`)) index += 1;
  return `p${index}`;
}

/*
 *  De prijzen die een naam hebben. Lege namen tellen niet mee: je kunt gerust
 *  een lege regel overhouden terwijl je bezig bent met typen.
 */
export function namedPrizes(prizes: Prize[]): Prize[] {
  return prizes.filter((prize) => prize.name.trim().length > 0);
}

/*
 *  Verdeelt de kans automatisch over de prijzen.
 *
 *  Elke prijs krijgt evenveel. De laatste prijs krijgt het restje, zodat de
 *  totalen precies op 100% uitkomen en er geen afrondingsfout ontstaat.
 *
 *  Bij 3 prijzen wordt dat 33,3% / 33,3% / 33,4%. Bij 7 prijzen wordt het
 *  14,3% / 14,3% / 14,3% / 14,3% / 14,3% / 14,2% / 14,3%.
 */
export function autoChances(prizes: Prize[]): number[] {
  if (prizes.length === 0) return [];

  const base = 100 / prizes.length;
  const chances = prizes.map(() => base);

  /*
   *  Het laatste vak krijgt het verschil tussen 100% en de som van de rest.
   *  Zo blijft de som exact 100%, ook met veertig decimalen.
   */
  const rest = chances.slice(0, -1).reduce((sum, chance) => sum + chance, 0);
  chances[prizes.length - 1] = 100 - rest;

  return chances;
}

/*
 *  De kans van elke prijs, zoals die op het scherm staat.
 *
 *  Bij automatische verdeling krijgt elke prijs evenveel. Bij handmatige
 *  kansen worden de ingevulde waarden gebruikt.
 */
export function resolvedChances(list: PrizeList): number[] {
  const prizes = namedPrizes(list.prizes);
  if (prizes.length === 0) return [];

  if (!list.manual) return autoChances(prizes);

  return prizes.map((prize) => {
    if (prize.chance === null) return 0;
    return clamp(prize.chance, 0, MAX_PRIZE_CHANCE);
  });
}

/*
 *  Het totaal van de kansen. Dit is wat de speler ziet onder de prijzenlijst.
 */
export function totalChance(list: PrizeList): number {
  return resolvedChances(list).reduce((sum, chance) => sum + chance, 0);
}

/*
 *  Zet de kansen van alle prijzen op "automatisch".
 */
export function useAutoChances(list: PrizeList): PrizeList {
  return { prizes: list.prizes.map((prize) => ({ ...prize, chance: null })), manual: false };
}

/*
 *  Zet de kansen van alle prijzen op handmatig, met de huidige verdeling als
 *  beginwaarde. Zo gaat er niets verloren als je overstapt van automatisch
 *  naar handmatig.
 */
export function useManualChances(list: PrizeList): PrizeList {
  const current = resolvedChances(list);
  const prizes = namedPrizes(list.prizes);
  const namedIds = new Set(prizes.map((prize) => prize.id));

  return {
    manual: true,
    prizes: list.prizes.map((prize) => {
      if (!namedIds.has(prize.id)) return prize;
      const index = prizes.findIndex((item) => item.id === prize.id);
      return { ...prize, chance: Math.round(current[index] * 10) / 10 };
    })
  };
}

/*
 *  Maakt de kansen optel tot precies honderd procent.
 *
 *  Bij handmatige kansen kan het totaal door afronding net geen honderd zijn.
 *  De laatste prijs krijgt dan het verschil, zodat het totaal klopt.
 */
export function balanceChances(list: PrizeList): PrizeList {
  if (!list.manual) return list;

  const prizes = namedPrizes(list.prizes);
  if (prizes.length === 0) return list;

  const chances = resolvedChances(list);
  const namedIds = new Set(prizes.map((prize) => prize.id));

  /*
   *  Het totaal van de kansen op één decimal.
   */
  const totaal = chances.reduce((sum, chance) => sum + chance, 0);
  const verschil = Math.round((100 - totaal) * 10) / 10;
  if (verschil === 0) return list;

  /*
   *  Het verschil gaat naar de laatste prijs met een naam.
   */
  let laatsteId = '';
  for (const prijs of prizes) {
    if (namedIds.has(prijs.id)) laatsteId = prijs.id;
  }

  return {
    ...list,
    prizes: list.prizes.map((prize) => {
      if (prize.id !== laatsteId) return prize;
      const index = prizes.findIndex((item) => item.id === prize.id);
      const huidig = chances[index] ?? 0;
      return { ...prize, chance: Math.max(0, Math.round((huidig + verschil) * 10) / 10) };
    })
  };
}

/*
 *  Zet één prijs op handmatig of automatisch.
 */
export function setPrizeChance(list: PrizeList, id: string, chance: number | null): PrizeList {
  const manual = chance !== null || list.manual;

  return {
    manual,
    prizes: list.prizes.map((prize) => (prize.id === id ? { ...prize, chance } : prize))
  };
}

/*
 *  Past de kans van één prijs aan, met de andere kansen ongewijzigd.
 */
export function updatePrizeChance(list: PrizeList, id: string, chance: number): PrizeList {
  return {
    manual: true,
    prizes: list.prizes.map((prize) => (prize.id === id ? { ...prize, chance: clamp(chance, 0, MAX_PRIZE_CHANCE) } : prize))
  };
}

/*
 *  Verdeelt de kans op een winnaar over de prijzen.
 *
 *  De kans op "iets winnen" blijft wat het spel al berekende (uit de timing).
 *  Welke prijs je krijgt, hangt af van de kansen binnen die groep: bij 60%
 *  winkans en prijzen van 50/50 krijg je 30% van alle trekkingen de ene prijs
 *  en 30% de andere.
 */
export function pickPrize(list: PrizeList, random: RandomSource = Math.random): Prize | null {
  const prizes = namedPrizes(list.prizes);
  if (prizes.length === 0) return null;

  const chances = resolvedChances(list);
  const total = chances.reduce((sum, chance) => sum + chance, 0);

  /*
   *  Zijn alle kansen nul, of is er maar één prijs? Dan valt er niets te
   *  kiezen: iedereen krijgt dezelfde prijs.
   */
  if (total <= 0 || prizes.length === 1) return prizes[0];

  const roll = random() * total;
  let acc = 0;

  for (let i = 0; i < prizes.length; i += 1) {
    acc += chances[i];
    if (roll < acc) return prizes[i];
  }

  return prizes[prizes.length - 1];
}

/*
 *  De woordrol: de rij prijsnamen die langs het scherm scrolt.
 */
export type ReelItem = {
  /*  De tekst die op de rol staat. */
  label: string;
  /*  Is dit de prijs die gewonnen is? */
  winner: boolean;
};

/*
 *  Maakt de rij voor de woordrol.
 *
 *  De rij bestaat uit de prijsnamen, met de winnende prijs erin. De winnende
 *  prijs komt op een willekeurige plek, zodat het er telkens anders uitziet.
 */
export function buildReel(list: PrizeList, winnerId: string | null, random: RandomSource = Math.random): ReelItem[] {
  const prizes = namedPrizes(list.prizes);
  if (prizes.length === 0) return [];

  const items: ReelItem[] = prizes.map((prize) => ({
    label: prize.name.trim(),
    winner: prize.id === winnerId
  }));

  /*
   *  Zonder winnaar (de speler heeft niets gewonnen) tonen we gewoon de
   *  prijzen. De winnende prijs komt op een willekeurige plek, zodat de rol
   *  niet elke keer hetzelfde begint.
   */
  if (winnerId) {
    const winnerIndex = items.findIndex((item) => item.winner);
    if (winnerIndex > 0) {
      const [winner] = items.splice(winnerIndex, 1);
      const target = Math.floor(random() * items.length);
      items.splice(target, 0, winner);
    }
  }

  return items;
}
