# ENERGYLAB – Digitalni blizanac zgrade
### Dizajn dokument · v0.1 (demo jedne zgrade)

---

## 1. Vizija proizvoda

ENERGYLAB je interaktivni inženjerski model stambene zgrade priključene na daljinsko grijanje
(Toplane Sarajevo). Ne radi se o dashboardu sa grafikonima, nego o **prostoru za simulaciju**:
3D zgrada dominira ekranom, a svaki broj na ekranu proizlazi iz dokumentovanog proračuna.

Korisnik može:
- učiniti zgradu prozirnom i vidjeti cijeli sistem grijanja (podstanica → razvod u podrumu → vertikale → etažni razvod → radijatori → povrat);
- gledati kako voda struji — brzina animacije je **stvarna brzina iz hidrauličkog proračuna**, boja je **stvarna temperatura**;
- kliknuti stan, radijator, cijev, zid, prozor ili podstanicu i dobiti inženjerske vrijednosti;
- mijenjati krivu grijanja, vanjsku temperaturu, polaz, sastav zida, prozore, balansiranje;
- ubaciti kvar (zračni čep, zatvoren ventil, zaprljan izmjenjivač…) i vidjeti kako ga alarmni sistem otkriva;
- porediti stanje prije/poslije sanacije, energetski i finansijski.

**Princip iskrenosti:** svaka vrijednost nosi oznaku porijekla:

| Oznaka | Značenje |
|---|---|
| `UNOS` | korisnički unos / parametar |
| `PRORAČUN` | izračunato zatvorenom formulom (R, U, Q = U·A·ΔT…) |
| `SIM` | rezultat numeričke simulacije (iterativno rješenje mreže, ravnoteža prostorije) |
| `DEMO` | demonstracijski podatak (dok ne stignu stvarni podaci Toplana) |

Pojednostavljeni model **nije** validirana energetska simulacija zgrade (EnergyPlus, IDA ICE). To piše i u aplikaciji.

## 2. UX principi

1. **3D je glavni sadržaj.** Paneli su uski, tamni, tanko uokvireni; viewport zauzima ~65 % ekrana.
2. **Jedna selekcija, jedan inspektor.** Bilo šta da se klikne, desni panel prikazuje njegove vrijednosti + objašnjenje asistenta.
3. **Promjena → odmah vidljiva posljedica.** Pomjeriš krivu grijanja → mijenja se boja cijevi, brzina toka, temperature stanova, alarmi.
4. **Nema dekoracije bez informacije.** Svaka boja ima značenje (polaz, povrat, temperatura, status).
5. **Sve na bosanskom**, tehnički termini u skladu sa praksom (polaz, povrat, vertikala, podstanica, razdjelnik troškova).

## 3. Arhitektura aplikacije

```
electron/main.cjs          Desktop ljuska (BrowserWindow, bez cloud zavisnosti)
src/
  engine/                  Čista TypeScript logika – bez React-a, testabilna
    constants.ts           fizičke konstante, projektni uslovi Sarajeva
    materials.ts           baza materijala (λ, ρ, c, μ, cijena)
    envelope.ts            R, U, profil temperature kroz zid, rosište
    windows.ts             tipovi prozora (Uw, g, infiltracija)
    building.ts            topologija zgrade: etaže, stanovi, prostorije, radijatori, cijevi
    heatingCurve.ts        vremenska kompenzacija
    radiator.ts            karakteristika radijatora, rješenje povrata
    hydraulics.ts          Darcy-Weisbach, mreža vertikala, balansiranje
    simulate.ts            stacionarno stanje zgrade + 24h profil
    annual.ts              godišnja potreba (stepen-dani), ekonomija, CO2
    alarms.ts              detekcija nepravilnosti iz "izmjerenih" vrijednosti
    assistant.ts           lokalni inženjerski asistent (pravila, bez clouda)
  store/useSim.ts          Zustand: ulazi, selekcija, prikaz; rezultati se izvode memoizirano
  scene/                   React Three Fiber
    Viewport.tsx           Canvas, svjetla, post-processing, kamera
    BuildingShell.tsx      fasada, ploče, prozori, balkoni, izolacija (proceduralno)
    Interiors.tsx          pregradni zidovi, volumeni stanova (termalna mapa, selekcija)
    PipeNetwork.tsx        jedna spojena geometrija svih cijevi + shader toka
    flowShader.ts          GLSL: tok vođen "vremenom putovanja" (τ)
    Radiators.tsx          radijatori sa bojom prema temperaturi
    Substation.tsx         toplotna podstanica (izmjenjivač, pumpa, MULTICAL)
    CameraRig.tsx          glatki prelazi: zgrada → etaža → stan → komponenta
  ui/                      paneli, kontrole, grafikoni
```

