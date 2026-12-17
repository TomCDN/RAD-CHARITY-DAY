# Installatiehandleiding – Christmas 10 Seconds

Deze handleiding is bedoeld voor Windows.

> **Overzicht van alle benodigde libraries en tools: [LIBRARIES.md](LIBRARIES.md)**

## 1. Node.js installeren

1. Installeer Node.js LTS (20 of hoger) vanaf https://nodejs.org/.
2. Open een nieuw PowerShell-venster.
3. Controleer:

```powershell
node --version
npm --version
```

## 2. Dependencies installeren

1. Ga naar de RAD CHARITY DAY folder in je windows verkenner.
2. Druk op je rechter muisknop op het witte/zwarte stuk rechts van alle files
3. Druk op App-Extensies en druk op openen in Terminal
4. Kopieer de onderstaande tekst in de terminal.

npm install
npm run build


## 3. Starten
Kopieer de onderstaande tekst zonder "powershell" en de puntjes in je terminal.
```powershell
npm start
```

Open daarna http://127.0.0.1:3001. Voor ontwikkelaars kan `npm run dev` worden gebruikt.

## 4. Arduino IDE en ESP32-firmware

> De volledige lijst met benodigde libraries en tools staat in
> [LIBRARIES.md](LIBRARIES.md). De firmware heeft **geen** externe library
> nodig: alles komt uit het boardpakket *esp32 by Espressif Systems*.

1. Installeer Arduino IDE 2.x of 3.x.
2. Open **Bestand → Voorkeuren** en voeg de ESP32 Board Manager URL toe wanneer deze nog niet is ingesteld:
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
3. Open **Hulpmiddelen → Board → Board Manager**, zoek op `esp32` en installeer het pakket van Espressif Systems. Dit levert de compiler, de ESP32-headers en de `esp_task_wdt`-bibliotheek die de firmware gebruikt.
4. Kies het juiste bord:
   - ESP32 DevKit V1: **ESP32 Dev Module**
   - ESP32-C3 SuperMini: **ESP32C3 Dev Module**
   - ESP32-S3: een passend **ESP32S3 Dev Module**-bordprofiel
5. Open de sketchmap `esp32/christmas_button`. De Arduino IDE opent automatisch `christmas_button.ino`; de bestanden `ButtonDebouncer.h`, `SerialProtocol.h` en `build_opt.h` in dezelfde map worden vanzelf meegenomen.
6. Kies bij **Poort** de COM-poort van de ESP32.
7. Kies baudrate 115200 in het Seriemonitorvenster.
8. Upload de sketch.

> **Let op bij het ESP32-S3:** zet in de IDE *USB CDC On Boot* op **Enabled**,
> anders verschijnt er na het uploaden geen COM-poort.

### Als de kaart al draait: flashen met de BOOT-knop

De kaart kan alleen door software worden herstart, niet door software in
downloadmodus gezet. Daarom moet je hem **met de hand** in downloadmodus
zetten voordat je uploadt:

1. Houd de **BOOT**-knop ingedrukt.
2. Tik op **EN** (of haal de USB-kabel eruit en steek hem er meteen weer in).
3. Laat beide knoppen los.
4. Klik op **Upload** in de Arduino IDE.

De USB-kabel mag je tussentijds **niet** losmaken. Sluit de Seriemonitor pas
ná het uploaden, want die houdt de COM-poort bezet.

**Hoe je herkent dat de kaart vastzit:** open de Seriemonitor op 115200 baud.
Als je uitsluitend dit ziet, en daarna niets meer, dan draait de bootloader
maar de firmware niet:

```
ets Jul 29 2019 12:21:46
rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)
...
entry 0x400805b4
```

Een `HELLO` hoort er daarna te staan. De app in de browser meldt dit ook met
*"De ESP32 start de bootloader, maar de firmware start niet"*.

### Knop en LED per board

Standaard staat `BUTTON_PIN = 4` en `LED_PIN = 2`. Bij de ESP32-C3 en ESP32-S3 is pin 2 soms al in gebruik.

