import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 *  Test voor de logica van de ESP32-firmware.
 *
 *  Waarom deze test in JavaScript en niet in C++?
 *  ---------------------------------------------
 *  Op machines met een strak toepassingsbeheerbeleid (AppLocker/WDAC) worden
 *  net gecompileerde bestanden (.exe, .dll, .node) geblokkeerd. Daardoor kon
 *  een native test niet betrouwbaar draaien.
 *
 *  Deze test lost dat op in twee stappen:
 *
 *    1. Het algoritme wordt in JavaScript nagemaakt en grondig getest. Dit is
 *       dezelfde logica als in ButtonDebouncer.h, maar dan uitvoerbaar.
 *    2. De C++-bron wordt structureel gecontroleerd, zodat de twee
 *       implementaties niet uit elkaar kunnen lopen: dezelfde constanten,
 *       dezelfde voorwaarden en dezelfde volgorde van stappen.
 *
 *  De C++-code zelf wordt gecompileerd door `npm run test:firmware:build`.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const sketchDir = path.join(here, '..', 'christmas_button');

/**
 *  Nagemaakte versie van ButtonFinder (zie ButtonFinder.h).
 *
 *  Zoekt de eerste pin die een echte druk laat zien.
 */
class ButtonFinder {
  begin(pins, pinCount, debounceMs) {
    this.pins = pins;
    this.pinCount = pinCount;
    this.debounceMs = debounceMs;
    this.lockedIndex = -1;
    this.pressPending = false;
    this.pressCount = 0;
    this.lastState = new Array(pinCount).fill(false);
    this.changedAt = new Array(pinCount).fill(0);
      this.pressReported = new Array(pinCount).fill(false);
  }

  update(activeStates, nowMs) {
    let justLocked = false;

    for (let i = 0; i < this.pinCount; i += 1) {
      const active = activeStates[i];

      if (active !== this.lastState[i]) {
        this.lastState[i] = active;
        this.changedAt[i] = nowMs;
          if (!active) this.pressReported[i] = false;
        continue;
      }

      if (!active) continue;
      if (nowMs - this.changedAt[i] < this.debounceMs) continue;
        if (this.pressReported[i]) continue;

        this.pressReported[i] = true;

      if (this.lockedIndex < 0) {
        this.lockedIndex = i;
        justLocked = true;
        } else if (this.lockedIndex !== i) {
          continue;
      }

        this.pressPending = true;
        this.pressCount += 1;
    }

    return justLocked ? this.pins[this.lockedIndex] : -1;
  }

  consumePress() {
    if (!this.pressPending) return false;
    this.pressPending = false;
    return true;
  }

  lockedPin() {
    return this.lockedIndex < 0 ? -1 : this.pins[this.lockedIndex];
  }

    get presses() {
      return this.pressCount;
  }
}

/**
 *  Nagemaakte versie van ButtonDebouncer (zie ButtonDebouncer.h).
 *
 *  Actief niveau: de knop is actief (ingedrukt) wanneer de pin LOW is.
 */
class ButtonDebouncer {
  begin(initiallyActive, debounceMs) {
    this.debounceMs = debounceMs;
    this.rawActive = initiallyActive;
    this.stableActive = initiallyActive;
    this.pressPending = false;
    this.changedAtMs = 0;
    this.pressCount = 0;
    this.lastPressMs = 0;
  }

  update(activeRaw, nowMs) {
    if (activeRaw !== this.rawActive) {
      this.rawActive = activeRaw;
      this.changedAtMs = nowMs;
      return;
    }
    if (this.rawActive === this.stableActive) return;
    if (nowMs - this.changedAtMs < this.debounceMs) return;

    this.stableActive = this.rawActive;
    if (this.stableActive) {
      this.pressPending = true;
      this.pressCount += 1;
      this.lastPressMs = nowMs;
    }
  }

  consumePress() {
    if (!this.pressPending) return false;
    this.pressPending = false;
    return true;
  }

  isDown() {
    return this.stableActive;
  }
}

/** Nagemaakte versie van SerialProtocol::dueForHeartbeat. */
function dueForHeartbeat(nowMs, lastSentMs, intervalMs) {
  return nowMs - lastSentMs >= intervalMs;
}