Tok podataka: `store (ulazi) → engine.simulate() → rezultati → scena + UI`.
Simulacija je deterministička i brza (< 5 ms), pa se računa pri svakoj promjeni ulaza.

## 4. Vizuelni sistem v3: živi tehnički crtež

**Načelo:** zgrada je aplikacija. Elementi interfejsa dolaze iz tehničkog crteža: visinske kote, pokazne linije, presjek, tlocrt i sastavnica. Sve je usidreno uz ivice, osim jedne plutajuće trake komandi dolje u sredini.

### 4.1 Boje
| Token | Hex | Upotreba |
|---|---|---|
| `scene` | `#20262A` | pozadina modela |
| `panel` / `raised` / `hover` | `#171B1E` / `#1E2428` / `#283035` | trake, alati, inspektor |
| `line` / `line2` | `#30383D` / `#434D53` | separatori / ivice panela |
| `ink` / `ink-2` / `ink-3` | `#E9ECED` / `#A7B0B5` / `#87929A` | tekst |
| `amber` | `#E9A23B` | samo aktivna kontrola; kao upozorenje uvijek uz trougao |
| `crit` | `#F0524A` | samo kritičan alarm |
| `supply` / `ret` | `#FF6A3D` / `#4AA8FF` | polaz / povrat u 3D modelu |
| linije grafikona | `#EF5A2A` / `#3A8FE0` / `#D5DADC` | tamnija nijansa polaza i povrata; provjereno za daltonizam i kontrast na `panel` |

Izbor u 3D je bijela kontura, jer se amber gubi u toplotnoj skali. U presjek-vodiču boju dobija samo stan koji odstupa.

### 4.2 Slova i mjere
- Barlow Semi Condensed, poravnate cifre. IBM Plex Mono samo za formule (`.fx`).
- Četiri veličine: 12, 14, 18, 28 px (`text-s1..s4`). Razmaci 4, 8, 12, 16, 24 px. Oštri uglovi, bez sjenki i zamućenja.

### 4.3 Raspored
| Dio | Fajl | Pravilo |
|---|---|---|
| Komandna traka, 40 px | `ui/CommandBar.tsx` | projekat, putanja, varijanta, alarmi, Ctrl+K |
| Radni prostori, 48 px | `ui/Rail.tsx` | 7 prostora; alati se otvaraju i zatvaraju |
| Presjek-vodič | `ui/Navigator.tsx` | 20 stanova + tlocrt otvorenog sprata; zamjenjuje stablo |
| Inspektor | `ui/Inspector.tsx`, `ui/describe.ts` | samo uz izbor: vrijednost, zašto, formula |
| Plutajuća traka | `ui/Dock.tsx` | komande nad modelom, opcije iznad ikone, radnje za označeni dio |
| Popis komandi | `ui/commands.ts` | jedini izvor za traku, prečice i pretragu; nova komanda se dodaje samo ovdje |
| Ikone, objašnjenje | `ui/icons.tsx`, `ui/Tip.tsx` | mreža 24, linija 1,4. Objašnjenje čita `title`, `data-hint`, `data-key` s bilo kojeg elementa |
| Sastavnica s legendom, vrijeme | `ui/Instruments.tsx` | šta gledam, u kojoj skali i odakle su podaci |
| Pretraga | `ui/Palette.tsx` | svi dijelovi i komande |
| Grafikon | `ui/Chart.tsx` | jedini linijski grafikon: osa s jedinicom, mreža, legenda, očitanje pod kursorom, klik bira sat. Bez zaglađivanja vrijednosti |
| Šema sistema | `ui/SystemDiagram.tsx` | T1–T5, V1, P1, izmjenjivač, pumpa i 4 vertikale; vrijednosti iz simulacije, klik vodi u model |
| Kompas | `ui/Compass.tsx` | prati kameru, klik otvara fasadu |

