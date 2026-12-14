import { UserPersona } from '../types';
import { getTodayDateString } from '../utils/dateUtils';

export type VacationStatus = 'Pendiente' | 'Programada' | 'En Curso' | 'Finalizada';

export interface VacationItem {
  id: string;
  fullName: string;           // Col 2: Apellido y Nombre
  assignedObjective: string;  // Col 3: Objetivo / Puesto (vinculado a clientes de Gerencia o libre)
  startDate: string;          // Col 6a: Fecha de Inicio (YYYY-MM-DD)
  endDate: string;            // Col 6b: Fecha de Fin (YYYY-MM-DD)
  daysCount: number;          // Col 6c: Cálculo automático de días inclusivos
  status: VacationStatus;     // Col 8: Estado
  observations: string;       // Col 10: Observaciones
  createdAt?: number;
  updatedAt?: string;
  updatedAtMs?: number;
  updatedBy?: string;
}

export interface VacationCalendarEvent {
  id: string;
  vacationId: string;
  date: string; // YYYY-MM-DD (cada día dentro del rango)
  dayIndex: number; // 1..daysCount
  totalDays: number;
  isStart: boolean;
  isEnd: boolean;
  fullName: string;
  assignedObjective: string;
  startDate: string;
  endDate: string;
  returnDate: string;
  status: VacationStatus;
  observations: string;
}

const STORAGE_KEY_ADMIN_SHEETS = 'invict_admin_informative_sheets';

/**
 * Permiso de EDICIÓN para la planilla de VACACIONES:
 * ÚNICAMENTE RR.HH. (Tamara), Gerencia General y Operaciones (Marianela).
 * El resto de los usuarios puede visualizar la planilla en modo solo lectura.
 */
export function canEditVacations(persona?: UserPersona | null): boolean {
  if (!persona) return false;
  const dept = (persona.department || '').toUpperCase();
  const prof = (persona.profileType || '').toLowerCase();
  const name = (persona.name || '').toLowerCase();
  const email = (persona.email || '').toLowerCase();
  const role = (persona.role || '').toLowerCase();

  // Gerencia General
  if (dept === 'GERENCIA' || prof === 'gerente') return true;

  // RR.HH. (Tamara)
  if (
    dept === 'RRHH' ||
    prof === 'recursos humanos' ||
    name.includes('tamara') ||
    email.includes('rrhh') ||
    role.includes('recursos humanos')
  ) {
    return true;
  }

  // Operaciones (Marianela)
  if (
    dept === 'OPERACIONES' ||
    prof === 'operaciones' ||
    name.includes('marianela') ||
    email.includes('marianela') ||
    email.includes('operaciones@') ||
    role.includes('operaciones') ||
    role.includes('operativa')
  ) {
    return true;
  }

  return false;
}

/** Alias de compatibilidad hacia atrás para permiso de edición de Vacaciones */
export const canAccessVacations = canEditVacations;

/**
 * Calcula automáticamente la cantidad de días corridos (inclusivo) entre startDate y endDate.
 * Ejemplo: 2026-12-10 al 2026-12-23 -> 14 días.
 */
export function calculateVacationDays(startDate?: string, endDate?: string): number {
  if (!startDate || !endDate) return 0;
  const s = parseISODateUTC(startDate);
  const e = parseISODateUTC(endDate);
  if (!s || !e || e < s) return 0;
  const diffDays = Math.round((e - s) / 86_400_000) + 1;
  return Math.max(0, diffDays);
}

/**
 * Calcula la fecha de reincorporación (día siguiente a endDate) en formato DD/MM/YYYY.
 */
