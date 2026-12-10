import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES, pvcInnerDiameterMm } from './rules';
import { computeDesign } from './design';
import { priceBom, salePrice } from './pricing';
import { newProject, newRoute, internalCsv } from './project';
import { DEMO_CATALOG, importCsv, mergeCatalog, purchasePrice, parseNum } from '../catalog/catalog';
import type { Project } from './types';

const base = (): Project => {
  const p = newProject();
  p.geometry = { ...p.geometry, length: 8, width: 4, avgWaterDepth: 1.5 };
  p.routes = [newRoute('suction', 'Usis 1'), newRoute('suction', 'Usis 2'), newRoute('return', 'Povrat 1'), newRoute('return', 'Povrat 2')];
  p.routes[0].segments[0].lengthM = 8; p.routes[1].segments[0].lengthM = 11;
  p.routes[2].segments[0].lengthM = 9; p.routes[3].segments[0].lengthM = 13;
  return p;
};

describe('Scenarij 1: pravokutni skimerski bazen 8 × 4 × 1,5 m', () => {
  const d = computeDesign(base(), DEMO_CATALOG, DEFAULT_RULES);
  it('volumen 48 m³ i protok 12 m³/h', () => {
    expect(d.volume.value).toBe(48);
    expect(d.flow?.value).toBe(12);
  });
  it('A_min ≈ 0,343 m², D_min ≈ 661 mm', () => {
    expect(d.filterArea?.value).toBeCloseTo(0.343, 3);
    expect(d.filterDiameter?.value).toBe(661);
  });
  it('Ø650 ne zadovoljava, prvi kandidat je Ø700 i označen je kao idealiziran', () => {
    expect(d.filter?.product.specs.filterDiameterMm).toBe(700);
    expect(d.filter?.areaConfirmed).toBe(false);
    expect(d.warnings.some((w) => w.code === 'F-IDEAL')).toBe(true);
  });
  it('pumpa nije potvrđena bez krivulje', () => {
    expect(d.warnings.some((w) => w.code === 'PMP')).toBe(true);
  });
});

describe('Scenarij 2: promjena trase mijenja BOM i gubitke, ne volumen', () => {
  it('dulja trasa → više cijevi i veći gubitak, isti volumen', () => {
    const a = base(); const b = base();
    b.routes[2].segments[0].lengthM = 20; b.routes[3].segments[0].lengthM = 24;
    const da = computeDesign(a, DEMO_CATALOG, DEFAULT_RULES), db = computeDesign(b, DEMO_CATALOG, DEFAULT_RULES);
    expect(db.volume.value).toBe(da.volume.value);
    const ret = (x: typeof da) => x.bom.filter((l) => l.key.startsWith('pipe-return')).reduce((s, l) => s + (l.qty ?? 0), 0);
    expect(ret(db)).toBeGreaterThan(ret(da));
    expect(db.headLoss.returnM!).toBeGreaterThan(da.headLoss.returnM!);
  });
  it('nedostajuća duljina daje upozorenje i status „nedostaje podatak“', () => {
    const p = base(); p.routes[0].segments[0].lengthM = null;
    const d = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES);
    expect(d.warnings.some((w) => w.code === 'RT-MISS')).toBe(true);
    expect(d.bom.find((l) => l.key.startsWith('pipe-suction'))?.qtyStatus).toBe('nedostaje podatak');
  });
});

describe('Scenarij 3: zajednički rov 10 m s dvije cijevi po 10 m', () => {
  it('10 m rova i 20 m cijevi prije rezerve', () => {
    const p = base();
    p.trenches = [{ id: 't1', label: 'Rov A', lengthM: 10 }];
    p.routes = [newRoute('suction', 'Usis'), newRoute('return', 'Povrat')];
    p.routes.forEach((r) => { r.segments[0].lengthM = 10; r.segments[0].trenchId = 't1'; r.odMm = 63; });
    const d = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES);
    expect(d.bom.find((l) => l.key === 'trench-t1')?.qty).toBe(10);
    const pipeLen = d.routes.reduce((s, r) => s + (r.lengthM ?? 0), 0);
    expect(pipeLen).toBe(20);
  });
});

describe('Scenarij 4: gotova školjka koristi tvornički obujam', () => {
  it('tvornički obujam ima prednost; nepotvrđen se označava', () => {
    const p = base();
    p.geometry = { ...p.geometry, kind: 'shell', factoryVolumeM3: 30, factoryVolumeConfirmed: false };
    const d = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES);
    expect(d.volume.value).toBe(30);
    expect(d.volume.source).toBe('tvornički');
    expect(d.warnings.some((w) => w.code === 'V-UNC')).toBe(true);
  });
});

describe('Scenarij 5: nedostaje cijena', () => {
  it('DEMO katalog nema cijena → nepotpuno, bez lažnog iznosa', () => {
    const p = base();
    const d = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES);
    const t = priceBom(d.bom, DEMO_CATALOG, p.pricing);
    expect(t.complete).toBe(false);
    expect(t.missingPrices).toBeGreaterThan(0);
    expect(t.saleKnown).toBe(0);
  });
});

