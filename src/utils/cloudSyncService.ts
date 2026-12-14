import { UserPersona, UserProfileType } from '../types';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseClient';
import { mergeManagerialMonthData } from '../data/managerialSheetsData';

// Corporate Default Passwords per Profile
export const DEFAULT_PROFILE_PASSWORDS: Record<UserProfileType, string> = {
  GERENTE: 'Gerencia2026!',
  SUB_GERENTE: 'Subgerencia2026!',
  operaciones: 'Operaciones2026!',
  'recursos humanos': 'Rrhh2026!',
  'administración': 'Admin2026!',
  auxiliar: 'Auxiliar2026!',
  'selección': 'Seleccion2026!',
  'supervisión': 'Supervision2026!',
};

const STORAGE_KEY_PASSWORDS = 'invict_corporate_passwords';
const STORAGE_KEY_CUSTOM_POSTS = 'invict_custom_posts';
const STORAGE_KEY_DELETED_POSTS = 'invict_deleted_post_ids';
const STORAGE_KEY_DELETED_TASKS = 'invict_deleted_task_ids';
const STORAGE_KEY_DELETED_RECORDS = 'invict_deleted_record_ids';
const STORAGE_KEY_PENDING_PUSH = 'invict_has_pending_push';
const STORAGE_KEY_PENDING_TYPE = 'invict_pending_push_type';

