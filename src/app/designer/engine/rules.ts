// Verzionirana projektna pravila. Svako pravilo ima izvor i status.
// status 'pretpostavka' = nije potvrđeno normom ni tehničkim listom; administrator ga mora potvrditi ili promijeniti.
// Vrijednosti ovdje NISU normativ. Proračun uvijek ispisuje ID pravila koje je korišteno.

export type RuleStatus = 'pretpostavka' | 'potvrđeno';
export interface Rule<T = number> { id: string; value: T; unit: string; label: string; source: string; status: RuleStatus }

export interface RuleSet {
  version: string;
  turnoverHours: Rule;          // projektno vrijeme obrta (privatni bazen)
  filterVelocity: Rule;         // projektna brzina filtracije
  maxVelSuction: Rule;          // najveća brzina u usisnom vodu
  maxVelReturn: Rule;           // najveća brzina u povratnom vodu
  pvcRoughnessMm: Rule;         // apsolutna hrapavost PVC-a
  waterKinViscosity: Rule;      // kinematička viskoznost vode (m²/s)
  skimmerAreaPer: Rule;         // tipska procjena: m² površine vode po skimeru
  jetsAreaPer: Rule;            // tipska procjena: m² po povratnoj mlaznici
  lengthReservePct: Rule;       // rezerva duljine cijevi/kabela
  pipeStockLength: Rule;        // trgovačka duljina PVC cijevi
  vatPct: Rule;                 // PDV za HR demonstraciju
}

const a = <T,>(id: string, value: T, unit: string, label: string, source = 'Mondo Acqua – radna pretpostavka, potvrditi'): Rule<T> =>
  ({ id, value, unit, label, source, status: 'pretpostavka' });

export const DEFAULT_RULES: RuleSet = {
  version: 'R-2026.12-demo',
  turnoverHours: a('R-T', 4, 'h', 'Projektno vrijeme obrta (privatni bazen)'),
  filterVelocity: a('R-VF', 35, 'm/h', 'Projektna brzina filtracije (pješčani filter)'),
  maxVelSuction: a('R-VS', 1.5, 'm/s', 'Najveća brzina u usisnom vodu'),
  maxVelReturn: a('R-VR', 2.0, 'm/s', 'Najveća brzina u povratnom vodu'),
  pvcRoughnessMm: a('R-K', 0.0015, 'mm', 'Apsolutna hrapavost PVC-U cijevi', 'Literaturna vrijednost za glatke plastične cijevi – potvrditi kod proizvođača'),
  waterKinViscosity: a('R-NU', 1.0e-6, 'm²/s', 'Kinematička viskoznost vode (~20 °C)', 'Fizikalna konstanta vode pri ~20 °C'),
  skimmerAreaPer: a('R-SK', 25, 'm²', 'Tipska procjena: površina vode po skimeru (ako model skimera nema dopušteni protok)'),
  jetsAreaPer: a('R-MZ', 10, 'm²', 'Tipska procjena: površina vode po povratnoj mlaznici (ako mlaznica nema protok)'),
  lengthReservePct: a('R-REZ', 10, '%', 'Rezerva duljine cijevi i kabela'),
  pipeStockLength: a('R-PAK', 6, 'm', 'Trgovačka duljina PVC-U cijevi (šipka)'),
  vatPct: a('R-PDV', 25, '%', 'PDV (HR demonstracija – porezni tretman potvrđuje korisnik)'),
};

// PVC-U tlačne cijevi: unutarnji promjer izveden iz SDR 21 (PN10 za PVC-U): s = OD/21, ID = OD − 2s.
// To je pretpostavka tlačne klase; stvarni ID uzima se iz kataloga ako postoji.
export const PVC_SDR = 21;
export const PVC_OD = [32, 40, 50, 63, 75, 90, 110] as const;
export const pvcInnerDiameterMm = (od: number, sdr = PVC_SDR) => {
  const wall = Math.round((od / sdr) * 10) / 10;
  return Math.round((od - 2 * wall) * 10) / 10;
};
