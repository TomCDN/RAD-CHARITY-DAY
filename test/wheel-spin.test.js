import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EASING_CURVES,
  MIN_WIN_CHANCE,
  buildTickSchedule,
  calculateWinChance,
  computeSpinPlan,
  decideWinner,
  easingValue,
  invertEasing,
  landingAngle,
  pickEasing,
  pointerAngle,
  computeWheelLabels,
  labelRotation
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
  /*  Een kans van 60 procent wint bij een randomwaarde van 0,5999. */
  assert.equal(decideWinner(60, () => 0.5999), true);
  assert.equal(decideWinner(60, () => 0.6001), false);
});

test('de trekking blijft binnen de grenzen bij 0 en 100 procent', () => {
  assert.equal(decideWinner(100, () => 0.999999), true);
  assert.equal(decideWinner(0, () => 0), false);
});

test('de landing valt altijd binnen het winnende vak', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);

    const winLanding = landingAngle({ isWinner: true, prizePercent, random });
    assert.ok(winLanding > 0 && winLanding < prizePercent * 3.6, `winstlanding buiten vak: ${winLanding}`);

    const jamLanding = landingAngle({ isWinner: false, prizePercent, random });
    assert.ok(jamLanding > prizePercent * 3.6 && jamLanding < 360, `jamlanding buiten vak: ${jamLanding}`);
  }
});

test('de landing ligt nooit op de grens tussen de vakken', () => {
  const random = seededRandom(42);
  for (let i = 0; i < 100; i += 1) {
    const landing = landingAngle({ isWinner: true, prizePercent: 50, random });
    const edge = 50 * 3.6;
    assert.ok(Math.abs(landing - edge) > 1, `landing te dicht bij de grens: ${landing}`);
  }
});

test('de landing varieert tussen trekkingen', () => {
  const landings = new Set();
  for (let seed = 1; seed <= 50; seed += 1) {
    landings.add(Math.round(landingAngle({ isWinner: true, prizePercent: 80, random: seededRandom(seed) })));
  }
  assert.ok(landings.size > 20, `te weinig verschillende landingen: ${landings.size}`);
});

test('het spinplan eindigt op het vak dat gewonnen is', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);
    const isWinner = seed % 2 === 0;

    const plan = computeSpinPlan({
      isWinner,
      prizePercent,
      currentRotation: 0,
      baseDurationMs: 4500,
      random
    });

    const angle = pointerAngle(plan.targetRotation);
    if (isWinner) {
      assert.ok(angle < prizePercent * 3.6, `wijzer staat op jammer: ${angle}`);
    } else {
      assert.ok(angle > prizePercent * 3.6, `wijzer staat op prijs: ${angle}`);
    }
  }
});

test('het spinplan eindigt ook na een eerdere draai op het juiste vak', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);
    const isWinner = seed % 3 !== 0;
    const currentRotation = seededRandom(seed)() * 5000;

    const plan = computeSpinPlan({
      isWinner,
      prizePercent,
      currentRotation,
      baseDurationMs: 4500,
      random
    });

    const angle = pointerAngle(plan.targetRotation);
    const inPrize = angle < prizePercent * 3.6;
    assert.equal(inPrize, isWinner, `wijzer op verkeerd vak: hoek ${angle}, prijs tot ${prizePercent * 3.6}`);
  }
});

test('het aantal omwentelingen varieert per trekking', () => {
  const turns = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    const plan = computeSpinPlan({
      isWinner: true,
      prizePercent: 50,
      currentRotation: 0,
      baseDurationMs: 4500,
      random: seededRandom(seed)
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
  assert.ok(curves.size >= 3, `te weinij verschillende curves: ${curves.size}`);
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
    const plan = computeSpinPlan({
      isWinner: true,
      prizePercent: 50,
      currentRotation: 0,
      baseDurationMs: 4500,
      random: seededRandom(seed)
    });
    assert.ok(plan.durationMs >= 3000 && plan.durationMs <= 6000, `duur buiten bereik: ${plan.durationMs}`);
  }
});

test('de duur volgt de ingestelde animatieduur', () => {
  const kort = computeSpinPlan({
    isWinner: true, prizePercent: 50, currentRotation: 0, baseDurationMs: 2000, random: seededRandom(7)
  });
  const lang = computeSpinPlan({
    isWinner: true, prizePercent: 50, currentRotation: 0, baseDurationMs: 8000, random: seededRandom(7)
  });
  assert.ok(kort.durationMs < lang.durationMs);
});

test('de rotatie van het spinplan is altijd vooruitgeregeld', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const currentRotation = seededRandom(seed)() * 1000;
    const plan = computeSpinPlan({
      isWinner: true, prizePercent: 50, currentRotation, baseDurationMs: 4500, random: seededRandom(seed)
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

test('het label van een vak staat in het midden van het vak', () => {
  const labels = computeWheelLabels(50);
  assert.equal(labels.prize.angle, 90);
  assert.equal(labels.jammer.angle, 270);
});

test('een breed vak krijgt dwars over de boog staande labels', () => {
  const labels = computeWheelLabels(50);
  assert.equal(labels.prize.orientation, 'tangential');
  assert.equal(labels.jammer.orientation, 'tangential');
});

test('een smal vak krijgt een radiaal label', () => {
  const labels = computeWheelLabels(5);
  assert.equal(labels.prize.orientation, 'radial');
});

test('beide labels krijgen dezelfde richting als beide vakken even breed zijn', () => {
  const labels = computeWheelLabels(50);
  assert.equal(labels.prize.orientation, 'tangential');
  assert.equal(labels.jammer.orientation, 'tangential');
});

test('een smal vak krijgt een radiaal label terwijl een breed vak dwarts blijft', () => {
  const labels = computeWheelLabels(10);
  assert.equal(labels.prize.orientation, 'radial');
  assert.equal(labels.jammer.orientation, 'tangential');
});

test('een smal vak krijgt een leesbaar lettertype', () => {
  for (const prizePercent of [5, 10, 20, 30]) {
    const labels = computeWheelLabels(prizePercent);
    assert.ok(labels.prize.fontSize >= 16, `lettertype te klein bij ${prizePercent}%: ${labels.prize.fontSize}`);
    assert.ok(labels.jammer.fontSize >= 16, `lettertype te klein bij ${prizePercent}%: ${labels.jammer.fontSize}`);
  }
});

test('een breed vak krijgt een groot lettertype', () => {
  const labels = computeWheelLabels(50);
  assert.ok(labels.prize.fontSize >= 24, `lettertype te klein: ${labels.prize.fontSize}`);
});

test('de labels blijven binnen het rad', () => {
  for (const prizePercent of [5, 10, 25, 50, 90, 100]) {
    const labels = computeWheelLabels(prizePercent);
    for (const label of [labels.prize, labels.jammer]) {
      assert.ok(label.radius + label.fontSize < 238, `label valt buiten het rad: ${label.radius}`);
      assert.ok(label.radius - label.fontSize > 44, `label zit op het midden: ${label.radius}`);
    }
  }
});

test('een dwars label wordt op de linkerhelft omgedraaid', () => {
  const labels = computeWheelLabels(50);
  const rotation = labelRotation(labels.prize);
  assert.ok(rotation >= 0 && rotation <= 360, `rotatie buiten bereik: ${rotation}`);
});

test('een radiaal label wijst naar buiten', () => {
  const labels = computeWheelLabels(5);
  assert.equal(labelRotation(labels.prize), labels.prize.angle - 90);
});