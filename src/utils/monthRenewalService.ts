import { Task } from '../types';
import { STANDARD_FIXED_TASKS_TEMPLATE } from '../data/mockData';
import { getAdjacentPeriod, isValidPeriodString } from './dateUtils';

const DAY_NAMES_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const STOPPED_MONTHLY_STORAGE_KEY = 'invict_stopped_monthly_tasks';
export const RENEWED_PERIODS_STORAGE_KEY = 'invict_renewed_periods';

export function getMonthlyTaskSeriesKey(area: string, title: string): string {
  return `${(area || '').trim().toUpperCase()}::${(title || '').trim().toLowerCase()}`;
}

function getTaskCompositeKey(area: string, assignee: string | undefined, title: string): string {
  return `${(area || '').trim().toUpperCase()}::${(assignee || '').trim().toLowerCase()}::${(title || '').trim().toLowerCase()}`;
}

export function getRenewedPeriods(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RENEWED_PERIODS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

export function isPeriodRenewed(period: string): boolean {
  return getRenewedPeriods().includes(period);
}

export function markPeriodRenewed(period: string): string[] {
  if (typeof window === 'undefined' || !isValidPeriodString(period)) return [];
  try {
    const current = getRenewedPeriods().filter((p) => isValidPeriodString(p));
    const merged = Array.from(new Set([...current, period])).sort();
    localStorage.setItem(RENEWED_PERIODS_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return [];
  }
}

export function mergeRenewedPeriods(extraPeriods: string[]): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const current = getRenewedPeriods().filter((p) => isValidPeriodString(p));
    const validExtra = Array.isArray(extraPeriods)
      ? extraPeriods.filter((p): p is string => isValidPeriodString(p))
      : [];
    const merged = Array.from(new Set([...current, ...validExtra])).sort();
    localStorage.setItem(RENEWED_PERIODS_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return [];
  }
}

export function getStoppedMonthlyTasksMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STOPPED_MONTHLY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setMonthlyTaskStopped(
  area: string,
  title: string,
  stoppedFromPeriod: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getStoppedMonthlyTasksMap();
    const key = getMonthlyTaskSeriesKey(area, title);
    if (stoppedFromPeriod) {
      current[key] = stoppedFromPeriod;
    } else {
      delete current[key];
    }
    localStorage.setItem(STOPPED_MONTHLY_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}

export function isMonthlyTaskStoppedForPeriod(
  area: string,
  title: string,
  targetPeriod: string,
  existingTasks: Task[] = []
): boolean {
  const key = getMonthlyTaskSeriesKey(area, title);
  const map = getStoppedMonthlyTasksMap();
  const stoppedAt = map[key];
  if (stoppedAt && targetPeriod >= stoppedAt) {
    return true;
  }
  return existingTasks.some(t => {
    if ((t.nature || 'Fija Mensual') !== 'Fija Mensual') return false;
    if (!t.monthlyRecurrenceStopped) return false;
    if (getMonthlyTaskSeriesKey(t.area, t.title) !== key) return false;
    const fromPeriod = t.monthlyStoppedFromPeriod || t.monthPeriod || '2026-10';
    return targetPeriod >= fromPeriod;
  });
}

export function getDayOfWeekLabel(dayOfWeek?: number): string {
  if (dayOfWeek === undefined || dayOfWeek < 0 || dayOfWeek > 6) return 'Semanal';
  return DAY_NAMES_ES[dayOfWeek];
}

export function getDayOfWeekFromDateString(dateStr: string): number {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return 1; // Default Lunes
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.getDay();
}

/**
 * Obtiene todas las fechas YYYY-MM-DD de un mes (period = 'YYYY-MM') que caen en `dayOfWeek` (0..6).
 * Si se pasa `startFromDate` dentro del mismo mes, genera desde esa fecha cada 7 días hasta fin de mes.
 */
export function getWeeklyDatesForMonth(
  period: string,
  dayOfWeek: number,
  startFromDate?: string
): string[] {
  const [yearStr, monthStr] = period.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10); // 1..12
  if (isNaN(year) || isNaN(month)) return [];

  const daysInMonth = new Date(year, month, 0).getDate();
  const dates: string[] = [];

  let minDay = 1;
  if (startFromDate && startFromDate.startsWith(`${period}-`)) {
    const startParts = startFromDate.split('-').map(Number);
    if (startParts[2] && !isNaN(startParts[2])) {
      minDay = startParts[2];
    }
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month - 1, day);
    if (d.getDay() === dayOfWeek && day >= minDay) {
      const dd = String(day).padStart(2, '0');
      dates.push(`${yearStr}-${monthStr}-${dd}`);
    }
  }

  if (dates.length === 0 && startFromDate && startFromDate.startsWith(`${period}-`)) {
    for (let day = minDay; day <= daysInMonth; day += 7) {
      const dd = String(day).padStart(2, '0');
      dates.push(`${yearStr}-${monthStr}-${dd}`);
    }
  }

  return dates;
}

