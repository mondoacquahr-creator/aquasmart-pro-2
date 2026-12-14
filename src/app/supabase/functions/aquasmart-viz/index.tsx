import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";
import { createMailer, usingSmtp } from "./mailer.ts";
import * as kv from "./kv_store.tsx";

// AquaSmart Pro – katalog bazena i AI vizualizator (zasebna funkcija).

const app = new Hono();
const resend = createMailer();
const MONDO_ACQUA_EMAIL = "info@mondo-acqua.hr";
// Dok domena mondo-acqua.hr nije potvrđena u Resendu, Resend dostavlja samo na e-mail vlasnika računa.
const INQUIRY_EMAIL = Deno.env.get('INQUIRY_EMAIL') || (usingSmtp ? "info@mondo-acqua.hr" : "mondo.acquahr@gmail.com");

app.use("/*", cors({
  origin: "*",
  allowHeaders: ["Content-Type", "Authorization", "apikey", "X-Client-Info"],
  allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
  maxAge: 600,
}));

const adminClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
// Mondo admin = oznaka u app_metadata (postavlja se samo na poslužitelju), ne e-mail – kao u glavnom serveru.
const isMondoAdmin = (user: any) => user?.app_metadata?.mondoAdmin === true;
const isEmail = (s: any) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const escapeHtml = (s: any) => String(s ?? '').replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[ch]);

const authMiddleware = async (c: any, next: any) => {
  const token = c.req.header('Authorization')?.split(' ')[1];
  if (!token) return c.json({ error: 'Missing authorization header' }, 401);
  const { data: { user }, error } = await adminClient().auth.getUser(token);
  if (error || !user) return c.json({ error: 'Unauthorized' }, 401);
  c.set('user', user);
  await next();
};

const BASE_PATH = "/aquasmart-viz";
const FUNCTIONS_PATH = "/functions/v1/aquasmart-viz";
const registerRoute = (app: Hono, method: 'get' | 'post' | 'delete', path: string, ...handlers: any[]) => {
  (app as any)[method](path, ...handlers);
  (app as any)[method](`${BASE_PATH}${path}`, ...handlers);
  (app as any)[method](`${FUNCTIONS_PATH}${path}`, ...handlers);
};

registerRoute(app, 'get', '/health', (c: any) => c.json({ status: 'ok', ai: !!Deno.env.get('GEMINI_API_KEY') }));

// ---------- Katalog bazena (Mondo Acqua) ----------
// Javno čitanje; uređuju samo Mondo admini. Slike su u javnom bucketu 'pool-catalog'.

const CATALOG_BUCKET = 'pool-catalog';
const initCatalogBucket = async () => {
  const supabase = adminClient();
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b: any) => b.name === CATALOG_BUCKET)) {
    await supabase.storage.createBucket(CATALOG_BUCKET, { public: true });
  }
};
initCatalogBucket().catch(err => console.error('Catalog bucket init error:', err));

const cleanPool = (body: any, id: string) => ({
  id,
  name: String(body.name || '').trim().slice(0, 120),
  type: String(body.type || '').trim().slice(0, 60),
  shape: String(body.shape || '').trim().slice(0, 60),
  dimensions: String(body.dimensions || '').trim().slice(0, 60),
  description: String(body.description || '').trim().slice(0, 1000),
  images: Array.isArray(body.images) ? body.images.filter((u: any) => typeof u === 'string').slice(0, 5) : [],
  active: body.active !== false,
  updatedAt: new Date().toISOString(),
});

