// Vagner Pool – artikli s tehničkim podacima iz službenih izvora Vagner Poola.
// Pravilo: upisano je SAMO ono što piše u izvoru. Što nedostaje, ostaje prazno (undefined/null).
// Cijene su javne cijene bez PDV-a s vagnerpool.com (nisu Mondo Acqua nabavne cijene ni rabat).
// Izvori (provjereno 10. 12. 2026.):
//  [LISSA]   vagnerpool.com/web/download/25148 – tehnički list LISSA (filtracijska površina, protok, pijesak)
//  [FLT-KAT] vagnerpool.com/web/download/24355 – katalog filtera (Triton Neo, Lisboa, Barent: Ø, protok, pijesak)
//  [NISSA-P] vagnerpool.com/web/en/product/filtration-tank-nissa-profi-750-filter-bed-1-0m
//  [FF]      vagnerpool.com/web/download/20377 – tablica Q–H pumpi FreeFlo
//  [WEB]     stranice proizvoda na vagnerpool.com (protok, P1, cijena)
//  [EQ]      src/app/lib/vagnerEquipment.ts – cijene preuzete 22. 10. 2026.
// SKU s prefiksom INT- je privremena interna oznaka: Vagnerova kataloška šifra nije bila u izvoru. Zamijeniti pravom šifrom.
import type { Product } from './catalog';

const V = (sku: string, name: string, category: Product['category'], unit: string, listPrice: number | null, priceVersion: string, specs: Product['specs'], source: string): Product & { source: string } => ({
  sku, name, manufacturer: undefined, supplier: 'Vagner Pool', category, unit, listPrice, discountPct: null, netPrice: null, priceVersion, demo: false, specs, source,
});

