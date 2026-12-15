import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REEL_CURVES,
  REEL_SPEED_PX_PER_SEC,
  buildReelPlan,
  closestToCenter,
  pickReelCurve,
  reelBlocksForDuration,
  reelEndOffset,
  reelMinimumDistance,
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

test('elke trekking krijgt een eigen remcurve', () => {
  const gebruikt = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    gebruikt.add(pickReelCurve(seededRandom(seed)).join());
  }
  assert.ok(gebruikt.size > 1, 'de rol remt altijd hetzelfde af');
});

test('de gekozen curve komt uit de lijst', () => {
  const curve = pickReelCurve(seededRandom(3));
  assert.ok(REEL_CURVES.some((item) => item.join() === curve.join()), 'onbekende remcurve');
});

test('de gekozen curve is nooit buiten de lijst', () => {
  /*  Ook bij een randombron die net buiten het bereik valt. */
  const teHoog = pickReelCurve(() => 0.999999);
  const teLaag = pickReelCurve(() => 0);

  assert.ok(REEL_CURVES.some((item) => item.join() === teHoog.join()), 'onbekende remcurve');
  assert.ok(REEL_CURVES.some((item) => item.join() === teLaag.join()), 'onbekende remcurve');
});

test('de rol bevat minstens acht blokken met prijzen', () => {
  const rij = reelSequence(items);
  assert.equal(rij.length, 27);
  assert.equal(rij.filter((item) => item.winner).length, 8);
});

test('de rol begint met een blok zonder winnaar', () => {
  /*
   *  Dit was de klacht: je zag aan het begin al welke prijs het zou
   *  worden. Het eerste blok is daarom de aanloop: daar staat de winnaar
   *  nog niet in.
   */
  const rij = reelSequence(items);
  const eersteBlok = rij.slice(0, items.length);

  assert.ok(
    eersteBlok.every((item) => !item.winner),
    'de winnaar staat al in het eerste blok'
  );
});

test('de rol bevat de winnaar pas na de aanloop', () => {
  const rij = reelSequence(items);
  const eersteWinnaar = rij.findIndex((item) => item.winner);

  assert.ok(eersteWinnaar >= items.length, 'de winnaar staat te vroeg in de rij');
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
   *  De rij bestaat uit een aanloopblok en acht blokken met elk drie
   *  prijzen. De winnaar staat in het laatste blok, zodat de rol nog kan
   *  doorschuiven.
   */
  assert.equal(winnerPosition(reelSequence(items)), 25);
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
   *  in de laatste helft minder. Dat is afremmen.   */
  assert.ok(reelProgress(0.5, curve) > 0.5, 'de rol remt niet af');
});

test('de rol schiet niet meteen naar het eind', () => {
  /*
   *  Dit was de klacht: de rol voelde te kort, omdat na een kwart van de
   *  tijd bijna alles al voorbij was. Na een kwart mag er dus nog niet veel
   *  meer dan de helft van de weg afgelegd zijn.
   */
  for (const curve of REEL_CURVES) {
    const voortgang = reelProgress(0.25, curve);
    assert.ok(voortgang < 0.6, `de rol is na een kwart al ${Math.round(voortgang * 100)}% ver`);
  }
});

test('de rol loopt rustig door in het midden', () => {
  /*
   *  Na de helft moet de rol ongeveer driekwart van de weg afgelegd zijn:
   *  genoeg om te blijven scrollen, maar niet genoeg om al bij het eind te
   *  zijn.
   */
  for (const curve of REEL_CURVES) {
    const voortgang = reelProgress(0.5, curve);
    assert.ok(voortgang > 0.6 && voortgang < 0.95, `de rol is halverwege ${Math.round(voortgang * 100)}% ver`);
  }
});

test('de rol kruipt in de laatste seconden', () => {
  /*
   *  In het laatste kwart moet er nauwelijks nog iets gebeuren. Dat is
   *  het afremmen dat het gevoel geeft dat de rol landt.
   */
  for (const curve of REEL_CURVES) {
    const begin = reelProgress(0.75, curve);
    const eind = reelProgress(1, curve);
    assert.ok(eind - begin < 0.3, `de rol legt nog ${Math.round((eind - begin) * 100)}% af in het laatste kwart`);
  }
});

test('de rol begint meteen op volle snelheid', () => {
  /*
   *  Dit was de klacht: de rol moest lang duren, maar de woorden moesten
   *  sneller langs. De curve begint daarom vlak: bij het begin gaat hij
   *  meteen door, in plaats van langzaam op te bouwen.
   */
  for (const curve of REEL_CURVES) {
    /*
     *  Na een vijfde van de tijd moet er al flink wat van de weg afgelegd
     *  zijn. Bij een curve die langzaam opbouwt is dat veel minder.
     */
    const voortgang = reelProgress(0.2, curve);
    assert.ok(voortgang > 0.15, `de rol is na een vijfde pas ${Math.round(voortgang * 100)}% ver`);
  }
});

test('de rol houdt een constante snelheid vast in het midden', () => {
  /*
   *  Tussen een kwart en driekwart moet de rol flink doorrollen. Dat is
   *  het deel waarin de woorden snel langs gaan.
   */
  for (const curve of REEL_CURVES) {
    const kwart = reelProgress(0.25, curve);
    const driekwart = reelProgress(0.75, curve);
    assert.ok(driekwart - kwart > 0.4, `de rol rolt maar ${Math.round((driekwart - kwart) * 100)}% door in het midden`);
  }
});

test('de afstand van de rol hangt af van de duur', () => {
  const kort = reelMinimumDistance(5000);
  const lang = reelMinimumDistance(20000);

  assert.ok(lang > kort * 3, 'een langere rol legt niet verder af');
});

test('de rol haalt ruim de helft van de topsnelheid', () => {
  /*
   *  De rol remt af, dus hij haalt niet de volle snelheid. Gemiddeld moet
   *  hij wel meer dan de helft halen, anders schuurt hij niet echt.
   */
  const afstand = reelMinimumDistance(10000);
  const maximum = (10000 / 1000) * REEL_SPEED_PX_PER_SEC;

  assert.ok(afstand <= maximum, `de rol legt ${Math.round(afstand)} af, meer dan ${maximum}`);
  assert.ok(afstand > maximum * 0.5, `de rol legt maar ${Math.round(afstand)} af`);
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
