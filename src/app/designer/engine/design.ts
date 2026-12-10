// Glavni proračun: geometrija → hidraulika → odabir kandidata → BOM → elektro → upozorenja.
// Rezultat je u potpunosti određen ulazima (projekt, katalog, pravila). Ručne izmjene se primjenjuju na kraju.
import type { BomLine, Project, Route, Warning, Calc, QtyStatus } from './types';
import type { RuleSet } from './rules';
import { PVC_OD, pvcInnerDiameterMm } from './rules';
import type { Product } from '../catalog/catalog';
import { selectPumps, type PumpOption } from './pump';
import { surfaceArea, waterVolume, designFlow, filterMin, pipeLoss, velocity, r } from './hydraulics';

export interface RouteResult {
  routeId: string; kind: Route['kind']; label: string;
  lengthM: number | null; missingLength: boolean;
  odMm: number | null; idMm: number | null; odAuto: boolean;
  flowM3h: number | null; velocity: number | null; headLossM: number | null;
  bends: number; bendsConfirmed: boolean;
}

export interface FilterCandidate { product: Product; areaM2: number; areaConfirmed: boolean }

export interface DesignResult {
  area: Calc<number | null>;
  volume: ReturnType<typeof waterVolume>;
  flow: Calc<number> | null;
  filterArea: Calc<number> | null;
  filterDiameter: Calc<number> | null;
  filter: FilterCandidate | null;
  filterAlternative: FilterCandidate | null;
  pumps: PumpOption[];
  skimmers: { qty: number; status: QtyStatus; source: string };
  jets: { qty: number; status: QtyStatus; source: string };
  routes: RouteResult[];
  headLoss: { suctionM: number | null; returnM: number | null; filterM: number | null; totalM: number | null; complete: boolean };
  electric: { totalKw: number | null; knownKw: number; missing: number; perLoad: { id: string; label: string; kw: number | null; currentA: number | null; phases: 1 | 3 }[] };
  bom: BomLine[];
  warnings: Warning[];
  ruleVersion: string;
}

const PIPE_KINDS = ['suction', 'return', 'drain'] as const;

export function routeLength(route: Route): { length: number | null; missing: boolean } {
  let sum = 0; let missing = route.segments.length === 0;
  for (const s of route.segments) {
    if (s.lengthM == null || s.lengthM < 0) { missing = true; continue; }
    sum += s.lengthM + Math.max(0, s.verticalM || 0);
  }
  return { length: missing && sum === 0 ? null : r(sum, 2), missing };
}

const pickOd = (Q: number, vmax: number) => {
  for (const od of PVC_OD) if (velocity(Q, pvcInnerDiameterMm(od)) <= vmax) return od;
  return null;
};

