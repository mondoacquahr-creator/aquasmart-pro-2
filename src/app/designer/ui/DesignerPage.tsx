import React, { useEffect, useMemo, useState } from 'react';
import { T } from '../../lib/theme';
import { POOL_PRICES } from '../../lib/poolPrices';
import type { Project, Route, FeatureKey, ProjectStatus } from '../engine/types';
import { DEFAULT_RULES, PVC_OD } from '../engine/rules';
import { computeDesign } from '../engine/design';
import { priceBom, eur } from '../engine/pricing';
import { newProject, newRoute, uid, saveProject, listProjects, deleteProject, internalCsv, supplierCsv, download } from '../engine/project';
import { BASE_CATALOG as DEMO_CATALOG, importCsv, mergeCatalog, type Product } from '../catalog/catalog';
import { Section, Chips, Num, Text, Toggle, Btn, chip, card, inputStyle } from './fields';
import { SiteMarker } from './SiteMarker';
import { GeoCheckStep } from './GeoCheckStep';
import { newGeoCheck } from '../geocheck/model';
import { openInvestorOffer } from './offer';
import { calibrateFromPool, distance } from '../engine/calibration';

const STEPS = ['Projekt', 'Teren', 'Čestica', 'Bazen', 'Trase', 'Oprema', 'Rezultat'] as const;
const ROUTE_HR: Record<Route['kind'], string> = { suction: 'Usis', return: 'Povrat', drain: 'Odvod ispiranja', power: 'Napajanje', cable: 'Kabel do potrošača' };
const FEATURES: [FeatureKey, string][] = [['salt', 'Elektroliza soli'], ['ph', 'pH regulacija'], ['heatpump', 'Dizalica topline'], ['lights', 'Podvodna rasvjeta'], ['cover', 'Pokrov / roleta'], ['counterflow', 'Protustrujno'], ['autofill', 'Automatska nadopuna']];
const SEV_COLOR = { kritično: '#FF6B6B', upozorenje: '#FFD60A', info: 'rgba(255,255,255,0.55)' } as const;
const CAT_KEY = 'aquasmart-projektant-katalog-v1';

const loadCatalog = (): Product[] => { try { const x = JSON.parse(localStorage.getItem(CAT_KEY) || 'null'); return x ? mergeCatalog(DEMO_CATALOG, x) : DEMO_CATALOG; } catch { return DEMO_CATALOG; } };

