# AquaSmart GeoCheck V0.2 — predaja Claudeu

## Trenutni rezultat
- Samostalan UI `ui.html`, radi lokalno bez instalacije. `engine.js` je izdvojena geometrijska logika; ugrađena je i u HTML.
- V0.1: identifikacija zahvata, ručni GeoJSON uvoz jednostavnog poligona, smještaj i rotacija bazena, metrički izračun površina i razmaka, ručna evidencija lokalnih uvjeta, izvještaj/ispis, JSON i nacrt zahtjeva.
- V0.2: ograničeni uvoz GML 3.2 Polygon s eksplicitnim EPSG:3765 i odabirom osi; reset geometrije/odmaka/evidencije pri promjeni identiteta; regionalni registar PGŽ u izvorima; dodatni browser testovi. Uvoz nije potvrda podrijetla ili identiteta. GML format je testiran na sintetičkoj datoteci, ne stvarnom DGU odgovoru.
- Git: lokalna grana geocheck-v02; ništa nije poslano na udaljeni repo niti objavljeno. Git bundle u ZIP-u sadrži povijest.

## Blokeri
- DGU WFS GetCapabilities: pokušaj iz radnog okruženja završio DNS NameResolutionError, stoga nema potvrđenog mrežnog dohvata ni sheme odgovora. Dokumentirani servis postoji; ne tvrdimo da je nedostupan svim korisnicima.
- Nema automatskog traženja čestice po broju, provjere svih planova ni stvarne ortofoto podloge. Nema stručne verifikacije lokalnih odredbi. Nema stvarnog repozitorija vizualizatora u ovom zadatku.
- V0.2 podržava samo jednostavne poligone bez rupa, bez multipoligona, ne GML sa srsName na višem elementu; složenije podatke eksplicitno odbija. Mjerenje prema uvezenom poligonu nije pravno mjerodavna međa. Evidencija se briše pri promjeni identiteta i geometrije; izmjene dimenzija/položaja zahtijevaju ponovni stručni pregled ručnih nalaza.
- Samo Chromium desktop motor u mobilnom viewportu, nije stvarni Android/iOS uređaj. PDF je preglednikov ispis; neprovjeren konačni izgled na svim uređajima.

## Odluke
1. Ne unositi univerzalne lokalne odmake. Prvo potvrditi točnu zonu, verziju plana i iznimke.
2. Strogi uvoz umjesto automatskog pogađanja CRS/osi. Ručna potvrda identiteta i izvora; nema automatskog pozitivnog pravnog zaključka.
3. Reset nalaza uz obavijest kod promjene čestice: sprječava prenošenje podataka s drugog projekta.
4. Zasebna razvojna grana bez produkcijskog pristupa. Nacionalni režim samo kandidat, ne dozvola.

## Sljedeći zadatak za Claude
1. Pregledati postojeći repo, koristiti zasebnu granu `feature/geocheck`, povezati projectId s Visualizer/Estimator. Bez deploya u produkciju.
2. Prvo implementirati i testirati stvarni DGU lookup. GetCapabilities → DescribeFeatureType → test stvarnih rezultata po k.o./čestici (jedinstveni identifikator; ne pretpostavljati format). Backend s allowlistom, timeoutom, ograničenjem veličine, XML parserom bez DTD/XXE, kontrolom brzine i cacheom. Dokumentirati odgovore i pogreške. Ako lookup nije podržan, transparentan alternativni workflow; bez izmišljanja rezultata.
3. Za početak Punat, Rijeka i Kastav: slojevi svih primjenjivih planova, registar službenih dokumenata i izmjena, datumi primjene, članci, iznimke, stručna potvrda. Službeni PGŽ registar daje polazište, ne gotov pravni zaključak. Uskladiti s izvornim NN i službenim glasilima.
4. Uvesti provjeru zastarjelosti nalaza nakon izmjene dimenzija ili smještaja, spremanje projekta s revizijama, import/export s validacijom sheme i pravu GIS kartu (HTRS96/TM za mjerenje). Testirati rupe, multipoligone, susjedne čestice i granice zona.
5. Provesti 10 stvarnih provjera uz projektanta prije ikakve javne objave. Korisniku pokazati izvor, datum, stupanj sigurnosti i nepoznanice; nemoj obećavati dozvolu. Povezati s ponudom kao informativni prilog.

## Pokretanje testova
`node tests.js` (16 testova); `python browser_test.py` i `python browser_v02_test.py` (Playwright + Chromium; prilagoditi put instalaciji). Pogledati TEST_RESULTS.txt. README.md opisuje početni V0.1, a ova datoteka ima prednost kod razlika.
