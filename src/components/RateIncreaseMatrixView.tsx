import React, { useState, useEffect, useMemo } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TrendingUp,
  Plus,
  Trash2,
  Search,
  Download,
  FileText,
  Save,
  Loader2,
  CheckCircle2,
  Lock,
  Sparkles,
  BarChart3,
  Table as TableIcon,
  AlertTriangle,
  RefreshCw,
  X,
  Check,
  Percent,
  Calendar,
  ArrowUpRight,
} from 'lucide-react';
import { UserPersona } from '../types';
import {
  RateIncreaseMatrixData,
  RateMatrixClientRow,
  RateRowColorTag,
  RATE_ROW_COLOR_STYLES,
  COLOR_TAG_ORDER,
  STORAGE_KEY_RATE_MATRIX,
  RATE_MATRIX_MUTATION_EVENT,
  canAccessRateMatrix,
  canSyncRateMatrixToBilling,
  getRateIncreaseMatrix,
  saveRateIncreaseMatrix,
  mergeRateIncreaseMatrix,
  applyMonthReferencePercent,
  calculateNextMonthRate,
  computeRateWithVat,
  formatRateARS,
  formatPercentAR,
  getMonthLabelUpper,
  getNextMonthPeriod,
  computeRateMatrixAnalytics,
  previewSyncMatrixToBilling,
  executeSyncMatrixToBilling,
  RateSyncMatchPreview,
} from '../data/rateIncreaseMatrixData';
import {
  forceSaveToCloudNow,
  subscribeToCloudSync,
} from '../utils/cloudSyncService';
import { applyRegisteredCreatorPdfFooter } from '../utils/pdfExportUtils';
import { CSV_REGISTERED_WATERMARK } from '../utils/exportUtils';
import { formatPeriodName } from '../utils/dateUtils';

interface RateIncreaseMatrixViewProps {
  currentPersona: UserPersona;
  onNotify?: (msg: string) => void;
}

