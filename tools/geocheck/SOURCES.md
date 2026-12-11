# Registar službenih izvora — pregledano 10.12.2026.

- DGU, registar NIPP: https://registri.nipp.hr/izvori/248 — INSPIRE katastarske čestice i općine.
- DGU otvoreni podaci: https://dgu.hr/proizvodi-i-usluge/otvoreni-podaci/6596
- DGU metapodaci i službeni primjer: https://catalog.uredjenazemlja.hr/katalogpodataka/katastarskeesticeikatastarskeopinewfsinspire — CP:CadastralParcel, CP:CadastralZoning; EPSG:3765; nacionalni obuhvat. Dokumentacija javnog pristupa, ne live test.
- GetCapabilities: https://api.uredjenazemlja.hr/services/inspire/cp/wfs?SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0
- Službeni bbox primjer: https://api.uredjenazemlja.hr/services/inspire/cp/wfs?SERVICE=WFS&version=2.0.0&request=GetFeature&TYPENAMES=cp:CadastralParcel&bbox=502195,5012777,502292,5012835
- DGU Geoportal: https://geoportal.dgu.hr/ ; Uređena zemlja: https://oss.uredjenazemlja.hr/
- ISPU: https://ispu.mgipu.hr/ ; interoperabilnost: https://mpgi.gov.hr/eu-sufinanciranja/projekt-informacijski-sustav-prostornoga-uredjenja-ispu-i-njegovi-moduli/sto-je-informacijski-sustav-prostornoga-uredjenja-ispu/geoportal-ispu-i-interoperabilnost/8417 — dokumentirana dostupnost WMS/WFS, stvarne slojeve tek treba provjeriti.
- Punat, planovi na snazi: https://www.punat.hr/hr/pplaniranje/planovi-na-snazi — početna službena zbirka, ne tvrdnja o sadržaju pojedinog pravila.
- Rijeka, prostorni planovi: https://www.rijeka.hr/teme-za-gradane/stanovanje-i-gradnja/urbanisticko-planiranje/prostorni-planovi/ — početna zbirka.
- Zakon o prostornom uređenju NN 155/2025: https://narodne-novine.nn.hr/clanci/sluzbeni/2025_12_155_2315.html — čl. 37: elektronička lokacijska informacija; ako nije donesen plan nove generacije, izdavanje na zahtjev u 15 dana; najviše pet čestica; ne daje pravo na zahvat niti izradu projekata.
- Zakon o gradnji NN 155/2025: https://narodne-novine.nn.hr/clanci/sluzbeni/2025_12_155_2316.html — provjeriti aktualnu primjenu i prijelazne odredbe.
- Pravilnik NN 112/2017: https://narodne-novine.nn.hr/clanci/sluzbeni/2017_11_112_2625.html ; izmjena NN 155/2023: https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_155_2378.html — obavezno provjeriti sve izmjene i aktualnu primjenjivost. Čl. 4 t. 1 c: ukopani bazen do 100 m² kao kandidat režima bez građevinske dozvole uz glavni projekt; usklađenost s prostornim planom ostaje potrebna.
- Mišljenje Ministarstva: https://mpgi.gov.hr/pristup-informacijama-16/zakoni-i-ostali-propisi/upute-objasnjenja-i-misljenja-3987/zakon-o-gradnji/pravilnik-o-jednostavnim-i-drugim-gradevinama-i-radovima/18573?big=0 — pojašnjenje gore navedenog režima.

Ovo je registar izvora, ne iscrpna pravna analiza. Za produkciju provjeriti svaku verziju i točnu primjenjivost; ne automatski prenositi lokalne odredbe na druge JLS.

## Dopuna V0.2
- PGŽ registar prostornih planova: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova/Registar_prostornih_planova_detalji
- Zakon o gradnji NN 155/2025, čl. 157: prijelazno zadržava pravilnik o jednostavnim građevinama do stupanja na snagu odgovarajućeg novog pravilnika. Prije produkcije ponovno provjeriti važenje. https://narodne-novine.nn.hr/clanci/sluzbeni/2025_12_155_2316.html
- DGU servis dokumentiran: https://geoportal.dgu.hr/cms/podaci-i-servisi/ ; live test nije uspio zbog DNS ograničenja okruženja.

