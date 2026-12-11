// GeoCheck – model vezan uz Projekt. Statusi nikad ne znače „gradnja dopuštena“.
// Svaki nalaz nosi otisak (fingerprint) identiteta, geometrije i smještaja; promjena bilo čega ga čini zastarjelim.
import type { ParcelGeom, Ring, GeoAssessment } from './geometry';
import { assess, rectangle, inHtrsBounds, validParcel } from './geometry';
import LOCAL_RULES from '../../../../tools/geocheck/local_rules.json';

export type CheckStatus = 'UNKNOWN' | 'REVIEW_REQUIRED' | 'POTENTIAL_CONFLICT' | 'DOCUMENTED_REVIEW';

export interface ParcelIdentity {
  municipality: string;
  /** Šifra i/ili naziv katastarske općine – broj čestice bez k.o. nije jedinstven */
  cadastralMunicipality: string;
  parcelNumber: string;
  /** Nacionalna katastarska referenca iz DGU odgovora, prepisana i provjerena ručno */
  nationalReference?: string;
}

export interface GeometrySnapshot {
  crs: 'EPSG:3765';
  parts: ParcelGeom;
  source: string;
  retrievedAt?: string;
  verified: false;              // geometrija se nikad ne prikazuje kao ovjerena
}

export interface PoolPlacement {
  /** Vanjski (konstrukcijski) tlocrt, m – NE površina vode */
  outerLength: number | null;
  outerWidth: number | null;
  center: [number, number] | null;
  rotationDeg: number;
  kind: 'private-buried' | 'above' | 'public' | 'reconstruction';
}

export interface EvidenceItem { topic: string; status: CheckStatus; source: string; date: string; note: string; fingerprint: string }

export interface GeoCheckState {
  schemaVersion: '0.4';
  revision: number;
  identity: ParcelIdentity;
  geometry: GeometrySnapshot | null;
  placement: PoolPlacement;
  manualSetback: { metres: number | null; source: string; fingerprint: string } | null;
  evidence: EvidenceItem[];
}

export const TOPICS = [
  'Identitet i geometrija građevne čestice', 'Namjena prostora i primjenjivi planovi (PPU/GUP/UPU)',
  'Odmak od međa, prometnica i građevinski pravac', 'Površina bazena, kig/kis, zelenilo i izgrađenost',
  'Posebni režimi: obala, baština, priroda, infrastruktura', 'Strojarnica, potporni zidovi, iskop i pristup',
  'Vodoopskrba, odvodnja i ispust bazenske vode', 'Dokumentacija, posebni uvjeti i stručna potvrda',
] as const;

export const identityKey = (i: ParcelIdentity) =>
  [i.municipality, i.cadastralMunicipality, i.parcelNumber].map((s) => s.trim().toLocaleLowerCase('hr')).join('|');

export function fingerprint(s: Pick<GeoCheckState, 'identity' | 'geometry' | 'placement'>): string {
  return JSON.stringify([identityKey(s.identity), s.identity.nationalReference ?? '', s.geometry?.parts ?? null, s.geometry?.source ?? '', s.placement]);
}

export function newGeoCheck(): GeoCheckState {
  return {
    schemaVersion: '0.4', revision: 0,
    identity: { municipality: '', cadastralMunicipality: '', parcelNumber: '' },
    geometry: null,
    placement: { outerLength: null, outerWidth: null, center: null, rotationDeg: 0, kind: 'private-buried' },
    manualSetback: null,
    evidence: TOPICS.map((topic) => ({ topic, status: 'UNKNOWN', source: '', date: '', note: '', fingerprint: '' })),
  };
}

/** Promjena identiteta čestice: briše geometriju, odmak i SVU evidenciju (sprječava prijenos s drugog projekta). */
export function changeIdentity(s: GeoCheckState, identity: ParcelIdentity): GeoCheckState {
  if (identityKey(identity) === identityKey(s.identity) && identity.nationalReference === s.identity.nationalReference) return { ...s, identity };
  const n = newGeoCheck();
  return { ...n, identity, revision: s.revision + 1, placement: { ...s.placement, center: null } };
}