export const RateIncreaseMatrixView: React.FC<RateIncreaseMatrixViewProps> = ({
  currentPersona,
  onNotify,
}) => {
  const hasAccess = canAccessRateMatrix(currentPersona);
  const canSyncBilling = canSyncRateMatrixToBilling(currentPersona);

  const [matrixData, setMatrixData] = useState<RateIncreaseMatrixData>(() =>
    getRateIncreaseMatrix()
  );
  const [activeSubView, setActiveSubView] = useState<'matriz' | 'informes'>('matriz');
  const [searchTerm, setSearchTerm] = useState('');
  const [colorFilter, setColorFilter] = useState<'ALL' | RateRowColorTag>('ALL');

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Modal: Agregar nuevo mes
  const [isAddMonthModalOpen, setIsAddMonthModalOpen] = useState(false);
  const [newMonthPeriod, setNewMonthPeriod] = useState('');
  const [newMonthRefPct, setNewMonthRefPct] = useState('3.00');

  // Modal: Sincronizar tarifas a Planillas Gerenciales -> Clientes (Facturación)
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncTargetPeriod, setSyncTargetPeriod] = useState<string>('2026-12');
  const [syncMatches, setSyncMatches] = useState<RateSyncMatchPreview[]>([]);
  const [syncUnmatched, setSyncUnmatched] = useState<string[]>([]);
  const [selectedSyncIds, setSelectedSyncIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const refresh = () => {
      setMatrixData((prev) => mergeRateIncreaseMatrix(prev, getRateIncreaseMatrix()));
    };
    window.addEventListener(RATE_MATRIX_MUTATION_EVENT, refresh);
    window.addEventListener('storage', refresh);
    const unsub = subscribeToCloudSync((payload) => {
      const touchesMatrix =
        payload.type === 'SHEET_MUTATION' ||
        payload.type === 'FULL_STATE_SYNC' ||
        Boolean(payload.stateSnapshot && STORAGE_KEY_RATE_MATRIX in payload.stateSnapshot);
      if (touchesMatrix) {
        refresh();
      }
    });
    return () => {
      window.removeEventListener(RATE_MATRIX_MUTATION_EVENT, refresh);
      window.removeEventListener('storage', refresh);
      unsub();
    };
  }, []);

  const persistMatrix = (nextData: RateIncreaseMatrixData, summary: string) => {
    const saved = saveRateIncreaseMatrix(nextData, currentPersona, summary);
    setMatrixData(saved);
    setHasUnsavedChanges(true);
    setSaveStatus('idle');
  };

  const handleManualSaveToCloud = async (customLabel?: string) => {
    setSaveStatus('saving');
    const summaryText =
      customLabel || `${currentPersona.name} guardó manualmente la Matriz y Aumentos`;
    const saved = saveRateIncreaseMatrix(matrixData, currentPersona, summaryText);
    setMatrixData(saved);

    await forceSaveToCloudNow(
      'SHEET_MUTATION',
      summaryText,
      {
        name: currentPersona.name,
        profile: currentPersona.profileType || currentPersona.department,
        email: currentPersona.email,
      },
      saved
    );

    const timeStr = new Date().toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setHasUnsavedChanges(false);
    setSaveStatus('saved');
    setLastSavedAt(timeStr);
    onNotify?.('✓ Matriz y Aumentos guardada y asegurada en la nube.');
  };

  // --- Matrix Row & Cell Handlers ---
  const handleAddClientRow = () => {
    const nextOrder = matrixData.rows.length + 1;
    const emptyCells: RateMatrixClientRow['cells'] = {};
    matrixData.months.forEach((m) => {
      emptyCells[m.period] = { rate: null, percentApplied: null };
    });
    const newRow: RateMatrixClientRow = {
      id: `rm-${Date.now()}`,
      order: nextOrder,
      clientName: '',
      colorTag: 'green',
      showVatDual: false,
      cells: emptyCells,
      updatedAtMs: Date.now(),
      updatedBy: currentPersona.name,
    };
    persistMatrix(
      { ...matrixData, rows: [...matrixData.rows, newRow] },
      `${currentPersona.name} agregó un nuevo cliente/presupuesto en Matriz y Aumentos`
    );
    onNotify?.('Nueva fila de cliente/presupuesto agregada al final de la matriz.');
  };

  const handleDeleteClientRow = (rowId: string) => {
    const target = matrixData.rows.find((r) => r.id === rowId);
    if (!window.confirm(`¿Deseas eliminar "${target?.clientName || 'este cliente'}" de Matriz y Aumentos?`)) {
      return;
    }
    const nextRows = matrixData.rows
      .filter((r) => r.id !== rowId)
      .map((r, idx) => ({ ...r, order: idx + 1 }));
    persistMatrix(
      {
        ...matrixData,
        rows: nextRows,
        deletedRowIds: Array.from(new Set([...(matrixData.deletedRowIds || []), rowId])),
      },
      `${currentPersona.name} eliminó "${target?.clientName || 'Cliente'}" de Matriz y Aumentos`
    );
    onNotify?.(`"${target?.clientName || 'Cliente'}" eliminado de la matriz.`);
  };

  const handleClientNameChange = (rowId: string, clientName: string) => {
    const nextRows = matrixData.rows.map((r) =>
      r.id === rowId ? { ...r, clientName } : r
    );
    persistMatrix(
      { ...matrixData, rows: nextRows },
      `${currentPersona.name} editó el nombre de un cliente en Matriz y Aumentos`
    );
  };

  const handleCycleColorTag = (rowId: string) => {
    const nextRows = matrixData.rows.map((r) => {
      if (r.id !== rowId) return r;
      const idx = COLOR_TAG_ORDER.indexOf(r.colorTag);
      const nextColor = COLOR_TAG_ORDER[(idx + 1) % COLOR_TAG_ORDER.length];
      return { ...r, colorTag: nextColor };
    });
    persistMatrix(
      { ...matrixData, rows: nextRows },
      `${currentPersona.name} cambió el color de grupo en Matriz y Aumentos`
    );
  };

  const handleToggleVatDual = (rowId: string) => {
    const nextRows = matrixData.rows.map((r) =>
      r.id === rowId ? { ...r, showVatDual: !r.showVatDual } : r
    );
    persistMatrix(
      { ...matrixData, rows: nextRows },
      `${currentPersona.name} actualizó visualización con IVA en Matriz y Aumentos`
    );
  };

  const handleCellRateChange = (rowId: string, period: string, rawVal: string) => {
    const trimmed = rawVal.trim();
    const parsed = trimmed === '' ? null : parseFloat(trimmed);
    const safeRate = parsed !== null && !isNaN(parsed) ? Math.max(0, parsed) : null;

    const nextRows = matrixData.rows.map((r) => {
      if (r.id !== rowId) return r;
      const existing = r.cells[period] || { rate: null, percentApplied: null };
      return {
        ...r,
        cells: {
          ...r.cells,
          [period]: { ...existing, rate: safeRate },
        },
      };
    });
    persistMatrix(
      { ...matrixData, rows: nextRows },
      `${currentPersona.name} actualizó tarifa (${period}) en Matriz y Aumentos`
    );
  };

  const handleCellPercentChange = (
    rowId: string,
    period: string,
    monthIdx: number,
    rawVal: string
  ) => {
    const trimmed = rawVal.trim();
    const parsed = trimmed === '' ? null : parseFloat(trimmed);
    const safePct = parsed !== null && !isNaN(parsed) ? parsed : null;
    const prevPeriod = monthIdx > 0 ? matrixData.months[monthIdx - 1].period : null;

    const nextRows = matrixData.rows.map((r) => {
      if (r.id !== rowId) return r;
      const existing = r.cells[period] || { rate: null, percentApplied: null };
      let nextRate = existing.rate;

      // Si existe tarifa en el mes anterior y se ingresó un porcentaje, recalcular la tarifa automáticamente
      if (prevPeriod && safePct !== null) {
        const prevRate = r.cells[prevPeriod]?.rate;
        if (prevRate !== null && prevRate !== undefined && prevRate > 0) {
          nextRate = calculateNextMonthRate(prevRate, safePct);
        }
      }

      return {
        ...r,
        cells: {
          ...r.cells,
          [period]: { ...existing, rate: nextRate, percentApplied: safePct },
        },
      };
    });

    persistMatrix(
      { ...matrixData, rows: nextRows },
      `${currentPersona.name} actualizó % de aumento (${period}) en Matriz y Aumentos`
    );
  };

  const handleMonthRefPercentChange = (period: string, rawVal: string) => {
    const parsed = parseFloat(rawVal);
    const safePct = !isNaN(parsed) ? parsed : 0;
    const nextMonths = matrixData.months.map((m) =>
      m.period === period ? { ...m, referencePercent: safePct } : m
    );
    persistMatrix(
      { ...matrixData, months: nextMonths },
      `${currentPersona.name} actualizó el índice mensual de ${period} (${safePct}%)`
    );
  };

  const handleApplyMonthPercentToAll = (period: string) => {
    const m = matrixData.months.find((x) => x.period === period);
    if (!m) return;
    const hasAnyExisting = matrixData.rows.some(
      (r) => r.cells[period]?.rate !== null && r.cells[period]?.rate !== undefined
    );
    let onlyEmpty = false;
    if (hasAnyExisting) {
      const recalcAll = window.confirm(
        `Ya existen tarifas cargadas en ${m.label}.\n\n` +
          `• Aceptar: Recalcular TODOS los clientes con ${formatPercentAR(m.referencePercent)} sobre el mes anterior.\n` +
          `• Cancelar: Completar únicamente los clientes que todavía están vacíos en ${m.label}.`
      );
      onlyEmpty = !recalcAll;
    }
    const updated = applyMonthReferencePercent(matrixData, period, onlyEmpty);
    persistMatrix(
      updated,
      `${currentPersona.name} aplicó el aumento de ${formatPercentAR(m.referencePercent)} en ${m.label}`
    );
    onNotify?.(
      `✓ Aumento de ${formatPercentAR(m.referencePercent)} aplicado en ${m.label}. Puedes ajustar individualmente cualquier cliente.`
    );
  };

  const handleOpenAddMonthModal = () => {
    const lastPeriod = matrixData.months[matrixData.months.length - 1]?.period || '2026-12';
    setNewMonthPeriod(getNextMonthPeriod(lastPeriod));
    setNewMonthRefPct('3.00');
    setIsAddMonthModalOpen(true);
  };

  const handleConfirmAddMonth = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newMonthPeriod.trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(clean)) {
      alert('Ingresa un período válido en formato YYYY-MM (ej: 2027-01).');
      return;
    }
    if (matrixData.months.some((m) => m.period === clean)) {
      alert('Ese mes ya existe en la matriz.');
      return;
    }
    const refPct = parseFloat(newMonthRefPct) || 0;
    const nextMonths = [
      ...matrixData.months,
      { period: clean, label: getMonthLabelUpper(clean), referencePercent: refPct },
    ].sort((a, b) => a.period.localeCompare(b.period));

    const nextRows = matrixData.rows.map((r) => ({
      ...r,
      cells: {
        ...r.cells,
        [clean]: r.cells[clean] || { rate: null, percentApplied: null },
      },
    }));

    persistMatrix(
      { ...matrixData, months: nextMonths, rows: nextRows },
      `${currentPersona.name} agregó el mes ${getMonthLabelUpper(clean)} (${clean}) a Matriz y Aumentos`
    );
    setIsAddMonthModalOpen(false);
    onNotify?.(`Mes ${getMonthLabelUpper(clean)} (${clean}) agregado con índice ${formatPercentAR(refPct)}.`);
  };

  // --- Sync to Managerial Client Billing ---
  const refreshSyncPreview = (period: string) => {
    const res = previewSyncMatrixToBilling(matrixData, period);
    setSyncMatches(res.matches);
    setSyncUnmatched(res.unmatchedMatrixClients);
    const initSel: Record<string, boolean> = {};
    res.matches.forEach((m) => {
      initSel[m.billingClientId] = true;
    });
    setSelectedSyncIds(initSel);
  };

  const handleOpenSyncModal = () => {
    const defaultPeriod =
      matrixData.months[matrixData.months.length - 1]?.period || '2026-12';
    setSyncTargetPeriod(defaultPeriod);
    refreshSyncPreview(defaultPeriod);
    setIsSyncModalOpen(true);
  };

  const handleChangeSyncPeriod = (period: string) => {
    setSyncTargetPeriod(period);
    refreshSyncPreview(period);
  };

  const handleConfirmSyncToBilling = () => {
    const chosen = syncMatches.filter((m) => selectedSyncIds[m.billingClientId]);
    if (chosen.length === 0) {
      onNotify?.('No seleccionaste ningún cliente para sincronizar.');
      return;
    }
    const { updatedCount } = executeSyncMatrixToBilling(syncTargetPeriod, chosen);
    setIsSyncModalOpen(false);
    onNotify?.(
      `✓ ${updatedCount} tarifa(s) hora actualizadas automáticamente en Planillas Gerenciales → Clientes (${formatPeriodName(syncTargetPeriod)}).`
    );
  };

  // --- Filtered Rows & Analytics ---
  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return matrixData.rows.filter((r) => {
      if (colorFilter !== 'ALL' && r.colorTag !== colorFilter) return false;
      if (!q) return true;
      return r.clientName.toLowerCase().includes(q);
    });
  }, [matrixData.rows, searchTerm, colorFilter]);

  const analytics = useMemo(() => computeRateMatrixAnalytics(matrixData), [matrixData]);

  // --- Export CSV ---
  const handleExportCSV = () => {
    const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['N°', 'CLIENTES'];
    matrixData.months.forEach((m) => {
      headers.push(`${m.label} (${m.referencePercent}%) - Tarifa $`);
      headers.push(`${m.label} - % Aumento`);
    });

    const rows = filteredRows.map((r) => {
      const cols: string[] = [String(r.order), escape(r.clientName)];
      matrixData.months.forEach((m) => {
        const cell = r.cells[m.period];
        if (cell && cell.rate !== null && cell.rate !== undefined) {
          const rateLabel = r.showVatDual
            ? `${formatRateARS(cell.rate)} // ${formatRateARS(computeRateWithVat(cell.rate))} IVA INC`
            : formatRateARS(cell.rate);
          cols.push(escape(rateLabel));
        } else {
          cols.push(escape(''));
        }
        cols.push(
          escape(
            cell && cell.percentApplied !== null && cell.percentApplied !== undefined
              ? formatPercentAR(cell.percentApplied)
              : ''
          )
        );
      });
      return cols.join(';');
    });

    const csv =
      `\uFEFF# ${CSV_REGISTERED_WATERMARK}\n# MATRIZ Y AUMENTOS - TARIFARIO Y PRESUPUESTOS DE CLIENTES\n` +
      headers.map(escape).join(';') +
      '\n' +
      rows.join('\n') +
      `\n\n"# ${CSV_REGISTERED_WATERMARK}"\n`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `INVICT_Matriz_y_Aumentos_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Matriz y Aumentos exportada a CSV.');
  };

  // --- Export PDF ---
  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(190, 38, 41);
    doc.rect(0, 0, pageWidth, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('INVICT SECURITY SOLUTIONS S.A.', 14, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('MATRIZ Y AUMENTOS — TARIFARIO Y PRESUPUESTOS POR CLIENTE (EXCLUSIVO GERENCIA & SUBGERENCIA)', 14, 15);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-AR')}`, pageWidth - 14, 12, { align: 'right' });

    doc.setTextColor(20, 25, 35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('EVOLUCIÓN MENSUAL DE TARIFAS Y PORCENTAJES DE AUMENTO', 14, 27);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Clientes en vista: ${filteredRows.length} · Tarifa Promedio (${analytics.latestActiveMonthLabel}): ${formatRateARS(analytics.latestAvgRate)} · Aumento Acumulado Promedio: ${formatPercentAR(analytics.overallAvgCumulativePercent)}`,
      14,
      32
    );

    const headRow = ['#', 'CLIENTES'];
    matrixData.months.forEach((m) => {
      headRow.push(`${m.label}\n(${formatPercentAR(m.referencePercent)})`);
      headRow.push('% Aum.');
    });

    const bodyRows = filteredRows.map((r) => {
      const rowCells: string[] = [`${r.order}-`, r.clientName];
      matrixData.months.forEach((m) => {
        const cell = r.cells[m.period];
        if (cell && cell.rate !== null && cell.rate !== undefined) {
          rowCells.push(
            r.showVatDual
              ? `${formatRateARS(cell.rate)} // ${formatRateARS(computeRateWithVat(cell.rate))}`
              : formatRateARS(cell.rate)
          );
        } else {
          rowCells.push('-');
        }
        rowCells.push(
          cell && cell.percentApplied !== null && cell.percentApplied !== undefined
            ? formatPercentAR(cell.percentApplied)
            : ''
        );
      });
      return rowCells;
    });

    autoTable(doc, {
      startY: 36,
      head: [headRow],
      body: bodyRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
      },
      bodyStyles: { fontSize: 6.5, textColor: [30, 41, 59] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { bottom: 16, left: 10, right: 10 },
    });

    applyRegisteredCreatorPdfFooter(doc, 'Matriz y Aumentos · Tarifario & Presupuestos por Cliente');
    doc.save(`INVICT_Matriz_y_Aumentos_${new Date().toISOString().slice(0, 10)}.pdf`);
    onNotify?.('Matriz y Aumentos exportada a PDF.');
  };

  if (!hasAccess) {
    return (
      <div className="p-8 rounded-2xl bg-[#121620] border border-[#22293b] text-center space-y-3 max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-amber-950/60 border border-amber-700/60 text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-white">Acceso Exclusivo: Gerencia y Subgerencia</h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          El módulo <strong>Matriz y Aumentos</strong> es confidencial y únicamente puede ser visualizado y modificado por <strong>Gerencia (Yamila)</strong> y <strong>Subgerencia (Laura)</strong>.
        </p>
      </div>
    );
  }

  // SVG Chart geometry for Evolución de Tarifa Promedio
  const activeChartPoints = analytics.monthlySeries.filter((m) => m.avgRate > 0);
  const chartMin =
    activeChartPoints.length > 0
      ? Math.floor(Math.min(...activeChartPoints.map((p) => p.avgRate)) * 0.96)
      : 0;
  const chartMax =
    activeChartPoints.length > 0
      ? Math.ceil(Math.max(...activeChartPoints.map((p) => p.avgRate)) * 1.03)
      : 10000;
  const chartRange = Math.max(1, chartMax - chartMin);

  return (
    <div className="space-y-5 animate-in fade-in">
      {/* Header Banner */}
      <div className="p-5 bg-gradient-to-r from-[#131926] via-[#192235] to-[#131926] border border-[#2b3752] rounded-3xl shadow-xl flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full flex items-center gap-1">
              <Percent className="w-3 h-3" />
              Matriz y Aumentos · Tarifario & Presupuestos
            </span>
            <span className="px-2.5 py-0.5 text-[10px] font-bold uppercase bg-rose-950/80 text-rose-300 border border-rose-700/60 rounded-full flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-rose-400" />
              Edición Habilitada (Exclusivo Gerencia & Subgerencia)
            </span>
          </div>
          <h1 className="text-xl font-black text-white tracking-tight">
            Matriz y Aumentos de Clientes & Presupuestos
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Evolución mensual de valor hora por cliente, índices de aumento objetivo y porcentaje efectivamente aplicado. Al modificar el <strong>%</strong> de una celda, la tarifa se recalcula automáticamente sobre el mes anterior (siempre editable manualmente).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleManualSaveToCloud()}
            disabled={saveStatus === 'saving'}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-black text-xs shadow-lg transition-all cursor-pointer active:scale-95 border ${
              saveStatus === 'saving'
                ? 'bg-emerald-800/80 text-emerald-200 border-emerald-600 cursor-wait'
                : hasUnsavedChanges
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-400 ring-2 ring-emerald-500/40 animate-pulse'
                : saveStatus === 'saved'
                ? 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-600/80'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-500/80'
            }`}
          >
            {saveStatus === 'saving' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>✓ Guardado {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{hasUnsavedChanges ? 'Guardar Cambios Ahora' : 'Guardar en la Nube'}</span>
              </>
            )}
          </button>

          {canSyncBilling && (
            <button
              type="button"
              onClick={handleOpenSyncModal}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs shadow-lg transition-all cursor-pointer active:scale-95"
              title="Actualizar las tarifas hora en Planillas Gerenciales → Clientes (Facturación) usando los valores confirmados de un mes"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sincronizar a Facturación</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
          >
            <FileText className="w-3.5 h-3.5 text-rose-400" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Sub-Views Switcher & Quick KPIs Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 p-1.5 bg-[#0f131c] border border-[#232d42] rounded-2xl w-fit">
          <button
            type="button"
            onClick={() => setActiveSubView('matriz')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeSubView === 'matriz'
                ? 'bg-[#BE2629] text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <TableIcon className="w-4 h-4" />
            <span>1. Matriz de Aumentos ({matrixData.rows.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('informes')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeSubView === 'informes'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>2. Informes Visuales</span>
            {analytics.laggingClients.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/25 text-amber-300 border border-amber-500/50">
                {analytics.laggingClients.length} rezag.
              </span>
            )}
          </button>
        </div>

        {activeSubView === 'matriz' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-2 bg-[#121620] border border-[#22293b] rounded-xl min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar cliente o presupuesto..."
                className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleOpenAddMonthModal}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-950/80 hover:bg-blue-900 text-blue-200 border border-blue-700/60 font-bold text-xs shadow transition cursor-pointer active:scale-95"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>+ Agregar Mes</span>
            </button>

            <button
              type="button"
              onClick={handleAddClientRow}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow transition cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>+ Nuevo Cliente</span>
            </button>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* SUB-VISTA 1: MATRIZ DE AUMENTOS (ESTILO PDF INTERACTIVO)          */}
      {/* ================================================================= */}
      {activeSubView === 'matriz' && (
        <div className="space-y-4">
          {/* Color Group Filter Bar */}
          <div className="flex items-center gap-1.5 flex-wrap px-3 py-2 bg-[#10141f] border border-[#20293d] rounded-2xl text-[11px]">
            <span className="text-slate-400 font-semibold mr-1">Filtrar por color:</span>
            <button
              type="button"
              onClick={() => setColorFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer border ${
                colorFilter === 'ALL'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#161c2a] text-slate-300 border-[#263149] hover:text-white'
              }`}
            >
              Todos ({matrixData.rows.length})
            </button>
            {COLOR_TAG_ORDER.map((tag) => {
              const count = matrixData.rows.filter((r) => r.colorTag === tag).length;
              if (count === 0) return null;
              const st = RATE_ROW_COLOR_STYLES[tag];
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setColorFilter(tag)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer border ${
                    colorFilter === tag
                      ? `${st.bg} ${st.text} ${st.border} ring-1 ring-white/40`
                      : 'bg-[#161c2a] text-slate-300 border-[#263149] hover:text-white'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                  <span>{count}</span>
                </button>
              );
            })}
            <span className="ml-auto text-[10px] text-slate-400 hidden lg:inline">
              Tip: Haz clic en el punto de color de cada cliente para cambiar su color de grupo · Botón <strong>IVA</strong> muestra Neto // Con IVA 21%.
            </span>
          </div>

          {/* Interactive Spreadsheet Table */}
          <div className="rounded-2xl bg-[#121620] border border-[#22293b] shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#181f2e] border-b border-[#2b3650] text-slate-200 uppercase text-[10px] font-black tracking-wider">
                    <th className="py-3 px-2.5 text-center w-10 sticky left-0 z-20 bg-[#181f2e] border-r border-[#27324a]">
                      #
                    </th>
                    <th className="py-3 px-3 min-w-[260px] sticky left-10 z-20 bg-[#181f2e] border-r-2 border-[#31405e]">
                      CLIENTES / PRESUPUESTOS
                    </th>
                    {matrixData.months.map((m, mIdx) => (
                      <th
                        key={m.period}
                        colSpan={2}
                        className="py-2 px-2.5 text-center border-r-2 border-[#2e3b56] min-w-[240px]"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <div className="flex items-center justify-center gap-1.5">
                            <span className="text-white font-black tracking-wide">{m.label}</span>
                            <div className="inline-flex items-center bg-[#0f1420] border border-emerald-600/60 rounded-lg px-1.5 py-0.5">
                              <input
                                type="number"
                                step="0.01"
                                value={m.referencePercent}
                                onChange={(e) => handleMonthRefPercentChange(m.period, e.target.value)}
                                className="w-12 bg-transparent text-emerald-300 font-mono font-bold text-[11px] text-right focus:outline-none"
                                title="Índice de aumento de referencia del mes (%)"
                              />
                              <span className="text-emerald-400 text-[10px] font-mono ml-0.5">%</span>
                            </div>
                            {mIdx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleApplyMonthPercentToAll(m.period)}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/60 text-[9px] font-black transition cursor-pointer"
                                title={`Calcular tarifas de ${m.label} aplicando ${formatPercentAR(m.referencePercent)} sobre ${matrixData.months[mIdx - 1].label}`}
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                <span>Aplicar</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 w-full text-[9px] text-slate-400 font-semibold pt-0.5 border-t border-white/10">
                            <span>Valor Hora ($)</span>
                            <span>% Aum.</span>
                          </div>
                        </div>
                      </th>
                    ))}
                    <th className="py-3 px-2 text-center w-12">Acc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2638]">
                  {filteredRows.map((row) => {
                    const colorStyle = RATE_ROW_COLOR_STYLES[row.colorTag] || RATE_ROW_COLOR_STYLES.green;
                    return (
                      <tr key={row.id} className="hover:bg-[#161e2e]/80 transition-colors">
                        {/* Sticky # */}
                        <td className="py-2 px-2 text-center font-mono font-bold text-slate-400 sticky left-0 z-10 bg-[#121620] border-r border-[#232d42]">
                          {row.order}-
                        </td>

                        {/* Sticky Client Name with PDF Color Tag + IVA toggle */}
                        <td
                          className={`py-1.5 px-2.5 sticky left-10 z-10 border-r-2 border-[#31405e] ${colorStyle.bg}`}
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCycleColorTag(row.id)}
                              className={`w-3.5 h-3.5 rounded-full ${colorStyle.dot} shrink-0 ring-2 ring-black/40 hover:scale-125 transition cursor-pointer`}
                              title={`Color de grupo: ${colorStyle.label} (clic para cambiar)`}
                            />
                            <input
                              type="text"
                              value={row.clientName}
                              onChange={(e) => handleClientNameChange(row.id, e.target.value)}
                              placeholder="Nombre del cliente..."
                              className={`w-full bg-transparent focus:bg-[#0e131d] border border-transparent focus:border-white/30 rounded px-1.5 py-1 text-xs font-extrabold uppercase tracking-tight ${colorStyle.text} focus:text-white focus:outline-none`}
                            />
                            <button
                              type="button"
                              onClick={() => handleToggleVatDual(row.id)}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black border shrink-0 transition cursor-pointer ${
                                row.showVatDual
                                  ? 'bg-amber-500/30 text-amber-200 border-amber-400'
                                  : 'bg-black/25 text-slate-400 border-white/10 hover:text-white'
                              }`}
                              title="Activar/desactivar vista doble: Valor Neto // Con IVA 21% incluido"
                            >
                              IVA
                            </button>
                          </div>
                        </td>

                        {/* Month Pairs: Rate ($) + % Applied */}
                        {matrixData.months.map((m, mIdx) => {
                          const cell = row.cells[m.period] || { rate: null, percentApplied: null };
                          const pct = cell.percentApplied;
                          const isZero = pct === 0;
                          const isPositive = pct !== null && pct !== undefined && pct > 0;
                          const isCustomPct =
                            isPositive && Math.abs(pct - m.referencePercent) > 0.05;

                          const pctCellBg = isCustomPct
                            ? 'bg-cyan-950/60 text-cyan-200'
                            : isPositive
                            ? 'bg-emerald-900/55 text-emerald-200'
                            : isZero
                            ? 'bg-emerald-950/35 text-amber-300'
                            : 'bg-[#10141f] text-slate-400';

                          return (
                            <React.Fragment key={m.period}>
                              {/* Tarifa Hora ($) */}
                              <td className="py-1.5 px-2 text-right font-mono bg-[#111622] border-r border-[#1f283c] min-w-[145px]">
                                <div className="relative">
                                  <span className="absolute left-1.5 top-1 text-slate-500 text-[11px]">$</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={cell.rate === null || cell.rate === undefined ? '' : cell.rate}
                                    onChange={(e) =>
                                      handleCellRateChange(row.id, m.period, e.target.value)
                                    }
                                    placeholder="-"
                                    className="w-full bg-[#161c2a] focus:bg-[#0c1018] border border-[#253048] focus:border-emerald-400 rounded-md pl-4 pr-1.5 py-1 text-xs text-white text-right font-bold focus:outline-none"
                                  />
                                </div>
                                {row.showVatDual && cell.rate !== null && cell.rate !== undefined && cell.rate > 0 && (
                                  <div className="text-[10px] text-amber-300 font-bold mt-0.5 text-right whitespace-nowrap">
                                    // {formatRateARS(computeRateWithVat(cell.rate))}{' '}
                                    <span className="text-[8px] text-amber-400/80">IVA</span>
                                  </div>
                                )}
                              </td>

                              {/* % Aumento Aplicado */}
                              <td
                                className={`py-1.5 px-1.5 text-right font-mono border-r-2 border-[#2e3b56] min-w-[85px] ${pctCellBg}`}
                              >
                                <div className="relative">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={pct === null || pct === undefined ? '' : pct}
                                    onChange={(e) =>
                                      handleCellPercentChange(row.id, m.period, mIdx, e.target.value)
                                    }
                                    placeholder="-"
                                    className="w-full bg-black/25 focus:bg-[#0c1018] border border-white/10 focus:border-emerald-400 rounded-md pl-1.5 pr-4 py-1 text-xs text-right font-bold focus:outline-none"
                                    title={
                                      mIdx > 0
                                        ? `Cambiar este % recalcula automáticamente la tarifa de ${m.label} sobre ${matrixData.months[mIdx - 1].label}`
                                        : '% de aumento aplicado en este mes'
                                    }
                                  />
                                  <span className="absolute right-1.5 top-1 text-[10px] opacity-70">%</span>
                                </div>
                              </td>
                            </React.Fragment>
                          );
                        })}

                        {/* Delete Row */}
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteClientRow(row.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/40 transition cursor-pointer"
                            title="Eliminar fila"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={3 + matrixData.months.length * 2}
                        className="py-10 text-center text-slate-400 text-xs"
                      >
                        No se encontraron clientes con el filtro aplicado.
                      </td>
                    </tr>
                  )}
                </tbody>
                {/* Footer: Promedios mensuales */}
                <tfoot>
                  <tr className="bg-[#161d2c] border-t-2 border-[#2e3b56] font-mono text-xs font-bold">
                    <td
                      colSpan={2}
                      className="py-3 px-3 text-white font-sans uppercase sticky left-0 z-10 bg-[#161d2c] border-r-2 border-[#31405e]"
                    >
                      PROMEDIO GENERAL ({matrixData.rows.length} servicios)
                    </td>
                    {analytics.monthlySeries.map((ms) => (
                      <React.Fragment key={ms.period}>
                        <td className="py-3 px-2 text-right text-emerald-300 border-r border-[#232f47]">
                          {ms.avgRate > 0 ? formatRateARS(ms.avgRate) : '-'}
                        </td>
                        <td className="py-3 px-2 text-right text-cyan-300 border-r-2 border-[#2e3b56]">
                          {ms.activeClientsCount > 0 ? formatPercentAR(ms.avgAppliedPercent) : '-'}
                        </td>
                      </React.Fragment>
                    ))}
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Bottom Cloud Save Bar */}
            <div className="p-4 border-t border-[#1f273a] bg-[#10141f] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Todos los cambios se sincronizan en tiempo real entre <strong>Gerencia (Yamila)</strong> y <strong>Subgerencia (Laura)</strong>. Presiona <strong>Guardar Información en la Nube</strong> al finalizar.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleManualSaveToCloud()}
                disabled={saveStatus === 'saving'}
                className="flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
              >
                {saveStatus === 'saving' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Guardando en la nube...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Guardar Información en la Nube</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VISTA 2: INFORMES VISUALES DE MATRIZ Y AUMENTOS               */}
      {/* ================================================================= */}
      {activeSubView === 'informes' && (
        <div className="space-y-5 animate-in fade-in">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-[#121620] border border-[#222c42] shadow">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Tarifa Hora Promedio ({analytics.latestActiveMonthLabel})
              </span>
              <div className="text-2xl font-black font-mono text-emerald-300 mt-1">
                {formatRateARS(analytics.latestAvgRate)}
              </div>
              <span className="text-[11px] text-slate-400 block mt-1">
                Inicio: <strong className="font-mono text-slate-200">{formatRateARS(analytics.firstAvgRate)}</strong>
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#121620] border border-[#222c42] shadow">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Aumento Acumulado Promedio
              </span>
              <div className="text-2xl font-black font-mono text-cyan-300 mt-1 flex items-center gap-1.5">
                <ArrowUpRight className="w-5 h-5 text-cyan-400" />
                <span>+{formatPercentAR(analytics.overallAvgCumulativePercent)}</span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-1">
                Variación acumulada entre el 1° y último mes cargado
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#121620] border border-[#222c42] shadow">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Índice Objetivo vs. Real ({analytics.latestActiveMonthLabel})
              </span>
              <div className="text-2xl font-black font-mono text-white mt-1">
                {formatPercentAR(analytics.latestReferencePercent)}{' '}
                <span className="text-sm text-slate-400 font-normal">vs.</span>{' '}
                <span className="text-emerald-400">{formatPercentAR(analytics.latestAvgAppliedPercent)}</span>
              </div>
              <span className="text-[11px] text-slate-400 block mt-1">
                Traslado efectivo del índice mensual a la cartera
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#121620] border border-amber-700/50 shadow">
              <span className="text-[10px] font-bold uppercase text-amber-400 block">
                Clientes Rezagados / Congelados (0%)
              </span>
              <div className="text-2xl font-black font-mono text-amber-300 mt-1">
                {analytics.laggingClients.length}
              </div>
              <span className="text-[11px] text-slate-400 block mt-1">
                Servicios con 0% en algún mes o sin tarifa actualizada
              </span>
            </div>
          </div>

          {/* 2 Visual Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chart 1: Evolución de Tarifa Promedio Hora (SVG Line/Area) */}
            <div className="p-5 rounded-2xl bg-[#121620] border border-[#222c42] shadow space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <span>Evolución de Tarifa Hora Promedio</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Promedio real de tarifas netas cargadas por período
                  </p>
                </div>
              </div>

              {activeChartPoints.length > 0 ? (
                <div className="w-full pt-2">
                  <svg viewBox="0 0 520 210" className="w-full h-52 overflow-visible">
                    <defs>
                      <linearGradient id="rateAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {/* Horizontal grid lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                      const y = 24 + (1 - t) * 140;
                      const val = chartMin + t * chartRange;
                      return (
                        <g key={t}>
                          <line x1="65" y1={y} x2="500" y2={y} stroke="#1f293d" strokeDasharray="3 3" />
                          <text x="58" y={y + 4} textAnchor="end" fontSize="9" fill="#94a3b8" fontFamily="monospace">
                            ${Math.round(val).toLocaleString('es-AR')}
                          </text>
                        </g>
                      );
                    })}

                    {(() => {
                      const coords = activeChartPoints.map((pt, idx) => {
                        const x =
                          activeChartPoints.length === 1
                            ? 280
                            : 85 + (idx / (activeChartPoints.length - 1)) * 395;
                        const y = 24 + (1 - (pt.avgRate - chartMin) / chartRange) * 140;
                        return { ...pt, x, y };
                      });
                      const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
                      const areaPath =
                        coords.length > 1
                          ? `${linePath} L ${coords[coords.length - 1].x} 164 L ${coords[0].x} 164 Z`
                          : '';
                      return (
                        <>
                          {areaPath && <path d={areaPath} fill="url(#rateAreaGrad)" />}
                          {coords.length > 1 && (
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#34d399"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                          {coords.map((c) => (
                            <g key={c.period}>
                              <circle cx={c.x} cy={c.y} r="5.5" fill="#10b981" stroke="#0b0f18" strokeWidth="2.5" />
                              <text
                                x={c.x}
                                y={c.y - 11}
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="bold"
                                fill="#a7f3d0"
                                fontFamily="monospace"
                              >
                                {formatRateARS(c.avgRate)}
                              </text>
                              <text
                                x={c.x}
                                y="185"
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="bold"
                                fill="#cbd5e1"
                              >
                                {c.label}
                              </text>
                              <text
                                x={c.x}
                                y="198"
                                textAnchor="middle"
                                fontSize="9"
                                fill="#64748b"
                                fontFamily="monospace"
                              >
                                ({c.activeClientsCount} cl.)
                              </text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  Carga tarifas en la matriz para visualizar la evolución.
                </div>
              )}
            </div>

            {/* Chart 2: Comparativa Mensual: Índice Objetivo vs Promedio Real Aplicado */}
            <div className="p-5 rounded-2xl bg-[#121620] border border-[#222c42] shadow space-y-4">
              <div>
                <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-cyan-400" />
                  <span>Índice Objetivo (%) vs. Promedio Real Aplicado (%)</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Comparación directa por mes entre el índice de referencia y lo trasladado a clientes
                </p>
              </div>

              <div className="space-y-3.5">
                {analytics.monthlySeries.map((ms) => {
                  const maxPct = Math.max(
                    ...analytics.monthlySeries.map((x) => Math.max(x.referencePercent, x.avgAppliedPercent)),
                    5
                  );
                  const refWidth = Math.min(100, (ms.referencePercent / maxPct) * 100);
                  const realWidth = Math.min(100, (ms.avgAppliedPercent / maxPct) * 100);
                  return (
                    <div key={ms.period} className="p-3 rounded-xl bg-[#0e131e] border border-[#1f293e] space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-black text-white">{ms.label}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {ms.activeClientsCount} con tarifa · {ms.zeroCount} en 0%
                        </span>
                      </div>

                      <div className="space-y-1.5 text-[11px] font-mono">
                        <div className="flex items-center gap-2">
                          <span className="w-24 text-slate-400 font-sans text-[10px]">Índice Mes:</span>
                          <div className="flex-1 h-2.5 rounded-full bg-[#192234] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-500 transition-all duration-500"
                              style={{ width: `${refWidth}%` }}
                            />
                          </div>
                          <span className="w-14 text-right font-bold text-blue-300">
                            {formatPercentAR(ms.referencePercent)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="w-24 text-slate-400 font-sans text-[10px]">Prom. Real:</span>
                          <div className="flex-1 h-2.5 rounded-full bg-[#192234] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                              style={{ width: `${realWidth}%` }}
                            />
                          </div>
                          <span className="w-14 text-right font-bold text-emerald-300">
                            {ms.activeClientsCount > 0 ? formatPercentAR(ms.avgAppliedPercent) : 'Pend.'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Ranking de Aumento Acumulado + Clientes Rezagados */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Ranking Horizontal Bars */}
            <div className="lg:col-span-2 p-5 rounded-2xl bg-[#121620] border border-[#222c42] shadow space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    Ranking de Aumento Acumulado por Cliente (%)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Variación porcentual real desde la primera hasta la última tarifa registrada de cada cliente
                  </p>
                </div>
              </div>

              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {analytics.clientRankings.map((cr) => {
                  const maxCum = Math.max(
                    ...analytics.clientRankings.map((x) => Math.abs(x.cumulativePercent)),
                    6
                  );
                  const barW = Math.min(100, (Math.max(0, cr.cumulativePercent) / maxCum) * 100);
                  const st = RATE_ROW_COLOR_STYLES[cr.colorTag] || RATE_ROW_COLOR_STYLES.green;
                  return (
                    <div
                      key={cr.id}
                      className="p-2.5 rounded-xl bg-[#0e131e] border border-[#1d2638] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full ${st.dot} shrink-0`} />
                          <span className="font-bold text-white truncate">{cr.clientName}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                          <span className="text-slate-400 hidden sm:inline">
                            {formatRateARS(cr.firstRate)} →{' '}
                            <strong className="text-white">{formatRateARS(cr.latestRate)}</strong>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-black ${
                              cr.cumulativePercent === 0
                                ? 'bg-red-950/70 text-red-300 border border-red-700/60'
                                : cr.cumulativePercent >= analytics.overallAvgCumulativePercent
                                ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60'
                                : 'bg-amber-950/70 text-amber-300 border border-amber-700/60'
                            }`}
                          >
                            +{formatPercentAR(cr.cumulativePercent)}
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#192234] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            cr.cumulativePercent === 0
                              ? 'bg-red-500'
                              : cr.cumulativePercent >= analytics.overallAvgCumulativePercent
                              ? 'bg-emerald-400'
                              : 'bg-amber-400'
                          }`}
                          style={{ width: `${Math.max(cr.cumulativePercent > 0 ? 4 : 0, barW)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lagging / Frozen Clients Alert List */}
            <div className="p-5 rounded-2xl bg-[#121620] border border-amber-700/40 shadow space-y-3">
              <div>
                <h3 className="text-sm font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>Foco de Renegociación</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Clientes que tuvieron <strong>0%</strong> de aumento en algún mes o tarifa congelada
                </p>
              </div>

              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {analytics.laggingClients.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-emerald-950/30 border border-emerald-800/50 text-emerald-300 text-xs">
                    Todos los clientes tienen aumentos aplicados al día.
                  </div>
                ) : (
                  analytics.laggingClients.map((lc) => (
                    <div
                      key={lc.id}
                      className="p-3 rounded-xl bg-[#15131b] border border-amber-800/40 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white">{lc.clientName}</span>
                        <span className="text-[11px] font-mono text-amber-300 font-bold">
                          {formatRateARS(lc.latestRate)}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-200/90 leading-snug">{lc.issue}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: AGREGAR NUEVO MES                                          */}
      {/* ================================================================= */}
      {isAddMonthModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setIsAddMonthModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#121620] border border-[#2c3852] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-[#161d2c] border-b border-[#26314a] flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                <span>Agregar Nuevo Mes a la Matriz</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAddMonthModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmAddMonth} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Período (YYYY-MM) *
                </label>
                <input
                  type="month"
                  required
                  value={newMonthPeriod}
                  onChange={(e) => setNewMonthPeriod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a3650] focus:border-blue-400 text-white font-mono focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Índice de Aumento de Referencia (%) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newMonthRefPct}
                  onChange={(e) => setNewMonthRefPct(e.target.value)}
                  placeholder="Ej: 3.50"
                  className="w-full px-3 py-2 rounded-xl bg-[#0c1018] border border-[#2a3650] focus:border-blue-400 text-emerald-300 font-mono font-bold focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#212b40]">
                <button
                  type="button"
                  onClick={() => setIsAddMonthModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#1a2233] text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Agregar Mes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: SINCRONIZAR TARIFAS A FACTURACIÓN (PLANILLAS GERENCIALES)  */}
      {/* ================================================================= */}
      {isSyncModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in"
          onClick={() => setIsSyncModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl bg-[#121620] border border-cyan-700/50 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-[#151e2e] border-b border-[#25344d] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-cyan-400" />
                  <span>Sincronizar Tarifas a Planillas Gerenciales (Clientes Facturación)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Revisa y confirma qué clientes actualizarán su <strong>Tarifa Hora</strong> en el mes seleccionado (recalculando Subtotal, IVA y Total Neto automáticamente).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSyncModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#1f293d] flex flex-wrap items-center justify-between gap-3 bg-[#0f1420]">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-300 font-bold">Mes a sincronizar:</span>
                <select
                  value={syncTargetPeriod}
                  onChange={(e) => handleChangeSyncPeriod(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-[#171f30] border border-cyan-600/60 text-white font-bold text-xs cursor-pointer focus:outline-none"
                >
                  {matrixData.months.map((m) => (
                    <option key={m.period} value={m.period}>
                      {m.label} ({m.period}) — Ref. {formatPercentAR(m.referencePercent)}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[11px] font-mono text-cyan-300">
                {Object.values(selectedSyncIds).filter(Boolean).length} de {syncMatches.length} cliente(s) seleccionados
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {syncMatches.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                  <p>
                    No se encontraron tarifas cargadas en <strong>{formatPeriodName(syncTargetPeriod)}</strong> que coincidan con clientes de Facturación.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Si estás intentando sincronizar Diciembre, asegúrate de haber aplicado primero el porcentaje de aumento en la columna de Diciembre.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#161c2a] border-b border-[#253149] text-[10px] text-slate-400 uppercase">
                      <th className="py-2 px-2 text-center w-8">✓</th>
                      <th className="py-2 px-2">Matriz y Aumentos</th>
                      <th className="py-2 px-2">Cliente en Facturación</th>
                      <th className="py-2 px-2 text-right">Tarifa Actual</th>
                      <th className="py-2 px-2 text-right text-emerald-300">Nueva Tarifa</th>
                      <th className="py-2 px-2 text-right">Variación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1d2536] font-mono">
                    {syncMatches.map((m) => (
                      <tr key={m.billingClientId} className="hover:bg-[#172032]">
                        <td className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedSyncIds[m.billingClientId])}
                            onChange={(e) =>
                              setSelectedSyncIds((prev) => ({
                                ...prev,
                                [m.billingClientId]: e.target.checked,
                              }))
                            }
                            className="cursor-pointer accent-cyan-500"
                          />
                        </td>
                        <td className="py-2 px-2 font-sans font-bold text-white">{m.matrixClientName}</td>
                        <td className="py-2 px-2 font-sans text-slate-300">{m.billingClientName}</td>
                        <td className="py-2 px-2 text-right text-slate-400">{formatRateARS(m.oldHourlyRate)}</td>
                        <td className="py-2 px-2 text-right text-emerald-300 font-bold">
                          {formatRateARS(m.newHourlyRate)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-bold ${
                            m.diffAmount > 0
                              ? 'text-emerald-400'
                              : m.diffAmount < 0
                              ? 'text-red-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {m.diffAmount === 0
                            ? 'Sin cambio'
                            : `${m.diffAmount > 0 ? '+' : ''}${formatPercentAR(m.diffPercent)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {syncUnmatched.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-950/25 border border-amber-700/40 text-[11px] text-amber-200">
                  <strong>Clientes de la matriz sin coincidencia exacta en Facturación ({syncUnmatched.length}):</strong>{' '}
                  {syncUnmatched.join(', ')}
                </div>
              )}
            </div>

            <div className="p-4 bg-[#141a28] border-t border-[#222c42] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsSyncModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#1c2436] text-slate-300 font-bold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSyncToBilling}
                disabled={Object.values(selectedSyncIds).filter(Boolean).length === 0}
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-black text-xs shadow-lg cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Confirmar y Actualizar Tarifas</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
