// Katalog i cjenici. Bez stvarnog cjenika koriste se DEMO artikli: generički nazivi, BEZ cijena i BEZ izmišljenih
// specifikacija proizvođača. Nedostajuća cijena je null, nikad 0. Stvarni katalozi dolaze uvozom CSV-a.

export type Category =
  | 'pumpa' | 'filter' | 'medij' | 'skimer' | 'mlaznica' | 'usis' | 'reflektor' | 'napajanje'
  | 'pvc-cijev' | 'pvc-fiting' | 'ventil' | 'potrošni' | 'kabel' | 'bužir' | 'elektroormar'
  | 'elektroliza' | 'ph' | 'dizalica-topline' | 'pokrov' | 'protustrujno' | 'nadopuna' | 'rad' | 'ostalo';

export interface Product {
  sku: string;
  name: string;
  manufacturer?: string;
  supplier: string;
  category: Category;
  unit: string;
  /** Kataloška cijena bez PDV-a (EUR). null = nema cijene */
  listPrice: number | null;
  /** Rabat dobavljača u % (primjenjuje se SAMO na listPrice) */
  discountPct: number | null;
  /** Neto nabavna cijena (EUR) – ako je zadana, rabat se NE primjenjuje */
  netPrice: number | null;
  priceVersion: string;
  validFrom?: string;
  demo: boolean;
  specs: {
    /** Pješčani filter: nominalni promjer posude (mm) */
    filterDiameterMm?: number;
    /** Filter: stvarna površina filtracije iz tehničkog lista (m²) */
    filterAreaM2?: number;
    /** Dopušteni protok (m³/h) – skimer, mlaznica, filter */
    maxFlowM3h?: number;
    /** PVC cijev: vanjski promjer (mm), unutarnji (mm) */
    odMm?: number;
    idMm?: number;
    /** Električno */
    inputKw?: number;
    phases?: 1 | 3;
    /** Pumpa: krivulja Q (m³/h) → H (m) */
    curve?: { q: number; h: number }[];
    /** Trgovačka duljina pakiranja (m) */
    packLengthM?: number;
  };
}

const demo = (sku: string, name: string, category: Category, unit: string, specs: Product['specs'] = {}): Product => ({
  sku, name: `DEMO · ${name}`, supplier: 'DEMO (fiktivno)', category, unit,
  listPrice: null, discountPct: null, netPrice: null, priceVersion: 'demo', demo: true, specs,
});

export const DEMO_CATALOG: Product[] = [
  // Filteri: samo nominalni promjer. Površina se računa idealizirano (π·D²/4) i označava kao nepotvrđena.
  ...[400, 450, 500, 550, 600, 650, 700, 750, 800, 900, 1000].map((d) =>
    demo(`DEMO-FLT-${d}`, `Pješčani filter Ø${d} mm`, 'filter', 'kom', { filterDiameterMm: d })),
  demo('DEMO-MED', 'Filtracijski medij – količina prema tehničkom listu filtera', 'medij', 'set'),
  demo('DEMO-PMP', 'Filtracijska pumpa – kandidat (bez krivulje)', 'pumpa', 'kom'),
  demo('DEMO-SKM', 'Skimer', 'skimer', 'kom'),
  demo('DEMO-MLZ', 'Povratna mlaznica', 'mlaznica', 'kom'),
  demo('DEMO-USIS', 'Sigurnosni usisni element', 'usis', 'kom'),
  demo('DEMO-LED', 'Podvodni LED reflektor', 'reflektor', 'kom'),
  demo('DEMO-LED-TR', 'Napajanje / transformator rasvjete', 'napajanje', 'kom'),
  ...[32, 40, 50, 63, 75, 90, 110].map((od) => demo(`DEMO-PVC-${od}`, `PVC-U cijev d${od}`, 'pvc-cijev', 'm', { odMm: od, packLengthM: 6 })),
  ...[32, 40, 50, 63, 75, 90, 110].map((od) => demo(`DEMO-K90-${od}`, `PVC koljeno 90° d${od}`, 'pvc-fiting', 'kom', { odMm: od })),
  ...[32, 40, 50, 63, 75, 90, 110].map((od) => demo(`DEMO-KV-${od}`, `Kuglasti ventil d${od}`, 'ventil', 'kom', { odMm: od })),
  demo('DEMO-LJEP', 'PVC ljepilo i čistač', 'potrošni', 'set'),
  demo('DEMO-RAZV', 'Unutarnji razvod strojarnice (holenderi, T, redukcije) – ručna specifikacija', 'pvc-fiting', 'set'),
  demo('DEMO-KAB', 'Kabel napajanja – presjek određuje električar', 'kabel', 'm'),
  demo('DEMO-BUZ', 'Zaštitna cijev (bužir)', 'bužir', 'm'),
  demo('DEMO-ORM', 'Elektroormar bazena – specifikacija električara', 'elektroormar', 'kom'),
  demo('DEMO-ELZ', 'Elektroliza soli', 'elektroliza', 'set'),
  demo('DEMO-PH', 'pH regulacija (sonda, ćelija, dozirna pumpa)', 'ph', 'set'),
  demo('DEMO-DT', 'Dizalica topline + bypass', 'dizalica-topline', 'set'),
  demo('DEMO-POK', 'Pokrov / roleta', 'pokrov', 'kom'),
  demo('DEMO-PSU', 'Protustrujni uređaj', 'protustrujno', 'set'),
  demo('DEMO-NAD', 'Automatska nadopuna', 'nadopuna', 'set'),
  demo('RAD-MONT', 'Montaža tehnike', 'rad', 'h'),
  demo('RAD-PROBA', 'Tlačna proba i puštanje u rad', 'rad', 'set'),
];

