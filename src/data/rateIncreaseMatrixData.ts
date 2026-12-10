import { UserPersona } from '../types';
import {
  broadcastCloudChange,
  markRecordIdsDeleted,
} from '../utils/cloudSyncService';
import {
  getManagerialMonthData,
  saveManagerialMonthData,
  computeClientBillingFormulas,
  parseFlexibleHours,
} from './managerialSheetsData';

export const STORAGE_KEY_RATE_MATRIX = 'invict_rate_increase_matrix';
export const RATE_MATRIX_MUTATION_EVENT = 'invict_rate_matrix_mutation';

export type RateRowColorTag =
  | 'green'
  | 'purple'
  | 'magenta'
  | 'blue'
  | 'cyan'
  | 'yellow'
  | 'slate';

export interface RateMatrixMonth {
  period: string; // 'YYYY-MM', ej: '2026-09'
  label: string;  // Ej: 'SEPTIEMBRE'
  referencePercent: number; // % de aumento mensual de referencia (ej: 2.85, 2.16, 2.24, 4.01)
}

export interface RateMatrixCell {
  rate: number | null;           // Tarifa hora neta ($ ARS)
  percentApplied: number | null; // % de aumento aplicado a este cliente en este mes
  notes?: string;
}

export interface RateMatrixClientRow {
  id: string;
  order: number;
  clientName: string;
  colorTag: RateRowColorTag;
  showVatDual?: boolean; // Muestra "Neto // Con IVA (21%)" como Cámara de la Construcción y Barrio El Resguardo
  cells: Record<string, RateMatrixCell>;
  updatedAtMs?: number;
  updatedBy?: string;
}

export interface RateIncreaseMatrixData {
  months: RateMatrixMonth[];
  rows: RateMatrixClientRow[];
  updatedAtMs?: number;
  deletedRowIds?: string[];
}

export const RATE_ROW_COLOR_STYLES: Record<
  RateRowColorTag,
  { label: string; bg: string; border: string; text: string; dot: string }
> = {
  green: {
    label: 'Verde (Estándar / HCO / Fuesmen)',
    bg: 'bg-emerald-950/55',
    border: 'border-emerald-700/60',
    text: 'text-emerald-200',
    dot: 'bg-emerald-400',
  },
  purple: {
    label: 'Violeta (Cepas / Kraft)',
    bg: 'bg-purple-950/60',
    border: 'border-purple-600/60',
    text: 'text-purple-200',
    dot: 'bg-purple-400',
  },
  magenta: {
    label: 'Fucsia (Educación / Torres)',
    bg: 'bg-fuchsia-950/60',
    border: 'border-fuchsia-600/60',
    text: 'text-fuchsia-200',
    dot: 'bg-fuchsia-400',
  },
  blue: {
    label: 'Azul (Edificios / Corporativo)',
    bg: 'bg-blue-950/60',
    border: 'border-blue-600/60',
    text: 'text-blue-200',
    dot: 'bg-blue-400',
  },
  cyan: {
    label: 'Celeste (Barrios)',
    bg: 'bg-cyan-950/60',
    border: 'border-cyan-600/60',
    text: 'text-cyan-200',
    dot: 'bg-cyan-400',
  },
  yellow: {
    label: 'Dorado (Especial / Presupuesto)',
    bg: 'bg-amber-950/55',
    border: 'border-amber-600/60',
    text: 'text-amber-200',
    dot: 'bg-amber-400',
  },
  slate: {
    label: 'Neutro (Sin grupo)',
    bg: 'bg-slate-800/60',
    border: 'border-slate-600/60',
    text: 'text-slate-200',
    dot: 'bg-slate-400',
  },
};

export const COLOR_TAG_ORDER: RateRowColorTag[] = [
  'green',
  'purple',
  'magenta',
  'blue',
  'cyan',
  'yellow',
  'slate',
];

/**
 * Permiso estricto de visualización y edición:
 * ÚNICAMENTE GERENCIA (Yamila / Gerente) y SUBGERENCIA (Laura / Subgerente).
 */
