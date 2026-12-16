import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAIN_PRIZE,
  DEFAULT_PRIZE_LIST,
  MAIN_PRIZE_ID,
  MAX_MAIN_PRIZE_CHANCE,
  MAX_PRIZE_CHANCE,
  autoChances,
  balanceChances,
  buildReel,
  distributeMainPrizeChance,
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
  winsMainPrize
} from '../src/prizes.ts';

/*  Een voorspelbare pseudo-randombron met een vaste seed (splitmix32). */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
    z = (z ^ (z >>> 15)) >>> 0;
    return z / 4294967296;
  };
}

function list(prizes, manual = false) {
  return { prizes, manual };
}

test('de standaardlijst heeft drie prijzen zonder vaste kansen', () => {
  assert.equal(DEFAULT_PRIZE_LIST.prizes.length, 3);
  assert.equal(DEFAULT_PRIZE_LIST.manual, false);
  assert.ok(DEFAULT_PRIZE_LIST.prizes.every((prize) => prize.chance === null));
});

test('prijzen zonder naam tellen niet mee', () => {
  const prizes = namedPrizes([
    { id: 'a', name: 'Kerstbol', chance: null },
    { id: 'b', name: '   ', chance: null },
    { id: 'c', name: '', chance: null }
  ]);
  assert.equal(prizes.length, 1);
  assert.equal(prizes[0].id, 'a');
});

test('automatisch verdelen geeft elke prijs evenveel', () => {
  const chances = autoChances([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null },
    { id: 'c', name: 'C', chance: null }
  ]);
  assert.ok(Math.abs(chances[0] - chances[1]) < 0.0001, 'prijzen krijgen niet evenveel');
  assert.ok(Math.abs(chances[1] - chances[2]) < 0.0001, 'prijzen krijgen niet evenveel');
});

