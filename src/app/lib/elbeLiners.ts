// ELBE Pool Surface folije (katalog 2027) za AI vizualizator betonskog bazena.
// Uzorci su izrezani iz službenog kataloga i nalaze se u /public/elbe-folije.

export type Liner = { id: string; name: string; en: string };
export type LinerLine = { key: string; name: string; note: string; en: string; liners: Liner[] };

const l = (id: string, name: string, en: string): Liner => ({ id, name, en });

export const ELBE_LINES: LinerLine[] = [
  {
    key: 'solid', name: 'SOLID', note: '3D kamen · 1,8 mm', en: '3D natural stone texture',
    liners: [
      l('solid-smaragd', 'Smaragd', 'green-grey stone'),
      l('solid-moon', 'Moon', 'light grey stone'),
      l('solid-graphite', 'Graphite', 'blue-grey stone'),
      l('solid-lava', 'Lava', 'dark grey stone'),
      l('solid-amber', 'Amber', 'warm sand-coloured stone'),
    ],
  },
  {
    key: 'infinite', name: 'INFINITE', note: '3D velike ploče · novo 2027', en: 'large-format stone tiles with 3D texture',
    liners: [
      l('infinite-canyon-sand', 'Canyon Sand', 'sand-beige large stone tiles'),
      l('infinite-ocean-blue', 'Ocean Blue', 'blue-grey large stone tiles'),
      l('infinite-summit-grey', 'Summit Grey', 'grey large stone tiles'),
    ],
  },
  {
    key: 'unique', name: 'UNIQUE', note: '3D kamene pločice · 1,8 mm', en: 'irregular natural stone tiles with 3D texture',
    liners: [
      l('unique-dolomite-grey', 'Dolomite Grey', 'grey stone tiles'),
      l('unique-tuscany-sand', 'Tuscany Sand', 'warm brown-beige stone tiles'),
      l('unique-cyprus-green', 'Cyprus Green', 'green-grey stone tiles'),
    ],
  },
  {
    key: 'motion', name: 'MOTION', note: 'jednobojna 3D tekstura · 1,8 mm', en: 'single-colour membrane with fine 3D texture',
    liners: [
      l('motion-blue-sky', 'Blue Sky', 'light blue'),
      l('motion-deep-sea', 'Deep Sea', 'deep blue'),
      l('motion-arctic-white', 'Arctic White', 'white'),
      l('motion-sand-beach', 'Sand Beach', 'light sand'),
      l('motion-grey-rock', 'Grey Rock', 'grey'),
      l('motion-black-stone', 'Black Stone', 'anthracite black'),
    ],
  },
  {
    key: 'pearl', name: 'PEARL', note: 'biserni odsjaj · 1,6 mm', en: 'smooth membrane with pearlescent shimmer',
    liners: [
      l('pearl-silver-lagoon', 'Silver Lagoon', 'teal mosaic look with silver shimmer'),
      l('pearl-silver-black', 'Silver Black', 'dark mosaic look with silver shimmer'),
      l('pearl-blue', 'Blue', 'pearlescent dark blue'),
      l('pearl-white', 'White', 'pearlescent white-silver'),
      l('pearl-sand', 'Sand', 'pearlescent sand'),
      l('pearl-black', 'Black', 'pearlescent black'),
    ],
  },
  {
    key: 'print', name: 'SUPRA PRINT', note: 'tisak mozaika i mramora · 1,5 mm', en: 'smooth printed membrane',
    liners: [
      l('supra-blue-mosaic', 'Blue Mosaic', 'blue mosaic tile print'),
      l('supra-azur-mosaic', 'Azur Mosaic', 'azure blue mosaic tile print'),
      l('supra-grey-mosaic', 'Grey Mosaic', 'grey mosaic tile print'),
      l('supra-blue-marble', 'Blue Marble', 'blue marble print'),
    ],
  },
  {
    key: 'supra', name: 'SUPRA', note: 'jednobojna glatka · 1,5 mm', en: 'smooth single-colour membrane',
    liners: [
      l('supra-light-blue', 'Light Blue', 'light blue'),
      l('supra-adriatic-blue', 'Adriatic Blue', 'bright adriatic blue'),
      l('supra-dove-blue', 'Dove Blue', 'grey-blue'),
      l('supra-night-blue', 'Night Blue', 'dark navy blue'),
      l('supra-white', 'White', 'white'),
      l('supra-sand', 'Sand', 'pale sand'),
      l('supra-light-grey', 'Light Grey', 'light grey'),
      l('supra-dark-grey', 'Dark Grey', 'anthracite grey'),
    ],
  },
];

