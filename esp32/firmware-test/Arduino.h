/*
 *  Minimale Arduino-stub, alleen voor het compileren van de firmware op de
 *  desktop. Hiermee wordt gecontroleerd dat christmas_button.ino syntaxeel
 *  correct is en alleen de API gebruikt die echt bestaat.
 *
 *  Dit bestand wordt NIET meegecompileerd in de Arduino IDE; daar wordt de
  *  echte Arduino-core gebruikt. Het staat daarom bewust buiten de sketchmap.
  *
  *  De stub bootst ook de ESP32-specifieke headers na, zodat de
  *  watchdog-code voor Arduino ESP32 core 2.x én 3.x gecompileerd kan worden.
 */

#ifndef ARDUINO_H_STUB
#define ARDUINO_H_STUB

#include <stdint.h>
#include <stdio.h>

#define LOW 0
#define HIGH 1
#define INPUT_PULLUP 2
#define OUTPUT 1

inline unsigned long millis() {
  static unsigned long counter = 0;
  counter += 1;
  return counter;
}

inline void delay(unsigned long) {}

inline void pinMode(uint8_t, uint8_t) {}
inline int digitalRead(uint8_t) { return HIGH; }
inline void digitalWrite(uint8_t, uint8_t) {}

class HardwareSerial {
 public:
  void begin(unsigned long) {}
  void println(const char* s) { printf("%s\n", s); }
  void print(const char* s) { printf("%s", s); }
  void println(int v) { printf("%d\n", v); }
  void print(int v) { printf("%d", v); }
  void flush() {}
};

extern HardwareSerial Serial;

#endif  // ARDUINO_H_STUB
