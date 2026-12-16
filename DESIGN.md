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

## 4. Vizuelni sistem

### 4.1 Boje
| Token | Hex | Upotreba |
|---|---|---|
| `bg` | `#0A0B0D` | pozadina aplikacije / viewport |
| `panel` | `#101216` | paneli |
| `raised` | `#161A1F` | polja, aktivni redovi |
| `line` | `rgba(255,255,255,.07)` | tanki separatori |
| `ink` | `#E9E6DF` | primarni tekst (topla bijela) |
| `ink-2` | `#8C919A` | sekundarni tekst |
| `ink-3` | `#565B64` | oznake, jedinice |
| `amber` | `#F2A93B` | primarni akcent, selekcija, aktivni alat |
| `supply` | `#FF5B2E` | polazni vod |
| `return` | `#2E9BFF` | povratni vod |
| `ok` | `#58B88A` | normalan rad (suzdržano) |
| `warn` | `#F2A93B` | upozorenje |
| `crit` | `#FF3D3D` | kritičan alarm |

Nema ljubičaste, nema velikih gradijenata. Termalna skala: `#2E9BFF → #34C6C1 → #E8D36A → #FF8A2E → #FF3D3D`.

### 4.2 Tipografija
- **IBM Plex Sans** – UI tekst (400/500/600). Latin-ext za č ć š ž đ.
- **IBM Plex Mono** – sve brojčane vrijednosti, jedinice, kodovi komponenti.
- Naslovi sekcija: 10.5 px, uppercase, razmak 0.14em, sa rednim brojem (`02 — KRIVA GRIJANJA`).
- Vrijednosti: mono, tabularne cifre, jedinica sitnije i tamnije.

### 4.3 Raspored
```
┌───────────────────────────────────────────────────────────────────────────┐
│ TOP BAR 48px: logo · projekat · status simulacije · ključne veličine · ▶ │
├──┬──────────────┬──────────────────────────────────────────┬─────────────┤
│R │ LIJEVI PANEL │              3D VIEWPORT                 │ INSPEKTOR   │
│A │ 300px        │  (režimi prikaza, rez po etaži, legenda) │ 340px       │
│I │ modul        │                                          │ + ASISTENT  │
│L │              ├──────────────────────────────────────────┤             │
│  │              │ TIMELINE 24h + TELEMETRIJA 176px         │             │
└──┴──────────────┴──────────────────────────────────────────┴─────────────┘
```
- Radijus 2 px. Paneli: 1 px linija, bez sjenki. Uglovi viewporta: tehnički "crop marks".
- Gustina: redovi 28 px, razmak 8/12/16 px.

### 4.4 Režimi 3D prikaza
| Režim | Opis |
|---|---|
| Puni prikaz | realni materijali fasade |
| Rendgen | omotač 6–10 % neprozirnosti + tanke ivice; instalacija svijetli |
| Presjek | rez po visini (slider) – vidi se sastav zida |
| Instalacija | samo cijevi, radijatori, podstanica; zgrada kao "ghost" linije |
| Termalna mapa | stanovi obojeni po temperaturi zraka |
| Toplotni gubici | fasada obojena po toplotnom fluksu q = U·ΔT (W/m²) |

Izolacija etaže: odabrana etaža puna, ostale 4 % neprozirnosti.

### 4.5 Animacija
- UI: Framer Motion, 160–220 ms, `easeOut`, bez "bounce".
- 3D: neprozirnost se interpolira (λ ≈ 6/s); kamera `CameraControls` sa glatkim prelazom.
- **Tok vode**: shader na spojenoj geometriji cijevi. Svaki vrh nosi τ = vrijeme putovanja od izvora
  (τ = ∫ ds / v). Puls se crta kao `fract(τ·f − t)`; zbog toga puls prirodno usporava kada se protok
  grana i smanji, i ubrzava u vertikalama. Brzina animacije je realna brzina × faktor prikaza.
  Boja: porodica boja (polaz/povrat) × temperatura; u termalnom režimu čista temperaturna skala. Bloom samo na pulsevima.

## 5. 3D scena – geometrija (proceduralna)

- Tlocrt 24.0 × 12.0 m, etaža 3.0 m, podrum −2.6 m, 5 etaža (P+4), ravni krov sa atikom i izlazom stubišta.
- Stubište u sredini (x ∈ [−1.6, 1.6]); po 4 stana na etaži (JZ, SZ, JI, SI) ≈ 62 m².
- Stan: dnevni boravak (2 prozora + balkon na jugu), spavaća soba, kuhinja, kupatilo.
- 4 radijatora po stanu (2 boravak, 1 spavaća, 1 kuhinja) = 80 radijatora.
- Dvocijevni sistem: podstanica u podrumu → razvod u podrumu → 4 para vertikala (A–D) → etažni razvod uz vanjski zid → radijatori.
- Zidovi su slojevi: unutrašnji malter, nosivi zid, **izolacija (debljina iz editora, u stvarnoj razmjeri)**, fasadni malter.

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

### 6.5 Kriva grijanja (vremenska kompenzacija)
T_polaz = T_zad + pomak + nagib·(T_zad − T_e)^(1/1.3)·k,  ograničeno na [T_min, T_max].
Nagib i pomak su korisnički parametri; prikaz krive u grafu + radna tačka.
Režimi: **konstantni polaz** vs **kompenzacija** – poređenje dnevne energije, povrata, sati pregrijavanja.

### 6.6 Godišnja potreba i ekonomija
- Stepen-dani Sarajevo (20/12): HDD ≈ 2 950 K·d (`DEMO`, ažurirati iz meteo podataka).
- Q_god = (H_T + H_V)·HDD·24/1000 − dobici·sezona  [kWh]
- Cijena energije, investicija, jednostavni povrat, CO₂ (faktor za daljinsko grijanje, `DEMO`).
- Napomena o obračunu po m² (Toplane Sarajevo): ušteda energije ne mora direktno smanjiti račun.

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
