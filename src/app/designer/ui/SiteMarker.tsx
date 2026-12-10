import React, { useRef, useState } from 'react';
import { T } from '../../lib/theme';
import type { Marks, Pt } from '../engine/types';
import { chip } from './fields';

type Mode = 'pool' | 'plant' | 'power' | 'drain' | 'water';
const MODES: Record<Mode, string> = { pool: 'Bazen · 4 kuta', plant: 'Strojarnica', power: 'Priključak struje', drain: 'Odvod', water: 'Priključak vode' };
const COLORS: Record<Exclude<Mode, 'pool'>, string> = { plant: '#FFD60A', power: '#FF9F0A', drain: '#A0846F', water: '#5CE1E6' };
const LETTER: Record<Exclude<Mode, 'pool'>, string> = { plant: 'S', power: 'E', drain: 'O', water: 'V' };

const orderQuad = (pts: Pt[]) => {
  if (pts.length !== 4) return pts;
  const cx = pts.reduce((a, p) => a + p.x, 0) / 4, cy = pts.reduce((a, p) => a + p.y, 0) / 4;
  return [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
};

/** Označavanje na fotografiji. Točke su normalizirane (0–1) i nikad se ne pretvaraju u metre bez kalibracije. */
export function SiteMarker({ photo, marks, onPhoto, onMarks }: { photo?: string; marks: Marks; onPhoto: (dataUrl: string) => void; onMarks: (m: Marks) => void }) {
  const [mode, setMode] = useState<Mode>('pool');
  const [history, setHistory] = useState<Marks[]>([]);
  const [zoom, setZoom] = useState(1);
  const imgRef = useRef<HTMLImageElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const down = useRef<{ x: number; y: number } | null>(null);

  const load = (f: File) => {
    if (!/^image\//.test(f.type)) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Ponovno iscrtavanje na canvasu uklanja EXIF (i GPS lokaciju) i smanjuje sliku
        const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        onPhoto(c.toDataURL('image/jpeg', 0.82));
        setHistory([]); onMarks({ pool: [] });
      };
      img.src = String(rd.result);
    };
    rd.readAsDataURL(f);
  };

  const tap = (e: React.PointerEvent) => {
    const d = down.current; down.current = null;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return; // pomicanje, ne dodir
    const el = imgRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const p = { x: Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1), y: Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1) };
    setHistory((h) => [...h, marks]);
    if (mode === 'pool') {
      if (marks.pool.length >= 4) return;
      const pool = [...marks.pool, p];
      onMarks({ ...marks, pool: orderQuad(pool) });
      if (pool.length === 4) setMode('plant');
    } else onMarks({ ...marks, [mode]: p });
  };

  const undo = () => { const h = [...history]; const last = h.pop(); if (last) { setHistory(h); onMarks(last); } };
  const center = marks.pool.length ? { x: marks.pool.reduce((a, p) => a + p.x, 0) / marks.pool.length, y: marks.pool.reduce((a, p) => a + p.y, 0) / marks.pool.length } : null;

  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
      <div className="flex gap-2 flex-wrap">
        <button type="button" onClick={() => fileRef.current?.click()} className="px-4 py-3 rounded-xl text-sm font-semibold" style={{ background: T.accent, color: '#000' }}>{photo ? 'Nova fotografija' : 'Fotografiraj ili učitaj teren'}</button>
        {photo && <>
          <button type="button" onClick={undo} disabled={!history.length} className="px-4 py-3 rounded-xl text-sm" style={chip(false)}>Poništi</button>
          <button type="button" onClick={() => { setHistory((h) => [...h, marks]); onMarks({ pool: [] }); setMode('pool'); }} className="px-4 py-3 rounded-xl text-sm" style={chip(false)}>Očisti</button>
          <button type="button" onClick={() => setZoom((z) => (z >= 2 ? 1 : z + 0.5))} className="px-4 py-3 rounded-xl text-sm" style={chip(false)}>Zum {zoom}×</button>
        </>}
      </div>
      {photo && <>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(Object.keys(MODES) as Mode[]).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className="px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap" style={chip(mode === m)}>
              {MODES[m]}{m === 'pool' ? ` (${marks.pool.length}/4)` : marks[m] ? ' ✓' : ''}
            </button>
          ))}
        </div>
        <div className="rounded-2xl overflow-auto" style={{ maxHeight: '70vh' }}>
          <div className="relative select-none" style={{ width: `${zoom * 100}%`, touchAction: zoom > 1 ? 'pan-x pan-y' : 'none' }} onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={tap}>
            <img ref={imgRef} src={photo} alt="Teren" className="w-full block pointer-events-none" draggable={false} />
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
              {marks.pool.length > 1 && (marks.pool.length === 4
                ? <polygon points={marks.pool.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill={`${T.cyan}33`} stroke={T.cyan} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                : <polyline points={marks.pool.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill="none" stroke={T.cyan} strokeWidth={2} vectorEffect="non-scaling-stroke" />)}
              {center && (['plant', 'power', 'drain', 'water'] as const).map((k) => {
                const p = marks[k]; if (!p) return null;
                const from = k === 'plant' ? center : marks.plant; if (!from) return null;
                return <line key={k} x1={from.x * 100} y1={from.y * 100} x2={p.x * 100} y2={p.y * 100} stroke={COLORS[k]} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />;
              })}
            </svg>
            {marks.pool.map((p, i) => <span key={i} className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full text-xs font-bold flex items-center justify-center pointer-events-none" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, background: T.cyan, color: '#000' }}>{i + 1}</span>)}
            {(['plant', 'power', 'drain', 'water'] as const).map((k) => marks[k] && (
              <span key={k} className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full text-xs font-bold flex items-center justify-center pointer-events-none" style={{ left: `${marks[k]!.x * 100}%`, top: `${marks[k]!.y * 100}%`, background: COLORS[k], color: '#000', border: '2px solid #fff' }}>{LETTER[k]}</span>
            ))}
          </div>
        </div>
        <p className="text-xs" style={{ color: T.faint }}>Linije su shematske i nisu u mjerilu. Fotografija nije mjerni instrument: stvarne duljine unosiš u koraku „Trase“. Fotografija ostaje na ovom uređaju, a lokacija iz EXIF-a se uklanja.</p>
      </>}
    </div>
  );
}
