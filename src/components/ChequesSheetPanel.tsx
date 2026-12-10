import React, { useState, useEffect, useMemo } from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Edit2,
  Trash2,
  Lock,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Check,
  Sparkles,
  Filter,
} from 'lucide-react';
import {
  ChequeItem,
  ChequeStatus,
  CHEQUES_ALERT_WINDOW_DAYS,
  suggestNextCheckNumber,
  getChequeDaysRemaining,
  formatChequeDateAR,
  describeChequeDays,
} from '../data/chequesData';
import { formatPeriodName, getTodayDateString } from '../utils/dateUtils';

export type ChequeSortField = 'order' | 'checkNumber' | 'amount' | 'paymentDate' | 'description' | 'status';

interface ChequesSheetPanelProps {
  cheques: ChequeItem[];
  canEdit: boolean;
  selectedPeriod: string;
  searchTerm: string;
  isModalOpen: boolean;
  editingCheque: ChequeItem | null;
  onOpenNewModal: () => void;
  onOpenEditModal: (item: ChequeItem) => void;
  onCloseModal: () => void;
  onSaveCheque: (payload: Omit<ChequeItem, 'id'>, editingId?: string | null) => void;
  onToggleStatus: (id: string) => void;
  onDeleteCheque: (id: string) => void;
  onSortChange?: (sortedVisible: ChequeItem[]) => void;
}