export const swatchUrl = (id: string) => `/elbe-folije/${id}.jpg`;

export function findLiner(id: string): { line: LinerLine; liner: Liner } | null {
  for (const line of ELBE_LINES) {
    const liner = line.liners.find((x) => x.id === id);
    if (liner) return { line, liner };
  }
  return null;
}

export type CustomSpec = {
  shape: 'rect' | 'L' | 'oval' | 'free';
  length: number;
  width: number;
  depth: number;
  system: 'skimmer' | 'overflow' | 'infinity';
  skimmers: number;
  jets: number;
  stairs: 'corner' | 'roman' | 'full' | 'ladder';
  lights: number;
  lightColor: 'white' | 'blue' | 'rgb';
  time: 'day' | 'dusk';
  coping: 'light' | 'dark' | 'wood';
  linerId: string;
};

export const DEFAULT_SPEC: CustomSpec = {
  shape: 'rect', length: 8, width: 4, depth: 1.5,
  system: 'skimmer', skimmers: 2, jets: 4,
  stairs: 'corner', lights: 2, lightColor: 'white', time: 'day',
  coping: 'light', linerId: 'solid-moon',
};

export const LABELS = {
  shape: { rect: 'Pravokutni', L: 'L-oblik', oval: 'Ovalni', free: 'Slobodni oblik' },
  system: { skimmer: 'Skimmer', overflow: 'Preljevni', infinity: 'Infinity rub' },
  stairs: { corner: 'Kutne', roman: 'Rimske', full: 'Cijela širina', ladder: 'Ljestve' },
  lightColor: { white: 'Bijela', blue: 'Plava', rgb: 'RGB (u boji)' },
  time: { day: 'Dan', dusk: 'Sumrak, upaljena rasvjeta' },
  coping: { light: 'Svijetli kamen', dark: 'Tamni kamen', wood: 'Drvo' },
} as const;

/** Preporuke prema površini: oko 1 skimmer na 25 m², oko 1 mlaznica na 8 m². */
export function suggestCounts(length: number, width: number) {
  const area = Math.max(1, length * width);
  return {
    skimmers: Math.min(4, Math.max(1, Math.ceil(area / 25))),
    jets: Math.min(8, Math.max(2, Math.ceil(area / 8))),
    lights: Math.min(4, Math.max(1, Math.ceil(area / 20))),
  };
}

export function specSummary(s: CustomSpec): string {
  const f = findLiner(s.linerId);
  const fmt = (n: number) => String(n).replace('.', ',');
  return [
    `Betonski bazen po mjeri: ${LABELS.shape[s.shape]}, ${fmt(s.length)} × ${fmt(s.width)} × ${fmt(s.depth)} m`,
    `Sustav: ${LABELS.system[s.system]}${s.system === 'skimmer' ? ` (${s.skimmers} skimmera)` : ''}`,
    `Mlaznice: ${s.jets}`,
    `Stepenice: ${LABELS.stairs[s.stairs]}`,
    `Rasvjeta: ${s.lights === 0 ? 'bez rasvjete' : `${s.lights} × ${LABELS.lightColor[s.lightColor]}`}`,
    `Rub: ${LABELS.coping[s.coping]}`,
    `Folija: ${f ? `ELBE ${f.line.name} ${f.liner.name}` : '-'}`,
  ].join('\n');
}
