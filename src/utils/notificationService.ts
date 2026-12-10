import { Task, InternalMessage, UserPersona } from '../types';
import { calculateDaysRemaining } from './dateUtils';
import { sendEmailAlertForMention } from './emailAlertService';
import { USER_PERSONAS } from '../data/mockData';
import { getContractAlertsForPersona, describeContractDays, formatContractDate } from '../data/fixedTermContractsData';
import {
  getChequeAlertsForPersona,
  describeChequeDays,
  formatChequeDateAR,
  CHEQUES_ALERT_WINDOW_DAYS,
} from '../data/chequesData';

const NOTIFIED_CONTRACTS_KEY = 'invict_notified_contract_alerts';
const NOTIFIED_CHEQUES_KEY = 'invict_notified_cheque_alerts';

const NOTIFICATIONS_ENABLED_KEY = 'invict_web_notifications_enabled';
const NOTIFIED_TASKS_KEY = 'invict_notified_tasks_ids';
const NOTIFIED_MESSAGES_KEY = 'invict_notified_messages_ids';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission {
  if (!isNotificationSupported()) return 'denied';
  return Notification.permission;
}

export const getNotificationPermissionState = getNotificationPermission;

export function isServiceWorkerAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationSupported()) return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch (e) {
    console.error('Error requesting notification permission:', e);
    return 'denied';
  }
}

export function areWebNotificationsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = localStorage.getItem(NOTIFICATIONS_ENABLED_KEY);
  if (saved === null) return true;
  return saved === 'true';
}

export function setWebNotificationsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, enabled ? 'true' : 'false');
}

function getNotifiedIds(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  const saved = localStorage.getItem(key);
  if (!saved) return new Set();
  try {
    return new Set(JSON.parse(saved));
  } catch (e) {
    return new Set();
  }
}

function saveNotifiedIds(key: string, set: Set<string>): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(Array.from(set)));
}

function showNativeNotification(title: string, options: NotificationOptions, taskId?: string): void {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'SHOW_PERSISTENT_NOTIFICATION',
      payload: {
        title,
        options: {
          ...options,
          data: {
            taskId: taskId || null,
          },
        },
      },
    });
    return;
  }
  try {
    new Notification(title, options);
  } catch (e) {
    console.warn('[Notification API Fallback Warning]:', e);
  }
}

export function triggerPersistentNotification(
  title: string,
  body: string,
  tag = 'invict-notification',
  url = '/'
): boolean {
  if (!isNotificationSupported()) return false;
  if (Notification.permission !== 'granted') {
    return false;
  }
  showNativeNotification(title, {
    body,
    icon: '/icons/icon-192-v2.png',
    badge: '/icons/icon-192-v2.png',
    tag,
    requireInteraction: true,
  });
  return true;
}

export function checkAndTriggerDeadlineNotifications(tasks: Task[]): void {
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted' || !areWebNotificationsEnabled()) {
    return;
  }

  const notifiedTasks = getNotifiedIds(NOTIFIED_TASKS_KEY);

  tasks.forEach((task) => {
    if (task.status === 'Completada') return;
    const { days, status, label } = calculateDaysRemaining(task.dueDate, task.completedDate);
    const isWeeklyActive = task.nature === 'Fija Semanal' && days >= 0 && days <= 7;
    const isUrgent = days <= 1 || status === 'vencida' || status === 'urgente_48h' || isWeeklyActive;
    if (isUrgent && !notifiedTasks.has(task.id)) {
      const title = status === 'vencida'
        ? `🚨 INVICT: Tarea Vencida - ${task.title}`
        : task.nature === 'Fija Semanal'
        ? `🔁 INVICT: Alerta Tarea Fija Semanal - ${task.title}`
        : `⚠️ INVICT: Vence en menos de 24hs - ${task.title}`;
      const body = `Área: ${task.area} | Responsable: ${task.assignee}\nLímite: ${task.dueDate} (${label})`;
      showNativeNotification(title, {
        body,
        icon: '/icons/icon-192-v2.png',
        badge: '/icons/icon-192-v2.png',
        tag: `task-${task.id}`,
        requireInteraction: true,
      }, task.id);
      notifiedTasks.add(task.id);
    }
  });

  saveNotifiedIds(NOTIFIED_TASKS_KEY, notifiedTasks);
}