export function getDeletedTaskIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_TASKS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markTaskIdsDeleted(taskIds: string[]): void {
  if (typeof window === 'undefined' || !taskIds || taskIds.length === 0) return;
  try {
    const current = getDeletedTaskIds();
    const merged = Array.from(new Set([...taskIds, ...current])).slice(0, 1000);
    localStorage.setItem(STORAGE_KEY_DELETED_TASKS, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

export function getDeletedRecordIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_RECORDS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markRecordIdsDeleted(recordIds: string[]): void {
  if (typeof window === 'undefined' || !recordIds || recordIds.length === 0) return;
  try {
    const current = getDeletedRecordIds();
    const merged = Array.from(new Set([...recordIds, ...current])).slice(0, 1000);
    localStorage.setItem(STORAGE_KEY_DELETED_RECORDS, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

function getRecordUpdatedMs(item: any): number {
  if (!item || typeof item !== 'object') return 0;
  let maxTs = 0;
  if (typeof item.updatedAtMs === 'number' && item.updatedAtMs > maxTs) {
    maxTs = item.updatedAtMs;
  }
  if (typeof item.updatedAt === 'number' && item.updatedAt > maxTs) {
    maxTs = item.updatedAt;
  }
  if (typeof item.id === 'string') {
    const match = item.id.match(/(\d{13})/);
    if (match) {
      const idTs = Number(match[1]);
      if (!isNaN(idTs) && idTs > maxTs) maxTs = idTs;
    }
  }
  return maxTs;
}

export function mergeRecordsById(
  localArr: any[],
  remoteArr: any[],
  extraDeletedIds?: string[],
  allowRecentLocalOnly: boolean = true
): any[] {
  const safeLocal = Array.isArray(localArr) ? localArr : [];
  const safeRemote = Array.isArray(remoteArr) ? remoteArr : [];
  const deletedSet = new Set<string>([
    ...getDeletedRecordIds(),
    ...(Array.isArray(extraDeletedIds) ? extraDeletedIds : []),
  ]);

  const remoteMap = new Map<string, any>();
  for (const r of safeRemote) {
    if (r && typeof r.id === 'string' && !deletedSet.has(r.id)) {
      remoteMap.set(r.id, r);
    }
  }

  const now = Date.now();
  const localOnly: any[] = [];
  for (const l of safeLocal) {
    if (!l || typeof l.id !== 'string' || deletedSet.has(l.id)) continue;
    const r = remoteMap.get(l.id);
    if (!r) {
      const lTs = getRecordUpdatedMs(l);
      if (allowRecentLocalOnly && lTs > 0 && now - lTs < 120_000) {
        localOnly.push(l);
        remoteMap.set(l.id, l);
      }
    } else {
      const lTs = getRecordUpdatedMs(l);
      const rTs = getRecordUpdatedMs(r);
      if (lTs > rTs) {
        remoteMap.set(l.id, l);
      }
    }
  }

  const seen = new Set<string>();
  const merged: any[] = [];
  for (const l of localOnly) {
    if (!seen.has(l.id)) {
      seen.add(l.id);
      merged.push(remoteMap.get(l.id) || l);
    }
  }
  for (const r of safeRemote) {
    if (r && typeof r.id === 'string' && !deletedSet.has(r.id) && !seen.has(r.id)) {
      seen.add(r.id);
      merged.push(remoteMap.get(r.id) || r);
    }
  }
  return merged;
}

export function mergeAdminInformativeSheets(
  localSheets: any,
  remoteSheets: any,
  extraDeletedIds?: string[],
  allowRecentLocalOnly: boolean = true
): any {
  if (!localSheets || typeof localSheets !== 'object') return remoteSheets;
  if (!remoteSheets || typeof remoteSheets !== 'object') return localSheets;
  return {
    ...remoteSheets,
    ...localSheets,
    sinDisep: mergeRecordsById(localSheets.sinDisep, remoteSheets.sinDisep, extraDeletedIds, allowRecentLocalOnly),
    debeUniforme: mergeRecordsById(localSheets.debeUniforme, remoteSheets.debeUniforme, extraDeletedIds, allowRecentLocalOnly),
    informesClientes: mergeRecordsById(localSheets.informesClientes, remoteSheets.informesClientes, extraDeletedIds, allowRecentLocalOnly),
    liquidacionesFinales: mergeRecordsById(localSheets.liquidacionesFinales, remoteSheets.liquidacionesFinales, extraDeletedIds, allowRecentLocalOnly),
    cheques: mergeRecordsById(localSheets.cheques, remoteSheets.cheques, extraDeletedIds, allowRecentLocalOnly),
    vacaciones: mergeRecordsById(localSheets.vacaciones, remoteSheets.vacaciones, extraDeletedIds, allowRecentLocalOnly),
  };
}

function getTaskLastUpdatedMs(task: any): number {
  if (!task || typeof task !== 'object') return 0;
  let maxTs = 0;
  if (typeof task.updatedAtMs === 'number' && task.updatedAtMs > maxTs) {
    maxTs = task.updatedAtMs;
  }
  if (typeof task.updatedAt === 'number' && task.updatedAt > maxTs) {
    maxTs = task.updatedAt;
  }
  if (Array.isArray(task.history) && task.history.length > 0) {
    if (task.history[0]?.timestamp) {
      const parsed = Date.parse(task.history[0].timestamp);
      if (!isNaN(parsed) && parsed > maxTs) maxTs = parsed;
    }
    if (typeof task.history[0]?.id === 'string') {
      const modMatch = task.history[0].id.match(/(\d{13})/);
      if (modMatch) {
        const modTs = Number(modMatch[1]);
        if (!isNaN(modTs) && modTs > maxTs) maxTs = modTs;
      }
    }
  }
  if (task.googleSyncedAt) {
    const parsed = Date.parse(task.googleSyncedAt);
    if (!isNaN(parsed) && parsed > maxTs) maxTs = parsed;
  }
  if (typeof task.id === 'string') {
    const match = task.id.match(/(\d{13})/);
    if (match) {
      const idTs = Number(match[1]);
      if (!isNaN(idTs) && idTs > maxTs) maxTs = idTs;
    }
  }
  return maxTs;
}

export function mergeTaskLists(
  localTasks: any[],
  remoteTasks: any[],
  extraDeletedIds?: string[],
  allowRecentLocalOnly: boolean = true
): any[] {
  const safeLocal = Array.isArray(localTasks) ? localTasks : [];
  const safeRemote = Array.isArray(remoteTasks) ? remoteTasks : [];
  const deletedSet = new Set<string>([
    ...getDeletedTaskIds(),
    ...(Array.isArray(extraDeletedIds) ? extraDeletedIds : []),
  ]);

  const isCorruptedPeriodTask = (t: any): boolean =>
    Boolean(t && typeof t.monthPeriod === 'string' && t.monthPeriod.length > 0 && !/^\d{4}-(0[1-9]|1[0-2])$/.test(t.monthPeriod));

  const remoteMap = new Map<string, any>();
  for (const rt of safeRemote) {
    if (rt && typeof rt.id === 'string' && !deletedSet.has(rt.id) && !isCorruptedPeriodTask(rt)) {
      remoteMap.set(rt.id, rt);
    }
  }

  const now = Date.now();
  const localOnlyTasks: any[] = [];
  for (const lt of safeLocal) {
    if (!lt || typeof lt.id !== 'string' || deletedSet.has(lt.id) || isCorruptedPeriodTask(lt)) continue;
    const rt = remoteMap.get(lt.id);
    if (!rt) {
      const localTs = getTaskLastUpdatedMs(lt);
      if (allowRecentLocalOnly && localTs > 0 && now - localTs < 120_000) {
        localOnlyTasks.push(lt);
        remoteMap.set(lt.id, lt);
      }
    } else {
      const localTs = getTaskLastUpdatedMs(lt);
      const remoteTs = getTaskLastUpdatedMs(rt);
      const localHist = Array.isArray(lt.history) ? lt.history.length : 0;
      const remoteHist = Array.isArray(rt.history) ? rt.history.length : 0;
      const localComm = Array.isArray(lt.comments) ? lt.comments.length : 0;
      const remoteComm = Array.isArray(rt.comments) ? rt.comments.length : 0;

      if (
        localTs > remoteTs ||
        (localTs === remoteTs && (localHist > remoteHist || localComm > remoteComm))
      ) {
        remoteMap.set(lt.id, lt);
      }
    }
  }

  const seen = new Set<string>();
  const merged: any[] = [];

  for (const lt of localOnlyTasks) {
    if (!seen.has(lt.id)) {
      seen.add(lt.id);
      merged.push(remoteMap.get(lt.id) || lt);
    }
  }

  for (const rt of safeRemote) {
    if (rt && typeof rt.id === 'string' && !deletedSet.has(rt.id) && !isCorruptedPeriodTask(rt) && !seen.has(rt.id)) {
      seen.add(rt.id);
      merged.push(remoteMap.get(rt.id) || rt);
    }
  }

  return merged;
}

export interface CloudSyncPayload {
  id?: string;
  type:
    | 'TASK_MUTATION'
    | 'EXPENSE_MUTATION'
    | 'MESSAGE_MUTATION'
    | 'SHEET_MUTATION'
    | 'LEGAL_MUTATION'
    | 'POST_ADDED'
    | 'POST_DELETED'
    | 'POST_UPDATED'
    | 'PASSWORD_UPDATED'
    | 'GENERIC_SYNC'
    | 'FULL_STATE_SYNC';
  timestamp: string;
  authorName: string;
  authorProfile: string;
  authorEmail: string;
  summary: string;
  data?: any;
  stateSnapshot?: Record<string, any>;
}

const CLIENT_INSTANCE_ID = `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
let lastProcessedEventId = '';
let lastServerVersion = 0;

// Singleton BroadcastChannel for same-device cross-tab real-time sync
let cloudChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    cloudChannel = new BroadcastChannel('invict_corporate_cloud_sync');
  }
} catch (e) {
  console.warn('BroadcastChannel not supported in this environment');
}

type SyncCallback = (payload: CloudSyncPayload) => void;
const subscribers = new Set<SyncCallback>();

function notifySubscribers(payload: CloudSyncPayload) {
  if (payload.id && payload.id === lastProcessedEventId) return;
  if (payload.id) lastProcessedEventId = payload.id;

  // Persist incoming state snapshots to localStorage so all tabs/components stay in sync
  if (payload.stateSnapshot && typeof window !== 'undefined') {
    applyStateSnapshotToLocalStorage(payload.stateSnapshot);
  }

  subscribers.forEach(cb => {
    try {
      cb(payload);
    } catch (err) {
      console.error('Error invoking cloud sync subscriber', err);
    }
  });
}

if (cloudChannel) {
  cloudChannel.onmessage = (event: MessageEvent<CloudSyncPayload>) => {
    if (event.data) {
      notifySubscribers(event.data);
    }
  };
}

// Storage event listener for fallback cross-tab sync
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'invict_cloud_broadcast_event' && e.newValue) {
      try {
        const payload: CloudSyncPayload = JSON.parse(e.newValue);
        notifySubscribers(payload);
      } catch {
        // ignore
      }
    }
  });
}

// Collect full shared state from localStorage to push to remote database
export function collectLocalSharedState(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  const snapshot: Record<string, any> = {};
  const sharedKeys = [
    'invict_tasks',
    'invict_stopped_monthly_tasks',
    'invict_renewed_periods',
    'invict_expenses',
    'invict_messages',
    'invict_personas',
    'invict_cloud_modifications',
    'invict_admin_informative_sheets',
    'invict_fixed_term_contracts',
    STORAGE_KEY_PASSWORDS,
    'invict_user_credentials',
    STORAGE_KEY_CUSTOM_POSTS,
    STORAGE_KEY_DELETED_POSTS,
    STORAGE_KEY_DELETED_TASKS,
    STORAGE_KEY_DELETED_RECORDS,
    'invict_rate_increase_matrix',
  ];
  for (const key of sharedKeys) {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      try {
        let parsed = JSON.parse(raw);
        // Trim modification history (keep 40 most recent at start of array)
        if (key === 'invict_cloud_modifications' && Array.isArray(parsed) && parsed.length > 40) {
          parsed = parsed.slice(0, 40);
          try {
            localStorage.setItem(key, JSON.stringify(parsed));
          } catch {
            // ignore
          }
        }
        snapshot[key] = parsed;
      } catch {
        snapshot[key] = raw;
      }
    }
  }
  // Include all managerial financial sheets
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('invict_managerial_sheets_')) {
      const raw = localStorage.getItem(k);
      if (raw !== null) {
        try {
          snapshot[k] = JSON.parse(raw);
        } catch {
          snapshot[k] = raw;
        }
      }
    }
  }
  return snapshot;
}

function buildDomainScopedSnapshot(
  fullSnapshot: Record<string, any>,
  evtType?: string,
  eventData?: any
): Record<string, any> {
  const snapshot = { ...fullSnapshot };
  snapshot[STORAGE_KEY_DELETED_TASKS] = getDeletedTaskIds();
  snapshot[STORAGE_KEY_DELETED_RECORDS] = getDeletedRecordIds();

  if (evtType && evtType !== 'FULL_STATE_SYNC' && evtType !== 'GENERIC_SYNC') {
    for (const k of Object.keys(snapshot)) {
      if (
        k === 'invict_cloud_modifications' ||
        k === STORAGE_KEY_DELETED_TASKS ||
        k === STORAGE_KEY_DELETED_RECORDS
      ) {
        continue;
      }
      if (evtType === 'TASK_MUTATION') {
        if (
          k !== 'invict_tasks' &&
          k !== 'invict_stopped_monthly_tasks' &&
          k !== 'invict_renewed_periods'
        ) {
          delete snapshot[k];
        }
      } else if (evtType === 'SHEET_MUTATION') {
        // Strict per-sheet isolation so editing one sheet NEVER sends stale copies of other sheets!
        if (eventData && typeof eventData === 'object' && !Array.isArray(eventData) && 'period' in eventData && eventData.period) {
          const targetKey = `invict_managerial_sheets_${eventData.period}`;
          if (k !== targetKey) delete snapshot[k];
        } else if (
          eventData &&
          typeof eventData === 'object' &&
          !Array.isArray(eventData) &&
          ('sinDisep' in eventData || 'debeUniforme' in eventData || 'informesClientes' in eventData || 'liquidacionesFinales' in eventData || 'cheques' in eventData || 'vacaciones' in eventData)
        ) {
          if (k !== 'invict_admin_informative_sheets') delete snapshot[k];
        } else if (
          eventData &&
          typeof eventData === 'object' &&
          !Array.isArray(eventData) &&
          'months' in eventData &&
          'rows' in eventData
        ) {
          if (k !== 'invict_rate_increase_matrix') delete snapshot[k];
        } else if (Array.isArray(eventData)) {
          if (k !== 'invict_fixed_term_contracts') delete snapshot[k];
        } else {
          if (
            !k.startsWith('invict_managerial_sheets_') &&
            k !== 'invict_admin_informative_sheets' &&
            k !== 'invict_fixed_term_contracts' &&
            k !== 'invict_rate_increase_matrix'
          ) {
            delete snapshot[k];
          }
        }
      } else if (evtType === 'EXPENSE_MUTATION') {
        if (k !== 'invict_expenses') delete snapshot[k];
      } else if (evtType === 'MESSAGE_MUTATION') {
        if (k !== 'invict_messages') delete snapshot[k];
      } else if (evtType === 'POST_ADDED' || evtType === 'POST_DELETED' || evtType === 'POST_UPDATED') {
        if (
          k !== 'invict_personas' &&
          k !== STORAGE_KEY_CUSTOM_POSTS &&
          k !== STORAGE_KEY_DELETED_POSTS
        ) {
          delete snapshot[k];
        }
      } else if (evtType === 'PASSWORD_UPDATED') {
        if (k !== STORAGE_KEY_PASSWORDS && k !== 'invict_user_credentials') {
          delete snapshot[k];
        }
      }
    }
  } else if (!evtType) {
    for (const k of Object.keys(snapshot)) {
      if (
        k !== 'invict_tasks' &&
        k !== STORAGE_KEY_DELETED_TASKS &&
        k !== STORAGE_KEY_DELETED_RECORDS
      ) {
        delete snapshot[k];
      }
    }
  }
  return snapshot;
}

export function applyStateSnapshotToLocalStorage(snapshot: Record<string, any>): void {
  if (typeof window === 'undefined' || !snapshot) return;

  // 1. Merge deleted task and record IDs first so deleted items are never resurrected
  if (Array.isArray(snapshot[STORAGE_KEY_DELETED_TASKS])) {
    markTaskIdsDeleted(snapshot[STORAGE_KEY_DELETED_TASKS]);
    snapshot[STORAGE_KEY_DELETED_TASKS] = getDeletedTaskIds();
  }
  if (Array.isArray(snapshot[STORAGE_KEY_DELETED_RECORDS])) {
    markRecordIdsDeleted(snapshot[STORAGE_KEY_DELETED_RECORDS]);
    snapshot[STORAGE_KEY_DELETED_RECORDS] = getDeletedRecordIds();
  }
  if (Array.isArray(snapshot.invict_renewed_periods)) {
    try {
      const localRaw = localStorage.getItem('invict_renewed_periods');
      const localArr = localRaw ? JSON.parse(localRaw) : [];
      const mergedPeriods = Array.from(
        new Set([
          ...(Array.isArray(localArr) ? localArr : []),
          ...snapshot.invict_renewed_periods,
        ].filter((p: any) => typeof p === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(p)))
      ).sort();
      snapshot.invict_renewed_periods = mergedPeriods;
    } catch {
      // fallback
    }
  }

  const deletedTasksArr = getDeletedTaskIds();
  const deletedRecordsArr = getDeletedRecordIds();
  const hasPendingLocalPush =
    localStorage.getItem(STORAGE_KEY_PENDING_PUSH) === '1' || isPushInFlight;

  // 2. Smart-merge invict_tasks by updatedAtMs + tombstones.
  // Only allow local-only tasks if this browser actually has an unsent local mutation in flight.
  if (Array.isArray(snapshot.invict_tasks)) {
    try {
      const localRaw = localStorage.getItem('invict_tasks');
      const localTasks = localRaw ? JSON.parse(localRaw) : [];
      snapshot.invict_tasks = mergeTaskLists(
        localTasks,
        snapshot.invict_tasks,
        deletedTasksArr,
        hasPendingLocalPush
      );
    } catch {
      // fallback to snapshot.invict_tasks
    }
  }

  // 2b. Smart-merge Planillas Informativas, Contratos a Plazo Fijo, Gastos y Mensajes by updatedAtMs + tombstones
  if (snapshot.invict_admin_informative_sheets && typeof snapshot.invict_admin_informative_sheets === 'object') {
    try {
      const localRaw = localStorage.getItem('invict_admin_informative_sheets');
      if (localRaw) {
        const localObj = JSON.parse(localRaw);
        snapshot.invict_admin_informative_sheets = mergeAdminInformativeSheets(
          localObj,
          snapshot.invict_admin_informative_sheets,
          deletedRecordsArr,
          hasPendingLocalPush
        );
      } else {
        const deletedRecordsSet = new Set<string>(deletedRecordsArr);
        const s = snapshot.invict_admin_informative_sheets;
        snapshot.invict_admin_informative_sheets = {
          ...s,
          sinDisep: Array.isArray(s.sinDisep) ? s.sinDisep.filter((x: any) => x?.id && !deletedRecordsSet.has(x.id)) : [],
          debeUniforme: Array.isArray(s.debeUniforme) ? s.debeUniforme.filter((x: any) => x?.id && !deletedRecordsSet.has(x.id)) : [],
          informesClientes: Array.isArray(s.informesClientes) ? s.informesClientes.filter((x: any) => x?.id && !deletedRecordsSet.has(x.id)) : [],
          liquidacionesFinales: Array.isArray(s.liquidacionesFinales) ? s.liquidacionesFinales.filter((x: any) => x?.id && !deletedRecordsSet.has(x.id)) : [],
          cheques: Array.isArray(s.cheques) ? s.cheques.filter((x: any) => x?.id && !deletedRecordsSet.has(x.id)) : [],
          vacaciones: Array.isArray(s.vacaciones) ? s.vacaciones.filter((x: any) => x?.id && !deletedRecordsSet.has(x.id)) : [],
        };
      }
    } catch {
      // fallback
    }
  }

  for (const arrKey of ['invict_fixed_term_contracts', 'invict_expenses', 'invict_messages'] as const) {
    if (Array.isArray(snapshot[arrKey])) {
      try {
        const localRaw = localStorage.getItem(arrKey);
        if (localRaw) {
          const localArr = JSON.parse(localRaw);
          if (Array.isArray(localArr)) {
            snapshot[arrKey] = mergeRecordsById(
              localArr,
              snapshot[arrKey],
              deletedRecordsArr,
              hasPendingLocalPush
            );
          }
        } else {
          const deletedRecordsSet = new Set<string>(deletedRecordsArr);
          snapshot[arrKey] = snapshot[arrKey].filter(
            (x: any) => x && typeof x.id === 'string' && !deletedRecordsSet.has(x.id)
          );
        }
      } catch {
        // fallback
      }
    }
  }

  // 3. Smart merge all managerial sheets so paid salaries or recent edits are never overwritten by stale snapshots
  for (const key of Object.keys(snapshot)) {
    if (key.startsWith('invict_managerial_sheets_') && snapshot[key] && typeof snapshot[key] === 'object') {
      try {
        const localRaw = localStorage.getItem(key);
        if (localRaw) {
          const localSheet = JSON.parse(localRaw);
          if (localSheet && typeof localSheet === 'object') {
            snapshot[key] = mergeManagerialMonthData(localSheet, snapshot[key]);
          }
        }
      } catch {
        // fallback to snapshot[key]
      }
    }
  }

  // 3b. Smart merge Matriz y Aumentos (invict_rate_increase_matrix)
  if (snapshot.invict_rate_increase_matrix && typeof snapshot.invict_rate_increase_matrix === 'object') {
    try {
      const localRaw = localStorage.getItem('invict_rate_increase_matrix');
      if (localRaw) {
        const localObj = JSON.parse(localRaw);
        const remoteObj = snapshot.invict_rate_increase_matrix;
        const delSet = new Set<string>([
          ...deletedRecordsArr,
          ...(Array.isArray(localObj?.deletedRowIds) ? localObj.deletedRowIds : []),
          ...(Array.isArray(remoteObj?.deletedRowIds) ? remoteObj.deletedRowIds : []),
        ]);
        const mergedRows = mergeRecordsById(
          Array.isArray(localObj?.rows) ? localObj.rows : [],
          Array.isArray(remoteObj?.rows) ? remoteObj.rows : [],
          Array.from(delSet),
          hasPendingLocalPush
        );
        const preferLocal = Number(localObj?.updatedAtMs || 0) > Number(remoteObj?.updatedAtMs || 0) && hasPendingLocalPush;
        const baseObj = preferLocal ? localObj : remoteObj;
        snapshot.invict_rate_increase_matrix = {
          ...baseObj,
          rows: mergedRows.map((r: any, idx: number) => ({ ...r, order: idx + 1 })),
          deletedRowIds: Array.from(delSet),
          updatedAtMs: Math.max(Number(localObj?.updatedAtMs || 0), Number(remoteObj?.updatedAtMs || 0)),
        };
      }
    } catch {
      // fallback
    }
  }

  for (const [key, value] of Object.entries(snapshot)) {
    if (value !== undefined) {
      try {
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
      } catch {
        // ignore quota errors
      }
    }
  }
  if (snapshot.invict_admin_informative_sheets && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('invict_admin_sheets_mutation'));
  }
  if (snapshot.invict_rate_increase_matrix && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('invict_rate_matrix_mutation'));
  }
}

// --- SUPABASE POSTGRES + REALTIME WEBSOCKET MULTI-DEVICE ENGINE ---
let remoteSyncInitialized = false;
let lastCheckTime = 0;
let pushDebounceTimer: any = null;
let pendingRemoteEvent: CloudSyncPayload | undefined;
let pendingSnapshot: Record<string, any> | undefined;
let isPushInFlight = false;
let queuedPushAfterFlight = false;

function handleRemoteRow(row: any, isInitialFetch: boolean) {
  if (!row) return;
  const rowVersion = Number(row.version || 0);
  if (rowVersion > 0 && rowVersion <= lastServerVersion && !isInitialFetch) return;

  if (row.client_id === CLIENT_INSTANCE_ID && !isInitialFetch) {
    if (rowVersion > lastServerVersion) lastServerVersion = rowVersion;
    return;
  }

  const stateObj = row.state;
  const hasState = stateObj && typeof stateObj === 'object' && Object.keys(stateObj).length > 0;

  // CRITICAL: postgres_changes often omits TOASTed JSONB columns (>64KB).
  // Never advance lastServerVersion when row.state is empty, or checkRemoteVersion/fetchFullRemoteState will be blocked!
  if (!hasState) {
    if (rowVersion > lastServerVersion && !isInitialFetch) {
      void fetchFullRemoteState(false);
    } else if (isInitialFetch) {
      pushStateToRemote(undefined, collectLocalSharedState());
    }
    return;
  }

  if (rowVersion > 0) lastServerVersion = rowVersion;

  const hasPendingLocalPush =
    typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY_PENDING_PUSH) === '1';
  const pendingPushType =
    (typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY_PENDING_TYPE)) || '';

  const baseEvent = row.last_event || {
    type: 'FULL_STATE_SYNC',
    timestamp: row.updated_at || new Date().toISOString(),
    authorName: 'Base de Datos Nube',
    authorProfile: 'GERENTE',
    authorEmail: isInitialFetch ? '__initial__' : '',
    summary: 'Sincronización en tiempo real desde la base de datos',
  };

  // Always assign a distinct row-snapshot event ID so it never collides with broadcast notification IDs
  const eventPayload: CloudSyncPayload = {
    ...baseEvent,
    id: `sb-row-v${rowVersion}-${row.updated_at || Date.now()}`,
    authorEmail: isInitialFetch ? '__initial__' : baseEvent.authorEmail,
    stateSnapshot: stateObj,
  };

  notifySubscribers(eventPayload);

  // Only push back to cloud on initial fetch if this browser actually had an unsent local mutation
  if (isInitialFetch && hasPendingLocalPush) {
    const pushType = (pendingPushType || 'TASK_MUTATION') as CloudSyncPayload['type'];
    void executePushToRemote(
      {
        id: `evt-reconcile-${Date.now()}`,
        type: pushType,
        timestamp: new Date().toISOString(),
        authorName: 'Sincronización Automática',
        authorProfile: 'GERENTE',
        authorEmail: '__reconcile__',
        summary: 'Sincronización de cambios pendientes',
      },
      collectLocalSharedState()
    );
  }
}

async function fetchFullRemoteState(isInitial = false) {
  try {
    const { data, error } = await supabase
      .from('invict_cloud_state')
      .select('id, version, updated_at, client_id, last_event, state')
      .eq('id', 'global_state')
      .maybeSingle();

    if (!error && data) {
      handleRemoteRow(data, isInitial);
    }
  } catch {
    // network offline
  }
}

async function checkRemoteVersion() {
  const now = Date.now();
  if (now - lastCheckTime < 5000) return;
  lastCheckTime = now;

  try {
    // Ultra-lightweight HEAD check (~60 bytes transferred instead of 400KB+)
    const { data, error } = await supabase
      .from('invict_cloud_state')
      .select('id, version, updated_at, client_id')
      .eq('id', 'global_state')
      .maybeSingle();

    if (error || !data) return;

    const rowVersion = Number(data.version || 0);
    if (rowVersion > 0 && rowVersion <= lastServerVersion) return;
    if (data.client_id === CLIENT_INSTANCE_ID && rowVersion === lastServerVersion + 1) {
      lastServerVersion = rowVersion;
      return;
    }

    // Download full state when a newer version is confirmed
    await fetchFullRemoteState(false);
  } catch {
    // network offline
  }
}

function flushPendingPushKeepalive() {
  if (typeof window === 'undefined') return;
  const hasPending =
    Boolean(pushDebounceTimer) ||
    isPushInFlight ||
    queuedPushAfterFlight ||
    localStorage.getItem(STORAGE_KEY_PENDING_PUSH) === '1';

  if (!hasPending) return;

  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = null;
  }

  const evtType =
    pendingRemoteEvent?.type ||
    (localStorage.getItem(STORAGE_KEY_PENDING_TYPE) as CloudSyncPayload['type']) ||
    'TASK_MUTATION';
  const rawSnap = collectLocalSharedState();
  const scopedSnap = buildDomainScopedSnapshot(rawSnap, evtType, pendingRemoteEvent?.data);

  const lightweightEvent = pendingRemoteEvent
    ? {
        id: pendingRemoteEvent.id,
        type: pendingRemoteEvent.type,
        timestamp: pendingRemoteEvent.timestamp,
        authorName: pendingRemoteEvent.authorName,
        authorProfile: pendingRemoteEvent.authorProfile,
        authorEmail: pendingRemoteEvent.authorEmail,
        summary: pendingRemoteEvent.summary,
      }
    : {
        id: `evt-unload-${Date.now()}`,
        type: evtType,
        timestamp: new Date().toISOString(),
        authorName: 'Guardado al cerrar pestaña',
        authorProfile: 'GERENTE',
        authorEmail: '__unload__',
        summary: 'Sincronización inmediata al cerrar pestaña',
      };

  try {
    let bodyStr = JSON.stringify({
      p_client_id: CLIENT_INSTANCE_ID,
      p_last_event: lightweightEvent,
      p_partial_state: scopedSnap,
    });
    // Browser fetch keepalive has a hard 64KB limit; if invict_tasks makes it >58KB, strip task history arrays for the unload beacon
    if (bodyStr.length > 58000 && Array.isArray(scopedSnap.invict_tasks)) {
      const compactSnap = {
        ...scopedSnap,
        invict_tasks: scopedSnap.invict_tasks.map((t: any) => {
          if (!t || typeof t !== 'object') return t;
          const { history, ...rest } = t;
          return rest;
        }),
      };
      bodyStr = JSON.stringify({
        p_client_id: CLIENT_INSTANCE_ID,
        p_last_event: lightweightEvent,
        p_partial_state: compactSnap,
      });
    }
    const useKeepalive = bodyStr.length <= 60000;
    void fetch(`${SUPABASE_URL}/rest/v1/rpc/upsert_invict_cloud_state`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      keepalive: useKeepalive,
      body: bodyStr,
    });
  } catch {
    // ignore
  }
}

function initRemoteSync() {
  if (remoteSyncInitialized || typeof window === 'undefined') return;
  remoteSyncInitialized = true;

  // 1. Purge any legacy Service Worker caches BEFORE initial fetch so stale cached JS/API responses are never read
  const startInitialFetch = () => {
    void fetchFullRemoteState(true);
  };

  if ('caches' in window) {
    window.caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((k) => (k !== 'invict-cache-v36' ? window.caches.delete(k) : Promise.resolve(false)))
        )
      )
      .then(startInitialFetch)
      .catch(startInitialFetch);
  } else {
    startInitialFetch();
  }

  // 2. Supabase Realtime WebSocket subscription (instant push on any DB change + broadcast)
  try {
    supabase
      .channel('invict-realtime-sync')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'invict_cloud_state',
          filter: 'id=eq.global_state',
        },
        (changePayload) => {
          if (changePayload.new) {
            handleRemoteRow(changePayload.new, false);
          }
        }
      )
      .on('broadcast', { event: 'cloud_mutation' }, ({ payload }) => {
        if (payload && payload.clientId !== CLIENT_INSTANCE_ID && payload.event) {
          // Use a distinct broadcast ID prefix so it never blocks the subsequent full-state row update
          notifySubscribers({
            ...payload.event,
            id: `bcast-${payload.event.id || Date.now()}`,
          });
          // Immediately fetch and merge the updated state from Supabase
          void fetchFullRemoteState(false);
        }
      })
      .subscribe();
  } catch (e) {
    console.warn('Supabase Realtime subscription warning:', e);
  }

  // 3. Periodic lightweight version check every 15s (~60 bytes) + on focus/visibility
  setInterval(() => checkRemoteVersion(), 15000);
  window.addEventListener('focus', () => checkRemoteVersion());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      checkRemoteVersion();
    } else {
      flushPendingPushKeepalive();
    }
  });

  // Flush any pending or in-flight push on tab close/unload with keepalive
  window.addEventListener('pagehide', () => flushPendingPushKeepalive());
  window.addEventListener('beforeunload', () => flushPendingPushKeepalive());
}

async function executePushToRemote(event?: CloudSyncPayload, stateSnapshot?: Record<string, any>) {
  if (typeof window === 'undefined') return;
  if (isPushInFlight) {
    pendingRemoteEvent = event || pendingRemoteEvent;
    pendingSnapshot = collectLocalSharedState();
    queuedPushAfterFlight = true;
    return;
  }

  isPushInFlight = true;
  let pushSucceeded = false;
  try {
    // Always grab the freshest localStorage state right before sending
    const freshLocal = collectLocalSharedState();
    const rawSnapshot = stateSnapshot ? { ...stateSnapshot, ...freshLocal } : freshLocal;

    if (Array.isArray(freshLocal.invict_tasks)) {
      rawSnapshot.invict_tasks = mergeTaskLists(
        freshLocal.invict_tasks,
        Array.isArray(stateSnapshot?.invict_tasks) ? stateSnapshot.invict_tasks : [],
        getDeletedTaskIds()
      );
    }

    // Domain isolation: send ONLY the exact key(s) relevant to event.type and event.data so saves are fast (<100ms)
    // and PostgreSQL's merge_cloud_state_jsonb merges item-by-item atomically on the server!
    const snapshot = buildDomainScopedSnapshot(rawSnapshot, event?.type, event?.data);

    // Strip huge duplicate objects from event to keep egress and database row tiny
    const lightweightEvent = event
      ? {
          id: event.id,
          type: event.type,
          timestamp: event.timestamp,
          authorName: event.authorName,
          authorProfile: event.authorProfile,
          authorEmail: event.authorEmail,
          summary: event.summary,
        }
      : null;

    // 1. Atomic RPC upsert directly to Supabase Postgres (single fast round-trip, no slow pre-download!)
    try {
      const { data, error } = await supabase.rpc('upsert_invict_cloud_state', {
        p_client_id: CLIENT_INSTANCE_ID,
        p_last_event: lightweightEvent,
        p_partial_state: snapshot,
      });
      if (error) {
        throw error;
      }
      pushSucceeded = true;
      if (Array.isArray(data) && data[0]?.version) {
        lastServerVersion = Number(data[0].version);
      }
    } catch {
      // Fallback to /api/sync if direct RPC call fails
      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId: CLIENT_INSTANCE_ID,
            event: lightweightEvent,
            partialState: snapshot,
          }),
        });
        if (res.ok) {
          pushSucceeded = true;
          const json = await res.json();
          if (json.version) lastServerVersion = Number(json.version);
        }
      } catch {
        // ignore offline
      }
    }

    // 2. Broadcast lightweight notification via Supabase Realtime channel for sub-100ms instant delivery
    if (lightweightEvent) {
      try {
        supabase.channel('invict-realtime-sync').send({
          type: 'broadcast',
          event: 'cloud_mutation',
          payload: { clientId: CLIENT_INSTANCE_ID, event: lightweightEvent },
        });
      } catch {
        // ignore
      }
    }
  } finally {
    isPushInFlight = false;
    if (queuedPushAfterFlight) {
      queuedPushAfterFlight = false;
      const nextEvt = pendingRemoteEvent;
      const nextSnap = collectLocalSharedState();
      pendingRemoteEvent = undefined;
      pendingSnapshot = undefined;
      void executePushToRemote(nextEvt, nextSnap);
    } else if (pushSucceeded && typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY_PENDING_PUSH);
        localStorage.removeItem(STORAGE_KEY_PENDING_TYPE);
      } catch {
        // ignore
      }
    }
  }
}

export function pushStateToRemote(event?: CloudSyncPayload, stateSnapshot?: Record<string, any>) {
  pendingRemoteEvent = event;
  pendingSnapshot = stateSnapshot || collectLocalSharedState();

  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = null;
  }

  // Push all explicit user mutations immediately (0ms delay) so refreshing or closing right after saving never loses changes
  if (event?.type) {
    const evt = pendingRemoteEvent;
    const snap = pendingSnapshot;
    pendingRemoteEvent = undefined;
    pendingSnapshot = undefined;
    void executePushToRemote(evt, snap);
    return;
  }

  pushDebounceTimer = setTimeout(() => {
    pushDebounceTimer = null;
    const evt = pendingRemoteEvent;
    const snap = pendingSnapshot;
    pendingRemoteEvent = undefined;
    pendingSnapshot = undefined;
    void executePushToRemote(evt, snap);
  }, 150);
}

export function subscribeToCloudSync(callback: SyncCallback): () => void {
  initRemoteSync();
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

export function broadcastCloudChange(
  type: CloudSyncPayload['type'],
  summary: string,
  author: { name: string; profile: string; email: string },
  data?: any
): void {
  initRemoteSync();

  const now = Date.now();
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_PENDING_PUSH, '1');
      localStorage.setItem(STORAGE_KEY_PENDING_TYPE, type);
    } catch {
      // ignore
    }
  }

  // Ensure latest data is written to localStorage with updatedAtMs stamped on modified items before collecting snapshot
  if (typeof window !== 'undefined' && data !== undefined) {
    try {
      if (type === 'TASK_MUTATION' && Array.isArray(data)) {
        try {
          const prevRaw = localStorage.getItem('invict_tasks');
          if (prevRaw) {
            const prevTasks: any[] = JSON.parse(prevRaw);
            const prevMap = new Map(prevTasks.map((t: any) => [t?.id, t]));
            const newIdSet = new Set(data.map((t: any) => t?.id).filter(Boolean));
            const removedIds = prevTasks
              .map((t: any) => t?.id)
              .filter((id: any) => typeof id === 'string' && !newIdSet.has(id));
            if (removedIds.length > 0) {
              markTaskIdsDeleted(removedIds);
            }
            data = data.map((t: any) => {
              if (!t || !t.id) return t;
              const oldT = prevMap.get(t.id);
              if (!oldT || JSON.stringify(oldT) !== JSON.stringify(t)) {
                return { ...t, updatedAtMs: now };
              }
              return t;
            });
          } else {
            data = data.map((t: any) => (t && t.id ? { ...t, updatedAtMs: t.updatedAtMs || now } : t));
          }
        } catch {
          // ignore
        }
        localStorage.setItem('invict_tasks', JSON.stringify(data));
      } else if (type === 'EXPENSE_MUTATION' && Array.isArray(data)) {
        try {
          const prevRaw = localStorage.getItem('invict_expenses');
          if (prevRaw) {
            const prevArr: any[] = JSON.parse(prevRaw);
            const prevMap = new Map(prevArr.map((x: any) => [x?.id, x]));
            const newIdSet = new Set(data.map((x: any) => x?.id).filter(Boolean));
            const removedIds = prevArr
              .map((x: any) => x?.id)
              .filter((id: any) => typeof id === 'string' && !newIdSet.has(id));
            if (removedIds.length > 0) markRecordIdsDeleted(removedIds);
            data = data.map((x: any) => {
              if (!x || !x.id) return x;
              const oldX = prevMap.get(x.id);
              if (!oldX || JSON.stringify(oldX) !== JSON.stringify(x)) {
                return { ...x, updatedAtMs: now };
              }
              return x;
            });
          }
        } catch {
          // ignore
        }
        localStorage.setItem('invict_expenses', JSON.stringify(data));
      } else if (type === 'MESSAGE_MUTATION' && Array.isArray(data)) {
        try {
          const prevRaw = localStorage.getItem('invict_messages');
          if (prevRaw) {
            const prevArr: any[] = JSON.parse(prevRaw);
            const prevMap = new Map(prevArr.map((x: any) => [x?.id, x]));
            const newIdSet = new Set(data.map((x: any) => x?.id).filter(Boolean));
            const removedIds = prevArr
              .map((x: any) => x?.id)
              .filter((id: any) => typeof id === 'string' && !newIdSet.has(id));
            if (removedIds.length > 0) markRecordIdsDeleted(removedIds);
            data = data.map((x: any) => {
              if (!x || !x.id) return x;
              const oldX = prevMap.get(x.id);
              if (!oldX || JSON.stringify(oldX) !== JSON.stringify(x)) {
                return { ...x, updatedAtMs: now };
              }
              return x;
            });
          }
        } catch {
          // ignore
        }
        localStorage.setItem('invict_messages', JSON.stringify(data));
      }
    } catch {
      // ignore
    }
  }

  const stateSnapshot = collectLocalSharedState();
  const payload: CloudSyncPayload = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    timestamp: new Date().toISOString(),
    authorName: author.name,
    authorProfile: author.profile,
    authorEmail: author.email,
    summary,
    data,
    stateSnapshot,
  };

  lastProcessedEventId = payload.id!;

  // 1. Broadcast via BroadcastChannel (same browser)
  if (cloudChannel) {
    try {
      cloudChannel.postMessage(payload);
    } catch (e) {
      console.warn('Failed to post to cloud channel', e);
    }
  }

  // 2. Broadcast via localStorage storage event
  try {
    localStorage.setItem('invict_cloud_broadcast_event', JSON.stringify(payload));
  } catch {
    // ignore
  }

  // 3. Persist in Supabase PostgreSQL + notify all connected devices in real time
  pushStateToRemote(payload, stateSnapshot);
}

/**
 * Fuerza un guardado inmediato y confirmado contra Supabase PostgreSQL (con await),
 * sellando `updatedAtMs` en todos los registros para impedir cualquier reversión al cerrar la app.
 */
export async function forceSaveToCloudNow(
  type: CloudSyncPayload['type'],
  summary: string,
  author: { name: string; profile: string; email: string },
  data?: any
): Promise<boolean> {
  initRemoteSync();
  const now = Date.now();

  if (typeof window !== 'undefined' && data !== undefined) {
    try {
      if (
        type === 'SHEET_MUTATION' &&
        data &&
        typeof data === 'object' &&
        !Array.isArray(data) &&
        ('sinDisep' in data || 'debeUniforme' in data || 'informesClientes' in data || 'liquidacionesFinales' in data || 'cheques' in data || 'vacaciones' in data)
      ) {
        const stampAll = (arr: any[]) =>
          (Array.isArray(arr) ? arr : []).map((item) =>
            item && typeof item === 'object'
              ? { ...item, updatedAtMs: Math.max(Number(item.updatedAtMs || 0), now) }
              : item
          );
        const stamped = {
          ...data,
          sinDisep: stampAll(data.sinDisep),
          debeUniforme: stampAll(data.debeUniforme),
          informesClientes: stampAll(data.informesClientes),
          liquidacionesFinales: stampAll(data.liquidacionesFinales),
          cheques: stampAll(data.cheques),
          vacaciones: stampAll(data.vacaciones),
        };
        localStorage.setItem('invict_admin_informative_sheets', JSON.stringify(stamped));
        data = stamped;
      } else if (
        type === 'SHEET_MUTATION' &&
        data &&
        typeof data === 'object' &&
        !Array.isArray(data) &&
        ('clientBilling' in data || 'salaries' in data || 'fixedExpenses' in data || 'bankExpenses' in data)
      ) {
        const stampMgr = (arr: any[]) =>
          (Array.isArray(arr) ? arr : []).map((item) =>
            item && typeof item === 'object'
              ? { ...item, updatedAt: Math.max(Number(item.updatedAt || 0), now) }
              : item
          );
        const stamped = {
          ...data,
          updatedAt: Math.max(Number(data.updatedAt || 0), now),
          clientBilling: stampMgr(data.clientBilling),
          salaries: stampMgr(data.salaries),
          fixedExpenses: stampMgr(data.fixedExpenses),
          bankExpenses: stampMgr(data.bankExpenses),
        };
        const periodKey = `invict_managerial_sheets_${stamped.period || '2026-10'}`;
        localStorage.setItem(periodKey, JSON.stringify(stamped));
        data = stamped;
      } else if (type === 'SHEET_MUTATION' && Array.isArray(data)) {
        const stamped = data.map((item) =>
          item && typeof item === 'object'
            ? { ...item, updatedAtMs: Math.max(Number(item.updatedAtMs || 0), now) }
            : item
        );
        localStorage.setItem('invict_fixed_term_contracts', JSON.stringify(stamped));
        data = stamped;
      } else if (type === 'EXPENSE_MUTATION' && Array.isArray(data)) {
        const stamped = data.map((item) =>
          item && typeof item === 'object'
            ? { ...item, updatedAtMs: Math.max(Number(item.updatedAtMs || 0), now) }
            : item
        );
        localStorage.setItem('invict_expenses', JSON.stringify(stamped));
        data = stamped;
      }
    } catch {
      // ignore
    }
  }

  const rawSnapshot = collectLocalSharedState();
  const scopedSnapshot = buildDomainScopedSnapshot(rawSnapshot, type, data);
  const lightweightEvent = {
    id: `evt-force-${now}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    timestamp: new Date().toISOString(),
    authorName: author.name,
    authorProfile: author.profile,
    authorEmail: author.email,
    summary,
  };

  lastProcessedEventId = lightweightEvent.id;

  let ok = false;
  try {
    const { data: rpcData, error } = await supabase.rpc('upsert_invict_cloud_state', {
      p_client_id: CLIENT_INSTANCE_ID,
      p_last_event: lightweightEvent,
      p_partial_state: scopedSnapshot,
    });
    if (error) throw error;
    ok = true;
    if (Array.isArray(rpcData) && rpcData[0]?.version) {
      lastServerVersion = Number(rpcData[0].version);
    }
  } catch {
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: CLIENT_INSTANCE_ID,
          event: lightweightEvent,
          partialState: scopedSnapshot,
        }),
      });
      if (res.ok) {
        ok = true;
        const json = await res.json();
        if (json.version) lastServerVersion = Number(json.version);
      }
    } catch {
      ok = false;
    }
  }

  if (ok && typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY_PENDING_PUSH);
      localStorage.removeItem(STORAGE_KEY_PENDING_TYPE);
    } catch {
      // ignore
    }
  }

  try {
    supabase.channel('invict-realtime-sync').send({
      type: 'broadcast',
      event: 'cloud_mutation',
      payload: { clientId: CLIENT_INSTANCE_ID, event: lightweightEvent },
    });
  } catch {
    // ignore
  }

  return ok;
}

