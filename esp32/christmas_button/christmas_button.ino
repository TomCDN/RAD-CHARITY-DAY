/*
 * ============================================================================
 *  Christmas 10 Seconds - ESP32 firmware
 * ============================================================================
 *
 *  De ESP32 is in dit spel niets meer dan een draadloze knop. Alle tijdmeting
 *  gebeurt in de browser (performance.now()); de kaart stuurt alleen
 *  "er is gedrukt"-signalen over de USB-serialepoort.
 *
 *  Protocol (regel-gebaseerd, UTF-8, afgesloten met \n):
 *
 *      HELLO           eenmalig bij het opstarten
 *      HEARTBEAT      elke HEARTBEAT_MS milliseconden
 *      BUTTON_PRESS   bij elke geldige druk
 *
 *  LET OP: de backend (backend/serial-session.js) zet de verbinding pas op
 *  "ESP32 verbonden" zodra HELLO of HEARTBEAT binnenkomt. Elke andere regel
 *  telt de backend als "vreemde data" en toont een waarschuwing. Stuur dus
 *  uitsluitend de drie regels hierboven.
 *
 * ============================================================================
 *  DE KNOP-PIN AUTOMATISCH VINDEN
 * ============================================================================
 *
 *  Je hoeft NIET te weten op welke pin je knop zit. De firmware scant zelf
 *  alle bruikbare GPIO-pinnen en gebruikt de eerste pin die een echte druk
 *  laat zien.
 *
 *  Wil je liever een vaste pin? Zet die dan in build_opt.h:
 *
 *      #define BUTTON_PIN 4
 *
 *  Laat je BUTTON_PIN op 0 staan, dan gaat de automatische zoekmodus aan.
 *
 *  LET OP: gebruik NOOIT een UART-pin als knopinvoer. GPIO 1 is de TX-pin
 *  en GPIO 3 de RX-pin van de poort waarmee deze kaart met de backend
 *  praat. Zet je die als invoer met pull-up, dan trekt de firmware zichzelf
 *  de stekker eruit: de kaart stuurt dan geen HELLO en de backend ziet
 *  helemaal niets. De zoekmodus slaat deze pinnen daarom over, net als
 *  GPIO 0 (de BOOT-knop), GPIO 2 (de LED) en GPIO 6-11 (de SPI-flash).
 *
 * ============================================================================
 *  AANSLUITING
 * ============================================================================
 *
 *      ESP32 GPIO x  ----[ knop ]----  GND
 *
 *  Met INPUT_PULLUP staat de pin vanzelf op HIGH. De knop moet de pin naar
 *  GND trekken; ingedrukt wordt de pin dus LOW. Op 3V3 aansluiten werkt
 *  NIET: dan verandert de pin nooit en wordt er nooit een BUTTON_PRESS
 *  gestuurd.
 *
 * ============================================================================
 *  HOE LAAD JE DEZE CODE OP DE ESP32?
 * ============================================================================
 *
 *  1. Sluit de ESP32 aan met een USB-kabel op de laptop.
 *  2. Open in de Arduino IDE de MAP "esp32/christmas_button".
 *     De IDE opent dan automatisch dit bestand. De andere bestanden in de
 *     map worden vanzelf meegecompileerd.
 *  3. Kies het board via het dropdownmenu bovenin:
 *         ESP32 DevKit V1 -> "ESP32 Dev Module"
 *         ESP32-C3        -> "ESP32C3 Dev Module"
 *         ESP32-S3        -> "ESP32S3 Dev Module"
 *  4. Kies bij "Poort" de COM-poort van de ESP32.
 *  5. Klik op de knop "Upload" (pijl omhoog, linksboven).
 *
 *  LET OP bij het flashen: als de kaart al draait, moet je hem in de
 *  downloademodus zetten. Houd de BOOT-knop ingedrukt, tik op EN (of laat
 *  de USB-kabel eruit en er weer in gaan terwijl je BOOT vasthoudt), laat
 *  beide knoppen los en upload meteen.
 *
 *  De USB-kabel mag je tussentijds NIET losmaken.
 *
 *  HERKEN JE PROBLEEM? Op deze kaart draait de bootloader goed, maar de
 *  applicatie niet. In de Seriemonitor zie je dan uitsluitend dit, en
 *  daarna niets meer:
 *
 *      ets Jul 29 2019 12:21:46
 *      rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)
 *      ...
 *      entry 0x400805b4
 *
 *  Een "HELLO" ontbreekt dan. Dat betekent dat de kaart vastzit: flash hem
 *  opnieuw met de BOOT-knop volgens de stappen hierboven.
 *
 *  Na het uploaden moet in de Seriemonitor (115200 baud) te zien zijn:
 *         HELLO
 *         HEARTBEAT
 *         HEARTBEAT
 *         ...
 *
 *  Druk je op de knop, dan verschijnt daartussen:
 *         BUTTON_PRESS
 *
 *  In de zoekmodus zie je bovendien welke pin de knop bleek te zijn:
 *         BUTTON_FOUND=12
 *
 *  Zie je in plaats daarvan regels als
 *  "DEBUG | [NimbleBluetooth] ...", dan draait er nog andere firmware op de
 *  kaart. Upload dan dit bestand opnieuw.
 * ============================================================================
 */

