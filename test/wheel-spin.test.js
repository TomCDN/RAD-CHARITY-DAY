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
  buildWheel,
  computeWheelLabels,
  labelRotation,
  segmentAtAngle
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

test('de landing valt altijd in een stukje van de juiste soort', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);

    const winLanding = landingAngle({ isWinner: true, prizePercent, segmentCount: 16, random });
    const jamLanding = landingAngle({ isWinner: false, prizePercent, segmentCount: 16, random });

    const wheel = buildWheel({ prizePercent, segmentCount: 16, random });
    const winSegment = segmentAtAngle(wheel, winLanding);
    const jamSegment = segmentAtAngle(wheel, jamLanding);

    assert.equal(winSegment?.kind, 'prize', `winstlanding in verkeerd stukje: ${winLanding}`);
    assert.equal(jamSegment?.kind, 'jammer', `jamlanding in verkeerd stukje: ${jamLanding}`);
  }
});

test('de landing ligt nooit op de grens tussen twee stukjes', () => {
  const random = seededRandom(42);
  for (let i = 0; i < 100; i += 1) {
    const landing = landingAngle({ isWinner: true, prizePercent: 50, segmentCount: 16, random });
    const wheel = buildWheel({ prizePercent: 50, segmentCount: 16, random });
    for (const segment of wheel.segments) {
      const afstandTotRand = Math.min(
        Math.abs(landing - segment.startAngle),
        Math.abs(landing - segment.endAngle)
      );
      assert.ok(afstandTotRand > 0.5, `landing ligt op een grens: ${landing}`);
    }
  }
});

test('de landing varieert tussen trekkingen', () => {
  const landings = new Set();
  for (let seed = 1; seed <= 50; seed += 1) {
    landings.add(Math.round(landingAngle({ isWinner: true, prizePercent: 80, segmentCount: 16, random: seededRandom(seed) })));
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
      segmentCount: 16,
      random
    });

    const wheel = buildWheel({ prizePercent, segmentCount: 16, random });
    const segment = segmentAtAngle(wheel, pointerAngle(plan.targetRotation));

    assert.ok(segment !== null, 'wijzer valt buiten het rad');
    assert.equal(segment.kind, isWinner ? 'prize' : 'jammer', 'wijzer staat op het verkeerde stukje');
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
      segmentCount: 16,
      random
    });

    const wheel = buildWheel({ prizePercent, segmentCount: 16, random });
    const segment = segmentAtAngle(wheel, pointerAngle(plan.targetRotation));

    assert.ok(segment !== null, 'wijzer valt buiten het rad');
    assert.equal(segment.kind, isWinner ? 'prize' : 'jammer', 'wijzer staat op het verkeerde stukje');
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

test('het label staat in het midden van de grootste run van die soort', () => {
  const wheel = buildWheel({ prizePercent: 50, segmentCount: 16 });
  const labels = computeWheelLabels(wheel);

  const grootstePrijsRun = wheel.runs.filter((run) => run.kind === 'prize')
    .reduce((best, run) => (run.sweep > best.sweep ? run : best));
  const grootsteJammerRun = wheel.runs.filter((run) => run.kind === 'jammer')
    .reduce((best, run) => (run.sweep > best.sweep ? run : best));

  assert.equal(labels.prize.angle, (grootstePrijsRun.startAngle + grootstePrijsRun.endAngle) / 2);
  assert.equal(labels.jammer.angle, (grootsteJammerRun.startAngle + grootsteJammerRun.endAngle) / 2);
});

test('een breed vak krijgt dwars over de boog staande labels', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 50 }));
  assert.equal(labels.prize.orientation, 'tangential');
  assert.equal(labels.jammer.orientation, 'tangential');
});

test('een smal vak krijgt een radiaal label', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 5 }));
  assert.equal(labels.prize.orientation, 'radial');
});

test('beide labels krijgen dezelfde richting als beide vakken even breed zijn', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 50 }));
  assert.equal(labels.prize.orientation, 'tangential');
  assert.equal(labels.jammer.orientation, 'tangential');
});

test('een heel smal vak krijgt een radiaal label terwijl een breed vak dwarts blijft', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 5, segmentCount: 16 }));
  assert.equal(labels.prize.orientation, 'radial');
  assert.equal(labels.jammer.orientation, 'tangential');
});

test('een smal vak krijgt een leesbaar lettertype', () => {
  for (const prizePercent of [5, 10, 20, 30]) {
    const labels = computeWheelLabels(buildWheel({ prizePercent }));
    assert.ok(labels.prize.fontSize >= 16, `lettertype te klein bij ${prizePercent}%: ${labels.prize.fontSize}`);
    assert.ok(labels.jammer.fontSize >= 16, `lettertype te klein bij ${prizePercent}%: ${labels.jammer.fontSize}`);
  }
});

test('een breed vak krijgt een groot lettertype', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 50 }));
  assert.ok(labels.prize.fontSize >= 24, `lettertype te klein: ${labels.prize.fontSize}`);
});

test('de labels blijven binnen het rad', () => {
  for (const prizePercent of [5, 10, 25, 50, 90, 100]) {
    const labels = computeWheelLabels(buildWheel({ prizePercent }));
    for (const label of [labels.prize, labels.jammer]) {
      assert.ok(label.radius + label.fontSize < 238, `label valt buiten het rad: ${label.radius}`);
      assert.ok(label.radius - label.fontSize > 44, `label zit op het midden: ${label.radius}`);
    }
  }
});