export function getVacationReturnDateISO(endDate?: string): string {
  if (!endDate) return '';
  const e = parseISODateUTC(endDate);
  if (!e) return '';
  const next = new Date(e + 86_400_000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatVacationDateAR(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '-';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function parseISODateUTC(iso: string): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}

/**
 * Sugiere automáticamente el estado según las fechas respecto a hoy.
 */
export function inferVacationStatus(startDate?: string, endDate?: string): VacationStatus {
  if (!startDate || !endDate) return 'Pendiente';
  const today = getTodayDateString();
  if (today >= startDate && today <= endDate) return 'En Curso';
  if (today > endDate) return 'Finalizada';
  return 'Programada';
}

/**
 * Devuelve cuántos días faltan para el inicio de las vacaciones (negativo si ya comenzó).
 */
export function getDaysUntilVacationStart(startDate?: string): number | null {
  if (!startDate) return null;
  const s = parseISODateUTC(startDate);
  const t = parseISODateUTC(getTodayDateString());
  if (s === null || t === null) return null;
  return Math.round((s - t) / 86_400_000);
}

/**
 * Verifica si una vacación se superpone total o parcialmente con un período 'YYYY-MM'.
 */
export function doesVacationOverlapPeriod(item: VacationItem, period: string): boolean {
  if (!period || !/^\d{4}-\d{2}$/.test(period)) return true;
  if (!item.startDate && !item.endDate) return true;
  const monthStart = `${period}-01`;
  const [y, m] = period.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthEnd = `${period}-${String(lastDay).padStart(2, '0')}`;
  const s = item.startDate || item.endDate;
  const e = item.endDate || item.startDate;
  return s <= monthEnd && e >= monthStart;
}

/**
 * Determina si la vacación está efectivamente activa el día de hoy.
 */
export function isVacationActiveToday(item: VacationItem): boolean {
  if (item.status === 'Finalizada') return false;
  if (item.status === 'En Curso') return true;
  const today = getTodayDateString();
  if (!item.startDate || !item.endDate) return false;
  return today >= item.startDate && today <= item.endDate;
}

export function getVacationsList(): VacationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ADMIN_SHEETS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.vacaciones) ? parsed.vacaciones : [];
  } catch {
    return [];
  }
}

/**
 * Genera los eventos diarios de vacaciones para el Calendario.
 * Visible para todos los usuarios (solo lectura en Calendario; edición reservada a RR.HH., Operaciones y Gerencia).
 */
export function getVacationCalendarEventsForPersona(
  persona?: UserPersona | null,
  targetPeriod?: string
): VacationCalendarEvent[] {
  if (!persona) return [];
  const list = getVacationsList();
  const events: VacationCalendarEvent[] = [];

  // Rango opcional de recorte (mes visible + margen de 7 días para celdas adyacentes del grid)
  let rangeStartMs: number | null = null;
  let rangeEndMs: number | null = null;
  if (targetPeriod && /^\d{4}-\d{2}$/.test(targetPeriod)) {
    const [y, m] = targetPeriod.split('-').map(Number);
    rangeStartMs = Date.UTC(y, m - 1, 1) - 7 * 86_400_000;
    rangeEndMs = Date.UTC(y, m, 0) + 7 * 86_400_000;
  }

  for (const item of list) {
    if (!item.startDate || !item.endDate) continue;
    const sMs = parseISODateUTC(item.startDate);
    const eMs = parseISODateUTC(item.endDate);
    if (sMs === null || eMs === null || eMs < sMs) continue;

    // Cap safety at 90 days per single vacation record
    const totalDays = Math.min(90, Math.round((eMs - sMs) / 86_400_000) + 1);
    const returnDate = getVacationReturnDateISO(item.endDate);

    for (let i = 0; i < totalDays; i++) {
      const currMs = sMs + i * 86_400_000;
      if (rangeStartMs !== null && currMs < rangeStartMs) continue;
      if (rangeEndMs !== null && currMs > rangeEndMs) break;

      const d = new Date(currMs);
      const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate()
      ).padStart(2, '0')}`;

      events.push({
        id: `vac-ev-${item.id}-${iso}`,
        vacationId: item.id,
        date: iso,
        dayIndex: i + 1,
        totalDays,
        isStart: i === 0,
        isEnd: i === totalDays - 1,
        fullName: item.fullName || 'Colaborador',
        assignedObjective: item.assignedObjective || '',
        startDate: item.startDate,
        endDate: item.endDate,
        returnDate,
        status: item.status,
        observations: item.observations || '',
      });
    }
  }

  return events;
}
