import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSnow, SNOW_FLAKE_COUNT } from '../src/snow.ts';

/*  Een generator die elke keer dezelfde waarde geeft. */
function vasteRandom(waarde) {
  return () => waarde;
}

test('de sneeuw bestaat uit het gevraagde aantal vlokken', () => {
  assert.equal(buildSnow(40).length, 40);
});

test('zonder opgave is het standaardaantal vlokken', () => {
  assert.equal(buildSnow().length, SNOW_FLAKE_COUNT);
});

test('een negatief aantal levert geen vlokken', () => {
  assert.equal(buildSnow(-10).length, 0);
});

test('elke vlok krijgt een eigen id', () => {
  const vlokken = buildSnow(30);
  const ids = new Set(vlokken.map((vlok) => vlok.id));
  assert.equal(ids.size, vlokken.length);
});

test('de vlokken liggen binnen de schermbreedte', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.left >= 0 && vlok.left <= 100, `links buiten het scherm: ${vlok.left}`);
  }
});

test('de vlokken zijn verdeeld over de hele breedte', () => {
  const vlokken = buildSnow(80);
  const helft = vlokken.filter((vlok) => vlok.left < 50).length;

  /*
   *  Een willekeurige verdeling kan toevallig scheef staan. Met 80 vlokken
   *  mag het verschil niet groter zijn dan een kwart van het totaal.
   */
  assert.ok(
    Math.abs(helft - vlokken.length / 2) <= vlokken.length / 4,
    'de vlokken staan te veel aan één kant'
  );
});

test('de vlokken zijn verdeeld over de vier lagen', () => {
  const dieptes = new Set(buildSnow(80).map((vlok) => vlok.depth));
  assert.equal(dieptes.size, 4);
});

test('vlokken dichtbij zijn groter dan vlokken ver weg', () => {
  const vlokken = buildSnow(120);
  const ver = vlokken.filter((vlok) => vlok.depth === 'far');
  const dicht = vlokken.filter((vlok) => vlok.depth === 'near');

  const gemiddelde = (lijst) => lijst.reduce((sum, vlok) => sum + vlok.size, 0) / lijst.length;

  assert.ok(gemiddelde(dicht) > gemiddelde(ver), 'de nabije vlokken zijn niet groter');
});

test('vlokken dichtbij vallen sneller dan vlokken ver weg', () => {
  const vlokken = buildSnow(120);
  const ver = vlokken.filter((vlok) => vlok.depth === 'far');
  const dicht = vlokken.filter((vlok) => vlok.depth === 'near');

  const gemiddelde = (lijst) => lijst.reduce((sum, vlok) => sum + vlok.duration, 0) / lijst.length;

  assert.ok(gemiddelde(dicht) < gemiddelde(ver), 'de nabije vlokken vallen niet sneller');
});

test('vlokken ver weg zijn onscherper dan vlokken dichtbij', () => {
  const vlokken = buildSnow(120);
  const ver = vlokken.filter((vlok) => vlok.depth === 'far');
  const dicht = vlokken.filter((vlok) => vlok.depth === 'near');

  const gemiddelde = (lijst) => lijst.reduce((sum, vlok) => sum + vlok.blur, 0) / lijst.length;

  assert.ok(gemiddelde(ver) > gemiddelde(dicht), 'de verre vlokken zijn niet onscherper');
});

test('de vlokken zijn niet volledig onzichtbaar of volledig wit', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.opacity > 0, 'een vlok is onzichtbaar');
    assert.ok(vlok.opacity < 1, 'een vlok is volledig wit');
  }
});

test('de vlokken beginnen al onderweg, niet bij het scherm', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.delay <= 0, 'een vlok wacht op het begin van de val');
  }
});

test('de vertraging is nooit langer dan de valtijd', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.delay >= -vlok.duration, 'een vlok wacht langer dan zijn val duurt');
  }
});

test('de vlokken zwaaien, maar niet ver buiten het scherm', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.sway > 0, 'een vlok zwaait niet');
    assert.ok(vlok.sway <= 60, `een vlok zwaait te ver: ${vlok.sway}`);
  }
});

