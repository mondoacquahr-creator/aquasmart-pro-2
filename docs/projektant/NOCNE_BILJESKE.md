# Noćne bilješke — Projektant PRO (10./11. 12. 2026.)

## ❓ Pitanja za tebe (ništa od ovoga nije blokiralo rad)

1. **Funkcija vizualizatora na Supabaseu (FP bazeni, PR #43):** smijem li je ažurirati? Bez toga generiranje slike FP bazena ne radi. Promjena samo dodaje FP i ne dira betonski ni katalog.
2. **Push na GitHub:** svaki push u granu s otvorenim PR-om pokreće Netlify pregled i troši kredite. Zato sam noćas sve commitao **samo lokalno** (2 nova commita u grani `projektant-mvp`). Kad kažeš, pushat ću jednom.
3. **Vagner cijene:** u katalog su ušle javne cijene bez PDV-a s vagnerpool.com. Imaš li partnerski rabat ili neto cjenik? Unosi se kao CSV (stupci `rabat` ili `neto`).
4. **FP bazeni:** proizvođač, visina stijenke i tvornički obujam nisu nigdje na stranici. Od koga ih nabavljaš?

## ✅ Gotovo noćas (sve testirano, 30/30 testova, build prolazi)

| Korak | Što | Commit |
|---|---|---|
| 1 | Vagner katalog s podacima iz službenih tehničkih listova: 16 filtera, 9 pumpi, skimer. Prazno ostaje prazno. | `f296e36` |
| 2 | Odabir pumpe po krivulji Q–H (interpolacija), rangiranje po P1 i cijeni; filter po površini **i** nazivnom protoku; alternativa | `f296e36` |
| 3 | Kalibracija ravnine tla (homografija, reziduali na kontrolnim točkama); procjena udaljenosti bazen → strojarnica u koraku „Trase“ | `230f77e` |
| 4 | Ove bilješke | (ovaj commit) |

Primjer 8 × 4 × 1,5 m, trase 8/12 m, gubitak filtera 5 m: filter **Lissa 680** (0,36 m² prema tehničkom listu, 18 m³/h), pumpa **FreeFlo 9** (13 m³/h pri 5,6 m, potvrđeno krivuljom), alternativa FreeFlo 12, 2 skimera.

## ⚠️ Što nije gotovo / slabe točke

- **Krivulje pumpi postoje samo za FreeFlo.** Bettar, sWP, Victor i ostale imaju samo nazivni protok, pa su „kandidat bez krivulje“. Tehnički list Bettara nisam otvorio (taj dohvat je prekinut).
- **FreeFlo 4:** u izvornoj tablici nije jasno kojem stupcu pripada zadnja vrijednost. Upisane su samo točke 4–10 m redom; provjeriti u PDF-u.
- **Napor ne uključuje lokalne gubitke** (koljena, ventili, mlaznice). Odabrana pumpa ima malu rezervu (13 naspram 12 m³/h), pa to može biti premalo. Pravilo za rezervu nisam izmislio.
- **Mlaznice:** u Vagnerovim izvorima koje sam otvorio nema protoka po mlaznici, pa se njihov broj i dalje računa tipskom procjenom.
- **EN 16713** je plaćena norma i njezine vrijednosti nisu javno dostupne. Pravila T = 4 h i v = 35 m/h i dalje su pretpostavke.
- Šifre `INT-…` (Nissa Profi 750, skimer 17,5 l) su privremene jer prava Vagnerova šifra nije bila u izvoru.

## 🧭 Odluke koje sam donio sam (i zašto)

- **Skimeri = veći od dva broja (po protoku i po površini):** specifikacija traži oba kriterija; Vagner daje samo preporučeni raspon 4–12 m³/h, pa uzimam gornju granicu kao dopušteni protok.
- **Rangiranje filtera:** stvarni katalog prije DEMO, potvrđena površina prije idealizirane, zatim najmanja dostatna površina, zatim cijena. Sigurnost i provjerljivost idu prije cijene, kako traži specifikacija.
- **Udaljenost s fotografije se samo prikazuje i ne upisuje se u trase:** fotografija nije mjerni instrument, a kalibracija iz 4 kuta nema kontrolnu točku.
- **Bez pusha:** tvoja uputa „radi ovdje, Netlify samo za deploy“.

## ☕ Gdje početi ujutro (5 minuta)

1. Odgovori na pitanja 1 i 2 gore.
2. Lokalno: `npm test` → 30 zelenih; `npm run dev` → `/?stranica=vizualizator&projektant=1`, korak 6 „Rezultat“ → kartica „Pumpa i filter“.
3. Sljedeći korak (prijedlog): pošalji mi Vagner CSV cjenik s tvojim rabatom ili PDF Bettar/sWP krivulja, pa da pumpe s frekventnom regulacijom dobiju potvrđen odabir.