Pas de pins aan in [esp32/christmas_button/build_opt.h](esp32/christmas_button/build_opt.h) door de regel voor jouw board van de commentaartekens te halen:

```cpp
#define BUTTON_PIN 4
#define LED_PIN 8      // ESP32-C3 SuperMini
```

De Arduino IDE voegt deze macro's automatisch toe aan de compileercommando's,
dus de firmwarecode zelf hoeft niet te worden aangeraakt.

| ESP32-model | Knop | LED |
|---|---:|---:|
| ESP32 DevKit V1 | 4 | 2 |
| ESP32-C3 SuperMini | 4 | 8 |
| ESP32-S3 DevKit | 4 | 48 |

De LED licht kort op bij elke geregistreerde druk. Daarmee kun je controleren dat de knop werkt, zonder naar de laptop te kijken.

## 5. Aansluitschema

```text
ESP32 GPIO 4  ---- drukknop ---- GND
                         \
                          niet nodig
                           10 kOhm interne INPUT_PULLUP
```

Dit betekent letterlijk: sluit één kant van de knop aan op GPIO 4 en de andere kant op GND. Geen externe weerstand is nodig, omdat de firmware `INPUT_PULLUP` gebruikt.

## GPIO per model

| ESP32-model | Aanbevolen GPIO | Opmerking |
|---|---:|---|
| ESP32 DevKit V1 | 4 | Geschikt als digitale ingang; vermijd pins die bij boot toestand veranderen |
| ESP32-C3 SuperMini | 4 | Geschikt op veel C3-borden; controleer jouw specifieke pinout |
| ESP32-S3 | 4 | Geschikt op gangbare S3 DevKit/SuperMini-varianten; controleer vaste 5V/3V3 en USB-pinnen |

Op oudere ESP32 DevKit-borden kunnen GPIO 34-39 alleen invoer zijn. GPIO 4 is voor de genoemde gangbare modellen meestal beschikbaar. Gebruik GPIO 4 niet als het gekozen bord deze voor een ingebouwde functie reserveert.

## 6. Seriële poort gebruiken

1. Sluit de ESP32 met USB aan.
2. Open de applicatie.
3. Open het tandwiel rechtsboven.
4. Kies onder **ESP32 / USB** de COM-poort.
5. Controleer dat de status **ESP32 verbonden** wordt.

Bij een heraansluiting van USB blijft de backend proberen via een handmatig gekozen poort te werken. Kies na een USB-reconnect de poort opnieuw als deze niet automatisch verschijnt.

## 7. Seriële werking controleren

Open Arduino IDE **Seriemonitor** met baudrate 115200:

- Bij opstarten: `HELLO`
- Elke 5 seconden: `HEARTBEAT`
- Bij iedere geldige fysieke druk: `BUTTON_PRESS`

Als één druk twee berichten maakt:

- Controleer dat de knop echt tussen GPIO 4 en GND zit.
- Laat de drukknop los en opnieuw indrukken.
- Controleer geen mechanische weerstand/losse kabel.

De firmware debounced met 35 ms: een druk wordt pas gemeld als de pin 35 ms
lang stabiel hetzelfde blijft.

### Status blijft op "wachten op de ESP32"

De backend zet de status pas op **ESP32 verbonden** nadat de kaart echt `HELLO` of `HEARTBEAT` stuurt. Blijft de status hangen op *wachten*, dan praat er iets anders over de poort.

Onder **Instellingen → ESP32 / USB** staan de laatste seriële regels:

- **Groen** — `BUTTON_PRESS`: de firmware draait correct.
- **Goud** — `HELLO` / `HEARTBEAT`: de kaart praat correct mee.
- **Rood** — onbekende data: er draait **andere firmware** op de ESP32 (bijvoorbeeld Meshtastic, met regels als `DEBUG | [NimbleBluetooth] ...`).