/** Promjena geometrije ili smještaja: statusi i datumi postaju UNKNOWN, bilješke i izvori ostaju kao trag (samo ista čestica). */
export function changeDesign(s: GeoCheckState, patch: Partial<Pick<GeoCheckState, 'geometry' | 'placement'>>): GeoCheckState {
  const next = { ...s, ...patch };
  if (fingerprint(next) === fingerprint(s)) return next;
  const geometryReplaced = patch.geometry !== undefined && JSON.stringify(patch.geometry?.parts) !== JSON.stringify(s.geometry?.parts);
  return {
    ...next, revision: s.revision + 1, manualSetback: null,
    evidence: s.evidence.map((e) => geometryReplaced
      ? { topic: e.topic, status: 'UNKNOWN', source: '', date: '', note: '', fingerprint: '' }
      : { ...e, status: 'UNKNOWN', date: '', fingerprint: '' }),
  };
}

export function setEvidence(s: GeoCheckState, i: number, e: Omit<EvidenceItem, 'topic' | 'fingerprint'>): GeoCheckState {
  const fp = fingerprint(s);
  return { ...s, evidence: s.evidence.map((x, k) => (k === i ? { ...x, ...e, fingerprint: fp } : x)) };
}

/** Evidencija je dokumentirana samo s izvorom, datumom, bilješkom i važećim otiskom. */
export const isDocumented = (s: GeoCheckState, e: EvidenceItem) =>
  e.status !== 'UNKNOWN' && !!e.source.trim() && !!e.date && !!e.note.trim() && e.fingerprint === fingerprint(s);

/** candidate = pronađen odmak/površina; allowed-no-setback = bazen dopušten, poseban odmak nije pronađen;
 *  partial = pronađena samo opća pravila za pomoćne građevine; not-found = u pregledanim tekstovima nema pravila za bazen. */
export type RuleStatus = 'candidate' | 'allowed-no-setback' | 'partial' | 'not-found';
export interface LocalRule { id: string; municipality: string; plan?: string; reference: string; publication: string; source: string; checkedAt: string; minimumSetbackM: number | null; maximumPoolAreaM2?: number; note?: string; scope: string; status: RuleStatus; autoApply: boolean; reviewRequired: string[] }
export const LOCAL_RULE_CANDIDATES = LOCAL_RULES as LocalRule[];
/** Svih 36 gradova i općina Primorsko-goranske županije (abecedno). */
export const PGZ_JLS = LOCAL_RULE_CANDIDATES.map((r) => r.municipality).sort((x, y) => x.localeCompare(y, 'hr'));
const ALIAS: Record<string, string> = { vinodolska: 'Vinodolska općina', 'vinodolska opcina': 'Vinodolska općina', 'malinska': 'Malinska-Dubašnica', 'malinska dubasnica': 'Malinska-Dubašnica' };
const fold = (s: string) => s.trim().toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[-–]/g, ' ').replace(/\s+/g, ' ');
/** „Grad Opatija“, „opcina matulji“, „Malinska“ → službeni naziv JLS u PGŽ, ili null. */
export function normalizeMunicipality(input: string): string | null {
  const f = fold(input).replace(/^(grad|opcina)\s+/, '');
  if (!f) return null;
  if (ALIAS[f]) return ALIAS[f];
  return PGZ_JLS.find((m) => fold(m) === f) ?? null;
}
/** Kandidati odredbi za JLS – nikad se ne primjenjuju automatski. */
export const ruleCandidates = (municipality: string) => {
  const m = normalizeMunicipality(municipality);
  return m ? LOCAL_RULE_CANDIDATES.filter((r) => r.municipality === m) : [];
};

export function nationalRegime(kind: PoolPlacement['kind'], footprintM2: number | null): { status: CheckStatus; text: string } {
  if (footprintM2 == null || !Number.isFinite(footprintM2) || footprintM2 <= 0) return { status: 'UNKNOWN', text: 'Nedostaju vanjske dimenzije bazena.' };
  if (kind === 'private-buried' && footprintM2 <= 100) return { status: 'REVIEW_REQUIRED', text: 'Kandidat režima bez građevinske dozvole uz glavni projekt (čl. 4. t. 1. c Pravilnika o jednostavnim i drugim građevinama i radovima). Usklađenost s prostornim planom ostaje potrebna; nije potvrda dopuštenosti.' };
  return { status: 'REVIEW_REQUIRED', text: 'Izvan automatiziranog pravila: potreban stručni pregled režima gradnje.' };
}

export interface GeoCheckResult {
  geometry: { status: CheckStatus; text: string; assessment: GeoAssessment | null };
  setback: { status: CheckStatus; text: string };
  national: { status: CheckStatus; text: string };
  candidates: LocalRule[];
  openItems: number;
  overall: CheckStatus;
}