export function DesignerPage() {
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Project>(newProject);
  const [catalog, setCatalog] = useState<Product[]>(loadCatalog);
  const [saved, setSaved] = useState('');
  const [projects, setProjects] = useState<Project[]>(() => listProjects());
  const up = (patch: Partial<Project>) => setP((x) => ({ ...x, ...patch }));
  const geo = (patch: Partial<Project['geometry']>) => setP((x) => ({ ...x, geometry: { ...x.geometry, ...patch } }));

  // Automatsko spremanje nacrta
  useEffect(() => { const t = setTimeout(() => { const r = saveProject(p); setSaved(r.ok ? (r.error || 'Nacrt spremljen na ovom uređaju') : r.error || ''); }, 800); return () => clearTimeout(t); }, [p]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);

  const design = useMemo(() => computeDesign(p, catalog, DEFAULT_RULES), [p, catalog]);
  const totals = useMemo(() => priceBom(design.bom, catalog, p.pricing), [design, catalog, p.pricing]);
  const critical = design.warnings.filter((w) => w.severity === 'kritično');

  const setRoute = (id: string, patch: Partial<Route>) => up({ routes: p.routes.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const setSeg = (rid: string, sid: string, patch: Partial<Route['segments'][number]>) => {
    const r = p.routes.find((x) => x.id === rid)!;
    setRoute(rid, { segments: r.segments.map((s) => (s.id === sid ? { ...s, ...patch } : s)) });
  };

  return (
    <div className="max-w-[900px] mx-auto px-4 py-6 space-y-4 text-white">
      {/* Sažetak na vrhu */}
      <div className="rounded-2xl p-3 grid grid-cols-3 gap-2 text-center sticky top-[72px] z-10" style={{ ...card, backdropFilter: 'blur(16px)' }}>
        <div><p className="text-[11px]" style={{ color: T.faint }}>Volumen</p><p className="font-bold">{design.volume.value != null ? `${design.volume.value.toLocaleString('hr-HR')} m³` : '—'}</p></div>
        <div><p className="text-[11px]" style={{ color: T.faint }}>Protok</p><p className="font-bold">{design.flow ? `${design.flow.value.toLocaleString('hr-HR')} m³/h` : '—'}</p></div>
        <div><p className="text-[11px]" style={{ color: T.faint }}>Upozorenja</p><p className="font-bold" style={{ color: critical.length ? SEV_COLOR.kritično : T.cyan }}>{critical.length ? `${critical.length} kritično` : design.warnings.length}</p></div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((s, i) => <button key={s} onClick={() => setStep(i)} className="px-3 py-2 rounded-full text-xs font-semibold whitespace-nowrap" style={chip(step === i)}>{i + 1} {s}</button>)}
      </div>

      {step === 0 && <>
        <Section title="NOVI PROJEKT">
          <Text label="Naziv projekta" value={p.name} onChange={(v) => up({ name: v })} />
          <Text label="Investitor" value={p.investor} onChange={(v) => up({ investor: v })} />
          <Text label="Lokacija" value={p.location} onChange={(v) => up({ location: v })} />
          <div className="grid grid-cols-2 gap-3">
            <Text label="Datum" value={p.date} onChange={(v) => up({ date: v })} />
            <Text label="Monter" value={p.installer} onChange={(v) => up({ installer: v })} />
          </div>
          <Text label="Bilješke" value={p.notes} onChange={(v) => up({ notes: v })} multiline />
        </Section>
        <Section title="SPREMLJENI PROJEKTI NA OVOM UREĐAJU">
          <div className="flex gap-2 flex-wrap">
            <Btn onClick={() => { setP(newProject()); setStep(0); }}>+ Novi projekt</Btn>
            <Btn onClick={() => setProjects(listProjects())}>Osvježi popis</Btn>
          </div>
          {projects.filter((x) => x.id !== p.id).map((x) => (
            <div key={x.id} className="flex items-center gap-2 text-sm">
              <button className="flex-1 text-left px-3 py-2 rounded-xl" style={chip(false)} onClick={() => { setP(x); setStep(6); }}>
                {x.name || 'Bez naziva'} · {x.investor || '—'} · {new Date(x.updatedAt).toLocaleDateString('hr-HR')}
              </button>
              <button className="px-3 py-2 rounded-xl text-xs" style={chip(false)} onClick={() => { deleteProject(x.id); setProjects(listProjects()); }}>Obriši</button>
            </div>
          ))}
          <p className="text-xs" style={{ color: T.faint }}>{saved}</p>
        </Section>
      </>}

      {step === 1 && <Section title="FOTOGRAFIJA TERENA I OZNAKE" hint="Označi 4 kuta bazena, zatim strojarnicu, priključak struje, odvod i vodu. AI vizualizacija ostaje u kartici „AI vizualizacija“.">
        <SiteMarker photo={p.photo} marks={p.marks} onPhoto={(ph) => up({ photo: ph })} onMarks={(m) => up({ marks: m })} />
      </Section>}

      {step === 2 && <GeoCheckStep geo={p.geocheck ?? newGeoCheck()} onChange={(g) => up({ geocheck: g })} waterLength={p.geometry.length} waterWidth={p.geometry.width} />}

      {step === 3 && <>
        <Section title="KONSTRUKCIJA">
          <Chips value={p.geometry.kind} options={{ concrete: 'Betonski', shell: 'Poliesterska školjka', fp: 'Montažni FP' }} onChange={(k) => geo({ kind: k, factoryVolumeM3: null, factoryVolumeConfirmed: false, modelName: undefined })} />
          <Chips value={p.geometry.circulation} options={{ skimmer: 'Skimerski', overflow: 'Preljevni' }} onChange={(k) => geo({ circulation: k })} />
          {p.geometry.circulation === 'overflow' && <p className="text-xs" style={{ color: SEV_COLOR.kritično }}>Preljevni proračun još nije podržan: moguća je samo okvirna ponuda uz ručnu potvrdu projektanta.</p>}
        </Section>
        {p.geometry.kind === 'fp' && <Section title="FP MODEL (CJENIK MONDO-ACQUA.HR)" hint="Dubina i tvornički obujam FP modela nisu u cjeniku: unesi ih iz kataloga proizvođača.">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.keys(POOL_PRICES).filter((k) => k.startsWith('FP ')).map((k) => {
              const m = k.match(/^FP (pravokutni|ovalni) ([\d,]+) x ([\d,]+)$/)!;
              return <button key={k} onClick={() => geo({ modelName: k, shape: m[1] === 'ovalni' ? 'oval' : 'rect', length: Number(m[2].replace(',', '.')), width: Number(m[3].replace(',', '.')) })}
                className="px-3 py-2.5 rounded-xl text-xs text-left" style={chip(p.geometry.modelName === k)}>{k.replace('FP ', '')} m</button>;
            })}
          </div>
        </Section>}
        {p.geometry.kind === 'shell' && <Section title="KATALOŠKI MODEL" hint="Upiši naziv i podatke iz tehničkog lista proizvođača. Ne izmišljamo specifikacije modela.">
          <Text label="Model (npr. Pegasus S, Gemini)" value={p.geometry.modelName || ''} onChange={(v) => geo({ modelName: v })} />
        </Section>}
        <Section title="MJERE (STVARNE, NE IZ FOTOGRAFIJE)">
          <Chips value={p.geometry.shape} options={{ rect: 'Pravokutni', oval: 'Ovalni', other: 'Slobodni oblik' }} onChange={(k) => geo({ shape: k })} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Num label="Duljina vode" unit="m" value={p.geometry.length} min={0.5} max={50} onChange={(n) => geo({ length: n })} />
            <Num label="Širina vode" unit="m" value={p.geometry.width} min={0.5} max={25} onChange={(n) => geo({ width: n })} />
            <Num label="Prosječna dubina vode" unit="m" value={p.geometry.avgWaterDepth} min={0.3} max={5} onChange={(n) => geo({ avgWaterDepth: n })} />
            <Num label="Odbitak stepenica/klupa" unit="m³" value={p.geometry.deductionsM3} min={0} onChange={(n) => geo({ deductionsM3: n })} />
            <Num label={p.geometry.kind === 'concrete' ? 'Potvrđeni volumen (opcija)' : 'Tvornički obujam'} unit="m³" value={p.geometry.factoryVolumeM3} min={0.1} max={2000} onChange={(n) => geo({ factoryVolumeM3: n })} />
          </div>
          {p.geometry.factoryVolumeM3 != null && <Toggle label="Obujam je potvrđen tehničkim listom" on={p.geometry.factoryVolumeConfirmed} onChange={(b) => geo({ factoryVolumeConfirmed: b })} />}
        </Section>
        <Calcs d={design} />
      </>}

      {step === 4 && <>
        <Section title="STROJARNICA" hint="Visina se ne dodaje automatski u napor zatvorenog kruga; služi za provjeru usisa.">
          <Num label="Os pumpe iznad razine vode (+) / ispod (−)" unit="m" value={p.plantAboveWaterM} min={-5} max={10} onChange={(n) => up({ plantAboveWaterM: n })} />
          {(() => {
            const g = p.geometry, m = p.marks;
            if (g.shape !== 'rect' || m.pool.length !== 4 || !g.length || !g.width || !m.plant) return <p className="text-xs" style={{ color: T.faint }}>Procjena udaljenosti s fotografije: označi 4 kuta pravokutnog bazena i strojarnicu te unesi duljinu i širinu.</p>;
            const c = calibrateFromPool(m.pool, g.length, g.width);
            if (!c.h) return <p className="text-xs" style={{ color: T.faint }}>{c.note}</p>;
            const d = Math.min(...m.pool.map((k) => distance(c.h!, k, m.plant!)));
            return <p className="text-sm" style={{ color: T.muted }}>Procjena s fotografije: najbliži kut bazena → strojarnica ≈ <b>{d.toFixed(1).replace('.', ',')} m</b> (ravna linija po tlu).<br /><span className="text-xs" style={{ color: T.faint }}>{c.note} Duljine trasa i dalje unosiš ručno.</span></p>;
          })()}
        </Section>
        {p.routes.map((r) => {
          const rr = design.routes.find((x) => x.routeId === r.id);
          const pipe = r.kind === 'suction' || r.kind === 'return' || r.kind === 'drain';
          return (
            <Section key={r.id} title={ROUTE_HR[r.kind].toUpperCase()}>
              <div className="flex gap-2">
                <input value={r.label} onChange={(e) => setRoute(r.id, { label: e.target.value })} className="flex-1 px-3 py-2.5 rounded-xl" style={inputStyle} />
                <button className="px-3 rounded-xl text-xs" style={chip(false)} onClick={() => up({ routes: p.routes.filter((x) => x.id !== r.id) })}>Ukloni</button>
              </div>
              {pipe && <div className="flex gap-1.5 flex-wrap">
                <button className="px-3 py-2 rounded-full text-xs" style={chip(r.odMm == null)} onClick={() => setRoute(r.id, { odMm: null })}>Auto{rr?.odAuto && rr.odMm ? ` (d${rr.odMm})` : ''}</button>
                {PVC_OD.map((od) => <button key={od} className="px-3 py-2 rounded-full text-xs" style={chip(r.odMm === od)} onClick={() => setRoute(r.id, { odMm: od })}>d{od}</button>)}
              </div>}
              {r.segments.map((s, i) => (
                <div key={s.id} className="rounded-xl p-3 space-y-2" style={{ background: 'rgba(255,255,255,0.03)' }}>
                  <p className="text-xs" style={{ color: T.faint }}>Segment {i + 1}</p>
                  <div className="grid grid-cols-3 gap-2">
                    <Num label="Duljina" unit="m" value={s.lengthM} min={0} max={500} onChange={(n) => setSeg(r.id, s.id, { lengthM: n })} />
                    <Num label="Vertikala" unit="m" value={s.verticalM} min={0} max={20} onChange={(n) => setSeg(r.id, s.id, { verticalM: n ?? 0 })} />
                    <Num label="Lomovi" value={s.bends} min={0} max={50} onChange={(n) => setSeg(r.id, s.id, { bends: Math.round(n ?? 0) })} />
                  </div>
                  <div className="flex gap-1.5 flex-wrap items-center">
                    <span className="text-xs" style={{ color: T.faint }}>Rov:</span>
                    <button className="px-3 py-1.5 rounded-full text-xs" style={chip(!s.trenchId)} onClick={() => setSeg(r.id, s.id, { trenchId: undefined })}>bez</button>
                    {p.trenches.map((t) => <button key={t.id} className="px-3 py-1.5 rounded-full text-xs" style={chip(s.trenchId === t.id)} onClick={() => setSeg(r.id, s.id, { trenchId: t.id })}>{t.label}</button>)}
                    {s.bends > 0 && <button className="px-3 py-1.5 rounded-full text-xs" style={chip(s.bendsConfirmed)} onClick={() => setSeg(r.id, s.id, { bendsConfirmed: !s.bendsConfirmed })}>{s.bendsConfirmed ? 'Koljena potvrđena' : 'Potvrdi koljena'}</button>}
                    {r.segments.length > 1 && <button className="px-3 py-1.5 rounded-full text-xs" style={chip(false)} onClick={() => setRoute(r.id, { segments: r.segments.filter((x) => x.id !== s.id) })}>Ukloni segment</button>}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between">
                <button className="px-3 py-2 rounded-xl text-xs" style={chip(false)} onClick={() => setRoute(r.id, { segments: [...r.segments, { id: uid(), lengthM: null, verticalM: 0, bends: 0, bendsConfirmed: false }] })}>+ Segment</button>
                {rr && <span className="text-xs text-right" style={{ color: T.muted }}>
                  {rr.lengthM != null ? `${rr.lengthM.toLocaleString('hr-HR')} m` : 'duljina nedostaje'}
                  {rr.velocity != null && ` · ${rr.flowM3h} m³/h · v ${rr.velocity} m/s`}
                  {rr.headLossM != null && ` · h_f ${rr.headLossM} m`}
                </span>}
              </div>
            </Section>
          );
        })}
        <Section title="DODAJ TRASU">
          <div className="flex gap-2 flex-wrap">
            {(Object.keys(ROUTE_HR) as Route['kind'][]).map((k) => <Btn key={k} onClick={() => up({ routes: [...p.routes, newRoute(k, `${ROUTE_HR[k]} ${p.routes.filter((x) => x.kind === k).length + 1}`)] })}>+ {ROUTE_HR[k]}</Btn>)}
          </div>
        </Section>
        <Section title="ZAJEDNIČKI ROVOVI" hint="Iskop se obračunava jednom po rovu; cijevi i kabeli u rovu zbrajaju se pojedinačno.">
          {p.trenches.map((t) => (
            <div key={t.id} className="grid grid-cols-[1fr_110px_auto] gap-2 items-end">
              <Text label="Naziv" value={t.label} onChange={(v) => up({ trenches: p.trenches.map((x) => (x.id === t.id ? { ...x, label: v } : x)) })} />
              <Num label="Duljina" unit="m" value={t.lengthM} min={0} onChange={(n) => up({ trenches: p.trenches.map((x) => (x.id === t.id ? { ...x, lengthM: n } : x)) })} />
              <button className="px-3 py-3 rounded-xl text-xs" style={chip(false)} onClick={() => up({ trenches: p.trenches.filter((x) => x.id !== t.id) })}>×</button>
            </div>
          ))}
          <Btn onClick={() => up({ trenches: [...p.trenches, { id: uid(), label: `Rov ${p.trenches.length + 1}`, lengthM: null }] })}>+ Rov</Btn>
        </Section>
      </>}

      {step === 5 && <>
        <Section title="FUNKCIJE">
          <div className="grid gap-2 sm:grid-cols-2">
            {FEATURES.map(([k, l]) => <Toggle key={k} label={l} on={p.features.includes(k)} onChange={(b) => up({ features: b ? [...p.features, k] : p.features.filter((x) => x !== k) })} />)}
          </div>
        </Section>
        <Section title="UGRADBENI ELEMENTI" hint={`Prazno = automatski: skimeri ${design.skimmers.qty} (${design.skimmers.source}), mlaznice ${design.jets.qty} (${design.jets.source}).`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Num label="Skimeri (ručno)" value={p.skimmersManual} min={0} max={20} placeholder="auto" onChange={(n) => up({ skimmersManual: n == null ? null : Math.round(n) })} />
            <Num label="Mlaznice (ručno)" value={p.jetsManual} min={0} max={40} placeholder="auto" onChange={(n) => up({ jetsManual: n == null ? null : Math.round(n) })} />
            <Num label="Podni/zidni usisi" value={p.floorSuctions} min={0} max={10} onChange={(n) => up({ floorSuctions: Math.round(n ?? 0) })} />
            {p.features.includes('lights') && <Num label="Reflektori" value={p.lightsCount} min={0} max={20} onChange={(n) => up({ lightsCount: Math.round(n ?? 0) })} />}
          </div>
        </Section>
        <Section title="FILTER" hint="Gubitak na čistom filteru pri projektnom protoku, iz tehničkog lista proizvođača.">
          <Num label="Gubitak napora na filteru" unit="m" value={p.filterLossM} min={0} max={30} onChange={(n) => up({ filterLossM: n })} />
        </Section>
        <Section title="ELEKTRIČNI POTROŠAČI" hint="Upiši ulaznu električnu snagu i faktor snage iz tehničkog lista. Bez faktora snage struja se ne računa.">
          {p.loads.map((l) => (
            <div key={l.id} className="rounded-xl p-3 space-y-2" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <div className="flex gap-2">
                <input value={l.label} onChange={(e) => up({ loads: p.loads.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)) })} className="flex-1 px-3 py-2.5 rounded-xl" style={inputStyle} />
                <button className="px-3 rounded-xl text-xs" style={chip(false)} onClick={() => up({ loads: p.loads.filter((x) => x.id !== l.id) })}>×</button>
              </div>
              <div className="grid grid-cols-3 gap-2 items-end">
                <Num label="Ulazna snaga" unit="kW" value={l.inputKw} min={0} max={100} onChange={(n) => up({ loads: p.loads.map((x) => (x.id === l.id ? { ...x, inputKw: n } : x)) })} />
                <Num label="cos φ" value={l.powerFactor} min={0.1} max={1} onChange={(n) => up({ loads: p.loads.map((x) => (x.id === l.id ? { ...x, powerFactor: n } : x)) })} />
                <Chips value={String(l.phases) as '1' | '3'} options={{ '1': '1~', '3': '3~' }} onChange={(k) => up({ loads: p.loads.map((x) => (x.id === l.id ? { ...x, phases: k === '3' ? 3 : 1, voltage: k === '3' ? 400 : 230 } : x)) })} />
              </div>
            </div>
          ))}
          <Btn onClick={() => up({ loads: [...p.loads, { id: uid(), label: 'Novi potrošač', inputKw: null, phases: 1, voltage: 230, powerFactor: null }] })}>+ Potrošač</Btn>
        </Section>
      </>}

      {step === 6 && <Result p={p} up={up} design={design} totals={totals} catalog={catalog} setCatalog={setCatalog} />}

      <div className="flex gap-2 justify-between pt-2">
        <Btn onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Natrag</Btn>
        {step < STEPS.length - 1 && <Btn primary onClick={() => setStep(step + 1)}>Dalje: {STEPS[step + 1]}</Btn>}
      </div>
    </div>
  );
}

function Calcs({ d }: { d: ReturnType<typeof computeDesign> }) {
  const rows: [string, string, string][] = [];
  if (d.area.value != null) rows.push(['Površina vode', `${d.area.value} m²`, d.area.formula]);
  if (d.volume.value != null) rows.push(['Volumen vode', `${d.volume.value} m³`, `${d.volume.formula} (${d.volume.source}${d.volume.confirmed ? ', potvrđeno' : ', nepotvrđeno'})`]);
  if (d.flow) rows.push(['Projektni protok', `${d.flow.value} m³/h`, `${d.flow.formula}; T = ${d.flow.inputs.T} h (pravilo ${d.flow.rule})`]);
  if (d.filterArea) rows.push(['Min. površina filtera', `${d.filterArea.value} m²`, `${d.filterArea.formula}; v_f = ${d.filterArea.inputs.v_f} m/h (pravilo ${d.filterArea.rule})`]);
  if (d.filterDiameter) rows.push(['Min. teorijski promjer', `${d.filterDiameter.value} mm`, d.filterDiameter.formula]);
  if (d.filter) rows.push(['Kandidat filtera', d.filter.product.name, `${d.filter.areaM2} m² ${d.filter.areaConfirmed ? '(tehnički list)' : '(idealizirano iz nominalnog Ø – provjeriti)'}`]);
  if (!rows.length) return null;
  return (
    <Section title="PRORAČUN (S FORMULAMA)">
      {rows.map(([a, b, c]) => <div key={a} className="text-sm border-b pb-2" style={{ borderColor: 'rgba(255,255,255,0.06)' }}><div className="flex justify-between gap-3"><span style={{ color: T.muted }}>{a}</span><b className="text-right">{b}</b></div><p className="text-xs" style={{ color: T.faint }}>{c}</p></div>)}
    </Section>
  );
}

function Result({ p, up, design, totals, catalog, setCatalog }: { p: Project; up: (x: Partial<Project>) => void; design: ReturnType<typeof computeDesign>; totals: ReturnType<typeof priceBom>; catalog: Product[]; setCatalog: (c: Product[]) => void }) {
  const [importMsg, setImportMsg] = useState('');
  const critical = design.warnings.some((w) => w.severity === 'kritično');
  const pr = p.pricing; const setPr = (x: Partial<Project['pricing']>) => up({ pricing: { ...pr, ...x } });
  const override = (key: string, o: Partial<Project['overrides'][string]> | null) => {
    const next = { ...p.overrides };
    if (o === null) delete next[key]; else next[key] = { ...next[key], ...o, at: new Date().toISOString() };
    up({ overrides: next });
  };
  const fileName = (s: string) => `${(p.name || 'projekt').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'projekt'} ${s}`;
  const STATUSES: ProjectStatus[] = ['nacrt', 'preliminarno', 'pregledao stručnjak', 'izdano'];

  return <>
    <Calcs d={design} />
    <Section title="HIDRAULIKA (PRELIMINARNO)">
      {design.routes.filter((r) => r.flowM3h != null).map((r) => (
        <div key={r.routeId} className="flex justify-between text-sm"><span style={{ color: T.muted }}>{r.label}</span><span>d{r.odMm ?? '?'} · {r.flowM3h} m³/h · v {r.velocity ?? '—'} m/s · h_f {r.headLossM ?? '—'} m</span></div>
      ))}
      <div className="text-sm pt-2 border-t" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
        Napor (najnepovoljnija grana usisa + povrata + filter): <b>{design.headLoss.totalM != null ? `${design.headLoss.totalM} m` : 'nepotpuno'}</b>
        <p className="text-xs" style={{ color: T.faint }}>Usis {design.headLoss.suctionM ?? '—'} m · povrat {design.headLoss.returnM ?? '—'} m · filter {design.headLoss.filterM ?? 'nije uneseno'} · lokalni gubici nisu uključeni</p>
      </div>
    </Section>
    <Section title="PUMPA I FILTER (KANDIDATI IZ KATALOGA)" hint="Eliminacija prema zahtjevu, zatim rangiranje: potvrđena krivulja, manja ulazna snaga, niža cijena.">
      {design.pumps.length === 0 && <p className="text-sm" style={{ color: T.muted }}>Nema pumpe u katalogu koja zadovoljava zahtjev.</p>}
      {design.pumps.slice(0, 3).map((o, i) => (
        <div key={o.product.sku} className="text-sm"><b>{i === 0 ? 'Odabrano: ' : 'Alternativa: '}</b>{o.product.name}<p className="text-xs" style={{ color: T.faint }}>{o.status} · {o.reason}</p></div>
      ))}
      {design.filterAlternative && <div className="text-sm pt-2"><b>Alternativni filter: </b>{design.filterAlternative.product.name}<p className="text-xs" style={{ color: T.faint }}>{design.filterAlternative.areaM2} m² {design.filterAlternative.areaConfirmed ? '(tehnički list)' : '(idealizirano)'}</p></div>}
    </Section>
    <Section title="ELEKTRO (PRELIMINARNO)">
      {design.electric.perLoad.map((l) => <div key={l.id} className="flex justify-between text-sm"><span style={{ color: T.muted }}>{l.label}</span><span>{l.kw ?? '—'} kW · {l.phases}~ · {l.currentA != null ? `${l.currentA} A` : 'struja nije izračunata'}</span></div>)}
      <p className="text-sm">Ukupno uneseno: <b>{design.electric.knownKw} kW</b>{design.electric.missing ? ` · ${design.electric.missing} potrošača bez snage` : ''}</p>
    </Section>
    <Section title={`UPOZORENJA (${design.warnings.length})`}>
      {[...design.warnings].sort((a, b) => ['kritično', 'upozorenje', 'info'].indexOf(a.severity) - ['kritično', 'upozorenje', 'info'].indexOf(b.severity)).map((w, i) => (
        <p key={i} className="text-sm pl-3" style={{ borderLeft: `3px solid ${SEV_COLOR[w.severity]}` }}><b style={{ color: SEV_COLOR[w.severity] }}>{w.severity}</b> · {w.text}</p>
      ))}
    </Section>
    <Section title="TROŠKOVNIK" hint="Količinu možeš ručno promijeniti; ručne izmjene ostaju označene i ne prepisuju se ponovnim izračunom.">
      <div className="space-y-2">
        {totals.lines.map((l) => (
          <div key={l.key} className="rounded-xl p-3 text-sm" style={{ background: 'rgba(255,255,255,0.03)' }}>
            <div className="flex justify-between gap-2"><b>{l.name}</b><span className="whitespace-nowrap">{eur(l.saleTotal)}</span></div>
            <p className="text-xs mt-0.5" style={{ color: T.faint }}>{l.category}{l.sku ? ` · ${l.sku}` : ''} · {l.qtyStatus} · {l.qtySource}</p>
            <p className="text-xs" style={{ color: T.faint }}>Nabava/JM {eur(l.purchaseUnit)} · prodaja/JM {eur(l.saleUnit)} · {l.priceSource}{l.demo ? ' · DEMO artikl' : ''}</p>
            <div className="flex gap-2 items-end mt-2">
              <div className="w-28"><Num label={`Količina (${l.unit})`} value={l.qty} min={0} onChange={(n) => override(l.key, { qty: n })} /></div>
              {p.overrides[l.key] && <button className="px-3 py-3 rounded-xl text-xs" style={chip(false)} onClick={() => override(l.key, null)}>Vrati izračun</button>}
              <button className="px-3 py-3 rounded-xl text-xs" style={chip(false)} onClick={() => override(l.key, { removed: true })}>Ukloni</button>
            </div>
          </div>
        ))}
        {Object.entries(p.overrides).filter(([, o]) => o.removed).map(([k]) => <button key={k} className="px-3 py-2 rounded-xl text-xs mr-2" style={chip(false)} onClick={() => override(k, null)}>Vrati uklonjenu stavku: {k}</button>)}
      </div>
    </Section>
    <Section title="CIJENE">
      <Chips value={pr.mode} options={{ markup: 'Markup na nabavu', margin: 'Ciljana bruto marža' }} onChange={(k) => setPr({ mode: k })} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {pr.mode === 'markup' ? <Num label="Markup" unit="%" value={pr.markupPct} min={0} max={500} onChange={(n) => setPr({ markupPct: n ?? 0 })} />
          : <Num label="Marža" unit="%" value={pr.marginPct} min={0} max={95} onChange={(n) => setPr({ marginPct: n ?? 0 })} />}
        <Num label="PDV" unit="%" value={pr.vatPct} min={0} max={50} onChange={(n) => setPr({ vatPct: n ?? 0 })} />
        <Num label="Rezerva" unit="%" value={pr.reservePct} min={0} max={50} onChange={(n) => setPr({ reservePct: n ?? 0 })} />
        <Num label="Sati montaže" unit="h" value={pr.laborHours} min={0} onChange={(n) => setPr({ laborHours: n })} />
        <Num label="Satnica (prodajna)" unit="€/h" value={pr.laborRate} min={0} onChange={(n) => setPr({ laborRate: n })} />
        <Num label="Put / transport" unit="€" value={pr.travel} min={0} onChange={(n) => setPr({ travel: n })} />
        <Num label="Valjanost ponude" unit="dana" value={pr.validityDays} min={1} onChange={(n) => setPr({ validityDays: n ?? 30 })} />
      </div>
      <div className="text-sm space-y-1 pt-2">
        <Row a="Nabava (poznate stavke, interno)" b={eur(totals.purchaseKnown)} />
        <Row a="Prodaja stavki" b={eur(totals.saleKnown)} />
        <Row a="Rad" b={eur(totals.labor)} />
        <Row a="Rezerva" b={eur(totals.reserve)} />
        <Row a="Put" b={eur(totals.travel)} />
        <Row a="Osnovica bez PDV-a" b={eur(totals.net)} bold />
        <Row a={`PDV ${pr.vatPct} %`} b={eur(totals.vat)} />
        <Row a="Ukupno s PDV-om" b={eur(totals.gross)} bold />
        <p className="text-xs pt-1" style={{ color: totals.complete ? T.green : SEV_COLOR.upozorenje }}>
          {totals.complete ? 'Sve stavke imaju cijenu i količinu (popis još nije tehnički verificiran).' : `Međuzbroj poznatih stavki. ${totals.missingPrices} stavki bez cijene, ${totals.missingQty} bez količine: ovo nije ponuda.`}
        </p>
        <p className="text-xs" style={{ color: T.faint }}>Dobit se ne prikazuje dok nisu uneseni svi troškovi (rad, režije, put).</p>
      </div>
    </Section>
    <Section title="KATALOG I CJENICI" hint="CSV zaglavlje: sku;naziv;proizvodjac;dobavljac;kategorija;jm;kataloska;rabat;neto;verzija;vrijedi_od;promjer_filtera;povrsina_filtera;max_protok;od;id;kw;faze">
      <p className="text-sm" style={{ color: T.muted }}>{catalog.filter((x) => !x.demo).length} uvezenih artikala · {catalog.filter((x) => x.demo).length} DEMO artikala bez cijena</p>
      <label className="inline-block px-4 py-3 rounded-xl text-sm font-semibold cursor-pointer" style={chip(false)}>
        Uvezi CSV cjenik
        <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          const r = importCsv(await f.text());
          if (r.products.length) {
            const prev = (() => { try { return JSON.parse(localStorage.getItem(CAT_KEY) || '[]'); } catch { return []; } })();
            const imported = mergeCatalog(prev, r.products);
            try { localStorage.setItem(CAT_KEY, JSON.stringify(imported)); } catch { /* kvota */ }
            setCatalog(mergeCatalog(DEMO_CATALOG, imported));
          }
          setImportMsg(`Uvezeno ${r.products.length} artikala.${r.errors.length ? ` Greške: ${r.errors.slice(0, 5).map((x) => `red ${x.row}: ${x.message}`).join('; ')}${r.errors.length > 5 ? ' …' : ''}` : ''}`);
        }} />
      </label>
      {importMsg && <p className="text-xs" style={{ color: T.muted }}>{importMsg}</p>}
    </Section>
    <Section title="STATUS I IZVOZ">
      <div className="flex gap-2 flex-wrap">
        {STATUSES.map((s) => <button key={s} disabled={s === 'izdano' && (critical || !totals.complete)} onClick={() => up({ status: s })} className="px-3 py-2 rounded-full text-xs" style={{ ...chip(p.status === s), opacity: s === 'izdano' && (critical || !totals.complete) ? 0.4 : 1 }}>{s}</button>)}
      </div>
      {(critical || !totals.complete) && <p className="text-xs" style={{ color: T.faint }}>Status „izdano“ nije moguć dok postoje kritična upozorenja ili stavke bez cijene.</p>}
      <div className="flex gap-2 flex-wrap">
        <Btn onClick={() => download(`${fileName('interni troskovnik')}.csv`, internalCsv(p, totals))}>Interni troškovnik CSV</Btn>
        <Btn onClick={() => download(`${fileName('narudzbenica')}.csv`, supplierCsv(totals))}>Narudžbenica po dobavljaču CSV</Btn>
        <Btn primary onClick={() => openInvestorOffer(p, design, totals)}>Ponuda investitoru (ispis / PDF)</Btn>
      </div>
    </Section>
  </>;
}

const Row = ({ a, b, bold }: { a: string; b: string; bold?: boolean }) => <div className="flex justify-between"><span style={{ color: T.muted }}>{a}</span>{bold ? <b>{b}</b> : <span>{b}</span>}</div>;