test('automatisch verdelen telt precies op tot honderd procent', () => {
  for (const count of [1, 2, 3, 4, 7, 11, 20]) {
    const prizes = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}`, chance: null }));
    const totaal = autoChances(prizes).reduce((sum, chance) => sum + chance, 0);
    assert.ok(Math.abs(totaal - 100) < 0.000001, `totaal is ${totaal} bij ${count} prijzen`);
  }
});

test('automatisch verdelen over een lege lijst geeft niets', () => {
  assert.deepEqual(autoChances([]), []);
  assert.deepEqual(resolvedChances(list([])), []);
});

test('het totaal van de automatische verdeling is honderd procent', () => {
  const total = totalChance(list([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null },
    { id: 'c', name: 'C', chance: null }
  ]));
  assert.ok(Math.abs(total - 100) < 0.000001, `totaal is ${total}`);
});

test('handmatige kansen worden overgenomen', () => {
  const kansen = resolvedChances(list([
    { id: 'a', name: 'A', chance: 70 },
    { id: 'b', name: 'B', chance: 30 }
  ], true));
  assert.deepEqual(kansen, [70, 30]);
});

test('een handmatige kans wordt begrensd op nul en honderd', () => {
  const kansen = resolvedChances(list([
    { id: 'a', name: 'A', chance: 150 },
    { id: 'b', name: 'B', chance: -20 }
  ], true));
  assert.deepEqual(kansen, [MAX_PRIZE_CHANCE, 0]);
});

test('overstappen van automatisch naar handmatig behoudt de verdeling', () => {
  const automatisch = list([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null }
  ]);
  const handmatig = useManualChances(automatisch);
  assert.equal(handmatig.manual, true);
  assert.deepEqual(resolvedChances(handmatig), [50, 50]);
});

test('overstappen van handmatig naar automatisch wist de kansen', () => {
  const handmatig = list([
    { id: 'a', name: 'A', chance: 70 },
    { id: 'b', name: 'B', chance: 30 }
  ], true);
  const automatisch = useAutoChances(handmatig);
  assert.equal(automatisch.manual, false);
  assert.ok(automatisch.prizes.every((prize) => prize.chance === null));
  assert.ok(Math.abs(totalChance(automatisch) - 100) < 0.000001);
});

test('één prijs handmatig maken zet de lijst op handmatig', () => {
  const resultaat = setPrizeChance(list([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null }
  ]), 'a', 60);
  assert.equal(resultaat.manual, true);
  assert.equal(resultaat.prizes[0].chance, 60);
  assert.equal(resultaat.prizes[1].chance, null);
});

test('één prijs op automatisch zetten wist alleen die kans', () => {
  const resultaat = setPrizeChance(list([
    { id: 'a', name: 'A', chance: 60 },
    { id: 'b', name: 'B', chance: 40 }
  ], true), 'a', null);
  assert.equal(resultaat.prizes[0].chance, null);
  assert.equal(resultaat.prizes[1].chance, 40);
});

test('het aanpassen van één kans laat de andere kansen ongemoeid', () => {
  const resultaat = updatePrizeChance(list([
    { id: 'a', name: 'A', chance: 60 },
    { id: 'b', name: 'B', chance: 40 }
  ], true), 'a', 80);
  assert.equal(resultaat.prizes[0].chance, 80);
  assert.equal(resultaat.prizes[1].chance, 40);
});

test('het balanceren maakt het totaal precies honderd procent', () => {
  const resultaat = balanceChances(list([
    { id: 'a', name: 'A', chance: 33.3 },
    { id: 'b', name: 'B', chance: 33.3 },
    { id: 'c', name: 'C', chance: 33.3 }
  ], true));

  const totaal = totalChance(resultaat);
  assert.ok(Math.abs(totaal - 100) < 0.0001, `totaal is ${totaal}`);
});

test('het balanceren verandert de eerste kansen niet', () => {
  const resultaat = balanceChances(list([
    { id: 'a', name: 'A', chance: 33.3 },
    { id: 'b', name: 'B', chance: 33.3 },
    { id: 'c', name: 'C', chance: 33.3 }
  ], true));

  assert.equal(resultaat.prizes[0].chance, 33.3);
  assert.equal(resultaat.prizes[1].chance, 33.3);
});

test('het balanceren doet niets als het totaal al klopt', () => {
  const originele = list([
    { id: 'a', name: 'A', chance: 50 },
    { id: 'b', name: 'B', chance: 50 }
  ], true);
  const resultaat = balanceChances(originele);
  assert.equal(resultaat.prizes[0].chance, 50);
  assert.equal(resultaat.prizes[1].chance, 50);
});
test('het balanceren laat een automatische lijst ongemoeid', () => {
  const originele = list([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null }
  ]);
  const resultaat = balanceChances(originele);
  assert.equal(resultaat.manual, false);
  assert.ok(resultaat.prizes.every((prize) => prize.chance === null));
});

test('het balanceren negeert lege prijzen', () => {
  const resultaat = balanceChances(list([
    { id: 'a', name: 'A', chance: 60 },
    { id: 'leeg', name: '', chance: 40 }
  ], true));

  assert.ok(Math.abs(totalChance(resultaat) - 100) < 0.0001, `totaal is ${totalChance(resultaat)}`);
});

test('de trekking volgt de kansen van de prijzen', () => {
  const prijzen = list([
    { id: 'a', name: 'A', chance: 90 },
    { id: 'b', name: 'B', chance: 10 }
  ], true);

  let a = 0;
  let b = 0;
  const random = seededRandom(42);

  for (let i = 0; i < 20000; i += 1) {
    const prijs = pickPrize(prijzen, random);
    if (prijs.id === 'a') a += 1;
    else b += 1;
  }

  const percentageA = (a / 20000) * 100;
  assert.ok(Math.abs(percentageA - 90) < 1, `A kreeg ${percentageA}% in plaats van 90%`);
  assert.ok(Math.abs((b / 20000) * 100 - 10) < 1, 'B kreeg niet 10%');
});

test('gelijke kansen geven elke prijs evenveel', () => {
  const prijzen = list([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null },
    { id: 'c', name: 'C', chance: null }
  ]);

  const tellingen = { a: 0, b: 0, c: 0 };
  const random = seededRandom(7);

  for (let i = 0; i < 30000; i += 1) {
    tellingen[pickPrize(prijzen, random).id] += 1;
  }

  for (const id of ['a', 'b', 'c']) {
    const percentage = (tellingen[id] / 30000) * 100;
    assert.ok(Math.abs(percentage - 33.33) < 1, `${id} kreeg ${percentage}% in plaats van 33,3%`);
  }
});

test('met één prijs krijgt iedereen die prijs', () => {
  const prijzen = list([{ id: 'a', name: 'Enige', chance: null }]);
  assert.equal(pickPrize(prijzen, seededRandom(1)).id, 'a');
  assert.equal(pickPrize(prijzen, seededRandom(99)).id, 'a');
});

test('zonder prijzen wordt er niets gekozen', () => {
  assert.equal(pickPrize(list([]), seededRandom(1)), null);
});

test('bij alle kansen nul valt de keuze op de eerste prijs', () => {
  const prijzen = list([
    { id: 'a', name: 'A', chance: 0 },
    { id: 'b', name: 'B', chance: 0 }
  ], true);
  assert.equal(pickPrize(prijzen, seededRandom(1)).id, 'a');
});

test('de rol bevat elke prijs één keer', () => {
  const rol = buildReel(list([
    { id: 'a', name: 'Kerstbol', chance: null },
    { id: 'b', name: 'Kerstster', chance: null },
    { id: 'c', name: 'Sinterklaas', chance: null }
  ]), 'b', seededRandom(3));

  assert.equal(rol.length, 3);
  assert.deepEqual(rol.map((item) => item.label).sort(), ['Kerstbol', 'Kerstster', 'Sinterklaas']);
});

test('de winnende prijs staat op de rol', () => {
  const rol = buildReel(list([
    { id: 'a', name: 'Kerstbol', chance: null },
    { id: 'b', name: 'Kerstster', chance: null }
  ]), 'b', seededRandom(5));

  const winnaar = rol.filter((item) => item.winner);
  assert.equal(winnaar.length, 1);
  assert.equal(winnaar[0].label, 'Kerstster');
});

test('zonder winnaar heeft de rol geen winnaar', () => {
  const rol = buildReel(list([{ id: 'a', name: 'Kerstbol', chance: null }]), null, seededRandom(5));
  assert.equal(rol.filter((item) => item.winner).length, 0);
});

test('de positie van de winnaar verschilt per trekking', () => {
  const prijzen = list([
    { id: 'a', name: 'A', chance: null },
    { id: 'b', name: 'B', chance: null },
    { id: 'c', name: 'C', chance: null },
    { id: 'd', name: 'D', chance: null },
    { id: 'e', name: 'E', chance: null }
  ]);

  const posities = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const rol = buildReel(prijzen, 'e', seededRandom(seed));
    posities.add(rol.findIndex((item) => item.winner));
  }
  assert.ok(posities.size > 1, 'de winnaar staat altijd op dezelfde plek');
});

test('de rol is leeg zonder prijzen', () => {
  assert.deepEqual(buildReel(list([]), null, seededRandom(1)), []);
});

test('nieuwe prijzen krijgen een uniek id', () => {
  const bestaande = [
    { id: 'p1', name: 'A', chance: null },
    { id: 'p2', name: 'B', chance: null }
  ];
  assert.equal(makePrizeId(bestaande), 'p3');
  assert.equal(makePrizeId([...bestaande, { id: 'p3', name: 'C', chance: null }]), 'p4');
});

test('de namen op de rol zijn zonder spaties aan de randen', () => {
  const rol = buildReel(list([{ id: 'a', name: '  Kerstbol  ', chance: null }]), null, seededRandom(1));
  assert.equal(rol[0].label, 'Kerstbol');
});

/*
 *  De hoofdprijs.
 */

const hoofd = { name: 'Hooftprijs', chance: 1 };
const driePrijzen = list([
  { id: 'a', name: 'Chocolade', chance: 80 },
  { id: 'b', name: 'Boek', chance: 15 },
  { id: 'c', name: 'Speelgoed', chance: 5 }
], true);

test('zonder naam is er geen hoofdprijs', () => {
  assert.equal(hasMainPrize({ name: '', chance: 1 }), false);
  assert.equal(mainPrizeChance({ name: '', chance: 1 }), 0);
});

test('zonder kans is er geen hoofdprijs', () => {
  assert.equal(hasMainPrize({ name: 'Hooftprijs', chance: 0 }), false);
  assert.equal(mainPrizeChance({ name: 'Hooftprijs', chance: 0 }), 0);
});

test('een hoofdprijs met naam en kans telt mee', () => {
  assert.equal(hasMainPrize(hoofd), true);
  assert.equal(mainPrizeChance(hoofd), 1);
});

test('de kans op de hoofdprijs is nooit meer dan de helft', () => {
  assert.equal(mainPrizeChance({ name: 'Hooftprijs', chance: 90 }), 50);
});

test('de hoofdprijs neemt zijn deel van de kansen van de gewone prijzen', () => {
  /*
   *  Dit is de procentuele verdeling binnen de winnende trekkingen: 1%
   *  gaat van de gewone prijzen af. 80/15/5 wordt 79,2/14,85/4,95.
   */
  const chances = distributeMainPrizeChance(driePrijzen, hoofd);

  assert.ok(Math.abs(chances[0] - 79.2) < 0.001, `eerste prijs is ${chances[0]}`);
  assert.ok(Math.abs(chances[1] - 14.85) < 0.001, `tweede prijs is ${chances[1]}`);
  assert.ok(Math.abs(chances[2] - 4.95) < 0.001, `derde prijs is ${chances[2]}`);
});

test('de kansen van de gewone prijzen blijven op 99 procent samen', () => {
  const chances = distributeMainPrizeChance(driePrijzen, hoofd);
  const totaal = chances.reduce((sum, chance) => sum + chance, 0);

  assert.ok(Math.abs(totaal - 99) < 0.0001, `het totaal is ${totaal}`);
});

test('zonder hoofdprijs veranderen de kansen niet', () => {
  const zonder = effectiveChances(driePrijzen, { name: '', chance: 0 });
  const origineel = resolvedChances(driePrijzen);

  assert.deepEqual(zonder, origineel);
});

test('de hoofdprijs pakt evenredig van alle prijzen', () => {
  /*
   *  Twee prijzen van 50/50 met 10% hoofdprijs worden 45/45.
   */
  const twee = list([
    { id: 'a', name: 'A', chance: 50 },
    { id: 'b', name: 'B', chance: 50 }
  ], true);
  const chances = distributeMainPrizeChance(twee, { name: 'Hooftprijs', chance: 10 });

  assert.ok(Math.abs(chances[0] - 45) < 0.001, `eerste prijs is ${chances[0]}`);
  assert.ok(Math.abs(chances[1] - 45) < 0.001, `tweede prijs is ${chances[1]}`);
});

test('de hoofdprijs komt vaker voor dan de gewone prijzen bij een hoge kans', () => {
  /*
   *  Met 40% hoofdprijs en twee prijzen van 50/50 is de hoofdprijs met
   *  40% van de trekkingen net zo waarschijnlijk als een gewone prijs.
   */
  const twee = list([
    { id: 'a', name: 'A', chance: 50 },
    { id: 'b', name: 'B', chance: 50 }
  ], true);
  const chances = effectiveChances(twee, { name: 'Hooftprijs', chance: 40 });

  assert.ok(Math.abs(chances[0] - 30) < 0.001, `eerste prijs is ${chances[0]}`);
  assert.ok(Math.abs(chances[1] - 30) < 0.001, `tweede prijs is ${chances[1]}`);
});

test('precies op de doeltijd geeft de hoofdprijs', () => {
  const gewonnen = winsMainPrize({ deviation: 0, main: hoofd, tolerance: 0.05 });
  assert.equal(gewonnen, true);
});

test('binnen de afwijking geeft de hoofdprijs', () => {
  assert.equal(winsMainPrize({ deviation: 0.04, main: hoofd, tolerance: 0.05 }), true);
  assert.equal(winsMainPrize({ deviation: -0.04, main: hoofd, tolerance: 0.05 }), true);
});

test('buiten de afwijking geeft geen hoofdprijs', () => {
  assert.equal(winsMainPrize({ deviation: 0.06, main: hoofd, tolerance: 0.05 }), false);
  assert.equal(winsMainPrize({ deviation: 0.5, main: hoofd, tolerance: 0.05 }), false);
});

test('zonder hoofdprijs win je die nooit', () => {
  assert.equal(winsMainPrize({ deviation: 0, main: { name: '', chance: 1 }, tolerance: 0.05 }), false);
});

test('met een afwijking van nul moet je precies stoppen', () => {
  assert.equal(winsMainPrize({ deviation: 0, main: hoofd, tolerance: 0 }), true);
  assert.equal(winsMainPrize({ deviation: 0.001, main: hoofd, tolerance: 0 }), false);
});

test('de trekking kan de hoofdprijs opleveren', () => {
  /*
   *  Met een randombron die net onder de kans van de hoofdprijs blijft,
   *  moet de hoofdprijs gekozen worden.
   */
  const prijs = pickPrize(driePrijzen, () => 0.005, hoofd);

  assert.equal(prijs?.id, MAIN_PRIZE_ID);
  assert.equal(prijs?.name, 'Hooftprijs');
});

test('de hoofdprijs wint in een procent van de winnende trekkingen', () => {
  /*
   *  Dit is de klacht die we moeten voorkomen: de hoofdprijs mag niet in
   *  alle trekkingen zitten, maar alleen in het percentage dat is
   *  ingesteld.
   */
  let hoofdprijzen = 0;
  const trekkingen = 20000;

  for (let i = 0; i < trekkingen; i += 1) {
    const prijs = pickPrize(driePrijzen, seededRandom(i + 1), hoofd);
    if (prijs?.id === MAIN_PRIZE_ID) hoofdprijzen += 1;
  }

  const percentage = (hoofdprijzen / trekkingen) * 100;

  assert.ok(percentage > 0.5, `de hoofdprijs komt in ${percentage.toFixed(2)}% voor`);
  assert.ok(percentage < 1.5, `de hoofdprijs komt in ${percentage.toFixed(2)}% voor`);
});

test('zonder hoofdprijs komt de trekking nooit op de hoofdprijs', () => {
  const prijs = pickPrize(driePrijzen, () => 0.0001, { name: '', chance: 0 });

  assert.notEqual(prijs?.id, MAIN_PRIZE_ID);
});

test('de hoofdprijs staat op de rol', () => {
  const rol = buildReel(driePrijzen, MAIN_PRIZE_ID, seededRandom(1), hoofd);

  assert.ok(rol.some((item) => item.label === 'Hooftprijs'), 'de hoofdprijs staat niet op de rol');
});

test('de hoofdprijs staat niet op de rol zonder hoofdprijs', () => {
  const rol = buildReel(driePrijzen, null, seededRandom(1), { name: '', chance: 0 });

  assert.ok(!rol.some((item) => item.label === 'Hooftprijs'), 'de hoofdprijs staat op de rol');
});

test('de winnaar op de rol is de hoofdprijs', () => {
  const rol = buildReel(driePrijzen, MAIN_PRIZE_ID, seededRandom(1), hoofd);
  const winnaars = rol.filter((item) => item.winner);

  assert.equal(winnaars.length, 1);
  assert.equal(winnaars[0].label, 'Hooftprijs');
});

/*
 *  De vinkje van de hoofdprijs.
 */

test('een uitgeschakelde hoofdprijs telt niet mee', () => {
  const uit = { name: 'Hooftprijs', chance: 1, enabled: false };

  assert.equal(hasMainPrize(uit), false);
  assert.equal(mainPrizeChance(uit), 0);
});

test('een uitgeschakelde hoofdprijs geeft de gewone prijzen hun kans terug', () => {
  const aan = { name: 'Hooftprijs', chance: 1, enabled: true };
  const uit = { name: 'Hooftprijs', chance: 1, enabled: false };

  const metAan = effectiveChances(driePrijzen, aan);
  const metUit = effectiveChances(driePrijzen, uit);

  assert.deepEqual(metUit, [80, 15, 5]);
  assert.notDeepEqual(metAan, metUit);
});

test('zonder vinkje is de hoofdprijs aan', () => {
  /*
   *  Oude installaties hebben geen vinkje. Daar was de hoofdprijs actief
   *  zodra er een naam stond.
   */
  assert.equal(hasMainPrize({ name: 'Hooftprijs', chance: 1 }), true);
  assert.equal(hasMainPrize({ name: '', chance: 1 }), false);
});

test('een uitgeschakelde hoofdprijs win je nooit', () => {
  const uit = { name: 'Hooftprijs', chance: 1, enabled: false };

  assert.equal(winsMainPrize({ deviation: 0, main: uit, tolerance: 0.05 }), false);
});

test('een uitgeschakelde hoofdprijs komt niet op de rol', () => {
  const rol = buildReel(driePrijzen, MAIN_PRIZE_ID, seededRandom(1), {
    name: 'Hooftprijs',
    chance: 1,
    enabled: false
  });

  assert.ok(!rol.some((item) => item.label === 'Hooftprijs'), 'de hoofdprijs staat op de rol');
});

test('de trekking kan de uitgeschakelde hoofdprijs niet opleveren', () => {
  const prijs = pickPrize(driePrijzen, () => 0.0001, {
    name: 'Hooftprijs',
    chance: 50,
    enabled: false
  });

  assert.notEqual(prijs?.id, MAIN_PRIZE_ID);
});

test('een opgeslagen hoofdprijs zonder vinkje blijft aan', () => {
  const gelezen = readMainPrize({ name: 'Hooftprijs', chance: 1 });

  assert.equal(gelezen.enabled, true);
  assert.equal(gelezen.name, 'Hooftprijs');
  assert.equal(gelezen.chance, 1);
});

test('een opgeslagen uitgeschakelde hoofdprijs blijft uit', () => {
  const gelezen = readMainPrize({ name: 'Hooftprijs', chance: 1, enabled: false });

  assert.equal(gelezen.enabled, false);
});

test('zonder opgeslagen hoofdprijs krijg je de standaard', () => {
  const gelezen = readMainPrize(undefined);

  assert.equal(gelezen.name, DEFAULT_MAIN_PRIZE.name);
  assert.equal(gelezen.chance, DEFAULT_MAIN_PRIZE.chance);
  assert.equal(gelezen.enabled, DEFAULT_MAIN_PRIZE.enabled);
});

test('de kans van een opgeslagen hoofdprijs blijft binnen de grenzen', () => {
  const gelezen = readMainPrize({ name: 'Hooftprijs', chance: 900 });

  assert.equal(gelezen.chance, MAX_MAIN_PRIZE_CHANCE);
});
