import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EASING_CURVES,
  MAX_POCKET_COUNT,
  MIN_POCKET_COUNT,
  MIN_WIN_CHANCE,
  buildTickSchedule,
  buildWheel,
  calculateWinChance,
  computeSpinPlan,
  computeWheelLabels,
  decideWinner,
  easingValue,
  invertEasing,
  landingAngle,
  labelRotation,
  pickEasing,
  pointerAngle,
  pocketAtAngle
} from '../src/wheel-spin.ts';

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

test('de winkans volgt de formule aan beide kanten van de doeltijd', () => {
  assert.equal(calculateWinChance(0, 200), 100);
  assert.equal(calculateWinChance(0.2, 200), 60);
  assert.equal(calculateWinChance(0.475, 200), 5);
  assert.equal(calculateWinChance(10, 200), 5);
});

test('de winkans is symmetrisch rond de doeltijd', () => {
  assert.equal(calculateWinChance(0.25, 200), calculateWinChance(-0.25, 200));
});

test('de winkans wordt nooit kleiner dan de ondergrens', () => {
  assert.equal(calculateWinChance(3, 200), MIN_WIN_CHANCE);
  assert.equal(calculateWinChance(100, 200), MIN_WIN_CHANCE);
});

test('de winkans wordt nooit groter dan 100 procent', () => {
  assert.equal(calculateWinChance(0, 50), 100);
});

test('de trekking gebruikt de volledige nauwkeurigheid van de kans', () => {
  assert.equal(decideWinner(60, () => 0.5999), true);
  assert.equal(decideWinner(60, () => 0.6001), false);
});

test('de trekking blijft binnen de grenzen bij 0 en 100 procent', () => {
  assert.equal(decideWinner(100, () => 0.999999), true);
  assert.equal(decideWinner(0, () => 0), false);
});

test('het rad heeft het gevraagde aantal vakken', () => {
  for (const pocketCount of [8, 12, 16, 20]) {
    const wheel = buildWheel({ prizePercent: 50, pocketCount });
    assert.equal(wheel.pockets.length, pocketCount, `verkeerd aantal vakken bij ${pocketCount}`);
  }
});

test('het aantal vakken blijft binnen de grenzen', () => {
  assert.equal(buildWheel({ prizePercent: 50, pocketCount: 2 }).pockets.length, MIN_POCKET_COUNT);
  assert.equal(buildWheel({ prizePercent: 50, pocketCount: 99 }).pockets.length, MAX_POCKET_COUNT);
});

test('de kans van het rad zakt nooit onder de ondergrens van 5 procent', () => {
  for (const pocketCount of [MIN_POCKET_COUNT, 12, 16, MAX_POCKET_COUNT]) {
    for (const prizePercent of [0.1, 1, 3, 5, 10, 25, 50, 75, 95, 99, 100]) {
      const wheel = buildWheel({ prizePercent, pocketCount });
      if (prizePercent <= 0) {
        assert.equal(wheel.actualChance, 0, `verwacht 0 procent bij ${prizePercent}%`);
        continue;
      }
      assert.ok(
        wheel.actualChance >= MIN_WIN_CHANCE,
        `kans ${wheel.actualChance}% onder de ondergrens bij ${prizePercent}% en ${pocketCount} vakken`
      );
    }
  }
});

test('één prijsvak op het maximum aantal vakken is precies 5 procent', () => {
  const wheel = buildWheel({ prizePercent: 5, pocketCount: MAX_POCKET_COUNT });
  assert.equal(wheel.prizeCount, 1);
  assert.equal(wheel.actualChance, MIN_WIN_CHANCE);
});

test('alle vakken zijn even groot', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  const hoeken = wheel.pockets.map((p) => p.sweep);
  assert.ok(Math.abs(Math.max(...hoeken) - Math.min(...hoeken)) < 0.001, 'vakken verschillen in grootte');
});

test('de vakken bedragen samen precies 360 graden', () => {
  const wheel = buildWheel({ prizePercent: 60, pocketCount: 20 });
  const totaal = wheel.pockets.reduce((sum, pocket) => sum + pocket.sweep, 0);
  assert.ok(Math.abs(totaal - 360) < 0.001, `samen niet 360 graden: ${totaal}`);
});

test('de vakken sluiten op elkaar aan zonder gaten', () => {
  const wheel = buildWheel({ prizePercent: 35, pocketCount: 20 });
  for (let i = 1; i < wheel.pockets.length; i += 1) {
    const vorige = wheel.pockets[i - 1];
    const huidige = wheel.pockets[i];
    assert.ok(Math.abs(vorige.endAngle - huidige.startAngle) < 0.001, `gat tussen ${i - 1} en ${i}`);
  }
});