test('een schone druk levert precies een event', () => {
  const button = new ButtonDebouncer();
  button.begin(false, 35);

  button.update(true, 0);
  button.update(true, 10);
  assert.equal(button.consumePress(), false, 'nog geen druk tijdens het stabiliteitsvenster');

  button.update(true, 40);
  assert.equal(button.consumePress(), true, 'druk na het stabiliteitsvenster');
  assert.equal(button.consumePress(), false, 'de druk wordt maar een keer gemeld');
  assert.equal(button.pressCount, 1);
  assert.equal(button.isDown(), true);
});

test('contact-ratel levert geen extra events', () => {
  const button = new ButtonDebouncer();
  button.begin(false, 35);

  for (let t = 0; t <= 200; t += 5) {
    button.update(Math.floor(t / 5) % 2 === 0, t);
  }
  assert.equal(button.pressCount, 0, 'geen enkele druk door ratelen');

  button.update(true, 210);
  button.update(true, 250);
  assert.equal(button.pressCount, 1, 'wel een druk na het ratelen');
});

test('loslaten en opnieuw indrukken levert twee events', () => {
  const button = new ButtonDebouncer();
  button.begin(false, 35);

  button.update(true, 0);
  button.update(true, 40);
  assert.equal(button.consumePress(), true, 'eerste druk');

  button.update(false, 60);
  button.update(false, 100);
  assert.equal(button.consumePress(), false, 'loslaten levert geen druk op');
  assert.equal(button.isDown(), false);

  button.update(true, 120);
  button.update(true, 160);
  assert.equal(button.consumePress(), true, 'tweede druk');
  assert.equal(button.pressCount, 2);
});

test('een al ingedrukte knop levert bij het opstarten geen druk', () => {
  const button = new ButtonDebouncer();
  button.begin(true, 35);

  button.update(true, 0);
  button.update(true, 100);
  assert.equal(button.consumePress(), false, 'geen spook-druk bij het opstarten');
  assert.equal(button.pressCount, 0);

  button.update(false, 120);
  button.update(false, 160);
  button.update(true, 180);
  button.update(true, 220);
  assert.equal(button.consumePress(), true, 'echte druk na loslaten');
});

test('het hartslaginterval', () => {
  assert.equal(dueForHeartbeat(0, 0, 5000), false);
  assert.equal(dueForHeartbeat(4999, 0, 5000), false);
  assert.equal(dueForHeartbeat(5000, 0, 5000), true);
  assert.equal(dueForHeartbeat(9999, 5000, 5000), false);
  assert.equal(dueForHeartbeat(10000, 5000, 5000), true);
});

/*
 *  --- Controleer dat de C++-bron dezelfde logica gebruikt ---
 */

const debouncerSource = fs.readFileSync(path.join(sketchDir, 'ButtonDebouncer.h'), 'utf8');
const protocolSource = fs.readFileSync(path.join(sketchDir, 'SerialProtocol.h'), 'utf8');
const inoSource = fs.readFileSync(path.join(sketchDir, 'christmas_button.ino'), 'utf8');

test('de C++-debouncer gebruikt dezelfde stappen als de JavaScript-versie', () => {
  // De volgorde van de controles bepaalt het gedrag en moet overeenkomen.
  const stappen = [
    'if (activeRaw != rawActive_)',
    'if (rawActive_ == stableActive_) return;',
    'if (nowMs - changedAtMs_ < debounceMs_) return;',
    'stableActive_ = rawActive_;',
    'pressPending_ = true;'
  ];

  let vorigeIndex = -1;
  for (const stap of stappen) {
    const index = debouncerSource.indexOf(stap);
    assert.notEqual(index, -1, `stap ontbreekt in ButtonDebouncer.h: ${stap}`);
    assert.ok(index > vorigeIndex, `stap staat niet in de juiste volgorde: ${stap}`);
    vorigeIndex = index;
  }
});

test('de C++-debouncer reset de press-vlag bij consumePress', () => {
  assert.match(debouncerSource, /bool consumePress\(\)[\s\S]*pressPending_ = false;[\s\S]*return true;/);
});