export const CATALOG_VERSION = 'demo-2026.12';

/** Neto nabavna cijena: netPrice ima prednost; inače listPrice × (1 − rabat). Rabat se nikad ne primjenjuje na neto. */
export function purchasePrice(p: Product | undefined): number | null {
  if (!p) return null;
  if (p.netPrice != null) return p.netPrice;
  if (p.listPrice == null) return null;
  const d = p.discountPct ?? 0;
  if (d < 0 || d >= 100) return null;
  return Math.round(p.listPrice * (100 - d)) / 100;
}

// ---------- Uvoz CSV cjenika ----------
// Zaglavlje (točka-zarez ili zarez): sku;naziv;proizvodjac;dobavljac;kategorija;jm;kataloska;rabat;neto;verzija;vrijedi_od;promjer_filtera;povrsina_filtera;max_protok;od;id;kw;faze
export interface ImportResult { products: Product[]; errors: { row: number; message: string }[] }

const CATS: Category[] = ['pumpa', 'filter', 'medij', 'skimer', 'mlaznica', 'usis', 'reflektor', 'napajanje', 'pvc-cijev', 'pvc-fiting', 'ventil', 'potrošni', 'kabel', 'bužir', 'elektroormar', 'elektroliza', 'ph', 'dizalica-topline', 'pokrov', 'protustrujno', 'nadopuna', 'rad', 'ostalo'];

const splitCsvLine = (line: string, sep: string) => {
  const out: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
};

/** Broj u hrvatskom ili međunarodnom zapisu; prazno → null (prazno nije nula). */
export const parseNum = (s: string | undefined): number | null => {
  if (s == null || s.trim() === '') return null;
  const t = s.trim().replace(/\s/g, '');
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
};

export function importCsv(text: string, supplierFallback = ''): ImportResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const errors: ImportResult['errors'] = [];
  if (lines.length < 2) return { products: [], errors: [{ row: 0, message: 'Datoteka nema redaka.' }] };
  const sep = lines[0].includes(';') ? ';' : ',';
  const head = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
  const col = (row: string[], name: string) => { const i = head.indexOf(name); return i < 0 ? undefined : row[i]; };
  if (!head.includes('sku') || !head.includes('naziv')) return { products: [], errors: [{ row: 1, message: 'Zaglavlje mora imati stupce sku i naziv.' }] };
  const products: Product[] = [];
  const seen = new Set<string>();
  lines.slice(1).forEach((line, i) => {
    const row = splitCsvLine(line, sep); const r = i + 2;
    const sku = col(row, 'sku') || ''; const name = col(row, 'naziv') || '';
    if (!sku || !name) { errors.push({ row: r, message: 'Nedostaje SKU ili naziv.' }); return; }
    if (seen.has(sku)) { errors.push({ row: r, message: `Dupli SKU ${sku}.` }); return; }
    const cat = (col(row, 'kategorija') || 'ostalo').toLowerCase() as Category;
    if (!CATS.includes(cat)) { errors.push({ row: r, message: `Nepoznata kategorija „${cat}“.` }); return; }
    const nums: Record<string, number | null> = {};
    for (const k of ['kataloska', 'rabat', 'neto', 'promjer_filtera', 'povrsina_filtera', 'max_protok', 'od', 'id', 'kw', 'faze']) {
      const v = parseNum(col(row, k));
      if (Number.isNaN(v)) { errors.push({ row: r, message: `Neispravan broj u stupcu ${k}.` }); return; }
      if (v != null && v < 0) { errors.push({ row: r, message: `Negativna vrijednost u stupcu ${k}.` }); return; }
      nums[k] = v;
    }
    if (nums.rabat != null && nums.rabat >= 100) { errors.push({ row: r, message: 'Rabat mora biti manji od 100 %.' }); return; }
    seen.add(sku);
    products.push({
      sku, name, manufacturer: col(row, 'proizvodjac') || undefined, supplier: col(row, 'dobavljac') || supplierFallback || 'nepoznat',
      category: cat, unit: col(row, 'jm') || 'kom', listPrice: nums.kataloska, discountPct: nums.rabat, netPrice: nums.neto,
      priceVersion: col(row, 'verzija') || 'uvoz', validFrom: col(row, 'vrijedi_od') || undefined, demo: false,
      specs: {
        filterDiameterMm: nums.promjer_filtera ?? undefined, filterAreaM2: nums.povrsina_filtera ?? undefined,
        maxFlowM3h: nums.max_protok ?? undefined, odMm: nums.od ?? undefined, idMm: nums.id ?? undefined,
        inputKw: nums.kw ?? undefined, phases: nums.faze === 3 ? 3 : nums.faze === 1 ? 1 : undefined,
      },
    });
  });
  return { products, errors };
}

/** Spaja uvezene proizvode s postojećim katalogom (isti SKU se zamjenjuje). */
export const mergeCatalog = (base: Product[], incoming: Product[]) => {
  const m = new Map(base.map((p) => [p.sku, p]));
  incoming.forEach((p) => m.set(p.sku, p));
  return [...m.values()];
};

// Osnovni katalog: stvarni Vagner artikli + DEMO rezerva. Uvezeni CSV se dodaje preko mergeCatalog.
import { VAGNER_CATALOG } from './vagner';
export const BASE_CATALOG: Product[] = [...VAGNER_CATALOG, ...DEMO_CATALOG];
