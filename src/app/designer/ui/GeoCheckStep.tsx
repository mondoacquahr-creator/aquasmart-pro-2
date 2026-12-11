import React, { useMemo, useRef, useState } from 'react';
import { T } from '../../lib/theme';
import { Section, Num, Text, Toggle, Chips, chip } from './fields';
import type { GeoCheckState, CheckStatus, PoolPlacement } from '../geocheck/model';
import { changeIdentity, changeDesign, setEvidence, evaluate, importGeoJson, isDocumented, TOPICS, fingerprint as fpOf, plainAnswer, PGZ_JLS } from '../geocheck/model';
import { rectangle } from '../geocheck/geometry';

const ST: Record<CheckStatus, { label: string; color: string }> = {
  UNKNOWN: { label: 'Nepoznato', color: 'rgba(255,255,255,0.55)' },
  REVIEW_REQUIRED: { label: 'Potreban stručni pregled', color: '#FFD60A' },
  POTENTIAL_CONFLICT: { label: 'Moguća prepreka', color: '#FF6B6B' },
  DOCUMENTED_REVIEW: { label: 'Dokumentirani pregled', color: '#5CE1E6' },
};
const SOURCES: [string, string][] = [
  ['Uređena zemlja (katastar)', 'https://oss.uredjenazemlja.hr/'], ['DGU Geoportal', 'https://geoportal.dgu.hr/'],
  ['ISPU', 'https://ispu.mgipu.hr/'], ['Registar planova PGŽ', 'https://zavod.pgz.hr/planovi_i_izvjesca/registar-prostornih-planova/Registar_prostornih_planova_detalji'],
];
const KIND: Record<PoolPlacement['kind'], string> = { 'private-buried': 'Privatni ukopani', above: 'Nadzemni / dj. ukopani', public: 'Javni / hotelski', reconstruction: 'Rekonstrukcija' };

