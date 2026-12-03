import { AreaType } from '../types';

export const ADMIN_SHEETS_STORAGE_KEY = 'invict_admin_informative_sheets';
export const ADMIN_SHEETS_MUTATION_EVENT = 'invict_admin_sheets_mutation';

/**
 * Ponderación oficial de Informes Enviados a Clientes en las métricas de puestos:
 *
 * - Por EMISIÓN del informe:
 *   • Auxiliar Administrativo (Kevin - AUX_ADM): +0.5 punto asignado y +0.5 completado al emitirse (100% de su aporte de emisión).
 *   • Operaciones (Marianela - OPERACIONES): +0.5 punto por emisión (cumplido al emitirse).
 *
 * - Por CIERRE DEL CASO (estado 'Resuelto' o 'Cerrado'):
 *   • Operaciones (Marianela - OPERACIONES): +0.5 punto asignado al seguimiento/cierre, que se completa exclusivamente
 *     cuando el informe pasa a 'Resuelto' o 'Cerrado' (total para Operaciones = 1.0 por informe: 50% emisión + 50% cierre).
 *   • Auxiliar Administrativo (Kevin - AUX_ADM): no varía al cerrarse el caso (el cierre corresponde exclusivamente a Operaciones).
 */
export const INFORME_WEIGHT_AUX_EMISSION = 0.5;
export const INFORME_WEIGHT_OPS_EMISSION = 0.5;
export const INFORME_WEIGHT_OPS_CLOSURE = 0.5;

export interface InformeMetricRecord {
  id: string;
  monthPeriod?: string;
  sendDate?: string;
  status?: string;
  clientName?: string;
  caseNumber?: string;
  senderName?: string;
}

export interface AreaInformesImpact {
  /** Cantidad física de informes enviados en el período */
  count: number;
  /** Cantidad de informes ya cerrados ('Resuelto' o 'Cerrado') */
  closedCount: number;
  /** Cantidad de informes en gestión ('En Gestión') */
  inProgressCount: number;
  /** Cantidad de informes pendientes ('Pendiente') */
  pendingCount: number;
  /** Carga ponderada que suma al total del puesto */
  addedTotal: number;
  /** Cumplimiento ponderado que suma a las gestiones completadas del puesto */
  addedCompleted: number;
  /** Saldo ponderado pendiente (solo para Operaciones mientras haya casos sin cerrar) */
  addedPending: number;
  /** Aporte ponderado proveniente de la emisión */
  emissionCompleted: number;
  /** Aporte ponderado proveniente del cierre de casos */
  closureCompleted: number;
  /** Porcentaje de eficacia propio de los informes para este puesto (0-100) */
  informesEfficiencyPct: number;
  /** Etiqueta descriptiva para mostrar el desglose transparente en tarjetas y reportes */
  breakdownLabel: string;
}

export function roundMetric(val: number): number {
  return Math.round(val * 10) / 10;
}

export function formatMetricNumber(val: number): string {
  const r = roundMetric(val);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function loadInformesClientes(): InformeMetricRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_SHEETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.informesClientes)) {
      return parsed.informesClientes;
    }
    return [];
  } catch {
    return [];
  }
}

export function isInformeInPeriod(item: InformeMetricRecord | null | undefined, period: string): boolean {
  if (!item || !period) return false;
  if (item.monthPeriod && /^\d{4}-\d{2}/.test(item.monthPeriod)) {
    return item.monthPeriod.startsWith(period);
  }
  if (item.sendDate && item.sendDate.startsWith(period)) {
    return true;
  }
  return false;
}

export function isInformeClosed(item: InformeMetricRecord): boolean {
  const s = (item.status || '').trim().toLowerCase();
  return s === 'resuelto' || s === 'cerrado';
}

export function isInformeInProgress(item: InformeMetricRecord): boolean {
  const s = (item.status || '').trim().toLowerCase();
  return s === 'en gestión' || s === 'en gestion';
}

export function getInformeDayOfMonth(item: InformeMetricRecord): number {
  if (!item.sendDate) return 15;
  const s = String(item.sendDate).trim();
  if (s.includes('-')) {
    const parts = s.split('-').map(Number);
    if (parts.length >= 3 && !isNaN(parts[2])) return Math.min(31, Math.max(1, parts[2]));
  }
  if (s.includes('/')) {
    const parts = s.split('/').map(Number);
    if (parts.length >= 1 && !isNaN(parts[0])) return Math.min(31, Math.max(1, parts[0]));
  }
  return 15;
}