export function canAccessRateMatrix(persona?: UserPersona | null): boolean {
  if (!persona) return false;
  const dept = (persona.department || '').toUpperCase();
  const prof = (persona.profileType || '').toUpperCase();
  const role = (persona.role || '').toLowerCase();
  const email = (persona.email || '').toLowerCase();
  return (
    dept === 'GERENCIA' ||
    prof === 'GERENTE' ||
    dept === 'SUB_GERENCIA' ||
    prof === 'SUB_GERENTE' ||
    role.includes('sub geren') ||
    role.includes('subgeren') ||
    role.includes('vicepresid') ||
    email.includes('lauragonzalez') ||
    email === 'laura@invictsecurity.com.ar'
  );
}

/**
 * Permiso para sincronizar tarifas confirmadas hacia Planillas Gerenciales (Clientes Facturación):
 * Exclusivo Gerencia General (Yamila / Gerente).
 */
export function canSyncRateMatrixToBilling(persona?: UserPersona | null): boolean {
  if (!persona) return false;
  return (
    persona.department === 'GERENCIA' ||
    persona.profileType === 'GERENTE'
  );
}

export function roundMoney2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeRateWithVat(netRate: number): number {
  return roundMoney2(netRate * 1.21);
}

export function calculateNextMonthRate(prevRate: number, percent: number): number {
  return roundMoney2(prevRate * (1 + percent / 100));
}