export function GeoCheckStep({ geo, onChange, waterLength, waterWidth }: { geo: GeoCheckState; onChange: (g: GeoCheckState) => void; waterLength: number | null; waterWidth: number | null }) {
  const [crsOk, setCrsOk] = useState(false);
  const [err, setErr] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const r = useMemo(() => evaluate(geo), [geo]);
  const ans = useMemo(() => plainAnswer(geo), [geo]);
  const id = geo.identity, pl = geo.placement;
  const setId = (patch: Partial<typeof id>) => onChange(changeIdentity(geo, { ...id, ...patch }));
  const setPl = (patch: Partial<PoolPlacement>) => onChange(changeDesign(geo, { placement: { ...pl, ...patch } }));

  // Shematski prikaz (nije karta): skaliranje cijele geometrije u okvir
  const view = useMemo(() => {
    if (!geo.geometry) return null;
    const pts = geo.geometry.parts.flatMap((p) => p.outer);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const s = Math.min(320 / (maxX - minX || 1), 200 / (maxY - minY || 1));
    const ox = (360 - (maxX - minX) * s) / 2, oy = (240 - (maxY - minY) * s) / 2;
    return { s, ox, oy, minX, maxY, P: ([x, y]: [number, number]) => `${ox + (x - minX) * s},${oy + (maxY - y) * s}` };
  }, [geo.geometry]);
  const pool = pl.center && pl.outerLength && pl.outerWidth ? (() => { try { return rectangle(pl.center![0], pl.center![1], pl.outerLength!, pl.outerWidth!, pl.rotationDeg); } catch { return null; } })() : null;

  return <>
    <Section title="ČESTICA" hint="Broj čestice nije jedinstven: obavezna je katastarska općina. Promjena identiteta briše geometriju i sve nalaze.">
      <div className="grid grid-cols-2 gap-3">
        <Text label="Grad / općina (PGŽ)" value={id.municipality} options={PGZ_JLS} onChange={(v) => setId({ municipality: v })} />
        <Text label="Katastarska općina (naziv/šifra)" value={id.cadastralMunicipality} onChange={(v) => setId({ cadastralMunicipality: v })} />
        <Text label="Broj čestice" value={id.parcelNumber} onChange={(v) => setId({ parcelNumber: v })} />
        <Text label="Nacionalna referenca (DGU, ručno provjerena)" value={id.nationalReference ?? ''} onChange={(v) => setId({ nationalReference: v || undefined })} />
      </div>
      <p className="text-xs" style={{ color: T.faint }}>Službeni izvori: {SOURCES.map(([l, u], i) => <React.Fragment key={u}>{i ? ' · ' : ''}<a href={u} target="_blank" rel="noopener noreferrer" style={{ color: T.cyan }}>{l}</a></React.Fragment>)}</p>
    </Section>

    <Section title="GEOMETRIJA ČESTICE (HTRS96/TM)" hint="Automatski dohvat iz DGU-a još nije uključen. Uvezi GeoJSON (Polygon ili MultiPolygon, s rupama) u EPSG:3765, E,N u metrima. Geometrija se nikad ne prikazuje kao ovjerena.">
      <Toggle label="Potvrđujem: koordinate su HTRS96/TM (EPSG:3765), E,N u metrima" on={crsOk} onChange={setCrsOk} />
      <label className="inline-block px-4 py-3 rounded-xl text-sm font-semibold cursor-pointer" style={chip(false)}>
        Uvezi GeoJSON čestice
        <input type="file" accept=".json,.geojson,application/json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
          try {
            if (f.size > 2e6) throw Error('Datoteka je veća od 2 MB.');
            const parts = importGeoJson(JSON.parse(await f.text()), crsOk);
            const all = parts.flatMap((p) => p.outer);
            const c: [number, number] = [(Math.min(...all.map((p) => p[0])) + Math.max(...all.map((p) => p[0]))) / 2, (Math.min(...all.map((p) => p[1])) + Math.max(...all.map((p) => p[1]))) / 2];
            onChange(changeDesign(geo, { geometry: { crs: 'EPSG:3765', parts, source: `Ručni uvoz: ${f.name}`, retrievedAt: new Date().toISOString().slice(0, 10), verified: false }, placement: { ...pl, center: c } }));
            setErr('');
          } catch (x) { setErr((x as Error).message); }
        }} />
      </label>
      {err && <p className="text-sm" style={{ color: ST.POTENTIAL_CONFLICT.color }}>{err}</p>}
      {geo.geometry && <p className="text-xs" style={{ color: T.faint }}>{geo.geometry.source} · {geo.geometry.parts.length} dio/dijela · neprovjerena geometrija</p>}
    </Section>

    <Section title="SMJEŠTAJ BAZENA" hint="Vanjski konstrukcijski tlocrt (nije površina vode). Dodir na skicu pomiče središte bazena.">
      <Chips value={pl.kind} options={KIND} onChange={(k) => setPl({ kind: k })} />
      <div className="grid grid-cols-3 gap-3">
        <Num label="Vanjska duljina" unit="m" value={pl.outerLength} min={0.5} max={60} onChange={(n) => setPl({ outerLength: n })} />
        <Num label="Vanjska širina" unit="m" value={pl.outerWidth} min={0.5} max={30} onChange={(n) => setPl({ outerWidth: n })} />
        <Num label="Rotacija" unit="°" value={pl.rotationDeg} min={0} max={180} onChange={(n) => setPl({ rotationDeg: n ?? 0 })} />
      </div>
      {waterLength && waterWidth && <p className="text-xs" style={{ color: T.faint }}>Mjere vode iz koraka „Bazen“: {waterLength} × {waterWidth} m. Vanjski tlocrt ovisi o debljini zida i rubu – unesi ga ručno.</p>}
      {view && <svg ref={svgRef} viewBox="0 0 360 240" className="w-full rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', touchAction: 'manipulation' }}
        onClick={(e) => {
          const svg = svgRef.current!; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
          const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
          setPl({ center: [view.minX + (p.x - view.ox) / view.s, view.maxY - (p.y - view.oy) / view.s] });
        }}>
        {geo.geometry!.parts.map((part, i) => <g key={i}>
          <polygon points={part.outer.map(view.P).join(' ')} fill="rgba(120,200,120,0.18)" stroke="#8FD18F" strokeWidth={1.5} />
          {part.holes.map((h, k) => <polygon key={k} points={h.map(view.P).join(' ')} fill="#0b2a3a" stroke="#8FD18F" strokeDasharray="4 3" />)}
        </g>)}
        {pool && <polygon points={pool.map(view.P).join(' ')} fill={`${T.cyan}66`} stroke={T.cyan} strokeWidth={1.5} />}
      </svg>}
    </Section>

    <Section title="MOŽETE LI GRADITI BAZEN?">
      <p className="text-base font-bold" style={{ color: ans.tone === 'kandidat' ? T.cyan : ans.tone === 'prepreka' ? ST.POTENTIAL_CONFLICT.color : ST.REVIEW_REQUIRED.color }}>{ans.headline}</p>
      <ul className="text-sm space-y-1 list-disc pl-5" style={{ color: T.muted }}>{ans.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
      <p className="text-sm"><b>Sljedeći korak:</b> {ans.nextStep}</p>
      <p className="text-xs" style={{ color: T.faint }}>Informativni sažetak prema propisima i prostornom planu; nije lokacijska informacija ni dozvola.</p>
    </Section>

    <Section title="REZULTAT (NIJE ODOBRENJE ZA GRAĐENJE)">
      {([['Ukupno', { status: r.overall, text: `${r.openItems} od ${TOPICS.length} provjera bez potpune evidencije.` }], ['Geometrija', r.geometry], ['Lokalni odmak', r.setback], ['Državni režim', r.national]] as [string, { status: CheckStatus; text: string }][]).map(([t, x]) => (
        <div key={t} className="text-sm pl-3" style={{ borderLeft: `3px solid ${ST[x.status].color}` }}><b style={{ color: ST[x.status].color }}>{t}: {ST[x.status].label}</b><p style={{ color: T.muted }}>{x.text}</p></div>
      ))}
      {r.candidates.map((c) => <div key={c.id} className="text-xs rounded-xl p-3" style={{ background: 'rgba(255,214,10,0.08)', color: T.muted }}>
        <b>{c.status === 'not-found' ? 'Pregledano, pravilo za bazen nije pronađeno:' : 'Kandidat odredbe (ne primjenjuje se automatski):'}</b> {[c.plan, c.reference, c.publication].filter(Boolean).join(', ')}{c.plan || c.reference || c.publication ? ': ' : ''}{c.scope}{c.minimumSetbackM != null && c.status !== 'not-found' ? ` Odmak: ${String(c.minimumSetbackM).replace('.', ',')} m.` : ''} Provjeriti: {c.reviewRequired.join(', ')}. Pregledano {c.checkedAt}. <a href={c.source} target="_blank" rel="noopener noreferrer" style={{ color: T.cyan }}>Izvor</a>
      </div>)}
      <div className="grid grid-cols-2 gap-3">
        <Num label="Potvrđeni min. odmak" unit="m" value={geo.manualSetback?.metres ?? null} min={0} max={50} onChange={(n) => onChange({ ...geo, manualSetback: { metres: n, source: geo.manualSetback?.source ?? '', fingerprint: fpOf(geo) } })} />
        <Text label="Odredba, plan, URL" value={geo.manualSetback?.source ?? ''} onChange={(v) => onChange({ ...geo, manualSetback: { metres: geo.manualSetback?.metres ?? null, source: v, fingerprint: fpOf(geo) } })} />
      </div>
    </Section>

    <Section title="EVIDENCIJA LOKALNIH UVJETA" hint="Bez izvora, datuma i bilješke stavka ostaje otvorena. Promjena smještaja poništava statuse.">
      {geo.evidence.map((e, i) => (
        <details key={e.topic} className="rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <summary className="text-sm cursor-pointer"><span style={{ color: ST[isDocumented(geo, e) ? e.status : 'UNKNOWN'].color }}>●</span> {i + 1}. {e.topic}</summary>
          <div className="space-y-2 mt-2">
            <Chips value={e.status} options={{ UNKNOWN: 'Nije provjereno', DOCUMENTED_REVIEW: 'Pregledano – bez uočene prepreke', REVIEW_REQUIRED: 'Treba stručni pregled', POTENTIAL_CONFLICT: 'Moguća prepreka' } as Record<CheckStatus, string>} onChange={(k) => onChange(setEvidence(geo, i, { ...e, status: k }))} />
            <div className="grid grid-cols-2 gap-2">
              <Text label="Datum provjere" value={e.date} onChange={(v) => onChange(setEvidence(geo, i, { ...e, date: v }))} />
              <Text label="Izvor (dokument, čl., URL)" value={e.source} onChange={(v) => onChange(setEvidence(geo, i, { ...e, source: v }))} />
            </div>
            <Text label="Bilješka" value={e.note} onChange={(v) => onChange(setEvidence(geo, i, { ...e, note: v }))} multiline />
          </div>
        </details>
      ))}
    </Section>
  </>;
}

