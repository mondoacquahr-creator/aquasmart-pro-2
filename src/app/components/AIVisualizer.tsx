import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Camera, Upload, ChevronLeft, RotateCcw, Download, Share2, Send, Loader2, Image as ImageIcon } from 'lucide-react';
import { getCatalog, visualize, sendInquiry } from '../lib/vizApi';
import type { Pool } from '../lib/vizApi';
import { EquipmentSuggestionCard } from './EquipmentSuggestionCard';
import { priceFor, fmtPrice } from '../lib/poolPrices';
import { T } from '../lib/theme';
import { CustomPoolForm } from './CustomPoolForm';
import { DEFAULT_SPEC, specSummary, swatchUrl, findLiner } from '../lib/elbeLiners';
import type { CustomSpec } from '../lib/elbeLiners';
import { FpPoolForm } from './FpPoolForm';
import { DEFAULT_FP, fpSummary, cfSwatchUrl, findCfLiner } from '../lib/fpPools';
import type { FpSpec } from '../lib/fpPools';

// Točka označena na fotografiji, u udjelima širine i visine (0–1).
interface Pt {
  x: number;
  y: number;
}

// Poreda 4 točke oko težišta, da obris nikad nije prekrižen.
const orderQuad = (pts: Pt[]): Pt[] => {
  if (pts.length !== 4) return pts;
  const cx = pts.reduce((a, p) => a + p.x, 0) / 4;
  const cy = pts.reduce((a, p) => a + p.y, 0) / 4;
  return [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
};

interface VisualizeResult {
  images: string[];
  remaining: number;
}

const SURROUNDS = [
  { key: 'keep', label: 'Zadrži postojeće' },
  { key: 'grass', label: 'Travnjak' },
  { key: 'deck', label: 'Drveni deck' },
  { key: 'stone', label: 'Kamen' },
];

const LOADING_TEXTS = [
  'AI slaže bazen u vašu parcelu…',
  'Usklađujemo perspektivu i sjene…',
  'Još samo trenutak…',
];

type Step = 1 | 2 | 3 | 4;

const cardStyle = { background: T.cardBg, border: T.cardBorder };
const errorStyle = { background: 'rgba(255,59,48,0.1)', border: '1px solid rgba(255,59,48,0.3)', color: '#FF3B30' };

export function AIVisualizer({ onManual, onOpenShop }: { onManual: () => void; onOpenShop?: () => void }) {
  const [step, setStep] = useState<Step>(1);
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior }); }, [step]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoAspect, setPhotoAspect] = useState<number>(4 / 3);
  const [pools, setPools] = useState<Pool[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [selectedPool, setSelectedPool] = useState<Pool | null>(null);
  // Betonski bazen po mjeri (umjesto modela iz kataloga)
  const [custom, setCustom] = useState(false);
  const [spec, setSpec] = useState<CustomSpec>(DEFAULT_SPEC);
  // Montažni FP bazen s izborom CF folije
  const [fp, setFp] = useState(false);
  const [fpSpec, setFpSpec] = useState<FpSpec>(DEFAULT_FP);
  const [points, setPoints] = useState<Pt[]>([]);
  const quadReady = points.length === 4;
  const [surround, setSurround] = useState('keep');
  const [variants, setVariants] = useState(2);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [result, setResult] = useState<VisualizeResult | null>(null);
  const [selectedImage, setSelectedImage] = useState('');
  const [sliderValue, setSliderValue] = useState(50);
  const [showInquiry, setShowInquiry] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({ name: '', phone: '', email: '', location: '', note: '' });
  const [inquiryError, setInquiryError] = useState('');
  const [inquiryLoading, setInquiryLoading] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState(false);
  const [loadingTextIdx, setLoadingTextIdx] = useState(0);

  useEffect(() => {
    if (step !== 2) return;
    setCatalogLoading(true);
    getCatalog()
      .then((data: any) => {
        const arr = Array.isArray(data) ? data : (data?.pools ?? []);
        setPools(arr.filter((p: Pool) => p.active !== false));
      })
      .catch(() => setPools([]))
      .finally(() => setCatalogLoading(false));
  }, [step]);

  useEffect(() => {
    if (!generating) return;
    const id = setInterval(() => setLoadingTextIdx(i => (i + 1) % LOADING_TEXTS.length), 3500);
    return () => clearInterval(id);
  }, [generating]);

  const handleFileSelect = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = e => {
      const src = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = maxDim / Math.max(width, height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
        setPhotoAspect(width / height);
        setPhotoUrl(canvas.toDataURL('image/jpeg', 0.85));
        setStep(2);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }, []);

  // Step 3: označavanje 4 kuta bazena
  const imgRef = useRef<HTMLImageElement>(null);
  const dragIdx = useRef<number | null>(null);

  const relPos = (e: React.PointerEvent): Pt | null => {
    const el = imgRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1),
      y: Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const pos = relPos(e);
    const el = imgRef.current;
    if (!pos || !el) return;
    const r = el.getBoundingClientRect();
    // Dodir blizu postojeće točke = povlačenje te točke.
    const near = points.findIndex(p => Math.hypot((p.x - pos.x) * r.width, (p.y - pos.y) * r.height) < 28);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (near >= 0) {
      dragIdx.current = near;
    } else if (points.length < 4) {
      const next = [...points, pos];
      setPoints(next.length === 4 ? orderQuad(next) : next);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (dragIdx.current === null) return;
    const pos = relPos(e);
    if (!pos) return;
    const i = dragIdx.current;
    setPoints(ps => ps.map((p, j) => (j === i ? pos : p)));
  };

  const onPointerUp = () => {
    if (dragIdx.current !== null) setPoints(ps => orderQuad(ps));
    dragIdx.current = null;
  };

  const handleGenerate = async () => {
    if (!photoUrl || (!selectedPool && !custom && !fp) || !quadReady) return;
    setGenError('');
    setGenerating(true);
    try {
      const img = new Image();
      img.src = photoUrl;
      await new Promise<void>(resolve => { img.onload = () => resolve(); });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);

      const lw = Math.max(4, Math.round(img.naturalWidth * 0.006));
      ctx.strokeStyle = '#FF0000';
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach((p, i) => {
        const X = p.x * img.naturalWidth, Y = p.y * img.naturalHeight;
        if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
      });
      ctx.closePath();
      ctx.stroke();

      const markedImage = canvas.toDataURL('image/jpeg', 0.9);
      let res;
      if (custom || fp) {
        const linerSwatch = await fetch(fp ? cfSwatchUrl(fpSpec.linerId) : swatchUrl(spec.linerId))
          .then(r => (r.ok ? r.blob() : null))
          .then(b => b && new Promise<string>(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(b); }))
          .catch(() => null);
        res = await visualize(fp ? { markedImage, fp: fpSpec, linerSwatch, surround, variants } : { markedImage, custom: spec, linerSwatch, surround, variants });
      } else {
        res = await visualize({ markedImage, poolId: selectedPool!.id, surround, variants });
      }
      setResult(res);
      setSelectedImage(res.images?.[0] ?? '');
      setStep(4);
    } catch (err: any) {
      setGenError(err.message || 'Greška pri generiranju vizualizacije.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = selectedImage;
    a.download = 'mondo-acqua-vizualizacija.png';
    a.click();
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        const blob = await fetch(selectedImage).then(r => r.blob());
        const file = new File([blob], 'mondo-acqua-vizualizacija.png', { type: 'image/png' });
        await navigator.share({ files: [file], title: 'Mondo Acqua vizualizacija bazena' });
        return;
      } catch {
        // fallback
      }
    }
    handleDownload();
  };

  const handleInquirySubmit = async () => {
    if (!inquiryForm.name.trim() || (!inquiryForm.phone.trim() && !inquiryForm.email.trim())) {
      setInquiryError('Upišite ime i telefon ili e-mail.');
      return;
    }
    setInquiryError('');
    setInquiryLoading(true);
    try {
      await sendInquiry({
        name: inquiryForm.name,
        phone: inquiryForm.phone,
        email: inquiryForm.email,
        location: inquiryForm.location,
        note: inquiryForm.note,
        poolId: custom || fp ? undefined : selectedPool?.id,
        spec: custom ? specSummary(spec) : fp ? fpSummary(fpSpec) : undefined,
        image: selectedImage,
      });
      setInquirySuccess(true);
    } catch (err: any) {
      setInquiryError(err.message || 'Greška pri slanju upita.');
    } finally {
      setInquiryLoading(false);
    }
  };

  const resetAll = () => {
    setStep(1);
    setPhotoUrl(null);
    setPhotoAspect(4 / 3);
    setSelectedPool(null);
    setCustom(false);
    setSpec(DEFAULT_SPEC);
    setFp(false);
    setFpSpec(DEFAULT_FP);
    setPoints([]);
    setResult(null);
    setSurround('keep');
    setVariants(2);
    setSliderValue(50);
    setShowInquiry(false);
    setInquirySuccess(false);
    setInquiryForm({ name: '', phone: '', email: '', location: '', note: '' });
    setGenError('');
  };


  return (
    <div className="min-h-screen" style={{ color: '#ffffff' }}>
      <div className="max-w-[1180px] mx-auto px-5 py-8">
        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-8 justify-center flex-wrap">
          {['1 Fotografija', '2 Model bazena', '3 Mjesto', '4 Rezultat'].map((label, i) => {
            const stepNum = (i + 1) as Step;
            const active = step === stepNum;
            const done = step > stepNum;
            return (
              <React.Fragment key={i}>
                {i > 0 && (
                  <div className="h-px w-6 flex-shrink-0"
                    style={{ background: done ? T.cyan : 'rgba(255,255,255,0.1)' }} />
                )}
                <span
                  className="text-xs font-semibold whitespace-nowrap px-3 py-1 rounded-full"
                  style={{
                    background: active ? `${T.cyan}18` : done ? `${T.cyan}0A` : 'rgba(255,255,255,0.04)',
                    color: active ? T.cyan : done ? `${T.cyan}80` : 'rgba(255,255,255,0.3)',
                    border: `1px solid ${active ? `${T.cyan}66` : 'transparent'}`,
                  }}
                >
                  {label}
                </span>
              </React.Fragment>
            );
          })}
        </div>

        {/* ── Step 1: Photo ── */}
        {step === 1 && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-center">Fotografija parcele</h2>
            <p className="text-sm text-center" style={{ color: T.faint }}>
              Najbolje je slikati s visine očiju ili s terase, da se vidi cijeli prostor za bazen.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label
                className="flex flex-col items-center justify-center gap-3 p-8 rounded-2xl cursor-pointer hover:scale-[1.02] transition-transform"
                style={{ background: `${T.cyan}08`, border: `1px solid ${T.cyan}33` }}
              >
                <Camera className="w-10 h-10" style={{ color: T.cyan }} />
                <span className="font-semibold">Slikaj parcelu</span>
                <input
                  type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={e => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                />
              </label>
              <label
                className="flex flex-col items-center justify-center gap-3 p-8 rounded-2xl cursor-pointer hover:scale-[1.02] transition-transform"
                style={cardStyle}
              >
                <Upload className="w-10 h-10" style={{ color: T.cyan }} />
                <span className="font-semibold">Učitaj fotografiju</span>
                <input
                  type="file" accept="image/*" className="hidden"
                  onChange={e => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                />
              </label>
            </div>
          </div>
        )}

        {/* ── Step 2: Pool catalog ── */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <button onClick={() => (custom ? setCustom(false) : fp ? setFp(false) : setStep(1))} className="p-2 rounded-xl hover:bg-white/5 transition-colors">
                <ChevronLeft className="w-5 h-5" style={{ color: T.cyan }} />
              </button>
              <h2 className="text-2xl font-bold">{custom ? 'Betonski bazen po mjeri' : fp ? 'Montažni FP bazen' : 'Odabir modela bazena'}</h2>
            </div>
            {custom ? (
              <CustomPoolForm spec={spec} onChange={setSpec} onNext={() => { setSelectedPool(null); setStep(3); }} />
            ) : fp ? (
              <FpPoolForm spec={fpSpec} onChange={setFpSpec} onNext={() => { setSelectedPool(null); setStep(3); }} />
            ) : (<>
            <button
              onClick={() => { setSelectedPool(null); setFp(false); setCustom(true); }}
              className="w-full rounded-2xl p-5 text-left flex items-center gap-4 transition-all hover:scale-[1.01]"
              style={{ background: `${T.cyan}0F`, border: `1px solid ${T.cyan}4D` }}
            >
              <div className="grid grid-cols-2 gap-1 flex-shrink-0" style={{ width: 64 }}>
                {['solid-moon', 'unique-tuscany-sand', 'motion-blue-sky', 'infinite-ocean-blue'].map(id => (
                  <img key={id} src={swatchUrl(id)} alt="" className="w-full rounded" style={{ aspectRatio: '1', objectFit: 'cover' }} />
                ))}
              </div>
              <div>
                <p className="font-bold">Betonski bazen po mjeri</p>
                <p className="text-sm" style={{ color: T.muted }}>Vi zadajete dimenzije, skimmere ili preljev, mlaznice, rasvjetu, stepenice i ELBE foliju.</p>
              </div>
            </button>
            <button
              onClick={() => { setSelectedPool(null); setCustom(false); setFp(true); }}
              className="w-full rounded-2xl p-5 text-left flex items-center gap-4 transition-all hover:scale-[1.01]"
              style={{ background: `${T.cyan}0F`, border: `1px solid ${T.cyan}4D` }}
            >
              <div className="grid grid-cols-2 gap-1 flex-shrink-0" style={{ width: 64 }}>
                {['std-jadransko-plavo', 'supd-plavi-mozaik', 'xtra-pijesak', 'cer-fidzi-siva'].map(id => (
                  <img key={id} src={cfSwatchUrl(id)} alt="" className="w-full rounded" style={{ aspectRatio: '1', objectFit: 'cover' }} />
                ))}
              </div>
              <div>
                <p className="font-bold">Montažni FP bazen</p>
                <p className="text-sm" style={{ color: T.muted }}>Ovalni ili pravokutni, 16 dimenzija od 6.287,50 €, s izborom folije.</p>
              </div>
            </button>
            <p className="text-xs font-semibold tracking-widest" style={{ color: T.faint }}>ILI GOTOVI MODEL IZ KATALOGA</p>
            {catalogLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="w-8 h-8 animate-spin" style={{ color: T.cyan }} />
              </div>
            ) : pools.length === 0 ? (
              <div className="rounded-2xl p-8 text-center space-y-4" style={cardStyle}>
                <p style={{ color: T.muted }}>
                  Katalog bazena se priprema. U međuvremenu možete koristiti ručni način.
                </p>
                <button
                  onClick={onManual}
                  className="px-6 py-3 rounded-xl font-semibold transition-colors"
                  style={{ background: `${T.cyan}18`, color: T.cyan, border: `1px solid ${T.cyan}4D` }}
                >
                  Ručni način
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {pools.map(pool => (
                  <button
                    key={pool.id}
                    onClick={() => { setCustom(false); setFp(false); setSelectedPool(pool); setStep(3); }}
                    className="rounded-2xl overflow-hidden text-left transition-all hover:scale-[1.02]"
                    style={{
                      background: T.cardBg,
                      border: selectedPool?.id === pool.id ? `2px solid ${T.cyan}` : T.cardBorder,
                    }}
                  >
                    <div className="w-full" style={{ aspectRatio: '4/3', overflow: 'hidden' }}>
                      {pool.images?.[0] ? (
                        <img src={pool.images[0]} alt={pool.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.02)' }}>
                          <ImageIcon className="w-8 h-8" style={{ color: T.faint }} />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="font-semibold text-sm leading-tight">{pool.name}</p>
                      <p className="text-xs mt-0.5" style={{ color: T.faint }}>{pool.dimensions}</p>
                      {priceFor(pool.name) && <p className="text-xs mt-0.5 font-semibold" style={{ color: T.cyan }}>{fmtPrice(priceFor(pool.name)!.price)}</p>}
                      <p className="text-xs mt-0.5" style={{ color: T.faint }}>{pool.shape}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
            </>)}
          </div>
        )}

        {/* ── Step 3: Mark location ── */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <button onClick={() => setStep(2)} className="p-2 rounded-xl hover:bg-white/5 transition-colors">
                <ChevronLeft className="w-5 h-5" style={{ color: T.cyan }} />
              </button>
              <h2 className="text-2xl font-bold">Označi mjesto bazena</h2>
            </div>
            <p className="text-sm" style={{ color: T.faint }}>
              Dodirnite 4 kuta budućeg bazena na fotografiji. Točku možete povući ako je treba pomaknuti.
              {!quadReady && <b style={{ color: T.cyan }}> Označeno {points.length} od 4.</b>}
            </p>

            {/* Drawing area */}
            <div
              className="rounded-2xl overflow-hidden relative select-none cursor-crosshair"
              style={{ touchAction: 'none' }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            >
              <img
                ref={imgRef}
                src={photoUrl!}
                alt="Parcela"
                className="w-full block"
                style={{ userSelect: 'none', pointerEvents: 'none', display: 'block' }}
              />
              {points.length > 0 && (
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ pointerEvents: 'none' }}>
                  {quadReady ? (
                    <polygon points={points.map(p => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill={`${T.cyan}26`} stroke={T.cyan} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeDasharray="6 4" />
                  ) : points.length > 1 && (
                    <polyline points={points.map(p => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill="none" stroke={T.cyan} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeDasharray="6 4" />
                  )}
                </svg>
              )}
              {points.map((p, i) => (
                <div key={i} className="absolute flex items-center justify-center rounded-full text-xs font-bold"
                  style={{
                    left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: 26, height: 26, transform: 'translate(-50%,-50%)',
                    background: T.cyan, color: '#000', boxShadow: '0 0 0 3px rgba(0,0,0,0.35)', pointerEvents: 'none',
                  }}>
                  {i + 1}
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setPoints([])}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm transition-colors"
                style={{ color: T.muted, background: 'rgba(255,255,255,0.04)' }}
              >
                <RotateCcw className="w-4 h-4" />
                Označi ponovno
              </button>
            </div>

            {/* Surroundings */}
            <div>
              <p className="text-xs font-semibold tracking-widest mb-2" style={{ color: T.faint }}>OKOLIŠ</p>
              <div className="flex flex-wrap gap-2">
                {SURROUNDS.map(s => (
                  <button
                    key={s.key}
                    onClick={() => setSurround(s.key)}
                    className="px-4 py-2 rounded-full text-sm font-medium transition-all"
                    style={{
                      background: surround === s.key ? `${T.cyan}18` : 'rgba(255,255,255,0.04)',
                      color: surround === s.key ? T.cyan : T.muted,
                      border: `1px solid ${surround === s.key ? `${T.cyan}66` : 'rgba(255,255,255,0.08)'}`,
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Variants */}
            <div>
              <p className="text-xs font-semibold tracking-widest mb-2" style={{ color: T.faint }}>BROJ VARIJANTI</p>
              <div className="flex gap-2">
                {[1, 2, 3].map(n => (
                  <button
                    key={n}
                    onClick={() => setVariants(n)}
                    className="w-12 h-12 rounded-full text-sm font-bold transition-all"
                    style={{
                      background: variants === n ? `${T.cyan}18` : 'rgba(255,255,255,0.04)',
                      color: variants === n ? T.cyan : T.muted,
                      border: `1px solid ${variants === n ? `${T.cyan}66` : 'rgba(255,255,255,0.08)'}`,
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {genError && (
              <div className="p-4 rounded-xl text-sm space-y-2" style={errorStyle}>
                <p>{genError}</p>
                {genError.includes('nije uključena') && (
                  <button onClick={onManual} className="underline text-sm" style={{ color: '#FF3B30' }}>
                    Koristi ručni način
                  </button>
                )}
              </div>
            )}

            <button
              onClick={handleGenerate}
              disabled={!quadReady}
              className="w-full py-4 rounded-2xl font-semibold text-lg transition-all"
              style={quadReady
                ? { background: T.accent, color: '#000000', boxShadow: '0 8px 30px rgba(79,195,240,0.35)', cursor: 'pointer' }
                : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.2)', cursor: 'not-allowed' }
              }
            >
              Izradi vizualizaciju
            </button>
          </div>
        )}

        {/* ── Step 4: Results ── */}
        {step === 4 && result && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setStep(3)} className="p-2 rounded-xl hover:bg-white/5 transition-colors">
                <ChevronLeft className="w-5 h-5" style={{ color: T.cyan }} />
              </button>
              <h2 className="text-2xl font-bold">Rezultat vizualizacije</h2>
            </div>

            {/* Thumbnails */}
            {result.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {result.images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImage(img)}
                    className="flex-shrink-0 rounded-xl overflow-hidden"
                    style={{
                      width: 80, height: 60,
                      border: selectedImage === img ? `2px solid ${T.cyan}` : '2px solid transparent',
                    }}
                  >
                    <img src={img} alt={`Varijanta ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Before/after slider */}
            <div className="rounded-2xl overflow-hidden" style={{ userSelect: 'none' }}>
              <div className="relative w-full" style={{ aspectRatio: String(photoAspect) }}>
                {/* Result behind */}
                <img
                  src={selectedImage}
                  alt="Vizualizacija"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {/* Original clipped on left */}
                <img
                  src={photoUrl!}
                  alt="Original"
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{ clipPath: `inset(0 ${100 - sliderValue}% 0 0)` }}
                />
                {/* Divider */}
                <div
                  className="absolute top-0 bottom-0"
                  style={{ left: `${sliderValue}%`, width: 2, background: T.cyan, transform: 'translateX(-50%)' }}
                >
                  <div
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center"
                    style={{ background: T.cyan, boxShadow: `0 0 14px ${T.cyan}B3` }}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <path d="M5 8H2M2 8L4 6M2 8L4 10M11 8H14M14 8L12 6M14 8L12 10" stroke="black" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </div>
                {/* Labels */}
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded text-xs font-bold"
                  style={{ background: 'rgba(0,0,0,0.65)', color: T.muted }}>Prije</span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded text-xs font-bold"
                  style={{ background: 'rgba(0,0,0,0.65)', color: T.cyan }}>Poslije</span>
              </div>
              <input
                type="range" min={0} max={100} value={sliderValue}
                onChange={e => setSliderValue(Number(e.target.value))}
                className="w-full mt-2"
                style={{ accentColor: T.cyan }}
              />
            </div>

            <p className="text-xs text-center" style={{ color: T.faint }}>
              Ilustracija – konačan izgled bazena izrađuje se prema projektu.
            </p>
            {result.remaining !== undefined && (
              <p className="text-xs text-center" style={{ color: T.faint }}>
                Preostalo danas: {result.remaining}
              </p>
            )}

            {priceFor(selectedPool?.name) && (() => { const pp = priceFor(selectedPool?.name)!; return (
              <div className="rounded-2xl p-4" style={{ background: T.cardBg, border: T.cardBorder }}>
                <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: T.cyan }}>Cijena odabranog bazena</p>
                <p className="font-bold">{selectedPool?.name} <span className="font-normal" style={{ color: T.faint }}>· {selectedPool?.dimensions}</span></p>
                <p className="text-2xl font-extrabold mt-1">{fmtPrice(pp.price)} <span className="text-sm font-semibold" style={{ color: T.muted }}>s PDV-om</span></p>
                <p className="text-sm" style={{ color: T.muted }}>Uključeno: {pp.includes}.</p>
                {pp.works ? <p className="text-sm mt-1" style={{ color: T.muted }}>Građevinski radovi (iskop, ploča, zatrpavanje) okvirno: <b className="text-white">{fmtPrice(pp.works)}</b></p> : <p className="text-sm mt-1" style={{ color: T.muted }}>Montaža i građevinski radovi po ponudi.</p>}
                <p className="text-xs mt-2" style={{ color: T.faint }}>Dodatna oprema u nastavku je po izboru. Točan iznos dobivate ponudom.</p>
              </div>
            ); })()}

            {fp && (() => { const f = findCfLiner(fpSpec.linerId); const pp = priceFor(fpSpec.model); return (
              <div className="rounded-2xl p-4 flex gap-4 items-start" style={{ background: T.cardBg, border: T.cardBorder }}>
                {f && <img src={cfSwatchUrl(fpSpec.linerId)} alt={`${f.line.name} ${f.liner.name}`} className="w-16 h-16 rounded-xl object-cover flex-shrink-0" />}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: T.cyan }}>Vaš FP bazen</p>
                  <p className="text-sm whitespace-pre-line" style={{ color: T.muted }}>{fpSummary(fpSpec)}</p>
                  {pp && <p className="text-2xl font-extrabold mt-2">{fmtPrice(pp.price)} <span className="text-sm font-semibold" style={{ color: T.muted }}>s PDV-om</span></p>}
                  {pp && <p className="text-sm" style={{ color: T.muted }}>Uključeno: {pp.includes}.</p>}
                  {pp?.works ? <p className="text-sm mt-1" style={{ color: T.muted }}>Građevinski radovi (iskop, ploča, zatrpavanje) okvirno: <b className="text-white">{fmtPrice(pp.works)}</b></p> : null}
                  <p className="text-xs mt-2" style={{ color: T.faint }}>Nadoplata za odabranu foliju ovisi o izboru. Točan iznos dobivate ponudom.</p>
                </div>
              </div>
            ); })()}

            {custom && (() => { const f = findLiner(spec.linerId); return (
              <div className="rounded-2xl p-4 flex gap-4 items-start" style={{ background: T.cardBg, border: T.cardBorder }}>
                {f && <img src={swatchUrl(spec.linerId)} alt={`ELBE ${f.line.name} ${f.liner.name}`} className="w-16 h-16 rounded-xl object-cover flex-shrink-0" />}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: T.cyan }}>Vaša specifikacija</p>
                  <p className="text-sm whitespace-pre-line" style={{ color: T.muted }}>{specSummary(spec)}</p>
                  <p className="text-xs mt-2" style={{ color: T.faint }}>Cijenu betonskog bazena dobivate ponudom.</p>
                </div>
              </div>
            ); })()}

            {fp ? null : custom ? (
              <EquipmentSuggestionCard dimensions={`${spec.length} x ${spec.width} x ${spec.depth}`} shape={spec.shape === 'oval' ? 'Ovalni' : ''} onOpenShop={onOpenShop} />
            ) : selectedPool?.dimensions && (
              <EquipmentSuggestionCard dimensions={selectedPool.dimensions} shape={selectedPool.shape} onOpenShop={onOpenShop} />
            )}

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleDownload}
                className="flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm"
                style={{ background: 'rgba(255,255,255,0.06)', border: T.cardBorder }}
              >
                <Download className="w-4 h-4" />
                Preuzmi
              </button>
              <button
                onClick={handleShare}
                className="flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm"
                style={{ background: 'rgba(255,255,255,0.06)', border: T.cardBorder }}
              >
                <Share2 className="w-4 h-4" />
                Podijeli
              </button>
              <button
                onClick={() => setShowInquiry(v => !v)}
                className="col-span-2 py-4 rounded-xl font-bold text-base"
                style={{ background: T.accent, color: '#000', boxShadow: '0 8px 30px rgba(79,195,240,0.35)' }}
              >
                Zatraži ponudu
              </button>
              <button
                onClick={resetAll}
                className="col-span-2 py-3 rounded-xl font-semibold text-sm"
                style={{ background: 'rgba(255,255,255,0.04)', color: T.muted }}
              >
                Nova vizualizacija
              </button>
            </div>

            {/* Inquiry form */}
            {showInquiry && (
              <div className="rounded-2xl p-6 space-y-4" style={cardStyle}>
                <h3 className="text-lg font-bold">Zatraži ponudu</h3>
                {inquirySuccess ? (
                  <p className="text-sm" style={{ color: '#2EFF88' }}>
                    Hvala! Mondo Acqua će vas kontaktirati s ponudom.
                  </p>
                ) : (
                  <>
                    {[
                      { key: 'name', label: 'Ime i prezime *', type: 'text' },
                      { key: 'phone', label: 'Telefon', type: 'tel' },
                      { key: 'email', label: 'E-mail', type: 'email' },
                      { key: 'location', label: 'Mjesto gradnje', type: 'text' },
                    ].map(f => (
                      <div key={f.key}>
                        <label className="text-xs font-semibold mb-1 block" style={{ color: T.faint }}>
                          {f.label}
                        </label>
                        <input
                          type={f.type}
                          value={(inquiryForm as any)[f.key]}
                          onChange={e => setInquiryForm(p => ({ ...p, [f.key]: e.target.value }))}
                          className="w-full px-4 py-3 rounded-xl text-white"
                          style={{
                            background: T.inputBg,
                            border: T.inputBorder,
                            fontSize: '16px',
                            outline: 'none',
                          }}
                        />
                      </div>
                    ))}
                    <div>
                      <label className="text-xs font-semibold mb-1 block" style={{ color: T.faint }}>
                        Napomena
                      </label>
                      <textarea
                        value={inquiryForm.note}
                        onChange={e => setInquiryForm(p => ({ ...p, note: e.target.value }))}
                        rows={3}
                        className="w-full px-4 py-3 rounded-xl text-white resize-none"
                        style={{
                          background: T.inputBg,
                          border: T.inputBorder,
                          fontSize: '16px',
                          outline: 'none',
                        }}
                      />
                    </div>
                    {inquiryError && (
                      <div className="p-3 rounded-xl text-sm" style={errorStyle}>{inquiryError}</div>
                    )}
                    <button
                      onClick={handleInquirySubmit}
                      disabled={inquiryLoading}
                      className="w-full py-4 rounded-xl font-semibold flex items-center justify-center gap-2"
                      style={{
                        background: T.accent,
                        color: '#000',
                        boxShadow: '0 8px 30px rgba(79,195,240,0.35)',
                        opacity: inquiryLoading ? 0.7 : 1,
                      }}
                    >
                      {inquiryLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                      Pošalji upit
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Generating overlay */}
      {generating && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(2,13,18,0.85)', backdropFilter: 'blur(8px)' }}
        >
          <div className="text-center space-y-6 max-w-xs px-8">
            <div
              className="w-16 h-16 mx-auto rounded-full border-2 animate-spin"
              style={{ borderColor: `${T.cyan}40`, borderTopColor: T.cyan }}
            />
            <p className="text-lg font-semibold" style={{ color: T.cyan }}>
              {LOADING_TEXTS[loadingTextIdx]}
            </p>
            <p className="text-sm" style={{ color: T.faint }}>
              Obično traje 10–30 sekundi.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
