import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REEL_CURVES,
  buildReelPlan,
  closestToCenter,
  reelBlocksForDuration,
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

const VENSTER = 560;

test('de rol bevat minstens acht blokken met prijzen', () => {
  const rij = reelSequence(items);
  assert.equal(rij.length, 24);
  assert.equal(rij.filter((item) => item.winner).length, 8);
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
   *  De rij bestaat uit acht blokken met elk drie prijzen. De winnaar staat
   *  in het laatste blok, zodat de rol nog kan doorschuiven.
   */
  assert.equal(winnerPosition(reelSequence(items)), 22);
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
  /*
   *  De winnaar staat op 700 pixels vanaf het begin van de strip. De rol
   *  moet het midden van het venster daarop zetten, dus schuift de rol
   *  700 − 280 pixels terug.
   */
  const endOffset = reelEndOffset({
    winnerOffset: 700,
    windowWidth: VENSTER
  });

  assert.ok(Math.abs(endOffset - (700 - VENSTER / 2)) < 0.001, `eindstand is ${endOffset}`);
});

test('de eindstand is negatief als de winnaar dicht bij het begin staat', () => {
  /*
   *  Bij een smal venster en een brede naam kan het midden van de eerste
   *  naam nog voor het venster liggen. Dan moet de rol terugschuiven.
   */
  const endOffset = reelEndOffset({
    winnerOffset: 130,
    windowWidth: 800
  });
  assert.ok(endOffset < 0, `eindstand is ${endOffset}`);
});

test('zonder vensterbreedte is de eindstand nul', () => {
  const endOffset = reelEndOffset({
    winnerOffset: 700,
    windowWidth: 0
  });
  assert.equal(endOffset, 0);
});

test('het plan kiest een remcurve uit de lijst', () => {
  const plan = buildReelPlan({
    winnerOffset: 700,
    windowWidth: VENSTER,
    durationMs: 3000,
    random: seededRandom(4)
  });
  assert.ok(REEL_CURVES.some((curve) => curve.join() === plan.curve.join()), 'onbekende remcurve');
});

test('het plan gebruikt steeds een andere remcurve', () => {
  const gebruikt = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    const plan = buildReelPlan({
      winnerOffset: 700,
      windowWidth: VENSTER,
      durationMs: 3000,
      random: seededRandom(seed)
    });
    gebruikt.add(plan.curve.join());
  }
  assert.ok(gebruikt.size > 1, 'de rol remt altijd hetzelfde af');
});

test('het plan duurt minstens 1,2 seconde', () => {
  const plan = buildReelPlan({
    winnerOffset: 700,
    windowWidth: VENSTER,
    durationMs: 200,
    random: seededRandom(1)
  });
  assert.ok(plan.durationMs >= 1200, `de rol duurt ${plan.durationMs}ms`);
});

test('het plan houdt de gewenste duur aan', () => {
  const plan = buildReelPlan({
    winnerOffset: 700,
    windowWidth: VENSTER,
    durationMs: 8000,
    random: seededRandom(1)
  });
  assert.equal(plan.durationMs, 8000);
});

test('de eindstand van het plan zet de winnaar in het midden', () => {
  const plan = buildReelPlan({
    winnerOffset: 700,
    windowWidth: VENSTER,
    durationMs: 3000,
    random: seededRandom(1)
  });
  assert.ok(Math.abs(plan.endOffset - (700 - VENSTER / 2)) < 0.001, `eindstand is ${plan.endOffset}`);
});

test('een plan zonder venster is leeg', () => {
  const plan = buildReelPlan({
    winnerOffset: 700,
    windowWidth: 0,
    durationMs: 3000,
    random: seededRandom(1)
  });
  assert.deepEqual(plan.items, []);
  assert.equal(plan.endOffset, 0);
  assert.equal(plan.durationMs, 0);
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

test('een langere rol heeft meer blokken nodig', () => {
  const kort = reelBlocksForDuration({ durationMs: 3000, itemWidth: 300, windowWidth: 680, itemCount: 3 });
  const lang = reelBlocksForDuration({ durationMs: 12000, itemWidth: 300, windowWidth: 680, itemCount: 3 });

  assert.ok(lang > kort, 'een langere rol heeft niet meer blokken');
});

test('de rol heeft altijd minstens twee blokken', () => {
  const blokken = reelBlocksForDuration({ durationMs: 100, itemWidth: 300, windowWidth: 680, itemCount: 3 });
  assert.ok(blokken >= 2, `er zijn ${blokken} blokken`);
});

test('de rol heeft genoeg namen voor de duur', () => {
  const duur = 12000;
  const itemWidth = 300;
  const windowWidth = 680;
  const itemCount = 3;

  const blokken = reelBlocksForDuration({ durationMs: duur, itemWidth, windowWidth, itemCount });
  const namen = blokken * itemCount;

  /*
   *  De rol moet het venster volledig voorbijschuiven in de gegeven tijd.
   */
  const afstand = namen * itemWidth;
  const nodig = (duur / 1000) * 520 + windowWidth;

  assert.ok(afstand >= nodig, `de rol is te kort: ${afstand} < ${nodig}`);
});

test('meer prijzen betekent minder blokken', () => {
  const weinig = reelBlocksForDuration({ durationMs: 8000, itemWidth: 300, windowWidth: 680, itemCount: 3 });
  const veel = reelBlocksForDuration({ durationMs: 8000, itemWidth: 300, windowWidth: 680, itemCount: 20 });

  assert.ok(veel <= weinig, 'meer prijzen betekent niet minder blokken');
});

test('zonder prijzen zijn er geen blokken nodig', () => {
  const blokken = reelBlocksForDuration({ durationMs: 8000, itemWidth: 300, windowWidth: 680, itemCount: 0 });
  assert.equal(blokken, 0);
});

test('de naam die het dichtst bij het midden ligt, is de winnaar', () => {
  const index = closestToCenter([100, 340, 900], 350);
  assert.equal(index, 1);
});

test('de winnaar is de naam die het dichtst bij het midden ligt', () => {
  /*
   *  De rol staat stil met de winnaar precies in het midden. De naam die
   *  het dichtst bij dat midden ligt, is dus de prijs die je won.
   */
  const index = closestToCenter([10, 320, 349, 900], 340);
  assert.equal(index, 2);
});

test('een lege rij heeft geen winnaar', () => {
  assert.equal(closestToCenter([], 340), -1);
});

test('de winnaar is ook met een halve pixel verschil nog de juiste', () => {
  const index = closestToCenter([100, 339.5, 900], 340);
  assert.equal(index, 1);
});