#include <Arduino.h>

#if defined(ARDUINO_ARCH_ESP32)
#include <esp_task_wdt.h>
#include <esp_arduino_version.h>
#endif

#include "ButtonDebouncer.h"
#include "ButtonFinder.h"
#include "SerialProtocol.h"

/*
 * build_opt.h bevat de optionele pin-overrides. De Arduino ESP32-core voegt
 * de macro's uit dat bestand ook zelf toe aan de compileercommando's, maar
 * door het bestand hier expliciet te includen werkt de #ifndef-logica
 * hieronder ook bij het testen op de desktop.
 */
#if __has_include("build_opt.h")
#include "build_opt.h"
#endif

// ---------------------------------------------------------------------------
//  Configuratie
// ---------------------------------------------------------------------------

/*
 *  De pin waarop de knop zit.
 *
 *  Standaard 0 = automatisch zoeken. Zet een vast nummer in build_opt.h
 *  (of via -DBUTTON_PIN=4) om de zoekmodus uit te schakelen.
 */
#ifndef BUTTON_PIN
#define BUTTON_PIN 0
#endif

#ifndef LED_PIN
#define LED_PIN 2
#endif

#ifndef SERIAL_BAUD
#define SERIAL_BAUD 115200
#endif

/* Stabiliteitstijd: de pin moet DEBOUNCE_MS onafgebroken hetzelfde blijven
 * voordat de toestand als "stabiel" geldt. */
static constexpr uint32_t DEBOUNCE_MS = 35;

/* Interval tussen twee hartslagberichten. */
static constexpr uint32_t HEARTBEAT_MS = 5000;

/* De LED licht kort op bij een druk, zodat je zonder de laptop kunt zien dat de
 * knop is geregistreerd. */
static constexpr uint32_t LED_FEEDBACK_MS = 80;

/* Wachttijd voor het initialiseren van USB-CDC op de ESP32-S3/C3. */
static constexpr uint32_t USB_SETTLE_MS = 120;

/* Initialiseren van de watchdog met deze timeout (seconden). */
static constexpr uint32_t WDT_TIMEOUT_S = 15;

/*
 *  Pinnen die de zoekmodus scant.
 *
 *  GPIO 6 t/m 11 horen bij de SPI-flash: daar lezen geeft willekeurige
 *  waarden, dus die worden overgeslagen. GPIO 0 (de BOOT-knop) wordt ook
 *  overgeslagen.
 *
 *  LET OP: GPIO 1 en GPIO 3 zijn de UART0-pinnen (TX en RX). Die worden
 *  NIET gescand. Als je die als invoer met pull-up instelt, trek je je
 *  eigen seriële verbinding eruit: de kaart kan dan geen HELLO meer
 *  sturen en de backend ziet helemaal niets. Dat is een klassieke
 *  valkuil, dus deze pinnen staan hier bewust niet in.
 *
 *  GPIO 2 is de LED-pin van de meeste DevKit-borden en wordt eveneens
 *  overgeslagen: hij wordt door de firmware zelf als uitgang gebruikt.
 */
static const uint8_t SCAN_PINS[] = {
    4, 5,
    12, 13, 14, 15, 16, 17, 18, 19,
    21, 22, 23, 25, 26, 27,
    32, 33, 34, 35, 36, 39
};
static constexpr size_t SCAN_PIN_COUNT = sizeof(SCAN_PINS) / sizeof(SCAN_PINS[0]);

// ---------------------------------------------------------------------------
//  Watchdog
// ---------------------------------------------------------------------------

#if defined(ARDUINO_ARCH_ESP32)

/*
 *  De interne task-watchdog herstart de chip wanneer de firmware vastloopt.
 *
 *  De API verschilt per versie van de Arduino ESP32-core:
 *
 *    - core 2.x (IDF 4.4): esp_task_wdt_init(timeout, panic) initialiseert de
 *      watchdog en een tweede aanroep werkt de timeout gewoon bij.
 *    - core 3.x (IDF 5.x): de core initialiseert de watchdog al zelf. Een
 *      aanroep van esp_task_wdt_init() levert dan ESP_ERR_INVALID_STATE op en
 *      de functie heeft een volledig andere signatuur (config-struct).
 *      Daarom herconfigureren we in plaats van opnieuw te initialiseren.
 *
 *  De macro ESP_ARDUINO_VERSION_MAJOR bestaat in beide versies.
 */