export function notifySingleMention(
  newMessage: InternalMessage,
  currentPersona: UserPersona,
  allPersonas: UserPersona[] = USER_PERSONAS,
  taskTitle?: string
): void {
  newMessage.mentions.forEach(mentionedEmail => {
    sendEmailAlertForMention(newMessage, mentionedEmail, allPersonas, taskTitle);
  });
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted' || !areWebNotificationsEnabled()) {
    return;
  }
  const isMentioned =
    newMessage.mentions.includes(currentPersona.email) ||
    (currentPersona.department === 'GERENCIA' && newMessage.mentions.includes('consultasinvictsolutionss.a@gmail.com'));
  if (isMentioned && newMessage.authorEmail !== currentPersona.email) {
    showNativeNotification(`🔔 Mención de ${newMessage.authorName} (${newMessage.authorRole})`, {
      body: newMessage.content,
      icon: '/icons/icon-192-v2.png',
      badge: '/icons/icon-192-v2.png',
      tag: `msg-${newMessage.id}`,
      requireInteraction: true,
    });
  }
}

/**
 * Notificación nativa de fin de contrato a plazo fijo (una semana antes).
 * ÚNICAMENTE se dispara en el dispositivo/sesión del usuario de Recursos Humanos.
 * Se notifica una vez por contrato y por día para no repetir el aviso.
 */
export function checkAndTriggerContractExpiryNotifications(persona: UserPersona): void {
  const alerts = getContractAlertsForPersona(persona); // [] si no es Recursos Humanos
  if (alerts.length === 0) return;
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted' || !areWebNotificationsEnabled()) {
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const notified = getNotifiedIds(NOTIFIED_CONTRACTS_KEY);

  alerts.forEach((c) => {
    const key = `${c.id}|${c.endDate}|${today}`;
    if (notified.has(key)) return;
    showNativeNotification(`INVICT RR.HH.: Contrato a plazo fijo por vencer - ${c.fullName || 'Colaborador'}`, {
      body: `${c.fullName || 'Colaborador'} (${c.assignedObjective || 'sin objetivo'}) - ${describeContractDays(c.daysRemaining)}.\nFin de contrato: ${formatContractDate(c.endDate)}`,
      icon: '/icons/icon-192-v2.png',
      badge: '/icons/icon-192-v2.png',
      tag: `contract-${c.id}`,
      requireInteraction: true,
    });
    notified.add(key);
  });

  saveNotifiedIds(NOTIFIED_CONTRACTS_KEY, notified);
}

/**
 * Notificación nativa diaria de vencimiento de cheques (<= 5 días antes de fecha de pago).
 * ÚNICAMENTE se dispara en dispositivos/sesiones de Gerencia y Administración (Giuliana).
 * Se notifica una vez por cheque y por día hasta que se marque como PAGADO.
 */
export function checkAndTriggerChequeExpiryNotifications(persona: UserPersona): void {
  const alerts = getChequeAlertsForPersona(persona, CHEQUES_ALERT_WINDOW_DAYS);
  if (alerts.length === 0) return;
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted' || !areWebNotificationsEnabled()) {
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const notified = getNotifiedIds(NOTIFIED_CHEQUES_KEY);

  alerts.forEach((ch) => {
    const key = `${ch.id}|${ch.paymentDate}|${today}`;
    if (notified.has(key)) return;
    showNativeNotification(`INVICT Cheques: Cheque N° ${ch.checkNumber} ($ ${Number(ch.amount || 0).toLocaleString('es-AR')})`, {
      body: `${describeChequeDays(ch.daysRemaining)} · Fecha a pagar: ${formatChequeDateAR(ch.paymentDate)}${ch.description ? `\n${ch.description}` : ''}`,
      icon: '/icons/icon-192-v2.png',
      badge: '/icons/icon-192-v2.png',
      tag: `cheque-${ch.id}-${today}`,
      requireInteraction: true,
    });
    notified.add(key);
  });

  saveNotifiedIds(NOTIFIED_CHEQUES_KEY, notified);
}
