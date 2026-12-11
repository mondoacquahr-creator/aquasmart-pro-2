import React, { useState } from 'react';
import { T } from '../lib/theme';
import { ELBE_LINES, LABELS, swatchUrl, findLiner, suggestCounts } from '../lib/elbeLiners';
import type { CustomSpec } from '../lib/elbeLiners';

export const chip = (on: boolean): React.CSSProperties => ({
  background: on ? `${T.cyan}18` : 'rgba(255,255,255,0.04)',
  color: on ? T.cyan : T.muted,
  border: `1px solid ${on ? `${T.cyan}66` : 'rgba(255,255,255,0.08)'}`,
});

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-widest mb-2" style={{ color: T.faint }}>{title}</p>
      {children}
    </div>
  );
}

export function Chips<K extends string>({ value, options, onChange }: { value: K; options: Record<K, string>; onChange: (k: K) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(options) as K[]).map((k) => (
        <button key={k} type="button" onClick={() => onChange(k)}
          className="px-4 py-2 rounded-full text-sm font-medium transition-all" style={chip(value === k)}>
          {options[k]}
        </button>
      ))}
    </div>
  );
}

function Counter({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-label={`Manje: ${label}`} onClick={() => onChange(Math.max(min, value - 1))}
        className="w-10 h-10 rounded-full text-lg font-bold" style={chip(false)}>−</button>
      <span className="w-8 text-center text-lg font-bold">{value}</span>
      <button type="button" aria-label={`Više: ${label}`} onClick={() => onChange(Math.min(max, value + 1))}
        className="w-10 h-10 rounded-full text-lg font-bold" style={chip(false)}>+</button>
    </div>
  );
}

function NumField({ label, value, onChange, min, max }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number }) {
  const [txt, setTxt] = useState(String(value).replace('.', ','));
  return (
    <label className="block">
      <span className="text-xs font-semibold mb-1 block" style={{ color: T.faint }}>{label}</span>
      <input
        inputMode="decimal" value={txt}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = Number(e.target.value.replace(',', '.'));
          if (n >= min && n <= max) onChange(Math.round(n * 10) / 10);
        }}
        className="w-full px-4 py-3 rounded-xl text-white"
        style={{ background: T.inputBg, border: T.inputBorder, fontSize: '16px', outline: 'none' }}
      />
    </label>
  );
}

export function CustomPoolForm({ spec, onChange, onNext }: { spec: CustomSpec; onChange: (s: CustomSpec) => void; onNext: () => void }) {
  const set = <K extends keyof CustomSpec>(k: K, v: CustomSpec[K]) => onChange({ ...spec, [k]: v });
  const current = findLiner(spec.linerId);
  const [lineKey, setLineKey] = useState(current?.line.key || ELBE_LINES[0].key);
  const line = ELBE_LINES.find((x) => x.key === lineKey) || ELBE_LINES[0];
  const tip = suggestCounts(spec.length, spec.width);
  const valid = spec.length >= 2 && spec.length <= 30 && spec.width >= 1.5 && spec.width <= 15 && spec.depth >= 0.8 && spec.depth <= 3;

  const setSize = (patch: Partial<CustomSpec>) => {
    const next = { ...spec, ...patch };
    const t = suggestCounts(next.length, next.width);
    onChange({ ...next, skimmers: t.skimmers, jets: t.jets, lights: next.lights === 0 ? 0 : t.lights });
  };

  return (
    <div className="space-y-6">
      <Section title="OBLIK">
        <Chips value={spec.shape} options={LABELS.shape} onChange={(v) => set('shape', v)} />
      </Section>

      <Section title="DIMENZIJE (m)">
        <div className="grid grid-cols-3 gap-3">
          <NumField label="Dužina" value={spec.length} min={2} max={30} onChange={(n) => setSize({ length: n })} />
          <NumField label="Širina" value={spec.width} min={1.5} max={15} onChange={(n) => setSize({ width: n })} />
          <NumField label="Dubina" value={spec.depth} min={0.8} max={3} onChange={(n) => set('depth', n)} />
        </div>
      </Section>

      <Section title="SUSTAV">
        <Chips value={spec.system} options={LABELS.system} onChange={(v) => set('system', v)} />
      </Section>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        {spec.system === 'skimmer' && (
          <Section title={`SKIMMERI · preporuka ${tip.skimmers}`}>
            <Counter label="skimmeri" value={spec.skimmers} min={1} max={4} onChange={(n) => set('skimmers', n)} />
          </Section>
        )}
        <Section title={`MLAZNICE · preporuka ${tip.jets}`}>
          <Counter label="mlaznice" value={spec.jets} min={1} max={10} onChange={(n) => set('jets', n)} />
        </Section>
        <Section title={`REFLEKTORI · preporuka ${tip.lights}`}>
          <Counter label="reflektori" value={spec.lights} min={0} max={6} onChange={(n) => set('lights', n)} />
        </Section>
      </div>

      {spec.lights > 0 && (
        <Section title="BOJA RASVJETE">
          <Chips value={spec.lightColor} options={LABELS.lightColor} onChange={(v) => set('lightColor', v)} />
        </Section>
      )}

      <Section title="STEPENICE">
        <Chips value={spec.stairs} options={LABELS.stairs} onChange={(v) => set('stairs', v)} />
      </Section>

      <Section title="RUB BAZENA">
        <Chips value={spec.coping} options={LABELS.coping} onChange={(v) => set('coping', v)} />
      </Section>

      <Section title="FOLIJA · ELBE POOL SURFACE">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {ELBE_LINES.map((ln) => (
            <button key={ln.key} type="button" onClick={() => setLineKey(ln.key)}
              className="px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap" style={chip(ln.key === lineKey)}>
              {ln.name}
            </button>
          ))}
        </div>
        <p className="text-xs mb-3" style={{ color: T.faint }}>{line.note}</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {line.liners.map((ln) => {
            const on = spec.linerId === ln.id;
            return (
              <button key={ln.id} type="button" onClick={() => set('linerId', ln.id)} className="text-left">
                <div className="rounded-xl overflow-hidden" style={{ aspectRatio: '1', border: on ? `2px solid ${T.cyan}` : '2px solid transparent' }}>
                  <img src={swatchUrl(ln.id)} alt={`ELBE ${line.name} ${ln.name}`} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <p className="text-xs mt-1 font-semibold" style={{ color: on ? T.cyan : T.muted }}>{ln.name}</p>
              </button>
            );
          })}
        </div>
        <p className="text-xs mt-2" style={{ color: T.faint }}>Uzorci iz ELBE kataloga 2027. Boja na zaslonu može odstupati od stvarne folije.</p>
      </Section>

      <Section title="DOBA DANA">
        <Chips value={spec.time} options={LABELS.time} onChange={(v) => set('time', v)} />
      </Section>

      <button
        type="button" onClick={onNext} disabled={!valid}
        className="w-full py-4 rounded-2xl font-semibold text-lg transition-all"
        style={valid
          ? { background: T.accent, color: '#000000', boxShadow: '0 8px 30px rgba(79,195,240,0.35)' }
          : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.2)', cursor: 'not-allowed' }}
      >
        Dalje: označi mjesto
      </button>
      {!valid && <p className="text-xs text-center" style={{ color: T.faint }}>Dužina 2–30 m, širina 1,5–15 m, dubina 0,8–3 m.</p>}
    </div>
  );
}
