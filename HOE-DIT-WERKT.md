# Hoe de code werkt

Dit document legt uit wat de code nodig heeft om te werken: de onderdelen, de
keten van een knopdruk tot de spelscore, en alle eisen per onderdeel.

---

## 1. De drie onderdelen

```
  ESP32-knoop                  Node-backend                 Browser
 ┌──────────────┐            ┌──────────────┐            ┌──────────────┐
 │  knop GPIO 4 │──USB──────▶│ serialport   │──WebSocket─▶│  React-app   │
 │  LED         │  seriële  │  + ws        │            │  timerspel   │
 │  firmware    │  regels    │              │            │              │
 └──────────────┘            └──────────────┘            └──────────────┘
        │                            │                           │
   stuurt "BUTTON_PRESS"     herkent het bericht        start/stopt de
   of "HEARTBEAT"            en stuurt het door          timer, berekent
                                                       de score
```

De drie onderdelen hebben elk één taak, en ze praten via een heel eenvoudig
protocol.

**De ESP32 meet geen tijd.** Dat doet de browser met `performance.now()`. De
kaart is alleen een draadloze knop. Dit is belangrijk, want de tijd tussen
twee drukken moet zo nauwkeurig mogelijk worden gemeten en dat kan de
browser beter dan een microcontroller met een trillende klok.

---

## 2. Het protocol

Alles verloopt over één USB-serialepoort, als tekst, één bericht per regel.

| Bericht | Wanneer | Betekenis |
|---|---|---|
| `HELLO` | één keer bij het opstarten | "hier ben ik, ik draai de juiste firmware" |
| `HEARTBEAT` | elke 5 seconden | "ik leef nog" |
| `BUTTON_PRESS` | bij elke geldige druk | "er is nu gedrukt" |

### De regels zijn streng

De backend ([backend/serial-protocol.js](backend/serial-protocol.js)) vergelijkt
de regel **exact**:

```js
if (text === 'BUTTON_PRESS') return { type: 'button_press', ... };
if (text === 'HELLO' || text === 'HEARTBEAT') return { type: 'protocol', ... };
return { type: 'foreign', ... };
```

Daarom:

- **`BUTTON_PRESSED` werkt niet** — alleen `BUTTON_PRESS` telt.
- **Extra tekst op de regel werkt niet** — `BUTTON_PRESS (links)` is "vreemd".
- **`HELLO` moet exact zo zijn**, ook geen spatie ervoor of erna.

Dit is een bewuste keuze. Streng vergelijken betekent dat je nooit per ongeluk
een knopdruk krijgt van een debugregel of een ander programma.

### ANSI-kleurcodes worden weggehaald

De `normalizeLine`-functie verwijdert kleurcodes (`\u001b[34m`) uit de regels.
Sommige firmware print met ANSI-kleuren; die zouden anders als "vreemd" gelden.

---

## 3. Wat de backend doet met de regels

De backend ([backend/serial-session.js](backend/serial-session.js)) houdt de
status bij aan de hand van de inhoud van de regels — **niet** aan de hand van
het feit dat de poort open is:

```js
if (type === 'protocol') {
  // pas hier wordt de status 'connected'
  if (this.status.status !== 'connected') {
    this.setStatus('connected', 'ESP32 verbonden', serialPath);
  }
}
```

Dit is het belangrijkste verschil met de oude versie. Vroeger werd de status
 meteen `connected` zodra de poort open ging. Daardoor kon het spel verbonden
lijken terwijl er een compleet ander programma op de kaart draaide.

Nu betekent "verbonden" echt: *de kaart praat ons protocol*.

### Vreemde data

Alles wat niet `HELLO`, `HEARTBEAT` of `BUTTON_PRESS` is, telt als "vreemd".
De backend telt die regels en stuurt na de eerste en daarna elke 25e een
waarschuwing:

```js
this.foreignLineCount += 1;
if (this.foreignLineCount === 1 || this.foreignLineCount % 25 === 0) {
  this.onBroadcast({
    type: 'serial_warning',
    message: `Onbekende data op de poort (${this.foreignLineCount}x): ...`
  });
}
```

In de interface zie je die regels rood in het log-paneel. Zo zie je meteen
dat er bijvoorbeeld Meshtastic-firmware draait (`DEBUG | [NimbleBluetooth] ...`)
in plaats van deze firmware.

---

## 4. De knop lezen

### INPUT_PULLUP

```cpp
pinMode(BUTTON_PIN, INPUT_PULLUP);
```

De ESP32 heeft een interne pull-up-weerstand (ca. 10 kΩ) naar 3V3. De pin
staat dus vanzelf op HIGH. Druk je de knop in, dan gaat de pin naar GND en
wordt hij LOW.

```
   3V3
    │
    ├──[ 10 kΩ intern ]── GPIO 4
    │                          │
    │                       [ knop ]
    │                          │
   GND ─────────────────────────┘
```