## Dopuna V0.3 — 11.12.2026.
- Kastav: https://kastav.hr/document/5-prostorni-plan-uredenja-grada-kastva-procisceni-tekst-odredbi-za-provedbu-i-procisceni-graficki-dio-pdf/ — službeni pročišćeni tekst, SN Grada Kastva 3/2026 (12.3.2026.), čl. 27. st. 1. t. 8., str. 16. Odredba od 3 m za otvorene bazene uz slobodnostojeće obiteljske građevine uključuje i granicu uz prometnicu/javnu površinu. Ne primjenjivati automatski bez potvrde zone, plana užeg područja, tipa građevine, stvarne građevne čestice i aktualnog važenja. Sadržaj u `local_rules.json` je kandidat, nije stručna verifikacija.
- Rijeka: https://www.rijeka.hr/teme-za-gradane/stanovanje-i-gradnja/urbanisticko-planiranje/prostorni-planovi/ — službeni pregled PPU, GUP i provedbenih planova.
- Punat: https://punat.hr/index.php/hr/pplaniranje/planovi-na-snazi — službeni pregled PPU i UPU.
- DGU javni INSPIRE WFS: https://catalog.uredjenazemlja.hr/katalogpodataka/katastarskeesticeikatastarskeopinewfsinspire — dokumentirani javni servis. Zasebni DKP WFS katalog https://catalog.uredjenazemlja.hr/katalogpodataka/digitalnikatastarskiplanwfs navodi ograničenja pristupa i uvjete autorizacije za WMS; ne koristiti kao pretpostavljeno javnu zamjenu.
- Live GetCapabilities 11.12.: DNS greška i u lokalnom CLI-ju; web pristup također nije vratio XML. Nema potvrđene sheme stvarnog odgovora.

## Dopuna V0.5 — 11.12.2026.: svih 36 JLS u PGŽ

Status: candidate = pronađen odmak/površina; allowed-no-setback = bazen dopušten, odmak nije pronađen; partial = samo opća pravila za pomoćne građevine; not-found = u pregledanim tekstovima nema pravila za bazen. Ništa se ne primjenjuje automatski; konačni odgovor daje lokacijska informacija.

- Bakar — not-found: https://www.bakar.hr/
- Baška — allowed-no-setback: http://www.baska.hr/wp-content/uploads/2018/06/Zaklju%C4%8Dak-Pro%C4%8Di%C5%A1%C4%87eni-tekst-Odredbi-za-provedbu-PPUO-Ba%C5%A1ka.pdf
- Brod Moravice — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Cres — not-found: https://www.cres.hr/
- Crikvenica — allowed-no-setback: https://www.crikvenica.hr/wp-content/uploads/2020/10/Prostorni-plan-uredenja-procisceni-tekst.pdf
- Delnice — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Dobrinj — not-found: https://www.dobrinj.hr/Dokumenti/prostorni_plan_uredenja_opcina_dobrinj.pdf
- Fužine — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Jelenje — not-found: https://zavod.pgz.hr/sn_jls/Jelenje/2023_58_1586_donosenje.pdf
- Kastav — candidate, odmak 3 m, najviše 100 m²: https://kastav.hr/wp-content/uploads/2026/03/5.-Prostorni-plan-uredenja-Grada-Kastva-Procisceni-tekst-odredbi-za-provedbu-i-procisceni-graficki-dio.pdf
- Klana — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Kostrena — not-found: https://zavod.pgz.hr/sn_jls/Kostrena/2025_03_1825_donosenje.pdf
- Kraljevica — not-found: https://www.kraljevica.hr/
- Krk — not-found: https://www.sn.pgz.hr/default.asp?Link=odluke&id=42441
- Lokve — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Lopar — partial: https://www.sn.pgz.hr/default.asp?Link=odluke&id=23998
- Lovran — candidate, odmak 1 m: https://zavod.pgz.hr/sn_jls/Lovran/2020_12_1431_donosenje.pdf
- Mali Lošinj — not-found: https://www.mali-losinj.hr/
- Malinska-Dubašnica — candidate, odmak 2 m: http://www.sn.pgz.hr/default.asp?Link=odluke&id=46361
- Matulji — partial: http://www.sn.pgz.hr/default.asp?Link=odluke&id=15271
- Mošćenička Draga — candidate, odmak 1 m, najviše 100 m²: https://moscenicka-draga.hr/wp-content/uploads/docs-web/2021-08%20PPUO%20MD_Odredbe.pdf
- Mrkopalj — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Novi Vinodolski — candidate, odmak 0 m: https://novi-vinodolski.hr/wp-content/uploads/2025/05/Odluka_u_PDF_formatu-3.pdf
- Omišalj — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Opatija — not-found: https://www.opatija.hr/
- Punat — candidate, najviše 100 m²: http://www.sn.pgz.hr/default.asp?Link=odluke&id=41087
- Rab — not-found: https://www.rab.hr/
- Ravna Gora — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Rijeka — not-found: https://www.rijeka.hr/teme-za-gradane/stanovanje-i-gradnja/urbanisticko-planiranje/prostorni-planovi/
- Skrad — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Vinodolska općina — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Viškovo — allowed-no-setback: https://opcina-viskovo.hr/sites/default/files/files/procisceni_tekst_odredbi_za_provedbu_ppuo.pdf
- Vrbnik — not-found: http://www.opcina-vrbnik.hr/wp-content/uploads/2021/03/PPUO-VRBNIK_PROCISCENI-ELABORAT-2.pdf
- Vrbovsko — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Čabar — not-found: https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova
- Čavle — candidate, odmak 1.5 m: https://zavod.pgz.hr/sn_jls/Cavle/2024_08_1611_donosenje.pdf
