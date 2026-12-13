/*
 *  Stub van de ESP32-watchdogheaders voor de desktop-build.
 *
 *  Hiermee wordt de watchdog-code in christmas_button.ino gecompileerd alsof
 *  de echte ESP32-headers aanwezig zijn. De macro ARDUINO_ARCH_ESP32 wordt
 *  gezet, net als de echte core dat doet.
 *
 *  Er zijn twee varianten:
 *    - esp_task_wdt_stub_core2.h : de API van Arduino ESP32 core 2.x (IDF 4.4)
 *    - esp_task_wdt_stub_core3.h : de API van Arduino ESP32 core 3.x (IDF 5.x)
 *
 *  De juiste variant wordt gekozen met -DCORE_VERSION_MAJOR=2 of 3.
 */

#ifndef ESP_TASK_WDT_STUB_H
#define ESP_TASK_WDT_STUB_H

#include <stdint.h>

#define ESP_OK 0
#define ESP_ERR_INVALID_STATE 0x103

typedef int esp_err_t;
typedef void *TaskHandle_t;

#if CORE_VERSION_MAJOR >= 3

/* Arduino ESP32 core 3.x (IDF 5.x) */
typedef struct {
  uint32_t timeout_ms;
  uint32_t idle_core_mask;
  bool trigger_panic;
} esp_task_wdt_config_t;

inline esp_err_t esp_task_wdt_reconfigure(const esp_task_wdt_config_t *) { return ESP_OK; }
inline esp_err_t esp_task_wdt_add(TaskHandle_t) { return ESP_OK; }
inline esp_err_t esp_task_wdt_reset() { return ESP_OK; }

#else

/* Arduino ESP32 core 2.x (IDF 4.4) */
inline esp_err_t esp_task_wdt_init(uint32_t, bool) { return ESP_OK; }
inline esp_err_t esp_task_wdt_add(TaskHandle_t) { return ESP_OK; }
inline esp_err_t esp_task_wdt_reset() { return ESP_OK; }

#endif

/* De versie-macro's komen uit esp_arduino_version.h; die worden hier niet
 * opnieuw gedefinieerd. */

#endif  // ESP_TASK_WDT_STUB_H