export const ChequesSheetPanel: React.FC<ChequesSheetPanelProps> = ({
  cheques,
  canEdit,
  selectedPeriod,
  searchTerm,
  isModalOpen,
  editingCheque,
  onOpenNewModal,
  onOpenEditModal,
  onCloseModal,
  onSaveCheque,
  onToggleStatus,
  onDeleteCheque,
  onSortChange,
}) => {
  const [scopeMode, setScopeMode] = useState<'month' | 'all'>('month');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'PENDIENTE' | 'PAGADO' | 'ALERTA'>('TODOS');
  const [sortField, setSortField] = useState<ChequeSortField>('paymentDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Form state for Add/Edit modal
  const [formCheckNumber, setFormCheckNumber] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formPaymentDate, setFormPaymentDate] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formStatus, setFormStatus] = useState<ChequeStatus>('PENDIENTE');
  const [wasSuggestedNumber, setWasSuggestedNumber] = useState(false);

  useEffect(() => {
    if (!isModalOpen) return;
    if (editingCheque) {
      setFormCheckNumber(editingCheque.checkNumber || '');
      setFormAmount(editingCheque.amount ? String(editingCheque.amount) : '');
      setFormPaymentDate(editingCheque.paymentDate || getTodayDateString());
      setFormDescription(editingCheque.description || '');
      setFormStatus(editingCheque.status || 'PENDIENTE');
      setWasSuggestedNumber(false);
    } else {
      const suggested = suggestNextCheckNumber(cheques);
      setFormCheckNumber(suggested);
      setWasSuggestedNumber(Boolean(suggested));
      setFormAmount('');
      const today = getTodayDateString();
      setFormPaymentDate(today.startsWith(selectedPeriod) ? today : `${selectedPeriod}-15`);
      setFormDescription('');
      setFormStatus('PENDIENTE');
    }
  }, [isModalOpen, editingCheque, cheques, selectedPeriod]);

  // Assign stable base enumeration index (1..N) based on registration order
  const indexedCheques = useMemo(() => {
    return cheques.map((item, idx) => ({ item, orderIndex: idx + 1 }));
  }, [cheques]);

  // Monthly cheques (strictly paymentDate in selectedPeriod) for the primary monthly KPI
  const monthCheques = useMemo(() => {
    return indexedCheques.filter(({ item }) => (item.paymentDate || '').startsWith(selectedPeriod));
  }, [indexedCheques, selectedPeriod]);

  const monthTotalAmount = useMemo(
    () => monthCheques.reduce((sum, { item }) => sum + (Number(item.amount) || 0), 0),
    [monthCheques]
  );

  // Active scope (either selected month or all months)
  const scopedCheques = scopeMode === 'month' ? monthCheques : indexedCheques;

  // Metrics for active scope
  const pendingInScope = useMemo(
    () => scopedCheques.filter(({ item }) => item.status !== 'PAGADO'),
    [scopedCheques]
  );
  const paidInScope = useMemo(
    () => scopedCheques.filter(({ item }) => item.status === 'PAGADO'),
    [scopedCheques]
  );
  const pendingAmount = useMemo(
    () => pendingInScope.reduce((sum, { item }) => sum + (Number(item.amount) || 0), 0),
    [pendingInScope]
  );
  const paidAmount = useMemo(
    () => paidInScope.reduce((sum, { item }) => sum + (Number(item.amount) || 0), 0),
    [paidInScope]
  );

  // Urgent alerts (<= 5 days or overdue, PENDIENTE, across ALL months so nothing slips through)
  const alertChequesAll = useMemo(() => {
    return indexedCheques.filter(({ item }) => {
      if (item.status === 'PAGADO') return false;
      const d = getChequeDaysRemaining(item.paymentDate);
      return d !== null && d <= CHEQUES_ALERT_WINDOW_DAYS;
    });
  }, [indexedCheques]);

  // Filter + Sort visible rows
  const displayedRows = useMemo(() => {
    const q = (searchTerm || '').trim().toLowerCase();
    const baseList = statusFilter === 'ALERTA' ? alertChequesAll : scopedCheques;

    const filtered = baseList.filter(({ item }) => {
      if (statusFilter === 'PENDIENTE' && item.status === 'PAGADO') return false;
      if (statusFilter === 'PAGADO' && item.status !== 'PAGADO') return false;
      if (!q) return true;
      return (
        (item.checkNumber || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.paymentDate || '').toLowerCase().includes(q) ||
        (item.status || '').toLowerCase().includes(q)
      );
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case 'order':
          return (a.orderIndex - b.orderIndex) * dir;
        case 'checkNumber':
          return (
            (a.item.checkNumber || '').localeCompare(b.item.checkNumber || '', 'es', {
              numeric: true,
              sensitivity: 'base',
            }) * dir
          );
        case 'amount':
          return ((Number(a.item.amount) || 0) - (Number(b.item.amount) || 0)) * dir;
        case 'paymentDate':
          return (a.item.paymentDate || '').localeCompare(b.item.paymentDate || '') * dir;
        case 'description':
          return (
            (a.item.description || '').localeCompare(b.item.description || '', 'es', {
              sensitivity: 'base',
            }) * dir
          );
        case 'status':
          return (a.item.status || '').localeCompare(b.item.status || '') * dir;
        default:
          return 0;
      }
    });
  }, [scopedCheques, alertChequesAll, statusFilter, searchTerm, sortField, sortDir]);

  useEffect(() => {
    onSortChange?.(displayedRows.map((r) => r.item));
  }, [displayedRows, onSortChange]);

  const handleSortClick = (field: ChequeSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (field: ChequeSortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-500 inline ml-1" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-lime-400 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-lime-400 inline ml-1" />
    );
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!formCheckNumber.trim()) {
      alert('Por favor ingresa el número de cheque.');
      return;
    }
    const parsedAmt = parseFloat(formAmount.replace(',', '.'));
    if (isNaN(parsedAmt) || parsedAmt < 0) {
      alert('Por favor ingresa un valor válido para el cheque.');
      return;
    }
    if (!formPaymentDate) {
      alert('Por favor selecciona la fecha a pagar del cheque.');
      return;
    }

    onSaveCheque(
      {
        checkNumber: formCheckNumber.trim(),
        amount: parsedAmt,
        paymentDate: formPaymentDate,
        description: formDescription.trim(),
        status: formStatus,
      },
      editingCheque?.id || null
    );
    onCloseModal();
  };

  return (
    <div className="space-y-4">
      {/* Cuadro de Métricas de Cheques */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#111927] via-[#15202e] to-[#111927] border border-lime-800/35 shadow-lg space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-lime-400" />
            <span className="text-xs font-black uppercase tracking-wider text-white">
              Resumen & Métricas de Cheques · {formatPeriodName(selectedPeriod)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0b1019] p-1 rounded-xl border border-[#223047]">
            <button
              type="button"
              onClick={() => setScopeMode('month')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                scopeMode === 'month'
                  ? 'bg-lime-500 text-black shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Mes: {formatPeriodName(selectedPeriod)} ({monthCheques.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                scopeMode === 'all'
                  ? 'bg-lime-500 text-black shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Todos los Cheques ({cheques.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Métrica 1: Valor Total de Cheques del Mes */}
          <div className="p-3.5 rounded-2xl bg-[#0e1420] border border-lime-700/50 flex items-center justify-between shadow">
            <div>
              <span className="text-[10px] font-bold uppercase text-lime-400 block">
                Total Cheques ({formatPeriodName(selectedPeriod)})
              </span>
              <span className="text-xl font-black text-white font-mono">
                $ {monthTotalAmount.toLocaleString('es-AR')}
              </span>
              <span className="text-[10px] text-lime-300/80 block mt-0.5">
                {monthCheques.length} cheque{monthCheques.length === 1 ? '' : 's'} con fecha en el mes
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-lime-950/70 border border-lime-700/60 text-lime-400 flex items-center justify-center shrink-0">
              <Banknote className="w-5 h-5" />
            </div>
          </div>

          {/* Métrica 2: Pendientes por Pagar */}
          <div className="p-3.5 rounded-2xl bg-[#0e1420] border border-amber-800/50 flex items-center justify-between shadow">
            <div>
              <span className="text-[10px] font-bold uppercase text-amber-400 block">
                Pendiente por Pagar
              </span>
              <span className="text-xl font-black text-amber-300 font-mono">
                $ {pendingAmount.toLocaleString('es-AR')}
              </span>
              <span className="text-[10px] text-amber-400/80 block mt-0.5">
                {pendingInScope.length} cheque{pendingInScope.length === 1 ? '' : 's'} pendiente{pendingInScope.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-950/60 border border-amber-700/60 text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          {/* Métrica 3: Cheques Pagados */}
          <div className="p-3.5 rounded-2xl bg-[#0e1420] border border-emerald-800/50 flex items-center justify-between shadow">
            <div>
              <span className="text-[10px] font-bold uppercase text-emerald-400 block">
                Cheques Pagados
              </span>
              <span className="text-xl font-black text-emerald-300 font-mono">
                $ {paidAmount.toLocaleString('es-AR')}
              </span>
              <span className="text-[10px] text-emerald-400/80 block mt-0.5">
                {paidInScope.length} cheque{paidInScope.length === 1 ? '' : 's'} cubierto{paidInScope.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          {/* Métrica 4: Alerta BONO (<= 5 días) */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'ALERTA' ? 'TODOS' : 'ALERTA')}
            className={`p-3.5 rounded-2xl text-left flex items-center justify-between shadow transition-all cursor-pointer border ${
              alertChequesAll.length > 0
                ? 'bg-red-950/35 border-red-600/60 hover:bg-red-950/50'
                : 'bg-[#0e1420] border-[#222c40] hover:border-slate-600'
            }`}
            title="Haz clic para filtrar los cheques que vencen en los próximos 5 días"
          >
            <div>
              <span className="text-[10px] font-bold uppercase text-red-300 block">
                Próximos a Vencer (≤ {CHEQUES_ALERT_WINDOW_DAYS} días)
              </span>
              <span className={`text-2xl font-black font-mono ${alertChequesAll.length > 0 ? 'text-red-400' : 'text-slate-300'}`}>
                {alertChequesAll.length}
              </span>
              <span className="text-[10px] text-slate-300 block mt-0.5">
                {alertChequesAll.length > 0 ? 'BONO alerta día a día' : 'Sin vencimientos inminentes'}
              </span>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              alertChequesAll.length > 0
                ? 'bg-red-950/80 border-red-700 text-red-400 animate-pulse'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
          </button>
        </div>
      </div>

      {/* Barra de Filtros de Estado y Orden */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#121620] border border-[#22293b] rounded-2xl p-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mr-1">
            <Filter className="w-3.5 h-3.5 text-lime-400" />
            Estado:
          </span>
          {(
            [
              { id: 'TODOS', label: 'Todos' },
              { id: 'PENDIENTE', label: 'Pendientes' },
              { id: 'PAGADO', label: 'Pagados' },
              { id: 'ALERTA', label: `Próximos ≤ ${CHEQUES_ALERT_WINDOW_DAYS} días (${alertChequesAll.length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer border ${
                statusFilter === f.id
                  ? f.id === 'ALERTA'
                    ? 'bg-red-600 text-white border-red-500'
                    : 'bg-lime-500 text-black border-lime-400'
                  : 'bg-[#0c1018] text-slate-300 border-[#232d42] hover:bg-[#172030]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span>Haz clic en cualquier encabezado de columna para ordenar</span>
          {!canEdit && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-950/60 text-amber-300 border border-amber-700/50 text-[10px] font-bold">
              <Lock className="w-3 h-3" />
              Solo lectura
            </span>
          )}
        </div>
      </div>

      {/* Tabla Ordenable de Cheques */}
      <div className="bg-[#121620] border border-[#22293b] rounded-2xl shadow-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0e131d] border-b border-[#232e44] text-[10px] uppercase tracking-wider text-slate-300 font-bold">
                <th
                  onClick={() => handleSortClick('order')}
                  className="py-3 px-3 text-center w-14 cursor-pointer hover:text-lime-300 select-none transition-colors"
                  title="Ordenar por número de orden"
                >
                  N° {renderSortIcon('order')}
                </th>
                <th
                  onClick={() => handleSortClick('checkNumber')}
                  className="py-3 px-4 cursor-pointer hover:text-lime-300 select-none transition-colors"
                  title="Ordenar por Número de Cheque"
                >
                  Número de Cheque {renderSortIcon('checkNumber')}
                </th>
                <th
                  onClick={() => handleSortClick('amount')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-lime-300 select-none transition-colors"
                  title="Ordenar por Valor"
                >
                  Valor ($ ARS) {renderSortIcon('amount')}
                </th>
                <th
                  onClick={() => handleSortClick('paymentDate')}
                  className="py-3 px-4 cursor-pointer hover:text-lime-300 select-none transition-colors"
                  title="Ordenar por Fecha a Pagar"
                >
                  Fecha a Pagar {renderSortIcon('paymentDate')}
                </th>
                <th
                  onClick={() => handleSortClick('description')}
                  className="py-3 px-4 cursor-pointer hover:text-lime-300 select-none transition-colors"
                  title="Ordenar por Descripción"
                >
                  Descripción {renderSortIcon('description')}
                </th>
                <th
                  onClick={() => handleSortClick('status')}
                  className="py-3 px-4 text-center cursor-pointer hover:text-lime-300 select-none transition-colors"
                  title="Ordenar por Estado"
                >
                  Estado {renderSortIcon('status')}
                </th>
                {canEdit && (
                  <th className="py-3 px-3 text-center w-24">Acciones</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c2333]">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} className="py-12 px-4 text-center text-slate-400">
                    <Banknote className="w-9 h-9 mx-auto mb-2 text-lime-500/40" />
                    <p className="text-sm font-bold text-slate-300">
                      {scopeMode === 'month'
                        ? `No hay cheques registrados para ${formatPeriodName(selectedPeriod)}.`
                        : 'No hay cheques cargados con los filtros actuales.'}
                    </p>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={onOpenNewModal}
                        className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-lime-500 hover:bg-lime-400 text-black font-black text-xs shadow transition cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>+ Cargar Primer Cheque</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                displayedRows.map(({ item, orderIndex }, idx) => {
                  const days = getChequeDaysRemaining(item.paymentDate);
                  const isPaid = item.status === 'PAGADO';
                  const isUrgent = !isPaid && days !== null && days <= CHEQUES_ALERT_WINDOW_DAYS;
                  const isOverdue = !isPaid && days !== null && days < 0;

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isOverdue
                          ? 'bg-red-950/20 hover:bg-red-950/30'
                          : isUrgent
                          ? 'bg-amber-950/15 hover:bg-amber-950/25'
                          : 'hover:bg-[#171e2d]'
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-400">
                        #{idx + 1}
                        <span className="block text-[9px] text-slate-600 font-normal">
                          (reg. {orderIndex})
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-lime-950/60 border border-lime-700/50 text-lime-300 font-mono font-black text-xs">
                            N° {item.checkNumber || 'S/N'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono font-black text-white text-sm">
                        $ {Number(item.amount || 0).toLocaleString('es-AR')}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span className="font-mono font-bold text-slate-200 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-lime-400" />
                            {formatChequeDateAR(item.paymentDate)}
                          </span>
                          {!isPaid && days !== null && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold w-fit border ${
                                days < 0
                                  ? 'bg-red-950/80 text-red-300 border-red-700/60'
                                  : days <= CHEQUES_ALERT_WINDOW_DAYS
                                  ? 'bg-amber-950/80 text-amber-300 border-amber-700/60 animate-pulse'
                                  : 'bg-slate-800/70 text-slate-400 border-slate-700'
                              }`}
                            >
                              {days <= CHEQUES_ALERT_WINDOW_DAYS && <AlertTriangle className="w-2.5 h-2.5" />}
                              <span>{describeChequeDays(days)}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 max-w-md">
                        <p className="text-slate-200 leading-snug whitespace-pre-wrap">
                          {item.description || <span className="italic text-slate-500">Sin descripción</span>}
                        </p>
                        {item.updatedBy && (
                          <span className="text-[10px] text-slate-500 block mt-0.5">
                            Act.: {item.updatedBy} {item.updatedAt ? `· ${item.updatedAt}` : ''}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => onToggleStatus(item.id)}
                            title="Haz clic para cambiar entre PAGADO y PENDIENTE"
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border transition-all cursor-pointer active:scale-95 ${
                              isPaid
                                ? 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border-emerald-600/70'
                                : 'bg-amber-950/80 hover:bg-amber-900 text-amber-300 border-amber-600/70'
                            }`}
                          >
                            {isPaid ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                <span>PAGADO</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                <span>PENDIENTE</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border ${
                              isPaid
                                ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                                : 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                            }`}
                          >
                            {isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                            <span>{isPaid ? 'PAGADO' : 'PENDIENTE'}</span>
                          </span>
                        )}
                      </td>

                      {canEdit && (
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenEditModal(item)}
                              className="p-1.5 rounded-lg bg-[#1a2233] hover:bg-blue-900/60 text-slate-300 hover:text-blue-200 border border-[#2a364f] transition cursor-pointer"
                              title="Editar cheque"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCheque(item.id)}
                              className="p-1.5 rounded-lg bg-[#1a2233] hover:bg-red-900/60 text-slate-300 hover:text-red-200 border border-[#2a364f] transition cursor-pointer"
                              title="Eliminar cheque"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Agregar / Editar Cheque (Exclusivo Gerencia y Administración) */}
      {isModalOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={onCloseModal}
        >
          <div
            className="w-full max-w-lg bg-[#121620] border border-lime-700/50 rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-gradient-to-r from-[#141c24] via-[#172520] to-[#141c24] border-b border-lime-800/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-lime-500/20 border border-lime-500/40 text-lime-400">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {editingCheque ? `Editar Cheque N° ${editingCheque.checkNumber}` : 'Registrar Nuevo Cheque'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Planilla de Cheques · Sincronizado con Calendario y Alertas BONO (5 días antes)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Número de Cheque *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCheckNumber}
                    onChange={(e) => {
                      setFormCheckNumber(e.target.value);
                      setWasSuggestedNumber(false);
                    }}
                    placeholder="Ej: 33829153"
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-lime-400 text-white font-mono font-bold focus:outline-none"
                  />
                  {wasSuggestedNumber && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-lime-300">
                      <Sparkles className="w-3 h-3" />
                      Correlativo sugerido automáticamente (puedes editarlo)
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Valor ($ ARS) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="Ej: 450000"
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-lime-400 text-white font-mono font-bold focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Fecha a Pagar *
                  </label>
                  <input
                    type="date"
                    required
                    value={formPaymentDate}
                    onChange={(e) => setFormPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-lime-400 text-white font-mono focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Estado del Cheque
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormStatus('PENDIENTE')}
                      className={`py-2 px-3 rounded-xl font-black text-xs border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        formStatus === 'PENDIENTE'
                          ? 'bg-amber-500/25 text-amber-300 border-amber-500'
                          : 'bg-[#0c1018] text-slate-400 border-[#263148] hover:text-white'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>PENDIENTE</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormStatus('PAGADO')}
                      className={`py-2 px-3 rounded-xl font-black text-xs border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        formStatus === 'PAGADO'
                          ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500'
                          : 'bg-[#0c1018] text-slate-400 border-[#263148] hover:text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>PAGADO</span>
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Descripción (Beneficiario / Concepto)
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ej: Pago proveedor uniformes · Cuota 4 OSPAT · Compra insumos..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a364f] focus:border-lime-400 text-white focus:outline-none resize-none"
                />
              </div>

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
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-lime-500 hover:bg-lime-400 text-black font-black text-xs shadow-lg cursor-pointer transition active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingCheque ? 'Guardar Cambios' : 'Registrar Cheque'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
