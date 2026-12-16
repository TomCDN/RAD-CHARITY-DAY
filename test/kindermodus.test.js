import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KIDS_COEFFICIENT,
  DEFAULT_KIDS_MODE,
  DEFAULT_KIDS_PRIZE_LIST,
  calculateKidsWinChance,
  readKidsMode
} from '../src/kindermodus.ts';

test('de kindermodus heeft drie prijzen zonder vaste kansen', () => {
  assert.equal(DEFAULT_KIDS_PRIZE_LIST.prizes.length, 3);
  assert.equal(DEFAULT_KIDS_PRIZE_LIST.manual, false);
  assert.ok(DEFAULT_KIDS_PRIZE_LIST.prizes.every((prize) => prize.chance === null));
});

test('de kindermodus is makkelijker dan de gewone modus', () => {
  assert.ok(DEFAULT_KIDS_COEFFICIENT < 200, 'de kindermodus is niet makkelijker');
});

test('de kindermodus heeft geen hoofdprijs', () => {
  assert.equal(DEFAULT_KIDS_MODE.mainPrizeTolerance, 0);
});

test('zonder instellingen krijg je de standaard kindermodus', () => {
  const mode = readKidsMode(undefined);
  assert.equal(mode.coefficient, DEFAULT_KIDS_COEFFICIENT);
  assert.equal(mode.prizes.prizes.length, 3);
});

test('een lege instelling geeft de standaard kindermodus', () => {
  const mode = readKidsMode({});
  assert.equal(mode.coefficient, DEFAULT_KIDS_COEFFICIENT);
});

test('een ongeldige instelling geeft de standaard kindermodus', () => {
  const mode = readKidsMode({ coefficient: 'veel', prizes: { prizes: [] } });
  assert.equal(mode.coefficient, DEFAULT_KIDS_COEFFICIENT);
  assert.equal(mode.prizes.prizes.length, 3);
});

test('een geldige kindermodus blijft behouden', () => {
  const mode = readKidsMode({
    coefficient: 25,
    prizes: { prizes: [{ id: 'k1', name: 'Snoep', chance: null }], manual: false }
  });
  assert.equal(mode.coefficient, 25);
  assert.equal(mode.prizes.prizes[0].name, 'Snoep');
});

test('de kansverlaging is nooit kleiner dan 1', () => {
  const mode = readKidsMode({ coefficient: 0 });
  assert.equal(mode.coefficient, 1);
});

test('een kind die precies stopt heeft de volle kans', () => {
  assert.equal(calculateKidsWinChance(0, DEFAULT_KIDS_COEFFICIENT), 100);
});

test('een kind dat een seconde afwijkt heeft nog een halve kans', () => {
  /*
   *  Met 50 procent per seconde afwijking blijft er bij 1 seconde
   *  afwijking 50 procent over.
   */
  assert.equal(calculateKidsWinChance(1, DEFAULT_KIDS_COEFFICIENT), 50);
});

test('de kans van een kind is nooit lager dan 5 procent', () => {
  assert.equal(calculateKidsWinChance(10, DEFAULT_KIDS_COEFFICIENT), 5);
});

test('de kans van een kind is nooit hoger dan 100 procent', () => {
  assert.equal(calculateKidsWinChance(0, 10), 100);
});

test('de kansverlaging is onafhankelijk van de richting van de afwijking', () => {
  assert.equal(
    calculateKidsWinChance(0.5, DEFAULT_KIDS_COEFFICIENT),
    calculateKidsWinChance(-0.5, DEFAULT_KIDS_COEFFICIENT)
  );
});

test('een kind heeft meer kans dan een volwassene bij dezelfde afwijking', () => {
  /*
   *  Dat is het hele idee van de kindermodus: bij dezelfde afwijking heeft
   *  een kind meer kans om te winnen.
   */
  const kind = calculateKidsWinChance(0.5, DEFAULT_KIDS_COEFFICIENT);
  const volwassene = 100 - 200 * 0.5;

  assert.ok(kind > volwassene, 'een kind heeft niet meer kans');
});