export function evaluate(s: GeoCheckState): GeoCheckResult {
  const { outerLength: L, outerWidth: W, center, rotationDeg, kind } = s.placement;
  const fp = L != null && W != null && L > 0 && W > 0 ? L * W : null;
  let geo: GeoCheckResult['geometry'] = { status: 'UNKNOWN', text: 'Nema geometrije čestice ili smještaja bazena.', assessment: null };
  if (s.geometry && center && fp != null) {
    try {
      validParcel(s.geometry.parts);
      const pool: Ring = rectangle(center[0], center[1], L!, W!, rotationDeg);
      const a = assess(s.geometry.parts, pool);
      geo = a.contained
        ? { status: 'REVIEW_REQUIRED', text: `Bazen je unutar prikazane geometrije; najmanji razmak ${a.clearanceM!.toLocaleString('hr-HR', { maximumFractionDigits: 2 })} m do prikazane granice (nije pravna međa ni geodetska izmjera).`, assessment: a }
        : { status: 'POTENTIAL_CONFLICT', text: 'Bazen dodiruje ili prelazi prikazanu granicu ili rupu u čestici.', assessment: a };
    } catch (e) { geo = { status: 'UNKNOWN', text: (e as Error).message, assessment: null }; }
  }
  const ms = s.manualSetback;
  let setback: GeoCheckResult['setback'] = { status: 'UNKNOWN', text: 'Nema unesene primjenjive odredbe s izvorom.' };
  if (ms && ms.metres != null && ms.source.trim() && ms.fingerprint === fingerprint(s)) {
    if (!geo.assessment?.contained) setback = { status: 'UNKNOWN', text: 'Nedostaje valjan položaj bazena.' };
    else if (geo.assessment.clearanceM! + 1e-8 < ms.metres) setback = { status: 'POTENTIAL_CONFLICT', text: `Uneseni odmak ${ms.metres} m nije zadovoljen prema prikazanoj geometriji.` };
    else setback = { status: 'REVIEW_REQUIRED', text: 'Uneseni brojčani uvjet zadovoljen prema prikazanoj geometriji; primjenjivost izvora i granice nije verificirana.' };
  }
  const national = nationalRegime(kind, fp);
  const openItems = s.evidence.filter((e) => !isDocumented(s, e)).length;
  const any = (st: CheckStatus) => [geo.status, setback.status, ...s.evidence.map((e) => (isDocumented(s, e) ? e.status : 'UNKNOWN'))].includes(st);
  const overall: CheckStatus = any('POTENTIAL_CONFLICT') ? 'POTENTIAL_CONFLICT' : openItems === 0 && geo.status !== 'UNKNOWN' ? 'DOCUMENTED_REVIEW' : any('REVIEW_REQUIRED') ? 'REVIEW_REQUIRED' : 'UNKNOWN';
  return { geometry: geo, setback, national, candidates: ruleCandidates(s.identity.municipality), openItems, overall };
}

/** Uvoz GeoJSON-a (Polygon/MultiPolygon) u EPSG:3765, s rupama. Odbija stupnjeve i nepotvrđen CRS. */
export function importGeoJson(g: any, crsConfirmed: boolean): ParcelGeom {
  if (!crsConfirmed) throw Error('Prvo potvrdite koordinatni sustav HTRS96/TM (EPSG:3765).');
  if (g?.type === 'FeatureCollection') { if (g.features?.length !== 1) throw Error('Uvezite točno jednu česticu.'); g = g.features[0]; }
  if (g?.type === 'Feature') g = g.geometry;
  const polys: number[][][][] = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : (() => { throw Error('Podržani su Polygon i MultiPolygon.'); })();
  const strip = (r: number[][]): Ring => { const p = r.map((q) => [q[0], q[1]] as [number, number]); if (p.length > 1 && p[0][0] === p.at(-1)![0] && p[0][1] === p.at(-1)![1]) p.pop(); return p; };
  const parts: ParcelGeom = polys.map((rings) => ({ outer: strip(rings[0]), holes: rings.slice(1).map(strip) }));
  if (parts.some((p) => [p.outer, ...p.holes].some((r) => r.some((pt) => !inHtrsBounds(pt))))) throw Error('Očekuju se HTRS96/TM (EPSG:3765) E,N koordinate u metrima, ne WGS84.');
  return validParcel(parts);
}