export function computeDesign(p: Project, catalog: Product[], rules: RuleSet): DesignResult {
  const W: Warning[] = [];
  const g = p.geometry;
  const area = surfaceArea(g);
  const volume = waterVolume(g);

  // Ulazna validacija: prazno ≠ nula, negativno/nulto odbijeno
  for (const [k, v] of [['Duljina', g.length], ['Širina', g.width], ['Dubina vode', g.avgWaterDepth]] as const) {
    if (v != null && v <= 0) W.push({ code: 'IN-NEG', severity: 'kritično', text: `${k} mora biti veća od nule.` });
    if (v != null && v > 50) W.push({ code: 'IN-EXT', severity: 'upozorenje', text: `${k} ${v} m izgleda nerealno – provjeri unos.` });
  }
  if (volume.value == null) W.push({ code: 'V-MISS', severity: 'kritično', text: 'Volumen nije moguće izračunati: unesi mjere i dubinu vode ili tvornički obujam.' });
  if (g.kind !== 'concrete' && volume.source === 'geometrija') W.push({ code: 'V-GEO', severity: 'upozorenje', text: 'Za gotov bazen volumen je izračunat iz mjera. Unesi tvornički obujam iz kataloga proizvođača.' });
  if (volume.source === 'tvornički' && !volume.confirmed) W.push({ code: 'V-UNC', severity: 'upozorenje', text: 'Tvornički obujam nije označen kao potvrđen (katalog nepotpun).' });
  if (g.circulation === 'overflow') W.push({ code: 'OVF', severity: 'kritično', text: 'Preljevni bazen: proračun balansne posude, kanala i gravitacijskih vodova još nije podržan. Moguća je samo okvirna ponuda uz ručnu potvrdu projektanta.' });

  const V = volume.value;
  const flow = V ? designFlow(V, rules) : null;
  const Q = flow?.value ?? null;
  const fm = Q ? filterMin(Q, rules) : null;

  // Filter: prvi kataloški kandidat čija površina (tehnički list ili idealizirana) zadovoljava A_min
  let filter: FilterCandidate | null = null;
  let filterAlt: FilterCandidate | null = null;
  if (fm && Q) {
    const cands = catalog.filter((x) => x.category === 'filter' && (x.specs.filterAreaM2 || x.specs.filterDiameterMm))
      .map((x) => {
        const confirmed = x.specs.filterAreaM2 != null;
        const a = confirmed ? x.specs.filterAreaM2! : (Math.PI * (x.specs.filterDiameterMm! / 1000) ** 2) / 4;
        return { product: x, areaM2: r(a, 3), areaConfirmed: confirmed };
      })
      .filter((c) => c.areaM2 >= fm.area.value && (c.product.specs.maxFlowM3h == null || c.product.specs.maxFlowM3h >= Q))
      // Rangiranje: stvarni katalog ispred DEMO; potvrđena površina ispred idealizirane; manja dostatna površina; niža cijena
      .sort((a, b) => Number(a.product.demo) - Number(b.product.demo) || Number(b.areaConfirmed) - Number(a.areaConfirmed) || a.areaM2 - b.areaM2 || (a.product.listPrice ?? 1e9) - (b.product.listPrice ?? 1e9));
    filter = cands[0] || null;
    filterAlt = cands.find((c) => c !== filter && !c.product.demo) || null;
    if (filter && filter.product.specs.maxFlowM3h != null) W.push({ code: 'F-FLOW', severity: 'info', text: `Filter ${filter.product.name}: nazivni protok ${filter.product.specs.maxFlowM3h} m³/h ≥ Q ${Q} m³/h (katalog).` });
    if (!filter) W.push({ code: 'F-NONE', severity: 'kritično', text: `U katalogu nema filtera s površinom ≥ ${fm.area.value} m².` });
    else if (!filter.areaConfirmed) W.push({ code: 'F-IDEAL', severity: 'upozorenje', text: `Filter ${filter.product.name}: površina ${filter.areaM2} m² izračunata je iz nominalnog promjera (idealizirano). Provjeri stvarnu površinu, protok ispiranja i priključke u tehničkom listu.` });
  }

  // Skimeri i mlaznice
  const A = area.value ?? (V && g.avgWaterDepth ? V / g.avgWaterDepth : null);
  const pref = (cat: Product['category']) => catalog.find((x) => x.category === cat && !x.demo) || catalog.find((x) => x.category === cat);
  const skProd = pref('skimer');
  const mzProd = pref('mlaznica');
  const countBy = (manual: number | null, prod: Product | undefined, perArea: number, ruleId: string, name: string) => {
    if (manual != null) return { qty: manual, status: 'ručno potvrđeno' as QtyStatus, source: 'ručni unos' };
    if (prod?.specs.maxFlowM3h && Q) {
      // Protok modela i površina vode: uzima se veći broj (specifikacija traži oba kriterija)
      const byFlow = Math.max(1, Math.ceil(Q / prod.specs.maxFlowM3h));
      const byArea = A ? Math.max(1, Math.ceil(A / perArea)) : 0;
      return byFlow >= byArea
        ? { qty: byFlow, status: 'izračunato' as QtyStatus, source: `⌈Q / ${prod.specs.maxFlowM3h} m³/h⌉ (${name}, katalog)${byArea ? `; po površini ${byArea}` : ''}` }
        : { qty: byArea, status: 'tipska procjena' as QtyStatus, source: `po površini ⌈A / ${perArea} m²⌉ = ${byArea} (pravilo ${ruleId}) > po protoku ${byFlow}` };
    }
    if (A) return { qty: Math.max(1, Math.ceil(A / perArea)), status: 'tipska procjena' as QtyStatus, source: `⌈A / ${perArea} m²⌉ (pravilo ${ruleId})` };
    return { qty: 0, status: 'nedostaje podatak' as QtyStatus, source: 'nema površine ni protoka' };
  };
  const skimmers = g.circulation === 'overflow' ? { qty: 0, status: 'izračunato' as QtyStatus, source: 'preljevni bazen nema skimere' }
    : countBy(p.skimmersManual, skProd, rules.skimmerAreaPer.value, rules.skimmerAreaPer.id, 'skimer');
  const jets = countBy(p.jetsManual, mzProd, rules.jetsAreaPer.value, rules.jetsAreaPer.id, 'mlaznica');
  if (skimmers.status === 'tipska procjena' || jets.status === 'tipska procjena') W.push({ code: 'SK-TIP', severity: 'info', text: 'Broj skimera i mlaznica je tipska procjena po površini jer odabrani modeli nemaju dopušteni protok u katalogu. Raspored prilagodi obliku bazena i dominantnom vjetru.' });

  // Sigurnost usisa
  if (p.floorSuctions === 1) W.push({ code: 'SUC-1', severity: 'kritično', text: 'Jedan podni/zidni usis koji se može blokirati nije dopušten bez validiranog rješenja zaštite od zarobljavanja. Ponuda se ne može izdati kao tehnički potvrđena.' });
  if (p.floorSuctions > 1) W.push({ code: 'SUC-N', severity: 'upozorenje', text: 'Više usisa: razmak, protok po usisu i rešetke provjeriti prema validiranim pravilima i katalogu sigurnosnih komponenti.' });

  // Trase
  const nByKind = (k: Route['kind']) => p.routes.filter((x) => x.kind === k).length;
  const routes: RouteResult[] = p.routes.map((rt) => {
    const { length, missing } = routeLength(rt);
    const bends = rt.segments.reduce((s, x) => s + (x.bends || 0), 0);
    const bendsConfirmed = rt.segments.every((x) => x.bendsConfirmed);
    if (missing) W.push({ code: 'RT-MISS', severity: 'upozorenje', text: `Trasa „${rt.label}“: nedostaje duljina segmenta.` });
    const isPipe = (PIPE_KINDS as readonly string[]).includes(rt.kind);
    let flowQ: number | null = null; let od = rt.odMm; let auto = false;
    if (isPipe && Q && (rt.kind === 'suction' || rt.kind === 'return')) {
      flowQ = r(Q / Math.max(1, nByKind(rt.kind)), 2);
      if (od == null) { od = pickOd(flowQ, rt.kind === 'suction' ? rules.maxVelSuction.value : rules.maxVelReturn.value); auto = true; }
    }
    const id = od ? (catalog.find((c) => c.category === 'pvc-cijev' && c.specs.odMm === od)?.specs.idMm ?? pvcInnerDiameterMm(od)) : null;
    let vel: number | null = null; let hl: number | null = null;
    if (flowQ && id) {
      vel = r(velocity(flowQ, id), 2);
      if (length != null) hl = pipeLoss(flowQ, id, length, rules).headLossM;
      const vmax = rt.kind === 'suction' ? rules.maxVelSuction : rules.maxVelReturn;
      if (vel > vmax.value) W.push({ code: 'RT-VEL', severity: 'upozorenje', text: `Trasa „${rt.label}“: brzina ${vel} m/s veća je od ${vmax.value} m/s (pravilo ${vmax.id}).` });
    }
    return { routeId: rt.id, kind: rt.kind, label: rt.label, lengthM: length, missingLength: missing, odMm: od, idMm: id, odAuto: auto, flowM3h: flowQ, velocity: vel, headLossM: hl, bends, bendsConfirmed };
  });
  if (Q && nByKind('suction') === 0) W.push({ code: 'RT-NOSUC', severity: 'upozorenje', text: 'Nema usisne trase: dodaj barem jednu trasu od bazena do strojarnice.' });
  if (Q && nByKind('return') === 0) W.push({ code: 'RT-NORET', severity: 'upozorenje', text: 'Nema povratne trase.' });

  // Napor: paralelne grane se NE zbrajaju – uzima se najnepovoljnija grana usisa i povrata
  const worst = (k: Route['kind']) => {
    const xs = routes.filter((x) => x.kind === k);
    if (!xs.length || xs.some((x) => x.headLossM == null)) return null;
    return Math.max(...xs.map((x) => x.headLossM!));
  };
  const sH = worst('suction'), rH = worst('return');
  const fH = p.filterLossM;
  const complete = sH != null && rH != null && fH != null;
  const headLoss = { suctionM: sH, returnM: rH, filterM: fH, totalM: complete ? r(sH! + rH! + fH!, 2) : null, complete };
  W.push({ code: 'H-LOC', severity: 'info', text: 'Gubitak napora uključuje samo trenje u ravnim cijevima (Darcy–Weisbach). Lokalni gubici (koljena, ventili, mlaznice, grijanje, dezinfekcija) nisu uključeni dok se ne potvrde K-koeficijenti i krivulje opreme.' });
  if (fH == null) W.push({ code: 'H-FLT', severity: 'upozorenje', text: 'Gubitak na filteru nije unesen (iz tehničkog lista): ukupni napor nije potpun.' });
  const pumps = Q ? selectPumps(Q, headLoss.totalM, catalog) : [];
  const pump = pumps[0];
  if (!pump) W.push({ code: 'PMP', severity: 'upozorenje', text: 'Pumpa nije potvrđena: nijedna pumpa u katalogu nema krivulju Q–H koja zadovoljava zahtjev. Prikazan je samo zahtjev (Q i preliminarni napor).' });
  else if (pump.status !== 'radna točka potvrđena krivuljom') W.push({ code: 'PMP', severity: 'upozorenje', text: `Pumpa ${pump.product.name} je kandidat (${pump.status}): ${pump.reason}.` });
  else W.push({ code: 'PMP-OK', severity: 'info', text: `Pumpa ${pump.product.name}: ${pump.reason}. Napor ne uključuje lokalne gubitke – provjeriti s rezervom.` });
  if ((p.plantAboveWaterM ?? 0) > 0) W.push({ code: 'H-LIFT', severity: 'upozorenje', text: `Strojarnica je ${p.plantAboveWaterM} m iznad vode: potrebna samousisna pumpa i provjera uvjeta usisa (NPSH). Visina se ne dodaje automatski u zatvoreni krug.` });

  // Elektro
  const perLoad = p.loads.map((l) => {
    const kw = l.inputKw != null && l.inputKw >= 0 ? l.inputKw : null;
    let I: number | null = null;
    if (kw != null && l.powerFactor && l.powerFactor > 0 && l.powerFactor <= 1) {
      I = l.phases === 3 ? (kw * 1000) / (Math.sqrt(3) * 400 * l.powerFactor) : (kw * 1000) / (230 * l.powerFactor);
      I = r(I, 1);
    }
    return { id: l.id, label: l.label, kw, currentA: I, phases: l.phases };
  });
  const missingKw = perLoad.filter((x) => x.kw == null).length;
  const knownKw = r(perLoad.reduce((s, x) => s + (x.kw ?? 0), 0), 2);
  const electric = { totalKw: missingKw ? null : knownKw, knownKw, missing: missingKw, perLoad };
  if (p.features.includes('heatpump')) W.push({ code: 'E-HP', severity: 'info', text: 'Dizalica topline: upiši ULAZNU električnu snagu iz tehničkog lista, ne toplinsku.' });
  W.push({ code: 'E-PRO', severity: 'upozorenje', text: 'Elektro dio je preliminaran: presjek kabela, zaštitni uređaji i izjednačenje potencijala određuje kvalificirani električar prema aktualnoj HRN HD 60364-7-702.' });

  // ---------- BOM ----------
  const bom: BomLine[] = [];
  const add = (l: Omit<BomLine, 'required'> & { required?: boolean }) => { if (l.qty === null || l.qty > 0 || l.qtyStatus === 'nedostaje podatak') bom.push({ required: true, ...l }); };
  const sku = (cat: Product['category'], pred: (x: Product) => boolean = () => true) =>
    catalog.find((x) => x.category === cat && !x.demo && pred(x)) || catalog.find((x) => x.category === cat && pred(x));

  if (Q) add(pump
    ? { key: 'pump', category: 'Filtracija', kind: 'oprema', sku: pump.product.sku, name: `${pump.product.name} – ${pump.status}`, unit: 'kom', qty: 1, qtyStatus: 'izračunato', qtySource: pump.reason }
    : { key: 'pump', category: 'Filtracija', kind: 'oprema', sku: sku('pumpa', (x) => x.demo)?.sku, name: `Filtracijska pumpa – zahtjev ${Q} m³/h${headLoss.totalM != null ? ` pri ${headLoss.totalM} m` : ''} (bez krivulje)`, unit: 'kom', qty: 1, qtyStatus: 'tipska procjena', qtySource: 'jedna pumpa za filtraciju' });
  if (filter) add({ key: 'filter', category: 'Filtracija', kind: 'oprema', sku: filter.product.sku, name: filter.product.name, unit: 'kom', qty: 1, qtyStatus: 'izračunato', qtySource: `A_min ${fm!.area.value} m² ≤ ${filter.areaM2} m²` });
  if (filter) add({ key: 'media', category: 'Filtracija', kind: 'materijal', sku: sku('medij')?.sku, name: 'Filtracijski medij – količina prema tehničkom listu filtera', unit: 'set', qty: 1, qtyStatus: 'nedostaje podatak', qtySource: 'tehnički list filtera' });
  add({ key: 'skimmer', category: 'Ugradbeni elementi', kind: 'oprema', sku: skProd?.sku, name: 'Skimer', unit: 'kom', qty: skimmers.qty, qtyStatus: skimmers.status, qtySource: skimmers.source });
  add({ key: 'jets', category: 'Ugradbeni elementi', kind: 'oprema', sku: mzProd?.sku, name: 'Povratna mlaznica', unit: 'kom', qty: jets.qty, qtyStatus: jets.status, qtySource: jets.source });
  if (p.floorSuctions > 0) add({ key: 'suction', category: 'Ugradbeni elementi', kind: 'oprema', sku: sku('usis')?.sku, name: 'Sigurnosni usisni element', unit: 'kom', qty: p.floorSuctions, qtyStatus: 'ručno potvrđeno', qtySource: 'ručni unos' });

  // Cijevi po promjeru, odvojeno po vrsti voda; zajednički rov ne množi duljinu cijevi
  const pipeAgg = new Map<string, { od: number; kind: string; len: number; missing: boolean; bends: number; bendsOk: boolean }>();
  routes.filter((x) => (PIPE_KINDS as readonly string[]).includes(x.kind)).forEach((x) => {
    const od = x.odMm;
    const k = `${x.kind}-${od ?? 'x'}`;
    const cur = pipeAgg.get(k) || { od: od ?? 0, kind: x.kind, len: 0, missing: false, bends: 0, bendsOk: true };
    cur.len += x.lengthM ?? 0; cur.missing ||= x.missingLength || od == null; cur.bends += x.bends; cur.bendsOk &&= x.bendsConfirmed;
    pipeAgg.set(k, cur);
  });
  const reserve = 1 + rules.lengthReservePct.value / 100;
  const KIND_HR: Record<string, string> = { suction: 'usis', return: 'povrat', drain: 'odvod ispiranja' };
  pipeAgg.forEach((v, k) => {
    const prod = v.od ? sku('pvc-cijev', (x) => x.specs.odMm === v.od) : undefined;
    const pack = prod?.specs.packLengthM ?? rules.pipeStockLength.value;
    const need = v.len * reserve;
    const qty = v.len > 0 ? Math.ceil(need / pack) * pack : null;
    add({ key: `pipe-${k}`, category: 'PVC instalacija', kind: 'materijal', sku: prod?.sku, name: `PVC-U cijev ${v.od ? 'd' + v.od : '(promjer odrediti)'} – ${KIND_HR[v.kind]}`, unit: 'm', qty,
      qtyStatus: v.missing || !v.od ? 'nedostaje podatak' : 'izračunato',
      qtySource: `Σ trasa ${r(v.len, 2)} m × (1 + ${rules.lengthReservePct.value} %) = ${r(need, 2)} m, zaokruženo na šipke ${pack} m` });
    if (v.bends > 0 && v.od) add({ key: `bend-${k}`, category: 'PVC instalacija', kind: 'materijal', sku: sku('pvc-fiting', (x) => x.specs.odMm === v.od && x.sku.includes('K90'))?.sku, name: `Koljeno d${v.od} (kandidat 90°/45° – potvrdi izvedbu) – ${KIND_HR[v.kind]}`, unit: 'kom', qty: v.bends, qtyStatus: v.bendsOk ? 'ručno potvrđeno' : 'tipska procjena', qtySource: 'lomovi trase' });
  });
  for (const kind of ['suction', 'return'] as const) {
    routes.filter((x) => x.kind === kind && x.odMm).forEach((x) =>
      add({ key: `valve-${x.routeId}`, category: 'PVC instalacija', kind: 'materijal', sku: sku('ventil', (v) => v.specs.odMm === x.odMm)?.sku, name: `Kuglasti ventil d${x.odMm} – ${x.label}`, unit: 'kom', qty: 1, qtyStatus: 'tipska procjena', qtySource: 'jedan ventil po grani na razdjelniku' }));
  }
  if (routes.some((x) => (PIPE_KINDS as readonly string[]).includes(x.kind))) {
    add({ key: 'plant-internal', category: 'PVC instalacija', kind: 'materijal', sku: sku('pvc-fiting', (x) => x.sku === 'DEMO-RAZV')?.sku, name: 'Unutarnji razvod strojarnice – ručna specifikacija (ne udvostručiti spojnice koje dolaze uz uređaje)', unit: 'set', qty: 1, qtyStatus: 'nedostaje podatak', qtySource: 'predložak strojarnice nije potvrđen' });
    add({ key: 'glue', category: 'PVC instalacija', kind: 'materijal', sku: sku('potrošni')?.sku, name: 'PVC ljepilo i čistač', unit: 'set', qty: 1, qtyStatus: 'tipska procjena', qtySource: 'jedan set po projektu' });
  }
  // Rovovi: iskop se računa jednom po rovu
  p.trenches.forEach((t) => add({ key: `trench-${t.id}`, category: 'Građevina', kind: 'rad', name: `Iskop i zatrpavanje rova – ${t.label}`, unit: 'm', qty: t.lengthM, qtyStatus: t.lengthM == null ? 'nedostaje podatak' : 'ručno potvrđeno', qtySource: 'duljina rova (jednom, bez obzira na broj cijevi)', required: false }));
  // Kabeli i bužiri po trasi
  routes.filter((x) => x.kind === 'power' || x.kind === 'cable').forEach((x) => {
    const qty = x.lengthM != null ? Math.ceil(x.lengthM * reserve) : null;
    const st: QtyStatus = x.missingLength ? 'nedostaje podatak' : 'izračunato';
    add({ key: `cable-${x.routeId}`, category: 'Elektro (preliminarno)', kind: 'materijal', sku: sku('kabel')?.sku, name: `Kabel – ${x.label} (presjek određuje električar)`, unit: 'm', qty, qtyStatus: st, qtySource: `trasa ${x.lengthM ?? '—'} m + ${rules.lengthReservePct.value} %` });
    add({ key: `conduit-${x.routeId}`, category: 'Elektro (preliminarno)', kind: 'materijal', sku: sku('bužir')?.sku, name: `Bužir – ${x.label}`, unit: 'm', qty, qtyStatus: st, qtySource: `trasa ${x.lengthM ?? '—'} m + ${rules.lengthReservePct.value} %` });
  });
  if (p.loads.length) add({ key: 'panel', category: 'Elektro (preliminarno)', kind: 'oprema', sku: sku('elektroormar')?.sku, name: 'Elektroormar bazena – specifikacija električara', unit: 'kom', qty: 1, qtyStatus: 'nedostaje podatak', qtySource: 'ovisi o potrošačima i zaštiti' });

  // Funkcije – samo ako su odabrane
  const F: [typeof p.features[number], Product['category'], string, string][] = [
    ['salt', 'elektroliza', 'Elektroliza soli – kapacitet prema volumenu i opterećenju', 'set'],
    ['ph', 'ph', 'pH regulacija (sonda, ćelija, dozirna pumpa)', 'set'],
    ['heatpump', 'dizalica-topline', 'Dizalica topline + bypass – snaga prema toplinskim gubicima', 'set'],
    ['cover', 'pokrov', 'Pokrov / roleta', 'kom'],
    ['counterflow', 'protustrujno', 'Protustrujni uređaj (zaseban hidraulički krug)', 'set'],
    ['autofill', 'nadopuna', 'Automatska nadopuna', 'set'],
  ];
  F.forEach(([f, cat, name, unit]) => { if (p.features.includes(f)) add({ key: `feat-${f}`, category: 'Dodatna oprema', kind: 'opcija', sku: sku(cat)?.sku, name, unit, qty: 1, qtyStatus: 'tipska procjena', qtySource: 'odabrana funkcija; dimenzioniranje prema tehničkom listu', required: false }); });
  if (p.features.includes('lights')) {
    add({ key: 'lights', category: 'Rasvjeta', kind: 'oprema', sku: sku('reflektor')?.sku, name: 'Podvodni LED reflektor (kompatibilan s oblogom)', unit: 'kom', qty: p.lightsCount, qtyStatus: p.lightsCount > 0 ? 'ručno potvrđeno' : 'nedostaje podatak', qtySource: 'ručni odabir prema geometriji i željenom efektu', required: false });
    if (p.lightsCount > 0) add({ key: 'lights-psu', category: 'Rasvjeta', kind: 'oprema', sku: sku('napajanje')?.sku, name: 'Napajanje rasvjete – prema odabranim reflektorima', unit: 'kom', qty: 1, qtyStatus: 'tipska procjena', qtySource: 'jedno napajanje za sve reflektore – provjeriti snagu', required: false });
  }
  add({ key: 'commissioning', category: 'Rad', kind: 'rad', sku: 'RAD-PROBA', name: 'Tlačna proba i puštanje u rad', unit: 'set', qty: 1, qtyStatus: 'tipska procjena', qtySource: 'jednom po projektu' });
  if (p.pricing.laborHours != null) add({ key: 'labor', category: 'Rad', kind: 'rad', sku: 'RAD-MONT', name: 'Montaža tehnike', unit: 'h', qty: p.pricing.laborHours, qtyStatus: 'ručno potvrđeno', qtySource: 'ručni unos sati' });

  // Ručne izmjene: ostaju dok ih korisnik ne ukloni; označene su
  const out: BomLine[] = [];
  for (const l of bom) {
    const o = p.overrides[l.key];
    if (o?.removed) continue;
    if (o && o.qty !== undefined) out.push({ ...l, qty: o.qty, qtyStatus: 'ručno potvrđeno', qtySource: `ručna izmjena (izračun: ${l.qty ?? '—'} ${l.unit})`, sku: o.sku ?? l.sku });
    else if (o?.sku) out.push({ ...l, sku: o.sku });
    else out.push(l);
  }

  return { area, volume, flow, filterArea: fm?.area ?? null, filterDiameter: fm?.diameter ?? null, filter, filterAlternative: filterAlt, pumps, skimmers, jets, routes, headLoss, electric, bom: out, warnings: W, ruleVersion: rules.version };
}
