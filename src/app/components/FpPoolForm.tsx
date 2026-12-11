import React, { useState } from 'react';
import { T } from '../lib/theme';
import { fmtPrice } from '../lib/poolPrices';
import { chip, Section, Chips } from './CustomPoolForm';
import { CF_LINES, FP_MODELS, FP_LABELS, cfSwatchUrl, findCfLiner } from '../lib/fpPools';
import type { FpSpec } from '../lib/fpPools';

const fmt = (n: number) => n.toFixed(2).replace('.', ',');

export function FpPoolForm({ spec, onChange, onNext }: { spec: FpSpec; onChange: (s: FpSpec) => void; onNext: () => void }) {
  const set = <K extends keyof FpSpec>(k: K, v: FpSpec[K]) => onChange({ ...spec, [k]: v });
  const model = FP_MODELS.find((m) => m.key === spec.model) || FP_MODELS[0];
  const [shape, setShape] = useState<'oval' | 'rect'>(model.shape);
  const models = FP_MODELS.filter((m) => m.shape === shape);
  const current = findCfLiner(spec.linerId);
  const [lineKey, setLineKey] = useState(current?.line.key || CF_LINES[0].key);
  const line = CF_LINES.find((x) => x.key === lineKey) || CF_LINES[0];

  return (
    <div className="space-y-6">
      <Section title="OBLIK">
        <Chips value={shape} options={{ oval: 'Ovalni', rect: 'Pravokutni' }}
          onChange={(v) => { setShape(v); const first = FP_MODELS.find((m) => m.shape === v); if (first) set('model', first.key); }} />
      </Section>

      <Section title="DIMENZIJA (m)">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {models.map((m) => {
            const on = m.key === spec.model;
            return (
              <button key={m.key} type="button" onClick={() => set('model', m.key)}
                className="px-3 py-3 rounded-xl text-left transition-all" style={chip(on)}>
                <span className="block text-sm font-bold">{fmt(m.length)} × {fmt(m.width)}</span>
                <span className="block text-xs mt-0.5" style={{ color: on ? T.cyan : T.faint }}>od {fmtPrice(m.price)}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs mt-2" style={{ color: T.faint }}>Cijena uključuje bazen, osnovnu opremu, montažu i montažni materijal. Građevinski radovi i folija iz ponude ispod plaćaju se zasebno.</p>
      </Section>

      <Section title="UGRADNJA">
        <Chips value={spec.install} options={FP_LABELS.install} onChange={(v) => set('install', v)} />
      </Section>

      {spec.install !== 'above' && (
        <Section title="RUB BAZENA">
          <Chips value={spec.coping} options={FP_LABELS.coping} onChange={(v) => set('coping', v)} />
        </Section>
      )}

      <Section title="FOLIJA · CF GROUP, UZ NADOPLATU">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {CF_LINES.map((ln) => (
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
                  <img src={cfSwatchUrl(ln.id)} alt={`${line.name} ${ln.name}`} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <p className="text-xs mt-1 font-semibold" style={{ color: on ? T.cyan : T.muted }}>{ln.name}</p>
              </button>
            );
          })}
        </div>
        <p className="text-xs mt-2" style={{ color: T.faint }}>Folije se rade po mjeri bazena i vare laserski u tvornici, isporuka oko 3–4 tjedna. Boja na zaslonu može odstupati od stvarne folije.</p>
      </Section>

      <Section title="DOBA DANA">
        <Chips value={spec.time} options={FP_LABELS.time} onChange={(v) => set('time', v)} />
      </Section>

      <button
        type="button" onClick={onNext}
        className="w-full py-4 rounded-2xl font-semibold text-lg transition-all"
        style={{ background: T.accent, color: '#000000', boxShadow: '0 8px 30px rgba(79,195,240,0.35)' }}
      >
        Dalje: označi mjesto
      </button>
    </div>
  );
}