// --- PASSWORD MANAGEMENT CONTROLLED BY GERENCIA ---
export function getProfilePasswords(): Record<UserProfileType, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PASSWORDS);
    if (!raw) return { ...DEFAULT_PROFILE_PASSWORDS };
    const saved = JSON.parse(raw);
    return { ...DEFAULT_PROFILE_PASSWORDS, ...saved };
  } catch {
    return { ...DEFAULT_PROFILE_PASSWORDS };
  }
}

export function setProfilePassword(
  profile: UserProfileType,
  newPassword: string,
  author: { name: string; profile: string; email: string }
): void {
  const current = getProfilePasswords();
  current[profile] = newPassword;
  localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(current));
  broadcastCloudChange(
    'PASSWORD_UPDATED',
    `Gerencia actualizó la contraseña del perfil "${profile}"`,
    author,
    { profile, newPassword }
  );
}

export function resetAllCorporatePasswordsToDefault(authorName: string = 'Dirección General'): void {
  localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(DEFAULT_PROFILE_PASSWORDS));
  broadcastCloudChange(
    'PASSWORD_UPDATED',
    'Se restablecieron todas las contraseñas de los perfiles por defecto',
    { name: authorName, profile: 'GERENTE', email: 'consultasinvictsolutionss.a@gmail.com' },
    DEFAULT_PROFILE_PASSWORDS
  );
}