export function getInformesForPeriod(period: string, allInformes?: InformeMetricRecord[]): InformeMetricRecord[] {
  const list = allInformes ?? loadInformesClientes();
  return list.filter((inf) => isInformeInPeriod(inf, period));
}

export function computeAreaInformesImpact(
  area: AreaType | string,
  periodInformes: InformeMetricRecord[]
): AreaInformesImpact {
  const empty: AreaInformesImpact = {
    count: 0,
    closedCount: 0,
    inProgressCount: 0,
    pendingCount: 0,
    addedTotal: 0,
    addedCompleted: 0,
    addedPending: 0,
    emissionCompleted: 0,
    closureCompleted: 0,
    informesEfficiencyPct: 0,
    breakdownLabel: '',
  };

  if (!periodInformes || periodInformes.length === 0) return empty;
  if (area !== 'AUX_ADM' && area !== 'OPERACIONES') return empty;

  const count = periodInformes.length;
  const closedCount = periodInformes.filter(isInformeClosed).length;
  const inProgressCount = periodInformes.filter(isInformeInProgress).length;
  const pendingCount = Math.max(0, count - closedCount - inProgressCount);

  if (area === 'AUX_ADM') {
    // Auxiliar Administrativo (Kevin): porcentaje por emisión (cumplido al enviar)
    const addedTotal = roundMetric(count * INFORME_WEIGHT_AUX_EMISSION);
    const addedCompleted = addedTotal;
    return {
      count,
      closedCount,
      inProgressCount,
      pendingCount,
      addedTotal,
      addedCompleted,
      addedPending: 0,
      emissionCompleted: addedCompleted,
      closureCompleted: 0,
      informesEfficiencyPct: 100,
      breakdownLabel: `${count} informe(s) emitido(s) · Emisión Auxiliar (+${formatMetricNumber(addedCompleted)} pts, 100% cumplido)`,
    };
  }

  // Operaciones (Marianela): 50% por emisión + 50% por cierre de caso ('Resuelto' / 'Cerrado')
  const emissionCompleted = roundMetric(count * INFORME_WEIGHT_OPS_EMISSION);
  const closureCompleted = roundMetric(closedCount * INFORME_WEIGHT_OPS_CLOSURE);
  const addedTotal = roundMetric(count * (INFORME_WEIGHT_OPS_EMISSION + INFORME_WEIGHT_OPS_CLOSURE));
  const addedCompleted = roundMetric(emissionCompleted + closureCompleted);
  const addedPending = roundMetric(Math.max(0, addedTotal - addedCompleted));
  const informesEfficiencyPct = addedTotal > 0 ? Math.round((addedCompleted / addedTotal) * 100) : 0;

  return {
    count,
    closedCount,
    inProgressCount,
    pendingCount,
    addedTotal,
    addedCompleted,
    addedPending,
    emissionCompleted,
    closureCompleted,
    informesEfficiencyPct,
    breakdownLabel: `${count} informe(s) · Emisión 50% (+${formatMetricNumber(emissionCompleted)}) + Cierre 50% (${closedCount}/${count} cerrados = +${formatMetricNumber(closureCompleted)})`,
  };
}

/**
 * Calcula el impacto combinado global (para KPIs generales de toda la empresa)
 * sumando la contribución de Auxiliar Adm. (emisión) + Operaciones (emisión + cierre)
 * sin doble conteo de informes fuera de esos dos puestos.
 */
export function computeGlobalInformesImpact(periodInformes: InformeMetricRecord[]): {
  count: number;
  closedCount: number;
  addedTotal: number;
  addedCompleted: number;
  addedPending: number;
} {
  if (!periodInformes || periodInformes.length === 0) {
    return { count: 0, closedCount: 0, addedTotal: 0, addedCompleted: 0, addedPending: 0 };
  }
  const aux = computeAreaInformesImpact('AUX_ADM', periodInformes);
  const ops = computeAreaInformesImpact('OPERACIONES', periodInformes);
  return {
    count: periodInformes.length,
    closedCount: ops.closedCount,
    addedTotal: roundMetric(aux.addedTotal + ops.addedTotal),
    addedCompleted: roundMetric(aux.addedCompleted + ops.addedCompleted),
    addedPending: roundMetric(aux.addedPending + ops.addedPending),
  };
}