**Telefon i mali tablet (≤ 900 px, `ui/useCompact.ts`):** prostori su donja traka, alati i inspektor su listovi odozdo, varijante su u meniju projekta (≤ 600 px). `CompactFrame` u `scene/CameraRig.tsx` pomjera kadar u dio slike koji nije prekriven.

### 4.4 Stanje
- **Varijanta** sadrži samo mjere na omotaču. Postojeće stanje se ne mijenja: prva izmjena otvara novu varijantu. Pogonski uslovi su zajednički, pa je poređenje pošteno.
- **Projekat** je lokalni fajl `.energylab` (JSON): ulazi, sat, varijante, pogledi. Nema naloga ni servera.

### 4.5 Prečice
`Ctrl+K` pretraga, `Ctrl+S` čuvanje, `1–7` prostori, `C` voda, `V` prikaz, `R` presjek, `E` razdvoji, `T` energija, `H` pogled, `Esc` nivo nazad, `Backspace` prethodni kadar, `Tab` sakrij interfejs, razmak pokreće dan.

### 4.6 Faze
1. Okvir, dizajn sistem, prostor Zgrada (urađeno).
2. Mreža (hidraulička šema), Toplotna analiza, Simulacija (poređenje varijanti). Sada koriste ranije panele u novom okviru.
3. Dijagnostika (traka događaja), Ekonomija (tabela varijanti, zgrada ~40 %), Nadzor (CSV mjerenja).

## 5. 3D scena – geometrija (proceduralna)

- Tlocrt 24.0 × 12.0 m, etaža 3.0 m, podrum −2.6 m, 5 etaža (P+4), ravni krov sa atikom i izlazom stubišta.
- Stubište u sredini (x ∈ [−1.6, 1.6]); po 4 stana na etaži (JZ, SZ, JI, SI) ≈ 62 m².
- Stan: dnevni boravak (2 prozora + balkon na jugu), spavaća soba, kuhinja, kupatilo.
- 4 radijatora po stanu (2 boravak, 1 spavaća, 1 kuhinja) = 80 radijatora.
- Dvocijevni sistem: podstanica u podrumu → razvod u podrumu → 4 para vertikala (A–D) → etažni razvod uz vanjski zid → radijatori.
- Zidovi su slojevi: unutrašnji malter, nosivi zid, **izolacija (debljina iz editora, u stvarnoj razmjeri)**, fasadni malter.

### 5.1 Crtanje (v4)
- `scene/capShader.ts`: presječen materijal dobija punu ispunu i šrafuru (zid, izolacija, beton, tlo). Svaka kutija iz `shellGeometry.ts` nosi svoje granice (`aLo`, `aHi`), pa se ispuna crta samo gdje ravan stvarno prolazi kroz nju.
- `scene/pipeGeometry.ts`: zaobljena koljena i spojevi. `LINKS` su kratki priključci do izmjenjivača, **samo crtež**: nemaju dužinu ni otpor u proračunu.
- `scene/flowShader.ts`: pulsevi se kreću stvarnom brzinom vode × faktor prikaza; razmak pulseva prati udaljenost kamere.
- `scene/Substation.tsx`: rotor pumpe prati brzinu pumpe, ekrani i senzori T1–T5 prikazuju simulaciju; pri prekidu M-Bus veze senzori su sivi, a vrijednosti „– –“.
- `scene/Site.tsx`: isječak terena. Kvalitet slike se sam spušta kad je crtanje sporo (`Viewport.tsx`).

