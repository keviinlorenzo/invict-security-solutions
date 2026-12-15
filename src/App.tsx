/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Task,
  Expense,
  InternalMessage,
  UserPersona,
  AreaType,
  TaskStatus,
  TaskModification,
  GoogleCalendarEvent
} from './types';
import {
  INITIAL_TASKS,
  INITIAL_EXPENSES,
  INITIAL_MESSAGES,
  isOldOrTestMessage,
  USER_PERSONAS
} from './data/mockData';
import { Lock, AtSign, ArrowRight } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { TasksMatrixView } from './components/TasksMatrixView';
import { AdminInformativeSheetsView } from './components/AdminInformativeSheetsView';
import { ExecutiveReportsView } from './components/ExecutiveReportsView';
import { ExpensesView } from './components/ExpensesView';
import { RateIncreaseMatrixView } from './components/RateIncreaseMatrixView';
import { InvictFeedView } from './components/InvictFeedView';
import { GerencialMetricsAndStatisticsView } from './components/GerencialMetricsAndStatisticsView';
import { FooterWatermark } from './components/FooterWatermark';
import { PersonnelManagementModal } from './components/PersonnelManagementModal';
import { EmailAlertsDrawer } from './components/EmailAlertsDrawer';
import { ExportReportModal } from './components/ExportReportModal';
import { ProfileSwitcherModal } from './components/ProfileSwitcherModal';
import { NotificationSettingsModal } from './components/NotificationSettingsModal';
import { TaskDetailModal } from './components/TaskDetailModal';
import { NewTaskModal } from './components/NewTaskModal';
import { NewExpenseModal } from './components/NewExpenseModal';
import { CalendarView } from './components/CalendarView';
import { GoogleCalendarConfirmModal } from './components/GoogleCalendarConfirmModal';
import { GoogleCalendarSyncModal } from './components/GoogleCalendarSyncModal';
import { LoginScreen } from './components/LoginScreen';
import { setPersonaPassword, removePersonaCredential } from './utils/userCredentialsService';
import { BonoChatAssistant } from './components/BonoChatAssistant';
import { DesktopPwaInstallModal } from './components/DesktopPwaInstallModal';
import { MobileNavBar } from './components/MobileNavBar';
import {
  AuthSession,
  getStoredSession,
  storeSession,
  clearStoredSession,
  formatModificationTimestamp,
  determineProfileFromEmail
} from './utils/authService';
import {
  DEFAULT_PERIOD,
  getCurrentPeriodString,
  isValidPeriodString,
  formatPeriodName,
  formatCurrentFullDate,
  getTodayDateString,
  getAdjacentPeriod,
  isTaskInPeriod
} from './utils/dateUtils';
import {
  canPersonaViewMessage,
  canPersonaDeleteComment,
  isDirectedCommunication,
  isPersonaMentioned,
  isPersonaMessageAuthor,
  isBroadcastToAll,
  getDirectedRecipientsSummary,
  normalizeMentionStr
} from './utils/messagePrivacyUtils';
import {
  ensureMonthHasFixedTasks,
  renewMonthFixedTasks,
  projectActiveFixedTasksForPeriod,
  resetMonthToStandardFixedTasks,
  buildWeeklyTaskInstancesForMonth,
  renewWeeklyFixedTasksForPeriod,
  getWeeklyDatesForMonth,
  getDayOfWeekFromDateString,
  getDayOfWeekLabel,
  getMonthlyTaskSeriesKey,
  setMonthlyTaskStopped,
  isPeriodRenewed,
  markPeriodRenewed,
  mergeRenewedPeriods
} from './utils/monthRenewalService';
import { resetMonthDataToZero, ensureManagerialMonthRolledOver } from './data/managerialSheetsData';
import { getEmailNotificationLogs } from './utils/emailAlertService';
import { registerServiceWorker } from './utils/serviceWorkerManager';
import {
  checkAndTriggerDeadlineNotifications,
  checkAndTriggerContractExpiryNotifications,
  checkAndTriggerChequeExpiryNotifications,
} from './utils/notificationService';
import {
  ContractAlertItem,
  getContractAlertsForPersona,
  FIXED_TERM_CONTRACTS_EVENT,
} from './data/fixedTermContractsData';
import { getChequeAlertsForPersona, CHEQUES_ALERT_WINDOW_DAYS } from './data/chequesData';
import { ADMIN_SHEETS_MUTATION_EVENT } from './utils/informesMetricsService';
import { exportTasksToCSV } from './utils/exportUtils';
import { exportTasksToPDF } from './utils/pdfExportUtils';
import {
  initGoogleCalendarAuth,
  signInWithGoogleCalendar,
  signOutGoogleCalendar,
  fetchGoogleCalendarEvents,
  createGoogleCalendarEvent,
  buildEventPayloadFromTask,
  getCalendarAccessToken
} from './utils/googleCalendarService';
import {
  subscribeToCloudSync,
  broadcastCloudChange,
  getCustomPosts,
  getDeletedPostIds,
  getDeletedTaskIds,
  saveNewCustomPost,
  deleteWorkplacePost,
  updateWorkplacePost,
  mergeTaskLists,
  markTaskIdsDeleted,
  markRecordIdsDeleted
} from './utils/cloudSyncService';
import { User } from 'firebase/auth';

