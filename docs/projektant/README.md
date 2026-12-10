# Projektant PRO — razvojna verzija (faza 1, MVP)

Nadogradnja postojećeg vizualizatora (`VisualizerPage`), ne nova aplikacija. AI vizualizacija i ručni način rade kao i prije.
Projektant je treća kartica „Projektant PRO“ i vidljiv je **samo** uz `?projektant=1` (pamti se na uređaju, `?projektant=0` ga skriva).
Ako se grana spoji, produkcija ne vidi ništa novo dok netko ne otvori tu adresu.

## Audit postojećeg sustava (sažetak)

- **Stack:** React 18 + Vite + Tailwind, Netlify (frontend, deploy preview po PR-u), Supabase (auth, `kv_store_381f82bd`, edge funkcije).
- **Vizualizator:** `components/VisualizerPage.tsx` → `AIVisualizer.tsx` (4 koraka: foto → model → 4 kuta → Gemini render preko edge funkcije `aquasmart-viz`) i `components/visualizer` (ručni način).
- **Podaci koje koristimo:** `lib/poolPrices.ts` (cjenik FP/CORAL/COMPACT s mondo-acqua.hr), tema `lib/theme.ts`, logo `public/brand`.
- **Rizici:** nije bilo testova ni test runnera; projekti/katalog nisu imali shemu u bazi; edge funkcija se deploya ručno (MCP), bez CI-ja.

## Arhitektura

```
src/app/designer/
  engine/        čiste, determinističke funkcije (bez UI-a, bez mreže)
    types.ts       domenski model: Project, PoolGeometry, Route/Segment, Trench, ElectricLoad, BomLine, ManualOverride …
    rules.ts       verzionirana pravila (ID, vrijednost, jedinica, izvor, status „pretpostavka“/„potvrđeno“)
    hydraulics.ts  površina, volumen, Q = V/T, A_min, D_min, Darcy–Weisbach + Swamee–Jain
    design.ts      odabir kandidata, trase, napor, elektro, BOM, upozorenja, ručne izmjene
    pricing.ts     nabava → prodaja (markup ILI marža), centi, rezerva, put, PDV
    project.ts     novi projekt, lokalno spremanje nacrta, CSV izvozi
    engine.test.ts testovi po scenarijima 1–8 iz specifikacije
  catalog/
    catalog.ts     Product model, DEMO katalog (bez cijena), uvoz CSV-a s validacijom po retku, spajanje kataloga
  ui/
    DesignerPage.tsx  wizard: Projekt → Teren → Bazen → Trase → Oprema → Rezultat (automatsko spremanje)
    SiteMarker.tsx    fotografija, 4 kuta bazena, strojarnica/struja/odvod/voda, poništi, zum
    offer.ts          ponuda investitoru (samo prodajne cijene) za ispis/PDF
```

Novi dobavljač = CSV uvoz (ili kasnije Supabase tablica). Novo pravilo = zapis u `rules.ts` s ID-om. Nova vrsta bazena = `PoolKind` + grana u `waterVolume`/`design.ts`.

## Što je stvarno implementirano

| Područje | Stanje |
|---|---|
| Foto + oznake (4 kuta, strojarnica, struja, odvod, voda), poništi, zum, uklanjanje EXIF-a | ✅ |
| Betonski (pravokutni/ovalni), poliesterska školjka i FP (16 modela iz cjenika) s ručnim/tvorničkim obujmom | ✅ |
| Volumen, protok, A_min / D_min filtera, odabir prvog kataloškog filtera | ✅ (površina DEMO filtera idealizirana i označena) |
| Trase po segmentima (duljina, vertikala, lomovi, rov), auto promjer po brzini, h_f po grani | ✅ |
| Napor: najnepovoljnija grana usisa + povrata + filter (ne zbraja paralelne grane) | ✅ preliminarno, bez lokalnih gubitaka |
| Pumpa | ⚠️ samo zahtjev Q/H — nema krivulja u katalogu |
| BOM s izvorom i statusom količine, rezerva, šipke, rovovi jednom, kabel/bužir po trasi | ✅ |
| Ručne izmjene (količina, uklanjanje) koje preživljavaju ponovni izračun | ✅ |
| Elektro: potrošači, ukupna snaga, struja (samo uz cos φ), obavezan stručni pregled | ✅ preliminarno |
| Cijene: rabat/neto, markup ili marža, centi, rezerva, put, rad, PDV, nepotpuni zbroj | ✅ |
| Uvoz CSV cjenika s greškama po retku | ✅ (sprema se lokalno) |
| Interni troškovnik CSV, narudžbenica po dobavljaču CSV, ponuda investitoru (ispis/PDF) | ✅ |
| Status projekta; „izdano“ blokirano uz kritična upozorenja ili stavke bez cijene | ✅ |
| Preljevni bazen | ⚠️ odabir postoji, proračun označen kao nepodržan |
| Spremanje u bazu, više korisnika, RBAC | ❌ faza 2 (vidi `supabase-prijedlog.sql`, NIJE primijenjeno) |
| Kalibracija homografijom, 2D tlocrt s kotama, crtanje trasa na tlocrtu | ❌ faza 2 |

## Pokretanje

```bash
npm install
npm test            # vitest, src/app/designer
npm run dev         # http://localhost:5173/?stranica=vizualizator&projektant=1
npm run build
```

Staging: Netlify deploy preview ovog PR-a, ista adresa s `?stranica=vizualizator&projektant=1`.

## Otvorena pitanja i potrebne potvrde

1. **Pravila (`rules.ts`) su pretpostavke:** T = 4 h, v_f = 35 m/h, v_usis ≤ 1,5 m/s, v_povrat ≤ 2,0 m/s, 25 m²/skimer, 10 m²/mlaznica, rezerva 10 %, šipka 6 m, hrapavost PVC-a 0,0015 mm. Potrebna potvrda projektanta i usklađenje s EN 16713.
2. **PVC unutarnji promjer** izveden je iz SDR 21 (PN10). Potvrditi tlačnu klasu koju ugrađujete ili uvesti stvarne ID-ove u katalog.
3. **Lokalni gubici (K-koeficijenti)** nisu uključeni dok nemamo provjeren izvor.
4. **Krivulje pumpi, površine i protoci filtera, protoci skimera/mlaznica** — trebaju tehnički listovi (Vagner Pool i dr.) u CSV-u.
5. **FP bazeni:** dubina i tvornički obujam nisu u cjeniku — potrebni podaci proizvođača.
6. **Predložak strojarnice** (holenderi, T, redukcije) — treba vaš standardni razvod da se ne bi računao „set“.
7. **Elektro** — presjeke i zaštitu potvrđuje električar (HRN HD 60364-7-702).
8. **Interne cijene** su sada samo na uređaju montera; prije spremanja u bazu treba RBAC da investitor nikad ne dobije nabavu.

## Prijedlozi za specifikaciju

- Dodati **standardne predloške strojarnice** (uz bazen / udaljena / ispod razine vode) kao podatke, ne kod.
- Za FP i školjke voditi **katalog modela** (unutarnje mjere, dubina, obujam, otvori) kao zaseban entitet umjesto ručnog unosa.
- Razdvojiti **prodajnu satnicu** i **trošak rada** da bi se dobit mogla prikazati interno.
- Uvesti **ulogu „projektant“** koja jedina može status podići na „pregledao stručnjak“.
