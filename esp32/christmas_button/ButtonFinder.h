/*
 *  ButtonFinder.h
 *
 *  Zoekt de GPIO-pin waarop de knop is aangesloten.
 *
 *  Het probleem bij dit project was dat de knop op een andere pin dan
 *  GPIO 4 bleek te zitten. Zonder te weten welke pin het is, werkt de
 *  firmware niet. Deze klasse scant daarom meerdere pinnen tegelijk en
 *  zet de eerste pin die een echte druk laat zien vast als "de knop".
 *
 *  De klasse bevat geen Arduino- of hardwareafhankelijkheden: de logica neemt
 *  de ruwe staten en een tijdstip als invoer. Daardoor is dezelfde code
 *  zowel op de ESP32 als in een unittest te gebruiken.
 *
 *  Actief niveau: de knop is "actief" (ingedrukt) wanneer de pin LOW is.
 */

#ifndef BUTTON_FINDER_H
#define BUTTON_FINDER_H

#include <stdint.h>
#include <stddef.h>

class ButtonFinder {
 public:
  /*
   *  Initialiseer de zoeker.
   *
   *  @param pins        de pinnen die gescand worden
   *  @param pinCount    aantal pinnen in de array
   *  @param debounceMs  stabiliteitstijd in milliseconden
   */
  void begin(const uint8_t* pins, size_t pinCount, uint32_t debounceMs) {
    pins_ = pins;
    pinCount_ = pinCount;
    debounceMs_ = debounceMs;

    lockedIndex_ = -1;
    pressPending_ = false;
    pressCount_ = 0;
    justLocked_ = false;

    for (size_t i = 0; i < pinCount_ && i < MAX_PINS; i += 1) {
      lastState_[i] = false;
      changedAt_[i] = 0;
          pressReported_[i] = false;
    }
  }

  /*
   *  Voer de ruwe staten van alle pinnen door.
   *
   *  @param activeStates  voor elke pin true wanneer die LOW (ingedrukt) is
   *  @param nowMs         huidige tijd in milliseconden
   *  @return het nummer van de pin die zojuist als knop is vastgesteld,
   *          of -1 wanneer er niets veranderde.
   */
  int update(const bool* activeStates, uint32_t nowMs) {
    justLocked_ = false;

    for (size_t i = 0; i < pinCount_ && i < MAX_PINS; i += 1) {
      const bool active = activeStates[i];

      if (active != lastState_[i]) {
        // De pin veranderde: het stabiliteitsvenster opnieuw starten.
        lastState_[i] = active;
        changedAt_[i] = nowMs;
          if (!active) {
            // De knop is losgelaten: de volgende druk telt weer als nieuw.
            pressReported_[i] = false;
          }
        continue;
      }

      if (!active) continue;                            // niet ingedrukt
      if (nowMs - changedAt_[i] < debounceMs_) continue;  // nog niet stabiel
        if (pressReported_[i]) continue;                   // al gemeld

      /*
       *  De pin is nu DEBOUNCE_MS stabiel ingedrukt. Dat is een echte druk.
         *  Elke druk wordt maar een keer gemeld, ook al blijft de knop
         *  ingedrukt.
       */
        pressReported_[i] = true;

      if (lockedIndex_ < 0) {
        lockedIndex_ = static_cast<int>(i);
        justLocked_ = true;
        } else if (static_cast<int>(i) != lockedIndex_) {
          // Een andere pin dan de gevonden knop: die telt niet mee.
          continue;
      }

        pressPending_ = true;
        pressCount_ += 1;
    }

    if (justLocked_) return pins_[lockedIndex_];
    return -1;
  }  /*
   *  Geeft true terug als er sinds de vorige aanroep een druk was op de
   *  gevonden knop, en reset die vlag.
   */
  bool consumePress() {
    if (!pressPending_) return false;
    pressPending_ = false;
    return true;
  }

  /* De vastgestelde knop-pin, of -1 als er nog geen knop gevonden is. */
  int lockedPin() const {
    return lockedIndex_ < 0 ? -1 : pins_[lockedIndex_];
  }

  /* Aantal gedetecteerde drukken. */
  uint32_t pressCount() const { return pressCount_; }

  /* Is er al een knop gevonden? */
  bool hasLock() const { return lockedIndex_ >= 0; }

 private:
  static constexpr size_t MAX_PINS = 40;

  const uint8_t* pins_ = nullptr;
  size_t pinCount_ = 0;
  uint32_t debounceMs_ = 0;

  bool lastState_[MAX_PINS] = {false};
  uint32_t changedAt_[MAX_PINS] = {0};
    bool pressReported_[MAX_PINS] = {false};

  int lockedIndex_ = -1;
  bool pressPending_ = false;
  bool justLocked_ = false;
  uint32_t pressCount_ = 0;
};

#endif  // BUTTON_FINDER_H
