import React, { useState, useEffect, useMemo } from 'react';
import {
  Palmtree,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Edit2,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Check,
  Users,
  Sun,
  CalendarDays,
  Filter,
} from 'lucide-react';
import {
  VacationItem,
  VacationStatus,
  calculateVacationDays,
  getVacationReturnDateISO,
  formatVacationDateAR,
  inferVacationStatus,
  getDaysUntilVacationStart,
  doesVacationOverlapPeriod,
  isVacationActiveToday,
} from '../data/vacationsData';
import { formatPeriodName, getTodayDateString } from '../utils/dateUtils';

export type VacationSortField =
  | 'order'
  | 'fullName'
  | 'assignedObjective'
  | 'startDate'
  | 'endDate'
  | 'daysCount'
  | 'status';

interface VacationsSheetPanelProps {
  vacations: VacationItem[];
  canEdit: boolean;
  gerencialClients: string[];
  selectedPeriod: string;
  searchTerm: string;
  isModalOpen: boolean;
  editingVacation: VacationItem | null;
  onOpenNewModal: () => void;
  onOpenEditModal: (item: VacationItem) => void;
  onCloseModal: () => void;
  onSaveVacation: (payload: Omit<VacationItem, 'id'>, editingId?: string | null) => void;
  onCycleStatus: (id: string) => void;
  onDeleteVacation: (id: string) => void;
  onSortChange?: (sortedVisible: VacationItem[]) => void;
}

const SPECIAL_OBJECTIVES = [
  'Oficina Central / Administración',
  'Supervisión en Terreno',
  'Base Operativa / Franquero',
];