static void setupWatchdog() {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  /*
   * Let op: de velden worden expliciet toegewezen in plaats van met een
   * designated initializer. De Arduino ESP32-core compileert met C++17, en
   * designated initializers zijn pas sinds C++20 beschikbaar.
   */
  esp_task_wdt_config_t config;
  config.timeout_ms = WDT_TIMEOUT_S * 1000;
  config.idle_core_mask = 0;
  config.trigger_panic = true;

  // De core heeft de watchdog al geinitialiseerd: herconfigureer hem.
  esp_task_wdt_reconfigure(&config);
  esp_task_wdt_add(NULL);
#else
  // Core 2.x: initialiseer met de gewenste timeout en meld de loop-task aan.
  esp_task_wdt_init(WDT_TIMEOUT_S, true);
  esp_task_wdt_add(NULL);
#endif
}

static void resetWatchdog() {
  esp_task_wdt_reset();
}

#else  // niet-ESP32 (bijvoorbeeld de desktop-build)

static void setupWatchdog() {}
static void resetWatchdog() {}

#endif

// ---------------------------------------------------------------------------
//  Statusled
// ---------------------------------------------------------------------------

class StatusLed {
 public:
  void begin(uint8_t pin) {
    pin_ = pin;
    pinMode(pin_, OUTPUT);
    digitalWrite(pin_, LOW);
  }

  /* Laat de LED kort oplichten als bevestiging van een druk. */
  void flash(uint32_t now, uint32_t durationMs) {
    if (untilMs_ == 0) {
      digitalWrite(pin_, HIGH);
      untilMs_ = now + durationMs;
    }
  }

  void update(uint32_t now) {
    if (untilMs_ != 0 && static_cast<int32_t>(now - untilMs_) >= 0) {
      digitalWrite(pin_, LOW);
      untilMs_ = 0;
    }
  }

 private:
  uint8_t pin_ = 0;
  uint32_t untilMs_ = 0;
};

// ---------------------------------------------------------------------------
//  Globals
// ---------------------------------------------------------------------------

static ButtonDebouncer button;      // vaste pin (als BUTTON_PIN != 0)
static ButtonFinder finder;         // automatische zoekmodus
static StatusLed led;
static uint32_t lastHeartbeatMs = 0;

static bool useAutoDetect = (BUTTON_PIN == 0);
static bool activeStates[SCAN_PIN_COUNT] = {false};
static int foundPin = -1;

// ---------------------------------------------------------------------------
//  Arduino entry points
// ---------------------------------------------------------------------------

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(USB_SETTLE_MS);

  if (useAutoDetect) {
    /*
     *  Zoekmodus: alle pinnen als invoer met pull-up instellen. De eerste
     *  pin die een echte druk laat zien wordt de knop.
     */
    for (size_t i = 0; i < SCAN_PIN_COUNT; i += 1) {
      pinMode(SCAN_PINS[i], INPUT_PULLUP);
      activeStates[i] = digitalRead(SCAN_PINS[i]) == LOW;
    }
    finder.begin(SCAN_PINS, SCAN_PIN_COUNT, DEBOUNCE_MS);
  } else {
    /*
     *  Vaste pin. Start vanuit de werkelijke stand van de pin, zodat een
     *  knop die al ingedrukt is bij het opstarten geen directe "druk"
     *  oplevert.
     */
    pinMode(BUTTON_PIN, INPUT_PULLUP);
    button.begin(digitalRead(BUTTON_PIN) == LOW, DEBOUNCE_MS);
  }

  led.begin(LED_PIN);

  setupWatchdog();

  Serial.println(protocol::MSG_HELLO);
}

void loop() {
  const uint32_t now = millis();

  if (useAutoDetect) {
    // Lees alle gescande pinnen en geef ze aan de zoeker.
    for (size_t i = 0; i < SCAN_PIN_COUNT; i += 1) {
      activeStates[i] = digitalRead(SCAN_PINS[i]) == LOW;
    }

    const int nieuwPin = finder.update(activeStates, now);
    if (nieuwPin >= 0 && foundPin != nieuwPin) {
      foundPin = nieuwPin;
      Serial.print("BUTTON_FOUND=");
      Serial.println(foundPin);
    }

    if (finder.consumePress()) {
      led.flash(now, LED_FEEDBACK_MS);
      Serial.println(protocol::MSG_BUTTON_PRESS);
    }
  } else {
    button.update(digitalRead(BUTTON_PIN) == LOW, now);

    if (button.consumePress()) {
      led.flash(now, LED_FEEDBACK_MS);
      Serial.println(protocol::MSG_BUTTON_PRESS);
    }
  }

  led.update(now);

  if (protocol::dueForHeartbeat(now, lastHeartbeatMs, HEARTBEAT_MS)) {
    lastHeartbeatMs = now;
    Serial.println(protocol::MSG_HEARTBEAT);
  }

  resetWatchdog();
}
