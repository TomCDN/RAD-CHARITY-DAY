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

/*
 *  De hoofdprijs: de prijs die je krijgt als je precies op de doeltijd
 *  stopt.
 */
export type MainPrize = {
  /*  De naam van de hoofdprijs. Leeg betekent: er is geen hoofdprijs. */
  name: string;
  /*
   *  De kans op de hoofdprijs, in procenten van alle trekkingen.
   *
   *  Die kans telt mee met het rad: het rad toont PRIJS-vakken die samen
   *  deze kans vormen. De overige prijzen worden procentueel evenredig
   *  kleiner gemaakt, zodat het totaal op 100% blijft.
   */
  chance: number;
  /*
   *  Staat de hoofdprijs aan?
   *
   *  Met deze vinkje kun je de hoofdprijs aanzetten terwijl de naam en de
   *  kans al ingevuld blijven staan. Zo hoef je de naam niet leeg te maken
   *  om de hoofdprijs tijdelijk uit te zetten.
   *
   *  Ontbreekt de vlag, dan is de hoofdprijs aan: dat was de situatie
   *  voordat de vinkje er was.
   */
  enabled?: boolean;
};

/*
 *  De id van de hoofdprijs. Die is geen echte prijs uit de lijst, maar heeft
 *  toch een id nodig om op de rol te kunnen staan.
 */
export const MAIN_PRIZE_ID = 'hoofdprijs';

/*  De kans op de hoofdprijs als er geen hoofdprijs is. */
export const NO_MAIN_PRIZE: MainPrize = { name: '', chance: 0, enabled: false };

/*  De standaard hoofdprijs. */
export const DEFAULT_MAIN_PRIZE: MainPrize = { name: 'Hoofdprijs', chance: 1, enabled: true };

/*
 *  De maximale kans op de hoofdprijs.
 *
 *  Bij meer dan de helft zou de rest van de prijzen nauwelijks nog kans
 *  krijgen. 50% is een grens: alles daarboven is grotendeels hoofdprijs.
 */
export const MAX_MAIN_PRIZE_CHANCE = 50;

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
 *  Heeft de speler een hoofdprijs ingesteld?
 *
 *  De hoofdprijs telt alleen mee als hij aanstaat én een naam heeft. Met
 *  het vinkje uit kun je de naam en de kans gewoon laten staan.
 */
export function hasMainPrize(main: MainPrize): boolean {
  if (main.enabled === false) return false;
  return main.name.trim().length > 0 && main.chance > 0;
}

/*
 *  De kans op de hoofdprijs, begrensd op wat zinnig is.
 */
export function mainPrizeChance(main: MainPrize): number {
  if (!hasMainPrize(main)) return 0;
  return clamp(main.chance, 0, MAX_MAIN_PRIZE_CHANCE);
}

/*
 *  Leest de opgeslagen hoofdprijs.
 *
 *  Oude installaties hebben geen vinkje: daar was de hoofdprijs actief
 *  zodra er een naam stond. Die krijgen de standaardwaarden aangevuld.
 */
export function readMainPrize(saved: unknown): MainPrize {
  if (!saved || typeof saved !== 'object') return DEFAULT_MAIN_PRIZE;

  const bron = saved as Partial<MainPrize>;
  const naam = typeof bron.name === 'string' ? bron.name : DEFAULT_MAIN_PRIZE.name;
  const kans = Number.isFinite(bron.chance) ? Number(bron.chance) : DEFAULT_MAIN_PRIZE.chance;

  return {
    name: naam,
    chance: clamp(kans, 0, MAX_MAIN_PRIZE_CHANCE),
    enabled: typeof bron.enabled === 'boolean'
      ? bron.enabled
      : naam.trim().length > 0 && kans > 0
  };
}

/*
 *  Verdeelt de kans op de hoofdprijs over de gewone prijzen.
 *
 *  De kans op de hoofdprijs is een deel van de winnende trekkingen: bij een
 *  kans van 1% gaat 1% van de trekkingen waarin je iets wint naar de
 *  hoofdprijs. De overige 99% gaat naar de gewone prijzen.
 *
 *  De gewone prijzen worden daardoor procentueel evenredig kleiner gemaakt.
 *  Bij een hoofdprijs van 1% en prijzen van 80/15/5 wordt dat:
 *
 *      79,2 / 14,85 / 4,95  en  1 voor de hoofdprijs
 *
 *  Zonder hoofdprijs verandert er niets.
 */
