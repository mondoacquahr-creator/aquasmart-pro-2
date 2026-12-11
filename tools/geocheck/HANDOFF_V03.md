# AquaSmart GeoCheck V0.3 — predaja Claudeu (11.12.2026.)

## Rezultat i odluke
Nastavak lokalne grane geocheck-v02 (b9666c1), nova grana geocheck-v03. Produkcija i udaljeni repozitorij nisu mijenjani. Stari HANDOFF.md opisuje V0.2; ovaj dokument ima prednost.

- `ui.html`: samostalni HTML, višestruki WFS kandidati iz uvezene XML datoteke. Odabir traži identičnu nacionalnu referencu koju korisnik provjerava u službenom izvoru. Ne pogađamo format k.o./broj niti potvrđujemo identitet. Podržani samo WFS 2.0 FeatureCollection, INSPIRE CP 3.0/4.0, pojedinačni jednostavni GML poligon iz V0.2; ostali formati nisu verificirani. Ograničenja: do 100 kandidata/2 MB; duplikati i nedostajuće reference odbijaju se. Prikaz može sadržavati samo dio rezultata servera. Nema automatske potvrde izvora ili potpunosti.
- Promjena parametara, položaja, identiteta ili izvora geometrije poništava statuse i datume nalaza, resetira odmak. Bilješke i izvori zadržavaju se samo pri izmjeni projekta na istoj čestici; pri izmjeni čestice/uvozu geometrije brišu se. JSON sadrži brojač revizija i uvijek `verified:false` za geometriju. Ne postoji puna povijest revizija ni ponovni uvoz projekta.
- Kastav: kandidat odredbe iz službenog pročišćenog teksta s datumom i kontekstom; ne primjenjuje se kao automatski odmak. `local_rules.json` je početni strojno čitljivi registar; identična kopija je ugrađena u HTML (pri integraciji koristiti jedan izvor podataka). Nema verificirane baze za cijeli grad, Punat ni Rijeku.
- `dgu_probe.py`: dijagnostički CLI (ne javni backend), fiksni službeni host, bez redirecta, XML validacija s defusedxml, limit 2 MB i ograničen bbox. Timeout po mrežnoj operaciji; za produkciju uvesti ukupni deadline, auth, rate limit, cache, audit, nadzor i testove pravog odgovora. `requirements-probe.txt` sadrži ovisnost. Live test ponovno blokiran DNS-om.
- Prvi test pomicanja nije prošao: redovito ponovno iscrtavanje SVG-a pri promjeni evidencije moglo je izgubiti klik. Uvedeno iscrtavanje samo kod promjene dizajna; regresija sada prolazi na jedan klik. Nije preostala poznata neuspješna offline provjera.

## Pokretanje
- `node tests.js` (16)
- `python -m pip install -r requirements-probe.txt`
- `python -m unittest -v test_dgu_probe.py` (9)
- `python browser_test.py`, `python browser_v02_test.py`, `python browser_v03_test.py` (17 skupnih provjera; Playwright + Chromium, prilagoditi put preglednika).
- U mrežnom razvojnom okruženju: `python dgu_probe.py capabilities --out capabilities.xml`, zatim `python dgu_probe.py schema --out schema.xml`, zatim `python dgu_probe.py bbox --bbox 502195 5012777 502292 5012835 --out parcels.xml`. Ne prepisuje postojeće datoteke. Primjer bbox je službeni dokumentacijski primjer, nije klijentova parcela.

## Prvi zadatak za Claude
1. Preuzmi ZIP, pročitaj ovaj dokument i HANDOFF.md. Otvori stvarni repo vizualizatora na zasebnoj razvojnoj grani; ne deployaj produkciju. Pokreni navedene testove.
2. Iz mrežnog okruženja izvrši tri CLI provjere. Zabilježi stvarni namespace, axis order, CRS, tipove geometrije, identifikatore, filter mogućnosti, paginaciju i greške. Zatim provjeri kako službeno i nedvosmisleno povezati šifru k.o. i broj čestice s nacionalnom referencom; ne nagađaj format. Testiraj barem dvije stvarne čestice iz različitih k.o. s istim brojem. Implementiraj dohvat po identitetu tek nakon potvrde sheme; ako nije podržan, koristi službeni alternativni postupak i jasno označi ručnu potvrdu.
3. GIS karta i planovi: pribavi službene slojeve ISPU, potvrdi plan/zonu/izmjene, uvedi rupe i multipoligone, razliku katastarske i građevne čestice. Prvo Kastav, Punat, Rijeka. Svaki uvjet s člankom, verzijom, opsegom i stručnom verifikacijom; ne pretvaraj kandidate u automatske zaključke.
4. Zajednički projectId s Visualizer/Estimator; geometrija i uvjeti moraju ostati povezani s revizijom projekta. Izvezenu shemu 0.3 tretiraj kao radni format, migriraj uz testove. Testiraj stvarni Android/iOS, najmanje 10 stvarnih provjera uz projektanta. Nema javne objave dok se ne validira.