export default function App() {
  // 1. Core State with LocalStorage Persistence
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('invict_tasks');
    const base: Task[] = saved ? JSON.parse(saved) : INITIAL_TASKS;
    const deletedSet = new Set(getDeletedTaskIds());
    // Normalizar responsables y asignar monthPeriod únicamente si no fue definido explícitamente
    const normalized = base
      .filter((t) => t && t.id && !deletedSet.has(t.id) && (!t.monthPeriod || isValidPeriodString(t.monthPeriod)))
      .map((t) => {
        let updated = { ...t };
        if (updated.assignee === 'Yamila') updated.assignee = 'Yamila González';
        if (updated.assignee === 'Laura') updated.assignee = 'Laura González';
        if (updated.assignee === 'Marianela') updated.assignee = 'Marianela Sosa';
        if (updated.assignee === 'Giulaian Paura') updated.assignee = 'Giuliana Paura';
        if (!updated.monthPeriod && updated.dueDate && updated.dueDate.length >= 7 && updated.dueDate.includes('-')) {
          updated.monthPeriod = updated.dueDate.slice(0, 7);
        }
        return updated;
      });
    return normalized;
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const saved = localStorage.getItem('invict_expenses');
    return saved ? JSON.parse(saved) : INITIAL_EXPENSES;
  });

  const [messages, setMessages] = useState<InternalMessage[]>(() => {
    const saved = localStorage.getItem('invict_messages');
    let list: InternalMessage[] = saved ? JSON.parse(saved) : INITIAL_MESSAGES;
    const cleanList = list.filter(m => !isOldOrTestMessage(m));
    if (saved && cleanList.length !== list.length) {
      localStorage.setItem('invict_messages', JSON.stringify(cleanList));
    }
    return cleanList;
  });

  const [personas, setPersonas] = useState<UserPersona[]>(() => {
    const saved = localStorage.getItem('invict_personas');
    let list: UserPersona[] = saved ? JSON.parse(saved) : [...USER_PERSONAS];
    // Sincronizar nombres actualizados en caso de existir copias históricas en localStorage
    list = list.map(p => {
      if (p.id === 'p-yamila' && p.name === 'Yamila') return { ...p, name: 'Yamila González' };
      if (p.id === 'p-laura' && (p.name === 'Laura' || p.name === 'Laura (Sub Gerencia)')) return { ...p, name: 'Laura González' };
      return p;
    });
    const custom = getCustomPosts();
    const deleted = getDeletedPostIds();
    custom.forEach(cp => {
      if (!list.some(p => p.id === cp.id)) list.push(cp);
    });
    return list.filter(p => !deleted.includes(p.id));
  });

  const [currentPersona, setCurrentPersona] = useState<UserPersona>(() => {
    const savedId = localStorage.getItem('invict_active_persona_id');
    const raw = localStorage.getItem('invict_personas');
    let list = raw ? JSON.parse(raw) : USER_PERSONAS;
    let found = list.find((p: UserPersona) => p.id === savedId) || list[0];
    if (found.id === 'p-yamila' && found.name === 'Yamila') found = { ...found, name: 'Yamila González' };
    if (found.id === 'p-laura' && (found.name === 'Laura' || found.name === 'Laura (Sub Gerencia)')) found = { ...found, name: 'Laura González' };
    return found;
  });

  const [currentPeriod, setCurrentPeriod] = useState<string>(() => {
    try {
      const sessionPeriod = sessionStorage.getItem('invict_session_period');
      if (sessionPeriod && /^\d{4}-\d{2}$/.test(sessionPeriod)) return sessionPeriod;
    } catch {
      // ignore
    }
    return DEFAULT_PERIOD;
  });

  // Detectar cambio de día (app abierta de un día para otro) y recargar con la fecha real
  useEffect(() => {
    const loadedDate = getTodayDateString();
    const id = setInterval(() => {
      if (getTodayDateString() !== loadedDate) {
        try {
          if (getCurrentPeriodString() !== loadedDate.slice(0, 7)) {
            sessionStorage.removeItem('invict_session_period');
          }
        } catch {
          // ignore
        }
        window.location.reload();
      }
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // UI state
  const [activeTab, setActiveTab] = useState<ActiveTab>('tasks');
  const [selectedArea, setSelectedArea] = useState<AreaType>(() => {
    const savedId = localStorage.getItem('invict_active_persona_id');
    const list = localStorage.getItem('invict_personas') ? JSON.parse(localStorage.getItem('invict_personas')!) : USER_PERSONAS;
    const active = list.find((p: UserPersona) => p.id === savedId) || list[0];
    const isGerencia = active && (active.department === 'GERENCIA' || active.profileType === 'GERENTE');
    const isSubGerencia = active && (active.department === 'SUB_GERENCIA' || active.profileType === 'SUB_GERENTE');

    try {
      const savedArea = localStorage.getItem('invict_selected_area') as AreaType | null;
      if (savedArea) {
        if (!isGerencia && savedArea === 'GERENCIA') {
          return isSubGerencia ? 'TODOS' : ((active?.department as AreaType) || 'TODOS');
        }
        return savedArea;
      }
    } catch {
      // ignore
    }

    if (isGerencia) return 'TODOS';
    return (active?.department as AreaType) || 'TODOS';
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Email alerts state
  const [emailLogs, setEmailLogs] = useState(() => getEmailNotificationLogs());

  // Modals state
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [isNewExpenseModalOpen, setIsNewExpenseModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [isPersonnelModalOpen, setIsPersonnelModalOpen] = useState(false);
  const [isEmailAlertsModalOpen, setIsEmailAlertsModalOpen] = useState(false);
  const [isDesktopPwaModalOpen, setIsDesktopPwaModalOpen] = useState(false);
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<Task | null>(null);

  // Google Calendar Integration State
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [isCalendarSyncModalOpen, setIsCalendarSyncModalOpen] = useState(false);

  // User Confirmation Dialog State for Google Workspace mutations
  const [calendarConfirmModal, setCalendarConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    actionDescription: string;
    itemCount?: number;
    itemsList?: string[];
    dateInfo?: string;
    isDestructive?: boolean;
    userEmail?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    actionDescription: '',
    onConfirm: () => {},
  });

  // Auth Session State
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => {
    return getStoredSession();
  });

  // Cloud Shared File Modifications
  const [cloudModifications, setCloudModifications] = useState<TaskModification[]>(() => {
    const saved = localStorage.getItem('invict_cloud_modifications');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* fallback */ }
    }
    return [
      {
        id: 'mod-1',
        timestamp: new Date().toISOString(),
        formattedDate: formatModificationTimestamp(new Date()),
        userId: 'p-kevin',
        userName: 'Kevin',
        userEmail: 'kevin@invictsecurity.com.ar',
        userProfile: 'operaciones',
        actionDescription: 'Sincronización operativa en tiempo real',
        details: 'Control de rondas y supervisión de objetivos.',
      },
    ];
  });

  useEffect(() => {
    localStorage.setItem('invict_cloud_modifications', JSON.stringify(cloudModifications));
  }, [cloudModifications]);

  useEffect(() => {
    localStorage.setItem('invict_expenses', JSON.stringify(expenses));
  }, [expenses]);

  // Real-time Cloud Synchronization Listener
  const [hasInitialCloudSync, setHasInitialCloudSync] = useState(false);
  const attemptedAutoRenewRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    const fallbackTimer = setTimeout(() => setHasInitialCloudSync(true), 5000);
    return () => clearTimeout(fallbackTimer);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToCloudSync((payload) => {
      if (
        payload.authorEmail &&
        payload.authorEmail !== '__initial__' &&
        payload.authorEmail !== currentPersona.email &&
        payload.summary &&
        payload.summary !== '__SILENT_SYNC__'
      ) {
        if (payload.summary.includes('mensaje directo privado a')) {
          const recipientMatch = payload.summary.match(/mensaje directo privado a (.+)$/);
          const targetRecipientText = recipientMatch ? recipientMatch[1].trim() : '';
          if (
            targetRecipientText &&
            isPersonaMentioned(
              currentPersona,
              { text: targetRecipientText, recipientName: targetRecipientText },
              personas
            )
          ) {
            showToast(`🔒 ${payload.summary}`);
          }
        } else {
          showToast(`⚡ ${payload.summary}`);
        }
      }
      if (payload.stateSnapshot) {
        if (Array.isArray(payload.stateSnapshot.invict_renewed_periods)) {
          mergeRenewedPeriods(payload.stateSnapshot.invict_renewed_periods);
        }
        if (Array.isArray(payload.stateSnapshot.invict_tasks)) {
          const incomingTasks = payload.stateSnapshot.invict_tasks;
          setTasks((prev) => mergeTaskLists(prev, incomingTasks, getDeletedTaskIds(), false));
          setSelectedTaskForDetail((prevSel) => {
            if (!prevSel) return null;
            const updatedSel = incomingTasks.find((t: Task) => t.id === prevSel.id);
            return updatedSel || prevSel;
          });
        }
        if (Array.isArray(payload.stateSnapshot.invict_expenses)) {
          setExpenses(payload.stateSnapshot.invict_expenses);
        }
        if (Array.isArray(payload.stateSnapshot.invict_messages)) {
          setMessages(payload.stateSnapshot.invict_messages.filter(m => !isOldOrTestMessage(m)));
        }
        if (Array.isArray(payload.stateSnapshot.invict_personas)) {
          setPersonas(payload.stateSnapshot.invict_personas);
        }
        if (Array.isArray(payload.stateSnapshot.invict_cloud_modifications)) {
          setCloudModifications(payload.stateSnapshot.invict_cloud_modifications);
        }
        setHasInitialCloudSync(true);
      }
      if (payload.type === 'TASK_MUTATION' && Array.isArray(payload.data)) {
        const incomingData = payload.data;
        setTasks((prev) => mergeTaskLists(prev, incomingData, getDeletedTaskIds(), false));
        setSelectedTaskForDetail((prevSel) => {
          if (!prevSel) return null;
          const updatedSel = incomingData.find((t: Task) => t.id === prevSel.id);
          return updatedSel || prevSel;
        });
      } else if (payload.type === 'EXPENSE_MUTATION' && payload.data) {
        setExpenses(payload.data);
      } else if (payload.type === 'MESSAGE_MUTATION' && payload.data) {
        const cleanData = Array.isArray(payload.data) ? payload.data.filter(m => !isOldOrTestMessage(m)) : payload.data;
        setMessages(cleanData);
      } else if (payload.type === 'POST_ADDED' && payload.data) {
        setPersonas(prev => {
          if (prev.some(p => p.id === payload.data.id)) return prev;
          return [...prev, payload.data];
        });
      } else if (payload.type === 'POST_DELETED' && payload.data) {
        setPersonas(prev => prev.filter(p => p.id !== payload.data.postId));
      } else if (payload.type === 'POST_UPDATED' && payload.data) {
        setPersonas(prev => prev.map(p => p.id === payload.data.id ? payload.data : p));
      }
    });
    return () => unsubscribe();
  }, [currentPersona]);

  // Cloud modification logger helper
  const logCloudModification = (
    actionDescription: string,
    details?: string,
    taskTitle?: string
  ): TaskModification => {
    const formatted = formatModificationTimestamp(new Date());
    const profile = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const mod: TaskModification = {
      id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      formattedDate: formatted,
      userId: currentPersona.id,
      userName: currentPersona.name,
      userEmail: currentPersona.email,
      userProfile: profile,
      actionDescription: taskTitle ? `${actionDescription}: "${taskTitle}"` : actionDescription,
      details,
    };
    setCloudModifications(prev => {
      const next = [mod, ...prev].slice(0, 40);
      try {
        localStorage.setItem('invict_cloud_modifications', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    return mod;
  };

  const handleLoginSuccess = (user: UserPersona) => {
    const session: AuthSession = {
      user,
      token: 'invict-token-' + Date.now(),
      loginTime: new Date().toISOString(),
    };
    storeSession(session);
    setAuthSession(session);
    setCurrentPersona(user);
    const isUserGerencia = user.department === 'GERENCIA' || user.profileType === 'GERENTE';
    const isUserSubGerencia =
      user.department === 'SUB_GERENCIA' ||
      user.profileType === 'SUB_GERENTE' ||
      (user.role || '').toLowerCase().includes('sub geren') ||
      (user.role || '').toLowerCase().includes('vicepresid');
    const nextArea: AreaType = isUserGerencia
      ? 'TODOS'
      : ((user.department as AreaType) || 'TODOS');
    setSelectedArea(nextArea);
    try {
      localStorage.setItem('invict_selected_area', nextArea);
    } catch {
      // ignore
    }
    if (!isUserGerencia && (activeTab === 'dashboard' || activeTab === 'statistics' || activeTab === 'expenses')) {
      setActiveTab('tasks');
    }
    if (!(isUserGerencia || isUserSubGerencia) && activeTab === 'rate_matrix') {
      setActiveTab('tasks');
    }
    logCloudModification(
      'Inició sesión en la nube',
      `Acceso registrado con perfil: ${user.profileType || 'operaciones'}`
    );
    showToast(`Bienvenido/a, ${user.name}. Perfil activo: ${user.profileType || user.role}`);
  };

  const handleLogout = () => {
    logCloudModification(
      'Cerró sesión corporativa',
      `Usuario: ${currentPersona.name} (${currentPersona.profileType || 'operaciones'})`
    );
    clearStoredSession();
    setAuthSession(null);
    showToast('Sesión finalizada. Ingrese con sus credenciales.');
  };

  // Save to localStorage when state changes
  useEffect(() => {
    localStorage.setItem('invict_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('invict_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem('invict_messages', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    localStorage.setItem('invict_personas', JSON.stringify(personas));
  }, [personas]);

  useEffect(() => {
    localStorage.setItem('invict_active_persona_id', currentPersona.id);
  }, [currentPersona]);

  useEffect(() => {
    localStorage.setItem('invict_current_period', currentPeriod);
    try {
      sessionStorage.setItem('invict_session_period', currentPeriod);
    } catch {
      // ignore
    }
  }, [currentPeriod]);

  useEffect(() => {
    try {
      localStorage.setItem('invict_selected_area', selectedArea);
    } catch {
      // ignore
    }
  }, [selectedArea]);

  // Service Worker and Deadline Notification checks on mount
  useEffect(() => {
    registerServiceWorker();
    checkAndTriggerDeadlineNotifications(tasks);
  }, []);

  // Alertas de fin de contrato a plazo fijo (una semana antes): ÚNICAMENTE usuario de Recursos Humanos
  const [contractAlerts, setContractAlerts] = useState<ContractAlertItem[]>([]);
  useEffect(() => {
    const refresh = () => {
      const alerts = getContractAlertsForPersona(currentPersona); // [] para cualquier perfil que no sea RR.HH.
      setContractAlerts(alerts);
      if (alerts.length > 0) checkAndTriggerContractExpiryNotifications(currentPersona);
    };
    refresh();
    window.addEventListener(FIXED_TERM_CONTRACTS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    const unsub = subscribeToCloudSync(refresh);
    const timer = window.setInterval(refresh, 60 * 60 * 1000);
    return () => {
      window.removeEventListener(FIXED_TERM_CONTRACTS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
      unsub();
      window.clearInterval(timer);
    };
  }, [currentPersona]);

  // Alertas nativas diarias de cheques próximos a vencer (<= 5 días): ÚNICAMENTE Gerencia y Administración
  useEffect(() => {
    const refreshCheques = () => {
      const alerts = getChequeAlertsForPersona(currentPersona, CHEQUES_ALERT_WINDOW_DAYS);
      if (alerts.length > 0) checkAndTriggerChequeExpiryNotifications(currentPersona);
    };
    refreshCheques();
    window.addEventListener(ADMIN_SHEETS_MUTATION_EVENT, refreshCheques);
    window.addEventListener('storage', refreshCheques);
    const unsub = subscribeToCloudSync(refreshCheques);
    const timer = window.setInterval(refreshCheques, 60 * 60 * 1000);
    return () => {
      window.removeEventListener(ADMIN_SHEETS_MUTATION_EVENT, refreshCheques);
      window.removeEventListener('storage', refreshCheques);
      unsub();
      window.clearInterval(timer);
    };
  }, [currentPersona]);

  // Google Calendar Auth Listener
  useEffect(() => {
    const unsubscribe = initGoogleCalendarAuth(
      (user, token) => {
        setGoogleUser(user);
        loadGoogleCalendarEvents(currentPeriod);
      },
      () => {
        setGoogleUser(null);
        setGoogleEvents([]);
      }
    );
    return () => unsubscribe();
  }, [currentPeriod]);

  const loadGoogleCalendarEvents = async (periodStr: string) => {
    const token = getCalendarAccessToken();
    if (!token) return;
    try {
      const [year, month] = periodStr.split('-');
      const timeMin = new Date(parseInt(year), parseInt(month) - 1, 1).toISOString();
      const timeMax = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59).toISOString();
      const events = await fetchGoogleCalendarEvents(timeMin, timeMax);
      setGoogleEvents(events);
    } catch (err: any) {
      console.warn('Error loading Google Calendar events:', err.message);
    }
  };

  const handleSignInGoogle = async () => {
    setIsGoogleLoading(true);
    try {
      const result = await signInWithGoogleCalendar();
      if (result) {
        setGoogleUser(result.user);
        showToast(`Google Calendar conectado exitosamente como ${result.user.email}`);
        await loadGoogleCalendarEvents(currentPeriod);
      }
    } catch (err: any) {
      showToast(`Error al iniciar sesión con Google: ${err.message || 'Operación cancelada'}`);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await signOutGoogleCalendar();
      setGoogleUser(null);
      setGoogleEvents([]);
      showToast('Desconectado de Google Calendar');
    } catch (err: any) {
      showToast('Error al cerrar sesión de Google Calendar');
    }
  };

  const handleRequestSyncTaskToGoogle = (task: Task) => {
    if (!googleUser) {
      showToast('Debe conectar su cuenta de Google Calendar primero.');
      return;
    }
    setCalendarConfirmModal({
      isOpen: true,
      title: 'Crear Evento en Google Calendar',
      actionDescription: `Se programará el evento "${task.title}" en su cuenta de Google Calendar con recordatorio para la fecha de entrega.`,
      itemsList: [`[${task.area}] ${task.title} - Vence: ${task.dueDate} (${task.assignee})`],
      dateInfo: task.dueDate,
      userEmail: googleUser.email || undefined,
      onConfirm: async () => {
        try {
          const payload = buildEventPayloadFromTask(task);
          const created = await createGoogleCalendarEvent(payload);
          const nowIso = new Date().toISOString();
          const updatedTasks = tasks.map(t => t.id === task.id ? {
            ...t,
            googleEventId: created.id,
            googleSyncedAt: nowIso,
          } : t);
          setTasks(updatedTasks);
          broadcastCloudChange(
            'TASK_MUTATION',
            `Sincronizó la tarea "${task.title}" con Google Calendar`,
            { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
            updatedTasks
          );
          showToast(`Evento "${task.title}" agregado a Google Calendar.`);
          await loadGoogleCalendarEvents(currentPeriod);
        } catch (err: any) {
          showToast(`Error al sincronizar con Google Calendar: ${err.message}`);
        }
      },
    });
  };

  const handleRequestSyncAllPeriodTasks = (tasksToSync: Task[]) => {
    if (!googleUser) {
      showToast('Debe conectar su cuenta de Google Calendar primero.');
      return;
    }
    if (tasksToSync.length === 0) {
      showToast('No hay tareas para sincronizar.');
      return;
    }
    setCalendarConfirmModal({
      isOpen: true,
      title: `Sincronizar ${tasksToSync.length} Tareas a Google Calendar`,
      actionDescription: `Se crearán ${tasksToSync.length} eventos en su Google Calendar corporativo correspondientes a la planificación de ${formatPeriodName(currentPeriod)}.`,
      itemCount: tasksToSync.length,
      itemsList: tasksToSync.slice(0, 8).map(t => `[${t.area}] ${t.title} (${t.dueDate})`),
      userEmail: googleUser.email || undefined,
      onConfirm: async () => {
        let syncedCount = 0;
        const nowIso = new Date().toISOString();
        for (const task of tasksToSync) {
          try {
            const payload = buildEventPayloadFromTask(task);
            const created = await createGoogleCalendarEvent(payload);
            setTasks(prev => prev.map(t => t.id === task.id ? {
              ...t,
              googleEventId: created.id,
              googleSyncedAt: nowIso,
            } : t));
            syncedCount++;
          } catch (e) {
            console.error('Error syncing individual task:', task.title, e);
          }
        }
        showToast(`${syncedCount} tareas de ${formatPeriodName(currentPeriod)} sincronizadas a Google Calendar.`);
        await loadGoogleCalendarEvents(currentPeriod);
      },
    });
  };

  // Renovación automática mes a mes de tareas Fijas Mensuales y Fijas Semanales activas
  // y duplicado automático de Planillas de Gerencia (Clientes, Sueldos, Gastos Fijos) al entrar en el nuevo mes
  const attemptedManagerialRolloverRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!hasInitialCloudSync) return;
    if (!isValidPeriodString(currentPeriod) || currentPeriod !== getCurrentPeriodString()) return;

    // 1. Duplicado automático de Planillas de Gerencia (Clientes, Sueldos del Personal y Gastos Fijos)
    if (!attemptedManagerialRolloverRef.current.has(currentPeriod)) {
      attemptedManagerialRolloverRef.current.add(currentPeriod);
      const sheetRes = ensureManagerialMonthRolledOver(currentPeriod);
      if (sheetRes.rolledOver && sheetRes.fromPeriod) {
        showToast(
          `📊 Planillas de Gerencia de ${formatPeriodName(currentPeriod)} iniciadas automáticamente con Clientes, Sueldos y Gastos Fijos de ${formatPeriodName(sheetRes.fromPeriod)}.`
        );
      }
    }

    // 2. Renovación automática de Tareas Fijas Mensuales y Fijas Semanales
    if (isPeriodRenewed(currentPeriod) || attemptedAutoRenewRef.current.has(currentPeriod)) return;

    attemptedAutoRenewRef.current.add(currentPeriod);
    const { updatedTasks, monthlyAddedCount, weeklyAddedCount, totalAddedCount } =
      projectActiveFixedTasksForPeriod(tasks, currentPeriod, getDeletedTaskIds());
    markPeriodRenewed(currentPeriod);

    if (totalAddedCount > 0) {
      setTasks(updatedTasks);
      broadcastCloudChange(
        'TASK_MUTATION',
        `Renovación automática de tareas fijas para ${formatPeriodName(currentPeriod)} (${monthlyAddedCount} mensuales, ${weeklyAddedCount} semanales)`,
        {
          name: currentPersona.name,
          profile: currentPersona.profileType || 'operaciones',
          email: currentPersona.email,
        },
        updatedTasks
      );
      showToast(
        `✨ Se renovaron automáticamente ${monthlyAddedCount} tarea(s) fija(s) mensual(es) y ${weeklyAddedCount} semanal(es) para ${formatPeriodName(currentPeriod)}.`
      );
    }
  }, [hasInitialCloudSync, currentPeriod]);

  const handlePeriodChange = (newPeriod: string) => {
    if (!isValidPeriodString(newPeriod)) return;
    setCurrentPeriod(newPeriod);
  };

  const handleResetFixedTasks = () => {
    const { updatedTasks, monthlyAddedCount, weeklyAddedCount, totalAddedCount } =
      projectActiveFixedTasksForPeriod(tasks, currentPeriod, getDeletedTaskIds());
    markPeriodRenewed(currentPeriod);
    if (totalAddedCount === 0) {
      showToast(`Todas las tareas fijas mensuales y semanales activas ya figuran en ${formatPeriodName(currentPeriod)}.`);
      return;
    }
    setTasks(updatedTasks);
    broadcastCloudChange(
      'TASK_MUTATION',
      `Renovó tareas fijas de ${formatPeriodName(currentPeriod)} (${monthlyAddedCount} mensuales, ${weeklyAddedCount} semanales)`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updatedTasks
    );
    showToast(
      `Se proyectaron ${monthlyAddedCount} tarea(s) fija(s) mensual(es) y ${weeklyAddedCount} semanal(es) para ${formatPeriodName(currentPeriod)}.`
    );
  };

  const handleRenewWeeklyNextMonth = () => {
    const nextPeriod = getAdjacentPeriod(currentPeriod, 1);
    const { updatedTasks, addedCount, seriesCount } = renewWeeklyFixedTasksForPeriod(
      tasks,
      nextPeriod,
      getDeletedTaskIds()
    );
    if (seriesCount === 0) {
      showToast('No hay tareas Fijas Semanales activas registradas para renovar al mes siguiente.');
      return;
    }
    setTasks(updatedTasks);
    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} renovó las tareas Fijas Semanales para ${formatPeriodName(nextPeriod)}`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updatedTasks
    );
    if (addedCount > 0) {
      showToast(
        `¡Se renovaron ${seriesCount} serie(s) Fija Semanal (${addedCount} tareas semanales) para todas las semanas de ${formatPeriodName(nextPeriod)}!`
      );
    } else {
      showToast(
        `Las tareas Fijas Semanales ya están todas agendadas en las semanas de ${formatPeriodName(nextPeriod)}.`
      );
    }
  };

  // Limpia todo lo cargado/hablado en el mes seleccionado (tareas, gastos, mensajes,
  // chats con BONO, planillas gerenciales e historial de cambios) y deja las tareas fijas.
  const handleClearMonth = () => {
    const label = formatPeriodName(currentPeriod);
    if (!window.confirm(`¿Limpiar TODO lo realizado en ${label}?\n\nSe borrarán tareas, gastos, mensajes, chats con BONO y planillas del mes. Esta acción no se puede deshacer.`)) return;
    const [py, pm] = currentPeriod.split('-');
    const inPeriod = (d?: string) => !!d && (d.startsWith(currentPeriod) || d.includes(`/${pm}/${py}`));
    const updatedTasks = resetMonthToStandardFixedTasks(tasks, currentPeriod, getDeletedTaskIds());
    setTasks(updatedTasks);
    setExpenses(prev => prev.filter(e => !inPeriod(e.date)));
    setMessages(prev => prev.filter(m => !inPeriod(m.timestamp)));
    setCloudModifications([]);
    resetMonthDataToZero(currentPeriod);
    Object.keys(localStorage)
      .filter(k => k.startsWith('bono_chat_'))
      .forEach(k => localStorage.removeItem(k));
    broadcastCloudChange(
      'TASK_MUTATION',
      `Limpió todos los datos de ${label}`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updatedTasks
    );
    showToast(`Se limpiaron los datos de ${label}. Recargando...`);
    setTimeout(() => window.location.reload(), 1200);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const refreshEmailLogs = () => {
    setEmailLogs(getEmailNotificationLogs());
  };

  // Personnel handlers
  const handleUpdatePersona = (updated: UserPersona) => {
    const prevPersona = personas.find(p => p.id === updated.id);
    const oldName = prevPersona?.name;
    const oldEmail = prevPersona?.email;

    // 1. Update personas list in state and localStorage
    const updatedPersonas = personas.map(p => p.id === updated.id ? updated : p);
    setPersonas(updatedPersonas);
    try {
      localStorage.setItem('invict_personas', JSON.stringify(updatedPersonas));
    } catch (e) {
      console.warn('Error saving personas to localStorage', e);
    }

    // 2. Update active user if currently viewing as that persona
    if (currentPersona.id === updated.id) {
      setCurrentPersona(updated);
      const session = getStoredSession();
      if (session && session.user.id === updated.id) {
        storeSession({ ...session, user: updated });
      }
    }

    // 3. Immediately reassign all tasks that were assigned to the old name or post
    if (oldName && oldName !== updated.name) {
      setTasks(prevTasks => {
        const updatedTasks = prevTasks.map(t => {
          const matchAssignee = t.assignee === oldName || (oldEmail && t.assigneeEmail === oldEmail);
          const matchAreaFallback = t.area === updated.department && t.assignee.toLowerCase().includes(oldName.toLowerCase());
          if (matchAssignee || matchAreaFallback) {
            return {
              ...t,
              assignee: updated.name,
              assigneeEmail: updated.email,
            };
          }
          return t;
        });
        try {
          localStorage.setItem('invict_tasks', JSON.stringify(updatedTasks));
        } catch (e) {}
        broadcastCloudChange(
          'TASK_MUTATION',
          `Reasignación por actualización de puesto: tareas de ${oldName} transferidas a ${updated.name}`,
          { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
          updatedTasks
        );
        return updatedTasks;
      });
    }

    // 4. Update workplace post in cloud and custom store
    updateWorkplacePost(updated, {
      name: currentPersona.name,
      profile: currentPersona.profileType,
      email: currentPersona.email,
    });

    showToast(`Puesto "${updated.role}" actualizado: asignado a ${updated.name}`);
  };

  const handleAddPersona = (newPersona: UserPersona, initialPassword?: string) => {
    setPersonas(prev => [...prev, newPersona]);
    const authorInfo = {
      name: currentPersona.name,
      profile: currentPersona.profileType,
      email: currentPersona.email,
    };
    saveNewCustomPost(newPersona, '', authorInfo);
    if (initialPassword && initialPassword.trim().length >= 6) {
      void setPersonaPassword(newPersona, initialPassword.trim(), authorInfo);
    }
    showToast(`Puesto "${newPersona.role}" creado y habilitado en la plataforma.`);
  };

  const handleDeletePersona = (personaId: string) => {
    const p = personas.find(item => item.id === personaId);
    const postName = p ? p.role : personaId;
    setPersonas(prev => prev.filter(item => item.id !== personaId));
    removePersonaCredential(personaId);
    deleteWorkplacePost(personaId, postName, {
      name: currentPersona.name,
      profile: currentPersona.profileType,
      email: currentPersona.email,
    });
    showToast(`Puesto "${postName}" eliminado por Gerencia.`);
  };

  const handleReassignTasksToPersona = (area: AreaType, newAssigneeName: string) => {
    const nowMs = Date.now();
    setTasks(prev => {
      const updated = prev.map(t => {
        if (t.area === area) {
          return { ...t, assignee: newAssigneeName, updatedAtMs: nowMs };
        }
        return t;
      });
      broadcastCloudChange(
        'TASK_MUTATION',
        `Reasignación de todas las tareas del área ${area} a ${newAssigneeName}`,
        { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
        updated
      );
      return updated;
    });
  };

  // Task Management handlers
  const handleAddTask = (newTaskData: Omit<Task, 'id'>) => {
    const nowMs = Date.now();
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);

    if (newTaskData.nature === 'Fija Semanal') {
      const targetPeriod = newTaskData.monthPeriod && isValidPeriodString(newTaskData.monthPeriod)
        ? newTaskData.monthPeriod
        : currentPeriod;
      const mod = logCloudModification('Registró tarea Fija Semanal con repetición automática', undefined, newTaskData.title);
      const weeklyInstances = buildWeeklyTaskInstancesForMonth(
        {
          ...newTaskData,
          monthPeriod: targetPeriod,
          updatedAtMs: nowMs,
          lastModifiedBy: {
            name: currentPersona.name,
            email: currentPersona.email,
            profile: userProf,
          },
          lastModifiedAt: formatted,
          lastModifiedAction: 'Creación de serie Fija Semanal',
          history: [mod],
        },
        targetPeriod,
        newTaskData.dueDate
      ).map((inst) => ({ ...inst, updatedAtMs: nowMs }));

      const updatedTasks = [...weeklyInstances, ...tasks];
      setTasks(updatedTasks);
      if (selectedArea !== 'TODOS' && selectedArea !== newTaskData.area) {
        setSelectedArea(newTaskData.area);
      }
      if (targetPeriod !== currentPeriod) {
        setCurrentPeriod(targetPeriod);
      }
      broadcastCloudChange(
        'TASK_MUTATION',
        `${currentPersona.name} (${userProf}) registró la tarea Fija Semanal "${newTaskData.title}" (${weeklyInstances.length} semanas)`,
        { name: currentPersona.name, profile: userProf, email: currentPersona.email },
        updatedTasks
      );
      showToast(
        `¡Tarea Fija Semanal registrada! Se anotaron sistemáticamente ${weeklyInstances.length} semanas en ${formatPeriodName(targetPeriod)} (${getDayOfWeekLabel(weeklyInstances[0]?.weeklyDayOfWeek)}).`
      );
      return;
    }

    const mod = logCloudModification('Creó nueva tarea en la nube', undefined, newTaskData.title);
    const newTask: Task = {
      ...newTaskData,
      id: `task-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      monthPeriod: newTaskData.monthPeriod || currentPeriod,
      updatedAtMs: nowMs,
      lastModifiedBy: {
        name: currentPersona.name,
        email: currentPersona.email,
        profile: userProf,
      },
      lastModifiedAt: formatted,
      lastModifiedAction: 'Creación de tarea',
      history: [mod],
    };
    const updatedTasks = [newTask, ...tasks];
    setTasks(updatedTasks);
    if (selectedArea !== 'TODOS' && selectedArea !== newTask.area) {
      setSelectedArea(newTask.area);
    }
    if (newTask.monthPeriod && newTask.monthPeriod !== currentPeriod) {
      setCurrentPeriod(newTask.monthPeriod);
    }
    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} (${userProf}) creó la tarea "${newTask.title}"`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );
    showToast(`Tarea creada por ${currentPersona.name} en el archivo compartido`);
  };

  const handleAddMultipleTasks = (tasksList: Omit<Task, 'id'>[]) => {
    if (!tasksList || tasksList.length === 0) return;
    const nowMs = Date.now();
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const mod = logCloudModification(
      `Importó ${tasksList.length} tareas desde archivo Excel / CSV`,
      undefined,
      `${tasksList.length} tareas anotadas masivamente`
    );

    const createdTasks: Task[] = tasksList.map((t, idx) => ({
      ...t,
      id: `task-imp-${nowMs}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      monthPeriod: t.monthPeriod || currentPeriod,
      updatedAtMs: nowMs,
      lastModifiedBy: {
        name: currentPersona.name,
        email: currentPersona.email,
        profile: userProf,
      },
      lastModifiedAt: formatted,
      lastModifiedAction: 'Importación masiva desde Excel',
      history: [mod],
    }));

    const updatedTasks = [...createdTasks, ...tasks];
    setTasks(updatedTasks);
    const distinctAreas = new Set(createdTasks.map(ct => ct.area));
    if (distinctAreas.size > 1) {
      setSelectedArea('TODOS');
    } else if (createdTasks[0]?.area && selectedArea !== 'TODOS' && selectedArea !== createdTasks[0].area) {
      setSelectedArea(createdTasks[0].area);
    }
    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} (${userProf}) importó masivamente ${createdTasks.length} tareas desde Excel`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );
    showToast(`¡${createdTasks.length} tareas importadas y guardadas exitosamente en la nube!`);
  };

  const handleToggleMonthlyRecurrence = (targetTask: Task, stopRecurrence: boolean) => {
    const nowMs = Date.now();
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const taskPeriod = targetTask.monthPeriod || currentPeriod;
    const targetKey = getMonthlyTaskSeriesKey(targetTask.area, targetTask.title);
    const actionDesc = stopRecurrence
      ? `Frenó la repetición mensual desde ${formatPeriodName(taskPeriod)} en adelante`
      : 'Reactivó la repetición mensual';
    const mod = logCloudModification(actionDesc, undefined, targetTask.title);

    // Guardar en almacenamiento persistente sincronizado a partir del mes siguiente (para que deje de repetirse de aquí en adelante)
    const nextPeriod = getAdjacentPeriod(taskPeriod, 1);
    setMonthlyTaskStopped(targetTask.area, targetTask.title, stopRecurrence ? nextPeriod : null);

    let updatedTasks = tasks;
    const removedIds: string[] = [];

    if (stopRecurrence) {
      // Retirar ocurrencias futuras pendientes (de meses posteriores al actual) y marcar la tarea actual como frenada
      updatedTasks = tasks
        .filter(t => {
          if (
            (t.nature || 'Fija Mensual') === 'Fija Mensual' &&
            getMonthlyTaskSeriesKey(t.area, t.title) === targetKey &&
            (t.monthPeriod || '2026-10') > taskPeriod &&
            t.status !== 'Completada'
          ) {
            removedIds.push(t.id);
            return false;
          }
          return true;
        })
        .map(t => {
          if (
            (t.nature || 'Fija Mensual') === 'Fija Mensual' &&
            getMonthlyTaskSeriesKey(t.area, t.title) === targetKey &&
            (t.monthPeriod || '2026-10') >= taskPeriod
          ) {
            return {
              ...t,
              monthlyRecurrenceStopped: true,
              monthlyStoppedFromPeriod: nextPeriod,
              updatedAtMs: nowMs,
              lastModifiedBy: {
                name: currentPersona.name,
                email: currentPersona.email,
                profile: userProf,
              },
              lastModifiedAt: formatted,
              lastModifiedAction: actionDesc,
              history: [mod, ...(t.history || [])],
            };
          }
          return t;
        });
      if (removedIds.length > 0) markTaskIdsDeleted(removedIds);
    } else {
      updatedTasks = tasks.map(t => {
        if (
          (t.nature || 'Fija Mensual') === 'Fija Mensual' &&
          getMonthlyTaskSeriesKey(t.area, t.title) === targetKey
        ) {
          return {
            ...t,
            monthlyRecurrenceStopped: false,
            monthlyStoppedFromPeriod: undefined,
            updatedAtMs: nowMs,
            lastModifiedBy: {
              name: currentPersona.name,
              email: currentPersona.email,
              profile: userProf,
            },
            lastModifiedAt: formatted,
            lastModifiedAction: actionDesc,
            history: [mod, ...(t.history || [])],
          };
        }
        return t;
      });
    }

    setTasks(updatedTasks);
    if (selectedTaskForDetail && getMonthlyTaskSeriesKey(selectedTaskForDetail.area, selectedTaskForDetail.title) === targetKey) {
      const refreshed = updatedTasks.find(t => t.id === selectedTaskForDetail.id) || null;
      setSelectedTaskForDetail(refreshed);
    }

    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} ${stopRecurrence ? 'frenó' : 'reactivó'} la repetición mensual de "${targetTask.title}"`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );

    showToast(
      stopRecurrence
        ? `Repetición mensual frenada para "${targetTask.title}". Ya no se repetirá en los meses siguientes.`
        : `Repetición mensual reactivada para "${targetTask.title}".`
    );
  };

  const handleToggleWeeklyRecurrence = (targetTask: Task, stopRecurrence: boolean) => {
    const nowMs = Date.now();
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const actionDesc = stopRecurrence
      ? 'Detuvo la repetición automática semanal'
      : 'Reactivó la repetición automática semanal';
    const mod = logCloudModification(actionDesc, undefined, targetTask.title);

    const isSameSeries = (t: Task) => {
      if (t.nature !== 'Fija Semanal') return false;
      if (targetTask.weeklySeriesId && t.weeklySeriesId === targetTask.weeklySeriesId) return true;
      return (
        t.area === targetTask.area &&
        t.title.toLowerCase().trim() === targetTask.title.toLowerCase().trim()
      );
    };

    let updatedTasks: Task[];
    const removedIds: string[] = [];

    if (stopRecurrence) {
      // Marcar la serie como detenida y retirar las ocurrencias futuras aún no completadas posteriores a esta semana
      updatedTasks = tasks
        .filter(t => {
          if (isSameSeries(t) && t.id !== targetTask.id && t.dueDate > targetTask.dueDate && t.status !== 'Completada') {
            removedIds.push(t.id);
            return false;
          }
          return true;
        })
        .map(t => {
          if (isSameSeries(t)) {
            return {
              ...t,
              weeklyRecurrenceStopped: true,
              updatedAtMs: nowMs,
              lastModifiedBy: {
                name: currentPersona.name,
                email: currentPersona.email,
                profile: userProf,
              },
              lastModifiedAt: formatted,
              lastModifiedAction: actionDesc,
              history: [mod, ...(t.history || [])],
            };
          }
          return t;
        });
      if (removedIds.length > 0) markTaskIdsDeleted(removedIds);
    } else {
      // Reactivar la serie y volver a proyectar las semanas faltantes del mes actual
      const reactivated = tasks.map(t => {
        if (isSameSeries(t)) {
          return {
            ...t,
            weeklyRecurrenceStopped: false,
            updatedAtMs: nowMs,
            lastModifiedBy: {
              name: currentPersona.name,
              email: currentPersona.email,
              profile: userProf,
            },
            lastModifiedAt: formatted,
            lastModifiedAction: actionDesc,
            history: [mod, ...(t.history || [])],
          };
        }
        return t;
      });
      const targetPeriod = targetTask.monthPeriod && isValidPeriodString(targetTask.monthPeriod)
        ? targetTask.monthPeriod
        : currentPeriod;
      updatedTasks = renewWeeklyFixedTasksForPeriod(
        reactivated,
        targetPeriod,
        getDeletedTaskIds(),
        { forceRecreate: true, onlySeriesId: targetTask.weeklySeriesId }
      ).updatedTasks;
    }

    setTasks(updatedTasks);
    if (selectedTaskForDetail && isSameSeries(selectedTaskForDetail)) {
      const refreshed = updatedTasks.find(t => t.id === selectedTaskForDetail.id) || null;
      setSelectedTaskForDetail(refreshed);
    }

    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} ${stopRecurrence ? 'detuvo' : 'reactivó'} la repetición semanal de "${targetTask.title}"`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );

    showToast(
      stopRecurrence
        ? `Repetición semanal detenida para "${targetTask.title}". Se retiraron las semanas futuras pendientes.`
        : `Repetición semanal reactivada para "${targetTask.title}". Se agendaron las semanas del mes.`
    );
  };

  const handleUpdateTaskStatus = (taskId: string, newStatus: TaskStatus) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString().slice(0, 10);
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const task = tasks.find(t => t.id === taskId);
    const taskTitle = task ? task.title : taskId;
    const actionDesc = `Cambió estado a "${newStatus}"`;
    const mod = logCloudModification(actionDesc, undefined, taskTitle);

    const updatedTasks = tasks.map(t => {
      if (t.id === taskId) {
        return {
          ...t,
          status: newStatus,
          completedDate: newStatus === 'Completada' ? nowIso : undefined,
          updatedAtMs: nowMs,
          lastModifiedBy: {
            name: currentPersona.name,
            email: currentPersona.email,
            profile: userProf,
          },
          lastModifiedAt: formatted,
          lastModifiedAction: actionDesc,
          history: [mod, ...(t.history || [])],
        };
      }
      return t;
    });

    setTasks(updatedTasks);

    if (selectedTaskForDetail && selectedTaskForDetail.id === taskId) {
      setSelectedTaskForDetail(prev => prev ? {
        ...prev,
        status: newStatus,
        completedDate: newStatus === 'Completada' ? nowIso : undefined,
        updatedAtMs: nowMs,
        lastModifiedBy: {
          name: currentPersona.name,
          email: currentPersona.email,
          profile: userProf,
        },
        lastModifiedAt: formatted,
        lastModifiedAction: actionDesc,
        history: [mod, ...(prev.history || [])],
      } : null);
    }

    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} (${userProf}) actualizó "${taskTitle}" a ${newStatus}`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );
    showToast(`Modificación guardada: ${currentPersona.name} cambió estado a "${newStatus}"`);
  };

  const handleUpdateTaskDetails = (updatedTask: Task, actionDescription: string) => {
    const nowMs = Date.now();
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const mod = logCloudModification(actionDescription, undefined, updatedTask.title);
    const prevTask = tasks.find(t => t.id === updatedTask.id);
    const targetPeriod = updatedTask.monthPeriod && isValidPeriodString(updatedTask.monthPeriod)
      ? updatedTask.monthPeriod
      : currentPeriod;

    // Si es Fija Semanal, asegurar seriesId, weeklyDayOfWeek y número de semana real en el mes
    let normalizedWeeklyFields: Partial<Task> = {};
    if (updatedTask.nature === 'Fija Semanal') {
      const dow = updatedTask.weeklyDayOfWeek !== undefined
        ? updatedTask.weeklyDayOfWeek
        : getDayOfWeekFromDateString(updatedTask.dueDate);
      const seriesId = updatedTask.weeklySeriesId || `wseries-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
      const monthDates = getWeeklyDatesForMonth(targetPeriod, dow);
      const wkIdx = monthDates.indexOf(updatedTask.dueDate);
      normalizedWeeklyFields = {
        weeklySeriesId: seriesId,
        weeklyDayOfWeek: dow,
        weeklyRecurrenceStopped: updatedTask.weeklyRecurrenceStopped ?? false,
        weekNumberInMonth: wkIdx >= 0 ? wkIdx + 1 : (updatedTask.weekNumberInMonth || 1),
      };
    }

    const taskWithAudit: Task = {
      ...updatedTask,
      ...normalizedWeeklyFields,
      updatedAtMs: nowMs,
      lastModifiedBy: {
        name: currentPersona.name,
        email: currentPersona.email,
        profile: userProf,
      },
      lastModifiedAt: formatted,
      lastModifiedAction: actionDescription,
      history: [mod, ...(updatedTask.history || [])],
    };

    let updatedTasks = tasks.map(t => {
      if (t.id === updatedTask.id) return taskWithAudit;
      if (
        taskWithAudit.weeklySeriesId &&
        t.weeklySeriesId === taskWithAudit.weeklySeriesId &&
        t.status !== 'Completada'
      ) {
        return {
          ...t,
          title: taskWithAudit.title,
          area: taskWithAudit.area,
          assignee: taskWithAudit.assignee,
          priority: taskWithAudit.priority,
          notes: taskWithAudit.notes,
          updatedAtMs: nowMs,
          lastModifiedBy: {
            name: currentPersona.name,
            email: currentPersona.email,
            profile: userProf,
          },
          lastModifiedAt: formatted,
          lastModifiedAction: actionDescription,
        };
      }
      return t;
    });

    // Si se convirtió la tarea a "Fija Semanal" o quedó una única instancia semanal activa en el mes,
    // proyectar automáticamente las semanas faltantes del mes para ese día de la semana.
    if (taskWithAudit.nature === 'Fija Semanal' && !taskWithAudit.weeklyRecurrenceStopped) {
      const convertedToWeekly = prevTask?.nature !== 'Fija Semanal';
      const sameSeriesInMonth = updatedTasks.filter(
        t =>
          t.nature === 'Fija Semanal' &&
          (t.monthPeriod || currentPeriod) === targetPeriod &&
          (t.weeklySeriesId === taskWithAudit.weeklySeriesId ||
            (t.area === taskWithAudit.area &&
              (t.assignee || '').trim().toLowerCase() === (taskWithAudit.assignee || '').trim().toLowerCase() &&
              t.title.trim().toLowerCase() === taskWithAudit.title.trim().toLowerCase()))
      );
      if (convertedToWeekly || sameSeriesInMonth.length <= 1) {
        updatedTasks = renewWeeklyFixedTasksForPeriod(
          updatedTasks,
          targetPeriod,
          getDeletedTaskIds(),
          { forceRecreate: true, onlySeriesId: taskWithAudit.weeklySeriesId }
        ).updatedTasks;
      }
    }

    setTasks(updatedTasks);
    setSelectedTaskForDetail(taskWithAudit);

    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} (${userProf}) modificó "${updatedTask.title}"`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );
    showToast(`Tarea modificada por ${currentPersona.name}`);
  };

  const handleDeleteTask = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task && (task.nature || 'Fija Mensual') === 'Fija Mensual') {
      // Si se borra una tarea Fija Mensual, también frenar su repetición desde este mes en adelante para que no vuelva a crearse
      setMonthlyTaskStopped(task.area, task.title, task.monthPeriod || currentPeriod);
    }
    logCloudModification('Retiró tarea de la planilla', undefined, task?.title || taskId);
    const deletedIds: string[] = [taskId];
    const updatedTasks = tasks.filter(t => {
      if (t.id === taskId) return false;
      if (
        task &&
        (task.nature || 'Fija Mensual') === 'Fija Mensual' &&
        (t.nature || 'Fija Mensual') === 'Fija Mensual' &&
        getMonthlyTaskSeriesKey(t.area, t.title) === getMonthlyTaskSeriesKey(task.area, task.title) &&
        (t.monthPeriod || '2026-10') > (task.monthPeriod || currentPeriod) &&
        t.status !== 'Completada'
      ) {
        deletedIds.push(t.id);
        return false;
      }
      return true;
    });
    markTaskIdsDeleted(deletedIds);
    setTasks(updatedTasks);
    if (selectedTaskForDetail && selectedTaskForDetail.id === taskId) {
      setSelectedTaskForDetail(null);
    }
    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} retiró la tarea "${task?.title || taskId}"`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updatedTasks
    );
    showToast('Tarea retirada del archivo en la nube.');
  };

  const handleAddTaskComment = (taskId: string, commentText: string, author: string, mentions?: string[]) => {
    const nowMs = Date.now();
    const formatted = formatModificationTimestamp(new Date(nowMs));
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const task = tasks.find(t => t.id === taskId);
    const taskTitle = task ? task.title : taskId;
    const actionDesc = `Agregó comentario: "${commentText.slice(0, 35)}..."`;
    const mod = logCloudModification(actionDesc, commentText, taskTitle);

    const newComment = {
      id: `comm-${nowMs}`,
      author,
      authorEmail: currentPersona.email,
      authorProfile: userProf,
      text: commentText,
      timestamp: formatted,
    };

    const updatedTasks = tasks.map(t => {
      if (t.id === taskId) {
        const comments = t.comments || [];
        return {
          ...t,
          commentsCount: (t.commentsCount || 0) + 1,
          comments: [...comments, newComment],
          updatedAtMs: nowMs,
          lastModifiedBy: {
            name: currentPersona.name,
            email: currentPersona.email,
            profile: userProf,
          },
          lastModifiedAt: formatted,
          lastModifiedAction: actionDesc,
          history: [mod, ...(t.history || [])],
        };
      }
      return t;
    });

    setTasks(updatedTasks);
    if (selectedTaskForDetail && selectedTaskForDetail.id === taskId) {
      setSelectedTaskForDetail(prev => prev ? {
        ...prev,
        commentsCount: (prev.commentsCount || 0) + 1,
        comments: [...(prev.comments || []), newComment],
        updatedAtMs: nowMs,
        lastModifiedBy: {
          name: currentPersona.name,
          email: currentPersona.email,
          profile: userProf,
        },
        lastModifiedAt: formatted,
        lastModifiedAction: actionDesc,
        history: [mod, ...(prev.history || [])],
      } : null);
    }

    broadcastCloudChange(
      'TASK_MUTATION',
      `${currentPersona.name} comentó en "${taskTitle}"`,
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );

    if (commentText.includes('@') || (mentions && mentions.length > 0)) {
      const isDirected = isDirectedCommunication({
        text: commentText,
        mentions: mentions || [],
      });
      const recipientSummary = isDirected ? getDirectedRecipientsSummary(commentText) : undefined;
      const newMsg: InternalMessage = {
        id: `msg-${Date.now()}`,
        authorName: currentPersona.name,
        authorEmail: currentPersona.email,
        authorRole: currentPersona.role,
        content: commentText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        mentions: mentions || [],
        isDirect: isDirected,
        recipientName: recipientSummary,
        taskId,
        sourceCommentId: newComment.id,
      };
      const updatedMsgs = [newMsg, ...messages];
      setMessages(updatedMsgs);
      broadcastCloudChange(
        'MESSAGE_MUTATION',
        isDirected
          ? `${currentPersona.name} envió un mensaje directo privado a ${recipientSummary}`
          : `${currentPersona.name} mencionó en la tarea "${taskTitle}"`,
        { name: currentPersona.name, profile: userProf, email: currentPersona.email },
        updatedMsgs
      );
    }

    showToast(`Comentario registrado en el archivo compartido`);
  };

  const handleDeleteTaskComment = (taskId: string, commentId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const targetComment = (task.comments || []).find((c) => c.id === commentId);
    if (!targetComment) return;

    // Verificación estricta de permisos: solo autor del comentario o Gerencia General
    if (!canPersonaDeleteComment(targetComment, currentPersona)) {
      return;
    }

    const nowMs = Math.max(Date.now(), (task.updatedAtMs || 0) + 1);
    const userProf = currentPersona.profileType || determineProfileFromEmail(currentPersona.email);
    const normTargetText = (targetComment.text || '').trim();
    const normTargetAuthor = normalizeMentionStr(targetComment.author);
    const normTargetEmail = normalizeMentionStr(targetComment.authorEmail);

    const isMatchingHistoryEntry = (h: TaskModification): boolean => {
      if (!h) return false;
      const isCommentAction = (h.actionDescription || '').includes('Agregó comentario');
      if (!isCommentAction) return false;
      if (h.details && h.details.trim() === normTargetText) return true;
      if (h.formattedDate && h.formattedDate === targetComment.timestamp) return true;
      return false;
    };

    const updatedTasks = tasks.map((t) => {
      if (t.id !== taskId) return t;
      const nextComments = (t.comments || []).filter((c) => c.id !== commentId);
      const nextHistory = (t.history || []).filter((h) => !isMatchingHistoryEntry(h));

      const wasLastModThisComment =
        Boolean(t.lastModifiedAction && t.lastModifiedAction.includes('Agregó comentario')) &&
        (t.lastModifiedAt === targetComment.timestamp ||
          (normTargetText.length > 0 &&
            (t.lastModifiedAction || '').includes(normTargetText.slice(0, 25))));

      let nextLastModifiedBy = t.lastModifiedBy;
      let nextLastModifiedAt = t.lastModifiedAt;
      let nextLastModifiedAction = t.lastModifiedAction;

      if (wasLastModThisComment) {
        const prevMod = nextHistory[0];
        if (prevMod) {
          nextLastModifiedBy = {
            name: prevMod.userName,
            email: prevMod.userEmail,
            profile: prevMod.userProfile,
          };
          nextLastModifiedAt = prevMod.formattedDate;
          nextLastModifiedAction = prevMod.actionDescription;
        } else {
          nextLastModifiedBy = undefined;
          nextLastModifiedAt = undefined;
          nextLastModifiedAction = undefined;
        }
      }

      return {
        ...t,
        comments: nextComments,
        commentsCount: nextComments.length,
        history: nextHistory,
        lastModifiedBy: nextLastModifiedBy,
        lastModifiedAt: nextLastModifiedAt,
        lastModifiedAction: nextLastModifiedAction,
        updatedAtMs: nowMs,
      };
    });

    const updatedTargetTask = updatedTasks.find((t) => t.id === taskId) || null;
    setTasks(updatedTasks);
    if (selectedTaskForDetail && selectedTaskForDetail.id === taskId && updatedTargetTask) {
      setSelectedTaskForDetail(updatedTargetTask);
    }

    // Limpiar también cualquier registro del comentario en el log global de modificaciones (síncrono antes del push a la nube)
    const cleanedCloudMods = cloudModifications.filter((m) => !isMatchingHistoryEntry(m));
    try {
      localStorage.setItem('invict_cloud_modifications', JSON.stringify(cleanedCloudMods));
    } catch {
      // ignore
    }
    setCloudModifications(cleanedCloudMods);

    // Sincronizar eliminación de manera completamente silenciosa (sin notificación a otros usuarios)
    broadcastCloudChange(
      'TASK_MUTATION',
      '__SILENT_SYNC__',
      { name: currentPersona.name, profile: userProf, email: currentPersona.email },
      updatedTasks
    );

    // Si el comentario generó un mensaje espejo en el Feed (por menciones @), eliminarlo y marcarlo como borrado
    const matchingFeedMsgs = messages.filter((m) => {
      if (m.sourceCommentId && m.sourceCommentId === commentId) return true;
      if (m.taskId === taskId && (m.content || '').trim() === normTargetText) {
        const mEmail = normalizeMentionStr(m.authorEmail);
        const mName = normalizeMentionStr(m.authorName);
        if (normTargetEmail && mEmail && mEmail === normTargetEmail) return true;
        if (normTargetAuthor && mName && mName === normTargetAuthor) return true;
      }
      return false;
    });

    if (matchingFeedMsgs.length > 0) {
      const removedMsgIds = matchingFeedMsgs.map((m) => m.id);
      markRecordIdsDeleted(removedMsgIds);
      const removedSet = new Set(removedMsgIds);
      const updatedMsgs = messages.filter((m) => !removedSet.has(m.id));
      setMessages(updatedMsgs);
      broadcastCloudChange(
        'MESSAGE_MUTATION',
        '__SILENT_SYNC__',
        { name: currentPersona.name, profile: userProf, email: currentPersona.email },
        updatedMsgs
      );
    }

    showToast('Comentario eliminado sin dejar rastro.');
  };

  // Expenses handlers
  const handleAddExpense = (newExpData: Omit<Expense, 'id'>) => {
    const newExp: Expense = {
      ...newExpData,
      id: `exp-${Date.now()}`,
    };
    const updated = [newExp, ...expenses];
    setExpenses(updated);
    broadcastCloudChange(
      'EXPENSE_MUTATION',
      `${currentPersona.name} cargó un gasto operativo: $${newExp.amount}`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updated
    );
    showToast('Gasto operativo registrado en la nube.');
  };

  const handleUpdatePaymentStatus = (id: string, status: 'Pagado' | 'Pendiente' | 'En Revisión') => {
    const updated = expenses.map(e => e.id === id ? { ...e, paymentStatus: status } : e);
    setExpenses(updated);
    broadcastCloudChange(
      'EXPENSE_MUTATION',
      `${currentPersona.name} cambió estado de gasto a: ${status}`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updated
    );
    showToast(`Estado de pago actualizado a: ${status}`);
  };

  const handleUpdateExpense = (updatedExp: Expense) => {
    setExpenses(prev => {
      const updated = prev.map(e => e.id === updatedExp.id ? updatedExp : e);
      return updated;
    });
    broadcastCloudChange(
      'EXPENSE_MUTATION',
      `${currentPersona.name} actualizó comprobante de ${updatedExp.provider}`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      expenses.map(e => e.id === updatedExp.id ? updatedExp : e)
    );
  };

  const handleDeleteExpense = (id: string) => {
    const exp = expenses.find(e => e.id === id);
    const updated = expenses.filter(e => e.id !== id);
    setExpenses(updated);
    broadcastCloudChange(
      'EXPENSE_MUTATION',
      `${currentPersona.name} retiró un comprobante: ${exp?.provider || id}`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updated
    );
    showToast('Comprobante eliminado de la planilla.');
  };

  const handleBatchUpdateExpenses = (newExpenses: Expense[]) => {
    setExpenses(newExpenses);
    broadcastCloudChange(
      'EXPENSE_MUTATION',
      `${currentPersona.name} actualizó la planilla de gastos y costos`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      newExpenses
    );
    showToast('Planilla de gastos y costos guardada en la nube.');
  };

  // Messages / Feed handlers
  const handleSendMessage = (
    content: string,
    mentions: string[],
    taskId?: string,
    directMeta?: { isDirect: boolean; recipientEmail?: string; recipientName?: string }
  ) => {
    const isDirect =
      directMeta?.isDirect ??
      isDirectedCommunication({
        text: content,
        mentions,
      });

    const targetPersona = mentions.length === 1
      ? personas.find(p => p.email.toLowerCase() === mentions[0].toLowerCase())
      : undefined;

    const recipientName =
      directMeta?.recipientName ||
      targetPersona?.name ||
      (isDirect ? getDirectedRecipientsSummary(content) : undefined);

    const newMsg: InternalMessage = {
      id: `msg-${Date.now()}`,
      authorName: currentPersona.name,
      authorEmail: currentPersona.email,
      authorRole: currentPersona.role,
      content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      mentions,
      isDirect,
      recipientEmail: directMeta?.recipientEmail || (isDirect && mentions.length === 1 ? mentions[0] : undefined),
      recipientName,
      taskId,
    };
    const updated = [newMsg, ...messages.filter(m => !isOldOrTestMessage(m))];
    setMessages(updated);
    const summary = isDirect && newMsg.recipientName
      ? `${currentPersona.name} envió un mensaje directo privado a ${newMsg.recipientName}`
      : `${currentPersona.name} publicó un mensaje en el feed interno`;
    broadcastCloudChange(
      'MESSAGE_MUTATION',
      summary,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updated
    );
  };

  const handleDeleteMessage = (messageId: string) => {
    const updated = messages.filter(m => m.id !== messageId);
    setMessages(updated);
    localStorage.setItem('invict_messages', JSON.stringify(updated));
    broadcastCloudChange(
      'MESSAGE_MUTATION',
      `${currentPersona.name} eliminó un mensaje del feed interno`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updated
    );
    showToast('Mensaje eliminado del feed.');
  };

  const handleClearOldFeedMessages = () => {
    if (!window.confirm('¿Deseas purgar todas las comunicaciones y chats de prueba antiguos del Feed?')) return;
    const updated = messages.filter(m => !isOldOrTestMessage(m));
    setMessages(updated);
    localStorage.setItem('invict_messages', JSON.stringify(updated));
    broadcastCloudChange(
      'MESSAGE_MUTATION',
      `${currentPersona.name} depuró los chats antiguos y de prueba del feed`,
      { name: currentPersona.name, profile: currentPersona.profileType, email: currentPersona.email },
      updated
    );
    showToast('Feed depurado: se eliminaron los chats antiguos y de prueba.');
  };

  // Direct Header Export triggers
  const handleExportCurrentPeriodCSV = () => {
    const periodTasks = visibleTasks.filter(t => isTaskInPeriod(t, currentPeriod));
    exportTasksToCSV(periodTasks, `INVICT_Tareas_${currentPeriod}.csv`);
    showToast(`Planilla CSV de ${formatPeriodName(currentPeriod)} exportada.`);
  };

  const handleExportCurrentPeriodPDF = () => {
    const periodTasks = visibleTasks.filter(t => isTaskInPeriod(t, currentPeriod));
    exportTasksToPDF(periodTasks, `INVICT_Tareas_${currentPeriod}.pdf`);
    showToast(`Informe PDF de ${formatPeriodName(currentPeriod)} con marca de agua generado.`);
  };

  const isCurrentUserGerencia = Boolean(
    currentPersona && (currentPersona.department === 'GERENCIA' || currentPersona.profileType === 'GERENTE')
  );
  const isCurrentUserSubGerencia = Boolean(
    currentPersona &&
      (currentPersona.department === 'SUB_GERENCIA' ||
        currentPersona.profileType === 'SUB_GERENTE' ||
        (currentPersona.role || '').toLowerCase().includes('sub geren') ||
        (currentPersona.role || '').toLowerCase().includes('subgeren') ||
        (currentPersona.role || '').toLowerCase().includes('vicepresid'))
  );
  const isCurrentUserExecutive = isCurrentUserGerencia || isCurrentUserSubGerencia;

  // Aislamiento estricto de tareas, gastos, personal y actividad de Gerencia General (Yamila y Domingo) para los demás usuarios
  const isGerenciaTextMatch = (val?: string): boolean => {
    if (!val) return false;
    const lower = val.toLowerCase();
    return (
      lower.includes('gerencia general') ||
      lower.includes('dirección general') ||
      lower.includes('direccion general') ||
      lower.includes('yamila') ||
      lower.includes('domingo')
    );
  };

  const visiblePersonas = useMemo(() => {
    if (isCurrentUserGerencia) return personas;
    return personas.filter(p => p.department !== 'GERENCIA' && p.profileType !== 'GERENTE');
  }, [personas, isCurrentUserGerencia]);

  const visibleTasks = useMemo(() => {
    if (isCurrentUserGerencia) return tasks;
    const gerenciaEmails = new Set(
      personas
        .filter(p => p.department === 'GERENCIA' || p.profileType === 'GERENTE')
        .map(p => p.email.toLowerCase())
    );
    return tasks.filter(t => {
      if (t.area === 'GERENCIA') return false;
      if (t.assigneeEmail && gerenciaEmails.has(t.assigneeEmail.toLowerCase())) return false;
      if (isGerenciaTextMatch(t.assignee)) return false;
      return true;
    });
  }, [tasks, personas, isCurrentUserGerencia]);

  const visibleExpenses = useMemo(() => {
    if (isCurrentUserGerencia) return expenses;
    const commonCategories: Expense['category'][] = [
      'Compras de Insumos',
      'Viáticos Operativos',
      'Servicios de Oficina',
      'Mantenimiento / Ploteo',
      'Movilidad y Combustible',
      'Indumentaria / Uniformes',
    ];
    return expenses.filter(e => {
      if (!commonCategories.includes(e.category)) return false;
      if (isGerenciaTextMatch(e.responsible)) return false;
      return true;
    });
  }, [expenses, isCurrentUserGerencia]);

  const visibleModifications = useMemo(() => {
    if (isCurrentUserGerencia) return cloudModifications;
    return cloudModifications.filter(
      m => m.userProfile !== 'GERENTE' && !isGerenciaTextMatch(m.userName) && !isGerenciaTextMatch(m.actionDescription)
    );
  }, [cloudModifications, isCurrentUserGerencia]);

  const visibleMessages = useMemo(() => {
    const gerenciaTaskIds = new Set(tasks.filter(t => t.area === 'GERENCIA' || isGerenciaTextMatch(t.assignee)).map(t => t.id));

    return messages.filter(m => {
      // 1. Descartar mensajes de prueba antiguos
      if (isOldOrTestMessage(m)) return false;

      // 2. Regla estricta de Privacidad de Mensajes Dirigidos (@):
      // Si el mensaje está dirigido a una o más personas/puestos específicos (y no contiene @todos),
      // SOLO el autor del mensaje y la(s) persona(s)/puesto(s) mencionada(s) pueden visualizarlo y responderlo.
      const isDirected = isDirectedCommunication({
        text: m.content,
        mentions: m.mentions,
        isDirect: m.isDirect,
        recipientEmail: m.recipientEmail,
        recipientName: m.recipientName,
      });

      if (isDirected) {
        return canPersonaViewMessage(m, currentPersona, personas);
      }

      // 3. Aislamiento de tareas exclusivas de gerencia para mensajes generales (sin destinatario específico)
      if (!isCurrentUserGerencia && m.taskId && gerenciaTaskIds.has(m.taskId)) return false;

      return true;
    });
  }, [messages, tasks, currentPersona, personas, isCurrentUserGerencia]);

  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);
  const [dismissedMentionIds, setDismissedMentionIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('invict_dismissed_mentions');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const myDirectMentions = useMemo(() => {
    return visibleMessages.filter((m) => {
      if (isPersonaMessageAuthor(currentPersona, m.authorName, m.authorEmail)) return false;
      if (isBroadcastToAll(m.content)) return true;
      return isPersonaMentioned(
        currentPersona,
        {
          text: m.content,
          mentions: m.mentions,
          recipientEmail: m.recipientEmail,
          recipientName: m.recipientName,
        },
        personas
      );
    });
  }, [visibleMessages, currentPersona, personas]);

  const unreadDirectMentions = useMemo(
    () => myDirectMentions.filter((m) => !dismissedMentionIds.includes(m.id)),
    [myDirectMentions, dismissedMentionIds]
  );

  const handleDismissMention = (msgId: string) => {
    const next = Array.from(new Set([...dismissedMentionIds, msgId]));
    setDismissedMentionIds(next);
    try {
      localStorage.setItem('invict_dismissed_mentions', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleNavigateToMentionMessage = (msgId: string, taskId?: string) => {
    handleDismissMention(msgId);
    setFocusedMessageId(msgId);
    setActiveTab('feed');
  };

  // Counters synchronized with the selected Period and Area/Puesto in view
  const urgentTasksCount = visibleTasks.filter(t => {
    if (t.status === 'Completada') return false;
    if (!isTaskInPeriod(t, currentPeriod)) return false;
    if (selectedArea && selectedArea !== 'TODOS' && t.area !== selectedArea) return false;
    return t.priority === 'Urgente';
  }).length;

  const unreadMentionsCount = unreadDirectMentions.length;

  // Garantizar que ningún puesto que no sea Gerencia acceda al Dashboard Gerencial, Estadísticas, Planillas Gerenciales ni al filtro GERENCIA
  useEffect(() => {
    if (!isCurrentUserGerencia && (activeTab === 'dashboard' || activeTab === 'statistics' || activeTab === 'expenses')) {
      setActiveTab('tasks');
    }
    if (!isCurrentUserExecutive && activeTab === 'rate_matrix') {
      setActiveTab('tasks');
    }
    if (!isCurrentUserGerencia && selectedArea === 'GERENCIA') {
      setSelectedArea(isCurrentUserSubGerencia ? 'SUB_GERENCIA' : 'OPERACIONES');
    }
  }, [isCurrentUserGerencia, isCurrentUserSubGerencia, isCurrentUserExecutive, activeTab, selectedArea]);

  // Interfaz de inicio de sesión obligatoria
  if (!authSession) {
    return (
      <LoginScreen
        onLoginSuccess={handleLoginSuccess}
        availablePersonas={personas}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 flex flex-col justify-between selection:bg-[#BE2629] selection:text-white relative">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#141b2a] border border-[#2a374f] text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-2 text-sm font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <Header
        currentPersona={currentPersona}
        allPersonas={personas}
        onSelectPersona={(p) => {
          setCurrentPersona(p);
          setSelectedArea((p.department as AreaType) || 'TODOS');
          const pIsGerencia = p.department === 'GERENCIA' || p.profileType === 'GERENTE';
          const pIsSubGerencia =
            p.department === 'SUB_GERENCIA' ||
            p.profileType === 'SUB_GERENTE' ||
            (p.role || '').toLowerCase().includes('sub geren') ||
            (p.role || '').toLowerCase().includes('vicepresid');
          if (!pIsGerencia && (activeTab === 'dashboard' || activeTab === 'statistics' || activeTab === 'expenses')) {
            setActiveTab('tasks');
          }
          if (!(pIsGerencia || pIsSubGerencia) && activeTab === 'rate_matrix') {
            setActiveTab('tasks');
          }
          storeSession({ user: p, token: 'invict-token', loginTime: new Date().toISOString() });
          showToast(`Perfil cambiado a ${p.name} (${p.profileType || p.department})`);
        }}
        tasks={visibleTasks}
        messages={visibleMessages}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        currentPeriod={currentPeriod}
        onPeriodChange={handlePeriodChange}
        onOpenNewTaskModal={() => setIsNewTaskModalOpen(true)}
        onOpenNewExpenseModal={() => setIsNewExpenseModalOpen(true)}
        onNavigateToFeed={() => setActiveTab('feed')}
        onNavigateToReports={() => setActiveTab('reports')}
        onSelectTask={(task) => setSelectedTaskForDetail(task)}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        onOpenProfileModal={() => {
          if (currentPersona.department === 'GERENCIA' || currentPersona.profileType === 'GERENTE') {
            setIsProfileModalOpen(true);
          } else {
            showToast('Acceso Bloqueado: Solo Gerencia General puede conmutar de puesto.');
          }
        }}
        onOpenNotificationModal={() => setIsNotificationModalOpen(true)}
        onOpenPersonnelModal={() => setIsPersonnelModalOpen(true)}
        onOpenEmailAlertsModal={() => setIsEmailAlertsModalOpen(true)}
        onOpenPwaModal={() => setIsDesktopPwaModalOpen(true)}
        onLogout={handleLogout}
        onExportPeriodCSV={handleExportCurrentPeriodCSV}
        onExportPeriodPDF={handleExportCurrentPeriodPDF}
        totalEmailAlertsCount={emailLogs.length}
        onSelectMentionMessage={handleNavigateToMentionMessage}
        contractAlerts={contractAlerts}
        selectedArea={selectedArea}
      />

      {/* Body Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onTabChange={(tab) => {
            if ((tab === 'dashboard' || tab === 'statistics' || tab === 'expenses') && !isCurrentUserGerencia) {
              showToast('Acceso Restringido: Este panel es de uso exclusivo para Gerencia General.');
              setActiveTab('tasks');
              return;
            }
            if (tab === 'rate_matrix' && !isCurrentUserExecutive) {
              showToast('Acceso Restringido: Matriz y Aumentos es exclusivo para Gerencia y Subgerencia.');
              setActiveTab('tasks');
              return;
            }
            setActiveTab(tab);
          }}
          selectedArea={selectedArea}
          onAreaChange={setSelectedArea}
          urgentTasksCount={urgentTasksCount}
          unreadMentionsCount={unreadMentionsCount}
          currentPersona={currentPersona}
          onOpenProfileModal={() => {
            if (isCurrentUserGerencia) {
              setIsProfileModalOpen(true);
            } else {
              showToast('Acceso Bloqueado: Solo Gerencia General puede supervisar otros puestos.');
            }
          }}
          onOpenPersonnelModal={() => setIsPersonnelModalOpen(true)}
          onOpenPwaModal={() => setIsDesktopPwaModalOpen(true)}
          onLogout={handleLogout}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-6 pb-24 md:pb-6 bg-[#090b0f] flex flex-col justify-between">
          <div className="max-w-7xl mx-auto w-full space-y-6">
            {/* Banner de Notificación de Mención (@) con acceso directo al mensaje */}
            {unreadDirectMentions.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#23121a] via-[#1c1629] to-[#131d2e] border border-[#BE2629]/70 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-[#BE2629]/20 border border-[#BE2629]/50 text-[#ff6b6e] shrink-0">
                    <AtSign className="w-4 h-4 animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-white uppercase tracking-wide">
                        Nueva Mención para ti ({unreadDirectMentions.length})
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/40 text-cyan-300 border border-cyan-800/50">
                        De: {unreadDirectMentions[0].authorName} · {unreadDirectMentions[0].timestamp}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 truncate mt-0.5">
                      "{unreadDirectMentions[0].content}"
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() =>
                      handleNavigateToMentionMessage(
                        unreadDirectMentions[0].id,
                        unreadDirectMentions[0].taskId
                      )
                    }
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#BE2629] hover:bg-[#d32f32] text-white text-xs font-bold shadow transition-all cursor-pointer active:scale-95"
                  >
                    <span>Ver Mensaje donde te mencionaron</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDismissMention(unreadDirectMentions[0].id)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#161c28] hover:bg-[#222b3d] text-slate-300 hover:text-white text-xs font-semibold border border-[#2a354b] transition-colors cursor-pointer"
                  >
                    Leído
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'dashboard' && isCurrentUserGerencia ? (
              <DashboardView
                tasks={visibleTasks}
                expenses={expenses}
                selectedArea={selectedArea}
                onAreaChange={setSelectedArea}
                onNavigateToTasks={() => setActiveTab('tasks')}
                onNavigateToReports={() => setActiveTab('reports')}
                onNavigateToExpenses={() => setActiveTab('expenses')}
                onNavigateToCalendar={() => setActiveTab('calendar')}
                onSelectTask={(task) => setSelectedTaskForDetail(task)}
                onOpenExportModal={() => setIsExportModalOpen(true)}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                onResetFixedTasks={isCurrentUserGerencia ? handleResetFixedTasks : undefined}
                onClearMonth={isCurrentUserGerencia ? handleClearMonth : undefined}
                onExportPeriod={handleExportCurrentPeriodCSV}
                isReadOnly={false}
                isSubGerencia={false}
              />
            ) : activeTab === 'dashboard' && !isCurrentUserGerencia ? (
              <div className="p-8 rounded-3xl bg-[#121622] border border-amber-600/60 text-center max-w-xl mx-auto my-12 shadow-2xl space-y-4 animate-in fade-in">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/40">
                  <Lock className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-black text-white">Acceso Restringido a Gerencia General</h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  El <strong>Dashboard Gerencial</strong> contiene métricas globales, auditoría de cuellos de botella y balances ejecutivos reservados exclusivamente para Gerencia General.
                </p>
                <button
                  onClick={() => setActiveTab('tasks')}
                  className="px-4 py-2 rounded-xl bg-[#BE2629] hover:bg-[#a52023] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Ir a Matriz de Tareas de Oficina
                </button>
              </div>
            ) : null}

            {activeTab === 'statistics' && isCurrentUserGerencia ? (
              <GerencialMetricsAndStatisticsView
                tasks={visibleTasks}
                expenses={expenses}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                currentPersona={currentPersona}
                allPersonas={personas}
                isGerencia={isCurrentUserGerencia}
                isSubGerencia={false}
                onNavigateToTasks={() => setActiveTab('tasks')}
                onNavigateToDashboard={() => setActiveTab('dashboard')}
              />
            ) : activeTab === 'statistics' && !isCurrentUserGerencia ? (
              <div className="p-8 rounded-3xl bg-[#121622] border border-amber-600/60 text-center max-w-xl mx-auto my-12 shadow-2xl space-y-4 animate-in fade-in">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/40">
                  <Lock className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-black text-white">Acceso Restringido a Gerencia General</h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  El panel de <strong>Métricas y Estadísticas Corporativas con Fórmulas de las Condiciones</strong> contiene análisis directivo y gráficos de alta dirección reservados exclusivamente para Dirección General.
                </p>
                <button
                  onClick={() => setActiveTab('tasks')}
                  className="px-4 py-2 rounded-xl bg-[#BE2629] hover:bg-[#a52023] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Ir a Matriz de Tareas de Oficina
                </button>
              </div>
            ) : null}

            {activeTab === 'tasks' && (
              <TasksMatrixView
                tasks={visibleTasks}
                selectedArea={selectedArea}
                onAreaChange={setSelectedArea}
                onSelectTask={(task) => setSelectedTaskForDetail(task)}
                onUpdateTaskStatus={handleUpdateTaskStatus}
                onOpenNewTaskModal={() => setIsNewTaskModalOpen(true)}
                onAddMultipleTasks={handleAddMultipleTasks}
                onDeleteTask={handleDeleteTask}
                globalSearchTerm={searchTerm}
                currentPersona={currentPersona}
                allPersonas={visiblePersonas}
                lastModification={visibleModifications[0] || null}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                onResetFixedTasks={isCurrentUserGerencia ? handleResetFixedTasks : undefined}
                onRenewWeeklyNextMonth={isCurrentUserGerencia ? handleRenewWeeklyNextMonth : undefined}
                onToggleWeeklyRecurrence={handleToggleWeeklyRecurrence}
                onToggleMonthlyRecurrence={handleToggleMonthlyRecurrence}
                onClearMonth={isCurrentUserGerencia ? handleClearMonth : undefined}
                onExportPeriod={handleExportCurrentPeriodCSV}
                onOpenAdminSheets={() => setActiveTab('admin_sheets')}
              />
            )}

            {activeTab === 'admin_sheets' && (
              <AdminInformativeSheetsView
                currentPersona={currentPersona}
                onNotify={showToast}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
              />
            )}

            {activeTab === 'reports' && (
              <ExecutiveReportsView
                tasks={visibleTasks}
                expenses={visibleExpenses}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                currentUser={currentPersona}
                allPersonas={visiblePersonas}
                onSelectTask={(task) => setSelectedTaskForDetail(task)}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarView
                tasks={visibleTasks}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                selectedArea={selectedArea}
                onAreaChange={setSelectedArea}
                onSelectTask={(task) => setSelectedTaskForDetail(task)}
                onOpenNewTaskModal={(date) => {
                  setIsNewTaskModalOpen(true);
                }}
                onUpdateTaskStatus={handleUpdateTaskStatus}
                currentPersona={currentPersona}
                googleUser={googleUser}
                isGoogleLoading={isGoogleLoading}
                onSignInGoogle={handleSignInGoogle}
                onSignOutGoogle={handleSignOutGoogle}
                googleEvents={googleEvents}
                onRefreshGoogleEvents={() => loadGoogleCalendarEvents(currentPeriod)}
                onRequestSyncTaskToGoogle={handleRequestSyncTaskToGoogle}
                onRequestSyncAllPeriodTasks={handleRequestSyncAllPeriodTasks}
              />
            )}

            {activeTab === 'expenses' && (
              <ExpensesView
                expenses={visibleExpenses}
                onOpenNewExpenseModal={() => setIsNewExpenseModalOpen(true)}
                onUpdatePaymentStatus={handleUpdatePaymentStatus}
                onUpdateExpense={handleUpdateExpense}
                onDeleteExpense={handleDeleteExpense}
                onBatchUpdateExpenses={handleBatchUpdateExpenses}
                onAddExpense={handleAddExpense}
                currentPersona={currentPersona}
                onNavigateToDashboard={() => setActiveTab('dashboard')}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                onNotify={showToast}
              />
            )}

            {activeTab === 'rate_matrix' && (
              <RateIncreaseMatrixView
                currentPersona={currentPersona}
                onNotify={showToast}
              />
            )}

            {activeTab === 'feed' && (
              <InvictFeedView
                messages={visibleMessages}
                currentPersona={currentPersona}
                allPersonas={visiblePersonas}
                onSendMessage={handleSendMessage}
                onDeleteMessage={handleDeleteMessage}
                onClearOldMessages={handleClearOldFeedMessages}
                tasks={visibleTasks}
                onRefreshEmailLogs={refreshEmailLogs}
                onOpenEmailAlertsModal={() => setIsEmailAlertsModalOpen(true)}
                focusedMessageId={focusedMessageId}
                onClearFocusedMessage={() => setFocusedMessageId(null)}
                onSelectTask={(task) => setSelectedTaskForDetail(task)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Footer Watermark */}
      <FooterWatermark onOpenPwaModal={() => setIsDesktopPwaModalOpen(true)} />

      {/* Modals & Drawers */}
      <PersonnelManagementModal
        isOpen={isPersonnelModalOpen}
        onClose={() => setIsPersonnelModalOpen(false)}
        personas={personas}
        currentUser={currentPersona}
        onUpdatePersona={handleUpdatePersona}
        onAddPersona={handleAddPersona}
        onDeletePersona={handleDeletePersona}
        tasks={tasks}
        onReassignTasksToPersona={handleReassignTasksToPersona}
        onNotify={showToast}
      />

      <EmailAlertsDrawer
        isOpen={isEmailAlertsModalOpen}
        onClose={() => setIsEmailAlertsModalOpen(false)}
        emailLogs={emailLogs}
        onRefreshLogs={refreshEmailLogs}
        onNotify={showToast}
      />

      <ExportReportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        tasks={visibleTasks}
        expenses={visibleExpenses}
        currentPeriod={currentPeriod}
        allPersonas={visiblePersonas}
        currentUser={currentPersona}
      />

      <ProfileSwitcherModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        personas={personas}
        currentPersona={currentPersona}
        onSelectPersona={(p) => {
          setCurrentPersona(p);
          const pIsGerencia = p.department === 'GERENCIA' || p.profileType === 'GERENTE';
          const pIsSubGerencia = p.department === 'SUB_GERENCIA' || p.profileType === 'SUB_GERENTE';
          const pIsExecutive = pIsGerencia || pIsSubGerencia;
          if (!pIsGerencia && (activeTab === 'dashboard' || activeTab === 'statistics' || activeTab === 'expenses')) {
            setActiveTab('tasks');
          }
          if (!pIsExecutive && activeTab === 'rate_matrix') {
            setActiveTab('tasks');
          }
          if (!pIsGerencia && selectedArea === 'GERENCIA') {
            setSelectedArea(pIsSubGerencia ? 'SUB_GERENCIA' : (p.department as AreaType) || 'OPERACIONES');
          }
        }}
        onOpenPersonnelModal={() => {
          setIsProfileModalOpen(false);
          setIsPersonnelModalOpen(true);
        }}
      />

      <NotificationSettingsModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        onNotify={showToast}
      />

      <TaskDetailModal
        isOpen={!!selectedTaskForDetail}
        onClose={() => setSelectedTaskForDetail(null)}
        task={selectedTaskForDetail}
        onUpdateStatus={handleUpdateTaskStatus}
        onUpdateTaskDetails={handleUpdateTaskDetails}
        onAddComment={handleAddTaskComment}
        onDeleteComment={handleDeleteTaskComment}
        currentPersona={currentPersona}
        allPersonas={visiblePersonas}
        onRefreshEmailLogs={refreshEmailLogs}
        onToggleWeeklyRecurrence={handleToggleWeeklyRecurrence}
        onToggleMonthlyRecurrence={handleToggleMonthlyRecurrence}
        onDeleteTask={handleDeleteTask}
      />

      <NewTaskModal
        isOpen={isNewTaskModalOpen}
        onClose={() => setIsNewTaskModalOpen(false)}
        onAddTask={handleAddTask}
        onAddMultipleTasks={handleAddMultipleTasks}
        currentPeriod={currentPeriod}
        defaultArea={selectedArea}
        personas={visiblePersonas}
        currentUser={currentPersona}
      />

      {/* Google Calendar Mandatory User Confirmation Modal for Mutations */}
      <GoogleCalendarConfirmModal
        isOpen={calendarConfirmModal.isOpen}
        onClose={() => setCalendarConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={calendarConfirmModal.onConfirm}
        title={calendarConfirmModal.title}
        actionDescription={calendarConfirmModal.actionDescription}
        itemCount={calendarConfirmModal.itemCount}
        itemsList={calendarConfirmModal.itemsList}
        dateInfo={calendarConfirmModal.dateInfo}
        isDestructive={calendarConfirmModal.isDestructive}
        userEmail={calendarConfirmModal.userEmail}
      />

      {/* Google Calendar Batch Sync Modal */}
      <GoogleCalendarSyncModal
        isOpen={isCalendarSyncModalOpen}
        onClose={() => setIsCalendarSyncModalOpen(false)}
        tasks={visibleTasks}
        currentPeriod={currentPeriod}
        googleUser={googleUser}
        isGoogleLoading={isGoogleLoading}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onConfirmSyncTasks={handleRequestSyncAllPeriodTasks}
        googleEvents={googleEvents}
        onRefreshGoogleEvents={() => loadGoogleCalendarEvents(currentPeriod)}
      />

      {/* Desktop PWA Installation Modal */}
      <DesktopPwaInstallModal
        isOpen={isDesktopPwaModalOpen}
        onClose={() => setIsDesktopPwaModalOpen(false)}
        onNotify={showToast}
      />

      {/* BONO - Floating AI Assistant */}
      <BonoChatAssistant
        currentUser={currentPersona}
        tasks={visibleTasks}
        onNavigateTab={(tab) => setActiveTab(tab as any)}
        onOpenPwaModal={() => setIsDesktopPwaModalOpen(true)}
        onOpenNewTaskModal={() => setIsNewTaskModalOpen(true)}
        onOpenNewExpenseModal={() => setIsNewExpenseModalOpen(true)}
      />

      {/* Mobile Navigation Bar (Fixed for Smartphones) */}
      <MobileNavBar
        activeTab={activeTab}
        onTabChange={(tab) => {
          if ((tab === 'dashboard' || tab === 'statistics' || tab === 'expenses') && !isCurrentUserGerencia) {
            showToast('Acceso Restringido: Este panel es exclusivo de Gerencia General.');
            setActiveTab('tasks');
            return;
          }
          if (tab === 'rate_matrix' && !isCurrentUserExecutive) {
            showToast('Acceso Restringido: Matriz y Aumentos es exclusivo de Gerencia y Subgerencia.');
            setActiveTab('tasks');
            return;
          }
          setActiveTab(tab);
        }}
        selectedArea={selectedArea}
        onAreaChange={setSelectedArea}
        urgentTasksCount={urgentTasksCount}
        unreadMentionsCount={unreadMentionsCount}
        currentPersona={currentPersona}
        onOpenProfileModal={() => {
          if (isCurrentUserGerencia) {
            setIsProfileModalOpen(true);
          } else {
            showToast('Acceso Bloqueado: Solo Gerencia General puede supervisar otros puestos.');
          }
        }}
        onOpenPersonnelModal={() => setIsPersonnelModalOpen(true)}
        onOpenPwaModal={() => setIsDesktopPwaModalOpen(true)}
        onLogout={handleLogout}
      />
    </div>
  );
}