export function distributeMainPrizeChance(list: PrizeList, main: MainPrize): number[] {
  const chances = resolvedChances(list);
  if (chances.length === 0) return chances;

  const mainChance = mainPrizeChance(main);
  if (mainChance <= 0) return chances;

  /*
   *  De overgebleven kans voor de gewone prijzen.
   */
  const overig = 100 - mainChance;

  const totaal = chances.reduce((sum, chance) => sum + chance, 0);
  if (totaal <= 0) return chances;

  /*
   *  Evenredig kleiner maken. De laatste prijs krijgt het restje, zodat de
   *  som exact op 100% uitkomt en er geen afrondingsfout ontstaat.
   */
  const geschaald = chances.map((chance) => (chance / totaal) * overig);
  const rest = geschaald.slice(0, -1).reduce((sum, chance) => sum + chance, 0);
  geschaald[geschaald.length - 1] = overig - rest;

  return geschaald;
}

/*
 *  De kansen van de gewone prijzen, zoals ze in het spel gebruikt worden.
 *
 *  Dat is de eigen kans, of de automatische verdeling, met de kans op de
 *  hoofdprijs eraan afgepakt.
 */
export function effectiveChances(list: PrizeList, main: MainPrize = NO_MAIN_PRIZE): number[] {
  return distributeMainPrizeChance(list, main);
}

/*
 *  Heeft de speler de hoofdprijs gewonnen?
 *
 *  Dat is zo als de speler binnen de toegestane afwijking van de doeltijd
 *  stopt. Die afwijking is instelbaar: met 0 seconden moet je precies op
 *  de milliseconde stoppen.
 */
export function winsMainPrize(options: {
  deviation: number;
  main: MainPrize;
  tolerance: number;
}): boolean {
  if (!hasMainPrize(options.main)) return false;
  return Math.abs(options.deviation) <= Math.max(0, options.tolerance);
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
 *
 *  Met een hoofdprijs is het percentage daarvan binnen de winnende
 *  trekkingen: bij 1% hoofdprijs gaat 1% van de winningen naar de
 *  hoofdprijs en 99% naar de gewone prijzen. Die hoofdprijs wordt apart
 *  teruggegeven, want hij is geen gewone prijs uit de lijst.
 */
export function pickPrize(
  list: PrizeList,
  random: RandomSource = Math.random,
  main: MainPrize = NO_MAIN_PRIZE
): Prize | null {
  const prizes = namedPrizes(list.prizes);
  if (prizes.length === 0) return null;

  const mainChance = mainPrizeChance(main);
  const chances = resolvedChances(list);

  /*
   *  Zijn alle kansen nul, of is er maar één prijs? Dan valt er niets te
   *  kiezen: iedereen krijgt dezelfde prijs.
   */
  if (chances.reduce((sum, chance) => sum + chance, 0) <= 0 || prizes.length === 1) {
    return prizes[0];
  }

  /*
   *  Eerst de hoofdprijs: met 1% kans is er 1% van de winnende trekkingen
   *  de hoofdprijs.
   */
  if (mainChance > 0 && hasMainPrize(main)) {
    if (random() * 100 < mainChance) {
      return { id: MAIN_PRIZE_ID, name: main.name.trim(), chance: main.chance };
    }
  }

  /*
   *  De gewone prijzen verdelen de rest. Omdat de hoofdprijs zijn deel al
   *  heeft gekregen, blijft er 100 − hoofdprijs over.
   */
  const overig = 100 - mainChance;
  const totaal = chances.reduce((sum, chance) => sum + chance, 0);
  const roll = random() * overig;

  let acc = 0;
  for (let i = 0; i < prizes.length; i += 1) {
    acc += (chances[i] / totaal) * overig;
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
export function buildReel(
  list: PrizeList,
  winnerId: string | null,
  random: RandomSource = Math.random,
  main: MainPrize = NO_MAIN_PRIZE
): ReelItem[] {
  const prizes = namedPrizes(list.prizes);
  if (prizes.length === 0) return [];

  const items: ReelItem[] = prizes.map((prize) => ({
    label: prize.name.trim(),
    winner: prize.id === winnerId
  }));

  /*
   *  De hoofdprijs staat ook op de rol. Die is immers een van de prijzen
   *  die je kunt winnen.
   */
  if (hasMainPrize(main)) {
    items.push({ label: main.name.trim(), winner: MAIN_PRIZE_ID === winnerId });
  }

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