test('de C++-code gebruikt dezelfde standaard constanten', () => {
  assert.match(debouncerSource, /debounceMs_ = debounceMs/);
  assert.match(inoSource, /DEBOUNCE_MS = 35/);
  assert.match(inoSource, /HEARTBEAT_MS = 5000/);
  assert.match(inoSource, /#define BUTTON_PIN 4/);
});

test('de C++-code start vanuit de werkelijke pinstand', () => {
  assert.match(
    inoSource,
    /button\.begin\(digitalRead\(BUTTON_PIN\) == LOW, DEBOUNCE_MS\)/,
    'de knop moet starten vanuit de werkelijke stand, anders volgt een spook-druk'
  );
});

test('de protocolberichten komen exact overeen met de backend', () => {
  assert.match(protocolSource, /MSG_HELLO\[\] = "HELLO"/);
  assert.match(protocolSource, /MSG_HEARTBEAT\[\] = "HEARTBEAT"/);
  assert.match(protocolSource, /MSG_BUTTON_PRESS\[\] = "BUTTON_PRESS"/);
});

test('de C++-code gebruikt exact dezelfde hartslagvoorwaarde', () => {
  assert.match(protocolSource, /\(nowMs - lastSentMs\) >= intervalMs/);
});

test('de firmware gebruikt geen C++20-constructies', () => {
  // Designated initializers zijn pas sinds C++20 beschikbaar; de
  // Arduino ESP32-core compileert met C++17.
  const designatedInitializer = /^\s*\.\w+\s*=/m;
  for (const [naam, bron] of [['christmas_button.ino', inoSource], ['ButtonDebouncer.h', debouncerSource], ['SerialProtocol.h', protocolSource]]) {
    assert.equal(
      designatedInitializer.test(bron),
      false,
      `${naam} bevat een designated initializer, wat niet compileert met C++17`
    );
  }
});

test('de firmware gebruikt de watchdog-API van de juiste core-versie', () => {
  assert.match(inoSource, /ESP_ARDUINO_VERSION_MAJOR >= 3/);
  assert.match(inoSource, /esp_task_wdt_reconfigure\(&config\)/);
  assert.match(inoSource, /esp_task_wdt_init\(WDT_TIMEOUT_S, true\)/);
});

/*
 *  --- De automatische knop-detectie ---
 */

test('de zoekmodus vindt de pin waarop de knop zit', () => {
  const pins = [1, 2, 3, 4, 5, 12, 13];
  const finder = new ButtonFinder();
  finder.begin(pins, pins.length, 35);

  const states = new Array(pins.length).fill(false);

  // De knop zit op pin 4 (index 3).
  states[3] = true;
  for (let t = 0; t <= 100; t += 5) {
    finder.update(states, t);
  }

  assert.equal(finder.lockedPin(), 4, 'de zoeker moet pin 4 vinden');
});

test('de zoekmodus meldt de gevonden pin maar een keer', () => {
  const pins = [1, 2, 3, 4];
  const finder = new ButtonFinder();
  finder.begin(pins, pins.length, 35);

  const states = new Array(pins.length).fill(false);
  states[1] = true;

  let gemeld = -1;
  for (let t = 0; t <= 100; t += 5) {
    const nieuw = finder.update(states, t);
    if (nieuw >= 0) gemeld = nieuw;
  }

  assert.equal(gemeld, 2, 'de zoeker moet pin 2 melden');
});

test('de zoekmodus telt elke druk op de gevonden knop', () => {
  const pins = [1, 2, 3, 4];
  const finder = new ButtonFinder();
  finder.begin(pins, pins.length, 35);

  const states = new Array(pins.length).fill(false);
  states[1] = true;

  for (let t = 0; t <= 100; t += 5) finder.update(states, t);
  assert.equal(finder.consumePress(), true, 'eerste druk');
  assert.equal(finder.consumePress(), false, 'de druk wordt maar een keer gemeld');

  // Loslaten en opnieuw indrukken.
  states[1] = false;
  for (let t = 105; t <= 200; t += 5) finder.update(states, t);
  states[1] = true;
  for (let t = 205; t <= 300; t += 5) finder.update(states, t);

  assert.equal(finder.consumePress(), true, 'tweede druk');
  assert.equal(finder.presses, 2);
});

test('de zoekmodus negeert ratelcontacten', () => {
  const pins = [1, 2, 3, 4];
  const finder = new ButtonFinder();
  finder.begin(pins, pins.length, 35);

  const states = new Array(pins.length).fill(false);

  for (let t = 0; t <= 200; t += 5) {
    states[1] = Math.floor(t / 5) % 2 === 0;
    finder.update(states, t);
  }

  assert.equal(finder.lockedPin(), -1, 'er mag geen knop gevonden zijn');
  assert.equal(finder.presses, 0);
});

test('de C++-zoeker heeft dezelfde logica als de JavaScript-versie', () => {
  const finderSource = fs.readFileSync(path.join(sketchDir, 'ButtonFinder.h'), 'utf8');

  const stappen = [
    'if (active != lastState_[i])',
    'if (nowMs - changedAt_[i] < debounceMs_) continue;',
      'if (pressReported_[i]) continue;',
      'pressReported_[i] = true;',
    'if (lockedIndex_ < 0)',
    'pressPending_ = true;'
  ];

  let vorigeIndex = -1;
  for (const stap of stappen) {
    const index = finderSource.indexOf(stap);
    assert.notEqual(index, -1, `stap ontbreekt in ButtonFinder.h: ${stap}`);
    assert.ok(index > vorigeIndex, `stap staat niet in de juiste volgorde: ${stap}`);
    vorigeIndex = index;
  }
});

test('de firmware scant geen SPI-flash-pinnen en geen BOOT-knop', () => {
  // GPIO 0 (BOOT) en 6-11 (SPI-flash) mogen niet in de scanlijst staan.
  const match = inoSource.match(/static const uint8_t SCAN_PINS\[\] = \{([\s\S]*?)\};/);
  assert.ok(match, 'de scanlijst moet in de firmware staan');

  const pinnen = [...match[1].matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1]));
  assert.ok(!pinnen.includes(0), 'GPIO 0 (BOOT-knop) mag niet gescand worden');
  for (const pin of [6, 7, 8, 9, 10, 11]) {
    assert.ok(!pinnen.includes(pin), `GPIO ${pin} hoort bij de SPI-flash en mag niet gescand worden`);
  }
});