## 6. Proračunski modeli

### 6.1 Omotač
- R_i = d_i / λ_i;  R_uk = R_si + ΣR_i + R_se (R_si = 0.13, R_se = 0.04 m²K/W, EN ISO 6946)
- U = 1 / R_uk
- Temperatura na granici slojeva: T_j = T_i − (T_i − T_e)·(R_si + ΣR do j)/R_uk
- Rosište (Magnus): T_d = b·γ/(a−γ), γ = ln(φ) + a·T/(b+T), a = 17.62, b = 243.12 °C
- Transmisija: Φ_T = Σ U·A·(T_i − T_e) (+ dodatak za toplotne mostove ΔU_TB = 0.05 W/m²K)
- Ventilacija/infiltracija: H_V = 0.34 · n · V  [W/K], n iz tipa prozora

### 6.2 Radijator (EN 442)
- Q = Q_nom · (ΔT_lm / ΔT_nom)^n, ΔT_nom = 50 K (75/65/20), n = 1.3
- ΔT_lm = (T_p − T_r) / ln((T_p − T_i)/(T_r − T_i))
- Toplotni bilans vode: Q = ṁ · c_p · (T_p − T_r)
- Za zadato ṁ, T_p, T_i → T_r se traži bisekcijom (jednoznačno rješenje).
- Radijatori su dimenzionisani za projektne uslove (T_e = −15 °C, polaz 90/70, originalni omotač, +15 % rezerve).

### 6.3 Ravnoteža stana (stacionarno)
Σ Q_rad(T_i) + Φ_dobici = (H_T + H_V)·(T_i − T_e) → T_i bisekcijom.
Termostatski ventil (ako je uključen): smanjuje ṁ dok T_i ne padne na zadatu vrijednost (P-opseg 1 K).

### 6.4 Hidraulika
- Darcy-Weisbach: Δp = λ·(L/D)·ρv²/2 + Σζ·ρv²/2; λ iz Swamee-Jain (ε = 0.045 mm, čelik).
- Mreža: pumpa sa konstantnim Δp; 4 vertikale × 5 etaža paralelnih grana.
  Iterativno (podrelaksacija): pritisak na čvoru vertikale = Δp_pumpe − gubici u razvodu i vertikali;
  protok grane ṁ_k = √(Δp_k / K_k).
- **Nebalansirano**: sve grane imaju isti K → niže etaže dobijaju više, gornje manje.
- **Balansirano**: dodaje se otpor balansnog ventila tako da svaka grana dobije projektni protok.
- Kvarovi mijenjaju K (zatvoren ventil, zračni čep).
- Iteracija ima prilagodljivo prigušenje i staje kad je promjena protoka ispod 10⁻⁵ projektnog.
- Brzina pumpe: H(M, s) = H₀·(s² − 0,3·(M/M_proj)²).

### 6.4a Balansiranje (`engine/balancing.ts`)
1. Potreban protok radijatora: iz Q i EN 442 slijedi povrat, pa ṁ = Q/(c_p·ΔT). ΔT je ograničen na 35 K.
2. Višak pritiska grane: Δp_v = H_pumpe − gubici do čvora − gubitak grane. Najnepovoljnija grana ostaje gotovo otvorena, a pumpa se usporava.
3. Kv = V̇/√(Δp·1000/ρ), pa položaj ventila, zaokružen na 0,1 okreta. Karakteristika ventila je `DEMO`.
4. Provjera: puna simulacija sa zaokruženim položajima (projektni dan, bez sunca i termostata).

### 6.4b Izmjenjivač
P = UA·ΔT_lm, UA ~ M^0,7 iz projektne tačke. Zaprljan izmjenjivač ima 45 % UA, pa raste povrat primara.

