# De organisatiegids

Deze gids is voor degene die het spel organiseert: de host van het kerstfeest,
de iemand die de prijzen klaarlegt en de knop aansluit. Alles staat in de volgorde
waarin je het tegenkomt op de avond zelf.

Hiermee kom je het snelst op gang:

- [Wat je nodig hebt](#wat-je-nodig-hebt)
- [Voor de avond: instellingen doorlopen](#voor-de-avond-instellingen-doorlopen)
- [De avond zelf](#de-avond-zelf)
- [Alle instellingen op een rij](#alle-instellingen-op-een-rij)
- [De kansen uitrekenen](#de-kansen-uitrekenen)
- [Veelgestelde vragen](#veelgestelde-vragen)

Meer over de techniek staat in [HOE-DIT-WERKT.md](HOE-DIT-WERKT.md). De
installatie staat in [INSTALLATIE.md](INSTALLATIE.md).

---

## Wat je nodig hebt

| Wat | Waarom | Heb je het echt nodig? |
|---|---|---|
| Een laptop met het spel geopend | Het spel draait in de browser | **Ja** |
| Een scherm dat iedereen kan zien | Iedereen telt mee naar het scherm | **Ja** |
| De ESP32-knop | Het leukste is een echte knop | Nee, de spatiebalk werkt ook |
| Prizes | De prijzen die op het rad staan | **Ja** |
| Een HDMI-kabel of adapter | Zodat iedereen het scherm ziet | Aanbevolen |

### De drie manieren om te spelen

1. **Met de ESP32-knop** — het leukste. Je hebt een kerstknop op een kerstboom
   hangen en iedereen drukt echt op die knop. De tijd wordt door de laptop
   gemeten, dus die is nauwkeurig.
2. **Met de spatiebalk** — de host drukt de spatiebalk als de speler stopt. Werkt
   prima, maar dan telt de speler tegen de host in plaats van tegen de tijd.
3. **Door op het scherm te klikken** — de host klikt met de muis op het scherm om
   te starten en te stoppen. Handig met een touchscreen, of gewoon als de
   spatiebalk in de weg zit.

Let op: **klikken werkt alleen op het speelveld**. Klik je op een knop, op de
instellingen of op de uitslag-popup, dan doet die knop zijn eigen ding.

Tijdens het tellen staat er onder de timer *Klik op het scherm om te stoppen*.
Dat is de aanwijzing voor de muisgebruikers; op de knop en op de spatiebalk
heb je hem niet nodig.

### Voordat de avond begint

- [ ] Het spel geopend in **volledig scherm** (in Instellingen op *Volledig scherm*)
- [ ] De instellingen doorgenomen (zie de volgende sectie)
- [ ] De prijzen klaargelegd
- [ ] De laptop op stroom, en het scherm op de juiste helderheid
- [ ] Het geluid aan, of juist uit als de ruimte klein is
- [ ] Even getest: één ronde gespeeld om te zien dat alles werkt

---

## Voor de avond: instellingen doorlopen

Alles zit achter het tandwiel rechtsbovenin. Loop de onderstaande lijst één keer
door, in deze volgorde. Het kost een paar minuten en bespaart je avond een
vervelende verrassing.

### 1. Doeltijd

Standaard 10 seconden. Dit is het getal dat iedereen in hun hoofd hoort tellen.

| Doeltijd | Voor wie |
|---|---|
| 10 seconden | de klassieker; bijna haalbaar voor volwassenen |
| 5 seconden | korte rondes, meer actie |
| 20 seconden | voor kleine kinderen en voor wie het spannend vindt |
| 30 seconden | bijna een halve minuut stilzwijgen — spannend voor de hele zaal |

Je kunt elke waarde tussen 1 en 60 seconden instellen, ook met komma's
(zoals 12,5).

**Let op:** bij 10 seconden moet je écht precies op 10,000 seconden stoppen.
Dat is lastiger dan het klinkt. Er staat een handig hulpmiddel onder: *Tijd
verbergen tijdens het tellen*. Zet dat aan. Dan ziet de speler geen aftellende
klok en telt hij echt in zijn hoofd, in plaats van mee te lezen.

### 2. Kansverlaging per seconde afwijking

Dit bepaalt hoe streng het spel is. Standaard 200: je verliest 2% kans per
seconde dat je afwijkt.

| Waarde | Hoe het voelt | Bedoeld voor |
|---|---|---|
| 200 | meedoen maakt echt uit | volwassenen |
| 100 | vrij mild | een gemengd gezelschap |
| 50 | bijna te makkelijk | kinderen |

Je kunt elke waarde tussen 1 en 300 instellen. Bij 300 verloor je 3% kans
per seconde afwijking, en daarmee is het spel nog strenger.

Bij 200 is de kans 100% bij een perfecte score, 60% bij 0,2 seconde afwijking en
5% (het minimum) vanaf een halve seconde afwijking. Het volledige overzicht
staat in [De kansen uitrekenen](#de-kansen-uitrekenen).

### 3. Het aantal vakken op het rad

Standaard 20 vakken, afwisselend PRIJS en JAMMER. Het getal bepaalt hoe grof
het rad is:

| Vakken | Een PRIJS-vak is | Merkbaar? |
|---|---|---|
| 8 | 12,5% | het rad oogt als een achtpuntsster |
| 12 | 8,3% | een klassiek naamrad |
| 20 | 5% | het standaard, fijn verdeeld |

Het maximum is 20, en dat is bewust: bij 20 vakken is één PRIJS-vak precies 5%,
en dat is de laagste kans die het spel kent. Met meer vakken zou het rad een
lagere kans tonen dan het spel toch kan geven — dan zou het scherm liegen.

### 4. De minimale kans PRIJS op het rad

Standaard 0%: het rad volgt je timing helemaal. Tel je precies goed, dan
heeft het rad veel PRIJS-vakken; tel je verkeerd, dan nauwelijks.

Met deze schuifbalk leg je een **vloer** in. Zet je die op 40%, dan heeft het
rad altijd minstens 40% PRIJS-vakken, ook als je twee seconden uit telt.

| Minimum | Wanneer het handig is |
|---|---|
| 0% | het standaard: je prestatie bepaalt alles |
| 10 – 20% | voor een avond met veel beginnende tellers |
| 30 – 40% | voor kinderen of voor een heel milde avond |
| 50% of meer | het spel is dan vooral een kansspel |

**Het scherm vertelt het eerlijk.** Als het minimum het rad heeft opgekleurd,
staat er onder je kans: *"Het rad heeft minimaal 40% PRIJS-vakken."* Zo weet
iedereen dat de kans niet uit de timing kwam. Is je kans hoger dan het
minimum, dan staat er niets extra's.

Let op het effect op het spel: het minimum verandert hoe vaak je wint, niet
welke prijs je wint. De kansen bij de prijzen blijven hetzelfde.

### 5. De prijzen

Hier staat wat er op het rad komt. Vul de naam in en de kans.

De kans bij een prijs betekent: **welche prijs krijg je als je wint**. Het is
niet de kans op winnen zelf. Die komt uit je timing.

Wil je het simpel houden? Laat de kansvelden leeg. Het spel verdeelt dan
automatisch: alle prijzen krijgen evenveel en het totaal komt op 100%.

Wil je zelf verdelen? Zet de kansen op *vast*. De laatste prijs krijgt het
restje, zodat het totaal altijd precies 100% is.

**Goed advies voor de avond:**

- Zet de moeilijkste of moeilijkste te krijgen prijs op een lage kans en de
  goedkoopste op een hoge. Anders is de hele avond voor het uitdelen van
  één dure prijs.
- Begin met een prijs voor iedereen. De spanning zit in de timing, niet in de
  waarde van de prijs.
- Houd het aantal prijzen tussen de drie en vijf. Met acht prijzen wordt de rol
  onoverzichtelijk.

### 6. De hoofdprijs

Stopt iemand precies op de doeltijd, dan krijgt diegene de hoofdprijs.

| Instelling | Betekenis |
|---|---|
| **Naam** | leeg laten betekent: er is geen hoofdprijs. Standaard staat er *Hoofdprijs* |
| **Kans** | welk deel van de winnende trekkingen naar de hoofdprijs gaat |
| **Maximaal afwijken** | hoeveel seconden afwijking nog meetelt |

Boven de velden staat een vinkje **Hoofdprijs gebruiken**. Haal je dat eruit, dan
is de hoofdprijs uitgeschakeld en telt hij niet meer mee in de kansen. De naam
en de kans blijven gewoon staan, zodat je hem later met één klik weer aan kunt
zetten. Het paneel wordt daarbij vervaagd en de velden gaan op grijs.

Het veld *Maximaal afwijken* staat op 0,05 seconden. Dat is een halve
tiend seconde: vrijwel onmenselijk nauwkeurig. Voor een volwassen
kerstfeest is **0,10 tot 0,20 seconden** een prettiger getal. Het scherm toont
onder het veld meteen wat er dan geldt.

Standaard staat de kans op de hoofdprijs op 1%. Dat betekent dat 1% van de
momenten waarop je iets wint naar de hoofdprijs gaat. Wil je de hoofdprijs
vaker uitdelen, zet die kans dan op 5 of 10%. Houd er rekening mee dat de
kans van de gewone prijzen daardoor evenredig kleiner wordt.

De kans op de hoofdprijs is een deel van de **winnende** trekkingen, niet van
alle trekkingen. Bij 1% hoofdprijs gaat 1% van de momenten waarop je iets
wint naar de hoofdprijs, en 99% naar de gewone prijzen. Die gewone prijzen
worden daardoor evenredig kleiner: bij prijzen van 80/15/5 wordt dat
79,2/14,85/4,95. De instellingen tonen die werkelijke kans naast je eigen
waarde, zodat je ziet wat er echt speelt.

**Let op:** de hoofdprijs is een bonus bovenop, geen vervanging. Je kunt de
hoofdprijs aanzetten en de gewone prijzen gewoon laten staan. De hoofdprijs
wint altijd als je binnen de afwijking stopt — het rad komt dan niet eens aan
de beurt.

### 7. De kindermodus

Voor kinderen is het spel met de standaardinstellingen oneerlijk: bij een
halve seconde afwijking heb je nog maar 5% kans, en een kind dat net begon
met tellen haalt dat zelden.

Onder **Kindermodus** stel je twee dingen in:

| Instelling | Standaard | Betekenis |
|---|---|---|
| **Kansverlaging per seconde afwijking** | 50 | kinderen verliezen maar 50% kans per seconde afwijking |
| **Prijzen in de kindermodus** | Snoep, Sticker, Speelgoed | een eigen, kindvriendelijke lijst |

Er is in de kindermodus geen hoofdprijs.

De kindermodus zet je aan met de **K-toets**. De volgende ronde is dan een
kinderronde; daarna is het spel weer normaal.

De standaardprijzen in de kindermodus staan op *auto*: alle drie krijgen 33,3%.
Wil je dat een kind vaker een sticker krijgt, zet die dan op *vast*.

### 8. Animaties en effecten

| Instelling | Standaard | Advies |
|---|---|---|
| **Animatieduur rad** | 4,5 s | langer is spannender, korter is sneller |
| **Animatieduur prijsrol** | 10 s | dit is de rol met de prijsnamen |
| **Sneeuwanimatie** | aan | mooi, maar onderschat de afleiding niet |
| **Geluidseffecten** | aan | het ratelen van het rad zegt iets |
| **Kerstlampjes** | aan | de gekleurde lampjes bovenin |
| **Confetti bij een winst** | aan | het confetti op het scherm na een winst |
| **Uitlegteksten op het scherm** | aan | "Klaar voor de uitdaging?" en "Tel in je hoofd tot exact…" |
| **Tijd verbergen tijdens het tellen** | aan | **aandoen** |

Elk van die vinkjes schakelt één onderdeel uit. Handig om het scherm rustiger
te maken op een drukke avond, of om de confetti en de lampjes uit te zetten
als je met een projector werkt.

De animatieduur van het rad is de tijd die het rad draait ná het stoppen. Die
tijd is voor de speler inmiddels voorbij: je hebt al gestopt. De host kan
gerust even wachten.

De prijsrol is een aparte rol met de prijsnamen, die langdurig langs
schuift. Dat is het moment waarop iedereen ziet welke prijzen er in het
spel zitten. Zet deze niet te kort: bij 10 seconden is er net genoeg tijd
om de namen te lezen.

### 9. Testmodus

Zet testmodus aan als je het spel even wilt doortesten zonder echte
spelers. Onderaan de instellingen verschijnt dan een veld *Simuleer tijd*: vul
een aantal seconden in en druk op *Voer resultaat uit*. Het spel speelt die
ronde dan na, precies alsof iemand daar op had gestopt.

Zet testmodus weer uit voordat de avond begint — anders staat het
simulatieveld open in de instellingen.

---

## De avond zelf

### De opbouw van één ronde

```
  1.  Iedereen klaar?            →  de host drukt op de knop
  2.  Iedereen telt in zijn hoofd →  het scherm toont alleen de doeltijd
  3.  Iemand stopt                →  de tijd stortt stil
  4.  Het resultaat               →  je tijd, je afwijking, je kans
  5.  Het rad draait              →  ratelen, afremmen, stoppen
  6.  De prijsrol draait          →  de namen schuiven langs
  7.  De rol stopt                →  de winnaar springt op en kleurt goud
  8.  De popup                    →  "GEFELICITEERD!" met de prijs
  9.  Opnieuw spelen
```

### Stap 1 en 2: de start

De host drukt op de knop. Het scherm wisselt van *Wachtstand* naar *Tijd loopt*
en toont de doeltijd: "Tel in je hoofd tot exact 10,00 seconden".

De speler telt hardop of zacht, dat maakt niet uit. Vanaf nu is de tijd een
zaak van de speler alleen.

**Doe dit niet:** de tijd voor de speler noemen of "nog drie… twee…". Dat
verpest het spel.

### Stap 3: het stoppen

De speler drukt de knop, of de host drukt de spatiebalk, of de host klikt op
het scherm. Het scherm stortt stil en laat zien:

| Veld | Wat het betekent |
|---|---|
| **JOUW TIJD** | het aantal seconden dat je hebt geteld |
| **AFWIJKING** | het verschil met de doeltijd |
| **WINKANS** | hoe groot je kans op een prijs is |

Die winkans is niet bij benadering: het is exact de kans die het rad ook
toont, en het is dezelfde waarde waarmee getrokken wordt. Scherm en rad
kunnen nooit tegen elkaar in lopen.

Let op het verschil tussen **AFWIJKING** en **WINKANS**. Bij 0,2 seconde
afwijking is de kans 60%: het is dus niet zo dat je bij een kleine afwijking
al bijna zeker zit. Precies op tijd is de enige manier om zeker te winnen.

### Stap 4: het rad

Het rad draait. Het ratelen vertelt hoe snel het gaat: eerst snel, dan
steeds langzamer, en het stopt met een tik. Het aantal omwentelingen en de
remcurve verschillen elke keer, zodat het niet routinematig voelt.

De wijzer blijft nooit precies op de grens tussen twee vakken staan: hij
landt altijd met een beetje marge binnen het vak. Je ziet dus altijd
eenduidig wat je gewonnen hebt.

### Stap 5: de prijsrol

Het rad staat stil en de rol met prijsnamen komt op gang. De namen schuiven
snel langs, en pas in de lastige seconden remt de rol af.

Tijdens het draaien is de uitkomst **niet** te zien. Dat is bewust: anders
weten spelers al van te voren welke prijs het wordt en dat verpest de
spanning. De rol begint met een stuk namen zonder winnaar, alle namen zijn
even wit, en pas als de rol stilstaat springt de winnaar op en kleurt hij
goud.

Daarna blijft de rol nog ruim een seconde staan voordat de popup komt. Dat
is geen vertraging voor de administratie: het is de tijd waarin iedereen kan
zien welke prijs gewonnen is. De popup komt bewust ná de rol.

### Stap 6: de popup

Bij een winst: **GEFELICITEERD!** met de naam van de prijs, en confetti op het
scherm. Bij de hoofdprijs staat er **HOOFDPRIJS!** in goud.

Bij een verlies: **JAMMER!** met "Volgende keer beter!".

Druk op **Opnieuw spelen** om de volgende ronde te beginnen.

### De statistieken

Rechtsbovenin staan naast het tandwiel nog een icoontje met drie balkjes. Dat
opent de statistieken:

| Veld | Betekenis |
|---|---|
| **Gespeelde rondes** | hoe vaak er is gespeeld |
| **Gewonnen prijzen** | hoe vaak er een prijs is gevallen |
| **Kleinste afwijking** | de beste score tot nu toe |
| **Gemiddelde afwijking** | hoe nauwkeurig het gezelschap is |

Daaronder zie je de laatste acht rondes met de tijd, de kans en de uitkomst.
Dat is handig om na afloop te vertellen wie de beste teller was.

### Een avond plannen

Voor een groep van ongeveer twintig:

| Ronde | Duur | Wat er speelt |
|---|---|---|
| 1 – 3 | warming-up | gewone modus, 10 seconden |
| 4 | kinderronde | druk op K vlak vóór de ronde |
| 5 – 8 | gewone modus | de echte spanning |
| 9 | beslissingsronde | hoogste afwijking wint de hoofdprijs |

Een ronde duurt ongeveer 30 tot 45 seconden: 10 tellen, 5 seconden rad,
10 seconden rol, en wat overgangen. Reken op een halve minuut per speler per
ronde.

**Een tip voor de spanning:** zet *Animatieduur prijsrol* op 15 seconden en
*Animatieduur rad* op 6 seconden. Het duurt dan langer, maar het is een
spannender moment. Let wel op de totale avond: bij twintig spelers en
tien rondes zijn dat al een paar minuten extra wachten.

---

## Alle instellingen op een rij

| Instelling | Bereik | Standaard | Wat het doet |
|---|---|---|---|
| Doeltijd in seconden | 1 – 60 | 10 | het getal dat iedereen telt |
| Kansverlaging per seconde afwijking | 1 – 300 | 200 | hoeveel kans je per seconde afwijking verliest |
| Aantal vakken | 8 – 20 | 20 | hoe grof het rad is |
| Minimale kans PRIJS op het rad | 0 – 100 % | 0 % | de vloer: altijd minstens zoveel PRIJS-vakken |
| Animatieduur rad | 2 – 8 s | 4,5 s | hoe lang het rad draait ná het stoppen |
| Animatieduur prijsrol | 5 – 30 s | 10 s | hoe lang de rol met prijsnamen duurt |
| Sneeuwanimatie | aan/uit | aan | de sneeuw op de achtergrond |
| Geluidseffecten | aan/uit | aan | het ratelen van het rad |
| Kerstlampjes | aan/uit | aan | de lampjes bovenin het scherm |
| Confetti bij een winst | aan/uit | aan | het confetti na een winst |
| Uitlegteksten op het scherm | aan/uit | aan | de teksten onder de timer |
| Tijd verbergen tijdens het tellen | aan/uit | aan | verbergt de aftellende klok |
| Testmodus | aan/uit | uit | toont het veld om een tijd te simuleren |
| Hoofdprijs: gebruiken | aan/uit | aan | het vinkje boven de hoofdprijs |
| Hoofdprijs: naam | tekst | Hoofdprijs | leeg betekent: geen hoofdprijs |
| Hoofdprijs: kans | 0 – 50 % | 1 % | deel van de winnende trekkingen |
| Hoofdprijs: max. afwijking | 0 – 1 s | 0,05 s | hoe dicht je moet zitten |
| Kindermodus: kansverlaging | 1 – 200 | 50 | idem, maar voor kinderen |
| Kindermodus: prijzen | lijst | Snoep, Sticker, Speelgoed | de prijzen in een kinderronde |

De standaardprijzen van het gewone spel zijn Kerstbol, Kerstster en
Sinterklaas, alle drie met een gelijke kans.

---

## De kansen uitrekenen

De kans op winnen is simpel: hoe nauwkeuriger je stopt, hoe groter de kans.
Met de standaardinstelling (200) verloor je 2% kans per seconde afwijking, en
het minimum is 5%.

> **Let op:** de tabellen hieronder tonen de kans uit je timing. Staat er een
> minimale kans PRIJS op het rad, dan geldt die als vloer: de kans op het
> scherm is dan nooit lager dan dat minimum. De schermregel
> *"Het rad heeft minimaal X% PRIJS-vakken"* vertelt je wanneer dat gebeurde.

### Volwassenen, kansverlaging 200

| Afwijking | Kans |
|---|---|
| 0,00 s | 100% |
| 0,05 s | 90% |
| 0,10 s | 80% |
| 0,20 s | 60% |
| 0,50 s | 5% |
| 1,00 s | 5% |
| 2,00 s | 5% |

Let op het knik: tussen 0,20 en 0,50 seconde valt de kans van 60% naar 5%.
Daar is de grens. Binnen een halve seconde afwijking is het spel nog spannend;
erboven is het eigenlijk al verloren.

### Kinderen, kansverlaging 50

| Afwijking | Kans |
|---|---|
| 0,00 s | 100% |
| 0,05 s | 98% |
| 0,10 s | 95% |
| 0,20 s | 90% |
| 0,50 s | 75% |
| 1,00 s | 50% |
| 2,00 s | 5% |

Bij een kind is 1 seconde afwijking nog de helft van de kans. Dat is het
gevoel dat je wilt: een kind dat flink fout telt, heeft nog een reële
kans en viert het ook echt als het lukt.

### Kinderen, kansverlaging 25

| Afwijking | Kans |
|---|---|
| 0,10 s | 98% |
| 0,20 s | 95% |
| 0,50 s | 88% |
| 1,00 s | 75% |
| 2,00 s | 50% |

Gebruik deze waarde als het met kinderen echt een feestje moet worden zonder
spanning.

### Welke prijs krijg je dan?

De winkans bepaalt of je iets wint. De kansen bij de prijzen bepalen **welke**
prijs. Een voorbeeld bij 60% winkans en prijzen van 80/20:

| Uitkomst | Kans |
|---|---|
| De eerste prijs | 48% van alle trekkingen |
| De tweede prijs | 12% van alle trekkingen |
| Niks | 40% van alle trekkingen |

De som is 100%, want de 60% winkans wordt over de prijzen verdeeld.

### Met een hoofdprijs

De hoofdprijs neemt een deel van de **winnende** trekkingen. Bij 1% hoofdprijs
en prijzen van 80/15/5:

| Uitkomst | Kans binnen de winningen |
|---|---|
| Hoofdprijs | 1% van de winningen |
| Prijs 1 (80) | 79,2% van de winningen |
| Prijs 2 (15) | 14,85% van de winningen |
| Prijs 3 (5) | 4,95% van de winningen |

Over een volledige avond met 100 trekkingen en 60% winkans betekent dat:
60 winningen, waarvan 0,6 naar de hoofdprijs gaat en 59,4 naar de gewone
prijzen.

---

## Veelgestelde vragen

### Wat als iemand de knop twee keer indrukt?

De eerste druk telt. De knop is beveiligd tegen dubbel indrukken, en de
tijd stortt meteen stil.

### Kunnen we het spel onderbreken?

Ja, de knop *Opnieuw spelen* reset de ronde. Je kunt de instellingen tussentijds
openen en aanpassen; de volgende ronde gebruikt meteen de nieuwe waarden.

### Gaan de instellingen verloren als ik de laptop herstart?

Nee. Alles wordt bewaard in de browser. Alleen als je de browsergeschiedenis
wist of een ander profiel gebruikt, begin je opnieuw met de standaardwaarden.

### Het scherm is te fel

Zet de helderheid van het scherm omlaag, of draai het scherm weg van de
spiegeling in de ruimte. De sneeuw en het goud op het rad geven veel licht.

### Het geluid is te hard of stoort

Zet *Geluidseffecten* uit. Het rad ratelt dan niet meer, maar het verloop is
nog steeds te zien. Wil je het geluid alleen tijdens het rad? Dat kan niet
apart, dus zet het helemaal uit of helemaal aan.

### De prijzenrol duurt te lang

Zet *Animatieduur prijsrol* lager. Let er wel op dat de namen dan sneller
langs gaan; bij 5 seconden is dat bijna onleesbaar. Voor drie prijzen is
10 seconden een goede waarde.

### Iemand speelt mee via het internet

Dat kan. Het spel draait volledig in de browser en staat als website online.
De ESP32-knop werkt dan niet, want die praat via de USB-kabel met de laptop.
Online speel je met de spatiebalk of met de grote knop op het scherm.

### Hoe weet ik wie de beste teller was?

De statistieken tonen de kleinste afwijking en het gemiddelde. Het gemiddelde
vertelt je hoe goed het gezelschap als geheel telt.

### Kunnen we de prijzen tussentijds aanpassen?

Ja. Open de instellingen tijdens een ronde. De nieuwe waarden gelden vanaf
de volgende ronde.

### Wat als de laptop in slaapstand gaat?

Dat onderbreekt de meting. Zet de laptop op "nooit in slaapstand" of houd hem
wakker met een bewegende muis. Tijdens een ronde is dat het enige dat telt.

---

## Samenvatting in tien regels

1. Zet *Tijd verbergen tijdens het tellen* aan.
2. Kies een doeltijd die past bij je groep.
3. Leg de prijzen klaar en geef ze kansen, of laat het automatisch.
4. Stel de hoofdprijs in, met een *maximale afwijking* van 0,10 tot 0,20 s.
5. Stel de kindermodus in op kansverlaging 50.
6. Zet testmodus uit.
7. Open het spel in volledig scherm.
8. De host drukt op de knop, iedereen telt, de speler stopt.
9. Laat het rad en de rol uit spelen — de rol eerst, dan de popup.
10. Na een paar rondes: statistieken bekijken en de beste teller benoemen.