test('elk vak is een echte wig van het rad', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  for (const pocket of wheel.pockets) {
    assert.ok(pocket.sweep > 0, `vak zonder hoek: ${pocket.index}`);
    assert.ok(pocket.sweep < 180, `vak te groot: ${pocket.sweep}`);
  }
});

test('het rad vertoont de kans die het hoort te vertonen', () => {
  for (const prizePercent of [5, 25, 50, 75, 95]) {
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });
    const verschil = Math.abs(wheel.actualChance - prizePercent);
    assert.ok(verschil <= 5, `kans wijkt te veel af bij ${prizePercent}%: ${wheel.actualChance}`);
  }
});

test('de kans van het rad is altijd een van de vakverhoudingen', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  const berekend = (wheel.prizeCount / wheel.pockets.length) * 100;
  assert.ok(Math.abs(wheel.actualChance - berekend) < 0.0001, 'kans klopt niet met het aantal vakken');
});

test('de kans van het rad ligt altijd binnen de grenzen', () => {
  for (const prizePercent of [0, 5, 50, 95, 100]) {
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });
    assert.ok(wheel.actualChance >= 0 && wheel.actualChance <= 100, `kans buiten bereik: ${wheel.actualChance}`);
  }
});

test('er is altijd minstens één vak van elke soort', () => {
  for (const prizePercent of [5, 25, 50, 75, 95]) {
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });
    assert.ok(wheel.prizeCount > 0, `geen PRIJS-vakken bij ${prizePercent}%`);
    assert.ok(wheel.jammerCount > 0, `geen JAMMER-vakken bij ${prizePercent}%`);
  }
});

test('PRIJS en JAMMER wisselen elkaar zo veel mogelijk af', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  const omslagen = wheel.pockets.filter((pocket, index) => {
    const vorige = wheel.pockets[(index - 1 + wheel.pockets.length) % wheel.pockets.length];
    return vorige.kind !== pocket.kind;
  }).length;
  assert.ok(omslagen >= 10, `te weinig afwisseling: ${omslagen}`);
});

/*
 *  De minimale kans aan PRIJS-vakken.
 */

test('zonder minimum volgt het rad de timing', () => {
  const wheel = buildWheel({ prizePercent: 10, pocketCount: 20 });

  assert.equal(wheel.prizeCount, 2);
  assert.equal(wheel.actualChance, 10);
  assert.equal(wheel.raisedToMinimum, false);
});

test('het minimum zet het rad op minstens zoveel prijsvakken', () => {
  const wheel = buildWheel({ prizePercent: 5, pocketCount: 20, minimumPrizePercent: 30 });

  assert.equal(wheel.prizeCount, 6);
  assert.equal(wheel.actualChance, 30);
  assert.equal(wheel.raisedToMinimum, true);
});

test('het minimum geldt ook bij nul procent kans', () => {
  const wheel = buildWheel({ prizePercent: 0, pocketCount: 20, minimumPrizePercent: 25 });

  assert.equal(wheel.prizeCount, 5);
  assert.equal(wheel.actualChance, 25);
  assert.equal(wheel.raisedToMinimum, true);
});

test('een kans boven het minimum blijft onveranderd', () => {
  const wheel = buildWheel({ prizePercent: 60, pocketCount: 20, minimumPrizePercent: 30 });

  assert.equal(wheel.prizeCount, 12);
  assert.equal(wheel.actualChance, 60);
  assert.equal(wheel.raisedToMinimum, false);
});

test('het minimum geldt voor elk aantal vakken', () => {
  for (const pocketCount of [MIN_POCKET_COUNT, 12, 16, MAX_POCKET_COUNT]) {
    const wheel = buildWheel({ prizePercent: 0, pocketCount, minimumPrizePercent: 50 });
    assert.ok(
      wheel.actualChance >= 50,
      `minimum niet gehaald bij ${pocketCount} vakken: ${wheel.actualChance}`
    );
  }
});

test('het aantal vakken klopt nog steeds met het minimum', () => {
  const wheel = buildWheel({ prizePercent: 5, pocketCount: 20, minimumPrizePercent: 30 });

  assert.equal(wheel.prizeCount + wheel.jammerCount, wheel.pockets.length);
  assert.equal(wheel.pockets.length, 20);
});

test('het minimum overschrijdt de kans nooit', () => {
  const wheel = buildWheel({ prizePercent: 80, pocketCount: 20, minimumPrizePercent: 30 });

  assert.equal(wheel.prizeCount, 16);
  assert.equal(wheel.actualChance, 80);
});