export function recoverGerenciaPassword(newPassword: string): void {
  const current = getProfilePasswords();
  current['GERENTE'] = newPassword || 'Gerencia2026!';
  localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(current));
  broadcastCloudChange(
    'PASSWORD_UPDATED',
    'La Dirección General restableció exitosamente su contraseña de acceso',
    { name: 'Dirección General', profile: 'GERENTE', email: 'consultasinvictsolutionss.a@gmail.com' },
    { profile: 'GERENTE', newPassword: current['GERENTE'] }
  );
}

export function updateSingleProfilePasswordFromRecovery(
  profile: UserProfileType,
  newPassword: string
): void {
  const current = getProfilePasswords();
  current[profile] = newPassword.trim() || DEFAULT_PROFILE_PASSWORDS[profile];
  localStorage.setItem(STORAGE_KEY_PASSWORDS, JSON.stringify(current));
  broadcastCloudChange(
    'PASSWORD_UPDATED',
    `Se actualizó la contraseña del puesto "${profile}" desde el Centro de Recuperación`,
    { name: 'Dirección General (Recuperación)', profile: 'GERENTE', email: 'consultasinvictsolutionss.a@gmail.com' },
    { profile, newPassword: current[profile] }
  );
}

export function verifyProfilePassword(
  profile: UserProfileType,
  inputPassword: string,
  accountEmail?: string
): boolean {
  if (!inputPassword) return false;
  const passwords = getProfilePasswords();
  const activePassword = passwords[profile] || DEFAULT_PROFILE_PASSWORDS[profile];
  const defaultPassword = DEFAULT_PROFILE_PASSWORDS[profile];

  // Obsoleto: el acceso se valida por usuario con userCredentialsService.verifyPersonaPassword.
  void accountEmail;
  return inputPassword === activePassword || inputPassword === defaultPassword;
}

