/*
 *  Stub van esp_arduino_version.h voor de desktop-build.
 *
 *  De echte core levert ESP_ARDUINO_VERSION_MAJOR; de stub doet hetzelfde,
 *  maar dan op basis van de CORE_VERSION_MAJOR die je bij het compileren
 *  meegeeft.
 */

#ifndef ESP_ARDUINO_VERSION_STUB_H
#define ESP_ARDUINO_VERSION_STUB_H

#ifndef CORE_VERSION_MAJOR
#define CORE_VERSION_MAJOR 3
#endif

#define ESP_ARDUINO_VERSION_MAJOR CORE_VERSION_MAJOR
#define ESP_ARDUINO_VERSION_MINOR 0
#define ESP_ARDUINO_VERSION_PATCH 0

#define ESP_ARDUINO_VERSION_VAL(major, minor, patch) ((major << 16) | (minor << 8) | (patch))
#define ESP_ARDUINO_VERSION \
  ESP_ARDUINO_VERSION_VAL(ESP_ARDUINO_VERSION_MAJOR, ESP_ARDUINO_VERSION_MINOR, ESP_ARDUINO_VERSION_PATCH)

#endif  // ESP_ARDUINO_VERSION_STUB_H