Is er rood, upload dan de sketchmap `esp32/christmas_button` opnieuw via de Arduino IDE. Let op: controleer bij het uploaden of de Arduino IDE de juiste COM-poort gebruikt, en sluit de Seriemonitor — die kan de poort vasthouden.

De volledige diagnose is ook op te vragen in de browser:

```
http://127.0.0.1:3001/api/serial/diagnostics
```

### De kaart reageert niet, ook niet na "Herstart ESP32"

Een ESP32 die al draait stuurt geen nieuwe `HELLO`. De backend reset de kaart
daarom automatisch via de DTR/RTS-lijnen van de USB-serialepoort. Werkt dat
niet, dan kan het zijn dat:

- **De USB-kabel alleen stroom levert.** Gebruik een datakabel (USB-C → USB-A
  met datakoper, geen pure oplaadkabel).
- **De kaart zit in deep sleep** of de firmware is vastgelopen. Trek de USB
  stekker eruit en steek hem er weer in.
- **De USB-serialadapter (CH340) wordt niet herkend.** Controleer in
  Apparaatbeheer of er een "USB-SERIAL CH340 (COMx)" verschijnt. Zo niet:
  andere USB-poort of andere kabel proberen.

### De poort verdwijnt uit de lijst

Soms valt de USB-serialadapter uit de bus. Dit gebeurt bij korte USB-kabels,
hubs zonder stroom, of wanneer de kaart zelf stroom trekt. De adapter opnieuw
aansluiten lost het meestal op.

### De kaart wil niet flashen

Geeft esptool of de Arduino IDE de fout *"Wrong boot mode detected (0x13)"*,
dan staat de kaart in de normale applicatiemodus in plaats van de
downloademodus.

**Oplossing — met de BOOT-knop:**

1. Houd de **BOOT**-knop ingedrukt.
2. Tik op de **EN**-knop (of haal de USB-kabel eruit en steek hem er meteen
   weer in terwijl je BOOT vasthoudt).
3. Laat beide knoppen los.
4. Upload meteen, zonder de USB-kabel tussentijds los te maken.

Sluit eerst de backend af (`npm start` stopt), zodat de COM-poort vrij is voor
de Arduino IDE.

> **Uitgemeten op deze kaart:** de CH340 kan de chip wél resetten, maar de
> ROM antwoordt niet op de sync-handshake zodra de kaart in downloadmodus
> staat — er komt geen enkel byte terug, ook niet bij 9600 t/m 921600 baud.
> Flashen via de COM-poort lukt daarom niet; de BOOT-knop is de enige route.

Verandert de COM-poort na het flashen, zoek hem dan opnieuw op via
**Poorten zoeken** in de app.

### Het spel reageert niet op de knop

Controleer eerst of er groene regels met `BUTTON_PRESS` verschijnen in het log-paneel. Zo niet, dan wordt de druk niet doorgegeven. Zijn er wel groene regels maar verandert de timer niet, sluit dan de browser-tab en open de app opnieuw.

### De knop doet helemaal niets (geen BUTTON_PRESS)

Als de status wél **ESP32 verbonden** is (de `HELLO` komt binnen) maar er nooit
een `BUTTON_PRESS` verschijnt, dan is het probleem de **bekabeling**, niet de
software. Controleer dan het volgende:

**1. De knop moet op GND, niet op 3V3.**

Met `INPUT_PULLUP` staat de pin vanzelf op HIGH. De knop verbindt de pin met
GND; ingedrukt wordt de pin LOW. Wordt de knop op 3V3 aangesloten, dan
verandert de pin nooit en komt er nooit een `BUTTON_PRESS`.

```text
  JUIST                          FOUT
  GPIO 4 ────[ knop ]──── GND    GPIO 4 ────[ knop ]──── 3V3
```

**2. Het is misschien de verkeerde knop.**

Op het bord zitten al twee knoppen:

| Knop op het bord | Pin | Wat hij doet |
|---|---|---|
| **BOOT** | GPIO 0 | start de kaart in flashmodus |
| **EN** | GPIO 15 / EN | herstart de kaart |
| jouw knop | ? | moet een eigen GPIO-pin zijn |

Die twee bordknoppen zijn dus **geen** speelknop.

**3. Weet je niet welke pin je knop gebruikt?**

Dat hoeft niet! De firmware zoekt de knop **zelf**. Bij het opstarten scant hij
alle bruikbare GPIO-pinnen en gebruikt de eerste pin die een echte druk laat
zien.

In de Seriemonitor zie je dan welke pin het is:

```
BUTTON_FOUND=12
```

Zet daarna in [build_opt.h](esp32/christmas_button/build_opt.h) vast:

```cpp
#define BUTTON_PIN 12
```

En programmeer weer `christmas_button.ino`.

> Let op: de zoekmodus slaat GPIO 0 over, want dat is de BOOT-knop. Als je
> toch een vaste pin gebruikt, kies dan niet GPIO 0, GPIO 15 (herstart de
> kaart) of GPIO 6 t/m 11 (die horen bij de SPI-flash).
>
> Gebruik ook **nooit GPIO 1, 2 of 3** als knopinvoer. GPIO 1 en 3 zijn de
> TX- en RX-pin van de seriële poort; GPIO 2 is de LED. Met een van die pinnen
> als invoer trekt de firmware zichzelf de stekker eruit, waardoor de kaart
> geen `HELLO` meer stuurt en de backend niets ziet.

### De knop reageert dubbel of helemaal niet

- **Dubbel:** de debounce houdt 35 ms stand vast. Kort oplichtende of wiebelende contacten worden genegeerd. Controleer de bekabeling; een slechte soldeerverbinding op GND geeft typisch ratelcontacten.
- **Helemaal niet:** controleer of de knop echt tussen `BUTTON_PIN` en GND zit. Met `INPUT_PULLUP` is een ingedrukte knop LOW — je kunt dit testen met een multimeter of door de LED te laten knipperen tijdens het indrukken.

### Tests draaien

```powershell
npm test                    # backend: seriële regels en de WebSocket-keten
npm run test:firmware       # ESP32-firmware: debounce, hartslag, protocol (vereist g++)
npm run test:firmware:build # compileert de .ino voor Arduino ESP32 core 2.x én 3.x
```

De firmwaretest draait zonder ESP32-hardware: hij gebruikt dezelfde headers als
de firmware. `npm run test:firmware:build` compileert de volledige sketch met
een Arduino-stub, zodat je al ziet of de code bouwt voordat je naar de IDE
gaat.

## 8. Het spel spelen

1. Druk op de fysieke knop, op Spatie, of klik op het scherm.
2. Timer start.
3. Tel in je hoofd tot exact de ingestelde doeltijd.
4. Druk opnieuw, of klik opnieuw op het scherm.
5. Het resultaat toont tijd, afwijking en winkans.
6. Het rad draait naar de vooraf bepaalde trekking.
7. Zie daarna de PRIJS- of JAMMER-uitslag.
8. Kies **OPNIEUW SPELEN**.

Klikken op het scherm werkt tijdens de wachtstand (om te starten) en tijdens het
tellen (om te stoppen). Klikken op een knop, op de instellingen of op de
uitslag-popup doet geen andere dingen dan die knop zelf.

## 9. Instellingen

In het tandwiel kun je aanpassen:

- Doeltijd
- Kansverlaging
- Radanimatieduur
- Animatieduur prijsrol
- Aantal vakken op het rad
- Minimale kans PRIJS op het rad
- Prijzen
- Sneeuw
- Geluid
- Kerstlampjes
- Confetti bij een winst
- Uitlegteksten op het scherm
- Tijd verbergen tijdens het tellen
- Testmodus
- Seriële poort
- Volledig scherm

De vinkjes zetten één onderdeel van het scherm uit of aan. Zo kun je de
achtergrond rustiger maken (lampjes, sneeuw, confetti) of juist alleen de
spannende dingen overhouden (de uitlegteksten).

