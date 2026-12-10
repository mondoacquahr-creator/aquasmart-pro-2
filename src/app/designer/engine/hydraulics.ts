// Čiste, determinističke funkcije. Bez LLM-a, bez skrivenih konstanti: svaka vraća formulu, ulaze i jedinicu.
import type { Calc, PoolGeometry } from './types';
import type { RuleSet } from './rules';

const G = 9.81; // m/s²

export const r = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** Površina vodnog lica (m²). Ovalni FP bazeni: oblik stadiona (dva polukruga + pravokutnik). */
export function surfaceArea(g: PoolGeometry): Calc<number | null> {
  const { length: L, width: W } = g;
  if (!L || !W || L <= 0 || W <= 0) return { value: null, unit: 'm²', formula: '—', inputs: { L, W } };
  if (g.shape === 'oval') {
    const s = Math.min(L, W), l = Math.max(L, W);
    return { value: r((l - s) * s + (Math.PI * s * s) / 4), unit: 'm²', formula: 'A = (L − W)·W + π·W²/4 (stadion)', inputs: { L: l, W: s } };
  }
  if (g.shape === 'other') return { value: null, unit: 'm²', formula: 'slobodni oblik – površinu unijeti ručno', inputs: {} };
  return { value: r(L * W), unit: 'm²', formula: 'A = L × W', inputs: { L, W } };
}

/** Volumen vode. Potvrđeni tvornički obujam ima prednost nad geometrijom. */
export function waterVolume(g: PoolGeometry): Calc<number | null> & { source: 'tvornički' | 'geometrija' | 'nedostaje'; confirmed: boolean } {
  if (g.factoryVolumeM3 != null && g.factoryVolumeM3 > 0) {
    return { value: r(g.factoryVolumeM3, 2), unit: 'm³', formula: 'V = tvornički obujam modela', inputs: { V: g.factoryVolumeM3 }, source: 'tvornički', confirmed: g.factoryVolumeConfirmed };
  }
  const A = surfaceArea(g).value;
  const D = g.avgWaterDepth;
  if (A == null || !D || D <= 0) return { value: null, unit: 'm³', formula: '—', inputs: { A, D }, source: 'nedostaje', confirmed: false };
  const ded = g.deductionsM3 ?? 0;
  const V = A * D - ded;
  return {
    value: V > 0 ? r(V, 2) : null, unit: 'm³', formula: 'V = A × prosječna dubina vode − odbitci (stepenice, klupe)',
    inputs: { A, D, odbitci: ded }, source: 'geometrija', confirmed: g.kind === 'concrete',
  };
}

export function designFlow(V: number, rules: RuleSet): Calc<number> {
  const T = rules.turnoverHours.value;
  return { value: r(V / T, 2), unit: 'm³/h', formula: 'Q = V / T', inputs: { V, T }, rule: [rules.turnoverHours.id] };
}

export function filterMin(Q: number, rules: RuleSet) {
  const v = rules.filterVelocity.value;
  const A = Q / v;
  const D = Math.sqrt((4 * A) / Math.PI) * 1000;
  return {
    area: { value: r(A, 3), unit: 'm²', formula: 'A_min = Q / v_f', inputs: { Q, v_f: v }, rule: [rules.filterVelocity.id] } as Calc<number>,
    diameter: { value: Math.round(D), unit: 'mm', formula: 'D_min = √(4·A_min/π)', inputs: { A_min: r(A, 3) } } as Calc<number>,
  };
}

/** Darcy–Weisbach uz Swamee–Jain faktor trenja (turbulentno) ili 64/Re (laminarno). */
export function pipeLoss(Qm3h: number, idMm: number, lengthM: number, rules: RuleSet) {
  const Q = Qm3h / 3600;
  const D = idMm / 1000;
  const A = (Math.PI * D * D) / 4;
  const v = Q / A;
  const Re = (v * D) / rules.waterKinViscosity.value;
  const eps = rules.pvcRoughnessMm.value / 1000;
  const f = Re < 2300 ? 64 / Re : 0.25 / Math.log10(eps / (3.7 * D) + 5.74 / Re ** 0.9) ** 2;
  const hf = f * (lengthM / D) * (v * v) / (2 * G);
  return {
    velocity: r(v, 2), reynolds: Math.round(Re), friction: r(f, 4), headLossM: r(hf, 2),
    formula: 'v = Q/A; h_f = f·(L/D)·v²/(2g); f: Swamee–Jain',
    inputs: { Q_m3h: Qm3h, D_mm: idMm, L_m: lengthM, eps_mm: rules.pvcRoughnessMm.value },
    rule: [rules.pvcRoughnessMm.id, rules.waterKinViscosity.id],
  };
}

export const velocity = (Qm3h: number, idMm: number) => {
  const D = idMm / 1000;
  return Qm3h / 3600 / ((Math.PI * D * D) / 4);
};
