/*
 *  ButtonDebouncer.h
 *
 *  Platform-onafhankelijke debounce-logica voor een enkele knop.
 *
 *  De klasse bevat geen Arduino- of hardwareafhankelijkheden: de logica neemt
 *  de ruwe digitale stand en een tijdstip als invoer. Daardoor is dezelfde
 *  code zowel op de ESP32 als in een native unittest te gebruiken, en kan de
 *  logica zonder hardware worden getest.
 *
 *  Actief niveau: de knop is "actief" (ingedrukt) wanneer de pin LOW is.
 */

#ifndef BUTTON_DEBOUNCER_H
#define BUTTON_DEBOUNCER_H

#include <stdint.h>

class ButtonDebouncer {
 public:
  /*
   *  Initialiseer de debouncer.
   *
   *  @param initiallyActive  de stand waarmee de knop start (true = ingedrukt).
   *                          Door hier de werkelijke stand mee te geven
   *                          voorkom je dat een al ingedrukte knop bij het
   *                          opstarten als een "druk" wordt gerapporteerd.
   *  @param debounceMs       stabiliteitstijd in milliseconden.
   */
  void begin(bool initiallyActive, uint32_t debounceMs) {
    debounceMs_ = debounceMs;
    rawActive_ = initiallyActive;
    stableActive_ = initiallyActive;
    pressPending_ = false;
    changedAtMs_ = 0;
    pressCount_ = 0;
    lastPressMs_ = 0;
  }

  /*
   *  Voer de ruwe stand door. Roep dit zo vaak mogelijk aan.
   *
   *  @param activeRaw  true wanneer de pin op het actieve niveau staat.
   *  @param nowMs      huidige tijd in milliseconden.
   */
  void update(bool activeRaw, uint32_t nowMs) {
    if (activeRaw != rawActive_) {
      // De pin veranderde: het stabiliteitsvenster opnieuw starten.
      rawActive_ = activeRaw;
      changedAtMs_ = nowMs;
      return;
    }

    if (rawActive_ == stableActive_) return;        // al stabiel
    if (nowMs - changedAtMs_ < debounceMs_) return;  // nog niet lang genoeg

    // De pin is nu lang genoeg stabiel: dit is de nieuwe stand.
    stableActive_ = rawActive_;

    if (stableActive_) {
      pressPending_ = true;
      pressCount_ += 1;
      lastPressMs_ = nowMs;
    }
  }

  /*
   *  Geeft true terug als er sinds de vorige aanroep een druk was, en reset
   *  die vlag. Zo wordt elke echte druk precies een keer gemeld.
   */
  bool consumePress() {
    if (!pressPending_) return false;
    pressPending_ = false;
    return true;
  }

  /* Huidige gedebouncede stand. */
  bool isDown() const { return stableActive_; }

  /* Aantal gedetecteerde drukken sinds begin(). */
  uint32_t pressCount() const { return pressCount_; }

  /* Tijdstip van de laatste druk. */
  uint32_t lastPressMs() const { return lastPressMs_; }

 private:
  uint32_t debounceMs_ = 0;
  bool rawActive_ = false;
  bool stableActive_ = false;
  bool pressPending_ = false;
  uint32_t changedAtMs_ = 0;
  uint32_t pressCount_ = 0;
  uint32_t lastPressMs_ = 0;
};

#endif  // BUTTON_DEBOUNCER_H