describe('Scenarij 6: nabava, markup, marža, PDV', () => {
  it('100 € + markup 40 % = 140 €; marža 40 % = 166,67 €', () => {
    expect(salePrice(100, { mode: 'markup', markupPct: 40, marginPct: 0 })).toBe(140);
    expect(salePrice(100, { mode: 'margin', markupPct: 0, marginPct: 40 })).toBe(166.67);
  });
  it('marža ≥ 100 % se odbija', () => {
    expect(() => salePrice(100, { mode: 'margin', markupPct: 0, marginPct: 100 })).toThrow();
  });
  it('rabat se ne primjenjuje na neto cijenu', () => {
    const p = { ...DEMO_CATALOG[0], listPrice: 200, discountPct: 50, netPrice: 120 };
    expect(purchasePrice(p)).toBe(120);
    expect(purchasePrice({ ...p, netPrice: null })).toBe(100);
  });
  it('zbrojevi i PDV, CSV = interni izračun', () => {
    const p = base(); p.pricing = { ...p.pricing, mode: 'markup', markupPct: 40, vatPct: 25 };
    const cat = DEMO_CATALOG.map((x) => (x.sku === 'DEMO-SKM' ? { ...x, netPrice: 100 } : x));
    const d = computeDesign(p, cat, DEFAULT_RULES);
    const t = priceBom(d.bom, cat, p.pricing);
    const sk = d.bom.find((l) => l.key === 'skimmer')!.qty!;
    expect(t.saleKnown).toBe(140 * sk);
    expect(t.vat).toBe(Math.round(140 * sk * 25) / 100);
    expect(internalCsv(p, t)).toContain(String(t.gross).replace('.', ','));
  });
});

describe('Scenarij 7: dodavanje i uklanjanje opreme, ručne izmjene', () => {
  it('grijanje i rasvjeta dodaju samo svoje stavke, bez duplikata', () => {
    const p = base();
    const n0 = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).bom.length;
    p.features = ['filtration', 'heatpump', 'lights']; p.lightsCount = 2;
    const d1 = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES);
    expect(d1.bom.length).toBe(n0 + 3);
    expect(new Set(d1.bom.map((l) => l.key)).size).toBe(d1.bom.length);
    p.features = ['filtration']; expect(computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).bom.length).toBe(n0);
  });
  it('ručna izmjena ostaje označena nakon ponovnog izračuna', () => {
    const p = base(); p.overrides = { skimmer: { qty: 3, at: 'x' } };
    const l = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).bom.find((x) => x.key === 'skimmer')!;
    expect(l.qty).toBe(3); expect(l.qtyStatus).toBe('ručno potvrđeno');
  });
  it('povećanje snage ne određuje presjek kabela', () => {
    const p = base(); p.loads[0].inputKw = 2.2; p.loads[0].powerFactor = 0.9;
    const d = computeDesign(p, DEMO_CATALOG, DEFAULT_RULES);
    expect(d.electric.perLoad[0].currentA).toBeCloseTo(10.6, 1);
    expect(d.bom.some((l) => /mm²/.test(l.name))).toBe(false);
  });
});

describe('Scenarij 8: validacija ulaza i sigurnost usisa', () => {
  it('prazno nije nula; negativno je kritično', () => {
    const p = base(); p.geometry.avgWaterDepth = null;
    expect(computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).volume.value).toBeNull();
    p.geometry.avgWaterDepth = -1;
    expect(computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).warnings.some((w) => w.code === 'IN-NEG')).toBe(true);
  });
  it('jedan blokirljiv usis je kritičan', () => {
    const p = base(); p.floorSuctions = 1;
    expect(computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).warnings.find((w) => w.code === 'SUC-1')?.severity).toBe('kritično');
  });
  it('preljevni bazen: nepodržan proračun označen', () => {
    const p = base(); p.geometry.circulation = 'overflow';
    expect(computeDesign(p, DEMO_CATALOG, DEFAULT_RULES).warnings.some((w) => w.code === 'OVF')).toBe(true);
  });
});

describe('PVC i katalog', () => {
  it('ID iz SDR 21: d50 → 45,2 mm; d63 → 57 mm', () => {
    expect(pvcInnerDiameterMm(50)).toBe(45.2);
    expect(pvcInnerDiameterMm(63)).toBe(57);
  });
  it('uvoz CSV-a: valjani redak, greške po retku, prazno ≠ 0', () => {
    const csv = 'sku;naziv;kategorija;jm;kataloska;rabat;neto\nA1;Skimer X;skimer;kom;120,50;10;\nA2;;skimer;kom;;;\nA3;Pumpa;pumpa;kom;abc;;';
    const r = importCsv(csv, 'Vagner Pool');
    expect(r.products).toHaveLength(1);
    expect(purchasePrice(r.products[0])).toBe(108.45);
    expect(r.errors.map((e) => e.row)).toEqual([3, 4]);
    expect(parseNum('')).toBeNull();
    expect(mergeCatalog(DEMO_CATALOG, r.products).find((p) => p.sku === 'A1')?.supplier).toBe('Vagner Pool');
  });
});