/**
 * Construye las instancias semanales de una tarea Fija Semanal para un período determinado.
 * Si la fecha seleccionada cae al final del mes y dejaría solo 1 ocurrencia, genera automáticamente
 * todas las semanas del mes (o desde hoy en adelante en el mes en curso) para ese día de la semana.
 */
export function buildWeeklyTaskInstancesForMonth(
  baseTask: Omit<Task, 'id'>,
  targetPeriod: string,
  startFromDate?: string
): Task[] {
  const dayOfWeek =
    baseTask.weeklyDayOfWeek !== undefined
      ? baseTask.weeklyDayOfWeek
      : getDayOfWeekFromDateString(startFromDate || baseTask.dueDate);
  const seriesId = baseTask.weeklySeriesId || `wseries-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const allMonthDates = getWeeklyDatesForMonth(targetPeriod, dayOfWeek);
  let filteredDates = startFromDate
    ? getWeeklyDatesForMonth(targetPeriod, dayOfWeek, startFromDate)
    : allMonthDates;

  // Si el usuario eligió una fecha al final del mes (ej. 31/12) pensando en el cierre del mes,
  // evitar crear solo 1 instancia y agendar todas las semanas restantes (o todo el mes).
  if (filteredDates.length <= 1 && allMonthDates.length > 1) {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const fromToday = todayIso.startsWith(`${targetPeriod}-`)
      ? getWeeklyDatesForMonth(targetPeriod, dayOfWeek, todayIso)
      : allMonthDates;
    filteredDates = fromToday.length > 1 ? fromToday : allMonthDates;
  }

  return filteredDates.map((dateStr, idx) => {
    const weekNum = allMonthDates.indexOf(dateStr) >= 0 ? allMonthDates.indexOf(dateStr) + 1 : idx + 1;
    return {
      ...baseTask,
      id: `task-wk-${targetPeriod}-s${weekNum}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nature: 'Fija Semanal',
      weeklySeriesId: seriesId,
      weeklyDayOfWeek: dayOfWeek,
      weeklyRecurrenceStopped: false,
      weekNumberInMonth: weekNum,
      monthPeriod: targetPeriod,
      startDate: dateStr,
      dueDate: dateStr,
      status: idx === 0 && baseTask.status === 'Completada' ? 'Completada' : 'No iniciada',
      completedDate: idx === 0 && baseTask.status === 'Completada' ? baseTask.completedDate : undefined,
      commentsCount: 0,
      comments: [],
    };
  });
}