test('een vlok is nooit breder dan hoog', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.stretch >= 1, 'een vlok is breder dan hoog');
  }
});

test('snelle vlokken worden verder opgerekt dan trage vlokken', () => {
  const vlokken = buildSnow(120);
  const ver = vlokken.filter((vlok) => vlok.depth === 'far');
  const dicht = vlokken.filter((vlok) => vlok.depth === 'near');

  const gemiddelde = (lijst) => lijst.reduce((sum, vlok) => sum + vlok.stretch, 0) / lijst.length;

  assert.ok(gemiddelde(dicht) > gemiddelde(ver), 'de nabije vlokken worden niet verder opgerekt');
});

test('de vlokken drijven niet allemaal dezelfde kant op', () => {
  const vlokken = buildSnow(120);
  const links = vlokken.filter((vlok) => vlok.wind < 0).length;
  const rechts = vlokken.filter((vlok) => vlok.wind > 0).length;

  /*
   *  Zonder wind zouden alle vlokken in evenwijdige banen vallen. Met een
   *  eigen windrichting per vlok verdeelt de lucht zich.
   */
  assert.ok(links > 0, 'geen enkele vlok drijft naar links');
  assert.ok(rechts > 0, 'geen enkele vlok drijft naar rechts');
});

test('de wind blijft binnen de schermhoogte', () => {
  for (const vlok of buildSnow(80)) {
    assert.ok(vlok.wind > -40 && vlok.wind < 40, `de wind is te sterk: ${vlok.wind}`);
  }
});

test('vlokken dichtbij tuimelen sterker dan vlokken ver weg', () => {
  const vlokken = buildSnow(120);
  const ver = vlokken.filter((vlok) => vlok.depth === 'far');
  const dicht = vlokken.filter((vlok) => vlok.depth === 'near');

  const gemiddelde = (lijst) => lijst.reduce((sum, vlok) => sum + vlok.spin, 0) / lijst.length;

  assert.ok(gemiddelde(dicht) > gemiddelde(ver), 'de nabije vlokken tuimelen niet sterker');
});

test('de vlokken hebben elk een tint', () => {
  const tinten = new Set(buildSnow(80).map((vlok) => vlok.tone));
  assert.ok(tinten.size > 1, 'alle vlokken hebben dezelfde tint');
});

test('niet alle vlokken zijn wit', () => {
  const vlokken = buildSnow(120);
  const wit = vlokken.filter((vlok) => vlok.tone === 'white').length;

  assert.ok(wit < vlokken.length, 'alle vlokken zijn wit');
});

test('slechts een deel van de vlokken schittert', () => {
  const vlokken = buildSnow(120);
  const schitterend = vlokken.filter((vlok) => vlok.sparkle).length;

  assert.ok(schitterend > 0, 'geen enkele vlok schittert');
  assert.ok(schitterend < vlokken.length / 2, 'te veel vlokken schitteren');
});

test('de bokeh-vlekken schitteren nooit', () => {
  for (const vlok of buildSnow(120).filter((vlok) => vlok.depth === 'bokeh')) {
    assert.equal(vlok.sparkle, false);
  }
});

test('de generator bepaalt de uitkomst', () => {
  /*
   *  Met een vaste generator krijg je altijd dezelfde sneeuw. Zo is de
   *  verdeling reproduceerbaar te testen.
   */
  const eerste = buildSnow(20, vasteRandom(0.5));
  const tweede = buildSnow(20, vasteRandom(0.5));

  assert.deepEqual(eerste, tweede);
});

test('de generator bepaalt ook de positie', () => {
  const links = buildSnow(20, vasteRandom(0));
  const rechts = buildSnow(20, vasteRandom(0.999));

  assert.ok(
    gemiddeldeLinks(links) < gemiddeldeLinks(rechts),
    'de generator heeft geen invloed op de positie'
  );
});

function gemiddeldeLinks(vlokken) {
  return vlokken.reduce((sum, vlok) => sum + vlok.left, 0) / vlokken.length;
}