De standaardwinkans is bewust strenger ingesteld:

`P = max(5, 100 - 200 × |gemeten tijd - doeltijd|)`

Met de standaardinstelling is de kans 60% bij 0,20 seconde afwijking en minimaal 5% bij grote afwijkingen. Pas **Kansverlaging per seconde afwijking** aan in Instellingen als je een andere moeilijkheid wilt.

**Tijd verbergen tijdens het tellen** staat standaard aan. Na de startdruk toont de timer `--:--.--`; na de stopdruk wordt de gemeten tijd zichtbaar. Je kunt dit uitschakelen in Instellingen.

**Aantal vakken op het rad** bepaalt hoeveel vakjes het rad heeft (8 tot en met 20, standaard 20). Elk vak is een eigen wig met één kleur en één eigen label, net als op een naamrad; PRIJS en JAMMER wisselen elkaar af. Het maximum van 20 is nodig, want één PRIJS-vak op 20 vakken is precies 5% — de laagste kans die het spel kent.

Het rad bepaalt de kans: het aantal PRIJS-vakken gedeeld door het totale aantal vakken. Die waarde wordt op het scherm getoond én gebruikt voor de trekking, dus het scherm en het rad kunnen nooit tegen elkaar in lopen.

**Minimale kans PRIJS op het rad** legt een vloer in het rad. Standaard staat die op 0%: het rad volgt je timing helemaal. Zet je die op 40%, dan heeft het rad altijd minstens 40% PRIJS-vakken, ook als je twee seconden uit telt. Het scherm zegt het eerlijk: als het minimum het rad heeft opgekleurd, staat er onder je kans *"Het rad heeft minimaal 40% PRIJS-vakken."*

### Prijzen instellen

Onder Instellingen → **Prijzen** bepaal je welke prijzen je kunt winnen.

1. Druk op **+ Prijs toevoegen** voor een nieuwe prijs.
2. Typ de naam, bijvoorbeeld *Chocolade*.
3. Per prijs zie je een kansveld en een knop:
   - **auto** — het spel verdeelt de kans automatisch. Elke prijs krijgt evenveel en de totalen komen op 100%.
   - **vast** — jij bepaalt de kans zelf. De laatste prijs krijgt het restje, zodat het totaal precies 100% is.
4. Druk op **Automatisch verdelen** om terug te keren naar de automatische verdeling.

De kans op "iets winnen" komt uit je timing. De kansen bij de prijzen bepalen alleen **welke** prijs je wint. Met 60% winkans en prijzen van 80/20 wint je 48% van alle trekkingen de eerste prijs en 12% de tweede.

### De kindermodus

Druk op **K** en de volgende ronde wordt een kinderronde: makkelijker tellen en
een eigen prijzenlijst. Na die ene ronde is het spel weer normaal.

Onder **Kindermodus** in de instellingen stel je in:

- **Kansverlaging per seconde afwijking** — hoeveel kans je verliest per
  seconde dat je afwijkt. In de gewone modus is dat 200 (2% per seconde);
  voor kinderen staat het standaard op 50.
- **Prijzen in de kindermodus** — een eigen lijst, standaard Snoep, Sticker en
  Ballon. Net als de gewone prijzen te bewerken.

In de kindermodus geldt geen hoofdprijs.

Het scherm toont welke stand je zit: **KINDERMODUS** betekent dat de lopende
ronde een kinderronde is, **KINDERMODUS (VOLGENDE RONDE)** dat de volgende
ronde een kinderronde wordt. Zie je beide? Dan loopt er een kinderronde en
staat er al een tweede klaar.

### De hoofdprijs

Stopt je precies op de doeltijd, dan krijg je de hoofdprijs. Onder **Hoofdprijs**
in de instellingen stel je de naam, de kans en de maximale afwijking in (standaard
0,05 seconden).