Daarom is er **geen externe weerstand nodig** en is de aansluiting simpel:

```
ESP32 GPIO 4  ────[ knop ]────  GND
```

De knop is dus **actief LOW**: ingedrukt = LOW.

### Debounce (ontratelen)

Een echte knop maakt geen zuivere sprong: het contact trilt een paar
milliseconden na. Zonder afhandeling levert één druk 3 tot 5 "drukken" op.

De oplossing staat in [ButtonDebouncer.h](esp32/christmas_button/ButtonDebouncer.h).
De regel is: **de stand pas accepteren als hij 35 ms onafgebroken hetzelfde is.**

```cpp
void update(bool activeRaw, uint32_t nowMs) {
  if (activeRaw != rawActive_) {
    rawActive_ = activeRaw;      // pin veranderde: timer opnieuw starten
    changedAtMs_ = nowMs;
    return;
  }
  if (rawActive_ == stableActive_) return;        // al stabiel
  if (nowMs - changedAtMs_ < debounceMs_) return;  // nog niet lang genoeg

  stableActive_ = rawActive_;    // nu is het een echte, stabiele stand
  if (stableActive_) {
    pressPending_ = true;        // en dus een echte druk
  }
}
```

Bij ratelcontacten wisselt de stand elke 5 ms. Het stabiliteitsvenster wordt
steeds opnieuw gestart, dus er wordt **nooit** een druk geregistreerd. Pas
als het contact rustig blijft, telt het.

### Elke druk precies één keer

```cpp
if (button.consumePress()) {
  Serial.println(protocol::MSG_BUTTON_PRESS);
}
```

`consumePress()` geeft `true` terug als er een druk was en reset daarna meteen
de vlag. Zonder die reset zou elke `loop()`-iteratie opnieuw dezelfde druk
melden.

### Geen spook-druk bij het opstarten

```cpp
button.begin(digitalRead(BUTTON_PIN) == LOW, DEBOUNCE_MS);
```

De debouncer start vanuit de **werkelijke** stand van de pin. Zou hij altijd
starten met "niet ingedrukt", dan zou een knop die al ingedrukt is bij het
opstarten direct als een druk worden gemeld — en het spel zou meteen
beginnen te lopen.

---

## 5. De LED

De LED is niet nodig voor het spel, maar wel handig:

```cpp
if (button.consumePress()) {
  led.flash(now, LED_FEEDBACK_MS);   // 80 ms oplichten
  Serial.println(protocol::MSG_BUTTON_PRESS);
}
```

Zo kun je aan de kaart zien dat een druk is geregistreerd, zonder naar de
laptop te kijken. Tijdens het flashen geeft `led.update()` de LED weer uit.

---

## 6. Het hartslag

```cpp
if (protocol::dueForHeartbeat(now, lastHeartbeatMs, HEARTBEAT_MS)) {
  lastHeartbeatMs = now;
  Serial.println(protocol::MSG_HEARTBEAT);
}
```

Elke 5 seconden. Waarom is dat nodig?

- De backend kan hiermee **bepalen dat de kaart leeft**. Een kaart die
  gecrasht is of een USB-kabel die eruit is getrokken, stuurt opeens geen
  hartslag meer.
- Zonder hartslag zou de status na het uploaden lang op *"wachten op de
  ESP32"* blijven staan, ook al werkt alles prima. De `HELLO` wordt namelijk
  één keer gestuurd, bij het opstarten — en die kan je missen als de
  backend pas later de poort opent.

De vergelijking gebruikt `now - lastSent >= interval`. Dat is veilig, want
`millis()` loopt na ~49 dagen over (dan is het verschil negatief). De
`uint32_t`-berekening in C++ geeft daar automatisch het juiste resultaat.

---

## 7. De watchdog

De interne task-watchdog herstart de chip als de firmware vastloopt. Handig,
want een vastgelopen firmware betekent dat de knop niet meer werkt.

De code moet werken met **Arduino ESP32 core 2.x én 3.x**, en die hebben een
verschillende API:

| | core 2.x (IDF 4.4) | core 3.x (IDF 5.3) |
|---|---|---|
| initialiseren | `esp_task_wdt_init(timeout, panic)` | `esp_task_wdt_init(config*)` |
| timeout aanpassen | tweede `init()`-aanroep | `esp_task_wdt_reconfigure(config*)` |

In core 3.x heeft de core de watchdog **al zelf** geïnitialiseerd; een
tweede `esp_task_wdt_init()` levert dan `ESP_ERR_INVALID_STATE` op. Daarom
kiest de code op basis van de versie:

```cpp
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  esp_task_wdt_config_t config;
  config.timeout_ms = WDT_TIMEOUT_S * 1000;
  config.idle_core_mask = 0;
  config.trigger_panic = true;
  esp_task_wdt_reconfigure(&config);
  esp_task_wdt_add(NULL);
#else
  esp_task_wdt_init(WDT_TIMEOUT_S, true);
  esp_task_wdt_add(NULL);
#endif
```

