import { describe, it, expect } from 'vitest';
import { assess, rectangle, ringArea, parcelArea, validRing, type ParcelGeom, type Ring } from './geometry';
import { newGeoCheck, changeIdentity, changeDesign, setEvidence, isDocumented, evaluate, nationalRegime, importGeoJson, ruleCandidates, identityKey, fingerprint } from './model';

const sq: Ring = [[0, 0], [20, 0], [20, 20], [0, 20]];
const P = (outer: Ring, holes: Ring[] = []): ParcelGeom => [{ outer, holes }];

describe('Regresija V0.3 (16 izvornih testova engine.js)', () => {
  it('pravokutnik 400 m²', () => expect(ringArea(sq)).toBe(400));
  it('bazen unutra, 6 m najmanja udaljenost', () => { const r = assess(P(sq), rectangle(10, 10, 8, 4)); expect(r.contained).toBe(true); expect(r.clearanceM).toBe(6); });
  it('izvan granice', () => expect(assess(P(sq), rectangle(19, 10, 8, 4)).contained).toBe(false));
  it('dodir granice', () => expect(assess(P(sq), rectangle(4, 10, 8, 4)).contained).toBe(false));
  it('rotacija', () => expect(Math.abs(ringArea(rectangle(10, 10, 8, 4, 45)) - 32)).toBeLessThan(1e-8));
  it('konkavni poligon – presijecanje', () => expect(assess(P([[0, 0], [20, 0], [20, 20], [12, 20], [12, 8], [8, 8], [8, 20], [0, 20]]), rectangle(10, 12, 16, 2)).contained).toBe(false));
  it('odbija samopresijecanje', () => expect(() => validRing([[0, 0], [10, 10], [0, 10], [10, 0]])).toThrow());
  it('odbija negativne dimenzije', () => expect(() => rectangle(0, 0, -1, 2)).toThrow());
  it('GeoJSON EPSG:3765', () => expect(importGeoJson({ type: 'Polygon', coordinates: [[[450000, 5020000], [450020, 5020000], [450020, 5020020], [450000, 5020020], [450000, 5020000]]] }, true)[0].outer).toHaveLength(4));
  it('odbija stupnjeve', () => expect(() => importGeoJson({ type: 'Polygon', coordinates: [[[14, 45], [15, 45], [15, 46], [14, 45]]] }, true)).toThrow());
  it('100 m² samo kandidat', () => expect(nationalRegime('private-buried', 100).text).toMatch(/Kandidat/));
  it('iznad 100 m²', () => expect(nationalRegime('private-buried', 100.1).text).toMatch(/Izvan/));
  it('javni bazen nije automatiziran', () => expect(nationalRegime('public', 32).text).toMatch(/Izvan/));
  it('99,9 m² kandidat, nikad automatski dopušteno', () => { const r = nationalRegime('private-buried', 99.9); expect(r.status).toBe('REVIEW_REQUIRED'); expect(r.text).toMatch(/nije potvrda/); });
});

describe('Nove mogućnosti V0.4: rupe i multipoligoni', () => {
  const hole: Ring = [[8, 8], [12, 8], [12, 12], [8, 12]];
  it('površina s rupom = 400 − 16', () => expect(parcelArea(P(sq, [hole]))).toBe(384));
  it('bazen preko rupe nije unutar', () => expect(assess(P(sq, [hole]), rectangle(10, 10, 8, 4)).contained).toBe(false));
  it('bazen koji obuhvaća cijelu rupu nije unutar', () => expect(assess(P(sq, [[[9.5, 9.5], [10.5, 9.5], [10.5, 10.5], [9.5, 10.5]]]), rectangle(10, 10, 8, 4)).contained).toBe(false));
  it('razmak se mjeri i do ruba rupe', () => {
    const r = assess(P(sq, [[[8, 15], [10, 15], [10, 17], [8, 17]]]), rectangle(10, 10, 8, 4));
    expect(r.contained).toBe(true); expect(r.clearanceM).toBeCloseTo(3, 6); // od rupe (y=15) do bazena (y=12)
  });
  it('rupa izvan vanjskog prstena se odbija', () => expect(() => assess(P(sq, [[[30, 30], [32, 30], [32, 32]]]), rectangle(10, 10, 2, 2))).toThrow());
  it('multipoligon: bazen u drugom dijelu', () => {
    const mp: ParcelGeom = [{ outer: sq, holes: [] }, { outer: [[100, 0], [120, 0], [120, 20], [100, 20]], holes: [] }];
    const r = assess(mp, rectangle(110, 10, 8, 4)); expect(r.contained).toBe(true); expect(r.partIndex).toBe(1); expect(r.parcelAreaM2).toBe(800);
  });
  it('multipoligon: bazen preko dva dijela nije unutar', () => {
    const mp: ParcelGeom = [{ outer: sq, holes: [] }, { outer: [[20, 0], [40, 0], [40, 20], [20, 20]], holes: [] }];
    expect(assess(mp, rectangle(20, 10, 8, 4)).contained).toBe(false);
  });
  it('GeoJSON MultiPolygon s rupom', () => {
    const g = importGeoJson({ type: 'MultiPolygon', coordinates: [[[[450000, 5020000], [450020, 5020000], [450020, 5020020], [450000, 5020020]], [[450008, 5020008], [450012, 5020008], [450012, 5020012], [450008, 5020012]]]] }, true);
    expect(g[0].holes).toHaveLength(1);
  });
  it('bez potvrde CRS-a uvoz se odbija', () => expect(() => importGeoJson({ type: 'Polygon', coordinates: [sq] }, false)).toThrow(/koordinatni/));
});