registerRoute(app, 'get', '/catalog/pools', async (c: any) => {
  try {
    const items = await kv.getByPrefix('catalog:pools:');
    return c.json(items.filter((p: any) => p.active !== false).sort((a: any, b: any) => a.name.localeCompare(b.name)));
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

const mondoAdminOnly = async (c: any, next: any) => {
  if (!isMondoAdmin(c.get('user'))) return c.json({ error: 'Samo Mondo Acqua admin smije ovu radnju.' }, 403);
  await next();
};

registerRoute(app, 'get', '/admin/catalog/pools', authMiddleware, mondoAdminOnly, async (c: any) => {
  return c.json(await kv.getByPrefix('catalog:pools:'));
});

registerRoute(app, 'post', '/admin/catalog/pools', authMiddleware, mondoAdminOnly, async (c: any) => {
  const body = await c.req.json().catch(() => ({}));
  const id = String(body.id || crypto.randomUUID());
  const pool = cleanPool(body, id);
  if (!pool.name) return c.json({ error: 'Upišite naziv modela.' }, 400);
  await kv.set(`catalog:pools:${id}`, pool);
  return c.json({ success: true, pool });
});

registerRoute(app, 'delete', '/admin/catalog/pools/:id', authMiddleware, mondoAdminOnly, async (c: any) => {
  await kv.del(`catalog:pools:${c.req.param('id')}`);
  return c.json({ success: true });
});

registerRoute(app, 'post', '/admin/catalog/upload', authMiddleware, mondoAdminOnly, async (c: any) => {
  const formData = await c.req.formData();
  const file = formData.get('file') as File | null;
  if (!file) return c.json({ error: 'Nema datoteke.' }, 400);
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return c.json({ error: 'Dopuštene su JPG, PNG i WEBP slike.' }, 400);
  if (file.size > 8 * 1024 * 1024) return c.json({ error: 'Slika je veća od 8 MB.' }, 400);
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${crypto.randomUUID()}.${ext}`;
  const supabase = adminClient();
  const { error } = await supabase.storage.from(CATALOG_BUCKET).upload(path, file, { contentType: file.type });
  if (error) return c.json({ error: error.message }, 500);
  const { data } = supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path);
  return c.json({ success: true, url: data.publicUrl });
});

// Jednokratni uvoz slika kataloga u bucket (zaštićen privremenim kodom iz KV 'admin:import-token').
registerRoute(app, 'post', '/admin/catalog/import-image', async (c: any) => {
  const body = await c.req.json().catch(() => ({}));
  const tok = await kv.get('admin:import-token');
  if (!tok?.token || tok.token !== body.token || !(Date.parse(tok.expires) > Date.now())) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  const poolId = String(body.poolId || '');
  const index = Number(body.index);
  const pool = await kv.get(`catalog:pools:${poolId}`);
  if (!pool || !(index >= 0 && index < 5)) return c.json({ error: 'Nepoznat model ili indeks.' }, 400);
  const img = typeof body.dataUrl === 'string' ? body.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!img) return c.json({ error: 'Neispravna slika.' }, 400);
  const bytes = Uint8Array.from(atob(img[2]), (ch) => ch.charCodeAt(0));
  if (bytes.length > 8 * 1024 * 1024) return c.json({ error: 'Slika je prevelika.' }, 400);
  const ext = img[1] === 'image/png' ? 'png' : img[1] === 'image/webp' ? 'webp' : 'jpg';
  const path = `mondo/${poolId.replace(/[^a-z0-9-]/gi, '')}-${index}.${ext}`;
  const supabase = adminClient();
  const { error } = await supabase.storage.from(CATALOG_BUCKET).upload(path, bytes, { contentType: img[1], upsert: true });
  if (error) return c.json({ error: error.message }, 500);
  const { data } = supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path);
  const images = Array.isArray(pool.images) ? [...pool.images] : [];
  images[index] = data.publicUrl;
  await kv.set(`catalog:pools:${poolId}`, { ...pool, images, updatedAt: new Date().toISOString() });
  return c.json({ success: true, url: data.publicUrl });
});

// ---------- AI vizualizator ----------

const GEMINI_MODEL = 'gemini-2.5-flash-image';
const VIZ_LIMIT_GUEST = 3;
const VIZ_LIMIT_USER = 20;

const optionalUser = async (c: any) => {
  const token = c.req.header('Authorization')?.split(' ')[1];
  if (!token) return null;
  const { data } = await adminClient().auth.getUser(token).catch(() => ({ data: { user: null } } as any));
  return data?.user || null;
};

const parseDataUrl = (s: any): { mime: string; data: string } | null => {
  if (typeof s !== 'string') return null;
  const m = s.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  return { mime: m[1], data: m[2] };
};

const fetchAsBase64 = async (url: string): Promise<{ mime: string; data: string } | null> => {
  try {
    let referer = '';
    try { referer = new URL(url).origin + '/'; } catch { /* ignore */ }
    const r = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8,*/*;q=0.5',
        ...(referer ? { 'Referer': referer } : {}),
      },
    });
    if (!r.ok) {
      console.error('Ref image fetch failed', r.status, url);
      return null;
    }
    const mime = r.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { mime, data: btoa(bin) };
  } catch (err) {
    console.error('Ref image fetch error', String(err), url);
    return null;
  }
};

const SURROUNDS: Record<string, string> = {
  grass: 'a neat lawn around the pool with a narrow stone coping',
  deck: 'a wooden (WPC) deck around the pool',
  stone: 'light natural stone paving around the pool',
  keep: 'the existing ground around the pool, unchanged',
};

// Jedan poziv modelu; vraća data URL slike ili null.
const geminiImage = async (apiKey: string, parts: any[]): Promise<string | null> => {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
  });
  if (!r.ok) { console.error('Gemini error', r.status, await r.text().catch(() => '')); return null; }
  const j = await r.json();
  const cand = j?.candidates?.[0];
  const out = cand?.content?.parts || [];
  const img = out.find((p: any) => p.inlineData?.data || p.inline_data?.data);
  const d = img?.inlineData || img?.inline_data;
  if (!d) {
    console.error('Gemini no image', JSON.stringify({ finishReason: cand?.finishReason, blockReason: j?.promptFeedback?.blockReason }));
    return null;
  }
  return `data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}`;
};

// Folija mora izgledati jednako svugdje: bez manjeg "bordura" mozaika na vodnoj liniji.
const UNIFORM_LINER = 'The lining covers the whole pool interior as one continuous, uniform surface: the same pattern at the same scale (the same tile or stone size) on the floor, on the walls under water and on the strip of wall above the waterline up to the coping. There is no separate waterline border, frieze or band of smaller or different tiles; only the light refraction of the water may change it slightly.';

// ---------- Automatska provjera slike (drugi AI poziv) ----------
type VizExpect = { lights?: number };
type VizCheck = { ok: boolean; issues: string[] };
const CHECK_MODEL = 'gemini-2.5-flash';

const checkImage = async (apiKey: string, dataUrl: string, expect: VizExpect): Promise<VizCheck> => {
  const img = parseDataUrl(dataUrl);
  if (!img) return { ok: true, issues: [] };
  const ask = [
    'You inspect a photorealistic swimming pool visualization. Answer only with JSON:',
    '{"underwater_lights": integer, "liner_uniform": boolean, "red_outline_visible": boolean}.',
    'underwater_lights: number of round underwater lamp fixtures set in the pool walls (larger round lamps; do NOT count the small return jets, skimmer openings or reflections).',
    'liner_uniform: true if the pool lining has the same pattern at the same scale above and below the waterline, false if there is a band or border of smaller or different tiles/pattern near the waterline or the tile size clearly changes.',
    'red_outline_visible: true if any red marking lines are still visible in the image.',
  ].join(' ');
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${CHECK_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: img.mime, data: img.data } }, { text: ask }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    });
    if (!r.ok) { console.error('Check error', r.status); return { ok: true, issues: [] }; }
    const j = await r.json();
    const txt = (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
    const v = JSON.parse(txt);
    const issues: string[] = [];
    if (typeof expect.lights === 'number' && Number.isFinite(v.underwater_lights) && v.underwater_lights !== expect.lights) {
      issues.push(`the previous attempt showed ${v.underwater_lights} underwater lights instead of exactly ${expect.lights}`);
    }
    if (v.liner_uniform === false) {
      issues.push('the previous attempt had a waterline band of smaller tiles; the lining pattern must be identical in scale above and below the waterline');
    }
    if (v.red_outline_visible === true) issues.push('the red outline was still visible; remove it completely');
    console.log('Viz check', JSON.stringify({ v, expect, issues: issues.length }));
    return { ok: issues.length === 0, issues };
  } catch (err) {
    console.error('Check failed', String(err));
    return { ok: true, issues: [] }; // provjera nikad ne blokira rezultat
  }
};

// ---------- Betonski bazen po mjeri (specifikacija + ELBE folija) ----------
const ELBE_LINER_EN: Record<string, string> = {
  'solid-smaragd': 'SOLID Smaragd: green-grey natural stone with 3D texture',
  'solid-moon': 'SOLID Moon: light grey natural stone with 3D texture',
  'solid-graphite': 'SOLID Graphite: blue-grey natural stone with 3D texture',
  'solid-lava': 'SOLID Lava: dark grey natural stone with 3D texture',
  'solid-amber': 'SOLID Amber: warm sand-coloured natural stone with 3D texture',
  'infinite-canyon-sand': 'INFINITE Canyon Sand: large-format sand-beige stone tiles',
  'infinite-ocean-blue': 'INFINITE Ocean Blue: large-format blue-grey stone tiles',
  'infinite-summit-grey': 'INFINITE Summit Grey: large-format grey stone tiles',
  'unique-dolomite-grey': 'UNIQUE Dolomite Grey: irregular grey stone tiles',
  'unique-tuscany-sand': 'UNIQUE Tuscany Sand: irregular warm brown-beige stone tiles',
  'unique-cyprus-green': 'UNIQUE Cyprus Green: irregular green-grey stone tiles',
  'motion-blue-sky': 'MOTION Blue Sky: plain light blue with fine texture',
  'motion-deep-sea': 'MOTION Deep Sea: plain deep blue with fine texture',
  'motion-arctic-white': 'MOTION Arctic White: plain white with fine texture',
  'motion-sand-beach': 'MOTION Sand Beach: plain light sand with fine texture',
  'motion-grey-rock': 'MOTION Grey Rock: plain grey with fine texture',
  'motion-black-stone': 'MOTION Black Stone: plain anthracite black with fine texture',
  'pearl-silver-lagoon': 'PEARL Silver Lagoon: teal mosaic look with silver shimmer',
  'pearl-silver-black': 'PEARL Silver Black: dark mosaic look with silver shimmer',
  'pearl-blue': 'PEARL Blue: pearlescent dark blue',
  'pearl-white': 'PEARL White: pearlescent white-silver',
  'pearl-sand': 'PEARL Sand: pearlescent sand',
  'pearl-black': 'PEARL Black: pearlescent black',
  'supra-blue-mosaic': 'SUPRA PRINT Blue Mosaic: printed blue mosaic tiles',
  'supra-azur-mosaic': 'SUPRA PRINT Azur Mosaic: printed azure mosaic tiles',
  'supra-grey-mosaic': 'SUPRA PRINT Grey Mosaic: printed grey mosaic tiles',
  'supra-blue-marble': 'SUPRA PRINT Blue Marble: printed blue marble',
  'supra-light-blue': 'SUPRA Light Blue: smooth plain light blue',
  'supra-adriatic-blue': 'SUPRA Adriatic Blue: smooth plain bright blue',
  'supra-dove-blue': 'SUPRA Dove Blue: smooth plain grey-blue',
  'supra-night-blue': 'SUPRA Night Blue: smooth plain dark navy',
  'supra-white': 'SUPRA White: smooth plain white',
  'supra-sand': 'SUPRA Sand: smooth plain pale sand',
  'supra-light-grey': 'SUPRA Light Grey: smooth plain light grey',
  'supra-dark-grey': 'SUPRA Dark Grey: smooth plain anthracite',
};

const pick = (v: any, allowed: string[], def: string) => (allowed.includes(String(v)) ? String(v) : def);
const clampN = (v: any, lo: number, hi: number, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : def;
};

const buildCustom = (b: any) => {
  const shape = pick(b.shape, ['rect', 'L', 'oval', 'free'], 'rect');
  const length = clampN(b.length, 2, 30, 8);
  const width = clampN(b.width, 1.5, 15, 4);
  const depth = clampN(b.depth, 0.8, 3, 1.5);
  const system = pick(b.system, ['skimmer', 'overflow', 'infinity'], 'skimmer');
  const skimmers = Math.round(clampN(b.skimmers, 1, 4, 2));
  const jets = Math.round(clampN(b.jets, 1, 10, 4));
  const stairs = pick(b.stairs, ['corner', 'roman', 'full', 'ladder'], 'corner');
  const lights = Math.round(clampN(b.lights, 0, 6, 2));
  const lightColor = pick(b.lightColor, ['white', 'blue', 'rgb'], 'white');
  const time = pick(b.time, ['day', 'dusk'], 'day');
  const coping = pick(b.coping, ['light', 'dark', 'wood'], 'light');
  const linerId = pick(b.linerId, Object.keys(ELBE_LINER_EN), 'solid-moon');

  const shapeEn = { rect: 'rectangular', L: 'L-shaped', oval: 'oval', free: 'free-form (organic curved)' }[shape];
  const systemEn = {
    skimmer: `a skimmer pool: the water level is about 15 cm below the coping, with ${skimmers} rectangular white skimmer mouth${skimmers > 1 ? 's' : ''} visible in the wall just under the coping`,
    overflow: 'an overflow pool: the water is level with the deck and spills into a narrow white grated overflow channel running around the whole pool perimeter; no skimmers',
    infinity: 'an infinity-edge pool: the water is level with the coping on three sides and the far side facing the view is a vanishing edge where water spills over; no skimmers',
  }[system];
  const stairsEn = {
    corner: 'built-in straight steps in one corner, lined with the same membrane',
    roman: 'semicircular Roman steps in the middle of one short side, lined with the same membrane',
    full: 'wide straight steps across the whole width of one short side, lined with the same membrane',
    ladder: 'a stainless-steel ladder on one long side instead of steps',
  }[stairs];
  const lightEn = lights === 0
    ? ' There are no underwater lights in the pool.'
    : ` Exactly ${lights} round flush underwater LED light${lights > 1 ? 's' : ''} (${lights === 1 ? 'one single lamp' : `${lights} lamps, no more and no fewer`}), ${lights > 1 ? 'evenly spaced ' : ''}in the long wall farthest from the camera about 60 cm below the water surface, so ${lights > 1 ? 'all of them are' : 'it is'} clearly visible; no other lights anywhere in the pool${time === 'dusk' ? `. The light${lights > 1 ? 's are' : ' is'} switched on and glowing ${{ white: 'warm white', blue: 'blue', rgb: 'in soft changing colours (one shown in turquoise, one in violet)' }[lightColor]}` : '. Daylight, so the light' + (lights > 1 ? 's are' : ' is') + ' switched off'}.`;
  const copingEn = { light: 'light natural stone coping', dark: 'dark grey stone coping', wood: 'wooden deck coping' }[coping];
  const timeEn = time === 'dusk'
    ? 'Time of day: blue hour at dusk; the garden is softly darker and the illuminated pool is the brightest element of the picture.'
    : 'Time of day: natural daylight matching the original photo.';
  const liner = ELBE_LINER_EN[linerId];
  const dims = `${length} x ${width} m, ${depth} m deep`;

  const prompt = (surround: string, withSwatch: boolean) => [
    'Edit the first image (a garden photo). A red four-sided outline marks the four corners of a new in-ground concrete swimming pool; the pool edges must follow that outline exactly, in the perspective of the photo.',
    `Build a ${shapeEn} pool of ${dims}, scaled correctly to the house and garden.`,
    withSwatch
      ? `The pool floor and walls are lined with an ELBE reinforced PVC pool membrane, ${liner}. The second image is a swatch of that membrane: reproduce its exact colour, pattern and texture on the whole pool interior, seen through clear water.`
      : `The pool floor and walls are lined with an ELBE reinforced PVC pool membrane, ${liner}.`,
    UNIFORM_LINER,
    'The water colour follows naturally from the membrane colour (grey or sand stone gives a natural turquoise tint, dark membranes give deep water).',
    `It is ${systemEn}.`,
    `Exactly ${jets} small round white return inlet jet${jets > 1 ? 's' : ''} in the walls about 30 cm below the water surface.${lightEn}`,
    `${stairsEn[0].toUpperCase()}${stairsEn.slice(1)}. ${copingEn[0].toUpperCase()}${copingEn.slice(1)} around the edge.`,
    `Surroundings: ${surround}.`,
    timeEn,
    'Keep everything outside the pool area unchanged (house, hedge, walls, sea, mountains, sky, framing) and remove the red outline.',
    'Photorealistic architectural photograph, correct perspective, reflections and shadows. No text, no people.',
  ].join(' ');

  return { prompt, expect: { lights } as VizExpect };
};

// Montažni FP bazeni (cjenik mondo-acqua.hr) i CF group folije za njih.
const FP_MODELS: Record<string, { shape: 'rect' | 'oval'; length: number; width: number }> = Object.fromEntries(
  [
    ['FP pravokutni 6,00 x 3,00', 'rect', 6, 3], ['FP pravokutni 7,00 x 3,50', 'rect', 7, 3.5], ['FP pravokutni 8,00 x 4,00', 'rect', 8, 4],
    ['FP pravokutni 9,00 x 4,50', 'rect', 9, 4.5], ['FP pravokutni 10,00 x 5,00', 'rect', 10, 5],
    ['FP ovalni 4,50 x 3,00', 'oval', 4.5, 3], ['FP ovalni 5,30 x 3,20', 'oval', 5.3, 3.2], ['FP ovalni 6,00 x 3,00', 'oval', 6, 3],
    ['FP ovalni 6,00 x 3,20', 'oval', 6, 3.2], ['FP ovalni 6,23 x 3,60', 'oval', 6.23, 3.6], ['FP ovalni 7,00 x 3,50', 'oval', 7, 3.5],
    ['FP ovalni 7,37 x 3,60', 'oval', 7.37, 3.6], ['FP ovalni 8,00 x 4,00', 'oval', 8, 4], ['FP ovalni 8,40 x 4,00', 'oval', 8.4, 4],
    ['FP ovalni 9,16 x 4,60', 'oval', 9.16, 4.6], ['FP ovalni 11,00 x 5,50', 'oval', 11, 5.5],
  ].map(([k, shape, length, width]) => [k, { shape, length, width }]) as any,
);

const CF_LINER_EN: Record<string, string> = {
  'std-jadransko-plavo': 'smooth plain bright adriatic blue', 'std-svijetloplava': 'smooth plain pale light blue',
  'std-bijela': 'smooth plain white', 'std-pjeskovita': 'smooth plain pale sand', 'std-siva': 'smooth plain medium grey',
  'std-svijetlosiva': 'smooth plain light grey', 'std-tirkizno-zelena': 'smooth plain turquoise green', 'std-crna': 'smooth plain black',
  'std-maslinasto-zelena': 'smooth plain olive green',
  'sup-jadransko-plavo': 'smooth plain bright adriatic blue', 'sup-antracit': 'smooth plain anthracite grey',
  'sup-svijetloplava': 'smooth plain pale light blue', 'sup-pjeskovita': 'smooth plain pale sand',
  'sup-tirkizno-zelena': 'smooth plain turquoise green', 'sup-siva': 'smooth plain medium grey', 'sup-bijela': 'smooth plain white',
  'supd-plavi-granit': 'printed blue granite', 'supd-granit-gris': 'printed grey granite', 'supd-crni-skriljevac': 'printed black slate',
  'supd-plavi-mramor-carrara': 'printed large blue and white marble veins', 'supd-plavi-mramor': 'printed violet-blue marble',
  'supd-pjescani-granit': 'printed sand granite', 'supd-zeleni-granit': 'printed dark green granite',
  'supd-plavi-mozaik': 'printed blue mosaic tiles', 'supd-sivi-mozaik': 'printed grey mosaic tiles',
  'supd-plavi-lomljeni-kamen': 'printed blue and beige broken stone mosaic', 'supd-plavi-stakleni-mozaik': 'printed dark blue and teal glass mosaic',
  'xtra-ardoise': 'dark green-grey slate with embossed 3D stone texture', 'xtra-sivi-granit': 'grey granite with embossed 3D stone texture',
  'xtra-plavi-granit': 'light blue granite with embossed 3D stone texture', 'xtra-pijesak': 'sand stone with embossed 3D texture',
  'cer-bazalt': 'printed dark basalt large stone tiles', 'cer-fidzi-zelena': 'printed dark green large stone tiles',
  'cer-fidzi-siva': 'printed grey large stone tiles', 'cer-fidzi-pijesak': 'printed brown and sand large stone tiles',
  'cer-fidzi-plava': 'printed blue large stone tiles',
};

const buildFp = (b: any) => {
  const model = FP_MODELS[String(b.model)] || FP_MODELS['FP ovalni 4,50 x 3,00'];
  const install = pick(b.install, ['inground', 'semi', 'above'], 'inground');
  const coping = pick(b.coping, ['light', 'dark', 'wood'], 'light');
  const time = pick(b.time, ['day', 'dusk'], 'day');
  const linerId = pick(b.linerId, Object.keys(CF_LINER_EN), 'std-jadransko-plavo');
  const shapeEn = model.shape === 'oval' ? 'elongated oval (two semicircular ends joined by straight sides)' : 'rectangular';
  const installEn = {
    inground: `fully sunk into the ground, with ${{ light: 'light natural stone coping', dark: 'dark grey stone coping', wood: 'a wooden deck edge' }[coping]} around the rim at ground level`,
    semi: `sunk about halfway into the ground; the upper part of the wall rises about 60 cm above the ground and is clad in ${{ light: 'light natural stone', dark: 'dark grey stone', wood: 'horizontal wooden boards' }[coping]}, with matching coping on top`,
    above: 'standing on the ground, its whole outer wall clad in horizontal wooden boards, with a wooden coping and a few wooden steps leading up to it',
  }[install];
  const liner = CF_LINER_EN[linerId];
  const timeEn = time === 'dusk'
    ? 'Time of day: blue hour at dusk; the garden is softly darker and the pool water glows gently.'
    : 'Time of day: natural daylight matching the original photo.';

  const prompt = (surround: string, withSwatch: boolean) => [
    'Edit the first image (a garden photo). A red four-sided outline marks where a new swimming pool goes; the pool must fit inside that outline exactly, in the perspective of the photo.',
    `Build a ${shapeEn} prefabricated steel-wall swimming pool of ${model.length} x ${model.width} m, scaled correctly to the house and garden. It is ${installEn}.`,
    withSwatch
      ? `The pool floor and walls are lined with one seamless reinforced PVC liner, ${liner}. The second image is a swatch of that liner: reproduce its exact colour, pattern and texture on the whole pool interior, seen through clear water.`
      : `The pool floor and walls are lined with one seamless reinforced PVC liner, ${liner}.`,
    UNIFORM_LINER,
    'The water colour follows naturally from the liner colour.',
    'A stainless-steel pool ladder on one side, one white rectangular skimmer mouth just under the rim and two small white return jets in the wall. No built-in steps.',
    `Surroundings: ${surround}.`,
    timeEn,
    'Keep everything outside the pool area unchanged (house, hedge, walls, sea, mountains, sky, framing) and remove the red outline.',
    'Photorealistic architectural photograph, correct perspective, reflections and shadows. No text, no people.',
  ].join(' ');

  return { prompt, expect: {} as VizExpect };
};

registerRoute(app, 'post', '/visualize', async (c: any) => {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return c.json({ error: 'AI vizualizacija još nije uključena.' }, 503);

  const body = await c.req.json().catch(() => ({}));
  const parcel = parseDataUrl(body.markedImage);
  if (!parcel) return c.json({ error: 'Učitajte fotografiju parcele.' }, 400);
  if (parcel.data.length > 8_000_000) return c.json({ error: 'Fotografija je prevelika.' }, 400);
  const custom = body.fp && typeof body.fp === 'object' ? buildFp(body.fp)
    : body.custom && typeof body.custom === 'object' ? buildCustom(body.custom) : null;
  const pool = custom ? null : await kv.get(`catalog:pools:${String(body.poolId || '')}`);
  if (!custom && (!pool || pool.active === false)) return c.json({ error: 'Odaberite bazen iz kataloga.' }, 400);
  const variants = Math.min(Math.max(Number(body.variants) || 2, 1), 3);

  // Dnevno ograničenje: prijavljeni po računu, gosti po IP adresi.
  const user = await optionalUser(c);
  const day = new Date().toISOString().slice(0, 10);
  const who = user ? `u:${user.id}` : `ip:${(c.req.header('x-forwarded-for') || 'unknown').split(',')[0].trim()}`;
  const limit = user ? (isMondoAdmin(user) ? 1000 : VIZ_LIMIT_USER) : VIZ_LIMIT_GUEST;
  const counterKey = `viz:count:${day}:${who}`;
  const used = Number((await kv.get(counterKey))?.n || 0);
  if (used + variants > limit) {
    return c.json({ error: `Dosegnuto je dnevno ograničenje (${limit} vizualizacija). Pokušajte sutra${user ? '' : ' ili se prijavite'}.` }, 429);
  }

  const surround = SURROUNDS[String(body.surround)] || SURROUNDS.keep;
  const parcelPart0 = { inline_data: { mime_type: parcel.mime, data: parcel.data } };

  if (custom) {
    const sw = parseDataUrl(body.linerSwatch);
    const swatch = sw && sw.data.length < 2_000_000 ? sw : null;
    const parts = swatch
      ? [parcelPart0, { inline_data: { mime_type: swatch.mime, data: swatch.data } }, { text: custom.prompt(surround, true) }]
      : [parcelPart0, { text: custom.prompt(surround, false) }];
    const fallback = [parcelPart0, { text: custom.prompt(surround, false) }];
    const gen = async (fix: string[]) => {
      const add = fix.length ? [{ text: `Important corrections: ${fix.join('; ')}.` }] : [];
      return (await geminiImage(apiKey, [...parts, ...add])) || (swatch ? await geminiImage(apiKey, [...fallback, ...add]) : null);
    };
    // Generiraj, provjeri; ako provjera nađe grešku, jedan ponovni pokušaj s ispravkom. Vraća bolju od dvije.
    const one = async () => {
      const first = await gen([]);
      if (!first) return null;
      const c1 = await checkImage(apiKey, first, custom.expect);
      if (c1.ok) return first;
      const second = await gen(c1.issues);
      if (!second) return first;
      const c2 = await checkImage(apiKey, second, custom.expect);
      return c2.issues.length <= c1.issues.length ? second : first;
    };
    const results = (await Promise.all(Array.from({ length: variants }, one))).filter(Boolean);
    if (results.length === 0) return c.json({ error: 'AI trenutno nije uspio izraditi sliku. Pokušajte ponovno ili koristite ručni način.' }, 502);
    await kv.set(counterKey, { n: used + results.length });
    return c.json({ success: true, images: results, remaining: Math.max(limit - used - results.length, 0) });
  }

  const refs = (await Promise.all((pool.images || []).slice(0, 3).map(fetchAsBase64))).filter(Boolean) as any[];
  if (refs.length === 0) return c.json({ error: 'Za ovaj model još nema fotografija.' }, 400);

  const SHAPE_EN: Record<string, string> = { 'Pravokutni': 'rectangular', 'Ovalni': 'oval', 'Slobodni oblik': 'free-form', 'L-oblik': 'L-shaped' };
  const shapeEn = SHAPE_EN[pool.shape] || 'rectangular';
  const nRefs = Math.min(refs.length, 2);
  const prompt = [
    'Edit the first image (a garden photo). A red four-sided outline marks the four corners of a new in-ground swimming pool; the pool edges must follow that outline exactly, in the perspective of the photo.',
    `The next ${nRefs} image(s) are product photos of the pool model to use: a ${shapeEn} pool${pool.dimensions ? ` of ${pool.dimensions}` : ''}. Use only the pool itself from them (shape, lining colour, coping, steps) and ignore everything else in those photos.`,
    'Place that pool, filled with clear blue water, inside the marked area of the garden photo, with correct perspective, scale, lighting and shadows.',
    `Surroundings: ${surround}.`,
    'Keep everything outside the pool area unchanged (house, hedge, walls, sea, mountains, sky, framing) and remove the red outline.',
    'Photorealistic result.',
  ].join(' ');
  const poolText = `a ${shapeEn} in-ground swimming pool (${pool.dimensions || 'about 6 x 3 m'}) with light blue lining, white coping stones and built-in corner steps`;
  const simplePrompt = [
    `Edit this garden photo: build ${poolText} inside the red four-sided outline, with its edges on that outline, filled with clear blue water.`,
    `Surroundings: ${surround}.`,
    'Keep the camera angle, the house, hedge, walls, sea, mountains and sky exactly as they are. Remove the red outline.',
    'Photorealistic, natural daylight, matching shadows and perspective.',
  ].join(' ');
  const parcelPart = { inline_data: { mime_type: parcel.mime, data: parcel.data } };
  const refParts = refs.slice(0, 2).map((ref: any) => ({ inline_data: { mime_type: ref.mime, data: ref.data } }));

  const callGeminiOnce = async (parts: any[], modalities: string[]) => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseModalities: modalities },
      }),
    });
    if (!r.ok) {
      console.error('Gemini error', r.status, await r.text().catch(() => ''));
      return null;
    }
    const j = await r.json();
    const cand = j?.candidates?.[0];
    const outParts = cand?.content?.parts || [];
    const img = outParts.find((p: any) => p.inlineData?.data || p.inline_data?.data);
    const d = img?.inlineData || img?.inline_data;
    if (!d) {
      const text = outParts.map((p: any) => p.text).filter(Boolean).join(' ').slice(0, 400);
      console.error('Gemini no image', JSON.stringify({
        finishReason: cand?.finishReason, finishMessage: cand?.finishMessage,
        blockReason: j?.promptFeedback?.blockReason, text,
      }));
      return null;
    }
    return `data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}`;
  };
  // 1) fotografija parcele + referentne fotografije modela; 2) rezervno: samo parcela + opis modela.
  const callGemini = async () =>
    (await callGeminiOnce([parcelPart, ...refParts, { text: prompt }], ['TEXT', 'IMAGE'])) ||
    (await callGeminiOnce([parcelPart, { text: simplePrompt }], ['TEXT', 'IMAGE']));

  const results = (await Promise.all(Array.from({ length: variants }, callGemini))).filter(Boolean);
  if (results.length === 0) return c.json({ error: 'AI trenutno nije uspio izraditi sliku. Pokušajte ponovno ili koristite ručni način.' }, 502);

  await kv.set(counterKey, { n: used + results.length });
  return c.json({ success: true, images: results, remaining: Math.max(limit - used - results.length, 0) });
});

// Upit za ponudu (vizualizator i glavna stranica): sprema se i šalje e-mailom Mondo Acqui.
registerRoute(app, 'post', '/visualize/inquiry', async (c: any) => {
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0, 120);
  const phone = String(body.phone || '').trim().slice(0, 40);
  const email = String(body.email || '').trim().slice(0, 120);
  const note = String(body.note || '').trim().slice(0, 1000);
  const location = String(body.location || '').trim().slice(0, 200);
  const spec = String(body.spec || '').trim().slice(0, 1500);
  if (!name || (!phone && !isEmail(email))) return c.json({ error: 'Upišite ime i telefon ili e-mail.' }, 400);
  const pool = await kv.get(`catalog:pools:${String(body.poolId || '')}`);
  const img = parseDataUrl(body.image);

  const id = crypto.randomUUID();
  const inquiry: any = { id, name, phone, email, note, location, spec, poolId: pool?.id || null, poolName: pool?.name || '', createdAt: new Date().toISOString(), status: 'new' };
  await kv.set(`admin:viz-inquiries:${id}`, inquiry);

  let emailSent = false;
  let emailError = '';
  try {
    const r: any = await resend.emails.send({
      from: 'Mondo Acqua <orders@resend.dev>',
      to: [INQUIRY_EMAIL],
      ...(isEmail(email) ? { reply_to: email } : {}),
      subject: `UPIT ZA BAZEN: ${name}${pool?.name ? ' – ' + pool.name : spec ? ' – betonski po mjeri' : ''}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px;">
          <h2>Novi upit za ponudu</h2>
          <p><strong>Ime:</strong> ${escapeHtml(name)}</p>
          <p><strong>Telefon:</strong> ${escapeHtml(phone)}</p>
          <p><strong>E-mail:</strong> ${escapeHtml(email)}</p>
          <p><strong>Lokacija:</strong> ${escapeHtml(location)}</p>
          ${pool?.name ? `<p><strong>Model:</strong> ${escapeHtml(pool.name)} ${escapeHtml(pool.dimensions || '')}</p>` : ''}
          ${spec ? `<p><strong>Specifikacija:</strong><br>${escapeHtml(spec).replace(/\n/g, '<br>')}</p>` : ''}
          <p><strong>Detalji:</strong><br>${escapeHtml(note).replace(/\n/g, '<br>')}</p>
          ${img ? '<p>Vizualizacija je u privitku.</p>' : ''}
        </div>`,
      attachments: img ? [{ filename: `vizualizacija-${id.slice(0, 8)}.${img.mime === 'image/png' ? 'png' : 'jpg'}`, content: img.data }] : undefined,
    } as any);
    emailSent = !r?.error;
    if (r?.error) {
      emailError = String(r.error?.message || JSON.stringify(r.error)).slice(0, 300);
      console.error('Inquiry email error:', JSON.stringify(r.error));
    }
  } catch (err) {
    emailError = String(err).slice(0, 300);
    console.error('Inquiry email failed:', err);
  }
  await kv.set(`admin:viz-inquiries:${id}`, { ...inquiry, emailSent, emailError });
  return c.json({ success: true, id, emailSent });
});

registerRoute(app, 'get', '/admin/viz-inquiries', authMiddleware, mondoAdminOnly, async (c: any) => {
  const items = await kv.getByPrefix('admin:viz-inquiries:');
  return c.json(items.sort((a: any, b: any) => (b.createdAt || '').localeCompare(a.createdAt || '')));
});


app.all('*', (c) => c.json({ error: 'Not Found', path: c.req.path }, 404));

Deno.serve(app.fetch);
