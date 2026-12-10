import { UserPersona } from '../types';
import { ADMIN_SHEETS_STORAGE_KEY } from '../utils/informesMetricsService';

export type ChequeStatus = 'PAGADO' | 'PENDIENTE';

export interface ChequeItem {
  id: string;
  checkNumber: string; // Número de cheque
  amount: number; // Valor en $ ARS
  paymentDate: string; // Fecha a pagar (YYYY-MM-DD)
  description: string; // Descripción / Beneficiario / Concepto
  status: ChequeStatus; // 'PAGADO' | 'PENDIENTE'
  createdAt?: number; // Timestamp de creación para orden y último correlativo
  updatedAt?: string;
  updatedAtMs?: number;
  updatedBy?: string;
}

export interface ChequeAlertItem extends ChequeItem {
  daysRemaining: number;
}

export interface ChequeCalendarEvent {
  id: string;
  chequeId: string;
  checkNumber: string;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  status: ChequeStatus;
}

export const CHEQUES_ALERT_WINDOW_DAYS = 5;

/**
 * Permisos de edición de la planilla "CHEQUES":
 * EXCLUSIVAMENTE Gerencia General y Administración (Giuliana).
 * El resto de usuarios solo tiene acceso de visualización.
 */
export function canPersonaEditCheques(persona?: UserPersona | null): boolean {
  if (!persona) return false;
  const dept = (persona.department || '').toUpperCase();
  const profile = (persona.profileType || '').toLowerCase();
  const name = (persona.name || '').toLowerCase();
  const email = (persona.email || '').toLowerCase();

  return (
    dept === 'GERENCIA' ||
    profile === 'gerente' ||
    dept === 'ADM' ||
    profile === 'administración' ||
    profile === 'administracion' ||
    name.includes('giuliana') ||
    email.includes('giuliana') ||
    email.includes('administracion@')
  );
}

/**
 * Lee la lista de cheques desde localStorage (invict_admin_informative_sheets.cheques).
 */
export function getChequesList(): ChequeItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_SHEETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.cheques) ? parsed.cheques : [];
  } catch {
    return [];
  }
}

/**
 * Propone el siguiente número correlativo a partir del último cheque registrado,
 * conservando prefijos y ceros a la izquierda (ej. "00045" -> "00046", "CH-099" -> "CH-100", "33829152" -> "33829153").
 */
export function suggestNextCheckNumber(cheques: ChequeItem[]): string {
  if (!Array.isArray(cheques) || cheques.length === 0) return '';

  // Tomar el último cheque registrado (priorizando el último cargado por createdAt o final del listado)
  let lastCheque = cheques[cheques.length - 1];
  let maxCreated = Number(lastCheque?.createdAt || 0);
  for (const ch of cheques) {
    const cTs = Number(ch.createdAt || 0);
    if (cTs > 0 && cTs >= maxCreated) {
      maxCreated = cTs;
      lastCheque = ch;
    }
  }

  const rawNum = (lastCheque?.checkNumber || '').trim();
  if (!rawNum) return '';

  const match = rawNum.match(/^(.*?)(\d+)$/);
  if (!match) return rawNum;

  const prefix = match[1];
  const digits = match[2];
  const nextVal = BigInt(digits) + 1n;
  const padded = nextVal.toString().padStart(digits.length, '0');
  return `${prefix}${padded}`;
}

/**
 * Calcula los días calendario restantes desde hoy hasta la fecha de pago del cheque.
 */