De velden worden **expliciet toegewezen** en niet met een designated
initializer, want de Arduino-core compileert met **C++17** en designated
initializers bestaan pas sinds C++20.

---

## 8. De browser

De WebSocket-handler zit in een `useEffect` met lege dependencies. Zonder
extra maatregel zou hij een **verouderde** `handleButton` vastpakken uit de
allereerste render (waarin de status `READY` is). Dan zou de eerste druk de
timer starten, maar de stopdruk niets doen.

Daarom loopt de handler via een `useRef`:

```tsx
const handleButtonRef = useRef<() => void>(() => {});

useEffect(() => {
  handleButtonRef.current = handleButton;
}, [handleButton]);

// in de WebSocket-handler:
if (message.type === 'button_press') handleButtonRef.current();
```

De `useRef` wordt bij elke render bijgewerkt, maar de WebSocket-handler
gebruikt altijd de **actuele** versie. Dit was de echte bug in het spel:
"hij verbindt wel maar doet niets".

### Drie manieren om te stoppen

De speler kan de tijd op drie manieren stoppen: met de ESP32-knop, met de
spatiebalk en met een klik op het scherm. Alle drie roepen dezelfde
`handleButton` aan.

De klik zit op het `<main>`-element, met een `onClick`. Die handler is
bewust selectief:

```tsx
function handleScreenClick(event: MouseEvent<HTMLElement>) {
  if (gameState !== 'READY' && gameState !== 'RUNNING') return;

  const doel = event.target as Element;

  /*  Knoppen en invoervelden regelen zichzelf af. */
  if (doel.closest('button, a, input, select, textarea, label')) return;

  /*  De popup en de instellingen hebben eigen knoppen. */
  if (doel.closest('.modal-backdrop, .finish-overlay')) return;

  handleButton();
}
```

Drie voorwaarden, en ze zijn alle drie nodig:

1. **Alleen in READY en RUNNING.** In de andere staten doet `handleButton`
   niets zinvoligs, maar de klik zou de ronde alsnog resetten. Dat zou
   een onverwacht tik na de uitslag opleveren.
2. **Geen knoppen en invoervelden.** De knop *OPNIEUW SPELEN* en de
   instellingen hebben hun eigen klikhandlers. Zonder deze uitzondering zou
   een klik op zo'n knop de handler twee keer aanroepen: één keer voor de
   knop en één keer voor het scherm.
3. **Geen popup of instellingen.** Zelfde reden: die hebben eigen knoppen
   en een eigen achtergrond die de hele scherm bedekt.

De `actionLockRef` in `handleButton` vangt snelle dubbelklikken op: die
blokkeert 200 milliseconden. Zo telt een dubbele klik één keer.

Tijdens het tellen staat er onder de timer de tekst *Klik op het scherm om te
stoppen*. Die is er voor de muisgebruikers; wie de knop of de spatiebalk
gebruikt, heeft hem niet nodig.

---

## 8b. Het rad en de trekking

Alle wiskunde rond het rad staat in [src/wheel-spin.ts](src/wheel-spin.ts).
Die module gebruikt geen React en geen DOM, zodat de regels los te testen zijn
in [test/wheel-spin.test.js](test/wheel-spin.test.js).

### Het rad is een naamrad van losse vakken

Het rad bestaat niet uit twee grote sectoren, maar uit **echte vakken** die
afwisselend PRIJS en JAMMER zijn, net als op een naamrad. Het aantal vakken is
instelbaar (8 tot en met 20, standaard 20).

Elk vak is een eigen wig met één kleur en één eigen label. Twee vakken van
dezelfde soort mogen aan elkaar grenzen, maar blijven elk een apart zichtbaar
vak: er staat altijd een dunne lijn tussen. Het oogt dus als een naamrad, niet
als een paar grote blokken met extra streepjes erin.

Het maximum van 20 vakken is geen willekeurige grens: bij 20 vakken is één
PRIJS-vak precies 5%, de laagste kans die het spel kent. Met meer vakken zou het
rad een lagere kans tonen dan de ondergrens van het spel.

### Het rad bepaalt de kans

De kans is niet los van het rad: het **aantal PRIJS-vakken gedeeld door het
totale aantal vakken** is de werkelijke kans. Die waarde (`actualChance`) wordt
op het scherm getoond én gebruikt voor de trekking. Daardoor kunnen het scherm
en het rad nooit tegen elkaar in lopen.

```
kans = aantal PRIJS-vakken / aantal vakken × 100%
```

Omdat alle vakken even groot zijn, komt dat overeen met de hoek: het totale
hoekdeel van de PRIJS-vakken is precies de winkans.

De verdeling gebeurt in `buildWheel`:

1. Het aantal vakken per soort volgt uit de winkans.
2. De soort met de minste vakken wordt gelijkmatig over het rad verdeeld, met
   de andere soort ertussen: zo wisselen PRIJS en JAMMER elkaar af.
