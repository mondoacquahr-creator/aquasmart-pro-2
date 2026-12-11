// Domenski modeli projektanta bazena. Normalizirane točke na fotografiji, metrički model i trase pohranjuju se odvojeno.

export type Pt = { x: number; y: number }; // udjeli širine/visine fotografije (0–1), NISU metri

export type PoolKind = 'concrete' | 'shell' | 'fp';
export type Circulation = 'skimmer' | 'overflow';

export interface PoolGeometry {
  kind: PoolKind;
  circulation: Circulation;
  shape: 'rect' | 'oval' | 'other';
  /** Unutarnja duljina vode, m (null = nije uneseno) */
  length: number | null;
  width: number | null;
  /** Prosječna stvarna dubina vode, m */
  avgWaterDepth: number | null;
  /** Odbitak volumena stepenica/klupa, m³ (ručno) */
  deductionsM3: number | null;
  /** Tvornički obujam kataloškog modela, m³ (ima prednost ako je potvrđen) */
  factoryVolumeM3: number | null;
  factoryVolumeConfirmed: boolean;
  modelName?: string;
}

export type RouteKind = 'suction' | 'return' | 'drain' | 'power' | 'cable';
export interface RouteSegment { id: string; lengthM: number | null; verticalM: number; trenchId?: string; bends: number; bendsConfirmed: boolean }
export interface Route {
  id: string;
  kind: RouteKind;
  label: string;
  /** Vanjski promjer PVC cijevi (mm); null = automatski prijedlog */
  odMm: number | null;
  segments: RouteSegment[];
}
export interface Trench { id: string; lengthM: number | null; label: string }

export type FeatureKey = 'filtration' | 'salt' | 'ph' | 'heatpump' | 'lights' | 'cover' | 'counterflow' | 'autofill';

export interface ElectricLoad {
  id: string;
  label: string;
  /** Ulazna ELEKTRIČNA snaga, kW (ne toplinska) */
  inputKw: number | null;
  phases: 1 | 3;
  voltage: 230 | 400;
  powerFactor: number | null;
}

export interface Marks { pool: Pt[]; plant?: Pt; power?: Pt; drain?: Pt; water?: Pt }

export type ProjectStatus = 'nacrt' | 'preliminarno' | 'pregledao stručnjak' | 'izdano';

import type { GeoCheckState } from '../geocheck/model';

export interface Project {
  id: string;
  name: string;
  investor: string;
  location: string;
  date: string;
  installer: string;
  notes: string;
  status: ProjectStatus;
  photo?: string; // data URL, ostaje lokalno
  marks: Marks;
  geometry: PoolGeometry;
  plantAboveWaterM: number | null;
  routes: Route[];
  trenches: Trench[];
  features: FeatureKey[];
  skimmersManual: number | null;
  jetsManual: number | null;
  lightsCount: number;
  /** Broj podnih/zidnih usisa (0 = samo skimeri). 1 blokirljiv usis = kritično upozorenje. */
  floorSuctions: number;
  loads: ElectricLoad[];
  filterLossM: number | null;  // gubitak na filteru iz tehničkog lista
  pricing: PricingConfig;
  overrides: Record<string, ManualOverride>;
  updatedAt: string;
  ruleVersion: string;
  catalogVersion: string;
  /** GeoCheck: čestica, geometrija, smještaj i evidencija (isti projekt kao vizualizator i troškovnik) */
  geocheck?: GeoCheckState;
}

export type QtyStatus = 'izračunato' | 'tipska procjena' | 'ručno potvrđeno' | 'nedostaje podatak';
export type LineKind = 'oprema' | 'materijal' | 'rad' | 'transport' | 'opcija';

export interface BomLine {
  key: string;          // stabilan ID stavke (ručne izmjene se vežu na njega)
  category: string;
  kind: LineKind;
  sku?: string;
  name: string;
  unit: string;
  qty: number | null;
  qtyStatus: QtyStatus;
  qtySource: string;
  required: boolean;
  supplier?: string;
}

export interface ManualOverride { qty?: number | null; sku?: string; removed?: boolean; note?: string; at: string }

export interface PricingConfig {
  mode: 'markup' | 'margin';
  markupPct: number;
  marginPct: number;
  vatPct: number;
  laborHours: number | null;
  laborRate: number | null;
  travel: number | null;
  reservePct: number;
  validityDays: number;
}

export type Severity = 'info' | 'upozorenje' | 'kritično';
export interface Warning { code: string; severity: Severity; text: string }

export interface Calc<T> { value: T; unit: string; formula: string; inputs: Record<string, number | string | null>; rule?: string[] }