test('een dwars label wordt op de linkerhelft omgedraaid', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 50 }));
  const rotation = labelRotation(labels.prize);
  assert.ok(rotation >= 0 && rotation <= 360, `rotatie buiten bereik: ${rotation}`);
});

test('een radiaal label wijst naar buiten', () => {
  const labels = computeWheelLabels(buildWheel({ prizePercent: 5 }));
  assert.equal(labelRotation(labels.prize), labels.prize.angle - 90);
});

test('het rad is verdeeld in het gevraagde aantal stukjes', () => {
  for (const segmentCount of [8, 12, 16, 20, 24]) {
    const wheel = buildWheel({ prizePercent: 50, segmentCount });
    assert.equal(wheel.segments.length, segmentCount, `verkeerd aantal stukjes bij ${segmentCount}`);
  }
});

test('de stukjes bedragen samen precies 360 graden', () => {
  const wheel = buildWheel({ prizePercent: 60, segmentCount: 16 });
  const totaal = wheel.segments.reduce((sum, segment) => sum + segment.sweep, 0);
  assert.ok(Math.abs(totaal - 360) < 0.001, `samen niet 360 graden: ${totaal}`);
});

test('de stukjes sluiten op elkaar aan zonder gaten', () => {
  const wheel = buildWheel({ prizePercent: 35, segmentCount: 12 });
  for (let i = 1; i < wheel.segments.length; i += 1) {
    const vorige = wheel.segments[i - 1];
    const huidige = wheel.segments[i];
    assert.ok(Math.abs(vorige.endAngle - huidige.startAngle) < 0.001, `gat tussen ${i - 1} en ${i}`);
  }
});

test('de verhouding PRIJS en JAMMER komt overeen met de winkans', () => {
  for (const prizePercent of [5, 25, 50, 75, 95]) {
    const wheel = buildWheel({ prizePercent, segmentCount: 20 });
    const werkelijk = (wheel.prizeCount / wheel.segments.length) * 100;
    assert.ok(Math.abs(werkelijk - prizePercent) <= 5, `verhouding wijkt af bij ${prizePercent}%: ${werkelijk}`);
  }
});

test('beide soorten komen voor in het rad', () => {
  for (const prizePercent of [5, 25, 50, 75, 95]) {
    const wheel = buildWheel({ prizePercent, segmentCount: 16 });
    assert.ok(wheel.prizeCount > 0, `geen PRIJS-stukjes bij ${prizePercent}%`);
    assert.ok(wheel.jammerCount > 0, `geen JAMMER-stukjes bij ${prizePercent}%`);
  }
});

test('PRIJS en JAMMER liggen verspreid over het rad', () => {
  const wheel = buildWheel({ prizePercent: 50, segmentCount: 16 });
  const omslagen = wheel.segments.filter((segment, index) => {
    const vorige = wheel.segments[(index - 1 + wheel.segments.length) % wheel.segments.length];
    return vorige.kind !== segment.kind;
  }).length;
  assert.ok(omslagen >= 4, `te weinig afwisseling: ${omslagen}`);
});

test('de stukjes liggen niet allemaal aan elkaar', () => {
  const wheel = buildWheel({ prizePercent: 50, segmentCount: 16 });
  const langsteRun = Math.max(...wheel.runs.map((run) => run.segments.length));
  assert.ok(langsteRun <= 4, `run te lang: ${langsteRun}`);
});

test('de landing valt in een stukje van de juiste soort', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);

    const landing = landingAngle({ isWinner: seed % 2 === 0, prizePercent, segmentCount: 16, random });
    const wheel = buildWheel({ prizePercent, segmentCount: 16, random });
    const segment = segmentAtAngle(wheel, landing);

    assert.ok(segment !== null, 'landing valt buiten het rad');
    assert.equal(segment.kind, seed % 2 === 0 ? 'prize' : 'jammer', `landing in verkeerd stukje: ${landing}`);
  }
});

test('de landing ligt nooit op een grens tussen twee stukjes', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seededRandom(seed);
    const landing = landingAngle({ isWinner: true, prizePercent: 40, segmentCount: 16, random });
    const wheel = buildWheel({ prizePercent: 40, segmentCount: 16, random });
    for (const segment of wheel.segments) {
      const afstandTotRand = Math.min(
        Math.abs(landing - segment.startAngle),
        Math.abs(landing - segment.endAngle)
      );
      assert.ok(afstandTotRand > 0.5, `landing ligt op een grens: ${landing}`);
    }
  }
});

test('het spinplan eindigt in een stukje van de juiste soort', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seededRandom(seed);
    const prizePercent = 5 + (seed % 90);
    const isWinner = seed % 2 === 0;

    const plan = computeSpinPlan({
      isWinner,
      prizePercent,
      currentRotation: 0,
      baseDurationMs: 4500,
      segmentCount: 16,
      random
    });

    const wheel = buildWheel({ prizePercent, segmentCount: 16, random });
    const segment = segmentAtAngle(wheel, pointerAngle(plan.targetRotation));

    assert.ok(segment !== null, 'wijzer valt buiten het rad');
    assert.equal(segment.kind, isWinner ? 'prize' : 'jammer', 'wijzer staat op het verkeerde stukje');
  }
});