### 6.5 Kriva grijanja (vremenska kompenzacija)
T_polaz = T_zad + pomak + nagib·(T_zad − T_e)^(1/1.3)·k,  ograničeno na [T_min, T_max].
Nagib i pomak su korisnički parametri; prikaz krive u grafu + radna tačka.
Režimi: **konstantni polaz** vs **kompenzacija** – poređenje dnevne energije, povrata, sati pregrijavanja.

### 6.6 Godišnja potreba i ekonomija
- Stepen-dani Sarajevo (20/12): HDD ≈ 2 950 K·d (`DEMO`, ažurirati iz meteo podataka).
- Q_god = (H_T + H_V)·HDD·24/1000 − dobici·sezona  [kWh]
- Cijena energije, investicija, jednostavni povrat, CO₂ (faktor za daljinsko grijanje, `DEMO`).
- Napomena o obračunu po m² (Toplane Sarajevo): ušteda energije ne mora direktno smanjiti račun.

### 6.7 Sezonska simulacija (`engine/season.ts`)
Bin metoda: 8 temperatura s normalnom raspodjelom (srednja vrijednost iz stepen-dana, σ = 6 K, `DEMO`). Za razliku od 6.6 vidi pregrijavanje i regulaciju, pa se iznosi razlikuju od metode stepen-dana.

### 6.8 Optimizator (`engine/optimizer.ts`)
700 kombinacija omotača × paketi regulacije. Pretraga interpolira sezonsku simulaciju, a prikazani prijedlozi su ponovo izračunati punom simulacijom. Bez kombinovanja ušteda sabiranjem. Cijene su `DEMO`. Pumpa s promjenljivom brzinom nije među mjerama.

### 6.9 Dijagnostika (`engine/diagnostics.ts`)
Residual = mjerenje − ispravan model, normiran nesigurnošću; prag je 3σ. Svaki uzrok se odsimulira, skalira i poredi s residualima: objašnjeni dio = 1 − ‖z − k·z_h‖²/‖z‖².
Odstupanje, mogući uzrok i provjeru daje program; **potvrđen kvar upisuje samo čovjek**.
Ograničenje: „mjerenja“ su iz istog modela uz dodan šum, pa tačnost na stvarnim podacima tek treba ispitati. Temperature stanova i radijatora pretpostavljaju senzore koji još ne postoje.

## 7. Alarmi (pravila nad "mjerenjima")
| Kod | Uslov | Nivo |
|---|---|---|
| A01 Nizak polaz | T_p < T_cilj − 5 K | upozorenje/kritično |
| A02 Visok povrat | T_r > T_cilj_povrat + 6 K ili ΔT < 10 K | upozorenje |
| A03 Pothlađen stan | T_i < 19 °C | upozorenje (<17 kritično) |
| A04 Pregrijan stan | T_i > 24 °C | upozorenje |
| A05 Hladan radijator | protok < 25 % projektnog | kritično |
| A06 Hidraulički disbalans | odnos max/min protoka grana > 1.6 | upozorenje |
| A07 Neispravan senzor | razlika osjetnika i meteo vrijednosti > 6 K | upozorenje |
| A08 Gubitak komunikacije | mjerač ne šalje podatke | info |

Alarm nije dijagnoza: prikazuje vjerovatne uzroke i nivo pouzdanosti; konačnu ocjenu daje stručna osoba.

## 8. Inženjerski asistent
Lokalni, deterministički (bez clouda): čita trenutno stanje simulacije i selekciju te generiše
uvide na bosanskom (uzrok → posljedica → preporuka → procjena efekta, sa izračunatim brojkama).
Kasnije se može priključiti LLM (Claude API) za slobodna pitanja — interfejs `assistant.ts` je za to pripremljen.

## 9. Struktura podataka (izvod)
```ts
Apartment { id, floor, side, area, volume, rooms[], radiators[], exterior: {wall, window, roof, floor} }
Radiator  { id, aptId, room, length, height, qNom, pos }
PipeSeg   { id, kind: 'supply'|'return', points[], dn, flowRef: string }
SimResult { tSupply, tReturn, flowTotal, power, apts: Map<id, AptState>, rads, segs, alarms }
```

