# Benodigde libraries en tools

Dit document vat samen wat er geïnstalleerd moet zijn om het project te
bouwen en te gebruiken. Er zijn twee losse werelden: de **ESP32-firmware**
(Arduino IDE) en de **Node.js-backend** (pc).

---

## 1. ESP32-firmware (Arduino IDE)

### 1.1 Arduino IDE

| Wat | Versie | Download |
|---|---|---|
| Arduino IDE | 2.x of 3.x | <https://www.arduino.cc/en/software> |

De IDE moet de **ESP32 Board Manager URL** hebben. Ga naar
**Bestand → Voorkeuren** en vul bij *Aanvullige Boards Manager URL's*:

```
https://espressif.github.io/arduino-esp32/package_esp32_index.json
```

### 1.2 Board package (verplicht)

Dit is geen "library" in de Arduino-zin, maar het **boardpakket** dat de
ESP32-compiler en de ESP32-headers levert. Zonder dit pakket kun je de
sketch niet bouwen.

| Wat | Versie | Installeer via |
|---|---|---|
| **esp32 by Espressif Systems** | 3.x (aanbevolen) of 2.x | **Hulpmiddelen → Board → Board Manager** → zoek `esp32` → *Installeren* |

De board manager URL uit stap 1.1 moet eerst toegevoegd zijn, anders
verschijnt het pakket niet.

Dit pakket installeert zelf de benodigde toolchain: de Xtensa/RISC-V
compiler (`xtensa-esp32-elf-gcc` / `riscv32-esp-elf-gcc`), `esptool`,
de ESP-IDF-bibliotheken en de `esp_task_wdt`-headers die de firmware voor de
watchdog gebruikt.

> **Let op bij 3.x:** vanaf Arduino ESP32 core 3.0 is de USB-serialepoort
> standaard een USB-CDC-poort. Kies bij het ESP32-S3 in de IDE de USB-modus
> *USB CDC On Boot: Enabled*, anders verschijnt er na het uploaden geen
> COM-poort.

### 1.3 Libraries voor de firmware

**De firmware heeft geen enkele externe library nodig.**

Alles wat gebruikt wordt, zit in de Arduino ESP32-core zelf:

| Gebruikt voor | Header | Komt uit |
|---|---|---|
| `Serial`, `millis()`, `pinMode()`, `digitalRead()` | `Arduino.h` | boardpakket **esp32** |
| Watchdog | `esp_task_wdt.h` | boardpakket **esp32** |
| Core-versie check | `esp_arduino_version.h` | boardpakket **esp32** |

De twee eigen headers `ButtonDebouncer.h` en `SerialProtocol.h` staan in de
sketchmap zelf en worden automatisch meegecompileerd — daar hoef je niets
voor te installeren.

Er is dus **niets te installeren via Sketch → Include Library → Manage
Libraries**. De Library Manager kun je overslaan.

### 1.4 Board kiezen

| Jouw kaart | Board in de IDE |
|---|---|
| ESP32 DevKit V1 | `ESP32 Dev Module` |
| ESP32-C3 SuperMini | `ESP32C3 Dev Module` |
| ESP32-S3 DevKit / SuperMini | `ESP32S3 Dev Module` |

---

## 2. Node.js-backend (pc)

### 2.1 Node.js

| Wat | Versie | Download |
|---|---|---|
| Node.js | **20 LTS of nieuwer** (getest op 24) | <https://nodejs.org/> |

Controleer na installatie:

```powershell
node --version
npm --version
```

Node 20 of hoger is nodig omdat `node --test` de testrunner uit Node 18+
gebruikt en omdat `serialport` 13 een moderne Node-runtime verlangt.

### 2.2 NPM-packages

Alle packages staan in [package.json](package.json) en worden in één keer
geïnstalleerd:

```powershell
npm install
```

#### Runtime-afhankelijkheden (nodig om de app te starten)

