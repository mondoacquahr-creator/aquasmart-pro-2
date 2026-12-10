// Montažni FP bazeni za AI vizualizator.
// Modeli i cijene: cjenik s mondo-acqua.hr (POOL_PRICES). Folije: letak CF group (laserski varene, po mjeri, uz nadoplatu).
// Uzorci folija nalaze se u /public/cf-folije.
import { POOL_PRICES } from './poolPrices';

export type CfLiner = { id: string; name: string; en: string };
export type CfLine = { key: string; name: string; note: string; en: string; liners: CfLiner[] };

const l = (id: string, name: string, en: string): CfLiner => ({ id, name, en });

export const CF_LINES: CfLine[] = [
  {
    key: 'standard', name: 'Standard', note: 'jednobojna · 0,75 mm · do 28 °C · 10 god. garancije', en: 'smooth single-colour reinforced PVC liner',
    liners: [
      l('std-jadransko-plavo', 'Jadransko plavo', 'bright adriatic blue'),
      l('std-svijetloplava', 'Svijetloplava', 'pale light blue'),
      l('std-bijela', 'Bijela', 'white'),
      l('std-pjeskovita', 'Pjeskovita', 'pale sand'),
      l('std-siva', 'Siva', 'medium grey'),
      l('std-svijetlosiva', 'Svijetlosiva', 'light grey'),
      l('std-tirkizno-zelena', 'Tirkizno zelena', 'turquoise green'),
      l('std-crna', 'Crna', 'black'),
      l('std-maslinasto-zelena', 'Maslinasto zelena', 'olive green'),
    ],
  },
  {
    key: 'superieur', name: 'Le Supérieur', note: 'jednobojna · 0,75 mm · do 32 °C · 10 god. garancije', en: 'smooth single-colour reinforced PVC liner',
    liners: [
      l('sup-jadransko-plavo', 'Jadransko plavo', 'bright adriatic blue'),
      l('sup-antracit', 'Antracit', 'anthracite grey'),
      l('sup-svijetloplava', 'Svijetloplava', 'pale light blue'),
      l('sup-pjeskovita', 'Pjeskovita', 'pale sand'),
      l('sup-tirkizno-zelena', 'Tirkizno zelena', 'turquoise green'),
      l('sup-siva', 'Siva', 'medium grey'),
      l('sup-bijela', 'Bijela', 'white'),
    ],
  },
  {
    key: 'superieur-print', name: 'Le Supérieur s uzorkom', note: 'granit, mramor, mozaik · 0,75 mm · do 32 °C', en: 'smooth printed reinforced PVC liner',
    liners: [
      l('supd-plavi-granit', 'Plavi granit', 'blue granite print'),
      l('supd-granit-gris', 'Granit gris', 'grey granite print'),
      l('supd-crni-skriljevac', 'Crni škriljevac', 'black slate print'),
      l('supd-plavi-mramor-carrara', 'Plavi mramor Carrara', 'large blue and white marble print'),
      l('supd-plavi-mramor', 'Plavi mramor', 'violet-blue marble print'),
      l('supd-pjescani-granit', 'Pješčani granit', 'sand granite print'),
      l('supd-zeleni-granit', 'Zeleni granit', 'dark green granite print'),
      l('supd-plavi-mozaik', 'Plavi mozaik', 'blue mosaic tile print'),
      l('supd-sivi-mozaik', 'Sivi mozaik', 'grey mosaic tile print'),
      l('supd-plavi-lomljeni-kamen', 'Plavi lomljeni kamen', 'blue and beige broken stone mosaic print'),
      l('supd-plavi-stakleni-mozaik', 'Plavi stakleni mozaik', 'dark blue and teal glass mosaic print'),
    ],
  },
  {
    key: 'xtra', name: 'Xtra 3D', note: '3D struktura kamena · 0,95 mm · do 33 °C', en: 'reinforced PVC liner with embossed 3D stone texture',
    liners: [
      l('xtra-ardoise', '3D Ardoise', 'dark green-grey slate'),
      l('xtra-sivi-granit', '3D Sivi granit', 'grey granite'),
      l('xtra-plavi-granit', '3D Plavi granit', 'light blue granite'),
      l('xtra-pijesak', '3D Pijesak', 'sand'),
    ],
  },
  {
    key: 'ceramiques', name: 'Céramiques', note: 'izgled velikih pločica · 0,85 mm · do 33 °C · 15 god. garancije', en: 'printed reinforced PVC liner looking like large stone tiles',
    liners: [
      l('cer-bazalt', 'Bazalt', 'dark basalt stone tiles'),
      l('cer-fidzi-zelena', 'Fidži zelena', 'dark green stone tiles'),
      l('cer-fidzi-siva', 'Fidži siva', 'grey stone tiles'),
      l('cer-fidzi-pijesak', 'Fidži pijesak', 'brown and sand stone tiles'),
      l('cer-fidzi-plava', 'Fidži plava', 'blue stone tiles'),
    ],
  },
];

export const cfSwatchUrl = (id: string) => `/cf-folije/${id}.jpg`;

export function findCfLiner(id: string): { line: CfLine; liner: CfLiner } | null {
  for (const line of CF_LINES) {
    const liner = line.liners.find((x) => x.id === id);
    if (liner) return { line, liner };
  }
  return null;
}

export type FpModel = { key: string; shape: 'rect' | 'oval'; length: number; width: number; price: number };

const num = (s: string) => Number(s.replace(',', '.'));
// Svi FP modeli iz cjenika: npr. 'FP ovalni 4,50 x 3,00'.
export const FP_MODELS: FpModel[] = Object.entries(POOL_PRICES)
  .filter(([k]) => k.startsWith('FP '))
  .map(([k, v]) => {
    const m = k.match(/^FP (pravokutni|ovalni) ([\d,]+) x ([\d,]+)$/)!;
    return { key: k, shape: m[1] === 'ovalni' ? 'oval' : 'rect', length: num(m[2]), width: num(m[3]), price: v.price } as FpModel;
  });

export type FpSpec = {
  model: string;
  install: 'inground' | 'semi' | 'above';
  linerId: string;
  coping: 'light' | 'dark' | 'wood';
  time: 'day' | 'dusk';
};

export const DEFAULT_FP: FpSpec = {
  model: 'FP ovalni 4,50 x 3,00', install: 'inground', linerId: 'std-jadransko-plavo', coping: 'light', time: 'day',
};

export const FP_LABELS = {
  install: { inground: 'Ukopan', semi: 'Poluukopan', above: 'Nadzemni, obložen drvom' },
  coping: { light: 'Svijetli kamen', dark: 'Tamni kamen', wood: 'Drvo' },
  time: { day: 'Dan', dusk: 'Sumrak' },
} as const;

export function fpSummary(s: FpSpec): string {
  const f = findCfLiner(s.linerId);
  return [
    `Montažni ${s.model.replace(/^FP /, 'FP bazen ').replace(' x ', ' × ')} m`,
    `Ugradnja: ${FP_LABELS.install[s.install]}`,
    `Rub: ${FP_LABELS.coping[s.coping]}`,
    `Folija: ${f ? `CF ${f.line.name} – ${f.liner.name} (uz nadoplatu)` : '-'}`,
  ].join('\n');
}