test('een minimum boven honderd procent is onmogelijk', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20, minimumPrizePercent: 500 });

  assert.equal(wheel.actualChance, 100);
  assert.equal(wheel.prizeCount, 20);
});

test('een minimum van honderd procent maakt het rad altijd prijs', () => {
  const wheel = buildWheel({ prizePercent: 0, pocketCount: 20, minimumPrizePercent: 100 });

  assert.equal(wheel.prizeCount, 20);
  assert.equal(wheel.jammerCount, 0);
  assert.equal(wheel.actualChance, 100);
});

test('de landing valt altijd in een vak van de juiste soort', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });

    const winLanding = landingAngle({ isWinner: true, wheel, random });
    const jamLanding = landingAngle({ isWinner: false, wheel, random });

    assert.equal(pocketAtAngle(wheel, winLanding)?.kind, 'prize', `winstlanding verkeerd: ${winLanding}`);
    assert.equal(pocketAtAngle(wheel, jamLanding)?.kind, 'jammer', `jamlanding verkeerd: ${jamLanding}`);
  }
});

test('de landing ligt nooit op een grens tussen twee vakken', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seededRandom(seed);
    const wheel = buildWheel({ prizePercent: 40, pocketCount: 20 });
    const landing = landingAngle({ isWinner: true, wheel, random });
    for (const pocket of wheel.pockets) {
      const afstandTotRand = Math.min(
        Math.abs(landing - pocket.startAngle),
        Math.abs(landing - pocket.endAngle)
      );
      assert.ok(afstandTotRand > 0.5, `landing ligt op een grens: ${landing}`);
    }
  }
});

test('de landing varieert tussen trekkingen', () => {
  const landings = new Set();
  for (let seed = 1; seed <= 50; seed += 1) {
    const wheel = buildWheel({ prizePercent: 80, pocketCount: 20 });
    landings.add(Math.round(landingAngle({ isWinner: true, wheel, random: seededRandom(seed) })));
  }
  assert.ok(landings.size > 20, `te weinig verschillende landingen: ${landings.size}`);
});

test('het spinplan eindigt in een vak van de juiste soort', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);
    const isWinner = seed % 2 === 0;
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });

    const plan = computeSpinPlan({
      isWinner,
      wheel,
      currentRotation: 0,
      baseDurationMs: 4500,
      random
    });

    const pocket = pocketAtAngle(wheel, pointerAngle(plan.targetRotation));

    assert.ok(pocket !== null, 'wijzer valt buiten het rad');
    assert.equal(pocket.kind, isWinner ? 'prize' : 'jammer', 'wijzer staat op het verkeerde vak');
  }
});

test('het spinplan eindigt ook na een eerdere draai op het juiste vak', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);
    const isWinner = seed % 3 !== 0;
    const currentRotation = seededRandom(seed)() * 5000;
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });

    const plan = computeSpinPlan({
      isWinner,
      wheel,
      currentRotation,
      baseDurationMs: 4500,
      random
    });

    const pocket = pocketAtAngle(wheel, pointerAngle(plan.targetRotation));

    assert.ok(pocket !== null, 'wijzer valt buiten het rad');
    assert.equal(pocket.kind, isWinner ? 'prize' : 'jammer', 'wijzer staat op het verkeerde vak');
  }
});

test('het aantal omwentelingen varieert per trekking', () => {
  const turns = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
    const plan = computeSpinPlan({
      isWinner: true, wheel, currentRotation: 0, baseDurationMs: 4500, random: seededRandom(seed)
    });
    turns.add(plan.turns);
  }
  assert.ok(turns.size >= 3, `te weinig variatie in omwentelingen: ${[...turns].join(',')}`);
});

test('de remcurve verschilt per trekking', () => {
  const curves = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    curves.add(pickEasing(seededRandom(seed)).join(','));
  }
  assert.ok(curves.size >= 3, `te weinig verschillende curves: ${curves.size}`);
});

test('elke remcurve loopt van 0 naar 1', () => {
  for (const curve of EASING_CURVES) {
    assert.ok(Math.abs(easingValue(0, curve)) < 0.001, `curve start niet op 0: ${curve.join(',')}`);
    assert.ok(Math.abs(easingValue(1, curve) - 1) < 0.001, `curve eindigt niet op 1: ${curve.join(',')}`);
  }
});

test('de remcurve is monotoon stijgend', () => {
  for (const curve of EASING_CURVES) {
    let previous = -1;
    for (let i = 0; i <= 20; i += 1) {
      const value = easingValue(i / 20, curve);
      assert.ok(value >= previous - 0.001, `curve daalt: ${curve.join(',')}`);
      previous = value;
    }
  }
});