export const VacationsSheetPanel: React.FC<VacationsSheetPanelProps> = ({
  vacations,
  canEdit,
  gerencialClients,
  selectedPeriod,
  searchTerm,
  isModalOpen,
  editingVacation,
  onOpenNewModal,
  onOpenEditModal,
  onCloseModal,
  onSaveVacation,
  onCycleStatus,
  onDeleteVacation,
  onSortChange,
}) => {
  const [scopeMode, setScopeMode] = useState<'month' | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<
    'TODOS' | 'EN_CURSO_HOY' | 'PROXIMAS' | VacationStatus
  >('TODOS');
  const [sortField, setSortField] = useState<VacationSortField>('startDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Form state for Add/Edit Modal
  const [formFullName, setFormFullName] = useState('');
  const [formObjective, setFormObjective] = useState('');
  const [useCustomObjective, setUseCustomObjective] = useState(false);
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formStatus, setFormStatus] = useState<VacationStatus>('Programada');
  const [formObservations, setFormObservations] = useState('');

  const allObjectiveOptions = useMemo(() => {
    const set = new Set<string>([...SPECIAL_OBJECTIVES, ...gerencialClients]);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [gerencialClients]);

  useEffect(() => {
    if (!isModalOpen) return;
    if (editingVacation) {
      setFormFullName(editingVacation.fullName || '');
      const obj = editingVacation.assignedObjective || '';
      setFormObjective(obj);
      setUseCustomObjective(Boolean(obj && !allObjectiveOptions.includes(obj)));
      setFormStartDate(editingVacation.startDate || getTodayDateString());
      setFormEndDate(editingVacation.endDate || editingVacation.startDate || getTodayDateString());
      setFormStatus(editingVacation.status || 'Programada');
      setFormObservations(editingVacation.observations || '');
    } else {
      const today = getTodayDateString();
      const startDefault = today.startsWith(selectedPeriod) ? today : `${selectedPeriod}-01`;
      // Proponer 14 días corridos por defecto (estándar LCT), 100% editable
      const [y, m, d] = startDefault.split('-').map(Number);
      const endMs = Date.UTC(y, m - 1, d) + 13 * 86_400_000;
      const endObj = new Date(endMs);
      const endDefault = `${endObj.getUTCFullYear()}-${String(endObj.getUTCMonth() + 1).padStart(2, '0')}-${String(
        endObj.getUTCDate()
      ).padStart(2, '0')}`;

      setFormFullName('');
      setFormObjective('');
      setUseCustomObjective(false);
      setFormStartDate(startDefault);
      setFormEndDate(endDefault);
      setFormStatus(inferVacationStatus(startDefault, endDefault));
      setFormObservations('');
    }
  }, [isModalOpen, editingVacation, selectedPeriod, allObjectiveOptions]);

  const computedFormDays = useMemo(
    () => calculateVacationDays(formStartDate, formEndDate),
    [formStartDate, formEndDate]
  );
  const computedReturnDate = useMemo(
    () => getVacationReturnDateISO(formEndDate),
    [formEndDate]
  );

  const handleDateChange = (which: 'start' | 'end', val: string) => {
    const nextStart = which === 'start' ? val : formStartDate;
    const nextEnd = which === 'end' ? val : formEndDate;
    if (which === 'start') {
      setFormStartDate(val);
      if (!formEndDate || (val && formEndDate < val)) {
        setFormEndDate(val);
      }
    } else {
      setFormEndDate(val);
    }
    if (!editingVacation && nextStart && nextEnd && nextEnd >= nextStart) {
      setFormStatus(inferVacationStatus(nextStart, nextEnd));
    }
  };

  // Base indexed rows
  const indexedVacations = useMemo(() => {
    return vacations.map((item, idx) => ({
      item: {
        ...item,
        daysCount:
          item.startDate && item.endDate
            ? calculateVacationDays(item.startDate, item.endDate)
            : item.daysCount || 0,
      },
      orderIndex: idx + 1,
    }));
  }, [vacations]);

  const monthVacations = useMemo(
    () => indexedVacations.filter(({ item }) => doesVacationOverlapPeriod(item, selectedPeriod)),
    [indexedVacations, selectedPeriod]
  );

  const scopedVacations = scopeMode === 'month' ? monthVacations : indexedVacations;

  // Top KPI Metrics
  const activeTodayList = useMemo(
    () => indexedVacations.filter(({ item }) => isVacationActiveToday(item)),
    [indexedVacations]
  );

  const upcoming15DaysList = useMemo(
    () =>
      indexedVacations.filter(({ item }) => {
        if (item.status === 'Finalizada' || isVacationActiveToday(item)) return false;
        const daysUntil = getDaysUntilVacationStart(item.startDate);
        return daysUntil !== null && daysUntil >= 1 && daysUntil <= 15;
      }),
    [indexedVacations]
  );

  const scopedTotalDays = useMemo(
    () => scopedVacations.reduce((sum, { item }) => sum + (Number(item.daysCount) || 0), 0),
    [scopedVacations]
  );

  const scopedAvgDays = useMemo(() => {
    if (scopedVacations.length === 0) return 0;
    return Math.round((scopedTotalDays / scopedVacations.length) * 10) / 10;
  }, [scopedTotalDays, scopedVacations.length]);

  const countProgramadas = useMemo(
    () => scopedVacations.filter(({ item }) => item.status === 'Programada').length,
    [scopedVacations]
  );
  const countPendientes = useMemo(
    () => scopedVacations.filter(({ item }) => item.status === 'Pendiente').length,
    [scopedVacations]
  );
  const countFinalizadas = useMemo(
    () => scopedVacations.filter(({ item }) => item.status === 'Finalizada').length,
    [scopedVacations]
  );

  // Filtered + Sorted Rows
  const visibleRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = scopedVacations.filter(({ item }) => {
      if (statusFilter === 'EN_CURSO_HOY') {
        if (!isVacationActiveToday(item)) return false;
      } else if (statusFilter === 'PROXIMAS') {
        const d = getDaysUntilVacationStart(item.startDate);
        if (item.status === 'Finalizada' || isVacationActiveToday(item) || d === null || d < 1 || d > 15) {
          return false;
        }
      } else if (statusFilter !== 'TODOS' && item.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return (
        (item.fullName || '').toLowerCase().includes(q) ||
        (item.assignedObjective || '').toLowerCase().includes(q) ||
        (item.observations || '').toLowerCase().includes(q) ||
        (item.status || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let comp = 0;
      switch (sortField) {
        case 'order':
          comp = a.orderIndex - b.orderIndex;
          break;
        case 'fullName':
          comp = (a.item.fullName || '').localeCompare(b.item.fullName || '', 'es', {
            sensitivity: 'base',
          });
          break;
        case 'assignedObjective':
          comp = (a.item.assignedObjective || '').localeCompare(b.item.assignedObjective || '', 'es', {
            sensitivity: 'base',
          });
          break;
        case 'startDate':
          comp = (a.item.startDate || '').localeCompare(b.item.startDate || '');
          break;
        case 'endDate':
          comp = (a.item.endDate || '').localeCompare(b.item.endDate || '');
          break;
        case 'daysCount':
          comp = (a.item.daysCount || 0) - (b.item.daysCount || 0);
          break;
        case 'status':
          comp = (a.item.status || '').localeCompare(b.item.status || '', 'es');
          break;
      }
      return sortDir === 'asc' ? comp : -comp;
    });

    return sorted;
  }, [scopedVacations, statusFilter, searchTerm, sortField, sortDir]);

  useEffect(() => {
    onSortChange?.(visibleRows.map((v) => v.item));
  }, [visibleRows, onSortChange]);

  const handleToggleSort = (field: VacationSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (field: VacationSortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-teal-300" />
    ) : (
      <ArrowDown className="w-3 h-3 text-teal-300" />
    );
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!formFullName.trim()) {
      alert('Por favor ingresa el Apellido y Nombre del colaborador.');
      return;
    }
    if (!formStartDate || !formEndDate) {
      alert('Por favor selecciona la Fecha de Inicio y la Fecha de Fin.');
      return;
    }
    if (formEndDate < formStartDate) {
      alert('La Fecha de Fin no puede ser anterior a la Fecha de Inicio.');
      return;
    }

    const daysCount = calculateVacationDays(formStartDate, formEndDate);
    onSaveVacation(
      {
        fullName: formFullName.trim(),
        assignedObjective: formObjective.trim() || 'Sin objetivo asignado',
        startDate: formStartDate,
        endDate: formEndDate,
        daysCount,
        status: formStatus,
        observations: formObservations.trim(),
      },
      editingVacation?.id || null
    );
  };

  const getStatusBadgeStyle = (status: VacationStatus) => {
    switch (status) {
      case 'En Curso':
        return 'bg-teal-950/90 text-teal-200 border-teal-500/80';
      case 'Programada':
        return 'bg-blue-950/80 text-blue-300 border-blue-600/70';
      case 'Pendiente':
        return 'bg-amber-950/80 text-amber-300 border-amber-600/70';
      case 'Finalizada':
      default:
        return 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70';
    }
  };

  return (
    <div className="space-y-4">
      {/* Top KPI Metrics Card */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0f1b24] via-[#12222c] to-[#0f1b24] border border-teal-700/45 shadow-lg space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Palmtree className="w-4 h-4 text-teal-400" />
            <span className="text-xs font-black uppercase tracking-wider text-white">
              Resumen & Métricas de Vacaciones {scopeMode === 'month' ? `· ${formatPeriodName(selectedPeriod)}` : '· Cronograma Completo'}
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0b1219] border border-teal-800/50 text-[11px]">
            <button
              type="button"
              onClick={() => setScopeMode('month')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                scopeMode === 'month'
                  ? 'bg-teal-500 text-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Mes: {formatPeriodName(selectedPeriod)} ({monthVacations.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                scopeMode === 'all'
                  ? 'bg-teal-500 text-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Todas ({indexedVacations.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Métrica 1: De Vacaciones Hoy */}
          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'EN_CURSO_HOY' ? 'TODOS' : 'EN_CURSO_HOY'))
            }
            className={`p-3.5 rounded-2xl bg-[#0b131c] border text-left flex items-center justify-between shadow transition cursor-pointer ${
              statusFilter === 'EN_CURSO_HOY'
                ? 'border-teal-400 ring-2 ring-teal-500/40'
                : 'border-teal-800/60 hover:border-teal-500/70'
            }`}
          >
            <div>
              <span className="text-[10px] font-bold uppercase text-teal-300 block">
                De Vacaciones Hoy
              </span>
              <span className="text-2xl font-black text-white font-mono">
                {activeTodayList.length}
              </span>
              <span className="text-[10px] text-teal-300/80 block mt-0.5">
                {activeTodayList.length > 0 ? 'Clic para filtrar personal en curso' : 'Ningún colaborador fuera hoy'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-950/80 border border-teal-600/70 text-teal-300 flex items-center justify-center">
              <Sun className="w-5 h-5" />
            </div>
          </button>

          {/* Métrica 2: Próximas Salidas (<= 15 días) */}
          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'PROXIMAS' ? 'TODOS' : 'PROXIMAS'))
            }
            className={`p-3.5 rounded-2xl bg-[#0b131c] border text-left flex items-center justify-between shadow transition cursor-pointer ${
              statusFilter === 'PROXIMAS'
                ? 'border-amber-400 ring-2 ring-amber-500/40'
                : 'border-amber-800/60 hover:border-amber-500/70'
            }`}
          >
            <div>
              <span className="text-[10px] font-bold uppercase text-amber-300 block">
                Próximas Salidas (≤ 15 días)
              </span>
              <span className="text-2xl font-black text-amber-300 font-mono">
                {upcoming15DaysList.length}
              </span>
              <span className="text-[10px] text-amber-300/80 block mt-0.5">
                Anticipación para cubrir puestos
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-950/70 border border-amber-700/70 text-amber-300 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </button>

          {/* Métrica 3: Total Vacaciones */}
          <div className="p-3.5 rounded-2xl bg-[#0b131c] border border-[#223045] flex items-center justify-between shadow">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Total Vacaciones ({scopeMode === 'month' ? 'Mes' : 'Totales'})
              </span>
              <span className="text-2xl font-black text-white font-mono">
                {scopedVacations.length}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                {countProgramadas} prog. · {countPendientes} pend. · {countFinalizadas} fin.
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-950/70 border border-blue-800 text-blue-300 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          {/* Métrica 4: Total Días Programados */}
          <div className="p-3.5 rounded-2xl bg-[#0b131c] border border-[#223045] flex items-center justify-between shadow">
            <div>
              <span className="text-[10px] font-bold uppercase text-cyan-300 block">
                Total Días de Licencia
              </span>
              <span className="text-2xl font-black text-cyan-300 font-mono">
                {scopedTotalDays} <span className="text-xs font-sans font-bold text-slate-400">días</span>
              </span>
              <span className="text-[10px] text-cyan-300/80 block mt-0.5">
                Promedio: {scopedAvgDays} días / colaborador
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-cyan-950/70 border border-cyan-800 text-cyan-300 flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Sheet Table Card */}
      <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow space-y-3">
        {/* Toolbar: Status Filters & Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1f2637]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5" /> Estado:
            </span>
            {(
              [
                { id: 'TODOS', label: 'Todos' },
                { id: 'En Curso', label: 'En Curso' },
                { id: 'Programada', label: 'Programada' },
                { id: 'Pendiente', label: 'Pendiente' },
                { id: 'Finalizada', label: 'Finalizada' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-teal-500 text-black border-teal-400'
                    : 'bg-[#161c28] text-slate-300 border-[#263148] hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono text-slate-400">
            Mostrando {visibleRows.length} de {scopedVacations.length} registro(s)
          </span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-2.5 text-center w-12">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('order')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span>#</span>
                    {renderSortIcon('order')}
                  </button>
                </th>
                <th className="py-2.5 px-3 min-w-[200px]">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('fullName')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span>Apellido y Nombre</span>
                    {renderSortIcon('fullName')}
                  </button>
                </th>
                <th className="py-2.5 px-3 min-w-[190px]">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('assignedObjective')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span>Objetivo / Puesto</span>
                    {renderSortIcon('assignedObjective')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center min-w-[115px]">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('startDate')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span>Fecha Inicio</span>
                    {renderSortIcon('startDate')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center min-w-[115px]">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('endDate')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span>Fecha Fin</span>
                    {renderSortIcon('endDate')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center min-w-[125px]">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('daysCount')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span className="text-teal-300">Días (Auto)</span>
                    {renderSortIcon('daysCount')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center min-w-[125px]">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <span>Estado</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th className="py-2.5 px-3 min-w-[220px]">Observaciones</th>
                {canEdit && <th className="py-2.5 px-2.5 text-center w-24">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2433]">
              {visibleRows.map(({ item, orderIndex }) => {
                const activeNow = isVacationActiveToday(item);
                const returnISO = getVacationReturnDateISO(item.endDate);
                const daysUntil = getDaysUntilVacationStart(item.startDate);
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#161d2b]/80 transition-colors ${
                      activeNow ? 'bg-teal-950/20' : ''
                    }`}
                  >
                    <td className="py-2.5 px-2.5 text-center font-mono text-slate-400 font-bold">
                      {orderIndex}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-white flex items-center gap-1.5">
                        {activeNow && (
                          <span
                            className="w-2 h-2 rounded-full bg-teal-400 animate-pulse shrink-0"
                            title="Actualmente de vacaciones hoy"
                          />
                        )}
                        <span>{item.fullName}</span>
                      </div>
                      {daysUntil !== null && daysUntil > 0 && daysUntil <= 15 && item.status !== 'Finalizada' && (
                        <span className="text-[10px] text-amber-300 font-mono">
                          Sale en {daysUntil} día{daysUntil === 1 ? '' : 's'}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-200 font-medium">
                      {item.assignedObjective || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-teal-200 font-bold">
                      {formatVacationDateAR(item.startDate)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-cyan-200 font-bold">
                      {formatVacationDateAR(item.endDate)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-teal-950/90 border border-teal-500/60 text-teal-200 font-mono font-black text-xs">
                        {item.daysCount} día{item.daysCount === 1 ? '' : 's'}
                      </span>
                      {returnISO && (
                        <span className="block text-[9px] text-slate-400 font-mono mt-0.5">
                          Reinc.: {formatVacationDateAR(returnISO)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => onCycleStatus(item.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black border cursor-pointer transition-transform active:scale-95 ${getStatusBadgeStyle(
                            item.status
                          )}`}
                          title="Clic para cambiar estado (Pendiente → Programada → En Curso → Finalizada)"
                        >
                          {item.status}
                        </button>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black border ${getStatusBadgeStyle(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 text-xs max-w-[260px]">
                      {item.observations || <span className="text-slate-500 italic">Sin observaciones</span>}
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenEditModal(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-300 hover:bg-teal-950/50 transition cursor-pointer"
                            title="Editar vacación"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVacation(item.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/40 transition cursor-pointer"
                            title="Eliminar registro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}

              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={canEdit ? 9 : 8} className="py-10 text-center text-slate-400 text-xs space-y-2">
                    <Palmtree className="w-8 h-8 text-teal-500/40 mx-auto" />
                    <p>
                      No hay vacaciones registradas para el filtro seleccionado.
                    </p>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={onOpenNewModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-black font-black text-xs cursor-pointer transition"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Cargar Primera Vacación</span>
                      </button>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Solo Recursos Humanos (Tamara), Operaciones (Marianela) y Gerencia pueden registrar o modificar vacaciones.
                      </p>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Vacation Modal */}
      {isModalOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={onCloseModal}
        >
          <div
            className="w-full max-w-lg bg-[#121620] border border-teal-700/60 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-[#142029] border-b border-teal-800/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-950/90 border border-teal-600/60 text-teal-300">
                  <Palmtree className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {editingVacation ? 'Editar Registro de Vacaciones' : 'Registrar Vacaciones'}
                  </h3>
                  <span className="text-[10px] text-teal-300/80">
                    Cálculo automático de días y reflejo en Calendario (color turquesa)
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1e2a38] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="p-5 space-y-4 text-xs">
              {/* Apellido y Nombre */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Apellido y Nombre del Colaborador *
                </label>
                <input
                  type="text"
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  placeholder="Ej: Pérez, Juan Carlos"
                  className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-teal-400 text-white font-bold focus:outline-none"
                />
              </div>

              {/* Objetivo / Puesto */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Objetivo / Puesto
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseCustomObjective((prev) => !prev)}
                    className="text-[10px] text-teal-400 hover:underline cursor-pointer"
                  >
                    {useCustomObjective ? 'Elegir de lista de clientes' : 'Escribir otro objetivo'}
                  </button>
                </div>
                {useCustomObjective ? (
                  <input
                    type="text"
                    value={formObjective}
                    onChange={(e) => setFormObjective(e.target.value)}
                    placeholder="Nombre del objetivo o puesto..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-teal-400 text-white focus:outline-none"
                  />
                ) : (
                  <select
                    value={formObjective}
                    onChange={(e) => setFormObjective(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-teal-400 text-white focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Seleccionar objetivo / puesto --</option>
                    {allObjectiveOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Fecha de Inicio y Fecha de Fin + Cálculo Automático de Días */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Fecha de Inicio *
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => handleDateChange('start', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-teal-400 text-white font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Fecha de Fin *
                  </label>
                  <input
                    type="date"
                    required
                    min={formStartDate || undefined}
                    value={formEndDate}
                    onChange={(e) => handleDateChange('end', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-teal-400 text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              {/* Live Auto-Calculation Banner */}
              <div className="p-3 rounded-xl bg-teal-950/45 border border-teal-600/50 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-teal-200">
                  <Calendar className="w-4 h-4 text-teal-400" />
                  <span className="font-bold">Cálculo automático:</span>
                  <span className="px-2 py-0.5 rounded-full bg-teal-500 text-black font-black font-mono">
                    {computedFormDays} día{computedFormDays === 1 ? '' : 's'}
                  </span>
                </div>
                {computedReturnDate && computedFormDays > 0 && (
                  <span className="text-[11px] font-mono text-cyan-200">
                    Reincorporación: <strong>{formatVacationDateAR(computedReturnDate)}</strong>
                  </span>
                )}
              </div>

              {/* Estado */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Estado de las Vacaciones
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Pendiente', 'Programada', 'En Curso', 'Finalizada'] as VacationStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFormStatus(st)}
                      className={`py-2 px-2 rounded-xl font-black text-[11px] border transition cursor-pointer ${
                        formStatus === st
                          ? 'bg-teal-500/25 text-teal-200 border-teal-400'
                          : 'bg-[#0c1018] text-slate-400 border-[#263148] hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Observaciones */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Observaciones
                </label>
                <textarea
                  rows={3}
                  value={formObservations}
                  onChange={(e) => setFormObservations(e.target.value)}
                  placeholder="Ej: Reemplaza franquero turno noche · Fraccionadas en 2 tandas · Notificación firmada..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-teal-400 text-white focus:outline-none resize-none"
                />
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#222c40]">
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="px-4 py-2 rounded-xl bg-[#1a2233] hover:bg-[#232e44] text-slate-300 font-bold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-black font-black text-xs shadow-lg cursor-pointer transition active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingVacation ? 'Guardar Cambios' : 'Registrar Vacaciones'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
