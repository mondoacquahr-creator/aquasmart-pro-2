import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { AIVisualizer } from './AIVisualizer';
import VisualizerApp from './visualizer';
import { T } from '../lib/theme';
import { WaterBackground } from './WaterBackground';
import { DesignerPage } from '../designer/ui/DesignerPage';

// Projektant (PRO) je u razvoju: vidljiv samo uz ?projektant=1 (pamti se na uređaju), ?projektant=0 ga skriva.
const designerEnabled = () => {
  try {
    const q = new URLSearchParams(window.location.search).get('projektant');
    if (q === '1') localStorage.setItem('projektant', '1');
    if (q === '0') localStorage.removeItem('projektant');
    return localStorage.getItem('projektant') === '1';
  } catch { return false; }
};

interface VisualizerPageProps {
  onBack: () => void;
  onOpenShop?: () => void;
}

export function VisualizerPage({ onBack, onOpenShop }: VisualizerPageProps) {
  const [showPro] = useState(designerEnabled);
  const [mode, setMode] = useState<'ai' | 'manual' | 'pro'>(showPro ? 'pro' : 'ai');

  return (
    <div className="relative min-h-screen" style={{ background: T.pageBg }}>
      <WaterBackground />

      {/* Header */}
      <div
        className="sticky top-0 z-20"
        style={{ background: T.cardBg, backdropFilter: 'blur(20px)', borderBottom: T.cardBorder }}
      >
        <div className="max-w-[1180px] mx-auto px-5 py-4 flex items-center gap-x-4 gap-y-3 flex-wrap">
          <button onClick={onBack} className="p-2 rounded-xl hover:bg-white/5 transition-colors flex-shrink-0">
            <ArrowLeft className="w-5 h-5" style={{ color: T.cyan }} />
          </button>
          <h1 className="text-lg font-bold flex-1">Vizualizator bazena</h1>
          {/* Mode pills */}
          <div
            className={`flex rounded-xl overflow-hidden ${showPro ? 'w-full sm:w-auto [&>button]:flex-1' : ''}`}
            style={{ border: T.cardBorder }}
          >
            <button
              onClick={() => setMode('ai')}
              className="px-4 py-2 text-sm font-semibold transition-all"
              style={{
                background: mode === 'ai' ? `${T.cyan}18` : 'transparent',
                color: mode === 'ai' ? T.cyan : T.muted,
                borderRight: T.cardBorder,
                ...(mode === 'ai' ? { outline: `1px solid ${T.cyan}`, outlineOffset: '-1px' } : {}),
              }}
            >
              AI vizualizacija
            </button>
            <button
              onClick={() => setMode('manual')}
              className="px-4 py-2 text-sm font-semibold transition-all"
              style={{
                background: mode === 'manual' ? `${T.cyan}18` : 'transparent',
                color: mode === 'manual' ? T.cyan : T.muted,
                ...(mode === 'manual' ? { outline: `1px solid ${T.cyan}`, outlineOffset: '-1px' } : {}),
              }}
            >
              Ručni način
            </button>
            {showPro && (
              <button
                onClick={() => setMode('pro')}
                className="px-4 py-2 text-sm font-semibold transition-all"
                style={{
                  background: mode === 'pro' ? `${T.cyan}18` : 'transparent',
                  color: mode === 'pro' ? T.cyan : T.muted,
                  borderLeft: T.cardBorder,
                  ...(mode === 'pro' ? { outline: `1px solid ${T.cyan}`, outlineOffset: '-1px' } : {}),
                }}
              >
                Projektant PRO
              </button>
            )}
          </div>
        </div>
      </div>

      {mode === 'pro' ? (
        <DesignerPage />
      ) : mode === 'ai' ? (
        <AIVisualizer onManual={() => setMode('manual')} onOpenShop={onOpenShop} />
      ) : (
        <VisualizerApp />
      )}
    </div>
  );
}