## 10. Uređaji Toplana (iz fotografija)
- **Kamstrup MULTICAL 403 + ULTRAFLOW 54** – mjerač toplotne energije na priključku (T_p, T_r, V̇, P, E).
- **Siemens WHE55x** – elektronski razdjelnik troškova na radijatoru: *relativne* potrošne jedinice,
  **ne mjeri protok**. Aplikacija to eksplicitno naznačava.

## 10a. V2 – nivoi digitalnog blizanca

**Navigacija:** zgrada → sprat → stan → prostorija → radijator → cijev. Klik ulazi nivo dublje, `Esc` ili putanja na vrhu vraća nazad, `F` uključuje cijeli ekran za 3D. Viši spratovi nestaju, a cijevi koje ne pripadaju odabranom krugu se priguše.

| Funkcija | Fajl | Šta je izračunato, a šta ilustrativno |
|---|---|---|
| Temperatura prostorija | `engine/rooms.ts` | Bilans stana raščlanjen na 5 prostorija (sistem 5×5). Zbir H prostorija = H stana. Pretpostavke: pregrade U = 2,0 W/m²K, vrata 15 W/K |
| Toplotno polje u tlocrtu | `engine/field.ts` | 2D difuzija na mreži 0,2 m. Srednja vrijednost prostorije = `rooms.ts`. Oblik polja je pojednostavljen, nije CFD |
| Thermal Vision | `scene/ThermalSkin.tsx` | Površina: T_se = T_e + U·ΔT·R_se. Gubici: q = U·ΔT. Toplotni mostovi: ukupno = ΔU_TB iz bilansa, raspored uz ploče, uglove i otvore je ilustrativan. Stubište nije računato (sivo) |
| Gubici po fasadama | `engine/rooms.ts` | Zidovi + prozori svake strane svijeta, koristi ih asistent |
| Presjek cijevi | `engine/profiles.ts` | Laminarno u = 2v(1−r²), turbulentno (1−r)^(1/n), n = 1/√λ. Nije CFD |
| Izmjenjivač | `engine/profiles.ts` | Analitičko rješenje protivstrujnog izmjenjivača, LMTD, UA. Broj ploča je pojednostavljen |
| Laboratorija zida | `scene/WallLab.tsx` | Stvarni sastav iz editora. Slojevi ispod 13 mm podebljani radi vidljivosti |
| Razdvajanje spratova | `scene/explode.ts` | Samo prikaz, proračun se ne mijenja |
| Čestice toka | `scene/FlowParticles.tsx` | Brzina iz hidrauličkog proračuna × faktor prikaza |
| Putovanje toplote | `engine/journey.ts` | 8 koraka sa brojevima iz trenutne simulacije. Gubici samih cijevi nisu modelovani |

**Poznata ograničenja:** kupatilo i hodnik u demo modelu nemaju radijator, pa su hladniji. Fasade su grijane iz prosjeka prostorije, bez sunčevog zračenja na vanjsku površinu.

## 11. Plan razvoja
1. ✅ Demo jedne zgrade: 3D, tok, radijatori, kriva grijanja, omotač, prozori, alarmi, scenariji, asistent.
2. Uvoz stvarnih mjerenja Toplana (CSV/M-Bus izvoz, 15-min intervali) i poređenje model ↔ mjerenje.
3. Kalibracija modela (H zgrade, karakteristika radijatora) na stvarnim podacima.
4. Nivo naselja: GIS/QGIS podloga, više zgrada, primarna mreža (pandapipes).
5. Dinamički model (RC mreža, toplotna masa), prognoza potrošnje, optimizator krive grijanja.
6. Izvještaj PDF, renovacijski paketi, optimizacija budžeta.
7. Uvoz geometrije iz SolidWorks/Blender (glTF) umjesto proceduralne.
