# Christmas 10 Seconds

Lokale React/Node.js-app voor het kerstspel met een fysieke ESP32-knop. De laptop meet alle tijden met `performance.now()`; de ESP32 stuurt alleen `BUTTON_PRESS`-events.

> **Alle benodigde libraries en tools staan in [LIBRARIES.md](LIBRARIES.md).**
> De firmware zelf heeft **geen** externe library nodig; alleen het boardpakket
> *esp32 by Espressif Systems* in de Arduino IDE.

> **Ben je de host van het spel? Lees dan [ORGANISATIEGIDS.md](ORGANISATIEGIDS.md).**
> Daarin staat stap voor stap wat je instelt, hoe een ronde verloopt en wat alle
> getallen betekenen.

## Starten

Open een terminal in de projectmap en voer uit:

```powershell
npm install
npm run build
npm start
```

Open **http://127.0.0.1:3001**.

Voor ontwikkelen:

```powershell
npm run dev
```

Frontend: http://127.0.0.1:5173  
Node.js/seriële server: http://127.0.0.1:3001

## De app online zetten (Vercel)

Het spel zelf draait volledig in de browser en kan dus als gewone website
online. De ESP32-knop blijft een laptop-ding: die praat via de USB-kabel met
de lokale backend, en die backend draait niet mee naar Vercel.

Online speel je met de grote knop op het scherm, met de spatiebalk of met de
muis.

### Deployen naar Vercel

De repo is al gekoppeld aan GitHub, dus Vercel kan hem zelf uitlezen:

1. Ga naar [vercel.com](https://vercel.com) en meld je aan.
2. Klik op **Add New… → Project** en importeer `TomCDN/RAD-CHARITY-DAY`.
3. Vercel leest [vercel.json](vercel.json) en doet automatisch het juiste:
   - build: `npm run build:website`
   - uitvoer: `dist`
4. Klik op **Deploy**. Na een minuut staat de site live.

Elke keer dat je naar `main` pusht, bouwt Vercel de site opnieuw.

### Twee soorten builds

| Build | Commando | Backend | ESP32-knop |
|---|---|---|---|
| Lokaal | `npm run build` | ja, op poort 3001 | ja |
| Website | `npm run build:website` | nee | nee |

Het verschil zit in [`.env.website`](.env.website): daarin staat
`VITE_BACKEND=nee`. De website-build praat daardoor niet eens naar de API en
laat de knop-sectie in Instellingen verdwijnen. De lokale build doet dat wel,
zodat de ESP32-knop op je laptop blijft werken.

> De backend draait op `127.0.0.1` en luistert dus alleen lokaal. Wil je de
> app ook op je telefoon via het wifinetwerk bereiken, verander dan
> `server.listen(portNumber, '127.0.0.1', …)` in
> [backend/server.js](backend/server.js) naar `server.listen(portNumber, …)`.

## Testen zonder ESP32

Druk op **Spatie**, gebruik de grote rode knop op het scherm, of **klik op het
scherm** om te starten en te stoppen. Zet testmodus aan via het tandwiel om
specifieke tijden te simuleren en verschillende radverhoudingen te controleren.

Klikken werkt alleen op het speelveld, en alleen tijdens de wachtstand en het
tellen. Klikken op een knop, op de instellingen of op de uitslag-popup doet
geen andere dingen dan die knop zelf. Tijdens het tellen staat er onder de
timer *Klik op het scherm om te stoppen*.

De standaardmoeilijkheid is aangescherpt: de winkans is `max(5, 100 - 200 × afwijking)`. Daardoor is de kans 60% bij 0,20 seconde afwijking en minimaal 5% bij grote afwijkingen. De moeilijkheid blijft aanpasbaar via Instellingen.

## Het rad

Het rad is een **naamrad van losse vakken** die afwisselend PRIJS en JAMMER
zijn. Het aantal vakken is instelbaar (8 tot en met 20, standaard 20) via
Instellingen. Elk vak is een eigen wig met één kleur en één eigen label, met
een dunne lijn tussen elke twee vakken.

Het maximum van 20 vakken is nodig omdat één PRIJS-vak op 20 vakken precies 5%
is, de laagste kans die het spel kent.

Het rad bepaalt de kans: het aantal PRIJS-vakken gedeeld door het totale aantal
vakken. Die waarde wordt op het scherm geto én gebruikt voor de trekking, dus
het scherm en het rad kunnen nooit tegen elkaar in lopen.

### Een minimale kans op het rad

Standaard volgt het rad je timing helemaal: tel je goed, dan veel PRIJS-vakken,
tel je verkeerd, dan nauwelijks. In Instellingen kun je een **vloer** zetten.
Bij een minimum van 40% heeft het rad altijd minstens 40% PRIJS-vakken, ook
bij twee seconden afwijking.

Het scherm blijft daar eerlijk in: als het minimum het rad heeft opgekleurd,
staat er onder je kans *"Het rad heeft minimaal 40% PRIJS-vakken."* Is je kans
hoger dan het minimum, dan staat er niets extra's.

Het minimum verandert hoe vaak je wint, niet welke prijs je wint.

## De kindermodus

Druk op **K** en de volgende ronde wordt een kinderronde: makkelijker tellen en
een eigen prijzenlijst. Na die ene ronde is het spel weer normaal.

In Instellingen → **Kindermodus** stel je in:

- **Kansverlaging per seconde afwijking** — hoeveel kans je verliest per
  seconde dat je afwijkt. In de gewone modus is dat 200 (2% per seconde);
  voor kinderen staat het standaard op 50. Bij 1 seconde afwijking heeft een
  kind dan nog 50% kans.
- **Prijzen in de kindermodus** — een eigen lijst, standaard Snoep, Sticker en
  Ballon. Je kunt ze net als de gewone prijzen aanpassen, toevoegen en per
  prijs een kans instellen.

In de kindermodus geldt geen hoofdprijs: die is alleen voor de gewone modus.

De stand van de kindermodus wordt vastgelegd als de ronde begint. Druk je
op K tijdens het tellen, dan geldt dat voor de volgende ronde.

Het scherm toont welke stand je zit: **KINDERMODUS** betekent dat de lopende
ronde een kinderronde is, **KINDERMODUS (VOLGENDE RONDE)** dat de volgende
ronde een kinderronde wordt. Zie je beide? Dan loopt er een kinderronde en
staat er al een tweede klaar.

De wiskunde staat in [src/kindermodus.ts](src/kindermodus.ts), met tests in
[test/kindermodus.test.js](test/kindermodus.test.js).

## De hoofdprijs

Stopt je **precies op de doeltijd**, dan krijg je de hoofdprijs. In Instellingen
→ **Hoofdprijs** stel je de naam, de kans en de maximale afwijking in.

Boven de velden staat een vinkje **Hoofdprijs gebruiken**. Haal je dat eruit,
dan telt de hoofdprijs niet meer mee in de kansen, terwijl de naam en de kans
gewoon bewaard blijven.

De kans is een deel van de **winnende trekkingen**: bij 1% hoofdprijs gaat 1%
van de trekkingen waarin je iets wint naar de hoofdprijs, en 99% naar de
gewone prijzen. Die worden daardoor evenredig kleiner gemaakt: bij prijzen van
80/15/5 wordt dat 79,2 / 14,85 / 4,95. De instellingen tonen die effectieve
kans naast de ingevulde waarde.

Het rad zelf verandert niet: dat blijft de kans op "iets winnen" uit je timing.

De hoofdprijs staat ook op de rol. Wint hij die, dan zegt de popup
**HOOFDPRIJS!** in plaats van GEFELICITEERD.

## Prijzen en de prijsrol

Na een winst draait er een **woordrol** met prijsnamen langs het scherm. Die
rol stopt op de prijs die je wint, en pas als de rol stilstaat komt de popup
met de uitkomst.

Tijdens het draaien is de uitkomst **niet** te zien: de rol verschijnt pas
als het rad klaar is met draaien, de rij begint met een aanloopblok zonder
winnaar, alle namen zijn dan even wit, en pas bij het stilstaan springt de
winnaar op en kleurt hij goud. De rol blijft daarna 1,4 seconde staan voordat
de popup komt, zodat je de prijs goed kunt zien.

De rol draait 5 tot 30 seconden (in Instellingen → *Animatieduur prijsrol*,
standaard 10). De rij wordt automatisch genoeg herhaald om die hele tijd te
vullen, ongeacht hoeveel prijzen je hebt ingesteld. Een goud lijntje in het
midden van de rol laat zien waar hij stilstaat.

De rol gaat meteen door en schuurt de hele tijd op volle snelheid (ongeveer
drie prijsnamen per seconde). Pas in de laatste seconden remt hij af en komt
hij tot stilstand. Zo duurt de rol lang, terwijl de woorden snel langs gaan.

In Instellingen → **Prijzen** bepaal je zelf welke prijzen er zijn:

- **+ Prijs toevoegen** zet een nieuwe prijs neer; de naam typen doe je zelf.
- Per prijs kun je een **kans** instellen.
- Laat je de kans leeg (de knop staat op *auto*), dan verdeelt het spel de kans
  automatisch: elke prijs krijgt evenveel en de totalen komen op 100%.
- Wil je het zelf bepalen, druk dan op **Kansen zelf instellen**. De laatste
  prijs krijgt het restje, zodat het totaal altijd precies 100% is.

De kans op "iets winnen" komt uit je timing. De kansen bij de prijzen bepalen
alleen **welke** prijs je wint: met 60% winkans en prijzen van 80/20 wint je
48% van alle trekkingen de eerste prijs en 12% de tweede.

De wiskunde staat in [src/prizes.ts](src/prizes.ts) en [src/reel.ts](src/reel.ts),
met tests in [test/prizes.test.js](test/prizes.test.js) en
[test/reel.test.js](test/reel.test.js).

De uitkomst wordt bepaald voordat het rad gaat draaien, met de
cryptografische generator `crypto.getRandomValues()`. Het spinverloop zelf
varieert per trekking: een ander aantal omwentelingen, een andere remcurve,
een iets andere duur en een landing willekeurig binnen het winnende vak. Het
rad ratelt tijdens het draaien, eerst snel en daarna steeds trager.

De wiskunde staat in [src/wheel-spin.ts](src/wheel-spin.ts), met tests in
[test/wheel-spin.test.js](test/wheel-spin.test.js). Meer uitleg staat in
[HOE-DIT-WERKT.md](HOE-DIT-WERKT.md).

## De sneeuw

Op de achtergrond valt een laag sneeuw. Elke vlok is een los element met
een eigen grootte, snelheid, zwaai en hoeveelheid onscherpte. Daardoor
ligt de lucht vol diepte in plaats van een vast patroon van stippen.

De vlokken zijn verdeeld over vier lagen:

| Laag | Oogt als |
|---|---|
| `far` | kleine, traag vallende puntjes |
| `mid` | gewone sneeuwvlokken |
| `near` | grote, snelle vlokken die als een streek langs bewegen |
| `bokeh` | grote ringvormige vlekken: de lens staat net buiten focus |

Verder krijgt elke vlok zijn eigen **windrichting**, zijn eigen **tuimeling**
en zijn eigen **tint**. Echte sneeuw is niet wit maar grijs, en de lucht
oogt daardoor zachter dan een muur van wit. Een deel van de vlokken
**schittert** even: die vangen het licht van de kerstlampen.

De laag `near` is verticaal opgerekt. Dat is de bewegingsonscherpte van de
camera: een snelle vlok wordt een streep in plaats van een stip.

In Instellingen kun je de sneeuw aan- en uitzetten. Wie minder beweging wil,
heeft daar de voorkeur voor.

De vlokken worden berekend in [src/snow.ts](src/snow.ts), met tests in
[test/snow.test.js](test/snow.test.js).

## ESP32

De firmware staat in [esp32/christmas_button/](esp32/christmas_button/) als een volledige Arduino-sketch (mapnaam = sketchnaam, anders weigert de Arduino IDE hem):

| Bestand | Inhoud |
|---|---|
| [christmas_button.ino](esp32/christmas_button/christmas_button.ino) | `setup()` en `loop()` |
| [ButtonFinder.h](esp32/christmas_button/ButtonFinder.h) | vindt automatisch de GPIO-pin van de knop |
| [ButtonDebouncer.h](esp32/christmas_button/ButtonDebouncer.h) | niet-blokkerende debounce van de knop |
| [SerialProtocol.h](esp32/christmas_button/SerialProtocol.h) | de berichten die met de backend worden uitgewisseld |
| [build_opt.h](esp32/christmas_button/build_opt.h) | aanpassing van de knop- en LED-pin per board |

Programmeer de sketch via de Arduino IDE met 115200 baud. De standaarddrukknop wordt aangesloten tussen een GPIO-pin en GND.

> De native tests staan bewust **buiten** de sketchmap, in
> [esp32/firmware-test/](esp32/firmware-test/). De Arduino IDE compileert elke
> submapping van een sketch als library; een `main()` of een eigen
> `Arduino.h` ín de sketchmap zou de build van de IDE breken.

### De knop-pin wordt automatisch gevonden

Je hoeft **niet** te weten op welke pin je knop zit. Bij het opstarten scant de
firmware alle bruikbare GPIO-pinnen en gebruikt de eerste pin die een echte
druk laat zien. De Seriemonitor meldt welke pin dat is:

```
BUTTON_FOUND=12
```

Wil je liever een vaste pin? Zet die dan in [build_opt.h](esp32/christmas_button/build_opt.h):

```cpp
#define BUTTON_PIN 12
```

De Arduino IDE voegt deze macro's automatisch toe aan de compileercommando's,
dus de firmwarecode zelf hoeft niet te worden aangeraakt.

> Gebruik nooit GPIO 1, 2 of 3 als knopinvoer. GPIO 1 en 3 zijn de TX- en
> RX-pin van de seriële poort en GPIO 2 is de LED. Met een van die pinnen als
> invoer trekt de firmware zichzelf de stekker eruit: de kaart stuurt dan
> geen `HELLO` en de backend ziet niets. De zoekmodus slaat ze daarom over.

### De kaart flashen

De sketch uploaden kan alleen door de kaart **met de hand** in downloadmodus te
zetten:

1. Houd de **BOOT**-knop ingedrukt.
2. Tik op **EN** (of haal de USB-kabel eruit en steek hem er meteen weer in).
3. Laat beide knoppen los.
4. Klik op **Upload** in de Arduino IDE.

De USB-kabel mag je tussentijds niet losmaken. Sluit de Seriemonitor pas ná
het uploaden, want die houdt de COM-poort bezet.

### De aansluiting

```
ESP32 GPIO x  ----[ knop ]----  GND
```

Met `INPUT_PULLUP` staat de pin vanzelf op HIGH. De knop moet de pin naar GND
trekken; ingedrukt wordt de pin dus LOW. **Op 3V3 aansluiten werkt niet** —
dan verandert de pin nooit en wordt er nooit een `BUTTON_PRESS` gestuurd.

De firmware stuurt vier soorten regels:

| Regel | Wanneer | Doel |
|---|---|---|
| `HELLO` | bij het opstarten | bevestigt dat de juiste firmware draait |
| `HEARTBEAT` | elke 5 seconden | houdt de verbinding in de gaten |
| `BUTTON_FOUND` | als de knop-pin gevonden is | meldt op welke pin de knop zit |
| `BUTTON_PRESS` | bij iedere geldige druk | start of stopt de timer |

De backend zet de status pas op **ESP32 verbonden** zodra hij een `HELLO` of `HEARTBEAT` ontvangt. Een open poort alleen is dus geen bewijs dat de kaart correct werkt.

### Gedrag van de knop

- **Niet-blokkerend.** `loop()` wacht nooit; de debounce gebruikt alleen de tijd.
- **Debounce van 35 ms.** Contact-ratel of een trillende knop levert geen extra events op.
- **Geen spook-druk bij het opstarten.** Een knop die al ingedrukt is wanneer de ESP32 opstart, wordt niet als druk gemeld.
- **Elke druk telt eenmaal.** Ook als je de knop vasthoudt, wordt er maar één keer een `BUTTON_PRESS` gestuurd.
- **LED-feedback.** De LED licht kort op bij elke geregistreerde druk, zodat je de knop kunt controleren zonder naar de laptop te kijken.
- **Watchdog.** De interne watchdog herstart de chip als de firmware vastloopt. De code werkt met Arduino ESP32 core 2.x én 3.x, die een verschillende watchdog-API hebben.

### Pins aanpassen

Open [build_opt.h](esp32/christmas_button/build_opt.h) en haal de regel voor jouw board van de commentaartekens:

```cpp
#define LED_PIN 8      // ESP32-C3 SuperMini
```

De Arduino IDE voegt deze macro's automatisch toe aan de compileercommando's,
dus de firmwarecode zelf hoeft niet te worden aangeraakt.

## Diagnose

Onder **Instellingen → ESP32 / USB** zie je de laatste seriële regels. Kleurcodering:

- groen — `BUTTON_PRESS`
- goud — `HELLO` / `HEARTBEAT`
- rood — onbekende data (andere firmware op de kaart)

Als er rode regels verschijnen, draait er niet de juiste firmware. Upload `esp32/christmas_button/christmas_button.ino` opnieuw via de Arduino IDE. De ruwe diagnose is ook op te vragen op `http://127.0.0.1:3001/api/serial/diagnostics`.

### De kaart herkennen

Een ESP32 die al draait stuurt geen nieuwe `HELLO`. De backend reset de kaart
daarom automatisch via de **DTR/RTS-lijnen** van de USB-serialepoort zodra er
even geen reactie komt. Dat werkt bij een USB-serialadapter (CH340/CP2102) en
bij de native USB-poort van de ESP32-S3/C3.

Let daarbij op twee dingen die makkelijk verkeerd gaan:

- **IO0 moet hoog blijven** tijdens de reset. Wordt IO0 laag, dan start de
  kaart in downloadmodus en blijft ze volledig stil.
- Bij het **openen** van de poort staan DTR en RTS standaard geassert. Dan
  staat de kaart in reset of downloadmodus en stuurt ze niets. De backend
  de-assert beide lijnen daarom direct na het openen.

Als de kaart de bootloader-uitvoer toont maar geen `HELLO`, staat de kaart
vast en moet hij opnieuw geflasht worden met de BOOT-knop. De app meldt dat
dan met: *"De ESP32 start de bootloader, maar de firmware start niet."*

Komt er na de reset wel een `HELLO`, dan verschijnt de status **ESP32
verbonden**. Blijft de kaart stil, controleer dan de USB-kabel (een
**datakabel**, geen oplaadkabel) en of de adapter in Apparaatbeheer staat.

De knop **Herstart ESP32** in het instellingen-paneel doet hetzelfde handmatig.

De rommel die de bootloader van de ESP32 afgeeft tijdens het opstarten
(`ets Jul 29 2019`, `rst:0x1`, `load:0x...`) wordt herkend en genegeerd. Die
telt niet als "vreemde firmware".

## Tests

```powershell
npm test                 # 241 tests: backend, protocol, firmwarelogica, het rad, de prijzen, de rol, de kindermodus en de sneeuw
npm run test:firmware    # alleen de firmwarelogica
npm run test:firmware:build  # compileert de .ino voor Arduino ESP32 core 2.x én 3.x
```

De firmwarelogica wordt in JavaScript nagemaakt en grondig getest (debounce,
hartslag, protocolberichten). Daarnaast wordt de **C++-bron structureel
gecontroleerd**, zodat beide implementaties niet uit elkaar kunnen lopen:
dezelfde constanten, dezelfde voorwaarden en dezelfde volgorde van stappen.
Daarom is er voor de tests geen C++-compiler nodig.

`npm run test:firmware:build` compileert de volledige `.ino` met een
Arduino-stub, voor zowel core 2.x als 3.x. Zo wordt gecontroleerd dat de
sketch bouwt met de C++17-standaard die de Arduino-core gebruikt.

## Projectstructuur

```
src/
├── App.tsx            ← het spel, de instellingen en de schermopbouw
├── wheel-spin.ts      ← wiskunde van het rad (kans, trekking, spinverloop)
├── prizes.ts          ← de prijzen, hun kansen en de keuze van de winnaar
├── kindermodus.ts     ← de kindermodus: eigen prijzen en kansverlaging
├── snow.ts            ← de sneeuw: de vlokken en hun diepte
└── reel.ts            ← de woordrol met de prijsnamen

test/
├── wheel-spin.test.js ← tests van het rad
├── prizes.test.js     ← tests van de prijzen en hun kansen
├── kindermodus.test.js ← tests van de kindermodus
├── snow.test.js       ← tests van de sneeuw
├── reel.test.js       ← tests van de rol
└── serial-*.test.js   ← tests van de backend

esp32/
├── christmas_button/        ← Arduino-sketch (mapnaam = sketchnaam)
│   ├── christmas_button.ino
│   ├── ButtonFinder.h      ← zoekt de GPIO-pin van de knop
│   ├── ButtonDebouncer.h
│   ├── SerialProtocol.h
│   └── build_opt.h          ← pin-overrides per board
└── firmware-test/           ← tests, BUITEN de sketchmap
    ├── firmware-logic.test.js
    ├── compile_firmware.cpp
    ├── check-build.js
    ├── Arduino.h            ← stub voor de desktop-build
    ├── esp_task_wdt.h       ← stub van de watchdogheaders
    └── esp_arduino_version.h
```
