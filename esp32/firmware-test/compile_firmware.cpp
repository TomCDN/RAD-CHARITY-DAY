/*
 *  Compileert christmas_button.ino op de desktop met een Arduino-stub.
 *
 *  Doel: controleren dat de volledige firmware syntaxeel correct is en
 *  uitsluitend API gebruikt die daadwerkelijk in de Arduino-core bestaat.
 *
 *  Compileren (voor core 3.x):
  *      g++ -std=c++17 -Wall -Wextra -fsyntax-only \
  *          -DARDUINO_ARCH_ESP32 -DCORE_VERSION_MAJOR=3 \
  *          -I esp32/firmware-test \
  *          esp32/firmware-test/compile_firmware.cpp
  *
  *  Compileren (voor core 2.x):
  *      g++ -std=c++17 -Wall -Wextra -fsyntax-only \
  *          -DARDUINO_ARCH_ESP32 -DCORE_VERSION_MAJOR=2 \
  *          -I esp32/firmware-test \
  *          esp32/firmware-test/compile_firmware.cpp
 */

#include "Arduino.h"

HardwareSerial Serial;

 #include "../christmas_button/christmas_button.ino"

int main() {
  setup();
  for (int i = 0; i < 5; i += 1) loop();
  return 0;
}
