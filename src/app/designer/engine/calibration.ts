// Opcionalna kalibracija ravnine tla homografijom (DLT).
// Vrijedi SAMO za točke u istoj ravnini kao referentne točke. Ne koristi se za visine ni neravan teren.
// Bez barem jedne dodatne kontrolne točke rezultat se označava kao neprovjeren.
import type { Pt } from './types';

export type Pair = { img: Pt; world: { x: number; y: number } };
export type H = number[]; // 3×3 po redovima, h33 = 1

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length; const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** Homografija slika → ravnina (m). ≥4 para; više parova = najmanji kvadrati. null ako su točke degenerirane (npr. 3 na pravcu). */
export function homography(pairs: Pair[]): H | null {
  if (pairs.length < 4) return null;
  const rows: number[][] = []; const rhs: number[] = [];
  for (const { img: { x, y }, world: { x: X, y: Y } } of pairs) {
    rows.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); rhs.push(X);
    rows.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); rhs.push(Y);
  }
  // Normalne jednadžbe AᵀA h = Aᵀb
  const AtA = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
  const Atb = Array.from({ length: 8 }, (_, i) => rows.reduce((s, r, k) => s + r[i] * rhs[k], 0));
  const h = solve(AtA, Atb);
  return h ? [...h, 1] : null;
}

export function project(h: H, p: Pt): { x: number; y: number } {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

export const distance = (h: H, a: Pt, b: Pt) => { const A = project(h, a), B = project(h, b); return Math.hypot(A.x - B.x, A.y - B.y); };

/** Reziduali na kontrolnim točkama koje NISU korištene za izračun (m). */
export function residuals(h: H, checks: Pair[]): number[] {
  return checks.map((c) => { const p = project(h, c.img); return Math.hypot(p.x - c.world.x, p.y - c.world.y); });
}

export interface CalibrationResult { h: H | null; verified: boolean; maxResidualM: number | null; note: string }

/** Kalibracija iz 4 kuta pravokutnog bazena s unesenim stvarnim mjerama (L × W). */
export function calibrateFromPool(corners: Pt[], L: number, W: number, checks: Pair[] = [], tolM = 0.1): CalibrationResult {
  if (corners.length !== 4 || !(L > 0) || !(W > 0)) return { h: null, verified: false, maxResidualM: null, note: 'Potrebna su 4 kuta i stvarne mjere bazena.' };
  // Kutovi su poredani oko težišta; duljina se pridružuje duljoj stranici na slici
  const d01 = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
  const d12 = Math.hypot(corners[2].x - corners[1].x, corners[2].y - corners[1].y);
  const [a, b] = d01 >= d12 ? [L, W] : [W, L];
  const world = [{ x: 0, y: 0 }, { x: a, y: 0 }, { x: a, y: b }, { x: 0, y: b }];
  const h = homography(corners.map((c, i) => ({ img: c, world: world[i] })));
  if (!h) return { h: null, verified: false, maxResidualM: null, note: 'Točke su degenerirane – kalibracija nije moguća.' };
  if (!checks.length) return { h, verified: false, maxResidualM: null, note: 'Kalibracija bez kontrolne točke: udaljenosti su procjena na ravnini tla, nisu provjerene. Pretpostavka: duža stranica na slici je duljina bazena.' };
  const res = residuals(h, checks); const max = Math.max(...res);
  return { h, verified: max <= tolM, maxResidualM: Math.round(max * 100) / 100, note: max <= tolM ? `Kontrolne točke odstupaju najviše ${Math.round(max * 100)} cm.` : `Kontrolna točka odstupa ${Math.round(max * 100)} cm – kalibracija nije pouzdana.` };
}
