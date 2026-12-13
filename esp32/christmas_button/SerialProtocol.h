/*
 *  SerialProtocol.h
 *
 *  Het lijndprotocol dat met de backend (backend/serial-session.js) wordt
 *  uitgewisseld. Platform-onafhankelijk, zodat het gedrag ook zonder ESP32
 *  getest kan worden.
 *
 *  Protocol (regel-gebaseerd, UTF-8, afgesloten met \n):
 *
 *      HELLO           eenmalig bij het opstarten
 *      HEARTBEAT      periodiek
 *      BUTTON_PRESS   bij elke geldige druk
 *
 *  De backend herkent uitsluitend deze exacte strings. Elke andere regel
 *  wordt door de backend als "vreemde data" geteld en leidt tot een
 *  waarschuwing in de interface.
 */

#ifndef SERIAL_PROTOCOL_H
#define SERIAL_PROTOCOL_H

#include <stdint.h>

namespace protocol {

static constexpr char MSG_HELLO[] = "HELLO";
static constexpr char MSG_HEARTBEAT[] = "HEARTBEAT";
static constexpr char MSG_BUTTON_PRESS[] = "BUTTON_PRESS";

/*
 *  Geeft aan of er op dit moment een hartslag verstuurd moet worden.
 *
 *  @param nowMs         huidige tijd in milliseconden.
 *  @param lastSentMs    tijdstip van de vorige hartslag.
 *  @param intervalMs    gewenste interval tussen hartslagen.
 */
inline bool dueForHeartbeat(uint32_t nowMs, uint32_t lastSentMs, uint32_t intervalMs) {
  return (nowMs - lastSentMs) >= intervalMs;
}

}  // namespace protocol

#endif  // SERIAL_PROTOCOL_H
