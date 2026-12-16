import React, { useState, useEffect, useMemo } from 'react';
import { Task, Expense, UserPersona, AreaType, ExecutiveReportData, ShiftType } from '../types';
import {
  calculateDaysRemaining,
  formatCurrencyARS,
  formatDateLocale,
  formatPeriodName,
  isTaskInPeriod,
  doesSupervisionTaskMatchSupervisor
} from '../utils/dateUtils';
import {
  ADMIN_SHEETS_MUTATION_EVENT,
  getInformesForPeriod,
  computeAreaInformesImpact,
  computeGlobalInformesImpact,
  formatMetricNumber,
  roundMetric,
} from '../utils/informesMetricsService';
import { subscribeToCloudSync } from '../utils/cloudSyncService';
import { exportExecutiveReportToPDF, exportTasksToPDF } from '../utils/pdfExportUtils';
import { exportExecutiveReportToCSV, exportTasksToCSV } from '../utils/exportUtils';
import {
  FileText,
  FileSpreadsheet,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  TrendingUp,
  DollarSign,
  Users,
  Briefcase,
  Building,
  Award,
  Layers,
  ChevronRight,
  Sparkles,
  Calendar,
  BarChart3,
  Filter,
  ArrowUpDown,
  Flame,
  AlertCircle,
  HelpCircle,
  Activity,
  Compass
} from 'lucide-react';
import { InvictLogo } from './InvictLogo';

interface ExecutiveReportsViewProps {
  tasks: Task[];
  expenses: Expense[];
  currentPeriod: string;
  onPeriodChange: (period: string) => void;
  currentUser: UserPersona;
  allPersonas: UserPersona[];
  onSelectTask?: (task: Task) => void;
}

const DEFAULT_POST_METADATA: Record<AreaType, { name: string; fallbackOfficer: string; color: string }> = {
  OPERACIONES: { name: 'Operaciones (Puestos & Guardias)', fallbackOfficer: 'Kevin Lorenzo', color: '#BE2629' },
  SUPERVISIÓN: { name: 'Supervisión en Terreno', fallbackOfficer: 'Bilbao / Tejera', color: '#F59E0B' },
  RRHH: { name: 'Recursos Humanos', fallbackOfficer: 'Pilar', color: '#10B981' },
  ADM: { name: 'Administración', fallbackOfficer: 'Giuliana', color: '#3B82F6' },
  AUX_ADM: { name: 'Auxiliar Administrativo', fallbackOfficer: 'Kevin', color: '#06B6D4' },
  SELECCION: { name: 'Selección de Personal', fallbackOfficer: 'Mariana', color: '#A855F7' },
  SUB_GERENCIA: { name: 'Sub Gerencia / Vicepresidencia', fallbackOfficer: 'Laura', color: '#F43F5E' },
  GERENCIA: { name: 'Gerencia General (C-Level)', fallbackOfficer: 'Yamila / Domingo', color: '#BE2629' },
  TODOS: { name: 'Consolidado General', fallbackOfficer: 'Directorio', color: '#94A3B8' },
};