test('het terugrekenen van de remcurve geeft dezelfde voortgang terug', () => {
  for (const curve of EASING_CURVES) {
    for (const progress of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const x = invertEasing(progress, curve);
      assert.ok(Math.abs(easingValue(x, curve) - progress) < 0.01, `afwijking bij ${progress}`);
    }
  }
});

test('het ratelschema loopt van vroeg naar laat en blijft geordend', () => {
  const curve = EASING_CURVES[0];
  const ticks = buildTickSchedule(4500, 5 * 360, curve);

  assert.ok(ticks.length > 3, `te weinig ratels: ${ticks.length}`);
  assert.ok(ticks[0] > 0);
  assert.ok(ticks[ticks.length - 1] < 4500);

  for (let i = 1; i < ticks.length; i += 1) {
    assert.ok(ticks[i] > ticks[i - 1], 'ratels niet oplopend');
  }
});

test('het ratelschema geeft meer ratels bij een langere draai', () => {
  const curve = EASING_CURVES[0];
  const kort = buildTickSchedule(3000, 4 * 360, curve);
  const lang = buildTickSchedule(6000, 8 * 360, curve);
  assert.ok(lang.length > kort.length);
});

test('het ratelschema houdt een minimale pauze tussen twee ratels', () => {
  const curve = EASING_CURVES[0];
  const ticks = buildTickSchedule(4500, 6 * 360, curve);
  for (let i = 1; i < ticks.length; i += 1) {
    assert.ok(ticks[i] - ticks[i - 1] >= 30, `ratels te dicht op elkaar: ${ticks[i] - ticks[i - 1]}ms`);
  }
});

test('de duur van de draai blijft binnen de ingestelde grenzen', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
    const plan = computeSpinPlan({
      isWinner: true, wheel, currentRotation: 0, baseDurationMs: 4500, random: seededRandom(seed)
    });
    assert.ok(plan.durationMs >= 3000 && plan.durationMs <= 6000, `duur buiten bereik: ${plan.durationMs}`);
  }
});

test('de duur volgt de ingestelde animatieduur', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  const kort = computeSpinPlan({
    isWinner: true, wheel, currentRotation: 0, baseDurationMs: 2000, random: seededRandom(7)
  });
  const lang = computeSpinPlan({
    isWinner: true, wheel, currentRotation: 0, baseDurationMs: 8000, random: seededRandom(7)
  });
  assert.ok(kort.durationMs < lang.durationMs);
});

test('de rotatie van het spinplan is altijd vooruitgeregeld', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const currentRotation = seededRandom(seed)() * 1000;
    const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
    const plan = computeSpinPlan({
      isWinner: true, wheel, currentRotation, baseDurationMs: 4500, random: seededRandom(seed)
    });
    assert.ok(plan.targetRotation > currentRotation, 'het rad draait niet vooruit');
    assert.ok(plan.turns >= 4 && plan.turns <= 8, `onaangewezen aantal omwentelingen: ${plan.turns}`);
  }
});

test('de hoek van de wijzer loopt met de klok mee', () => {
  assert.equal(pointerAngle(0), 0);
  assert.equal(pointerAngle(90), 270);
  assert.equal(pointerAngle(360), 0);
});

test('elk vak krijgt een eigen label', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  const labels = computeWheelLabels(wheel);
  assert.equal(labels.length, wheel.pockets.length, 'niet elk vak heeft een label');
});

test('de labels blijven binnen het rad', () => {
  for (const prizePercent of [5, 25, 50, 75, 95]) {
    const wheel = buildWheel({ prizePercent, pocketCount: 20 });
    for (const label of computeWheelLabels(wheel)) {
      assert.ok(label.radius + label.fontSize < 244, `label valt buiten het rad: ${label.radius}`);
      assert.ok(label.radius - label.fontSize > 30, `label zit op het midden: ${label.radius}`);
    }
  }
});

test('een smal vak krijgt een leesbaar lettertype', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  for (const label of computeWheelLabels(wheel)) {
    assert.ok(label.fontSize >= 11, `lettertype te klein: ${label.fontSize}`);
  }
});

test('de draaihoek van een label blijft binnen een halve cirkel', () => {
  const wheel = buildWheel({ prizePercent: 50, pocketCount: 20 });
  for (const label of computeWheelLabels(wheel)) {
    const rotation = labelRotation(label);
    assert.ok(rotation >= 0 && rotation <= 360, `rotatie buiten bereik: ${rotation}`);
  }
});