describe('Identitet, revizije i zastarjeli nalazi', () => {
  const base = () => {
    let s = newGeoCheck();
    s = changeIdentity(s, { municipality: 'Kastav', cadastralMunicipality: 'Kastav', parcelNumber: '123/4' });
    s = changeDesign(s, { geometry: { crs: 'EPSG:3765', parts: P(sq.map(([x, y]) => [450000 + x, 5020000 + y])), source: 'test', verified: false }, placement: { outerLength: 8, outerWidth: 4, center: [450010, 5020010], rotationDeg: 0, kind: 'private-buried' } });
    return setEvidence(s, 0, { status: 'REVIEW_REQUIRED', source: 'Izvor', date: '2026-12-11', note: 'Bilješka' });
  };
  it('isti broj čestice u različitim k.o. su različiti identiteti', () => {
    expect(identityKey({ municipality: 'Kastav', cadastralMunicipality: 'Kastav', parcelNumber: '123/4' }))
      .not.toBe(identityKey({ municipality: 'Kastav', cadastralMunicipality: 'Spinčići', parcelNumber: '123/4' }));
  });
  it('promjena k.o. briše geometriju i svu evidenciju', () => {
    const s = changeIdentity(base(), { municipality: 'Kastav', cadastralMunicipality: 'Spinčići', parcelNumber: '123/4' });
    expect(s.geometry).toBeNull(); expect(s.evidence.every((e) => e.status === 'UNKNOWN' && !e.note)).toBe(true);
  });
  it('promjena dimenzija: status UNKNOWN, bilješka ostaje, revizija raste', () => {
    const a = base(); const s = changeDesign(a, { placement: { ...a.placement, outerLength: 9 } });
    expect(s.evidence[0].status).toBe('UNKNOWN'); expect(s.evidence[0].note).toBe('Bilješka'); expect(s.revision).toBeGreaterThan(a.revision);
  });
  it('pomicanje bazena poništava dokumentiranu evidenciju', () => {
    const a = base(); expect(isDocumented(a, a.evidence[0])).toBe(true);
    const s = changeDesign(a, { placement: { ...a.placement, center: [450011, 5020010] } });
    expect(isDocumented(s, s.evidence[0])).toBe(false);
  });
  it('zamjena geometrije briše i bilješke', () => {
    const a = base(); const s = changeDesign(a, { geometry: { ...a.geometry!, parts: P([[450000, 5020000], [450030, 5020000], [450030, 5020030], [450000, 5020030]]) } });
    expect(s.evidence[0].note).toBe('');
  });
  it('ručni odmak vrijedi samo za otisak pod kojim je unesen', () => {
    const a = base(); const s = { ...a, manualSetback: { metres: 7, source: 'čl. X', fingerprint: fingerprint(a) } };
    expect(evaluate(s).setback.status).toBe('POTENTIAL_CONFLICT'); // razmak 6 m < 7 m
    const moved = changeDesign(s, { placement: { ...s.placement, rotationDeg: 10 } });
    expect(moved.manualSetback).toBeNull(); expect(evaluate(moved).setback.status).toBe('UNKNOWN');
  });
  it('nikad „dopušteno“: unutar čestice je REVIEW_REQUIRED', () => {
    const r = evaluate(base()); expect(r.geometry.status).toBe('REVIEW_REQUIRED'); expect(r.overall).not.toBe('DOCUMENTED_REVIEW');
  });
  it('Kastav kandidat odredbe se ne primjenjuje automatski; Rijeka nema kandidata', () => {
    const c = ruleCandidates('Kastav'); expect(c).toHaveLength(1); expect(c[0].autoApply).toBe(false); expect(c[0].minimumSetbackM).toBe(3);
    expect(ruleCandidates('Rijeka')[0].status).toBe('not-found'); expect(ruleCandidates('Zagreb')).toHaveLength(0);
    expect(evaluate(base()).setback.status).toBe('UNKNOWN');
  });
});

