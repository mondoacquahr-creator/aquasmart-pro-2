// Odabir pumpe iz krivulje Q–H (tablica proizvođača). Bez krivulje nema potvrđenog odabira.
import type { Product } from '../catalog/catalog';

const hr = (n: number) => n.toLocaleString('hr-HR', { maximumFractionDigits: 2 });

/** Protok pumpe pri zadanom naporu (linearna interpolacija između točaka tablice). Izvan raspona tablice → null. */
export function flowAtHead(curve: { q: number; h: number }[], H: number): number | null {
  const pts = [...curve].sort((a, b) => a.h - b.h);
  if (!pts.length || H < pts[0].h || H > pts[pts.length - 1].h) return null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (H >= a.h && H <= b.h) return a.h === b.h ? a.q : a.q + ((H - a.h) / (b.h - a.h)) * (b.q - a.q);
  }
  return pts[pts.length - 1].h === H ? pts[pts.length - 1].q : null;
}

export interface PumpOption {
  product: Product;
  status: 'radna točka potvrđena krivuljom' | 'kandidat bez krivulje' | 'napor nepoznat';
  flowAtH: number | null;
  reason: string;
}

/**
 * 1. Eliminacija: s krivuljom – Q(H) ≥ Q_potrebno; bez krivulje – nazivni protok ≥ Q.
 * 2. Rangiranje: pumpe s krivuljom ispred onih bez; zatim manja ulazna snaga P1; zatim niža cijena.
 */
export function selectPumps(Q: number, H: number | null, catalog: Product[]): PumpOption[] {
  const out: PumpOption[] = [];
  for (const p of catalog.filter((x) => x.category === 'pumpa' && !x.demo)) {
    const c = p.specs.curve;
    if (c?.length && H != null) {
      const q = flowAtHead(c, H);
      if (q != null && q >= Q) out.push({ product: p, status: 'radna točka potvrđena krivuljom', flowAtH: Math.round(q * 10) / 10, reason: `Q(${hr(H)} m) = ${hr(Math.round(q * 10) / 10)} m³/h ≥ ${hr(Q)} m³/h` });
    } else if (c?.length && H == null) {
      const qMax = Math.max(...c.map((x) => x.q));
      if (qMax >= Q) out.push({ product: p, status: 'napor nepoznat', flowAtH: null, reason: 'napor sustava nije potpun – radna točka nije provjerena' });
    } else if (p.specs.maxFlowM3h != null && p.specs.maxFlowM3h >= Q) {
      out.push({ product: p, status: 'kandidat bez krivulje', flowAtH: null, reason: `nazivni protok ${hr(p.specs.maxFlowM3h)} m³/h ≥ ${hr(Q)} m³/h; krivulja nije u katalogu` });
    }
  }
  const rank = { 'radna točka potvrđena krivuljom': 0, 'napor nepoznat': 1, 'kandidat bez krivulje': 2 } as const;
  return out.sort((a, b) => rank[a.status] - rank[b.status]
    || (a.product.specs.inputKw ?? 99) - (b.product.specs.inputKw ?? 99)
    || (a.product.listPrice ?? 1e9) - (b.product.listPrice ?? 1e9));
}