export const ExecutiveReportsView: React.FC<ExecutiveReportsViewProps> = ({
  tasks,
  expenses,
  currentPeriod,
  onPeriodChange,
  currentUser,
  allPersonas,
  onSelectTask,
}) => {
  const [selectedObjectiveFilter, setSelectedObjectiveFilter] = useState<string>('TODOS');
  const [workloadFilter, setWorkloadFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'HEALTHY'>('ALL');
  const [workloadSort, setWorkloadSort] = useState<'LOAD_DESC' | 'BOTTLENECK_FIRST' | 'RATE_ASC' | 'NAME'>('LOAD_DESC');
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [informesVersion, setInformesVersion] = useState(0);

  useEffect(() => {
    const refresh = () => setInformesVersion((v) => v + 1);
    window.addEventListener(ADMIN_SHEETS_MUTATION_EVENT, refresh);
    window.addEventListener('storage', refresh);
    const unsub = subscribeToCloudSync((payload) => {
      if (payload.type === 'SHEET_MUTATION' || payload.type === 'FULL_STATE_SYNC' || payload.stateSnapshot) {
        refresh();
      }
    });
    return () => {
      window.removeEventListener(ADMIN_SHEETS_MUTATION_EVENT, refresh);
      window.removeEventListener('storage', refresh);
      unsub();
    };
  }, []);

  const periodInformes = useMemo(
    () => getInformesForPeriod(currentPeriod),
    [currentPeriod, informesVersion]
  );
  const globalInformesImpact = useMemo(
    () => computeGlobalInformesImpact(periodInformes),
    [periodInformes]
  );

  const isGerencia = Boolean(
    currentUser && (currentUser.department === 'GERENCIA' || currentUser.profileType === 'GERENTE')
  );

  // Filter for period (and strictly exclude GERENCIA tasks/expenses for non-Gerencia users)
  const periodTasks = tasks.filter(t => {
    if (!isGerencia && t.area === 'GERENCIA') return false;
    return isTaskInPeriod(t, currentPeriod);
  });
  const allowedExpenses = isGerencia
    ? expenses
    : expenses.filter(e => e.category !== 'Multas REPRIV' && e.category !== 'Telefonía y Conectividad' && !e.responsible.toLowerCase().includes('gerencia'));
  const periodExpenses = allowedExpenses.filter(e => e.date.startsWith(currentPeriod));
  const effectiveExpenses = periodExpenses.length > 0 ? periodExpenses : allowedExpenses;

  // Compute metrics (combining Matriz tasks + Informes Enviados impact for AUX_ADM & OPERACIONES)
  const totalTasks = periodTasks.length;
  const completedTasks = periodTasks.filter(t => t.status === 'Completada').length;
  const inProgressTasks = periodTasks.filter(t => t.status === 'En curso').length;
  const notStartedTasks = periodTasks.filter(t => t.status === 'No iniciada').length;

  const totalCombinedGestiones = roundMetric(totalTasks + globalInformesImpact.addedTotal);
  const completedCombinedGestiones = roundMetric(completedTasks + globalInformesImpact.addedCompleted);

  let overdueTasks = 0;
  let urgentTasks = 0;
  periodTasks.forEach(t => {
    if (t.priority === 'Urgente') urgentTasks++;
    if (t.status !== 'Completada') {
      const { status } = calculateDaysRemaining(t.dueDate, t.completedDate);
      if (status === 'vencida') overdueTasks++;
    }
  });

  const complianceRate = totalCombinedGestiones > 0
    ? Math.round((completedCombinedGestiones / totalCombinedGestiones) * 100)
    : 0;
  const totalExpenseAmount = effectiveExpenses.reduce((sum, e) => sum + e.amount, 0);
  const budgetUtilization = Math.round((totalExpenseAmount / 3200000) * 100);

  const supervisionTasks = periodTasks.filter(t => t.area === 'SUPERVISIÓN');
  const supervisionCompleted = supervisionTasks.filter(t => t.status === 'Completada').length;
  const supervisionRate = supervisionTasks.length > 0 ? Math.round((supervisionCompleted / supervisionTasks.length) * 100) : 0;

  // Area Breakdown calculation
  // Helper to dynamically get the current assigned officer name(s) from allPersonas
  const getOfficerForArea = (area: AreaType): string => {
    const meta = DEFAULT_POST_METADATA[area];
    if (!allPersonas || allPersonas.length === 0) return meta?.fallbackOfficer || '';
    const matches = allPersonas.filter(p => p.department === area);
    if (matches.length > 0) {
      return Array.from(new Set(matches.map(p => p.name))).join(' / ');
    }
    return meta?.fallbackOfficer || '';
  };

  const dynamicPostNames: Record<AreaType, { name: string; officer: string; color: string }> = {
    OPERACIONES: { name: DEFAULT_POST_METADATA.OPERACIONES.name, officer: getOfficerForArea('OPERACIONES'), color: DEFAULT_POST_METADATA.OPERACIONES.color },
    SUPERVISIÓN: { name: DEFAULT_POST_METADATA.SUPERVISIÓN.name, officer: getOfficerForArea('SUPERVISIÓN'), color: DEFAULT_POST_METADATA.SUPERVISIÓN.color },
    RRHH: { name: DEFAULT_POST_METADATA.RRHH.name, officer: getOfficerForArea('RRHH'), color: DEFAULT_POST_METADATA.RRHH.color },
    ADM: { name: DEFAULT_POST_METADATA.ADM.name, officer: getOfficerForArea('ADM'), color: DEFAULT_POST_METADATA.ADM.color },
    AUX_ADM: { name: DEFAULT_POST_METADATA.AUX_ADM.name, officer: getOfficerForArea('AUX_ADM'), color: DEFAULT_POST_METADATA.AUX_ADM.color },
    SELECCION: { name: DEFAULT_POST_METADATA.SELECCION.name, officer: getOfficerForArea('SELECCION'), color: DEFAULT_POST_METADATA.SELECCION.color },
    SUB_GERENCIA: { name: DEFAULT_POST_METADATA.SUB_GERENCIA.name, officer: getOfficerForArea('SUB_GERENCIA'), color: DEFAULT_POST_METADATA.SUB_GERENCIA.color },
    GERENCIA: { name: DEFAULT_POST_METADATA.GERENCIA.name, officer: getOfficerForArea('GERENCIA'), color: DEFAULT_POST_METADATA.GERENCIA.color },
    TODOS: { name: DEFAULT_POST_METADATA.TODOS.name, officer: 'Directorio', color: DEFAULT_POST_METADATA.TODOS.color },
  };

  const areas: AreaType[] = isGerencia
    ? ['OPERACIONES', 'SUPERVISIÓN', 'RRHH', 'ADM', 'AUX_ADM', 'SELECCION', 'SUB_GERENCIA', 'GERENCIA']
    : ['OPERACIONES', 'SUPERVISIÓN', 'RRHH', 'ADM', 'AUX_ADM', 'SELECCION', 'SUB_GERENCIA'];
  const areaBreakdown = areas.map(areaKey => {
    const aTasks = periodTasks.filter(t => t.area === areaKey);
    const taskTotal = aTasks.length;
    const taskCompleted = aTasks.filter(t => t.status === 'Completada').length;
    const inProgress = aTasks.filter(t => t.status === 'En curso').length;
    const notStarted = aTasks.filter(t => t.status !== 'Completada' && t.status !== 'En curso').length;
    let overdue = 0;
    aTasks.forEach(t => {
      if (t.status !== 'Completada') {
        const { status } = calculateDaysRemaining(t.dueDate, t.completedDate);
        if (status === 'vencida') overdue++;
      }
    });
    const infImpact = computeAreaInformesImpact(areaKey, periodInformes);
    const total = roundMetric(taskTotal + infImpact.addedTotal);
    const completed = roundMetric(taskCompleted + infImpact.addedCompleted);
    const pending = roundMetric(Math.max(0, total - completed));
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      area: areaKey,
      areaName: dynamicPostNames[areaKey].name,
      responsible: dynamicPostNames[areaKey].officer,
      total,
      completed,
      inProgress,
      notStarted,
      pending,
      overdue,
      rate,
    };
  });

  // Priority Breakdown calculation (replacing turnos since all staff work in same office)
  const priorities: Array<Task['priority']> = ['Urgente', 'Alta', 'Normal', 'Baja'];
  const priorityBreakdown = priorities.map(priority => {
    const pTasks = periodTasks.filter(t => t.priority === priority);
    const total = pTasks.length;
    const completed = pTasks.filter(t => t.status === 'Completada').length;
    return {
      priority,
      total,
      completed,
      active: total - completed,
    };
  });

  // --- WORKLOAD COMPARISON PER INDIVIDUAL COLLABORATOR (100% SYNCHRONIZED WITH MATRIX & BY USER) ---
  const individualCollaboratorsList: UserPersona[] = React.useMemo(() => {
    const result: UserPersona[] = [];
    for (const areaKey of areas) {
      const matching = (allPersonas || []).filter((p) => p.department === areaKey);
      if (areaKey === 'SUPERVISIÓN') {
        // En Supervisión siempre separar por usuario individual (Carlos Bilbao y Pablo Tejera)
        if (matching.length > 0) {
          matching.forEach((sup) => result.push(sup));
        } else {
          result.push(
            {
              id: 'p-bilbao',
              name: 'Carlos Bilbao',
              role: 'Supervisor',
              department: 'SUPERVISIÓN',
              email: 'carlos.bilbao@invictsecurity.com.ar',
              avatarBg: 'bg-stone-700',
              profileType: 'supervisión',
            },
            {
              id: 'p-tejera',
              name: 'Pablo Tejera',
              role: 'Supervisor',
              department: 'SUPERVISIÓN',
              email: 'pablo.tejera@invictsecurity.com.ar',
              avatarBg: 'bg-stone-800',
              profileType: 'supervisión',
            }
          );
        }
      } else {
        const primary = matching[0];
        if (primary) {
          result.push(primary);
        } else {
          result.push({
            id: `post-${areaKey}`,
            name: dynamicPostNames[areaKey].officer,
            role: dynamicPostNames[areaKey].name,
            department: areaKey,
            email: `${areaKey.toLowerCase()}@invictsecurity.com.ar`,
            avatarBg: 'bg-slate-700',
            profileType: 'operaciones',
          });
        }
      }
    }
    return result;
  }, [areas, allPersonas]);

  const collaboratorWorkloadRaw = individualCollaboratorsList.map((persona) => {
    const assignedTasks = periodTasks.filter((t) => {
      if (t.area !== persona.department) return false;
      if (persona.department === 'SUPERVISIÓN') {
        return doesSupervisionTaskMatchSupervisor(t, persona);
      }
      return true;
    });
    const taskTotal = assignedTasks.length;
    const taskCompleted = assignedTasks.filter(t => t.status === 'Completada').length;
    const inProgress = assignedTasks.filter(t => t.status === 'En curso').length;
    const notStarted = assignedTasks.filter(t => t.status !== 'Completada' && t.status !== 'En curso').length;
    let overdue = 0;
    assignedTasks.forEach(t => {
      if (t.status !== 'Completada') {
        const { status } = calculateDaysRemaining(t.dueDate, t.completedDate);
        if (status === 'vencida') overdue++;
      }
    });

    const informesImpact = computeAreaInformesImpact(persona.department, periodInformes);
    const total = roundMetric(taskTotal + informesImpact.addedTotal);
    const completed = roundMetric(taskCompleted + informesImpact.addedCompleted);
    const pending = roundMetric(Math.max(0, total - completed));
    const rate = total > 0 ? Math.round((completed / total) * 100) : 100;

    // Clasificación real en 4 niveles bien diferenciados (solo ROJO cuando existe peligro / cuello de botella real)
    type WorkloadCondition = 'CRITICAL' | 'WARNING' | 'STABLE' | 'OPTIMAL';
    let bottleneckSeverity: WorkloadCondition = 'STABLE';
    let conditionLabel = 'Estable';
    let bottleneckDiagnostic = `Ritmo estable: 0 tareas vencidas y ${rate}% de eficacia dentro de los plazos previstos.`;

    if (total === 0) {
      bottleneckSeverity = 'OPTIMAL';
      conditionLabel = 'Óptimo';
      bottleneckDiagnostic = 'Sin carga pendiente en el período actual.';
    } else if (overdue >= 3 || (overdue >= 1 && rate < 50) || (total >= 5 && rate < 40)) {
      bottleneckSeverity = 'CRITICAL';
      conditionLabel = 'Peligro · Cuello de Botella';
      const reasons: string[] = [];
      if (overdue >= 3) {
        reasons.push(`${overdue} tarea(s) vencida(s) con mora acumulada`);
      } else if (overdue >= 1) {
        reasons.push(`${overdue} tarea(s) vencida(s)`);
      }
      if (rate < 50) {
        reasons.push(`eficacia crítica del ${rate}% (${formatMetricNumber(pending)} pendientes de ${formatMetricNumber(total)})`);
      }
      bottleneckDiagnostic = `Peligro operativo: ${reasons.join(' y ')} — requiere redistribución o intervención inmediata.`;
    } else if (overdue >= 1 || (total >= 5 && rate < 60)) {
      bottleneckSeverity = 'WARNING';
      conditionLabel = 'En Atención';
      if (overdue >= 1) {
        bottleneckDiagnostic = `Requiere seguimiento: ${overdue} tarea(s) vencida(s) (eficacia ${rate}%) — regularizar mora para volver a estado estable.`;
      } else {
        bottleneckDiagnostic = `Volumen exigente (${formatMetricNumber(total)} gestiones) con avance intermedio (${rate}%), sin tareas vencidas aún.`;
      }
    } else if (rate >= 75) {
      bottleneckSeverity = 'OPTIMAL';
      conditionLabel = 'Óptimo';
      bottleneckDiagnostic = `Desempeño óptimo: ${rate}% de eficacia y 0 tareas vencidas (${formatMetricNumber(completed)} de ${formatMetricNumber(total)} resueltas).`;
    } else {
      bottleneckSeverity = 'STABLE';
      conditionLabel = 'Estable';
      bottleneckDiagnostic = `Ritmo estable: 0 tareas vencidas y ${rate}% de eficacia dentro de los plazos vigentes.`;
    }

    const isBottleneck = bottleneckSeverity === 'CRITICAL';

    return {
      persona,
      taskTotal,
      taskCompleted,
      informesImpact,
      total,
      completed,
      pending,
      inProgress,
      notStarted,
      overdue,
      rate,
      isBottleneck,
      bottleneckSeverity,
      conditionLabel,
      bottleneckDiagnostic,
    };
  });

  const severityOrder: Record<'CRITICAL' | 'WARNING' | 'STABLE' | 'OPTIMAL', number> = {
    CRITICAL: 0,
    WARNING: 1,
    STABLE: 2,
    OPTIMAL: 3,
  };

  // Filter and sort collaborator workload
  let filteredCollaborators = collaboratorWorkloadRaw.filter(c => {
    if (workloadFilter === 'CRITICAL') return c.bottleneckSeverity === 'CRITICAL';
    if (workloadFilter === 'WARNING') return c.bottleneckSeverity === 'WARNING';
    if (workloadFilter === 'HEALTHY') {
      return c.bottleneckSeverity === 'OPTIMAL' || c.bottleneckSeverity === 'STABLE';
    }
    return true;
  });

  filteredCollaborators.sort((a, b) => {
    if (workloadSort === 'LOAD_DESC') return b.total - a.total;
    if (workloadSort === 'BOTTLENECK_FIRST') {
      const diffSev = severityOrder[a.bottleneckSeverity] - severityOrder[b.bottleneckSeverity];
      if (diffSev !== 0) return diffSev;
      if (b.overdue !== a.overdue) return b.overdue - a.overdue;
      return a.rate - b.rate;
    }
    if (workloadSort === 'RATE_ASC') return a.rate - b.rate;
    return a.persona.name.localeCompare(b.persona.name);
  });

  const maxCollaboratorTasks = Math.max(...collaboratorWorkloadRaw.map(c => c.total), 1);
  const criticalCollaborators = collaboratorWorkloadRaw.filter(c => c.bottleneckSeverity === 'CRITICAL');
  const warningCollaborators = collaboratorWorkloadRaw.filter(c => c.bottleneckSeverity === 'WARNING');
  const healthyCollaborators = collaboratorWorkloadRaw.filter(
    c => c.bottleneckSeverity === 'OPTIMAL' || c.bottleneckSeverity === 'STABLE'
  );
  const totalBottlenecks = criticalCollaborators.length;
  const topLoadedCollaborator = [...collaboratorWorkloadRaw].sort((a, b) => b.total - a.total)[0];

  const reportData: ExecutiveReportData = {
    period: currentPeriod,
    periodName: formatPeriodName(currentPeriod),
    generatedDate: new Date().toLocaleDateString('es-AR'),
    generatedBy: `${currentUser.name} (${currentUser.role})`,
    totalTasks: totalCombinedGestiones,
    completedTasks: completedCombinedGestiones,
    inProgressTasks,
    overdueTasks,
    urgentTasks,
    complianceRate,
    totalExpenses: totalExpenseAmount,
    budgetUtilization,
    areaBreakdown,
    shiftBreakdown: [],
  };

  const handleDownloadPDF = () => {
    const filename = `INVICT_Informe_Ejecutivo_${currentPeriod}.pdf`;
    exportExecutiveReportToPDF(reportData, periodTasks, effectiveExpenses, filename);
    setReportFeedback(`Informe Ejecutivo en PDF (${filename}) generado con membrete oficial.`);
    setTimeout(() => setReportFeedback(null), 5000);
  };

  const handleDownloadCSV = () => {
    const filename = `INVICT_Informe_Ejecutivo_${currentPeriod}.csv`;
    exportExecutiveReportToCSV(reportData, periodTasks, effectiveExpenses, filename);
    setReportFeedback(`Planilla CSV de auditoría ejecutiva (${filename}) descargada.`);
    setTimeout(() => setReportFeedback(null), 5000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 bg-gradient-to-r from-[#121622] via-[#161c29] to-[#121622] border border-[#232d42] rounded-2xl shadow-xl">
        <div className="flex items-start gap-3.5">
          <InvictLogo size="sm" variant="isotype" />
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#BE2629]/20 text-[#BE2629] border border-[#BE2629]/40 rounded">
                Auditoría C-Level
              </span>
              <span className="text-xs text-slate-300 font-semibold">{formatPeriodName(currentPeriod)}</span>
              <span className="text-[10px] text-emerald-400 font-mono px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/60">
                Membrete Oficial
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Informes Ejecutivos & Comparativa de Carga
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 max-w-2xl leading-relaxed">
              Consolidación mensual de indicadores para Dirección General: balance de carga de trabajo individual vs. completadas, identificación de cuellos de botella y control general de oficina central.
            </p>
          </div>
        </div>

        {/* Quick Export Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
          <button
            onClick={handleDownloadCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#161c28] hover:bg-[#20283a] text-emerald-300 border border-emerald-800/60 rounded-xl text-xs font-bold transition-all active:scale-95 shadow cursor-pointer"
            title="Exportar archivo CSV enriquecido para Excel"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Planilla CSV</span>
          </button>
          <button
            onClick={handleDownloadPDF}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#BE2629] to-[#d32f32] hover:brightness-110 text-white rounded-xl text-xs font-bold shadow-lg shadow-red-950/50 transition-all active:scale-95 cursor-pointer"
            title="Descargar reporte formal en PDF de 3 páginas con sellos institucionales"
          >
            <FileText className="w-4 h-4" />
            <span>Descargar Informe PDF</span>
          </button>
          <button
            onClick={handlePrint}
            className="p-2 bg-[#161c28] hover:bg-[#20283a] text-slate-300 hover:text-white border border-[#253046] rounded-xl text-xs transition-colors cursor-pointer"
            title="Imprimir vista de informe"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Success Notification */}
      {reportFeedback && (
        <div className="p-3 bg-emerald-950/80 border border-emerald-700/80 rounded-xl text-emerald-200 text-xs flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{reportFeedback}</span>
          </div>
          <span className="text-[10px] font-mono text-emerald-400">Verificado</span>
        </div>
      )}

      {/* 3 Main Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* KPI 1 */}
        <div className="p-5 bg-[#121620] border border-[#22293b] rounded-2xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Cumplimiento Global</span>
            <div className="p-2 rounded-xl bg-emerald-950/50 border border-emerald-800/50 text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono text-white tabular-nums">
              {complianceRate}%
            </span>
            <span className="text-xs text-slate-400">
              ({formatMetricNumber(completedCombinedGestiones)}/{formatMetricNumber(totalCombinedGestiones)} gestiones)
            </span>
          </div>
          <div className="w-full bg-[#1b2232] h-2 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${complianceRate}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 font-mono">
            <span>En curso: {inProgressTasks}</span>
            <span>Sin iniciar: {notStartedTasks}</span>
          </div>
          {periodInformes.length > 0 && (
            <div className="mt-1.5 text-[10px] text-cyan-300/90 font-mono truncate">
              Incluye {periodInformes.length} inf. enviado(s) ({globalInformesImpact.closedCount} cerrado(s))
            </div>
          )}
        </div>

        {/* KPI 2 */}
        <div className="p-5 bg-[#121620] border border-[#22293b] rounded-2xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Cuellos de Botella</span>
            <div className="p-2 rounded-xl bg-red-950/50 border border-red-800/50 text-red-400">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono text-red-400 tabular-nums">
              {totalBottlenecks}
            </span>
            <span className="text-xs text-slate-400">
              perfiles en riesgo ({overdueTasks} vencidas)
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-3 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              {totalBottlenecks === 0
                ? 'Flujo operativo sin cuellos de botella'
                : 'Requiere redistribución de tareas por Gerencia'}
            </span>
          </p>
          <div className="text-[11px] text-red-400 font-semibold mt-2">
            {totalBottlenecks === 0 ? 'Capacidad de respuesta óptima' : 'Atención en tareas y puestos críticos'}
          </div>
        </div>

        {/* KPI 3: Sector Supervisión */}
        <div className="p-5 bg-[#121620] border border-[#22293b] rounded-2xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Sector Supervisión</span>
            <div className="p-2 rounded-xl bg-amber-950/50 border border-amber-800/50 text-amber-400">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono text-white tabular-nums">
              {supervisionRate}%
            </span>
            <span className="text-xs text-slate-400">
              ({supervisionCompleted}/{supervisionTasks.length} resueltas)
            </span>
          </div>
          <div className="w-full bg-[#1b2232] h-2 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-amber-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${supervisionRate}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 font-mono">
            <span>Móviles y rondas</span>
            <span className="text-amber-300 font-semibold">Métricas segregadas</span>
          </div>
        </div>
      </div>

      {/* --- COMPARATIVE WORKLOAD BAR CHART BY INDIVIDUAL COLLABORATOR --- */}
      <div className="bg-[#121620] border border-[#232d42] rounded-2xl shadow-xl overflow-hidden">
        {/* Section Header with Controls */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#141926] via-[#182030] to-[#141926] border-b border-[#252f44] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#BE2629]/20 text-[#BE2629] border border-[#BE2629]/40 mt-0.5">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                  Comparativa de Carga de Trabajo & Detección de Cuellos de Botella
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-blue-950 text-blue-300 border border-blue-800">
                  Por Colaborador Individual
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 max-w-3xl">
                Gráfico de barras comparativo de <strong>Tareas Totales Asignadas</strong> vs. <strong>Tareas Completadas</strong> para identificar asimetrías de volumen, saturación operativa y puestos en riesgo.
              </p>
            </div>
          </div>

          {/* Interactive Filters & Sorters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center bg-[#0d1017] p-1 rounded-xl border border-[#222a3d] text-xs gap-1">
              <button
                type="button"
                onClick={() => setWorkloadFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  workloadFilter === 'ALL'
                    ? 'bg-slate-200 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Todos ({collaboratorWorkloadRaw.length})
              </button>
              <button
                type="button"
                onClick={() => setWorkloadFilter('CRITICAL')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  workloadFilter === 'CRITICAL'
                    ? 'bg-red-600 text-white shadow'
                    : 'text-red-300/80 hover:text-red-200'
                }`}
              >
                <Flame className="w-3 h-3" />
                <span>Peligro ({criticalCollaborators.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkloadFilter('WARNING')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  workloadFilter === 'WARNING'
                    ? 'bg-amber-500 text-black shadow'
                    : 'text-amber-300/80 hover:text-amber-200'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Atención ({warningCollaborators.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkloadFilter('HEALTHY')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  workloadFilter === 'HEALTHY'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-emerald-300/80 hover:text-emerald-200'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Óptimos / Estables ({healthyCollaborators.length})</span>
              </button>
            </div>

            <select
              value={workloadSort}
              onChange={(e) => setWorkloadSort(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-[#0d1017] border border-[#222a3d] text-xs font-semibold text-slate-200 focus:outline-none focus:border-[#BE2629] cursor-pointer"
            >
              <option value="LOAD_DESC">Ordenar: Mayor Carga Total</option>
              <option value="BOTTLENECK_FIRST">Ordenar: Peligro / Cuellos de Botella Primero</option>
              <option value="RATE_ASC">Ordenar: Menor Eficacia (% Cumplimiento)</option>
              <option value="NAME">Ordenar: Alfabético</option>
            </select>
          </div>
        </div>

        {/* Legend */}
        <div className="px-5 py-3 bg-[#0e121a] border-b border-[#1c2333] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#3b82f6] shadow" />
              <span className="font-semibold text-slate-300">Totales</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#10b981] shadow" />
              <span className="font-semibold text-slate-300">Completadas</span>
            </div>
            <span className="text-slate-600 hidden sm:inline">|</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
              <span className="font-semibold text-red-400">Rojo: Peligro / Cuello de Botella</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="font-semibold text-amber-300">Ámbar: En Atención</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
              <span className="font-semibold text-sky-300">Azul: Estable</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="font-semibold text-emerald-300">Verde: Óptimo</span>
            </div>
          </div>

          {topLoadedCollaborator && (
            <div className="text-[11px] font-mono text-slate-400">
              Mayor Carga: <strong className="text-white">{topLoadedCollaborator.persona.name}</strong> ({formatMetricNumber(topLoadedCollaborator.total)} gestiones)
            </div>
          )}
        </div>

        {/* Comparative Bars List */}
        <div className="p-5 space-y-4">
          {filteredCollaborators.map((item) => {
            const totalWidthPct = Math.max(Math.round((item.total / maxCollaboratorTasks) * 100), 4);
            const completedWidthPct = Math.max(Math.round((item.completed / maxCollaboratorTasks) * 100), item.completed > 0 ? 4 : 0);

            const conditionTheme =
              item.bottleneckSeverity === 'CRITICAL'
                ? {
                    card: 'bg-gradient-to-r from-red-950/35 via-[#1a131c] to-[#121620] border-red-500/70 shadow-lg shadow-red-950/30',
                    badge: 'bg-red-950/90 text-red-200 border border-red-500/80 animate-pulse',
                    footerIcon: 'text-red-400',
                    footerText: 'text-red-300 font-semibold',
                  }
                : item.bottleneckSeverity === 'WARNING'
                ? {
                    card: 'bg-gradient-to-r from-amber-950/25 via-[#181720] to-[#121620] border-amber-500/60 shadow-md',
                    badge: 'bg-amber-950/90 text-amber-200 border border-amber-500/70',
                    footerIcon: 'text-amber-400',
                    footerText: 'text-amber-200 font-semibold',
                  }
                : item.bottleneckSeverity === 'OPTIMAL'
                ? {
                    card: 'bg-gradient-to-r from-emerald-950/25 via-[#121b20] to-[#121620] border-emerald-600/60 shadow-sm',
                    badge: 'bg-emerald-950/90 text-emerald-200 border border-emerald-500/70',
                    footerIcon: 'text-emerald-400',
                    footerText: 'text-emerald-300 font-semibold',
                  }
                : {
                    card: 'bg-gradient-to-r from-sky-950/20 via-[#141925] to-[#121620] border-sky-700/50',
                    badge: 'bg-sky-950/90 text-sky-200 border border-sky-600/70',
                    footerIcon: 'text-sky-400',
                    footerText: 'text-sky-200 font-medium',
                  };

            return (
              <div
                key={item.persona.id}
                className={`p-4 rounded-2xl border transition-all ${conditionTheme.card}`}
              >
                {/* Header row: Collaborator Info & Status Badge */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 shadow ${item.persona.avatarBg}`}>
                      {item.persona.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-white text-sm">
                          {item.persona.name}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-[#222a3d] text-slate-300 border border-[#2d3850]">
                          {item.persona.department}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${conditionTheme.badge}`}
                        >
                          {item.bottleneckSeverity === 'CRITICAL' && <Flame className="w-3 h-3 text-red-400" />}
                          {item.bottleneckSeverity === 'WARNING' && <AlertTriangle className="w-3 h-3 text-amber-400" />}
                          {item.bottleneckSeverity === 'OPTIMAL' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                          {item.bottleneckSeverity === 'STABLE' && <ShieldCheck className="w-3 h-3 text-sky-400" />}
                          <span>{item.conditionLabel}</span>
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {item.persona.role} · <span className="font-mono text-slate-400">{item.persona.email}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Scorecard */}
                  <div className="flex items-center gap-3 text-right self-end sm:self-center font-mono">
                    <div>
                      <span className="text-xs text-slate-400 block font-sans">Eficacia</span>
                      <span className={`text-sm font-black ${item.rate >= 75 ? 'text-emerald-400' : (item.rate >= 60 ? 'text-sky-400' : (item.rate >= 40 ? 'text-amber-400' : 'text-red-400'))}`}>
                        {item.rate}%
                      </span>
                    </div>
                    <div className="h-6 w-px bg-white/10" />
                    <div>
                      <span className="text-xs text-slate-400 block font-sans">Vencidas</span>
                      <span className={`text-sm font-black ${item.overdue >= 3 ? 'text-red-400' : item.overdue > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {item.overdue}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Paired Bar Chart Visualization */}
                <div className="space-y-2 mt-2 pt-2 border-t border-white/5">
                  {/* Bar 1: Total Tasks */}
                  <div className="flex items-center gap-3">
                    <span className="w-28 text-[11px] font-bold text-slate-400 shrink-0 text-right">
                      Totales ({formatMetricNumber(item.total)}):
                    </span>
                    <div className="flex-1 bg-[#0b0e14] h-5 rounded-lg p-0.5 overflow-hidden flex items-center">
                      <div
                        className="h-full bg-gradient-to-r from-blue-600 to-blue-500 rounded-md transition-all duration-500 flex items-center justify-end px-2"
                        style={{ width: `${totalWidthPct}%` }}
                      >
                        <span className="text-[10px] font-mono font-bold text-white drop-shadow">
                          {formatMetricNumber(item.total)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bar 2: Completed Tasks */}
                  <div className="flex items-center gap-3">
                    <span className="w-28 text-[11px] font-bold text-emerald-400 shrink-0 text-right">
                      Completadas ({formatMetricNumber(item.completed)}):
                    </span>
                    <div className="flex-1 bg-[#0b0e14] h-5 rounded-lg p-0.5 overflow-hidden flex items-center">
                      {item.completed > 0 ? (
                        <div
                          className="h-full bg-gradient-to-r from-emerald-600 to-emerald-500 rounded-md transition-all duration-500 flex items-center justify-end px-2"
                          style={{ width: `${completedWidthPct}%` }}
                        >
                          <span className="text-[10px] font-mono font-bold text-white drop-shadow">
                            {formatMetricNumber(item.completed)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 pl-2 font-mono">0 resueltas</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Desglose de Informes Enviados (Planillas Informativas -> Auxiliar Adm. & Operaciones) */}
                {item.informesImpact.count > 0 && (
                  <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-cyan-950/35 border border-cyan-800/45 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-cyan-200">
                      <FileText className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>
                        <strong>Planillas Informativas:</strong> {item.informesImpact.breakdownLabel}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-300">
                      Matriz: {item.taskCompleted}/{item.taskTotal} tareas · Informes: +{formatMetricNumber(item.informesImpact.addedCompleted)}/{formatMetricNumber(item.informesImpact.addedTotal)}
                    </span>
                  </div>
                )}

                {/* Diagnostic Footer */}
                <div className="mt-2.5 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Activity className={`w-3.5 h-3.5 shrink-0 ${conditionTheme.footerIcon}`} />
                    <span className={conditionTheme.footerText}>
                      {item.bottleneckDiagnostic}
                    </span>
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">
                    En curso: {item.inProgress} · Sin iniciar: {item.notStarted} · Pendientes: {formatMetricNumber(item.pending)}
                  </span>
                </div>
              </div>
            );
          })}

          {filteredCollaborators.length === 0 && (
            <div className="p-8 text-center text-slate-400 bg-[#0e121a] rounded-2xl border border-[#222a3d]">
              No hay colaboradores que coincidan con el filtro seleccionado.
            </div>
          )}
        </div>

        {/* Managerial Insights for Gerencia */}
        <div className="p-4 bg-gradient-to-r from-[#111724] via-[#161c29] to-[#111724] border-t border-[#232d42] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-slate-300">
              <strong>Dictamen Operativo C-Level:</strong>{' '}
              {criticalCollaborators.length > 0
                ? `Se detectaron ${criticalCollaborators.length} cuello(s) de botella crítico(s) en peligro (${criticalCollaborators
                    .map((c) => c.persona.name)
                    .join(', ')})${
                    warningCollaborators.length > 0
                      ? ` y ${warningCollaborators.length} puesto(s) en atención (${warningCollaborators
                          .map((c) => c.persona.name)
                          .join(', ')})`
                      : ''
                  }. Se recomienda redistribuir las tareas vencidas o reforzar los puestos en rojo.`
                : warningCollaborators.length > 0
                ? `Sin cuellos de botella críticos en peligro. Seguimiento preventivo sugerido en ${warningCollaborators
                    .map((c) => c.persona.name)
                    .join(', ')}.`
                : `Distribución de carga saludable y equilibrada: todos los puestos se encuentran en condición Óptima o Estable.`}
            </span>
          </div>
          <button
            onClick={handleDownloadPDF}
            className="px-3 py-1.5 rounded-lg bg-[#20283a] hover:bg-[#2a354c] text-slate-200 hover:text-white font-bold transition-colors cursor-pointer shrink-0"
          >
            Adjuntar al PDF
          </button>
        </div>
      </div>

      {/* Collaborator Performance Matrix Table (Por Usuario) */}
      <div className="bg-[#121620] border border-[#22293b] rounded-2xl shadow-xl overflow-hidden">
        <div className="p-4 sm:p-5 bg-[#161c29] border-b border-[#252f44] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#BE2629]" />
              <span>Matriz de Desempeño por Usuario / Colaborador</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tasa de cumplimiento, tareas resueltas y mora desglosadas individualmente por cada usuario responsable
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Período: {formatPeriodName(currentPeriod)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#141824] border-b border-[#22293b] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Usuario / Responsable</th>
                <th className="py-3 px-4">Puesto / Rol</th>
                <th className="py-3 px-4 text-center">Total Tareas</th>
                <th className="py-3 px-4 text-center">Completadas</th>
                <th className="py-3 px-4 text-center">En Curso</th>
                <th className="py-3 px-4 text-center">Pendientes Totales</th>
                <th className="py-3 px-4 text-center">Vencidas</th>
                <th className="py-3 px-4 text-center">Condición</th>
                <th className="py-3 px-4 text-right">Eficacia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2433]">
              {collaboratorWorkloadRaw.map((row) => {
                const rowBadgeClass =
                  row.bottleneckSeverity === 'CRITICAL'
                    ? 'bg-red-950/90 text-red-200 border-red-500/80'
                    : row.bottleneckSeverity === 'WARNING'
                    ? 'bg-amber-950/90 text-amber-200 border-amber-500/70'
                    : row.bottleneckSeverity === 'OPTIMAL'
                    ? 'bg-emerald-950/90 text-emerald-200 border-emerald-500/70'
                    : 'bg-sky-950/90 text-sky-200 border-sky-600/70';

                return (
                <tr key={row.persona.id} className="hover:bg-[#161b26] transition-colors">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dynamicPostNames[row.persona.department]?.color || '#3B82F6' }}
                      />
                      <span>{row.persona.name}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-slate-300">
                    <span className="font-semibold text-slate-200">{row.persona.role}</span>{' '}
                    <span className="text-[10px] font-mono text-slate-400">({row.persona.department})</span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-center font-mono font-bold text-white">
                    <div>{formatMetricNumber(row.total)}</div>
                    {row.informesImpact.count > 0 && (
                      <div className="text-[9px] text-cyan-400 font-normal">
                        {row.taskTotal} tareas + {row.informesImpact.count} inf.
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-center font-mono font-bold text-emerald-400">
                    <div>{formatMetricNumber(row.completed)}</div>
                    {row.informesImpact.count > 0 && (
                      <div className="text-[9px] text-emerald-300/80 font-normal">
                        {row.taskCompleted}t + {formatMetricNumber(row.informesImpact.addedCompleted)}i
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-center font-mono text-blue-400">
                    {row.inProgress}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-center font-mono text-amber-400 font-semibold">
                    {formatMetricNumber(row.pending)}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-center font-mono">
                    <span className={row.overdue >= 3 ? 'text-red-400 font-bold' : row.overdue > 0 ? 'text-amber-400 font-bold' : 'text-emerald-400'}>
                      {row.overdue}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-center">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${rowBadgeClass}`}
                      title={row.bottleneckDiagnostic}
                    >
                      {row.conditionLabel}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-2.5">
                      <div className="w-20 bg-[#1b2232] h-2 rounded-full overflow-hidden hidden sm:block">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${row.rate}%`,
                            backgroundColor: row.rate >= 75 ? '#10B981' : (row.rate >= 60 ? '#38BDF8' : (row.rate >= 40 ? '#F59E0B' : '#EF4444'))
                          }}
                        />
                      </div>
                      <span className="font-mono font-bold text-white text-xs">
                        {row.rate}%
                      </span>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Priority Breakdown & Sede Única de Oficina */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Priority Breakdown */}
        <div className="p-5 bg-[#121620] border border-[#22293b] rounded-2xl shadow space-y-4">
          <div className="flex items-center justify-between border-b border-[#22293b] pb-3">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                Distribución por Prioridad de Tareas
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Volumen y resolución según criticidad en la oficina
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-400 uppercase">
              Tareas de Oficina
            </span>
          </div>

          <div className="space-y-3">
            {priorityBreakdown.map((s) => {
              const pct = s.total > 0 ? Math.round((s.completed / s.total) * 100) : 0;
              const prioColor = s.priority === 'Urgente'
                ? 'text-red-400 bg-red-950/60 border-red-800/60'
                : s.priority === 'Alta'
                ? 'text-amber-400 bg-amber-950/60 border-amber-800/60'
                : s.priority === 'Normal'
                ? 'text-blue-400 bg-blue-950/60 border-blue-800/60'
                : 'text-slate-400 bg-slate-900 border-slate-700';

              const barColor = s.priority === 'Urgente'
                ? 'bg-[#BE2629]'
                : s.priority === 'Alta'
                ? 'bg-amber-500'
                : s.priority === 'Normal'
                ? 'bg-blue-500'
                : 'bg-slate-500';

              return (
                <div key={s.priority} className="p-3 rounded-xl bg-[#161b26] border border-[#252c3e] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${prioColor}`}>
                      Prioridad {s.priority}
                    </span>
                    <span className="font-mono text-slate-300">
                      {s.completed} de {s.total} resueltas ({pct}%)
                    </span>
                  </div>
                  <div className="w-full bg-[#0d1017] h-2 rounded-full overflow-hidden">
                    <div
                      className={`${barColor} h-full rounded-full transition-all`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unified Corporate Central Office */}
        <div className="p-5 bg-[#121620] border border-[#22293b] rounded-2xl shadow space-y-4">
          <div className="flex items-center justify-between border-b border-[#22293b] pb-3">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                Sede Central · Trabajo en Equipo Integrado
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Todos los puestos y áreas operamos desde la misma oficina
              </p>
            </div>
            <Building className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="space-y-2.5 text-xs">
            {isGerencia && (
              <div className="p-3 rounded-xl bg-[#161b26] border border-[#252c3e] flex items-center justify-between">
                <div>
                  <span className="font-bold text-white block">Gerencia General (C-Level)</span>
                  <span className="text-slate-400 text-[11px]">Dirección ejecutiva, planificación estratégica y toma de decisiones</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                  Oficina Central
                </span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#161b26] border border-[#252c3e] flex items-center justify-between">
              <div>
                <span className="font-bold text-white block">Operaciones & Supervisión</span>
                <span className="text-slate-400 text-[11px]">Coordinación operativa general y control de servicios desde la sede</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                Oficina Central
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#161b26] border border-[#252c3e] flex items-center justify-between">
              <div>
                <span className="font-bold text-white block">Administración & Finanzas</span>
                <span className="text-slate-400 text-[11px]">Facturación a clientes, cuentas por pagar y rendición contable</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800">
                Oficina Central
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#161b26] border border-[#252c3e] flex items-center justify-between">
              <div>
                <span className="font-bold text-white block">Recursos Humanos, Selección & Auxiliar</span>
                <span className="text-slate-400 text-[11px]">Gestión de personal, legajos, altas/bajas, compras y archivo documental</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                Oficina Central
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