// --- PUESTOS DE TRABAJO Y PERSONAL CONTROLLED BY GERENCIA ---
export function getCustomPosts(): UserPersona[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_POSTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getDeletedPostIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_POSTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveNewCustomPost(
  post: UserPersona,
  initialPassword: string,
  author: { name: string; profile: string; email: string }
): void {
  const current = getCustomPosts();
  // Las contraseñas son individuales por usuario (ver userCredentialsService); no se guardan en el puesto.
  void initialPassword;
  const augmented = { ...post };
  current.push(augmented);
  localStorage.setItem(STORAGE_KEY_CUSTOM_POSTS, JSON.stringify(current));
  broadcastCloudChange(
    'POST_ADDED',
    `Gerencia dio de alta un nuevo puesto de trabajo: "${post.role}" (${post.name})`,
    author,
    augmented
  );
}

export function deleteWorkplacePost(
  postId: string,
  postName: string,
  author: { name: string; profile: string; email: string }
): void {
  const deleted = getDeletedPostIds();
  if (!deleted.includes(postId)) {
    deleted.push(postId);
    localStorage.setItem(STORAGE_KEY_DELETED_POSTS, JSON.stringify(deleted));
  }
  const custom = getCustomPosts().filter(p => p.id !== postId);
  localStorage.setItem(STORAGE_KEY_CUSTOM_POSTS, JSON.stringify(custom));
  broadcastCloudChange(
    'POST_DELETED',
    `Gerencia eliminó el puesto de trabajo "${postName}" de la empresa`,
    author,
    { postId, postName }
  );
}

export function updateWorkplacePost(
  updated: UserPersona,
  author: { name: string; profile: string; email: string }
): void {
  try {
    const raw = localStorage.getItem('invict_personas');
    let list: UserPersona[] = raw ? JSON.parse(raw) : [];
    const idx = list.findIndex(p => p.id === updated.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updated };
    } else {
      list.push(updated);
    }
    localStorage.setItem('invict_personas', JSON.stringify(list));
  } catch (e) {
    console.warn('Failed to update invict_personas in localStorage', e);
  }

  try {
    const custom = getCustomPosts();
    const idx = custom.findIndex(p => p.id === updated.id);
    if (idx >= 0) {
      custom[idx] = { ...custom[idx], ...updated };
    } else {
      custom.push(updated);
    }
    localStorage.setItem(STORAGE_KEY_CUSTOM_POSTS, JSON.stringify(custom));
  } catch (e) {
    console.warn('Failed to update custom posts in localStorage', e);
  }

  broadcastCloudChange(
    'POST_UPDATED',
    `Se actualizó el responsable del puesto "${updated.role}" a ${updated.name}`,
    author,
    updated
  );
}
