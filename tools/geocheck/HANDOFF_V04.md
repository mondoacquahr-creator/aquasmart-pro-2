# AquaSmart GeoCheck V0.4 — integracija u Projektant (11. 12. 2026.)

## Status DGU-a (11. 12. 2026., 08:20)
Host je dopušten (hvala). `capabilities` i `schema` dohvaćeni izravno, sirovi XML spremljen u `live/`.
**`GetFeature` ne radi na strani DGU-a**: svaki upit (službeni bbox primjer, `resultType=hits`, `cp:CadastralZoning`) vraća HTTP 400
`NoApplicableCode: ORA-01000: maximum open cursors exceeded` — greška njihove Oracle baze, ne našeg upita. Ponovljeno 5× kroz ~2 min.
Sljedeći pokušaj: kasnije danas; ako potraje, prijaviti DGU-u (podaci za prijavu u `live/`).

## Što je napravljeno
- Grana `feature/geocheck` (iznad `projektant-mvp`), **samo lokalno**, bez pusha i bez deploya.
- Paket V0.3 obnovljen u `tools/geocheck/`. Izvorni testovi: **16/16 Node, 9/9 Python, 17/17 Chromium = 42/42**.
  - Dodan `tools/geocheck/package.json` (`"type": "commonjs"`), jer je repozitorij ES modul.
  - Testovi preglednika čitaju `CHROMIUM_PATH` umjesto fiksnog `/usr/bin/chromium` (handoff je tražio prilagodbu puta).
- Engine prenesen u TypeScript: `src/app/designer/geocheck/`
  - `geometry.ts`: površina, validacija, smještaj; **novo: rupe i multipoligoni** (bazen mora biti u jednom dijelu, izvan svih rupa, razmak i do ruba rupe).
  - `model.ts`: `ParcelIdentity`, `GeometrySnapshot` (`verified: false` uvijek), `PoolPlacement` (vanjski tlocrt), `EvidenceItem` s **otiskom** identiteta+geometrije+smještaja; statusi `UNKNOWN / REVIEW_REQUIRED / POTENTIAL_CONFLICT / DOCUMENTED_REVIEW`; nikad „dopušteno“.
  - `local_rules.json` je **jedini izvor** kandidata odredbi (uvozi se iz `tools/geocheck`, nema kopije).
- Korak **„Čestica“** u Projektantu (isti `Project`, polje `geocheck`): identitet s k.o., uvoz GeoJSON-a (Polygon/MultiPolygon s rupama, EPSG:3765), vanjski tlocrt, skica s pomicanjem, rezultat, kandidat Kastav, ručni odmak, 8 stavki evidencije.
- Testovi Projektanta + GeoCheck: **61/61** (vitest). Build prolazi. Provjereno u pregledniku na 360 px.

## DGU WFS — što je potvrđeno (sirovi XML u `live/`, 11. 12. 2026.)
- GetCapabilities: WFS 2.0.0, GeoServer, pružatelj DGU, bez naknade i ograničenja pristupa.
- Namespace `cp = http://inspire.ec.europa.eu/schemas/cp/4.0`; tipovi `cp:CadastralParcel` i `cp:CadastralZoning` („Katastarska općina“), DefaultCRS `urn:ogc:def:crs:EPSG::3765`, bez OtherCRS.
- GetFeature: `resultType` results/hits; izlazni formati uključuju GML 3.2 i **application/json**; `CountDefault 1000`; `ImplementsResultPaging TRUE`.
- Filtri: `PropertyIsEqualTo`, `PropertyIsLike`, `ResourceId`, prostorni `BBOX/Intersects/Within…`. Nema pohranjenih upita.
- DescribeFeatureType: samo `xsd:include` službene sheme `https://inspire.ec.europa.eu/schemas/cp/4.0/CadastralParcels.xsd`, bez lokalnih polja.
- **GetFeature (službeni bbox primjer) nije dohvaćen**: WebFetch `client_error`, iz ljuske 403 (host nije dopušten). Format `nationalCadastralReference`, osni redoslijed u odgovoru i veza s k.o. **i dalje nisu potvrđeni**.

## Odluke i razlozi
- Engine u TS-u, a ne `engine.js` u pregledniku: Projektant je React/TS s vitestom; jedan model projekta.
- Vanjski tlocrt bazena unosi se ručno, ne izvodi iz mjera vode: debljina zida i ruba nisu poznate.
- WFS uvoz XML kandidata ostaje u `tools/geocheck/ui.html` dok ne vidimo stvarni odgovor; u Projektant ide tek uz potvrđenu shemu (inače bismo kodirali pretpostavku).
- Ručni odmak je vezan uz otisak: svaka promjena smještaja ga briše.

## Sljedeći koraci
1. Uz dopušteni host: `python dgu_probe.py bbox …`, zabilježiti stvarne `nationalCadastralReference`, osi, rupe/multipovršine; testirati dvije čestice istog broja u različitim k.o.; zatim filtar `PropertyIsEqualTo` po referenci.
2. Backend proxy (Supabase edge funkcija) s allowlistom, timeoutom, limitom veličine, cacheom — tek nakon koraka 1.
3. ISPU slojevi za Kastav, Punat, Rijeka; pilot 10 stvarnih provjera s projektantom prije javne objave.

- `dgu_probe.py` sada ispisuje DGU-ovu poruku greške (OWS ExceptionReport, siguran parser) umjesto golog HTTP koda; +2 testa (11/11).