Boven de velden staat een vinkje **Hoofdprijs gebruiken**. Haal je dat eruit,
dan telt de hoofdprijs niet meer mee in de kansen. De naam en de kans blijven
bewaard, zodat je hem met één klik weer aan kunt zetten.

De kans is een deel van de winnende trekkingen: bij 1% hoofdprijs gaat 1% van de
trekkingen waarin je iets wint naar de hoofdprijs, en 99% naar de gewone prijzen.
Die worden daardoor evenredig kleiner gemaakt. De instellingen tonen die
effectieve kans naast de ingevulde waarde.

Het rad zelf verandert niet: dat blijft de kans op "iets winnen" uit je timing.

### De prijsrol

Na een winst draait er een rol met prijsnamen langs het scherm. Die rol stopt op de prijs die je wint; pas als de rol stilstaat komt de popup met de uitkomst. De duur van de rol stel je in met **Animatieduur prijsrol** (5 tot 30 seconden, standaard 10 seconden).

Tijdens het draaien is de uitkomst niet te zien: de rol verschijnt pas als het rad klaar is met draaien, de rij begint met een aanloopblok zonder winnaar, alle namen zijn dan even wit, en pas bij het stilstaan springt de winnaar op en kleurt hij goud. De rol blijft daarna 1,4 seconde staan voordat de popup komt.

Een goud lijntje in het midden van de rol laat zien waar hij stilstaat.

De rol gaat meteen door en schuurt de hele tijd op volle snelheid (ongeveer drie prijsnamen per seconde). Pas in de laatste seconden remt hij af en komt hij tot stilstand. Zo duurt de rol lang, terwijl de woorden snel langs gaan.

Heb je niet gewonnen, dan draait de rol niet en krijg je meteen JAMMER.

## 10. De app online zetten (Vercel)

Het spel draait volledig in de browser en kan dus als gewone website online.
De ESP32-knop blijft bij de laptop: die praat via de USB-kabel met de lokale
backend, en die backend gaat niet mee naar Vercel.

Online speel je met de grote knop op het scherm, met de spatiebalk of met de
muis.

1. Ga naar https://vercel.com en meld je aan (gratis).
2. Klik op **Add New… → Project** en importeer de repository
   `TomCDN/RAD-CHARITY-DAY`.
3. Vercel leest [vercel.json](vercel.json) en vult de instellingen zelf aan:
   - Build Command: `npm run build:website`
   - Output Directory: `dist`
4. Klik op **Deploy**. Na ongeveer een minuut staat de site live op een
   adres als `rad-charity-day.vercel.app`.

Elke keer dat je naar `main` pusht, bouwt Vercel de site opnieuw.

De website gebruikt de build van `npm run build:website`. Die zet de backend
uit, waardoor de app niet naar de API vraagt en de ESP32-sectie in
Instellingen verdwijnt. De gewone `npm run build` laat de backend aan; die
gebruik je op je laptop.

> Wil je de app ook via je telefoon op hetzelfde wifinetwerk bereiken? Verander
> dan in [backend/server.js](backend/server.js) `server.listen(portNumber,
> '127.0.0.1', …)` naar `server.listen(portNumber, …)`. Let op: dan is de
> backend bereikbaar voor iedereen in het netwerk.

## 11. Problemen

- **Poort ontbreekt:** controleer USB-kabel (datakabel), driver, USB-aansluiting en Arduino IDE.
- **Geen reactie:** open Seriemonitor en controleer op `HELLO` en `BUTTON_PRESS`.
- **App toont status fout:** verbreek de poort en kies hem opnieuw.
- **Geen geluid:** browsergeluid toestaan en geluidseffecten inschakelen.
- **Spatie werkt niet:** klik buiten invoervelden en voorkom dat een instelling openstaat.
- **Op de website ontbreekt de ESP32-sectie:** dat is correct. De website draait zonder backend, dus de knop is niet beschikbaar. Speel met de knop op het scherm of met de spatiebalk.