3. Elk vak krijgt zijn eigen label, passend geschaald en gedraaid.

### De minimale kans op het rad

Standaard volgt het rad de timing helemaal. Met de instelling *Minimale kans
PRIJS op het rad* leg je een vloer in: het rad krijgt dan minstens zoveel
PRIJS-vakken als je opgeeft, ook als de timing om minder vraagt.

Dat gebeurt ná het bepalen van het aantal vakken uit de winkans:

```ts
const minimumCount = Math.round((total * minimumPercent) / 100);
if (minimumCount > prizeCount) {
  prizeCount = minimumCount;
  jammerCount = total - prizeCount;
  raisedToMinimum = true;
}
```

Een minimum van 40% op een rad van 20 vakken levert dus 8 PRIJS-vakken op,
ongeacht de afwijking. Is de kans uit de timing hoger, dan verandert er niets.

De vlag `raisedToMinimum` gaat met het rad mee. Het scherm gebruikt die om te
zeggen dat het minimum heeft gespeeld:

```
Het rad heeft minimaal 40% PRIJS-vakken.
```

Dat is belangrijk voor de eerlijkheid van het spel. Zonder die regel lijkt het
alsof de timing meer kans gaf dan hij werkelijk gaf. Met de regel weet
iedereen dat de kans door de vloer komt.

Het minimum verandert niets aan de kansen bij de prijzen: die bepalen nog
steeds welke prijs je wint, alleen hoe vaak je wint verandert.

### De winkans

```ts
P = clamp(100 - coefficient × afwijking, 5, 100)
```

De ondergrens van **5%** zorgt dat er altijd iets te winnen valt. Bij de
standaardinstelling (`coefficient = 200`) is de kans 60% bij 0,20 seconde
afwijking en 5% vanaf 0,475 seconde afwijking.

### De trekking

De uitkomst wordt bepaald **vóór** de animatie begint, met
`crypto.getRandomValues()`. Dat is een cryptografische generator: de uitkomst
is niet te voorspellen en niet te herhalen door een slimme speler.

```ts
const isWinner = decideWinner(exactChance);
```

De kans wordt met volledige nauwkeurigheid gebruikt; alleen de weergave wordt
afgerond.

### Het spinverloop

Een rad dat elke keer exact hetzelfde afremt, verliest spanning. Daarom kiest
elke trekking uit de `computeSpinPlan`:

| Onderdeel | Variatie per trekking |
|---|---|
| Aantal omwentelingen | 4 tot en met 8 |
| Remcurve (`cubic-bezier`) | 6 verschillende curves |
| Duur | ±12% rond de ingestelde tijd |
| Landing | willekeurig **binnen** het winnende vak |

De landing ligt nooit op de grens tussen PRIJS en JAMMER: er blijft 15% van het
vak als marge aan beide kanten. Daardoor staat de wijzer nooit twijfelend op
de grens.

De remcurve wordt per trekking in een CSS-variabele gezet:

```tsx
style={{
  transform: `rotate(${wheelRotation}deg)`,
  transitionDuration: `${spinDurationMs}ms`,
  transitionTimingFunction: `cubic-bezier(${spinCurve.join(',')})`
}}
```

### Het ratelgeluid

Het rad ratelt tijdens het draaien. De momenten waarop dat hoort te gebeuren
worden vooraf berekend met `buildTickSchedule`: het rad tikt bij elke tiende
deel van een omwenteling. Omdat het rad steeds langzamer gaat, klinkt het
ratelen eerst snel en daarna steeds trager — net als een echt rad.

### De labels van het rad

Bij een lage winkans is het vak PRIJS heel smal. Daar past de tekst niet dwars
over de boog, dus dan draait `computeWheelLabels` het label **radiaal**: het loopt
van het midden van het rad naar de rand toe.

| Situatie | Richting van het label |
|---|---|
| breed vak | dwars over de boog |
| smal vak | radiaal, van het midden naar de rand |

Elk vak kiest zelf zijn richting. Zo blijft "PRIJS" ook bij 5% leesbaar, zonder
dat het "JAMMER" er daardoor onleesbaar van wordt.

## 8c. De prijzen en de prijsrol

De prijzen staan in [src/prizes.ts](src/prizes.ts), de rol in
[src/reel.ts](src/reel.ts), de kindermodus in
[src/kindermodus.ts](src/kindermodus.ts). Alle modules zijn vrij van React en
van het DOM, dus alle regels zijn los te testen.

### Twee kansen, niet één

Het spel houdt twee dingen uit elkaar:

| Wat | Waar vandaan komt | Wat het betekent |
|---|---|---|
| kans op "iets winnen" | de timing, via `calculateWinChance` | heb je gewonnen of niet |
| kans per prijs | jouw instellingen | welke prijs je wint |

