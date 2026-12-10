// Novi projekt, spremanje nacrta (lokalno u pregledniku) i izvoz.
import type { Project, Route } from './types';
import { DEFAULT_RULES } from './rules';
import { CATALOG_VERSION } from '../catalog/catalog';
import type { Totals } from './pricing';

export const uid = () => Math.random().toString(36).slice(2, 10);

export const newRoute = (kind: Route['kind'], label: string): Route => ({
  id: uid(), kind, label, odMm: null, segments: [{ id: uid(), lengthM: null, verticalM: 0, bends: 0, bendsConfirmed: false }],
});

export function newProject(): Project {
  return {
    id: uid(), name: '', investor: '', location: '', date: new Date().toISOString().slice(0, 10), installer: '', notes: '',
    status: 'nacrt', marks: { pool: [] },
    geometry: { kind: 'concrete', circulation: 'skimmer', shape: 'rect', length: null, width: null, avgWaterDepth: null, deductionsM3: null, factoryVolumeM3: null, factoryVolumeConfirmed: false },
    plantAboveWaterM: 0,
    routes: [newRoute('suction', 'Usis – skimer 1'), newRoute('return', 'Povrat – grana 1'), newRoute('drain', 'Odvod ispiranja'), newRoute('power', 'Napajanje strojarnice')],
    trenches: [], features: ['filtration'], skimmersManual: null, jetsManual: null, lightsCount: 0, floorSuctions: 0,
    loads: [{ id: uid(), label: 'Filtracijska pumpa', inputKw: null, phases: 1, voltage: 230, powerFactor: null }],
    filterLossM: null,
    pricing: { mode: 'markup', markupPct: 30, marginPct: 25, vatPct: DEFAULT_RULES.vatPct.value, laborHours: null, laborRate: null, travel: null, reservePct: 0, validityDays: 30 },
    overrides: {}, updatedAt: new Date().toISOString(), ruleVersion: DEFAULT_RULES.version, catalogVersion: CATALOG_VERSION,
  };
}

const KEY = 'aquasmart-projektant-v1';
type Store = Record<string, Project>;
const read = (): Store => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };

export function saveProject(p: Project): { ok: boolean; error?: string } {
  try {
    const s = read(); s[p.id] = { ...p, updatedAt: new Date().toISOString() };
    localStorage.setItem(KEY, JSON.stringify(s));
    return { ok: true };
  } catch (e) {
    // Fotografija može premašiti kvotu preglednika: spremi bez nje
    try { const s = read(); s[p.id] = { ...p, photo: undefined, updatedAt: new Date().toISOString() }; localStorage.setItem(KEY, JSON.stringify(s)); return { ok: true, error: 'Fotografija je prevelika za lokalno spremanje; projekt je spremljen bez nje.' }; }
    catch { return { ok: false, error: 'Spremanje nije uspjelo (memorija preglednika je puna).' }; }
  }
}
export const listProjects = (): Project[] => Object.values(read()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
export const deleteProject = (id: string) => { try { const s = read(); delete s[id]; localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

const csvCell = (x: unknown) => `"${String(x ?? '').replace(/"/g, '""')}"`;
const num = (x: number | null | undefined) => (x == null ? '' : String(x).replace('.', ','));

/** Interni troškovnik (s nabavom). Zbrojevi su isti kao u aplikaciji jer se koriste isti izračunati iznosi. */
export function internalCsv(p: Project, t: Totals): string {
  const head = ['Kategorija', 'SKU', 'Naziv', 'JM', 'Količina', 'Status količine', 'Izvor količine', 'Nabava/JM', 'Nabava ukupno', 'Prodaja/JM', 'Prodaja ukupno', 'Izvor cijene', 'Dobavljač'];
  const rows = t.lines.map((l) => [l.category, l.sku, l.name, l.unit, num(l.qty), l.qtyStatus, l.qtySource, num(l.purchaseUnit), num(l.purchaseTotal), num(l.saleUnit), num(l.saleTotal), l.priceSource, l.supplier]);
  const foot = [[], ['', '', 'Nabava (poznate stavke)', '', '', '', '', '', num(t.purchaseKnown)], ['', '', 'Prodaja stavki', '', '', '', '', '', '', '', num(t.saleKnown)], ['', '', 'Rad', '', '', '', '', '', '', '', num(t.labor)], ['', '', 'Rezerva', '', '', '', '', '', '', '', num(t.reserve)], ['', '', 'Put', '', '', '', '', '', '', '', num(t.travel)], ['', '', 'Osnovica bez PDV-a', '', '', '', '', '', '', '', num(t.net)], ['', '', `PDV ${p.pricing.vatPct} %`, '', '', '', '', '', '', '', num(t.vat)], ['', '', 'Ukupno s PDV-om', '', '', '', '', '', '', '', num(t.gross)],
    ['', '', t.complete ? 'Sve stavke imaju cijenu i količinu.' : `NEPOTPUNO: ${t.missingPrices} stavki bez cijene, ${t.missingQty} bez količine.`]];
  return '﻿' + [head, ...rows, ...foot].map((r) => r.map(csvCell).join(';')).join('\n');
}

/** Narudžbenica po dobavljaču (bez prodajnih cijena). */
export function supplierCsv(t: Totals): string {
  const by = new Map<string, typeof t.lines>();
  t.lines.filter((l) => l.kind !== 'rad' && l.sku).forEach((l) => { const k = l.supplier || 'nepoznat'; by.set(k, [...(by.get(k) || []), l]); });
  const out: unknown[][] = [['Dobavljač', 'SKU', 'Naziv', 'JM', 'Količina', 'Nabava/JM', 'Nabava ukupno']];
  by.forEach((ls, sup) => ls.forEach((l) => out.push([sup, l.sku, l.name, l.unit, num(l.qty), num(l.purchaseUnit), num(l.purchaseTotal)])));
  return '﻿' + out.map((r) => r.map(csvCell).join(';')).join('\n');
}

export function download(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const u = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = u; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
