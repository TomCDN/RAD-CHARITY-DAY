import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REEL_CURVES,
  buildReelPlan,
  reelEndOffset,
  reelProgress,
  reelSequence,
  winnerPosition
} from '../src/reel.ts';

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

const items = [
  { label: 'Kerstbol', winner: false },
  { label: 'Kerstster', winner: true },
  { label: 'Sinterklaas', winner: false }
];

const ITEM = 260;
const VENSTER = 560;

test('de rol bevat minstens drie blokken met prijzen', () => {
  const rij = reelSequence(items);
  assert.equal(rij.length, 9);
  assert.equal(rij.filter((item) => item.winner).length, 3);
});

test('de rol is leeg zonder prijzen', () => {
  assert.deepEqual(reelSequence([]), []);
});

test('de rol bevat alleen de gegeven prijzen', () => {
  const rij = reelSequence(items);
  const namen = new Set(rij.map((item) => item.label));
  assert.deepEqual([...namen].sort(), ['Kerstbol', 'Kerstster', 'Sinterklaas']);
});

test('de winnaar staat op de laatste plek van de herhaalde rij', () => {
  /*
   *  De rij bestaat uit drie blokken met elk drie prijzen. De winnaar staat
   *  in het laatste blok, zodat de rol nog kan doorschuiven.
   */
  assert.equal(winnerPosition(reelSequence(items)), 7);
});

test('de winnaar staat op de laatste plek in een rij van één blok', () => {
  assert.equal(winnerPosition(items), 1);
});

test('zonder winnaar is er geen winnende positie', () => {
  const zonderWinnaar = [
    { label: 'A', winner: false },
    { label: 'B', winner: false }
  ];
  assert.equal(winnerPosition(zonderWinnaar), -1);
});

test('de eindstand zet de winnaar precies in het midden van het venster', () => {
  const winnerIndex = 1;
  const endOffset = reelEndOffset({
    items,
    winnerIndex,
    itemWidth: ITEM,
    windowWidth: VENSTER
  });

  /*
   *  Het midden van de winnaar ligt op index winnerIndex. De rol schuift zo
   *  ver dat dat middelpunt precies het midden van het venster wordt.
   */
  const winnerCentre = winnerIndex * ITEM + ITEM / 2;
  assert.ok(Math.abs(endOffset - (winnerCentre - VENSTER / 2)) < 0.001, `eindstand is ${endOffset}`);
});

test('de eindstand schuift verder naarmate de winnaar later in de rij staat', () => {
  const eerste = reelEndOffset({ items, winnerIndex: 0, itemWidth: ITEM, windowWidth: VENSTER });
  const laatste = reelEndOffset({ items, winnerIndex: 2, itemWidth: ITEM, windowWidth: VENSTER });
  assert.ok(laatste > eerste, 'de rol schuift niet verder voor een latere winnaar');
});

test('de eindstand is negatief als de winnaar dicht bij het begin staat', () => {
  /*
   *  Bij een smal venster en een brede naam kan het midden van de eerste
   *  naam nog voor het venster liggen. Dan moet de rol terugschuiven.
   */
  const endOffset = reelEndOffset({
    items,
    winnerIndex: 0,
    itemWidth: ITEM,
    windowWidth: 800
  });
  assert.ok(endOffset < 0, `eindstand is ${endOffset}`);
});

test('zonder winnaar is de eindstand nul', () => {
  const endOffset = reelEndOffset({ items, winnerIndex: -1, itemWidth: ITEM, windowWidth: VENSTER });
  assert.equal(endOffset, 0);
});

test('zonder prijzen is de eindstand nul', () => {
  const endOffset = reelEndOffset({ items: [], winnerIndex: 0, itemWidth: ITEM, windowWidth: VENSTER });
  assert.equal(endOffset, 0);
});

test('het plan kiest een remcurve uit de lijst', () => {
  const plan = buildReelPlan({
    items,
    winnerIndex: 1,
    durationMs: 3000,
    itemWidth: ITEM,
    windowWidth: VENSTER,
    random: seededRandom(4)
  });
  assert.ok(REEL_CURVES.some((curve) => curve.join() === plan.curve.join()), 'onbekende remcurve');
});

test('het plan gebruikt steeds een andere remcurve', () => {
  const gebruikt = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    const plan = buildReelPlan({
      items,
      winnerIndex: 1,
      durationMs: 3000,
      itemWidth: ITEM,
      windowWidth: VENSTER,
      random: seededRandom(seed)
    });
    gebruikt.add(plan.curve.join());
  }
  assert.ok(gebruikt.size > 1, 'de rol remt altijd hetzelfde af');
});

test('het plan duurt minstens 1,2 seconde', () => {
  const plan = buildReelPlan({
    items,
    winnerIndex: 1,
    durationMs: 200,
    itemWidth: ITEM,
    windowWidth: VENSTER,
    random: seededRandom(1)
  });
  assert.ok(plan.durationMs >= 1200, `de rol duurt ${plan.durationMs}ms`);
});

test('een plan zonder prijzen is leeg', () => {
  const plan = buildReelPlan({
    items: [],
    winnerIndex: -1,
    durationMs: 3000,
    itemWidth: ITEM,
    windowWidth: VENSTER,
    random: seededRandom(1)
  });
  assert.deepEqual(plan.items, []);
  assert.equal(plan.endOffset, 0);
});

test('de voortgang loopt van nul naar een', () => {
  const curve = REEL_CURVES[0];
  assert.ok(Math.abs(reelProgress(0, curve) - 0) < 0.0001, 'de rol begint niet op nul');
  assert.ok(Math.abs(reelProgress(1, curve) - 1) < 0.0001, 'de rol eindigt niet op een');
});

test('de voortgang loopt altijd vooruit', () => {
  for (const curve of REEL_CURVES) {
    let vorige = -1;
    for (let i = 0; i <= 100; i += 1) {
      const waarde = reelProgress(i / 100, curve);
      assert.ok(waarde >= vorige - 0.0001, `de rol springt terug bij ${i}%`);
      vorige = waarde;
    }
  }
});

test('de voortgang blijft tussen nul en een', () => {
  for (const curve of REEL_CURVES) {
    for (let i = 0; i <= 100; i += 1) {
      const waarde = reelProgress(i / 100, curve);
      assert.ok(waarde >= 0 && waarde <= 1, `voortgang is ${waarde} bij ${i}%`);
    }
  }
});

test('de voortgang remt af aan het einde', () => {
  const curve = REEL_CURVES[0];
  /*
   *  In de eerste helft moet de rol meer dan de helft van de weg afleggen;
   *  in de laatste helft minder. Dat is afremmen.
   */
  assert.ok(reelProgress(0.5, curve) > 0.5, 'de rol remt niet af');
});