De rol wordt pas gedraaid als je gewonnen hebt. Welke prijs je landt, hangt
alleen af van de kansen bij de prijzen.

### De automatische verdeling

Laat je de kans van een prijs leeg, dan deelt het spel de 100% gelijk op. De
laatste prijs krijgt het restje, zodat de som precies 100% blijft:

```
kans per prijs = 100 / aantal prijzen
```

Bij 3 prijzen wordt dat 33,3% / 33,3% / 33,4%. Bij 7 prijzen:
14,3% / 14,3% / 14,3% / 14,3% / 14,3% / 14,2% / 14,3%.

### De handmatige kansen

Bij handmatige kansen wordt het totaal kloppend gemaakt: `balanceChances` geeft
het verschil aan de laatste prijs met een naam. Zo staat er nooit 99,9% of
101,2% in beeld.

### Het kiezen van de winnaar

`pickPrize` loopt de prijzen langs en pakt de eerste die binnen de willekeurige
trek valt:

```
kans op prijs A = (kans A / totaal) × kans op "iets winnen"
```

Met 60% winkans en prijzen van 80/20 wordt dat 48% en 12%.

### De hoofdprijs

De hoofdprijs is een aparte instelling: een naam, een kans en de maximale
afwijking waarbij je hem nog wint.

Stopt je binnen die afwijking van de doeltijd, dan win je de hoofdprijs. Dat
gaat dan via het rad: de kans op "iets winnen" is zeker.

De kans op de hoofdprijs is een deel van de **winnende trekkingen**. Bij 1%
hoofdprijs gaat 1% van de trekkingen waarin je iets wint naar de hoofdprijs,
en 99% naar de gewone prijzen. Die worden daardoor evenredig kleiner gemaakt:

```
kans op gewone prijs = (eigen kans / totaal) × (100 − kans hoofdprijs)
```

Bij prijzen van 80/15/5 en 1% hoofdprijs wordt dat 79,2 / 14,85 / 4,95.
De instellingen tonen die effectieve kans naast de ingevulde waarde.

Het rad zelf verandert niet: dat blijft de kans op "iets winnen" uit de
timing. De hoofdprijs zit binnen die winnende trekkingen.

De rol toont de hoofdprijs ook mee, net als de gewone prijzen.

### Alles aan- en uitzetten

De instellingen hebben een aantal vinkjes waarmee je één onderdeel van het
scherm uitzet: sneeuw, geluid, kerstlampjes, confetti, uitlegteksten, de
verborgen tijd, testmodus en de hoofdprijs.

De meeste daarvan werken simpelweg: het App-veld is `false`, en het onderdeel
wordt niet gerenderd. Bijvoorbeeld de lampjes:

```jsx
{settings.lights && (
  <div className="lights" aria-hidden="true">…</div>
)}
```

De hoofdprijs is anders, omdat hij in de wiskunde zit. De `MainPrize` heeft
daarom een veld `enabled`. `hasMainPrize` kijkt ernaar:

```ts
export function hasMainPrize(main: MainPrize): boolean {
  if (main.enabled === false) return false;
  return main.name.trim().length > 0 && main.chance > 0;
}
```

Is de hoofdprijs uit, dan telt hij niet mee in de verdeling van de gewone
prijzen, komt hij niet op de rol en win je hem nooit.

Het veld `enabled` is **optioneel**. Ontbreekt het, dan is de hoofdprijs aan:
dat was de situatie voordat de vinkje er was. Zo blijven oude installaties
werken. `readMainPrize` vult het vinkje aan bij het inlezen van de opgeslagen
instellingen:

```ts
enabled: typeof bron.enabled === 'boolean'
  ? bron.enabled
  : naam.trim().length > 0 && kans > 0
```

De andere drie vinkjes (kerstlampjes, confetti en uitlegteksten) staan in de
`Settings` van het App. Ontbreken ze in een oude installatie, dan neemt de
instelling de standaardwaarde over.

### De kindermodus

De kindermodus is een makkelijkere versie van het spel voor één ronde. Je zet
hem aan met de **K-toets**; na de volgende ronde is het spel weer normaal.

De kindermodus heeft drie verschillen met de gewone modus:

1.  Een lagere kansverlaging per seconde afwijking. In de gewone modus is dat
    200 (2% per seconde afwijking); voor kinderen staat het standaard op 50.
2.  Een eigen prijzenlijst, standaard Snoep, Sticker en Ballon.
3.  Geen hoofdprijs: die is alleen voor de gewone modus.

De kans in de kindermodus wordt berekend in `calculateKidsWinChance`:

```
P = max(5, 100 − kansverlaging × |tijd − doel|)
```

Bij 1 seconde afwijking heeft een kind met de standaardinstelling nog 50%
kans, waar een volwassene met de gewone instelling nog 5% heeft.

De stand van de kindermodus wordt vastgelegd als de ronde begon. Druk je op
K tijdens het tellen, dan geldt dat voor de volgende ronde: de lopende ronde
verandert niet.