export function getChequeDaysRemaining(paymentDate?: string): number | null {
  if (!paymentDate || !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) return null;
  const [y, m, d] = paymentDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatChequeDateAR(dateStr?: string): string {
  if (!dateStr) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

export function describeChequeDays(days: number): string {
  if (days < -1) return `Vencido hace ${Math.abs(days)} días`;
  if (days === -1) return 'Venció ayer';
  if (days === 0) return 'Vence HOY';
  if (days === 1) return 'Vence mañana (1 día)';
  return `Faltan ${days} días`;
}

/**
 * Devuelve todos los cheques PENDIENTES cuya fecha de pago está a <= 5 días (o ya vencidos),
 * ÚNICAMENTE para usuarios autorizados a gestionar la planilla (Gerencia y Administración).
 */
export function getChequeAlertsForPersona(
  persona?: UserPersona | null,
  windowDays: number = CHEQUES_ALERT_WINDOW_DAYS
): ChequeAlertItem[] {
  if (!canPersonaEditCheques(persona)) return [];
  const list = getChequesList();
  const alerts: ChequeAlertItem[] = [];

  for (const ch of list) {
    if (ch.status === 'PAGADO') continue;
    const days = getChequeDaysRemaining(ch.paymentDate);
    if (days !== null && days <= windowDays) {
      alerts.push({ ...ch, daysRemaining: days });
    }
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * Devuelve eventos de calendario para cheques, EXCLUSIVAMENTE para usuarios autorizados
 * a editar la planilla de Cheques (Gerencia y Administración).
 */
export function getChequeCalendarEventsForPersona(persona?: UserPersona | null): ChequeCalendarEvent[] {
  if (!canPersonaEditCheques(persona)) return [];
  const list = getChequesList();
  return list
    .filter((ch) => Boolean(ch.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(ch.paymentDate)))
    .map((ch) => ({
      id: `cal-cheque-${ch.id}`,
      chequeId: ch.id,
      checkNumber: ch.checkNumber || 'S/N',
      amount: Number(ch.amount || 0),
      date: ch.paymentDate,
      description: ch.description || 'Cheque programado',
      status: ch.status || 'PENDIENTE',
    }));
}

/**
 * Permite a BONO responder consultas directas sobre cheques pendientes o próximos a vencer.
 */
export function answerChequeQuery(query: string, persona?: UserPersona | null): string | null {
  const q = (query || '').toLowerCase();
  if (!/\bcheques?\b/.test(q)) return null;

  const list = getChequesList();
  const pending = list.filter((c) => c.status !== 'PAGADO');
  const upcoming = pending
    .map((c) => ({ ...c, days: getChequeDaysRemaining(c.paymentDate) }))
    .filter((c) => c.days !== null && c.days <= CHEQUES_ALERT_WINDOW_DAYS)
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  if (list.length === 0) {
    return '💳 Actualmente no hay cheques registrados en **Planillas Informativas → 6. Cheques**.';
  }

  const totalPendingAmt = pending.reduce((sum, c) => sum + Number(c.amount || 0), 0);

  if (upcoming.length > 0 && canPersonaEditCheques(persona)) {
    const lines = upcoming
      .map(
        (c) =>
          `• **Cheque N° ${c.checkNumber || 'S/N'}** — **$ ${Number(c.amount || 0).toLocaleString('es-AR')}** · ${formatChequeDateAR(c.paymentDate)} (**${describeChequeDays(c.days!)}**) — ${c.description || 'Sin descripción'}`
      )
      .join('\n');
    return `💳 **Estado de Cheques (Alerta ≤ ${CHEQUES_ALERT_WINDOW_DAYS} días):**\n\nTienes **${upcoming.length} cheque(s)** próximos a vencer o vencidos:\n${lines}\n\n• Total cheques pendientes: **${pending.length}** por **$ ${totalPendingAmt.toLocaleString('es-AR')}**.\n• Puedes gestionarlos en **Planillas Informativas → 6. Cheques**.`;
  }

  return `💳 **Resumen de Planilla de Cheques:**\n• Cheques registrados: **${list.length}**\n• Pendientes de pago: **${pending.length}** (**$ ${totalPendingAmt.toLocaleString('es-AR')}**)\n• Próximos a vencer en los próximos ${CHEQUES_ALERT_WINDOW_DAYS} días: **${upcoming.length}**.\n\nRevisa el detalle completo en **Planillas Informativas → 6. Cheques**.`;
}