| Package | Versie | Waarvoor |
|---|---|---|
| `express` | `^5.1.0` | HTTP-server voor de API en de frontend |
| `ws` | `^8.18.3` | WebSocket-server voor de live seriële data |
| `serialport` | `^13.0.0` | de USB-serialepoort van de ESP32 |
| `@serialport/parser-readline` | `^13.0.0` | splitst de ruwe data in regels |

`serialport` levert zelf de native binding mee
(`@serialport/bindings-cpp`). Er is dus **geen** losse
`@serialport/bindings-interface` of `bindings` nodig, en ook geen
handmatige build van `node-gyp`.

> **Let op bij herinstallatie:** na `npm install` of een update van
> `serialport` moet de app opnieuw worden gestart. Wordt de poort niet
> gevonden, sluit dan alle Node-processen en start `npm start` opnieuw.

#### Development-afhankelijkheden (alleen nodig om te bouwen en te testen)

| Package | Versie | Waarvoor |
|---|---|---|
| `vite` | `^7.1.5` | dev-server en bundelen van de frontend |
| `@vitejs/plugin-react` | `^5.0.2` | React-ondersteuning in Vite |
| `react` | `^19.1.1` | frontend |
| `react-dom` | `^19.1.1` | frontend |
| `typescript` | `^5.9.2` | typechecking van de frontend |
| `@types/react` | `^19.1.12` | TypeScript-types voor React |
| `@types/react-dom` | `^19.1.9` | TypeScript-types voor React DOM |
| `concurrently` | `^9.2.1` | draait de backend en de Vite-server samen (`npm run dev`) |

De tests zelf gebruiken geen extra packages: de backendtest draait op de
ingebouwde `node:test`-runner en de firmwaretest op `g++`.

### 2.3 Optionele tool: C++-compiler

Alleen nodig om te controleren of de **firmware bouwt** (`npm run
test:firmware:build`). Het uploaden naar de ESP32 gebeurt via de Arduino IDE
en heeft hier niets mee te doen.

| Wat | Download |
|---|---|
| MinGW-w64 / MSYS2 / Build Tools for Visual Studio | <https://www.msys2.org/> of <https://visualstudio.microsoft.com/downloads/> |

Controleer of de compiler beschikbaar is:

```powershell
g++ --version
```

De tests zelf hebben geen compiler nodig: ze draaien op de ingebouwde
`node:test`-runner.

> **Let op:** op een zakelijke pc met een toepassingsbeheerbeleid
> (AppLocker/WDAC) kan het beleid net gecompileerde bestanden blokkeren.
> De tests zijn daarom zo opgezet dat ze zonder gecompileerd bestand werken.

---

## 3. Samenvatting

| Onderdeel | Te installeren | Via |
|---|---|---|
| Arduino IDE | Arduino IDE 2.x/3.x | <https://www.arduino.cc/en/software> |
| ESP32-compiler | **esp32 by Espressif Systems** | Board Manager |
| Firmware-libraries | **geen** | — |
| Knop-pin aanpassen | `build_opt.h` in de sketchmap | eigen bestand |
| Node.js | Node.js 20+ | <https://nodejs.org/> |
| Backend-packages | 4 runtime-packages | `npm install` |
| Build/test-packages | 8 dev-packages | `npm install` |
| Firmwaretest | C++-compiler (`g++`) | optioneel |

---

## 4. Snel controleren of alles klopt

```powershell
# 1. Alle tests: backend, protocol en firmwarelogica
npm test

# 2. Alleen de firmwarelogica
npm run test:firmware

# 3. Controleer dat de firmware bouwt voor Arduino ESP32 core 3.x én 2.x
npm run test:firmware:build

# 4. Frontend bouwen
npm run build

# 5. Starten
npm start
```

Stap 3 compileert `christmas_button.ino` met een Arduino-stub voor zowel
core 2.x als 3.x. Zo wordt gecontroleerd dat de sketch bouwt met de C++
17-standaard die de Arduino-core gebruikt, zonder dat er ESP32-hardware
nodig is.