Het scherm toont aan welke stand je zit:

| Badge | Betekenis |
|---|---|
| `KINDERMODUS` | de lopende ronde speelt in de kindermodus |
| `KINDERMODUS (VOLGENDE RONDE)` | de volgende ronde speelt in de kindermodus |

Kun je beide badges tegelijk zien? Dan loopt er een kinderronde en staat er al
een tweede klaar. De wachtrij wordt verbruikt zodra een ronde begint, en
blijft daarna staan: druk je tijdens de ronde op K, dan speelt de ronde daarna
in de kindermodus.

### De rol
De rol toont de prijsnamen. De rij bestaat uit een **aanloopblok** (alleen de
prijzen, zonder winnaar) en daarna de blokken met de winnaar erin. De winnaar
komt in het laatste blok, zodat de rol nog kan doorschuiven.

Hoeveel blokken nodig zijn, rekent `reelBlocksForDuration` uit:

```
afstand = (duur in seconden × 900 px/s × 0,7) + breedte van het venster
```

Bij 20 seconden en een venster van 680px moet de rol dus ruim 12000px afleggen.
Met drie prijzen van 300px zijn dat veertien blokken van drie namen, plus de
aanloop. Zo schuurt de rol netjes lang door, hoeveel prijzen je ook instelt.

De rol stopt precies op de winnende prijs. Dat wordt berekend in
`reelEndOffset`:

```
eindstand = midden van de winnaar − midden van het rolvenster
```

De breedtes komen uit de browser, want ze hangen af van de schermgrootte. Daarom
staat de rol altijd in de DOM, ook als hij onzichtbaar is: anders kunnen we de
breedtes niet meten en zou de rol op de verkeerde plek stoppen.

### Snel begin, lang doorgaan, pas op het einde afremmen

De rol moet twee dingen tegelijk doen: lang duren, en de woorden snel langs
laten gaan. Dat vraagt om een bijzondere remcurve.

De curves hebben daarom allemaal een vlak begin (`y1` ≈ `x1`): de rol gaat
meteen door, in plaats van langzaam op te bouwen. Aan het eind loopt de curve
flink terug (`y2` ruim onder 1): dat is de rem, waarmee de rol landt.

De snelheid door de rol heen, gemeten in pixels per seconde:

| Moment | Snelheid |
|---|---|
| begin | 790 px/s, en bouwt snel op |
| eerste helft | rond 1000 px/s |
| laatste helft | bouwt af naar 0 px/s |

Zo schuurt de rol de hele tijd op volle snelheid en komt hij pas in de
laatste seconden tot stilstand. Met een curve die meteen al sterk afremt
voelde de rol kort aan, hoe lang de duur ook was.

Er zijn acht curves, en elke trekking kiest er een andere met
`pickReelCurve`. Zo ziet de rol niet elke keer hetzelfde uit.

De topsnelheid is `REEL_SPEED_PX_PER_SEC` (900 px/s, ongeveer drie namen per
seconde). Omdat de rol afremt, haalt hij die snelheid niet de hele tijd:
gemiddeld `REEL_MIN_AVERAGE_FACTOR` (0,7). Dat is waarom de rij zo lang
moet zijn om de hele tijd te kunnen scrollen.

### Je ziet de uitkomst pas als de rol stopt

Tijdens het draaien van het rad en tijdens het draaien van de rol staat
**niets** van de uitkomst in beeld:

- De rol verschijnt pas als het rad klaar is met draaien. Daarvoor stond hij
  al klaar, met de prijzen erop.
- De rij begint met een aanloopblok zonder winnaar. Bij het begin van de rol
  zie je dus alleen de prijsnamen, zonder dat er één is aangewezen.
- Alle namen zijn tijdens het draaien even wit. De winnende prijs heeft
  alleen een `data-winner`-kenmerk, dat niets zichtbaar maakt. De app
  zoekt de winnaar op dat kenmerk, niet op de kleur.
- Pas als de rol stilstaat, licht de winnaar op: hij springt een keer op en
  kleurt goud. Dat is het moment waarop je de prijs te weten komt.

De rol blijft daarna nog 1,4 seconde stil staan voordat de popup komt. Zonder
die pauze flitst de winnaar voorbij: de rol stopt en in hetzelfde moment
verschijnt de popup over de rol heen.

De winnaar bepalen we in twee stappen:

1. `meetWinnaar` meet in de DOM hoe ver de laatste winnaar van het begin van de
   strip af staat. Die waarde is de afstand die de rol moet afleggen.
2. `closestToCenter` kijkt welke naam het dichtst bij het midden van het
   venster ligt. Dat is de prijs die je landt, en dus de prijs in de popup.

Zo kan de popup nooit iets anders zeggen dan wat er zichtbaar is.

Een goud lijntje in het midden van het venster laat zien waar de rol
stilstaat.

### Een nieuwe build ophalen