export function buildDeterministicTaskSlug(area: string, title: string, assignee?: string): string {
  const raw = `${area || ''}-${assignee || ''}-${title || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `${raw.slice(0, 24)}-${hash.toString(36)}`;
}

/**
 * Encuentra el período fuente más reciente anterior a `targetPeriod` que contenga tareas
 * de la naturaleza indicada (priorizando siempre el mes inmediatamente anterior).
 */
function findSourcePeriodForNature(
  existingTasks: Task[],
  targetPeriod: string,
  nature: 'Fija Mensual' | 'Fija Semanal'
): string | null {
  const prevPeriod = getAdjacentPeriod(targetPeriod, -1);
  const candidatePeriods = new Set<string>();

  for (const t of existingTasks) {
    const tNature = t.nature || 'Fija Mensual';
    if (tNature !== nature) continue;
    const p = t.monthPeriod || '';
    if (!/^\d{4}-\d{2}$/.test(p) || p >= targetPeriod) continue;
    candidatePeriods.add(p);
  }

  if (candidatePeriods.has(prevPeriod)) return prevPeriod;
  const sortedDesc = Array.from(candidatePeriods).sort((a, b) => b.localeCompare(a));
  return sortedDesc[0] || null;
}

/**
 * Renueva / proyecta todas las tareas Fijas Semanales activas (cuya repetición no fue detenida)
 * para todas las semanas del período `targetPeriod`, usando IDs determinísticos y respetando tombstones.
 */
export function renewWeeklyFixedTasksForPeriod(
  existingTasks: Task[],
  targetPeriod: string,
  deletedTaskIds: string[] = [],
  options?: { forceRecreate?: boolean; onlySeriesId?: string }
): { updatedTasks: Task[]; addedCount: number; seriesCount: number } {
  if (!isValidPeriodString(targetPeriod)) {
    return { updatedTasks: existingTasks, addedCount: 0, seriesCount: 0 };
  }
  const forceRecreate = Boolean(options?.forceRecreate);
  const onlySeriesId = options?.onlySeriesId;
  const deletedSet = new Set(deletedTaskIds);
  const sourcePeriod = findSourcePeriodForNature(existingTasks, targetPeriod, 'Fija Semanal');

  // Recolectar series detenidas en cualquier período <= targetPeriod
  const stoppedSeriesIds = new Set(
    existingTasks
      .filter(
        t =>
          t.nature === 'Fija Semanal' &&
          t.weeklyRecurrenceStopped &&
          t.weeklySeriesId &&
          (t.monthPeriod || '2026-10') <= targetPeriod
      )
      .map(t => t.weeklySeriesId!)
  );
  const stoppedCompositeKeys = new Set(
    existingTasks
      .filter(
        t =>
          t.nature === 'Fija Semanal' &&
          t.weeklyRecurrenceStopped &&
          (t.monthPeriod || '2026-10') <= targetPeriod
      )
      .map(t => getTaskCompositeKey(t.area, t.assignee, t.title))
  );

  // Tomar series activas del período fuente (y también de targetPeriod por si se reactivó una serie en el mes actual)
  const allowedPeriods = new Set<string>([targetPeriod]);
  if (sourcePeriod) allowedPeriods.add(sourcePeriod);

  const seriesMap = new Map<string, Task>();
  const compKeyToSeriesKey = new Map<string, string>();

  // Primera pasada: registrar las que tienen weeklySeriesId explícito
  existingTasks.forEach(t => {
    if (t.nature !== 'Fija Semanal') return;
    if (!allowedPeriods.has(t.monthPeriod || '')) return;
    if (t.weeklyRecurrenceStopped) return;
    if (t.weeklySeriesId && stoppedSeriesIds.has(t.weeklySeriesId)) return;
    const compKey = getTaskCompositeKey(t.area, t.assignee, t.title);
    if (stoppedCompositeKeys.has(compKey)) return;
    if (!t.weeklySeriesId) return;

    const prev = seriesMap.get(t.weeklySeriesId);
    const isNewer =
      !prev ||
      (t.monthPeriod || '') > (prev.monthPeriod || '') ||
      ((t.monthPeriod || '') === (prev.monthPeriod || '') && (t.dueDate || '') >= (prev.dueDate || ''));
    if (isNewer) {
      seriesMap.set(t.weeklySeriesId, t);
    }
    compKeyToSeriesKey.set(compKey, t.weeklySeriesId);
  });

  // Segunda pasada: tareas semanales sin weeklySeriesId (fusionar si coinciden en compKey con una serie existente)
  existingTasks.forEach(t => {
    if (t.nature !== 'Fija Semanal') return;
    if (!allowedPeriods.has(t.monthPeriod || '')) return;
    if (t.weeklyRecurrenceStopped) return;
    if (t.weeklySeriesId) return;
    const compKey = getTaskCompositeKey(t.area, t.assignee, t.title);
    if (stoppedCompositeKeys.has(compKey)) return;
    if (compKeyToSeriesKey.has(compKey)) return;

    const prev = seriesMap.get(compKey);
    if (!prev || (t.dueDate || '') >= (prev.dueDate || '')) {
      seriesMap.set(compKey, t);
    }
  });

  if (seriesMap.size === 0) {
    return { updatedTasks: existingTasks, addedCount: 0, seriesCount: 0 };
  }

  const newWeeklyTasks: Task[] = [];
  const now = Date.now();

  seriesMap.forEach((templateTask, seriesKey) => {
    const seriesId = templateTask.weeklySeriesId || seriesKey;
    if (onlySeriesId && seriesId !== onlySeriesId && seriesKey !== onlySeriesId) return;

    const dayOfWeek =
      templateTask.weeklyDayOfWeek !== undefined
        ? templateTask.weeklyDayOfWeek
        : getDayOfWeekFromDateString(templateTask.dueDate);
    const weekDates = getWeeklyDatesForMonth(targetPeriod, dayOfWeek);
    const slug = buildDeterministicTaskSlug(templateTask.area, templateTask.title, templateTask.assignee);

    weekDates.forEach((dateStr, idx) => {
      const baseDeterministicId = `task-wk-${targetPeriod}-w${idx + 1}-${slug}`;
      if (!forceRecreate && deletedSet.has(baseDeterministicId)) return;
      const effectiveId =
        forceRecreate && deletedSet.has(baseDeterministicId)
          ? `task-wk-${targetPeriod}-w${idx + 1}-r${now.toString(36)}-${slug}`
          : baseDeterministicId;

      const alreadyExists =
        existingTasks.some(
          existing =>
            existing.id === effectiveId ||
            existing.id === baseDeterministicId ||
            (existing.nature === 'Fija Semanal' &&
              (existing.monthPeriod || '2026-10') === targetPeriod &&
              existing.dueDate === dateStr &&
              (existing.weeklySeriesId === seriesId ||
                getTaskCompositeKey(existing.area, existing.assignee, existing.title) ===
                  getTaskCompositeKey(templateTask.area, templateTask.assignee, templateTask.title)))
        ) ||
        newWeeklyTasks.some(
          added =>
            added.id === effectiveId ||
            (added.dueDate === dateStr &&
              getTaskCompositeKey(added.area, added.assignee, added.title) ===
                getTaskCompositeKey(templateTask.area, templateTask.assignee, templateTask.title))
        );

      if (!alreadyExists) {
        newWeeklyTasks.push({
          id: effectiveId,
          area: templateTask.area,
          title: templateTask.title,
          assignee: templateTask.assignee,
          assigneeEmail: templateTask.assigneeEmail,
          status: 'No iniciada',
          priority: templateTask.priority,
          nature: 'Fija Semanal',
          weeklySeriesId: seriesId,
          weeklyDayOfWeek: dayOfWeek,
          weeklyRecurrenceStopped: false,
          weekNumberInMonth: idx + 1,
          shiftType: templateTask.shiftType || 'General',
          objectiveLocation: templateTask.objectiveLocation || 'Base Central Maipú',
          monthPeriod: targetPeriod,
          startDate: dateStr,
          dueDate: dateStr,
          notes: templateTask.notes,
          category: templateTask.category || 'Administrativo',
          commentsCount: 0,
          comments: [],
          lastModifiedAction: 'Renovación automática semanal',
          updatedAtMs: now,
        });
      }
    });
  });

  return {
    updatedTasks: [...existingTasks, ...newWeeklyTasks],
    addedCount: newWeeklyTasks.length,
    seriesCount: seriesMap.size,
  };
}

/**
 * Construye las tareas Fijas Mensuales activas para `targetPeriod` a partir de las tareas reales
 * del mes inmediatamente anterior (o el período anterior más reciente con fijas mensuales),
 * usando IDs 100% determinísticos y respetando detenciones y tombstones de eliminación.
 */
function buildActiveMonthlyFixedTasksForPeriod(
  existingTasks: Task[],
  targetPeriod: string,
  deletedTaskIds: string[] = []
): Task[] {
  const [yearStr, monthStr] = targetPeriod.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const maxDaysInMonth = !isNaN(year) && !isNaN(month) ? new Date(year, month, 0).getDate() : 28;
  const deletedSet = new Set(deletedTaskIds);
  const now = Date.now();

  const clampDay = (dayStr: string): string => {
    const d = Math.min(maxDaysInMonth, Math.max(1, parseInt(dayStr, 10) || 15));
    return String(d).padStart(2, '0');
  };

  const sourcePeriod = findSourcePeriodForNature(existingTasks, targetPeriod, 'Fija Mensual');

  // Si no existe ninguna tarea previa en el sistema, usar plantilla base estándar
  if (!sourcePeriod) {
    if (existingTasks.length > 0) return [];
    return STANDARD_FIXED_TASKS_TEMPLATE.filter(
      template => !isMonthlyTaskStoppedForPeriod(template.area, template.title, targetPeriod, existingTasks)
    )
      .map(template => {
        const slug = buildDeterministicTaskSlug(template.area, template.title, template.assignee);
        const deterministicId = `task-fm-${targetPeriod}-${slug}`;
        const startDay = clampDay(template.startDate || '01');
        const dueDay = clampDay(template.dueDate || '15');
        return {
          id: deterministicId,
          area: template.area,
          title: template.title,
          assignee: template.assignee,
          assigneeEmail: template.assigneeEmail,
          status: 'No iniciada' as const,
          priority: template.priority,
          nature: 'Fija Mensual' as const,
          monthlyRecurrenceStopped: false,
          shiftType: template.shiftType || 'General',
          objectiveLocation: template.objectiveLocation || 'Base Central Maipú',
          monthPeriod: targetPeriod,
          startDate: `${yearStr}-${monthStr}-${startDay}`,
          dueDate: `${yearStr}-${monthStr}-${dueDay}`,
          notes: template.notes,
          category: template.category,
          commentsCount: 0,
          comments: [],
          lastModifiedAction: 'Renovación automática mensual',
          updatedAtMs: now,
        };
      })
      .filter(t => !deletedSet.has(t.id));
  }

  // Recolectar tareas Fijas Mensuales activas del período fuente (deduplicadas por área+responsable+título)
  const monthlyMap = new Map<string, Task>();
  existingTasks.forEach(t => {
    if ((t.nature || 'Fija Mensual') !== 'Fija Mensual') return;
    if ((t.monthPeriod || '') !== sourcePeriod) return;
    if (t.monthlyRecurrenceStopped) return;
    if (isMonthlyTaskStoppedForPeriod(t.area, t.title, targetPeriod, existingTasks)) return;

    const compKey = getTaskCompositeKey(t.area, t.assignee, t.title);
    const prev = monthlyMap.get(compKey);
    if (!prev || (t.updatedAtMs || 0) >= (prev.updatedAtMs || 0)) {
      monthlyMap.set(compKey, t);
    }
  });

  const projected: Task[] = [];
  monthlyMap.forEach(t => {
    const slug = buildDeterministicTaskSlug(t.area, t.title, t.assignee);
    const deterministicId = `task-fm-${targetPeriod}-${slug}`;
    if (deletedSet.has(deterministicId)) return;

    const rawDueParts = (t.dueDate || '').split('-');
    const dueDay = rawDueParts.length === 3 && rawDueParts[2] ? clampDay(rawDueParts[2]) : '';
    const computedDueDate = dueDay ? `${yearStr}-${monthStr}-${dueDay}` : '';

    const rawStartParts = (t.startDate || '').split('-');
    const rawStartDay = rawStartParts.length === 3 && rawStartParts[2] ? clampDay(rawStartParts[2]) : '01';
    const effectiveStartDay = dueDay && parseInt(rawStartDay, 10) > parseInt(dueDay, 10) ? '01' : rawStartDay;

    projected.push({
      id: deterministicId,
      area: t.area,
      title: t.title,
      assignee: t.assignee,
      assigneeEmail: t.assigneeEmail,
      status: 'No iniciada',
      priority: t.priority,
      nature: 'Fija Mensual',
      monthlyRecurrenceStopped: false,
      shiftType: t.shiftType || 'General',
      objectiveLocation: t.objectiveLocation || 'Base Central Maipú',
      monthPeriod: targetPeriod,
      startDate: `${yearStr}-${monthStr}-${effectiveStartDay}`,
      dueDate: computedDueDate,
      notes: t.notes,
      category: t.category,
      commentsCount: 0,
      comments: [],
      lastModifiedAction: 'Renovación automática mensual',
      updatedAtMs: now,
    });
  });

  return projected;
}

/**
 * Proyecta de forma NO DESTRUCTIVA todas las tareas Fijas Mensuales y Fijas Semanales activas
 * del mes anterior hacia `targetPeriod`. Preserva todas las tareas existentes del mes
 * (variables, imprevistos, completadas, etc.) y jamás duplica ni resucita tareas borradas.
 */
export function projectActiveFixedTasksForPeriod(
  existingTasks: Task[],
  targetPeriod: string,
  deletedTaskIds: string[] = []
): {
  updatedTasks: Task[];
  monthlyAddedCount: number;
  weeklyAddedCount: number;
  totalAddedCount: number;
} {
  if (!isValidPeriodString(targetPeriod)) {
    return {
      updatedTasks: existingTasks,
      monthlyAddedCount: 0,
      weeklyAddedCount: 0,
      totalAddedCount: 0,
    };
  }
  const candidatesMonthly = buildActiveMonthlyFixedTasksForPeriod(existingTasks, targetPeriod, deletedTaskIds);
  const existingInTarget = existingTasks.filter(t => (t.monthPeriod || '') === targetPeriod);

  const missingMonthly = candidatesMonthly.filter(cand => {
    const candCompKey = getTaskCompositeKey(cand.area, cand.assignee, cand.title);
    const candAreaTitle = getMonthlyTaskSeriesKey(cand.area, cand.title);
    return !existingInTarget.some(
      ex =>
        ex.id === cand.id ||
        getTaskCompositeKey(ex.area, ex.assignee, ex.title) === candCompKey ||
        ((ex.nature || 'Fija Mensual') === 'Fija Mensual' &&
          getMonthlyTaskSeriesKey(ex.area, ex.title) === candAreaTitle &&
          (ex.assignee || '').trim().toLowerCase() === (cand.assignee || '').trim().toLowerCase())
    );
  });

  const withMonthly = [...existingTasks, ...missingMonthly];
  const weeklyRes = renewWeeklyFixedTasksForPeriod(withMonthly, targetPeriod, deletedTaskIds);

  return {
    updatedTasks: weeklyRes.updatedTasks,
    monthlyAddedCount: missingMonthly.length,
    weeklyAddedCount: weeklyRes.addedCount,
    totalAddedCount: missingMonthly.length + weeklyRes.addedCount,
  };
}

export function ensureMonthTasks(existingTasks: Task[], _targetPeriod: string): Task[] {
  return existingTasks;
}

/**
 * Limpieza destructiva (solo usada por el botón explícito "Limpiar Mes" de Gerencia):
 * elimina las tareas del período y deja únicamente las tareas fijas activas renovadas.
 */
export function resetMonthToStandardFixedTasks(
  existingTasks: Task[],
  targetPeriod: string,
  deletedTaskIds: string[] = []
): Task[] {
  const otherMonthTasks = existingTasks.filter(t => (t.monthPeriod || '2026-10') !== targetPeriod);
  const cleanFixedTasks = buildActiveMonthlyFixedTasksForPeriod(existingTasks, targetPeriod, deletedTaskIds);
  const baseWithMonthly = [...otherMonthTasks, ...cleanFixedTasks];
  const { updatedTasks } = renewWeeklyFixedTasksForPeriod(baseWithMonthly, targetPeriod, deletedTaskIds);
  return updatedTasks;
}

export function ensureMonthHasFixedTasks(period: string, tasks: Task[]): Task[] {
  return ensureMonthTasks(tasks, period);
}

export function renewMonthFixedTasks(
  period: string,
  tasks: Task[],
  deletedTaskIds: string[] = []
): Task[] {
  return projectActiveFixedTasksForPeriod(tasks, period, deletedTaskIds).updatedTasks;
}