import { plainAnswer, PGZ_JLS, normalizeMunicipality } from './model';
describe('Kratki odgovor za klijenta', () => {
  const mk = (kind: any, L: number, W: number, muni = 'Kastav', center: [number, number] = [450010, 5020010]) => {
    let s = changeIdentity(newGeoCheck(), { municipality: muni, cadastralMunicipality: 'X', parcelNumber: '1' });
    return changeDesign(s, { geometry: { crs: 'EPSG:3765', parts: P(sq.map(([x, y]) => [450000 + x, 5020000 + y])), source: 't', verified: false }, placement: { outerLength: L, outerWidth: W, center, rotationDeg: 0, kind } });
  };
  it('ukopani 8×4 u Kastvu: kandidat, 3 m i 100 m², razmak 6 m zadovoljava', () => {
    const a = plainAnswer(mk('private-buried', 8, 4));
    expect(a.tone).toBe('kandidat'); expect(a.headline).toMatch(/bez građevinske dozvole/);
    expect(a.conditions.join(' ')).toMatch(/3 m/); expect(a.conditions.join(' ')).toMatch(/zadovoljava 3 m/);
  });
  it('razmak 2 m < 3 m u Kastvu: prepreka', () => expect(plainAnswer(mk('private-buried', 8, 4, 'Kastav', [450006, 5020010])).tone).toBe('prepreka'));
  it('nadzemni: provjera, ne „bez dozvole“', () => { const a = plainAnswer(mk('above', 8, 4)); expect(a.tone).toBe('provjera'); expect(a.headline).not.toMatch(/bez građevinske/); });
  it('ukopani 12×9 = 108 m²: provjera i prekoračenje Kastva', () => expect(plainAnswer(mk('private-buried', 12, 9)).tone).toBe('prepreka'));
  it('mjesto izvan PGŽ: jasno rečeno da nije u bazi', () => expect(plainAnswer(mk('private-buried', 8, 4, 'Zagreb')).conditions.join(' ')).toMatch(/nije grad ni općina u Primorsko-goranskoj/));
  it('općina bez pravila za bazen (Opatija): opći uvjeti i lokacijska informacija, bez provjere odmaka', () => {
    const t = plainAnswer(mk('private-buried', 8, 4, 'Opatija')).conditions.join(' ');
    expect(t).toMatch(/nismo pronašli posebno pravilo/); expect(t).not.toMatch(/zadovoljava/);
  });
  it('svih 36 JLS u PGŽ ima zapis, nazivi se normaliziraju', () => {
    expect(PGZ_JLS).toHaveLength(36);
    expect(normalizeMunicipality('Grad Opatija')).toBe('Opatija');
    expect(normalizeMunicipality('opcina cavle')).toBe('Čavle');
    expect(normalizeMunicipality('Malinska')).toBe('Malinska-Dubašnica');
    expect(normalizeMunicipality('Zagreb')).toBeNull();
  });
  it('Čavle 1,5 m: razmak 1 m je prepreka', () => expect(plainAnswer(mk('private-buried', 8, 4, 'Općina Čavle', [450005, 5020010])).tone).toBe('prepreka'));
  it('Novi Vinodolski: bez minimalnog odmaka, uvjet dvostrukog zida', () => {
    const a = plainAnswer(mk('private-buried', 8, 4, 'Novi Vinodolski', [450005, 5020010]));
    expect(a.tone).toBe('kandidat'); expect(a.conditions.join(' ')).toMatch(/dvostruki zid/);
  });
  it('Kastav: napomena o cesti ostaje', () => expect(plainAnswer(mk('private-buried', 8, 4)).conditions.join(' ')).toMatch(/prema cesti/));
});

import { readFileSync } from 'node:fs';
describe('Javna stranica Provjera gradnje', () => {
  it('koristi iste podatke kao GeoCheck (public/mondo-web/geocheck-pravila.json)', () => {
    const a = readFileSync('tools/geocheck/local_rules.json', 'utf8'), b = readFileSync('public/mondo-web/geocheck-pravila.json', 'utf8');
    expect(JSON.parse(b)).toEqual(JSON.parse(a));
  });
});
