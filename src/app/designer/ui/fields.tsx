import React, { useEffect, useState } from 'react';
import { T } from '../../lib/theme';

export const chip = (on: boolean): React.CSSProperties => ({
  background: on ? `${T.cyan}18` : 'rgba(255,255,255,0.04)',
  color: on ? T.cyan : T.muted,
  border: `1px solid ${on ? `${T.cyan}66` : 'rgba(255,255,255,0.1)'}`,
});
export const card: React.CSSProperties = { background: T.cardBg, border: T.cardBorder };
export const inputStyle: React.CSSProperties = { background: T.inputBg, border: T.inputBorder, fontSize: 16, outline: 'none', color: '#fff' };

export function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl p-4 space-y-3" style={card}>
      <p className="text-xs font-semibold tracking-widest" style={{ color: T.faint }}>{title}</p>
      {children}
      {hint && <p className="text-xs" style={{ color: T.faint }}>{hint}</p>}
    </div>
  );
}

export function Chips<K extends string>({ value, options, onChange }: { value: K; options: Record<K, string>; onChange: (k: K) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(options) as K[]).map((k) => (
        <button key={k} type="button" onClick={() => onChange(k)} className="px-4 py-2.5 rounded-full text-sm font-medium" style={chip(value === k)}>{options[k]}</button>
      ))}
    </div>
  );
}

/** Broj: prazno polje = null (nije isto što i nula). Prihvaća decimalni zarez. */
export function Num({ label, value, onChange, min, max, unit, placeholder }: { label: string; value: number | null; onChange: (n: number | null) => void; min?: number; max?: number; unit?: string; placeholder?: string }) {
  const show = (v: number | null) => (v == null ? '' : String(v).replace('.', ','));
  const [txt, setTxt] = useState(show(value));
  const [err, setErr] = useState('');
  useEffect(() => { const n = Number(txt.replace(',', '.')); if (value !== (txt === '' ? null : n)) setTxt(show(value)); }, [value]); // eslint-disable-line
  return (
    <label className="block">
      <span className="text-xs font-semibold mb-1 block" style={{ color: T.faint }}>{label}{unit ? ` (${unit})` : ''}</span>
      <input inputMode="decimal" value={txt} placeholder={placeholder ?? '—'}
        onChange={(e) => {
          const t = e.target.value; setTxt(t);
          if (t.trim() === '') { setErr(''); onChange(null); return; }
          const n = Number(t.replace(',', '.'));
          if (!Number.isFinite(n)) { setErr('Upiši broj'); return; }
          if (min != null && n < min) { setErr(`Najmanje ${min}`); return; }
          if (max != null && n > max) { setErr(`Najviše ${max}`); return; }
          setErr(''); onChange(n);
        }}
        className="w-full px-3 py-3 rounded-xl" style={{ ...inputStyle, borderColor: err ? '#FF6B6B' : undefined }} />
      {err && <span className="text-xs" style={{ color: '#FF6B6B' }}>{err}</span>}
    </label>
  );
}

export function Text({ label, value, onChange, multiline, options }: { label: string; value: string; onChange: (s: string) => void; multiline?: boolean; options?: string[] }) {
  const listId = options ? `dl-${label.replace(/\W+/g, '-')}` : undefined;
  return (
    <label className="block">
      <span className="text-xs font-semibold mb-1 block" style={{ color: T.faint }}>{label}</span>
      {multiline
        ? <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="w-full px-3 py-3 rounded-xl" style={inputStyle} />
        : <input value={value} list={listId} onChange={(e) => onChange(e.target.value)} className="w-full px-3 py-3 rounded-xl" style={inputStyle} />}
      {options && <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
    </label>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (b: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="flex items-center justify-between w-full px-4 py-3 rounded-xl text-sm font-medium" style={chip(on)}>
      <span>{label}</span><span>{on ? 'Da' : 'Ne'}</span>
    </button>
  );
}

export const Btn = ({ children, onClick, primary, disabled }: { children: React.ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled}
    className="px-4 py-3 rounded-xl text-sm font-semibold"
    style={primary ? { background: disabled ? 'rgba(255,255,255,0.06)' : T.accent, color: disabled ? 'rgba(255,255,255,0.3)' : '#000' } : chip(false)}>
    {children}
  </button>
);