/** Kratki odgovor za klijenta: „Možete li graditi bazen i pod kojim uvjetima?“ Nikad ne kaže „dopušteno“. */
export interface PlainAnswer { headline: string; conditions: string[]; nextStep: string; tone: 'kandidat' | 'provjera' | 'prepreka' }
export function plainAnswer(s: GeoCheckState): PlainAnswer {
  const r = evaluate(s);
  const { kind, outerLength: L, outerWidth: W } = s.placement;
  const area = L && W ? L * W : null;
  const rule = r.candidates[0];
  const muni = s.identity.municipality.trim();
  const conditions: string[] = [];
  let headline: string; let tone: PlainAnswer['tone'];
  if (kind === 'private-buried' && area != null && area <= 100) {
    headline = 'Ukopani bazen do 100 m² u pravilu se gradi bez građevinske dozvole, uz glavni projekt.';
    tone = 'kandidat';
    conditions.push('Na čestici mora postojati legalna kuća (ili akt za njezinu gradnju); bazen je pomoćna građevina za njezine potrebe.');
  } else if (kind === 'private-buried' && area != null) {
    headline = 'Bazen veći od 100 m² ne ulazi u pojednostavljeni režim – potrebna je provjera vrste dozvole.';
    tone = 'provjera';
  } else if (kind === 'above') {
    headline = 'Za nadzemni ili djelomično ukopani bazen pojednostavljeni režim ne vrijedi – potrebna je provjera.';
    tone = 'provjera';
  } else if (area == null) {
    headline = 'Unesite vanjske mjere bazena za odgovor.';
    tone = 'provjera';
  } else {
    headline = 'Ova vrsta zahvata nije automatizirana – potrebna je stručna provjera.';
    tone = 'provjera';
  }
  const m = (x: number) => String(x).replace('.', ',');
  if (rule && rule.status === 'not-found') {
    conditions.push(`${rule.municipality}: u prostornom planu nismo pronašli posebno pravilo za bazen – vrijede opći uvjeti plana (odmaci za pomoćne građevine), a točan odgovor daje lokacijska informacija.`);
  } else if (rule) {
    const ref = rule.reference ? ` (${rule.reference})` : '';
    if (rule.maximumPoolAreaM2 != null) conditions.push(`${rule.municipality}: bazen najviše ${rule.maximumPoolAreaM2} m²${ref}.`);
    if (rule.minimumSetbackM != null && rule.minimumSetbackM > 0) conditions.push(`${rule.municipality}: najmanje ${m(rule.minimumSetbackM)} m od granice čestice${ref}.`);
    else if (rule.minimumSetbackM == null && rule.status === 'allowed-no-setback') conditions.push(`${rule.municipality}: otvoreni bazen je dopušten na čestici; poseban odmak za bazen nije pronađen – potvrditi u općini.`);
    else if (rule.minimumSetbackM == null && !rule.note) conditions.push(`${rule.municipality}: poseban odmak za bazen nije pronađen – potvrditi u općini.`);
    if (rule.note) conditions.push(`${rule.municipality}: ${rule.note[0].toLocaleLowerCase("hr") + rule.note.slice(1)}`);
    if (rule.maximumPoolAreaM2 != null && area != null && area > rule.maximumPoolAreaM2) { tone = 'prepreka'; conditions.push(`Uneseni bazen (${area.toLocaleString('hr-HR')} m²) veći je od ${rule.maximumPoolAreaM2} m².`); }
  } else if (muni) {
    conditions.push(`„${muni}“ nije grad ni općina u Primorsko-goranskoj županiji – pravila za to područje nisu u našoj bazi.`);
  }
  const clr = r.geometry.assessment?.clearanceM;
  if (r.geometry.status === 'POTENTIAL_CONFLICT') { tone = 'prepreka'; conditions.push('Bazen prelazi ili dodiruje granicu čestice na skici.'); }
  else if (clr != null && rule && rule.status !== 'not-found' && rule.minimumSetbackM != null && rule.minimumSetbackM > 0) {
    const ok = clr + 1e-8 >= rule.minimumSetbackM;
    if (!ok) tone = 'prepreka';
    conditions.push(`Na skici je bazen ${clr.toLocaleString('hr-HR', { maximumFractionDigits: 2 })} m od granice – ${ok ? 'zadovoljava' : 'NE zadovoljava'} ${m(rule.minimumSetbackM)} m (procjena, nije geodetska izmjera).`);
  }
  conditions.push('Točnu zonu i eventualni detaljniji plan potvrđuje lokacijska informacija općine.');
  return { headline, conditions, nextStep: 'Zatražite lokacijsku informaciju (čl. 37. Zakona o prostornom uređenju) i povjerite glavni projekt ovlaštenom projektantu.', tone };
}
