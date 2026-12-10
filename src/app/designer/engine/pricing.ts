// Kalkulacija cijena u centima (cijeli brojevi) – bez grešaka zaokruživanja s pomičnim zarezom.
// Redoslijed: nabavna po JM (2 dec.) → prodajna po JM (2 dec.) → iznos stavke = prodajna JM × količina (2 dec.)
// → zbroj stavki → rezerva → putni trošak → PDV na ukupnu osnovicu.
import type { BomLine, PricingConfig } from './types';
import type { Product } from '../catalog/catalog';
import { purchasePrice } from '../catalog/catalog';

export const toCents = (eur: number) => Math.round(eur * 100);
export const fromCents = (c: number) => c / 100;

/** Prodajna neto cijena iz nabavne. Markup = dodatak na nabavu; marža = udio dobiti u prodajnoj cijeni. Ne kombiniraju se. */
export function salePrice(purchase: number, cfg: Pick<PricingConfig, 'mode' | 'markupPct' | 'marginPct'>): number {
  if (cfg.mode === 'markup') {
    if (cfg.markupPct < 0) throw new Error('Markup ne može biti negativan.');
    return fromCents(Math.round(toCents(purchase) * (1 + cfg.markupPct / 100)));
  }
  if (cfg.marginPct < 0 || cfg.marginPct >= 100) throw new Error('Marža mora biti između 0 i 100 %.');
  return fromCents(Math.round(toCents(purchase) / (1 - cfg.marginPct / 100)));
}

export interface PricedLine extends BomLine {
  purchaseUnit: number | null; purchaseTotal: number | null;
  saleUnit: number | null; saleTotal: number | null;
  priceSource: string; supplier?: string; demo: boolean;
}

export interface Totals {
  lines: PricedLine[];
  purchaseKnown: number; saleKnown: number;
  reserve: number; travel: number; labor: number;
  net: number; vat: number; gross: number;
  missingPrices: number; missingQty: number; complete: boolean;
  profitShown: boolean;
}

export function priceBom(bom: BomLine[], catalog: Product[], cfg: PricingConfig): Totals {
  const bySku = new Map(catalog.map((p) => [p.sku, p]));
  let purchaseC = 0, saleC = 0, missingPrices = 0, missingQty = 0, laborC = 0;
  const lines: PricedLine[] = bom.map((l) => {
    // Rad: ako je unesena satnica, vrijedi kao prodajna cijena sata montaže
    if (l.key === 'labor') {
      const rate = cfg.laborRate;
      const total = rate != null && l.qty != null ? fromCents(Math.round(toCents(rate) * l.qty)) : null;
      if (total == null) missingPrices++; else laborC += toCents(total);
      return { ...l, purchaseUnit: null, purchaseTotal: null, saleUnit: rate, saleTotal: total, priceSource: rate != null ? 'satnica iz konfiguracije' : 'nema satnice', demo: false };
    }
    const prod = l.sku ? bySku.get(l.sku) : undefined;
    const pu = purchasePrice(prod);
    const su = pu != null ? salePrice(pu, cfg) : null;
    if (l.qty == null) missingQty++;
    if (pu == null) missingPrices++;
    const pt = pu != null && l.qty != null ? fromCents(Math.round(toCents(pu) * l.qty)) : null;
    const st = su != null && l.qty != null ? fromCents(Math.round(toCents(su) * l.qty)) : null;
    if (pt != null) purchaseC += toCents(pt);
    if (st != null) saleC += toCents(st);
    const src = !prod ? 'nema artikla u katalogu' : pu == null ? 'artikl bez cijene' : prod.netPrice != null ? `neto cjenik ${prod.priceVersion}` : `kataloška − ${prod.discountPct ?? 0} % rabata (${prod.priceVersion})`;
    return { ...l, purchaseUnit: pu, purchaseTotal: pt, saleUnit: su, saleTotal: st, priceSource: src, supplier: prod?.supplier, demo: !!prod?.demo };
  });
  const reserveC = Math.round((saleC * cfg.reservePct) / 100);
  const travelC = cfg.travel != null ? toCents(cfg.travel) : 0;
  const netC = saleC + laborC + reserveC + travelC;
  const vatC = Math.round((netC * cfg.vatPct) / 100);
  return {
    lines, purchaseKnown: fromCents(purchaseC), saleKnown: fromCents(saleC), reserve: fromCents(reserveC), travel: fromCents(travelC), labor: fromCents(laborC),
    net: fromCents(netC), vat: fromCents(vatC), gross: fromCents(netC + vatC), missingPrices, missingQty,
    complete: missingPrices === 0 && missingQty === 0,
    profitShown: false, // stvarna dobit se ne prikazuje dok nisu uneseni svi troškovi (rad, put, režije)
  };
}

export const eur = (x: number | null | undefined) =>
  x == null ? '—' : x.toLocaleString('hr-HR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