export function formatRateARS(n: number | null | undefined): string {
  if (n === null || n === undefined || isNaN(Number(n))) return '-';
  return `$${Number(n).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercentAR(n: number | null | undefined): string {
  if (n === null || n === undefined || isNaN(Number(n))) return '-';
  return `${Number(n).toLocaleString('es-AR', {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}%`;
}

const MONTH_NAMES_ES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];

export function getMonthLabelUpper(period: string): string {
  const parts = (period || '').split('-');
  const m = parseInt(parts[1] || '1', 10);
  const name = MONTH_NAMES_ES[m - 1] || period;
  return name;
}

export function getNextMonthPeriod(period: string): string {
  const parts = (period || '2026-12').split('-');
  let y = parseInt(parts[0] || '2026', 10);
  let m = parseInt(parts[1] || '12', 10);
  m += 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

// Datos iniciales precargados fielmente desde la matriz oficial del PDF (28 clientes)
export const INITIAL_RATE_MATRIX_DATA: RateIncreaseMatrixData = {
  months: [
    { period: '2026-09', label: 'SEPTIEMBRE', referencePercent: 2.85 },
    { period: '2026-10', label: 'OCTUBRE', referencePercent: 2.16 },
    { period: '2026-11', label: 'NOVIEMBRE', referencePercent: 2.24 },
    { period: '2026-12', label: 'DICIEMBRE', referencePercent: 4.01 },
  ],
  rows: [
    {
      id: 'rm-1',
      order: 1,
      clientName: 'ATOMO MILLAN',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 7500.0, percentApplied: 15.5 },
        '2026-10': { rate: 7500.0, percentApplied: 15.5 },
        '2026-11': { rate: 7500.0, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-2',
      order: 2,
      clientName: 'FUESMEN CIUDAD',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 6836.52, percentApplied: 2.85 },
        '2026-10': { rate: 6984.19, percentApplied: 2.16 },
        '2026-11': { rate: 7140.63, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-3',
      order: 3,
      clientName: 'FUESMEN MAIPU',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 6836.52, percentApplied: 2.85 },
        '2026-10': { rate: 6984.19, percentApplied: 2.16 },
        '2026-11': { rate: 7140.63, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-4',
      order: 4,
      clientName: 'FUESMEN SAN RAFAEL',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 6836.52, percentApplied: 2.85 },
        '2026-10': { rate: 6984.19, percentApplied: 2.16 },
        '2026-11': { rate: 7140.63, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-5',
      order: 5,
      clientName: 'FUESMEN HEMODIALISIS',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 8177.1, percentApplied: 2.85 },
        '2026-10': { rate: 8353.73, percentApplied: 2.16 },
        '2026-11': { rate: 8540.85, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-6',
      order: 6,
      clientName: 'COIR',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 7778.24, percentApplied: 2.85 },
        '2026-10': { rate: 7946.25, percentApplied: 2.16 },
        '2026-11': { rate: 8124.24, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-7',
      order: 7,
      clientName: 'ESSENZA',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 6836.52, percentApplied: 2.85 },
        '2026-10': { rate: 6984.19, percentApplied: 2.16 },
        '2026-11': { rate: 7140.63, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-8',
      order: 8,
      clientName: 'CAMARA DE LA CONSTRUCCIÓN',
      colorTag: 'slate',
      showVatDual: true,
      cells: {
        '2026-09': { rate: 11744.08, percentApplied: 2.85 },
        '2026-10': { rate: 11997.75, percentApplied: 0 },
        '2026-11': { rate: 12266.5, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-9',
      order: 9,
      clientName: 'COMPLEJO CEPAS',
      colorTag: 'purple',
      cells: {
        '2026-09': { rate: 9811.89, percentApplied: 2.85 },
        '2026-10': { rate: 9811.89, percentApplied: 2.16 },
        '2026-11': { rate: 10031.67, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-10',
      order: 10,
      clientName: 'CEPAS LIMPIEZA',
      colorTag: 'magenta',
      cells: {
        '2026-09': { rate: 8146.7, percentApplied: 2.5 },
        '2026-10': { rate: 8350.37, percentApplied: 2.5 },
        '2026-11': { rate: 8537.41, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-11',
      order: 11,
      clientName: 'HCO PORTERIA',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 7891.3, percentApplied: 0 },
        '2026-10': { rate: 8061.85, percentApplied: 2.16 },
        '2026-11': { rate: 8242.43, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-12',
      order: 12,
      clientName: 'HCO -EX MESSINA',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 7891.3, percentApplied: 0 },
        '2026-10': { rate: 8061.85, percentApplied: 2.16 },
        '2026-11': { rate: 8242.43, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-13',
      order: 13,
      clientName: 'HCO-OBRA MALARGUE',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 9259.06, percentApplied: 0 },
        '2026-10': { rate: 9459.06, percentApplied: 2.16 },
        '2026-11': { rate: 9670.94, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-14',
      order: 14,
      clientName: 'HCO -OBRA PARAMILLO',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 9390.26, percentApplied: 0 },
        '2026-10': { rate: 9593.08, percentApplied: 2.16 },
        '2026-11': { rate: 9807.96, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-15',
      order: 15,
      clientName: 'HCO -OBRA LAVALLE',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 9390.26, percentApplied: 0 },
        '2026-10': { rate: 9593.08, percentApplied: 2.16 },
        '2026-11': { rate: 9807.96, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-16',
      order: 16,
      clientName: 'HCO- LEONIDAS AGUIRRE',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: null, percentApplied: null },
        '2026-10': { rate: null, percentApplied: null },
        '2026-11': { rate: 9807.96, percentApplied: null },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-17',
      order: 17,
      clientName: 'HCO -OBRA SAN MARTIN',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 9390.26, percentApplied: 0 },
        '2026-10': { rate: 9593.08, percentApplied: 2.16 },
        '2026-11': { rate: 9807.96, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-18',
      order: 18,
      clientName: 'EDIFICIO BANCARIA',
      colorTag: 'blue',
      cells: {
        '2026-09': { rate: 8639.16, percentApplied: 2.85 },
        '2026-10': { rate: 8825.78, percentApplied: 2.16 },
        '2026-11': { rate: 9023.47, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-19',
      order: 19,
      clientName: 'CONSTRUCTORA KRAFT',
      colorTag: 'purple',
      cells: {
        '2026-09': { rate: 8143.15, percentApplied: null },
        '2026-10': { rate: 8319.04, percentApplied: 2.16 },
        '2026-11': { rate: 8505.38, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-20',
      order: 20,
      clientName: 'CONSTRUCTORA KRAFT OBRA',
      colorTag: 'purple',
      cells: {
        '2026-09': { rate: 9537.02, percentApplied: null },
        '2026-10': { rate: 9742.82, percentApplied: 2.16 },
        '2026-11': { rate: 9961.05, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-21',
      order: 21,
      clientName: 'COLEGIO CONSOLATA',
      colorTag: 'magenta',
      cells: {
        '2026-09': { rate: 10295.86, percentApplied: 2.85 },
        '2026-10': { rate: 10518.25, percentApplied: 2.16 },
        '2026-11': { rate: 10753.85, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-22',
      order: 22,
      clientName: 'BARRIO DEL SOLAR',
      colorTag: 'cyan',
      cells: {
        '2026-09': { rate: 7509.68, percentApplied: 2.85 },
        '2026-10': { rate: 7671.99, percentApplied: 2.16 },
        '2026-11': { rate: 7843.84, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-23',
      order: 23,
      clientName: 'BUCOLLINI',
      colorTag: 'blue',
      cells: {
        '2026-09': { rate: 10152.03, percentApplied: 2.85 },
        '2026-10': { rate: 10371.31, percentApplied: 2.16 },
        '2026-11': { rate: 10603.62, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-24',
      order: 24,
      clientName: 'EDIFICIO TORRE LAUREANO',
      colorTag: 'magenta',
      cells: {
        '2026-09': { rate: 10011.57, percentApplied: 2.85 },
        '2026-10': { rate: 10227.82, percentApplied: 2.16 },
        '2026-11': { rate: 10456.92, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-25',
      order: 25,
      clientName: 'TRANSPORTE TRASNVIAL',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 5402.99, percentApplied: 0 },
        '2026-10': { rate: 5519.69, percentApplied: 2.16 },
        '2026-11': { rate: 5643.33, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-26',
      order: 26,
      clientName: 'BARRIO EL RESGUARDO',
      colorTag: 'yellow',
      showVatDual: true,
      cells: {
        '2026-09': { rate: 9440.11, percentApplied: 2.85 },
        '2026-10': { rate: 9644.02, percentApplied: 2.16 },
        '2026-11': { rate: 9860.04, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
    {
      id: 'rm-27',
      order: 27,
      clientName: 'EMEPA SA',
      colorTag: 'green',
      cells: {
        '2026-09': { rate: 9522.43, percentApplied: 0 },
        '2026-10': { rate: 9728.12, percentApplied: 2.16 },
        '2026-11': { rate: 9946.02, percentApplied: 2.24 },
        '2026-12': { rate: null, percentApplied: null },
      },
    },
  ],
  updatedAtMs: 1796800000000,
  deletedRowIds: [],
};

export function getRateIncreaseMatrix(): RateIncreaseMatrixData {
  if (typeof window === 'undefined') return INITIAL_RATE_MATRIX_DATA;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RATE_MATRIX);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.months) && Array.isArray(parsed.rows)) {
        return {
          months: parsed.months.length > 0 ? parsed.months : INITIAL_RATE_MATRIX_DATA.months,
          rows: parsed.rows,
          updatedAtMs: parsed.updatedAtMs || Date.now(),
          deletedRowIds: Array.isArray(parsed.deletedRowIds) ? parsed.deletedRowIds : [],
        };
      }
    }
  } catch (err) {
    console.error('Error loading rate increase matrix:', err);
  }
  return INITIAL_RATE_MATRIX_DATA;
}

export function mergeRateIncreaseMatrix(
  localData: RateIncreaseMatrixData | null | undefined,
  remoteData: RateIncreaseMatrixData | null | undefined
): RateIncreaseMatrixData {
  if (!localData && !remoteData) return INITIAL_RATE_MATRIX_DATA;
  if (!localData) return remoteData as RateIncreaseMatrixData;
  if (!remoteData) return localData;

  const deletedSet = new Set<string>([
    ...(Array.isArray(localData.deletedRowIds) ? localData.deletedRowIds : []),
    ...(Array.isArray(remoteData.deletedRowIds) ? remoteData.deletedRowIds : []),
  ]);

  // Merge months by period, preferring newer data for referencePercent
  const monthMap = new Map<string, RateMatrixMonth>();
  const newerIsLocal = (localData.updatedAtMs || 0) >= (remoteData.updatedAtMs || 0);
  const firstMonths = newerIsLocal ? remoteData.months || [] : localData.months || [];
  const secondMonths = newerIsLocal ? localData.months || [] : remoteData.months || [];
  for (const m of firstMonths) {
    if (m?.period) monthMap.set(m.period, m);
  }
  for (const m of secondMonths) {
    if (m?.period) monthMap.set(m.period, m);
  }
  const mergedMonths = Array.from(monthMap.values()).sort((a, b) =>
    a.period.localeCompare(b.period)
  );

  // Merge rows by ID, preferring the row with higher updatedAtMs
  const rowMap = new Map<string, RateMatrixClientRow>();
  const rowOrder: string[] = [];

  for (const r of remoteData.rows || []) {
    if (!r?.id || deletedSet.has(r.id)) continue;
    rowMap.set(r.id, r);
    rowOrder.push(r.id);
  }

  for (const l of localData.rows || []) {
    if (!l?.id || deletedSet.has(l.id)) continue;
    const r = rowMap.get(l.id);
    if (!r) {
      rowMap.set(l.id, l);
      rowOrder.push(l.id);
    } else {
      const lTs = Number(l.updatedAtMs || 0);
      const rTs = Number(r.updatedAtMs || 0);
      if (lTs > rTs || (lTs === rTs && newerIsLocal)) {
        rowMap.set(l.id, l);
      }
    }
  }

  const mergedRows = rowOrder
    .map((id) => rowMap.get(id)!)
    .filter(Boolean)
    .map((row, idx) => ({ ...row, order: idx + 1 }));

  return {
    months: mergedMonths.length > 0 ? mergedMonths : INITIAL_RATE_MATRIX_DATA.months,
    rows: mergedRows,
    updatedAtMs: Math.max(
      Number(localData.updatedAtMs || 0),
      Number(remoteData.updatedAtMs || 0),
      Date.now()
    ),
    deletedRowIds: Array.from(deletedSet),
  };
}

export function saveRateIncreaseMatrix(
  data: RateIncreaseMatrixData,
  actor: UserPersona,
  summary: string
): RateIncreaseMatrixData {
  const now = Date.now();
  const deletedSet = new Set<string>(Array.isArray(data.deletedRowIds) ? data.deletedRowIds : []);

  let stampedRows = (data.rows || []).map((row, idx) => ({
    ...row,
    order: idx + 1,
  }));

  try {
    const prevRaw = localStorage.getItem(STORAGE_KEY_RATE_MATRIX);
    if (prevRaw) {
      const prev: RateIncreaseMatrixData = JSON.parse(prevRaw);
      const prevMap = new Map((prev.rows || []).map((r) => [r.id, r]));
      const nextIdSet = new Set(stampedRows.map((r) => r.id));
      for (const p of prev.rows || []) {
        if (p?.id && !nextIdSet.has(p.id)) {
          deletedSet.add(p.id);
        }
      }
      stampedRows = stampedRows.map((row) => {
        const oldRow = prevMap.get(row.id);
        if (!oldRow || JSON.stringify(oldRow) !== JSON.stringify(row)) {
          return { ...row, updatedAtMs: now, updatedBy: actor.name };
        }
        return row;
      });
    }
  } catch {
    // ignore diff error
  }

  const deletedArr = Array.from(deletedSet);
  if (deletedArr.length > 0) {
    markRecordIdsDeleted(deletedArr);
  }

  const finalData: RateIncreaseMatrixData = {
    months: data.months,
    rows: stampedRows,
    updatedAtMs: now,
    deletedRowIds: deletedArr,
  };

  try {
    localStorage.setItem(STORAGE_KEY_RATE_MATRIX, JSON.stringify(finalData));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(RATE_MATRIX_MUTATION_EVENT));
    }
    broadcastCloudChange(
      'SHEET_MUTATION',
      summary,
      {
        name: actor.name,
        profile: actor.profileType || actor.department,
        email: actor.email,
      },
      finalData
    );
  } catch (err) {
    console.error('Error saving rate increase matrix:', err);
  }

  return finalData;
}

/**
 * Aplica el % de referencia de un mes a todos los clientes que tengan tarifa en el mes anterior.
 * Si `onlyEmpty` es true, solo rellena los clientes que todavía no tienen valor en ese mes.
 */
export function applyMonthReferencePercent(
  data: RateIncreaseMatrixData,
  targetPeriod: string,
  onlyEmpty: boolean = false
): RateIncreaseMatrixData {
  const monthIdx = data.months.findIndex((m) => m.period === targetPeriod);
  if (monthIdx <= 0) return data;
  const targetMonth = data.months[monthIdx];
  const prevPeriod = data.months[monthIdx - 1].period;
  const pct = Number(targetMonth.referencePercent) || 0;

  const nextRows = data.rows.map((row) => {
    const existing = row.cells[targetPeriod];
    if (onlyEmpty && existing && existing.rate !== null && existing.rate !== undefined) {
      return row;
    }
    const prevCell = row.cells[prevPeriod];
    if (!prevCell || prevCell.rate === null || prevCell.rate === undefined || prevCell.rate <= 0) {
      return row;
    }
    const newRate = calculateNextMonthRate(prevCell.rate, pct);
    return {
      ...row,
      cells: {
        ...row.cells,
        [targetPeriod]: {
          ...existing,
          rate: newRate,
          percentApplied: pct,
        },
      },
    };
  });

  return { ...data, rows: nextRows };
}

export interface RateSyncMatchPreview {
  matrixRowId: string;
  matrixClientName: string;
  billingClientId: string;
  billingClientName: string;
  oldHourlyRate: number;
  newHourlyRate: number;
  diffAmount: number;
  diffPercent: number;
}

function normalizeClientForMatch(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(s\.?a\.?|s\.?r\.?l\.?|obra|edificio|barrio|colegio|complejo|constructora|transporte|consorcio|de|del|la|las|el|los)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Calcula la vista previa de sincronización de tarifas desde Matriz y Aumentos
 * hacia Planillas Gerenciales → Clientes (Facturación) para un período dado.
 */
export function previewSyncMatrixToBilling(
  data: RateIncreaseMatrixData,
  period: string
): {
  matches: RateSyncMatchPreview[];
  unmatchedMatrixClients: string[];
} {
  const monthSheet = getManagerialMonthData(period);
  const billingClients = monthSheet.clientBilling || [];

  const matches: RateSyncMatchPreview[] = [];
  const unmatchedMatrixClients: string[] = [];

  for (const row of data.rows) {
    const cell = row.cells[period];
    if (!cell || cell.rate === null || cell.rate === undefined || cell.rate <= 0) continue;

    const targetRate = roundMoney2(cell.rate);
    const rawLower = row.clientName.toLowerCase().trim();
    const normMatrix = normalizeClientForMatch(row.clientName);
    const matrixTokens = normMatrix.split(' ').filter((w) => w.length >= 3);

    // 1. Exact match (case-insensitive trimmed)
    let matched = billingClients.find(
      (c) => c.clientName.toLowerCase().trim() === rawLower
    );

    // 2. Normalized exact or substring match
    if (!matched && normMatrix) {
      matched = billingClients.find((c) => {
        const normBill = normalizeClientForMatch(c.clientName);
        return (
          normBill === normMatrix ||
          (normMatrix.length >= 5 && normBill.includes(normMatrix)) ||
          (normBill.length >= 5 && normMatrix.includes(normBill))
        );
      });
    }

    // 3. Multi-token overlap match (at least 2 tokens or 1 strong unique token >= 5 chars)
    if (!matched && matrixTokens.length > 0) {
      let bestScore = 0;
      let bestClient = undefined as (typeof billingClients)[number] | undefined;
      for (const c of billingClients) {
        const billTokens = normalizeClientForMatch(c.clientName)
          .split(' ')
          .filter((w) => w.length >= 3);
        const overlap = matrixTokens.filter((t) => billTokens.includes(t)).length;
        const score = overlap / Math.max(matrixTokens.length, billTokens.length, 1);
        if (overlap >= 2 && score > bestScore) {
          bestScore = score;
          bestClient = c;
        }
      }
      if (bestScore >= 0.5) {
        matched = bestClient;
      }
    }

    if (matched) {
      const oldRate = Number(matched.hourlyRate) || 0;
      const diffAmount = roundMoney2(targetRate - oldRate);
      const diffPercent = oldRate > 0 ? roundMoney2((diffAmount / oldRate) * 100) : 0;
      matches.push({
        matrixRowId: row.id,
        matrixClientName: row.clientName,
        billingClientId: matched.id,
        billingClientName: matched.clientName,
        oldHourlyRate: oldRate,
        newHourlyRate: targetRate,
        diffAmount,
        diffPercent,
      });
    } else {
      unmatchedMatrixClients.push(row.clientName);
    }
  }

  return { matches, unmatchedMatrixClients };
}

/**
 * Ejecuta la sincronización confirmada de tarifas hacia Planillas Gerenciales → Clientes (Facturación).
 */
export function executeSyncMatrixToBilling(
  period: string,
  selectedMatches: RateSyncMatchPreview[]
): { updatedCount: number } {
  if (selectedMatches.length === 0) return { updatedCount: 0 };
  const monthSheet = getManagerialMonthData(period);
  const byBillingId = new Map(selectedMatches.map((m) => [m.billingClientId, m]));
  const now = Date.now();
  let updatedCount = 0;

  const updatedClients = (monthSheet.clientBilling || []).map((c) => {
    const match = byBillingId.get(c.id);
    if (!match) return c;
    updatedCount += 1;
    const hInfo = parseFlexibleHours(
      c.totalHoursInput !== undefined ? c.totalHoursInput : c.totalHours
    );
    const hasVat = c.includesVat !== undefined ? c.includesVat : (c.vatAmount || 0) > 0;
    const formulas = computeClientBillingFormulas(
      match.newHourlyRate,
      hInfo.decimalHours,
      c.withholdings || 0,
      hasVat
    );
    return {
      ...c,
      hourlyRate: match.newHourlyRate,
      totalHours: hInfo.decimalHours,
      vatAmount: formulas.vatAmount,
      totalNet: formulas.totalNet,
      updatedAt: now,
    };
  });

  if (updatedCount > 0) {
    saveManagerialMonthData(period, {
      ...monthSheet,
      clientBilling: updatedClients,
      updatedAt: now,
    });
  }

  return { updatedCount };
}

export interface RateMatrixAnalytics {
  monthlySeries: {
    period: string;
    label: string;
    referencePercent: number;
    avgRate: number;
    avgAppliedPercent: number;
    activeClientsCount: number;
    zeroCount: number;
    belowIndexCount: number;
  }[];
  clientRankings: {
    id: string;
    clientName: string;
    colorTag: RateRowColorTag;
    firstRate: number;
    latestRate: number;
    firstPeriod: string;
    latestPeriod: string;
    cumulativePercent: number;
    absoluteGain: number;
    zeroMonthsCount: number;
    belowIndexMonths: string[];
  }[];
  latestActiveMonthLabel: string;
  latestActivePeriod: string;
  latestAvgRate: number;
  firstAvgRate: number;
  overallAvgCumulativePercent: number;
  latestReferencePercent: number;
  latestAvgAppliedPercent: number;
  laggingClients: {
    id: string;
    clientName: string;
    colorTag: RateRowColorTag;
    latestRate: number | null;
    issue: string;
    zeroMonths: string[];
  }[];
}

export function computeRateMatrixAnalytics(data: RateIncreaseMatrixData): RateMatrixAnalytics {
  const months = data.months || [];
  const rows = data.rows || [];

  const monthlySeries = months.map((m) => {
    const rates: number[] = [];
    const pcts: number[] = [];
    let zeroCount = 0;
    let belowIndexCount = 0;

    for (const r of rows) {
      const cell = r.cells[m.period];
      if (!cell) continue;
      if (cell.rate !== null && cell.rate !== undefined && cell.rate > 0) {
        rates.push(cell.rate);
      }
      if (cell.percentApplied !== null && cell.percentApplied !== undefined) {
        pcts.push(cell.percentApplied);
        if (cell.percentApplied === 0) {
          zeroCount += 1;
        }
        if (cell.percentApplied < m.referencePercent - 0.01) {
          belowIndexCount += 1;
        }
      }
    }

    const avgRate =
      rates.length > 0 ? roundMoney2(rates.reduce((a, b) => a + b, 0) / rates.length) : 0;
    const avgAppliedPercent =
      pcts.length > 0 ? roundMoney2(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;

    return {
      period: m.period,
      label: m.label,
      referencePercent: m.referencePercent,
      avgRate,
      avgAppliedPercent,
      activeClientsCount: rates.length,
      zeroCount,
      belowIndexCount,
    };
  });

  const activeMonths = monthlySeries.filter((m) => m.activeClientsCount > 0);
  const latestActive = activeMonths[activeMonths.length - 1] || monthlySeries[0] || {
    period: '',
    label: '-',
    referencePercent: 0,
    avgRate: 0,
    avgAppliedPercent: 0,
    activeClientsCount: 0,
    zeroCount: 0,
    belowIndexCount: 0,
  };
  const firstActive = activeMonths[0] || latestActive;

  const clientRankings = rows
    .map((r) => {
      const validPoints = months
        .map((m) => ({ period: m.period, label: m.label, ref: m.referencePercent, cell: r.cells[m.period] }))
        .filter((p) => p.cell && p.cell.rate !== null && p.cell.rate !== undefined && p.cell.rate > 0);

      const first = validPoints[0];
      const latest = validPoints[validPoints.length - 1];
      const firstRate = first?.cell?.rate || 0;
      const latestRate = latest?.cell?.rate || 0;
      const cumulativePercent =
        firstRate > 0 ? roundMoney2(((latestRate - firstRate) / firstRate) * 100) : 0;
      const absoluteGain = roundMoney2(latestRate - firstRate);

      let zeroMonthsCount = 0;
      const belowIndexMonths: string[] = [];
      for (const m of months) {
        const cell = r.cells[m.period];
        if (!cell) continue;
        if (cell.percentApplied === 0) {
          zeroMonthsCount += 1;
          belowIndexMonths.push(`${m.label} (0%)`);
        } else if (
          cell.percentApplied !== null &&
          cell.percentApplied !== undefined &&
          cell.percentApplied < m.referencePercent - 0.01
        ) {
          belowIndexMonths.push(`${m.label} (${formatPercentAR(cell.percentApplied)})`);
        }
      }

      return {
        id: r.id,
        clientName: r.clientName,
        colorTag: r.colorTag,
        firstRate,
        latestRate,
        firstPeriod: first?.label || '-',
        latestPeriod: latest?.label || '-',
        cumulativePercent,
        absoluteGain,
        zeroMonthsCount,
        belowIndexMonths,
      };
    })
    .sort((a, b) => b.cumulativePercent - a.cumulativePercent);

  const validCumulative = clientRankings.filter((c) => c.firstRate > 0 && c.latestRate > 0);
  const overallAvgCumulativePercent =
    validCumulative.length > 0
      ? roundMoney2(
          validCumulative.reduce((s, c) => s + c.cumulativePercent, 0) / validCumulative.length
        )
      : 0;

  const laggingClients = rows
    .map((r) => {
      const zeroMonths: string[] = [];
      for (const m of months) {
        const cell = r.cells[m.period];
        if (cell && cell.percentApplied === 0) {
          zeroMonths.push(m.label);
        }
      }
      const latestCell = r.cells[latestActive.period];
      const latestRate = latestCell?.rate ?? null;
      const rank = clientRankings.find((c) => c.id === r.id);
      const isFlat = rank && rank.firstRate > 0 && rank.cumulativePercent === 0 && rank.firstPeriod !== rank.latestPeriod;
      const isMissingLatest = latestRate === null || latestRate === undefined;

      let issue = '';
      if (isFlat) {
        issue = `Tarifa congelada sin variación desde ${rank?.firstPeriod}`;
      } else if (zeroMonths.length > 0) {
        issue = `Sin aumento (0%) en: ${zeroMonths.join(', ')}`;
      } else if (isMissingLatest) {
        issue = `Sin tarifa cargada en ${latestActive.label}`;
      }

      return {
        id: r.id,
        clientName: r.clientName,
        colorTag: r.colorTag,
        latestRate,
        issue,
        zeroMonths,
      };
    })
    .filter((x) => Boolean(x.issue));

  return {
    monthlySeries,
    clientRankings,
    latestActiveMonthLabel: latestActive.label,
    latestActivePeriod: latestActive.period,
    latestAvgRate: latestActive.avgRate,
    firstAvgRate: firstActive.avgRate,
    overallAvgCumulativePercent,
    latestReferencePercent: latestActive.referencePercent,
    latestAvgAppliedPercent: latestActive.avgAppliedPercent,
    laggingClients,
  };
}