import { BASE_CATALOG } from '../catalog/catalog';
import { flowAtHead, selectPumps } from './pump';

describe('Vagner katalog: filter i pumpa', () => {
  it('8 × 4 × 1,5 m: prvi filter s potvrđenom površinom ≥ 0,343 m² i protokom ≥ 12 m³/h je Lissa 680 (0,36 m², 18 m³/h)', () => {
    const d = computeDesign(base(), BASE_CATALOG, DEFAULT_RULES);
    expect(d.filter?.product.sku).toBe('5FL0680');
    expect(d.filter?.areaConfirmed).toBe(true);
    expect(d.filterAlternative?.product.sku).toBeDefined();
  });
  it('interpolacija krivulje: FreeFlo 12 pri 9 m = 13 m³/h; izvan tablice = null', () => {
    const c = BASE_CATALOG.find((p) => p.sku === '57FF012')!.specs.curve!;
    expect(flowAtHead(c, 9)).toBe(13);
    expect(flowAtHead(c, 14)).toBeNull();
  });
  it('Q 12 m³/h pri H 8 m: FreeFlo 12 potvrđen krivuljom; FreeFlo 9 (10,5 m³/h) eliminiran', () => {
    const opts = selectPumps(12, 8, BASE_CATALOG);
    expect(opts[0].product.sku).toBe('57FF012');
    expect(opts[0].status).toBe('radna točka potvrđena krivuljom');
    expect(opts.some((o) => o.product.sku === '57FF009')).toBe(false);
  });
  it('bez napora: pumpa nije potvrđena, samo kandidat', () => {
    const d = computeDesign(base(), BASE_CATALOG, DEFAULT_RULES); // filterLossM = null → napor nepotpun
    expect(d.pumps[0].status).not.toBe('radna točka potvrđena krivuljom');
    expect(d.warnings.find((w) => w.code === 'PMP')).toBeDefined();
  });
  it('s gubitkom filtera napor je potpun i pumpa se bira po radnoj točki', () => {
    const p = base(); p.filterLossM = 5;
    const d = computeDesign(p, BASE_CATALOG, DEFAULT_RULES);
    expect(d.headLoss.complete).toBe(true);
    expect(d.pumps[0].status).toBe('radna točka potvrđena krivuljom');
    expect(d.bom.find((l) => l.key === 'pump')?.sku).toBe(d.pumps[0].product.sku);
  });
  it('skimeri: veći od broja po protoku (12 m³/h/skimer) i po površini', () => {
    const d = computeDesign(base(), BASE_CATALOG, DEFAULT_RULES);
    expect(d.skimmers.qty).toBe(2); // po protoku 1, po površini 32/25 → 2
  });
});

import { homography, project, distance, calibrateFromPool } from './calibration';

describe('Kalibracija ravnine (homografija)', () => {
  // Sintetička perspektiva: poznata homografija svijet→slika, provjeravamo inverz
  const Hw = [0.05, 0.01, 0.2, 0.0, 0.03, 0.3, 0.0, 0.04, 1];
  const toImg = (X: number, Y: number) => { const w = Hw[6] * X + Hw[7] * Y + Hw[8]; return { x: (Hw[0] * X + Hw[1] * Y + Hw[2]) / w, y: (Hw[3] * X + Hw[4] * Y + Hw[5]) / w }; };
  const W = [[0, 0], [8, 0], [8, 4], [0, 4]];
  it('4 para: točna rekonstrukcija i udaljenost 10 m na ravnini', () => {
    const h = homography(W.map(([X, Y]) => ({ img: toImg(X, Y), world: { x: X, y: Y } })))!;
    const p = project(h, toImg(3, 2.5));
    expect(p.x).toBeCloseTo(3, 6); expect(p.y).toBeCloseTo(2.5, 6);
    expect(distance(h, toImg(0, 0), toImg(6, 8))).toBeCloseTo(10, 6);
  });
  it('degenerirane točke → null', () => {
    expect(homography([0, 1, 2, 3].map((i) => ({ img: { x: i * 0.1, y: i * 0.1 }, world: { x: i, y: i } })))).toBeNull();
  });
  it('kalibracija iz bazena: bez kontrolne točke neprovjereno; s dobrom kontrolnom provjereno; s lošom nije', () => {
    const corners = W.map(([X, Y]) => toImg(X, Y));
    expect(calibrateFromPool(corners, 8, 4).verified).toBe(false);
    expect(calibrateFromPool(corners, 8, 4, [{ img: toImg(12, 6), world: { x: 12, y: 6 } }]).verified).toBe(true);
    const bad = calibrateFromPool(corners, 8, 4, [{ img: toImg(12, 6), world: { x: 13, y: 6 } }]);
    expect(bad.verified).toBe(false); expect(bad.maxResidualM).toBeCloseTo(1, 1);
  });
});