test('de firmware scant de UART0-pinnen niet', () => {
  /*
   *  GPIO 1 is de TX-pin en GPIO 3 de RX-pin van UART0, de poort waarmee
   *  de kaart met de backend praat. Als de firmware die als invoer met
   *  pull-up instelt, trekt ze haar eigen seriële verbinding eruit: de
   *  kaart stuurt dan geen HELLO meer en de backend ziet helemaal niets.
   */
  const match = inoSource.match(/static const uint8_t SCAN_PINS\[\] = \{([\s\S]*?)\};/);
  assert.ok(match, 'de scanlijst moet in de firmware staan');

  const pinnen = [...match[1].matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1]));
  for (const pin of [1, 3]) {
    assert.ok(
      !pinnen.includes(pin),
      `GPIO ${pin} is een UART0-pin en mag niet gescand worden`
    );
  }
});

test('de firmware scant de LED-pin niet', () => {
  /*
   *  GPIO 2 is op de meeste DevKit-borden de LED. De firmware gebruikt die
   *  zelf als uitgang, dus hij mag niet tegelijk als knopinvoer worden
   *  ingesteld.
   */
  const match = inoSource.match(/static const uint8_t SCAN_PINS\[\] = \{([\s\S]*?)\};/);
  assert.ok(match, 'de scanlijst moet in de firmware staan');

  const pinnen = [...match[1].matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1]));
  assert.ok(!pinnen.includes(2), 'GPIO 2 is de LED-pin en mag niet gescand worden');
});

test('de standaard is automatische zoekmodus', () => {
  assert.match(inoSource, /#define BUTTON_PIN 0/, 'standaard moet de zoekmodus aan staan');
  assert.match(inoSource, /useAutoDetect = \(BUTTON_PIN == 0\)/);
});