export const VAGNER_CATALOG: (Product & { source: string })[] = [
  // Filteri sa SLUŽBENOM filtracijskom površinom
  V('5FL0400', 'Filterska posuda Lissa 400 (bočni 6-putni ventil 1½")', 'filter', 'kom', 543.12, 'vagnerpool.com 2026-10-22', { filterDiameterMm: 400, filterAreaM2: 0.13, maxFlowM3h: 7 }, 'LISSA; cijena EQ'),
  V('5FL0510', 'Filterska posuda Lissa 510 (bočni 6-putni ventil 1½")', 'filter', 'kom', null, '—', { filterDiameterMm: 510, filterAreaM2: 0.20, maxFlowM3h: 10 }, 'LISSA'),
  V('5FL0620', 'Filterska posuda Lissa 620 (bočni 6-putni ventil 1½")', 'filter', 'kom', null, '—', { filterDiameterMm: 620, filterAreaM2: 0.30, maxFlowM3h: 15 }, 'LISSA'),
  V('5FL0680', 'Filterska posuda Lissa 680 (bočni 6-putni ventil 2")', 'filter', 'kom', null, '—', { filterDiameterMm: 680, filterAreaM2: 0.36, maxFlowM3h: 18 }, 'LISSA'),
  V('51BA620', 'Filterska posuda Barent 620 (sloj 1 m)', 'filter', 'kom', 1545.92, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 620, filterAreaM2: 0.30, maxFlowM3h: 15 }, 'FLT-KAT (15 m³/h pri 50 m/h); cijena WEB'),
  V('51BA750', 'Filterska posuda Barent 750 (sloj 1 m)', 'filter', 'kom', 1833.85, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 750, filterAreaM2: 0.44, maxFlowM3h: 21 }, 'FLT-KAT (21 m³/h pri 50 m/h); cijena WEB'),
  V('51BA900', 'Filterska posuda Barent 900 (sloj 1 m)', 'filter', 'kom', 2145.60, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 900, filterAreaM2: 0.64, maxFlowM3h: 30 }, 'FLT-KAT (30 m³/h pri 50 m/h); cijena WEB'),
  V('INT-VAGNER-NISSA-PROFI-750', 'Filterska posuda Nissa Profi 750 (sloj 1 m)', 'filter', 'kom', 1873.55, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 750, filterAreaM2: 0.87 }, 'NISSA-P (0,87 m², 26–34 m³/h pri 30–40 m/h)'),
  // Filteri samo s Ø i nazivnim protokom (površina nije u izvoru → idealizirana i označena)
  V('511355480N', 'Filterska posuda Triton Neo TR40 Top', 'filter', 'kom', 819.57, 'vagnerpool.com 2026-10-22', { filterDiameterMm: 480, maxFlowM3h: 8.5 }, 'FLT-KAT; cijena EQ'),
  V('511355610N', 'Filterska posuda Triton Neo TR60 Top', 'filter', 'kom', 877.74, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 610, maxFlowM3h: 14 }, 'FLT-KAT; cijena WEB'),
  V('511355762N', 'Filterska posuda Triton Neo TR100 Top', 'filter', 'kom', 1154.54, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 762, maxFlowM3h: 22 }, 'FLT-KAT; cijena WEB'),
  V('511356964N', 'Filterska posuda Triton Neo TR140 Side', 'filter', 'kom', 1864.66, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 914, maxFlowM3h: 32 }, 'FLT-KAT; cijena WEB'),
  V('5FV600V', 'Filterska posuda Lisboa 600 (6-putni ventil)', 'filter', 'kom', 640.62, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 600, maxFlowM3h: 14 }, 'FLT-KAT (50 m/h); cijena WEB'),
  V('5FV650V', 'Filterska posuda Lisboa 650 (6-putni ventil)', 'filter', 'kom', 690.18, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 650, maxFlowM3h: 15 }, 'FLT-KAT (50 m/h); cijena WEB'),
  V('5FV750V', 'Filterska posuda Lisboa 750 (6-putni ventil)', 'filter', 'kom', 896.99, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 750, maxFlowM3h: 21 }, 'FLT-KAT (50 m/h); cijena WEB'),
  V('5FV900V', 'Filterska posuda Lisboa 900 (6-putni ventil)', 'filter', 'kom', 1238.78, 'vagnerpool.com 2026-12-10', { filterDiameterMm: 900, maxFlowM3h: 30 }, 'FLT-KAT (50 m/h); cijena WEB'),

  // Pumpe FreeFlo – krivulja Q–H iz tablice proizvođača [FF]. Za 57FF004 nije jasno kojem stupcu pripada zadnja vrijednost:
  // upisane su samo točke 4–10 m redom, a pumpa je označena kao nepotvrđena krivulja (vidi curveConfirmed).
  V('57FF004', 'Filtracijska pumpa FreeFlo 4 (P1 0,25 kW, 230 V)', 'pumpa', 'kom', 261.44, 'vagnerpool.com 2026-10-22', { inputKw: 0.25, phases: 1, curve: [{ h: 4, q: 10.5 }, { h: 6, q: 8.5 }, { h: 8, q: 7.0 }, { h: 10, q: 4.0 }] }, 'FF (raspored stupaca nesiguran); cijena EQ'),
  V('57FF006', 'Filtracijska pumpa FreeFlo 6 (P1 0,375 kW, 230 V)', 'pumpa', 'kom', null, '—', { inputKw: 0.375, phases: 1, curve: [{ h: 4, q: 12.5 }, { h: 6, q: 11.0 }, { h: 8, q: 9.0 }, { h: 10, q: 6.0 }, { h: 12, q: 2.5 }] }, 'FF'),
  V('57FF009', 'Filtracijska pumpa FreeFlo 9 (P1 0,55 kW, 230 V)', 'pumpa', 'kom', null, '—', { inputKw: 0.55, phases: 1, curve: [{ h: 4, q: 15.0 }, { h: 6, q: 12.5 }, { h: 8, q: 10.5 }, { h: 10, q: 9.0 }, { h: 12, q: 6.0 }] }, 'FF'),
  V('57FF012', 'Filtracijska pumpa FreeFlo 12 (P1 0,75 kW, 230 V)', 'pumpa', 'kom', null, '—', { inputKw: 0.75, phases: 1, curve: [{ h: 4, q: 17.0 }, { h: 6, q: 15.5 }, { h: 8, q: 14.0 }, { h: 10, q: 12.0 }, { h: 12, q: 10.5 }] }, 'FF'),
  // Pumpe bez krivulje u izvoru: samo nazivni protok i P1 → kandidat, ne potvrđen odabir
  V('573SWP011', 'Pumpa s frekv. regulacijom sWP 11 – Rapid X20', 'pumpa', 'kom', 435.0, 'vagnerpool.com 2026-10-22', { inputKw: 0.66, phases: 1, maxFlowM3h: 10.5 }, 'WEB (10,5 m³/h, P1 0,66 kW); cijena EQ'),
  V('573SWP015', 'Pumpa s frekv. regulacijom sWP 15 – Rapid X20', 'pumpa', 'kom', null, '—', { inputKw: 0.8, phases: 1, maxFlowM3h: 14.3 }, 'WEB (14,3 m³/h, P1 0,8 kW)'),
  V('573SWP020', 'Pumpa s frekv. regulacijom sWP 20 – Rapid X20', 'pumpa', 'kom', 765.0, 'vagnerpool.com 2026-12-10', { inputKw: 1.1, phases: 1, maxFlowM3h: 19.5 }, 'WEB (19,5 m³/h, P1 1,1 kW)'),
  V('57VCR022', 'Pumpa s frekv. regulacijom Victor 1,0 kW – Rapid X20', 'pumpa', 'kom', 1459.0, 'vagnerpool.com 2026-12-10', { phases: 1, maxFlowM3h: 27 }, 'WEB (27 m³/h, 1 kW)'),
  V('57VCR027', 'Pumpa s frekv. regulacijom Victor 1,5 kW – Rapid X20', 'pumpa', 'kom', 1619.0, 'vagnerpool.com 2026-12-10', { phases: 1, maxFlowM3h: 31 }, 'WEB (31 m³/h, 1,5 kW)'),

  // Skimer: Vagner navodi PREPORUČENI protok 4–12 m³/h. Engine koristi gornju granicu (12) kao dopušteni protok po skimeru.
  V('INT-VAGNER-SKM-175-BIJELI', 'Skimer 17,5 l za foliju, mjedeni umetci, široko grlo (bijeli)', 'skimer', 'kom', 129.75, 'vagnerpool.com 2026-12-10', { maxFlowM3h: 12 }, 'WEB (preporučeni protok 4–12 m³/h, priključak 63 mm / 2")'),
];