Tijdens het ontwikkelen wil je niet telkens de pagina handmatig verversen. De
app vergelijkt daarom de geladen bundle met de bundle die op de server staat.
Staat er een andere, dan herlaadt de pagina vanzelf.

De server zet op `index.html` een `no-store`-header: dat bestand verwijst
naar de nieuwe bestanden in `assets`, en anders laadt de browser het oude
spel. De bestanden in `assets` hebben een hash in hun naam en mogen wel
gecachet worden.

Heb je niets gewonnen, dan blijft de rol verborgen en komt er meteen JAMMER.

### De sneeuw

De sneeuw op de achtergrond bestaat uit losse vlokken, niet uit een achtergrondpatroon. De vlokken staan in [src/snow.ts](src/snow.ts) en worden verdeeld over vier lagen:

| Laag | Grootte | Valtijd | Onscherpte |
|---|---|---|---|
| `far` | 1,4 – 3 px | 22 – 34 s | 0,6 – 1,2 px |
| `mid` | 3,2 – 5,4 px | 13 – 21 s | 0,2 – 0,7 px |
| `near` | 6 – 10 px | 8,5 – 14 s | 0 – 0,3 px |
| `bokeh` | 18 – 34 px | 16 – 26 s | 5 – 10 px |

Die lagen geven de lucht diepte: ver weg zijn de vlokken klein en traag, dichtbij
groot en snel. De laag `bokeh` bestaat uit grote, ringvormige vlekken en bootst
het scherpte-effect van een lens na die net buiten focus staat.

Elke vlok krijgt vier eigen eigenschappen, en dat is wat de sneuwlaag
natuurlijk maakt in plaats van mechanisch:

| Eigenschap | Wat het doet |
|---|---|
| **wind** | een verplaatsing over de hele val, naar links of naar rechts |
| **spin** | hoeveel graden de vlok tuimelt tijdens de val |
| **tone** | de kleur van het teruggekaatste licht: wit, crème, koel of goud |
| **sparkle** | een flits op de helderheid, alsof de vlok het licht vangt |

Zonder die wind zouden alle vlokken in evenwijdige banen vallen, en zonder de
tuimeling zouden ze met strakke rechte lijnen naar beneden zakken. De wind is
bewust klein gehouden: wordt hij te groot, dan drijft de vlok het scherm uit en
de sneeuw oogt als regen.

Elke vlok krijgt een eigen **zwaai**: hij wiebelt tijdens de val heen en weer.
Dat gebeurt in CSS op een binnenste laag (`::before`), terwijl de val op het
element zelf zit. Zo blijft de val recht naar beneden gaan en beweegt de vlok
alleen zijwaarts. De schittering is een tweede animatie op diezelfde laag, met
een eigen vertraging zodat niet alle vlokken tegelijk flitsen.

De laag `near` wordt verticaal **opgerekt** (`stretch`). Een snelle vlok wordt
daardoor een streek in plaats van een stip: dat is de bewegingsonscherpte van
de camera.

Elke vlok start met een negatieve vertraging. Daardoor staat het scherm bij
het opstarten al vol in plaats van leeg te beginnen, en valen de vlokken niet
allemaal tegelijk.

De animatie draait volledig in CSS, dus er kost geen JavaScript. De vlokken
worden één keer berekend en daarna alleen hertekend.

---

## 9. Wat er nodig is om het te laten werken

### Voor de firmware

| Eis | Waarom |
|---|---|
| Arduino IDE 2.x of 3.x | bouwen en uploaden |
| Boardpakket **esp32 by Espressif Systems** | levert de compiler, `Arduino.h` en `esp_task_wdt.h` |
| Board-keuze klopt | `ESP32 Dev Module` / `ESP32C3 Dev Module` / `ESP32S3 Dev Module` |
| Knop aan GPIO 4, andere kant aan GND | de firmware leest `BUTTON_PIN` met `INPUT_PULLUP` |
| Baudrate 115200 | moet overeenkomen met de backend |
| **Geen externe libraries** | alles komt uit het boardpakket |

### Voor de backend

| Eis | Waarom |
|---|---|
| Node.js 20+ | `node --test` en `serialport` 13 |
| `npm install` | levert `express`, `ws`, `serialport`, `@serialport/parser-readline` |
| De app moet draaien | `npm start` op poort 3001 |
| De browser moet op dezelfde pc draaien | de WebSocket gaat naar `location.host` |

### De twee valkuilen

**1. De USB-serialepoort kan door één programma tegelijk gebruikt worden.**
De Arduino IDE Seriemonitor en de backend kunnen niet tegelijk op dezelfde
COM-poort. Sluit de Seriemonitor voordat je `npm start` gebruikt.

**2. Het bord moet gekozen zijn voordat je uploadt.** Met het verkeerde bord
compileert het, maar past de firmware niet bij de chip.

---

## 9b. De drie hardware-valkuilen (uitgemeten)

