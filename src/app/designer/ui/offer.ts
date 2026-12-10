// Ponuda investitoru: samo prodajne cijene. Nabavne cijene, rabati, marže i izvori cijena se NE ispisuju.
import type { Project } from '../engine/types';
import type { DesignResult } from '../engine/design';
import type { Totals } from '../engine/pricing';
import { eur } from '../engine/pricing';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export function offerHtml(p: Project, d: DesignResult, t: Totals): string {
  const g = p.geometry;
  const kind = { concrete: 'Betonski bazen', shell: 'Poliesterska školjka', fp: 'Montažni FP bazen' }[g.kind];
  const lines = t.lines.filter((l) => l.qty != null && l.qty > 0);
  const draft = !t.complete || d.warnings.some((w) => w.severity === 'kritično');
  const open = d.warnings.filter((w) => w.severity !== 'info');
  const valid = new Date(Date.now() + p.pricing.validityDays * 864e5).toLocaleDateString('hr-HR');
  return `<!doctype html><html lang="hr"><head><meta charset="utf-8"><title>Ponuda ${esc(p.name)}</title><style>
body{font:12px/1.5 system-ui,sans-serif;color:#152b39;max-width:800px;margin:24px auto;padding:0 20px}
header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0b3a55;padding-bottom:10px}
header img{height:56px}h1{font-size:22px;margin:18px 0 4px}h2{font-size:13px;letter-spacing:1px;text-transform:uppercase;margin:20px 0 6px;color:#0b3a55}
table{width:100%;border-collapse:collapse}td,th{padding:5px 4px;border-bottom:1px solid #dde6ea;text-align:left}td.n,th.n{text-align:right;white-space:nowrap}
.tot td{font-weight:700}.note{background:#fff8ea;border-left:3px solid #c48a2c;padding:8px 10px}.photo{width:100%;border-radius:6px}
@media print{button{display:none}}</style></head><body>
<header><img src="${location.origin}/brand/mondo-acqua-logo.png" alt="Mondo Acqua"><div style="text-align:right">Mondo Acqua d.o.o.<br>Lučinići 17, 51216 Marinići<br>info@mondo-acqua.hr · mondo-acqua.hr</div></header>
<h1>${draft ? 'Okvirna ponuda' : 'Ponuda'} – ${esc(p.name || kind)}</h1>
<p>Investitor: <b>${esc(p.investor) || '—'}</b> · Lokacija: ${esc(p.location) || '—'} · Datum: ${esc(p.date)} · Status: ${esc(p.status)}</p>
${p.photo ? `<img class="photo" src="${p.photo}" alt="Teren"><p style="color:#617381">Fotografija terena. Svaka vizualizacija je ilustrativna; konačne mjere određuje projekt.</p>` : ''}
<h2>Bazen</h2>
<p>${kind}${g.modelName ? ` – ${esc(g.modelName)}` : ''}${g.length && g.width ? `, ${String(g.length).replace('.', ',')} × ${String(g.width).replace('.', ',')} m` : ''}${g.avgWaterDepth ? `, prosječna dubina vode ${String(g.avgWaterDepth).replace('.', ',')} m` : ''}${d.volume.value ? `, volumen vode oko ${d.volume.value.toLocaleString('hr-HR')} m³` : ''}. Sustav: ${g.circulation === 'overflow' ? 'preljevni' : 'skimerski'}.</p>
<h2>Oprema i radovi</h2>
<table><tr><th>Stavka</th><th class="n">Količina</th><th class="n">Cijena/JM</th><th class="n">Iznos</th></tr>
${lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="n">${String(l.qty).replace('.', ',')} ${esc(l.unit)}</td><td class="n">${eur(l.saleUnit)}</td><td class="n">${eur(l.saleTotal)}</td></tr>`).join('')}
${t.reserve ? `<tr><td colspan="3">Rezerva za nepredviđeno</td><td class="n">${eur(t.reserve)}</td></tr>` : ''}
${t.travel ? `<tr><td colspan="3">Put i transport</td><td class="n">${eur(t.travel)}</td></tr>` : ''}
<tr class="tot"><td colspan="3">Ukupno bez PDV-a</td><td class="n">${eur(t.net)}</td></tr>
<tr><td colspan="3">PDV ${p.pricing.vatPct} %</td><td class="n">${eur(t.vat)}</td></tr>
<tr class="tot"><td colspan="3">Ukupno s PDV-om</td><td class="n">${eur(t.gross)}</td></tr></table>
${draft ? `<p class="note">Ovo je okvirna ponuda. ${t.missingPrices ? `${t.missingPrices} stavki još nema cijenu pa iznos nije konačan. ` : ''}Otvorene stavke za provjeru: ${open.map((w) => esc(w.text)).join(' ')}</p>` : ''}
<h2>Nije uključeno</h2>
<p>Građevinski radovi, iskop, beton i završni radovi nisu uključeni ako nisu navedeni u popisu. Elektroinstalaciju izvodi i potvrđuje ovlašteni električar.</p>
<h2>Uvjeti</h2>
<p>Ponuda vrijedi do ${valid}. Cijene i količine podložne su terenskoj provjeri i izradi izvedbenog projekta.</p>
<p><button onclick="print()">Ispiši / spremi PDF</button></p>
</body></html>`;
}

export function openInvestorOffer(p: Project, d: DesignResult, t: Totals) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.open(); w.document.write(offerHtml(p, d, t)); w.document.close();
}
