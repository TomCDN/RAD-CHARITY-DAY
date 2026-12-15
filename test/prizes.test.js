import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRIZE_LIST,
  MAX_PRIZE_CHANCE,
  autoChances,
  balanceChances,
  buildReel,
  makePrizeId,
  namedPrizes,
  pickPrize,
  resolvedChances,
  setPrizeChance,
  totalChance,
  updatePrizeChance,
  useAutoChances,
  useManualChances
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