Deze drie dingen zorgen voor de meeste "de kaart doet niets"-klachten. Alle
drie zijn op een echte kaart gemeten met een CH340-adapter.

### A. De kaart mag geen UART-pinnen aanraken

GPIO **1** is de TX-pin en GPIO **3** de RX-pin van UART0 — de poort waarmee
de kaart met de backend praat. GPIO **2** is op de meeste DevKit-borden de
LED.

De zoekmodus zet die pinnen eerst ooit als `INPUT_PULLUP`. Daarmee trekt de
firmware zichzelf de stekker eruit: de kaart stuurt dan **geen** `HELLO` en
de backend ziet volledig niets. De scanlijst in
[christmas_button.ino](esp32/christmas_button/christmas_button.ino) sluit
deze pinnen daarom uit.

Wil je toch een vaste pin gebruiken, controleer dan dat het **geen** UART-pin
is.

### B. Bij het openen van de poort staat de kaart in reset

Als een programma de seriële poort opent, staan DTR en RTS standaard
"geassert". Op een ESP32 betekent dat:

| Lijn | Aangesloten op | Geassert betekent |
|---|---|---|
| DTR | IO0 | IO0 laag → **downloadmodus** (kaart is stil) |
| RTS | EN | EN laag → **reset** (kaart draait niet) |

De backend deed dus twee dingen verkeerd:

- Bij het openen liet hij beide lijnen geassert → de kaart bleef in reset.
- Bij een reset zette hij `dtr: true` (= IO0 laag) → de kaart startte in
  downloadmodus in plaats van de applicatie, en bleef dus stil.

Opgelost in [serial-session.js](backend/serial-session.js): direct na het
openen worden beide lijnen gede-assert (`releaseDevice()`), en bij een reset
blijft IO0 hoog (`dtr: false`).

Dit is ook meetbaar: met DTR laag is de kaart **volledig stil** (0 bytes);
met DTR hoog geeft hij het bootloader-log van 326 bytes.

### C. Flashen kan alleen met de BOOT-knop

De CH340 kan de chip wél resetten (via DTR/RTS), maar de ROM in
downloadmodus reageert niet op de sync-handshake: er komt geen enkel byte
antwoord, ook niet bij 9600 t/m 921600 baud.

De kaart zit dus vast: de bootloader draait, maar de applicatie produceert
geen output. Dat is te herkennen aan dit exacte beeld:

```
ets Jul 29 2019 12:21:46
rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)
...
entry 0x400805b4
```

en daarna niets meer — geen `HELLO`, geen `HEARTBEAT`.

Oplossing: flash met de **BOOT-knop**:

1. Houd **BOOT** ingedrukt.
2. Tik op **EN** (of haal de USB-kabel eruit en steek hem er weer in terwijl je
   BOOT vasthoudt).
3. Laat beide knoppen los.
4. Klik op **Upload** in de Arduino IDE.

De USB-kabel mag je tussentijds **niet** losmaken. Sluit de Seriemonitor
ná het uploaden.

---

## 10. Controleren of het werkt

### Stap 1: de firmware op de kaart

Open de Seriemonitor op 115200 baud. Je moet zien:

```
HELLO
HEARTBEAT
HEARTBEAT
...
```

Druk op de knop, dan verschijnt daartussen `BUTTON_PRESS`.

Zie je `DEBUG | [NimbleBluetooth] ...`, dan draait er andere firmware. Upload
opnieuw.

### Stap 2: de backend

Start de app en kies de COM-poort in **Instellingen → ESP32 / USB**. De status
moet veranderen van *"wachten op de ESP32"* naar **"ESP32 verbonden"**.

Het log-paneel toont de laatste regels met kleuren:

| Kleur | Betekenis |
|---|---|
| groen | `BUTTON_PRESS` — de firmware draait correct |
| goud | `HELLO` / `HEARTBEAT` — de kaart praat correct mee |
| rood | onbekende data — er draait andere firmware |

### Stap 3: het spel

Druk op de knop: de timer loopt. Tel in je hoofd tot de doeltijd en druk
opnieuw: het resultaat verschijnt.

Blijft de status *"wachten"* staan, kijk dan in
`http://127.0.0.1:3001/api/serial/diagnostics` wat er werkelijk over de poort
komt.

---

## 11. De tests

```powershell
npm test                      # protocol, sessie, WebSocket-keten en het rad
npm run test:firmware         # debounce, hartslag en pincontrole
npm run test:firmware:build   # compileert de .ino voor core 2.x én 3.x
```

De firmwaretest gebruikt dezelfde headers als de firmware en draait zonder
hardware. Zo is de logica controleerbaar zonder ESP32 in de buurt.

Belangrijk: de native tests staan in `esp32/firmware-test/` en **niet** in de
sketchmap. De Arduino IDE compileert elke submapping van een sketch als
library — een `main()` of een eigen `Arduino.h` ín de sketchmap zou de build
van de IDE breken.
