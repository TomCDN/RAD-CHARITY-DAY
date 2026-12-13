/*
 *  build_opt.h - aanpassingen van de pinbezetting zonder de firmwarecode te
 *  wijzigen.
 *
 *  De Arduino ESP32-core kopieert dit bestandje bij het bouwen en voegt de
 *  hier gedefinieerde macro's toe aan alle compileercommando's. Daarmee kun
 *  je de knop- en LED-pin per board aanpassen zonder de sketch aan te raken.
 *
 *  INSTRUCTIE
 *  -----------
 *  1. Haal de regels van JOUW board van de commentaartekens (het teken //).
 *  2. Laat de regels van de andere boards op commentaar staan.
 *  3. Sla het bestand op en upload de sketch.
 *
 *  KNOP-PIN
 *  --------
 *  Standaard staat BUTTON_PIN op 0. Dat betekent: de firmware zoekt ZELF
 *  uit op welke pin je knop zit. Dat is het handigst, want je hoeft dan niet
 *  te gokken.
 *
 *  Weet je de pin wel, of wil je een vaste pin gebruiken? Haal dan de regel
 *  van het commentaarteken, bijvoorbeeld:
 *
 *      #define BUTTON_PIN 4
 *
 *  LET OP
 *  ------
 *  - Definieer een pin NIET dubbel. Wanneer je hieronder bijvoorbeeld
 *    BUTTON_PIN zet, moet de #define in christmas_button.ino daarvoor
 *    #ifndef gebruiken (en die doet dat al).
 *  - De zoekmodus slaat GPIO 0 over: dat is de BOOT-knop op het bord.
 *  - GPIO 6 t/m 11 horen bij de SPI-flash en worden ook overgeslagen.
 *  - NIET GEBRUIKEN als knopinvoer:
 *      GPIO 1  = TX-pin van de seriële poort
 *      GPIO 3  = RX-pin van de seriële poort
 *      GPIO 2  = de LED op de meeste DevKit-borden
 *    Met een van deze pinnen als knopinvoer trekt de firmware zichzelf
 *    de stekker eruit: de kaart stuurt dan geen HELLO en de backend ziet
 *    helemaal niets.
 * ============================================================================
 */

// ---------------------------------------------------------------------------
//  Kies je board en haal DEZE regels van de commentaartekens:
//
//  ESP32 DevKit V1 (30-pins bord, met USB op de pc)
//      #define LED_PIN 2
//
//  ESP32-C3 SuperMini (klein plaatje, 22-pins)
//      #define LED_PIN 8
//
//  ESP32-S3 DevKit / SuperMini
//      #define LED_PIN 48
//
//  ---------------------------------------------------------------------------
//  KNOP-PIN (optioneel, standaard automatisch zoeken):
//      #define BUTTON_PIN 4
//
//  NIET GEBRUIKEN als knopinvoer:
//      GPIO 0  = de BOOT-knop op het bord
//      GPIO 15 = start de kaart opnieuw (samen met EN)
//      GPIO 6-11 = horen bij de SPI-flash
//  ---------------------------------------------------------------------------
