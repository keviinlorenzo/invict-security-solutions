import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  DollarSign,
  TrendingUp,
  AlertTriangle,
  PieChart,
  FileSpreadsheet,
  Copy,
  Check,
  Plus,
  Trash2,
  Lock,
  ArrowRight,
  UserCheck,
  ShieldAlert,
  RotateCcw,
  Sparkles,
  Calculator,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Landmark,
  Upload,
  Download,
  Search,
  Filter,
  FileText,
  Save,
  Loader2,
  ChevronDown,
  ChevronUp,
  Users,
  Scale
} from 'lucide-react';
import {
  calculateManagerialMetrics,
  generatePlainTextTable,
  updateSalaryAdvance,
  startNewMonth,
  resetMonthDataToZero,
  computeClientBillingFormulas,
  computeFixedExpenseFormulas,
  parseFlexibleHours,
  saveManagerialMonthData,
  getManagerialMonthData,
  ensureManagerialMonthRolledOver,
  mergeManagerialMonthData,
  sortSalariesAlphabetically,
  ManagerialMonthData,
  EmployeeSalaryItem,
  FixedExpenseItem,
  OclExpenseItem,
  OclCaseStatus,
  BankExpenseItem,
  ClientBillingItem,
  YearEndWithdrawalItem,
  parseExcelOrCsvFile,
  importSalariesFromRows,
  importClientsFromRows,
  importFixedExpensesFromRows,
  importBankExpensesFromRows
} from '../data/managerialSheetsData';
import {
  exportClientsToCSV,
  exportSalariesToCSV,
  exportFixedExpensesToCSV,
  exportOclExpensesToCSV,
  exportBankExpensesToCSV,
  exportProfitabilityToCSV
} from '../utils/exportUtils';
import {
  exportClientsToPDF,
  exportSalariesToPDF,
  exportFixedExpensesToPDF,
  exportOclExpensesToPDF,
  exportBankExpensesToPDF,
  exportProfitabilityToPDF
} from '../utils/pdfExportUtils';
import { formatCurrencyARS, getCurrentPeriodString, formatPeriodName } from '../utils/dateUtils';
import { forceSaveToCloudNow, subscribeToCloudSync } from '../utils/cloudSyncService';

export interface BankColorTheme {
  name: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  inputColor: string;
  chipActive: string;
  chipInactive: string;
  dotColor: string;
}

export function getBankColorTheme(bankName: string = ''): BankColorTheme {
  const norm = bankName.toLowerCase();
  if (norm.includes('galicia')) {
    // Galicia - Naranja
    return {
      name: 'Banco Galicia',
      badgeBg: 'bg-orange-950/80',
      badgeText: 'text-orange-400',
      badgeBorder: 'border-orange-500/70',
      inputColor: 'text-orange-400 focus:border-orange-500',
      chipActive: 'bg-orange-950/90 text-orange-200 border-orange-500 shadow-sm shadow-orange-950/50',
      chipInactive: 'bg-[#19130d] text-orange-400/90 border-orange-900/40 hover:border-orange-500/60',
      dotColor: 'bg-orange-500',
    };
  }
  if (norm.includes('macro')) {
    // Macro - Azul
    return {
      name: 'Banco Macro',
      badgeBg: 'bg-blue-950/80',
      badgeText: 'text-blue-400',
      badgeBorder: 'border-blue-500/70',
      inputColor: 'text-blue-400 focus:border-blue-500',
      chipActive: 'bg-blue-950/90 text-blue-200 border-blue-500 shadow-sm shadow-blue-950/50',
      chipInactive: 'bg-[#10141e] text-blue-400/90 border-blue-900/40 hover:border-blue-500/60',
      dotColor: 'bg-blue-500',
    };
  }
  if (norm.includes('nacion') || norm.includes('nación')) {
    // Nación - Celeste
    return {
      name: 'Banco Nación',
      badgeBg: 'bg-sky-950/80',
      badgeText: 'text-sky-300',
      badgeBorder: 'border-sky-500/70',
      inputColor: 'text-sky-300 focus:border-sky-500',
      chipActive: 'bg-sky-950/90 text-sky-200 border-sky-400 shadow-sm shadow-sky-950/50',
      chipInactive: 'bg-[#0d1620] text-sky-300/90 border-sky-900/40 hover:border-sky-500/60',
      dotColor: 'bg-sky-400',
    };
  }
  if (norm.includes('santander')) {
    // Santander - Rojo
    return {
      name: 'Banco Santander',
      badgeBg: 'bg-red-950/80',
      badgeText: 'text-red-400',
      badgeBorder: 'border-red-500/70',
      inputColor: 'text-red-400 focus:border-red-500',
      chipActive: 'bg-red-950/90 text-red-200 border-red-500 shadow-sm shadow-red-950/50',
      chipInactive: 'bg-[#1a0f12] text-red-400/90 border-red-900/40 hover:border-red-500/60',
      dotColor: 'bg-red-500',
    };
  }
  if (norm.includes('bbva')) {
    // BBVA - Violeta
    return {
      name: 'Banco BBVA',
      badgeBg: 'bg-purple-950/80',
      badgeText: 'text-purple-300',
      badgeBorder: 'border-purple-500/70',
      inputColor: 'text-purple-300 focus:border-purple-500',
      chipActive: 'bg-purple-950/90 text-purple-200 border-purple-400 shadow-sm shadow-purple-950/50',
      chipInactive: 'bg-[#160f1e] text-purple-300/90 border-purple-900/40 hover:border-purple-500/60',
      dotColor: 'bg-purple-400',
    };
  }
  if (norm.includes('credicoop')) {
    // Credicoop - Verde
    return {
      name: 'Banco Credicoop',
      badgeBg: 'bg-emerald-950/80',
      badgeText: 'text-emerald-300',
      badgeBorder: 'border-emerald-500/70',
      inputColor: 'text-emerald-300 focus:border-emerald-500',
      chipActive: 'bg-emerald-950/90 text-emerald-200 border-emerald-400 shadow-sm shadow-emerald-950/50',
      chipInactive: 'bg-[#0d1713] text-emerald-300/90 border-emerald-900/40 hover:border-emerald-500/60',
      dotColor: 'bg-emerald-400',
    };
  }
  // Default / Otros bancos
  return {
    name: bankName || 'Entidad Bancaria',
    badgeBg: 'bg-cyan-950/80',
    badgeText: 'text-cyan-300',
    badgeBorder: 'border-cyan-700/60',
    inputColor: 'text-cyan-300 focus:border-cyan-500',
    chipActive: 'bg-cyan-950/90 text-cyan-200 border-cyan-400',
    chipInactive: 'bg-[#10171d] text-cyan-300/80 border-cyan-900/40 hover:border-cyan-500/60',
    dotColor: 'bg-cyan-400',
  };
}

interface ManagerialFinancialSheetsProps {
  currentPeriod: string;
  onPeriodChange?: (period: string) => void;
  onNotify?: (msg: string) => void;
  isReadOnly?: boolean;
}

export const ManagerialFinancialSheets: React.FC<ManagerialFinancialSheetsProps> = ({
  currentPeriod,
  onPeriodChange,
  onNotify,
  isReadOnly = false,
}) => {
  const [activeSheetTab, setActiveSheetTab] = useState<
    'clientes' | 'sueldos' | 'gastos_fijos' | 'ocl' | 'gastos_bancarios' | 'rentabilidad' | 'alertas' | 'resumen'
  >('clientes');

  // Interactive live state of sheets
  const [sheetsData, setSheetsData] = useState<ManagerialMonthData>(() =>
    getManagerialMonthData(currentPeriod)
  );

  useEffect(() => {
    // Al abrir el mes en curso, si aún no tiene datos reales propios, duplicar automáticamente desde el mes anterior
    if (currentPeriod === getCurrentPeriodString()) {
      const res = ensureManagerialMonthRolledOver(currentPeriod);
      setSheetsData(res.data);
      if (res.rolledOver && res.fromPeriod && onNotify) {
        onNotify(
          `Planillas de ${formatPeriodName(currentPeriod)} iniciadas automáticamente con Clientes, Sueldos y Gastos Fijos de ${formatPeriodName(res.fromPeriod)}.`
        );
      }
    } else {
      setSheetsData(getManagerialMonthData(currentPeriod));
    }
  }, [currentPeriod]);

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const handleSheetsUpdate = (e: any) => {
      if (e?.detail?.period && e.detail.period !== currentPeriod) return;
      setSheetsData((prev) => mergeManagerialMonthData(prev, getManagerialMonthData(currentPeriod)));
    };
    window.addEventListener('invict_managerial_sheets_mutation', handleSheetsUpdate);
    window.addEventListener('storage', handleSheetsUpdate);
    const unsub = subscribeToCloudSync((payload) => {
      const sheetKey = `invict_managerial_sheets_${currentPeriod}`;
      const touchesManagerialSheet =
        payload.type === 'SHEET_MUTATION' ||
        payload.type === 'FULL_STATE_SYNC' ||
        Boolean(payload.stateSnapshot && sheetKey in payload.stateSnapshot);
      if (touchesManagerialSheet) {
        setSheetsData((prev) => mergeManagerialMonthData(prev, getManagerialMonthData(currentPeriod)));
      }
    });
    return () => {
      window.removeEventListener('invict_managerial_sheets_mutation', handleSheetsUpdate);
      window.removeEventListener('storage', handleSheetsUpdate);
      unsub();
    };
  }, [currentPeriod]);

  // Filters state
  const [clientStatusFilter, setClientStatusFilter] = useState<'TODOS' | 'PAGO' | 'IMPAGO'>('TODOS');
  const [clientSearch, setClientSearch] = useState('');

  const [salaryStatusFilter, setSalaryStatusFilter] = useState<'TODOS' | 'PAGO' | 'PENDIENTE'>('TODOS');
  const [salarySearch, setSalarySearch] = useState('');

  const [fixedStatusFilter, setFixedStatusFilter] = useState<'TODOS' | 'PAGO' | 'IMPAGO'>('TODOS');
  const [fixedSearch, setFixedSearch] = useState('');

  const [oclCaseStatusFilter, setOclCaseStatusFilter] = useState<'TODOS' | OclCaseStatus>('TODOS');
  const [oclPaymentFilter, setOclPaymentFilter] = useState<'TODOS' | 'PAGADO' | 'PENDIENTE'>('TODOS');
  const [oclSearch, setOclSearch] = useState('');

  const [bankNameFilter, setBankNameFilter] = useState<string>('TODOS');
  const [bankStatusFilter, setBankStatusFilter] = useState<'TODOS' | 'PAGO' | 'IMPAGO'>('TODOS');
  const [bankSearch, setBankSearch] = useState('');

  const [profitabilitySearch, setProfitabilitySearch] = useState('');
  const [expandedProfitabilityClients, setExpandedProfitabilityClients] = useState<Record<string, boolean>>({});
  const [showUnassignedPool, setShowUnassignedPool] = useState(false);

  const toggleProfitabilityClient = (key: string) => {
    setExpandedProfitabilityClients((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Modals & UI States
  const [copied, setCopied] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [plainTextPreview, setPlainTextPreview] = useState('');
  const [isResetConfirmModalOpen, setIsResetConfirmModalOpen] = useState(false);
  const [isNewMonthModalOpen, setIsNewMonthModalOpen] = useState(false);
  const [nextPeriodInput, setNextPeriodInput] = useState('2026-11');
  const [isFileLoading, setIsFileLoading] = useState(false);

  // Hidden file inputs
  const clientFileInputRef = useRef<HTMLInputElement>(null);
  const salaryFileInputRef = useRef<HTMLInputElement>(null);
  const fixedFileInputRef = useRef<HTMLInputElement>(null);
  const bankFileInputRef = useRef<HTMLInputElement>(null);

  // Quick Advance Modal
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [targetEmployee, setTargetEmployee] = useState('');
  const [advanceAmountInput, setAdvanceAmountInput] = useState('50000');

  // New Collaborator Modal State (Auto-sort A-Z & Client Assignment)
  const [isAddCollaboratorModalOpen, setIsAddCollaboratorModalOpen] = useState(false);
  const [newCollabName, setNewCollabName] = useState('');
  const [newCollabClientId, setNewCollabClientId] = useState('general');
  const [newCollabRole, setNewCollabRole] = useState('Vigilador General');
  const [newCollabRecibo, setNewCollabRecibo] = useState('450000');
  const [newCollabExtra, setNewCollabExtra] = useState('130000');
  const [newCollabStatus, setNewCollabStatus] = useState<'PENDIENTE' | 'PAGO'>('PENDIENTE');

  // Dynamic metrics calculated directly from current interactive sheetsData
  const metrics = useMemo(
    () => calculateManagerialMetrics(currentPeriod, sheetsData),
    [currentPeriod, sheetsData]
  );
  const {
    profitability,
    unassignedEmployees,
    isSacMonth,
    isDecember,
    totalYearEndWithdrawals,
    paidYearEndWithdrawalsAmount,
    paidYearEndWithdrawalsCount,
    pendingYearEndWithdrawalsAmount,
    pendingYearEndWithdrawalsCount,
    operatingNetMargin,
    operatingNetMarginPercent,
    totalIncome,
    totalSacReceipt,
    totalSacExtra,
    totalSacCost,
    paidSacCount,
    pendingSacCount,
    totalDirectCosts,
    totalFixedExpenses,
    totalOclExpenses,
    countOclExpenses,
    paidOclExpensesAmount,
    paidOclExpensesCount,
    pendingOclExpensesAmount,
    pendingOclExpensesCount,
    oclNoIniciadoCount,
    oclLegalesCount,
    oclPorPagarCount,
    totalBankExpenses,
    totalAllCosts,
    globalNetMargin,
    globalNetMarginPercent,
    unpaidInvoices,
    totalUnpaidAmount,
    costDistribution,
    generalSummary,
  } = metrics;

  // Persist and synchronize state
  const updateAndSaveData = (newData: ManagerialMonthData) => {
    if (isReadOnly) return;
    setSheetsData(newData);
    setHasUnsavedChanges(true);
    setSaveStatus('idle');
    saveManagerialMonthData(currentPeriod, newData);
  };

  const handleManualSaveToCloud = async (customLabel?: string) => {
    if (isReadOnly) return;
    setSaveStatus('saving');
    const summaryText =
      customLabel ||
      `Gerencia General guardó manualmente las Planillas Financieras del período ${currentPeriod}`;

    saveManagerialMonthData(currentPeriod, sheetsData);
    const latest = getManagerialMonthData(currentPeriod);
    setSheetsData(latest);

    await forceSaveToCloudNow(
      'SHEET_MUTATION',
      summaryText,
      {
        name: 'Gerencia General',
        profile: 'GERENTE',
        email: 'gerencia@invictsecurity.com.ar',
      },
      latest
    );

    const timeStr = new Date().toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setHasUnsavedChanges(false);
    setSaveStatus('saved');
    setLastSavedAt(timeStr);
    onNotify?.('✓ Planillas de Gerencia guardadas y aseguradas en la nube. Ya puedes cerrar o salir de la app con tranquilidad.');
  };

  // -------------------------------------------------------------
  // 1. CLIENT BILLING (FACTURACIÓN) - INLINE FORMULAS & EDITING
  // -------------------------------------------------------------
  const handleClientFieldChange = (
    index: number,
    field: keyof ClientBillingItem,
    value: string | number | boolean
  ) => {
    const updatedBilling = [...sheetsData.clientBilling];
    const item = { ...updatedBilling[index] };
    const currentIncludesVat = item.includesVat !== undefined ? item.includesVat : item.vatAmount > 0;
    const effectiveHours =
      item.totalHoursInput !== undefined
        ? parseFlexibleHours(item.totalHoursInput).decimalHours
        : item.totalHours;

    if (field === 'clientName') {
      item.clientName = String(value);
    } else if (field === 'hourlyRate') {
      const rate = Math.max(0, parseFloat(String(value)) || 0);
      item.hourlyRate = rate;
      item.totalHours = effectiveHours;
      item.includesVat = currentIncludesVat;
      const formulas = computeClientBillingFormulas(rate, effectiveHours, item.withholdings, currentIncludesVat);
      item.vatAmount = formulas.vatAmount;
      item.totalNet = formulas.totalNet;
    } else if (field === 'totalHours' || field === 'totalHoursInput') {
      const rawStr = String(value);
      const parsedH = parseFlexibleHours(rawStr);
      item.totalHoursInput = rawStr;
      item.totalHours = parsedH.decimalHours;
      item.includesVat = currentIncludesVat;
      const formulas = computeClientBillingFormulas(item.hourlyRate, parsedH.decimalHours, item.withholdings, currentIncludesVat);
      item.vatAmount = formulas.vatAmount;
      item.totalNet = formulas.totalNet;
    } else if (field === 'includesVat') {
      const nextIncludesVat = Boolean(value);
      item.includesVat = nextIncludesVat;
      item.totalHours = effectiveHours;
      const formulas = computeClientBillingFormulas(item.hourlyRate, effectiveHours, item.withholdings, nextIncludesVat);
      item.vatAmount = formulas.vatAmount;
      item.totalNet = formulas.totalNet;
    } else if (field === 'withholdings') {
      const ret = Math.max(0, parseFloat(String(value)) || 0);
      item.withholdings = ret;
      item.totalHours = effectiveHours;
      item.includesVat = currentIncludesVat;
      const formulas = computeClientBillingFormulas(item.hourlyRate, effectiveHours, ret, currentIncludesVat);
      item.vatAmount = formulas.vatAmount;
      item.totalNet = formulas.totalNet;
    } else if (field === 'status') {
      item.status = value as 'PAGO' | 'IMPAGO';
    } else if (field === 'invoiceNumber') {
      item.invoiceNumber = String(value);
    } else if (field === 'dueDate') {
      item.dueDate = String(value);
    }

    item.updatedAt = Date.now();
    updatedBilling[index] = item;
    updateAndSaveData({ ...sheetsData, clientBilling: updatedBilling });
  };

  const handleAddClientRow = () => {
    const now = Date.now();
    const newRow: ClientBillingItem = {
      id: `cl-${now}`,
      clientName: 'Nuevo Cliente S.A.',
      hourlyRate: 5000,
      totalHours: 720,
      includesVat: true,
      vatAmount: Math.round(5000 * 720 * 0.21),
      withholdings: 0,
      totalNet: Math.round(5000 * 720 * 1.21),
      status: 'IMPAGO',
      invoiceNumber: `FAC-0001-${Math.floor(1000 + Math.random() * 9000)}`,
      dueDate: `${currentPeriod}-20`,
      updatedAt: now,
    };
    const updated = [...sheetsData.clientBilling, newRow];
    updateAndSaveData({ ...sheetsData, clientBilling: updated });
    if (onNotify) onNotify('¡Fila de cliente agregada con selector de IVA (21% / Sin IVA) y retenciones manuales!');
  };

  const handleDeleteClientRow = (index: number) => {
    const removed = sheetsData.clientBilling[index];
    const name = removed?.clientName;
    const updated = sheetsData.clientBilling.filter((_, i) => i !== index);
    const deletedItemIds = Array.from(new Set([...(sheetsData.deletedItemIds || []), ...(removed?.id ? [removed.id] : [])]));
    updateAndSaveData({ ...sheetsData, clientBilling: updated, deletedItemIds });
    if (onNotify) onNotify(`Cliente "${name}" retirado de la planilla.`);
  };

  // Filtered Clients
  const filteredClients = useMemo(() => {
    return sheetsData.clientBilling.filter((c) => {
      if (clientStatusFilter !== 'TODOS' && c.status !== clientStatusFilter) return false;
      if (clientSearch.trim()) {
        const q = clientSearch.toLowerCase();
        const mName = c.clientName.toLowerCase().includes(q);
        const mInv = (c.invoiceNumber || '').toLowerCase().includes(q);
        if (!mName && !mInv) return false;
      }
      return true;
    });
  }, [sheetsData.clientBilling, clientStatusFilter, clientSearch]);

  // Import Clients file
  const handleImportClientsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsFileLoading(true);
    try {
      const rows = await parseExcelOrCsvFile(file);
      if (!rows || rows.length === 0) {
        if (onNotify) onNotify('El archivo no contiene filas válidas.');
        return;
      }
      const imported = importClientsFromRows(rows);
      updateAndSaveData({ ...sheetsData, clientBilling: imported });
      if (onNotify) onNotify(`¡Planilla de clientes cargada exitosamente! (${imported.length} clientes actualizados)`);
    } catch (err: any) {
      if (onNotify) onNotify(`Error al leer el archivo: ${err.message || 'Formato no soportado'}`);
    } finally {
      setIsFileLoading(false);
      if (clientFileInputRef.current) clientFileInputRef.current.value = '';
    }
  };

  // -------------------------------------------------------------
  // 2. SUELDOS PERSONAL - RECIBO + X = SUELDO NETO
  // -------------------------------------------------------------
  const handleSalaryFieldChange = (
    index: number,
    field: keyof EmployeeSalaryItem,
    value: string | number
  ) => {
    const updatedSalaries = [...sheetsData.salaries];
    const item = { ...updatedSalaries[index] };
    const currentReceipt = item.receiptAmount !== undefined ? item.receiptAmount : item.netSalary;
    const currentExtra = item.extraAmount !== undefined ? item.extraAmount : 0;

    if (field === 'fullName') {
      item.fullName = String(value);
    } else if (field === 'assignedClientId') {
      const chosenClient = sheetsData.clientBilling.find(c => c.id === value);
      item.assignedClientId = String(value);
      item.assignedClientName = chosenClient ? chosenClient.clientName : (value === 'general' ? 'Supervisión / Base General' : '');
    } else if (field === 'assignedClientName') {
      item.assignedClientName = String(value);
    } else if (field === 'objectiveOrRole') {
      item.objectiveOrRole = String(value);
    } else if (field === 'receiptAmount') {
      const rec = Math.max(0, parseFloat(String(value)) || 0);
      item.receiptAmount = rec;
      item.extraAmount = currentExtra;
      item.netSalary = Math.round(rec + currentExtra);
    } else if (field === 'extraAmount') {
      const ext = Math.max(0, parseFloat(String(value)) || 0);
      item.receiptAmount = currentReceipt;
      item.extraAmount = ext;
      item.netSalary = Math.round(currentReceipt + ext);
    } else if (field === 'netSalary') {
      const net = Math.max(0, parseFloat(String(value)) || 0);
      item.netSalary = net;
    } else if (field === 'advance') {
      const adv = Math.max(0, parseFloat(String(value)) || 0);
      item.advance = adv;
    } else if (field === 'status') {
      item.status = value as 'PAGO' | 'PENDIENTE';
    } else if (field === 'sacAmount') {
      item.sacAmount = Math.max(0, parseFloat(String(value)) || 0);
    } else if (field === 'sacExtraAmount') {
      item.sacExtraAmount = Math.max(0, parseFloat(String(value)) || 0);
    } else if (field === 'sacStatus') {
      item.sacStatus = value as 'PAGADO' | 'PENDIENTE';
    }

    item.updatedAt = Date.now();
    updatedSalaries[index] = item;
    updateAndSaveData({ ...sheetsData, salaries: updatedSalaries });
    if (field === 'status' && onNotify) {
      onNotify(`Sueldo de "${item.fullName || 'colaborador'}" marcado como ${value}. Pendientes de pago sincronizados.`);
    } else if (field === 'sacStatus' && onNotify) {
      onNotify(`Aguinaldo (SAC) de "${item.fullName || 'colaborador'}" marcado como ${value}.`);
    }
  };

  // Reordena alfabéticamente (A-Z) la lista de colaboradores
  const handleSortSalaries = () => {
    const sorted = sortSalariesAlphabetically(sheetsData.salaries);
    updateAndSaveData({ ...sheetsData, salaries: sorted });
    if (onNotify) onNotify('¡Nómina de colaboradores ordenada alfabéticamente por apellido y nombre (A-Z)!');
  };

  const handleOpenAddCollaboratorModal = () => {
    setNewCollabName('');
    setNewCollabClientId(sheetsData.clientBilling[0]?.id || 'general');
    setNewCollabRole('Vigilador General');
    setNewCollabRecibo('450000');
    setNewCollabExtra('130000');
    setNewCollabStatus('PENDIENTE');
    setIsAddCollaboratorModalOpen(true);
  };

  const handleConfirmAddCollaborator = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCollabName.trim();
    if (!cleanName) {
      if (onNotify) onNotify('Por favor ingrese el apellido y nombre del colaborador.');
      return;
    }

    const rec = Math.max(0, parseFloat(newCollabRecibo) || 0);
    const ext = Math.max(0, parseFloat(newCollabExtra) || 0);
    const chosenClient = sheetsData.clientBilling.find(c => c.id === newCollabClientId);
    const clientName = chosenClient ? chosenClient.clientName : (newCollabClientId === 'general' ? 'Supervisión / Base General' : '');
    const now = Date.now();

    const newRow: EmployeeSalaryItem = {
      id: `sal-${now}`,
      index: sheetsData.salaries.length + 1,
      fullName: cleanName,
      objectiveOrRole: newCollabRole.trim() || 'Vigilador General',
      assignedClientId: newCollabClientId,
      assignedClientName: clientName,
      receiptAmount: rec,
      extraAmount: ext,
      netSalary: rec + ext,
      advance: 0,
      status: newCollabStatus,
      updatedAt: now,
    };

    // Al agregar nuevo colaborador, ordenarlo sistemáticamente por abecedario A-Z dentro de la lista existente
    const sorted = sortSalariesAlphabetically([...sheetsData.salaries, newRow]);
    updateAndSaveData({ ...sheetsData, salaries: sorted });
    setIsAddCollaboratorModalOpen(false);
    if (onNotify) {
      onNotify(`¡Colaborador "${cleanName}" registrado, asignado a ${clientName || 'Base'} y ordenado en el abecedario (A-Z)!`);
    }
  };

  const handleAddSalaryRow = () => {
    handleOpenAddCollaboratorModal();
  };

  const handleDeleteSalaryRow = (index: number) => {
    const removed = sheetsData.salaries[index];
    const name = removed?.fullName;
    const updated = sheetsData.salaries
      .filter((_, i) => i !== index)
      .map((s, i) => ({ ...s, index: i + 1 }));
    const deletedItemIds = Array.from(new Set([...(sheetsData.deletedItemIds || []), ...(removed?.id ? [removed.id] : [])]));
    updateAndSaveData({ ...sheetsData, salaries: updated, deletedItemIds });
    if (onNotify) onNotify(`Colaborador "${name}" retirado de la planilla.`);
  };

  // Filtered Salaries
  const filteredSalaries = useMemo(() => {
    return sheetsData.salaries.filter((s) => {
      if (salaryStatusFilter !== 'TODOS' && s.status !== salaryStatusFilter) return false;
      if (salarySearch.trim()) {
        const q = salarySearch.toLowerCase();
        const mName = s.fullName.toLowerCase().includes(q);
        const mRole = s.objectiveOrRole.toLowerCase().includes(q);
        const mRec = (s.receipt || '').toLowerCase().includes(q);
        if (!mName && !mRole && !mRec) return false;
      }
      return true;
    });
  }, [sheetsData.salaries, salaryStatusFilter, salarySearch]);

  // Import Salaries file
  const handleImportSalariesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsFileLoading(true);
    try {
      const rows = await parseExcelOrCsvFile(file);
      if (!rows || rows.length === 0) {
        if (onNotify) onNotify('El archivo no contiene filas válidas.');
        return;
      }
      const imported = importSalariesFromRows(rows);
      updateAndSaveData({ ...sheetsData, salaries: imported });
      if (onNotify) onNotify(`¡Nómina de sueldos cargada exitosamente! (${imported.length} colaboradores actualizados)`);
    } catch (err: any) {
      if (onNotify) onNotify(`Error al leer el archivo: ${err.message || 'Formato no soportado'}`);
    } finally {
      setIsFileLoading(false);
      if (salaryFileInputRef.current) salaryFileInputRef.current.value = '';
    }
  };

  // -------------------------------------------------------------
  // 3. GASTOS FIJOS - INLINE FORMULAS & EDITING
  // -------------------------------------------------------------
  const handleFixedExpenseFieldChange = (
    index: number,
    field: keyof FixedExpenseItem,
    value: string | number
  ) => {
    const updatedFixed = [...sheetsData.fixedExpenses];
    const item = { ...updatedFixed[index] };

    if (field === 'category') {
      item.category = String(value);
    } else if (field === 'concept') {
      item.concept = String(value);
    } else if (field === 'amount') {
      const amt = Math.max(0, parseFloat(String(value)) || 0);
      item.amount = amt;
    } else if (field === 'status') {
      item.status = value as 'PAGO' | 'IMPAGO';
    } else if (field === 'comment') {
      item.comment = String(value);
    }

    item.updatedAt = Date.now();
    updatedFixed[index] = item;
    updateAndSaveData({ ...sheetsData, fixedExpenses: updatedFixed });
  };

  const handleAddFixedExpenseRow = () => {
    const now = Date.now();
    const newRow: FixedExpenseItem = {
      id: `fx-${now}`,
      category: 'Operativo',
      concept: 'Nuevo Gasto Fijo / Servicio',
      amount: 50000,
      status: 'PAGO',
      comment: 'Comprobante mensual recurrente',
      updatedAt: now,
    };
    const updated = [...sheetsData.fixedExpenses, newRow];
    updateAndSaveData({ ...sheetsData, fixedExpenses: updated });
    if (onNotify) onNotify('¡Fila de gasto fijo agregada a la planilla!');
  };

  const handleDeleteFixedExpenseRow = (index: number) => {
    const removed = sheetsData.fixedExpenses[index];
    const concept = removed?.concept;
    const updated = sheetsData.fixedExpenses.filter((_, i) => i !== index);
    const deletedItemIds = Array.from(new Set([...(sheetsData.deletedItemIds || []), ...(removed?.id ? [removed.id] : [])]));
    updateAndSaveData({ ...sheetsData, fixedExpenses: updated, deletedItemIds });
    if (onNotify) onNotify(`Gasto "${concept}" retirado de la planilla.`);
  };

  // Filtered Fixed Expenses
  const filteredFixedExpenses = useMemo(() => {
    return sheetsData.fixedExpenses.filter((f) => {
      if (fixedStatusFilter !== 'TODOS' && f.status !== fixedStatusFilter) return false;
      if (fixedSearch.trim()) {
        const q = fixedSearch.toLowerCase();
        const mCat = f.category.toLowerCase().includes(q);
        const mCon = f.concept.toLowerCase().includes(q);
        const mCom = (f.comment || '').toLowerCase().includes(q);
        if (!mCat && !mCon && !mCom) return false;
      }
      return true;
    });
  }, [sheetsData.fixedExpenses, fixedStatusFilter, fixedSearch]);

  // Import Fixed Expenses file
  const handleImportFixedExpensesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsFileLoading(true);
    try {
      const rows = await parseExcelOrCsvFile(file);
      if (!rows || rows.length === 0) {
        if (onNotify) onNotify('El archivo no contiene filas válidas.');
        return;
      }
      const imported = importFixedExpensesFromRows(rows);
      updateAndSaveData({ ...sheetsData, fixedExpenses: imported });
      if (onNotify) onNotify(`¡Gastos fijos cargados exitosamente! (${imported.length} conceptos actualizados)`);
    } catch (err: any) {
      if (onNotify) onNotify(`Error al leer el archivo: ${err.message || 'Formato no soportado'}`);
    } finally {
      setIsFileLoading(false);
      if (fixedFileInputRef.current) fixedFileInputRef.current.value = '';
    }
  };

  // -------------------------------------------------------------
  // 4. GASTOS BANCARIOS (NEW SHEET) - BANK DEBITS & COMMISSIONS
  // -------------------------------------------------------------
  const handleBankExpenseFieldChange = (
    index: number,
    field: keyof BankExpenseItem,
    value: string | number
  ) => {
    const updatedBank = [...sheetsData.bankExpenses];
    const item = { ...updatedBank[index] };

    if (field === 'bank') {
      item.bank = String(value);
    } else if (field === 'concept') {
      item.concept = String(value);
    } else if (field === 'amount') {
      const amt = Math.max(0, parseFloat(String(value)) || 0);
      item.amount = amt;
    } else if (field === 'date') {
      item.date = String(value);
    } else if (field === 'reference') {
      item.reference = String(value);
    } else if (field === 'status') {
      item.status = value as 'PAGO' | 'IMPAGO';
    } else if (field === 'comment') {
      item.comment = String(value);
    }

    item.updatedAt = Date.now();
    updatedBank[index] = item;
    updateAndSaveData({ ...sheetsData, bankExpenses: updatedBank });
  };

  const handleAddBankExpenseRow = () => {
    const now = Date.now();
    const newRow: BankExpenseItem = {
      id: `bnk-${now}`,
      bank: 'Banco Galicia',
      concept: 'Comisión Mantenimiento de Cuenta / Débito',
      amount: 25000,
      date: `${currentPeriod}-15`,
      reference: `REF-${Math.floor(10000 + Math.random() * 90000)}`,
      status: 'PAGO',
      comment: 'Extracto mensual',
      updatedAt: now,
    };
    const updated = [...sheetsData.bankExpenses, newRow];
    updateAndSaveData({ ...sheetsData, bankExpenses: updated });
    if (onNotify) onNotify('¡Fila de gasto bancario agregada a la planilla!');
  };

  const handleDeleteBankExpenseRow = (index: number) => {
    const removed = sheetsData.bankExpenses[index];
    const concept = removed?.concept;
    const updated = sheetsData.bankExpenses.filter((_, i) => i !== index);
    const deletedItemIds = Array.from(new Set([...(sheetsData.deletedItemIds || []), ...(removed?.id ? [removed.id] : [])]));
    updateAndSaveData({ ...sheetsData, bankExpenses: updated, deletedItemIds });
    if (onNotify) onNotify(`Débito bancario "${concept}" retirado de la planilla.`);
  };

  // Filtered Bank Expenses
  const filteredBankExpenses = useMemo(() => {
    return (sheetsData.bankExpenses || []).filter((b) => {
      if (bankNameFilter !== 'TODOS' && b.bank !== bankNameFilter) return false;
      if (bankStatusFilter !== 'TODOS' && b.status !== bankStatusFilter) return false;
      if (bankSearch.trim()) {
        const q = bankSearch.toLowerCase();
        const mBank = b.bank.toLowerCase().includes(q);
        const mCon = b.concept.toLowerCase().includes(q);
        const mRef = (b.reference || '').toLowerCase().includes(q);
        const mCom = (b.comment || '').toLowerCase().includes(q);
        if (!mBank && !mCon && !mRef && !mCom) return false;
      }
      return true;
    });
  }, [sheetsData.bankExpenses, bankNameFilter, bankStatusFilter, bankSearch]);

  // Unique Banks list
  const availableBanks = useMemo(() => {
    const set = new Set<string>();
    ['Banco Galicia', 'Banco Macro', 'Banco Santander', 'Banco Nación', 'BBVA'].forEach(b => set.add(b));
    (sheetsData.bankExpenses || []).forEach(b => {
      if (b.bank) set.add(b.bank);
    });
    return Array.from(set);
  }, [sheetsData.bankExpenses]);

  // Import Bank Expenses file (RETAINING previous bank records as requested)
  const handleImportBankExpensesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsFileLoading(true);
    try {
      const rows = await parseExcelOrCsvFile(file);
      if (!rows || rows.length === 0) {
        if (onNotify) onNotify('El archivo no contiene filas válidas.');
        return;
      }
      // Critical user requirement: "que permita clasificarlos por BANCO por lo que debe permitir cargar más de un archivo por mes reteniendo la información cargada anteriormente"
      const updated = importBankExpensesFromRows(rows, sheetsData.bankExpenses || []);
      updateAndSaveData({ ...sheetsData, bankExpenses: updated });
      if (onNotify) {
        onNotify(`¡Extracto bancario procesado e incorporado! Se sumaron ${rows.length} movimientos reteniendo los anteriores (Total: ${updated.length}).`);
      }
    } catch (err: any) {
      if (onNotify) onNotify(`Error al leer el archivo bancario: ${err.message || 'Formato no soportado'}`);
    } finally {
      setIsFileLoading(false);
      if (bankFileInputRef.current) bankFileInputRef.current.value = '';
    }
  };

  // -------------------------------------------------------------
  // 5. RENTABILIDAD POR CLIENTE
  // -------------------------------------------------------------
  const filteredProfitability = useMemo(() => {
    const q = profitabilitySearch.trim().toLowerCase();
    if (!q) return profitability;
    return profitability.filter((p) => {
      if (p.clientName.toLowerCase().includes(q)) return true;
      if ((p.assignedEmployeeNames || []).some((name) => name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [profitability, profitabilitySearch]);

  // -------------------------------------------------------------
  // 6. RETIRO DE FIN DE AÑO / DISTRIBUCIÓN SOCIETARIA (SOLO DICIEMBRE)
  // -------------------------------------------------------------
  const yearEndWithdrawalsList = sheetsData.yearEndWithdrawals || [];

  const handleAddYearEndWithdrawal = () => {
    if (isReadOnly || !isDecember) return;
    const today = new Date().toISOString().slice(0, 10);
    const defaultDate = today.startsWith(currentPeriod) ? today : `${currentPeriod}-20`;
    const newItem: YearEndWithdrawalItem = {
      id: `ret-${currentPeriod}-${Date.now()}`,
      concept: `Retiro de Fin de Año #${yearEndWithdrawalsList.length + 1}`,
      amount: 0,
      date: defaultDate,
      status: 'PENDIENTE',
      notes: '',
      updatedAt: Date.now(),
    };
    updateAndSaveData({
      ...sheetsData,
      yearEndWithdrawals: [...yearEndWithdrawalsList, newItem],
    });
    if (onNotify) onNotify('Fila de Retiro de Fin de Año agregada en Resumen General.');
  };

  const handleYearEndWithdrawalChange = (
    index: number,
    field: keyof YearEndWithdrawalItem,
    value: string | number
  ) => {
    if (isReadOnly) return;
    const updated = [...yearEndWithdrawalsList];
    const item = { ...updated[index] };
    if (field === 'concept') {
      item.concept = String(value);
    } else if (field === 'date') {
      item.date = String(value);
    } else if (field === 'amount') {
      item.amount = Math.max(0, parseFloat(String(value)) || 0);
    } else if (field === 'status') {
      item.status = value as 'PAGADO' | 'PENDIENTE';
    } else if (field === 'notes') {
      item.notes = String(value);
    }
    item.updatedAt = Date.now();
    updated[index] = item;
    updateAndSaveData({ ...sheetsData, yearEndWithdrawals: updated });
    if (field === 'status' && onNotify) {
      onNotify(`Retiro "${item.concept || 'Fin de Año'}" marcado como ${value}.`);
    }
  };

  const handleDeleteYearEndWithdrawal = (index: number) => {
    if (isReadOnly) return;
    const target = yearEndWithdrawalsList[index];
    if (!window.confirm(`¿Eliminar el retiro "${target?.concept || 'Sin concepto'}"?`)) return;
    const updated = yearEndWithdrawalsList.filter((_, i) => i !== index);
    updateAndSaveData({ ...sheetsData, yearEndWithdrawals: updated });
    if (onNotify) onNotify('Registro de Retiro de Fin de Año eliminado.');
  };

  // -------------------------------------------------------------
  // RESET PLANILLAS A 0 (ZERO-OUT SHEETS)
  // -------------------------------------------------------------
  const handleConfirmResetToZero = () => {
    const zeroed = resetMonthDataToZero(currentPeriod);
    setSheetsData(zeroed);
    setIsResetConfirmModalOpen(false);
    if (onNotify) {
      onNotify(`¡Planillas de ${currentPeriod} reiniciadas a $0 exitosamente para comenzar desde cero!`);
    }
  };

  // -------------------------------------------------------------
  // INICIAR NUEVO MES
  // -------------------------------------------------------------
  const handleStartNewMonthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPeriod = nextPeriodInput.trim();
    if (!cleanPeriod || !cleanPeriod.includes('-')) return;

    const freshData = startNewMonth(currentPeriod, cleanPeriod);
    setSheetsData(freshData);
    setIsNewMonthModalOpen(false);
    if (onPeriodChange) onPeriodChange(cleanPeriod);
    if (onNotify) {
      onNotify(`¡Período ${cleanPeriod} iniciado en blanco para Gerencia General!`);
    }
  };

  // Quick Advance Modal Submit
  const handleSaveAdvanceModal = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(advanceAmountInput);
    if (isNaN(amount) || amount < 0) return;

    const empName = targetEmployee || sheetsData.salaries[0]?.fullName || 'Luciano Aguero';
    const res = updateSalaryAdvance(empName, amount, currentPeriod);
    if (res.success) {
      setSheetsData(getManagerialMonthData(currentPeriod));
      setIsAdvanceModalOpen(false);
      if (onNotify) onNotify(res.message);
    } else {
      alert(res.message);
    }
  };

  // -------------------------------------------------------------
  // 4. O.C.L - GASTOS VARIABLES / LEGALES (RESTAN AL MARGEN NETO)
  // -------------------------------------------------------------
  const oclList = sheetsData.oclExpenses || [];

  const handleOclFieldChange = (
    index: number,
    field: keyof OclExpenseItem,
    value: string | number
  ) => {
    if (isReadOnly) return;
    const updated = [...oclList];
    const item = { ...updated[index] };

    if (field === 'personName') {
      item.personName = String(value);
    } else if (field === 'caseStatus') {
      item.caseStatus = value as OclCaseStatus;
    } else if (field === 'amount') {
      item.amount = Math.max(0, parseFloat(String(value)) || 0);
    } else if (field === 'paymentStatus') {
      item.paymentStatus = value as 'PAGADO' | 'PENDIENTE';
    } else if (field === 'observations') {
      item.observations = String(value);
    }

    item.updatedAt = Date.now();
    updated[index] = item;
    updateAndSaveData({ ...sheetsData, oclExpenses: updated });
    if (field === 'paymentStatus' && onNotify) {
      onNotify(`O.C.L de "${item.personName || 'Persona'}" marcado como ${value}.`);
    }
  };

  const handleAddOclRow = () => {
    if (isReadOnly) return;
    const now = Date.now();
    const newRow: OclExpenseItem = {
      id: `ocl-${currentPeriod}-${now}`,
      personName: '',
      caseStatus: 'NO INICIADO',
      amount: 0,
      paymentStatus: 'PENDIENTE',
      observations: '',
      updatedAt: now,
    };
    const updated = [...oclList, newRow];
    updateAndSaveData({ ...sheetsData, oclExpenses: updated });
    if (onNotify) onNotify('Nuevo registro agregado a la planilla O.C.L.');
  };

  const handleDeleteOclRow = (index: number) => {
    if (isReadOnly) return;
    const removed = oclList[index];
    if (
      !window.confirm(
        `¿Deseas eliminar el registro O.C.L de "${removed?.personName || `Caso #${index + 1}`}"?`
      )
    ) {
      return;
    }
    const updated = oclList.filter((_, i) => i !== index);
    const deletedItemIds = Array.from(
      new Set([...(sheetsData.deletedItemIds || []), ...(removed?.id ? [removed.id] : [])])
    );
    updateAndSaveData({ ...sheetsData, oclExpenses: updated, deletedItemIds });
    if (onNotify) onNotify(`Registro O.C.L de "${removed?.personName || 'Persona'}" eliminado.`);
  };

  const filteredOclExpenses = useMemo(() => {
    return oclList.filter((o) => {
      if (oclCaseStatusFilter !== 'TODOS' && o.caseStatus !== oclCaseStatusFilter) return false;
      if (oclPaymentFilter !== 'TODOS' && o.paymentStatus !== oclPaymentFilter) return false;
      if (oclSearch.trim()) {
        const q = oclSearch.toLowerCase();
        const mPerson = (o.personName || '').toLowerCase().includes(q);
        const mObs = (o.observations || '').toLowerCase().includes(q);
        const mState = (o.caseStatus || '').toLowerCase().includes(q);
        if (!mPerson && !mObs && !mState) return false;
      }
      return true;
    });
  }, [oclList, oclCaseStatusFilter, oclPaymentFilter, oclSearch]);

  // Copy Plain Text Table
  const handleCopyPlainText = (
    type: 'gastos_fijos' | 'ocl' | 'sueldos' | 'clientes' | 'gastos_bancarios' | 'rentabilidad' | 'resumen' | 'todas'
  ) => {
    const text = generatePlainTextTable(type, currentPeriod);
    setPlainTextPreview(text);
    navigator.clipboard?.writeText(text);
    setCopied(true);
    if (onNotify) onNotify(`¡Planilla copiada al portapapeles en formato Excel de texto plano!`);
    setShowCopyModal(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Hidden file inputs for uploading Excel/CSV into each sheet */}
      <input
        ref={clientFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleImportClientsFile}
      />
      <input
        ref={salaryFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleImportSalariesFile}
      />
      <input
        ref={fixedFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleImportFixedExpensesFile}
      />
      <input
        ref={bankFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleImportBankExpensesFile}
      />

      {/* Sub Gerencia Read-Only Alert Banner */}
      {isReadOnly && (
        <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-800/80 text-rose-200 flex items-center justify-between gap-3 text-xs shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Planillas en Modo Solo Lectura (Sub Gerencia / Vicepresidencia):</strong> Visualización ejecutiva, auditoría y exportación habilitadas. Toda modificación, alta de colaboradores/gastos o cierre de mes está reservada a la Gerencia General (Yamila y Domingo).
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-900 text-rose-200 border border-rose-700 shrink-0">
            SOLO VISTA
          </span>
        </div>
      )}

      {/* 1. Header Banner & Excel Action Controls */}
      <div className="p-5 bg-gradient-to-r from-[#171a26] via-[#1b2132] to-[#171a26] border border-[#2d3852] rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className={`px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full flex items-center gap-1 border ${
              isReadOnly
                ? 'bg-rose-950/80 text-rose-300 border-rose-700/80'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}>
              <Lock className="w-3 h-3" />
              {isReadOnly ? 'Sub Gerencia (Modo Auditoría / Solo Lectura)' : 'Exclusivo Gerencia General (C-Level)'}
            </span>
            <span className="text-xs text-slate-300 font-mono flex items-center gap-1.5 bg-[#141926] px-2.5 py-0.5 rounded-full border border-[#273248]">
              <Calendar className="w-3.5 h-3.5 text-blue-400" />
              Período: <strong className="text-white">{currentPeriod}</strong>
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/60 flex items-center gap-1">
              <Calculator className="w-3 h-3 text-emerald-400" />
              Fórmulas en Tiempo Real & Lector de Archivos Activos
            </span>
          </div>
          <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <span>Módulo Financiero Gerencial & Planillas Interactivas (Excel)</span>
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Gestión integral de clientes, nómina de sueldos netos, gastos fijos y extractos bancarios. Carga ágil interactiva o por archivo (.xlsx / .csv) con recálculo automático de fórmulas y exportaciones filtradas.
          </p>
        </div>

        {/* Global Toolbar: Guardar en la Nube, Reiniciar a 0, Copiar Excel, Iniciar Mes */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isReadOnly && (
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
              title="Guardar y asegurar toda la información de las planillas gerenciales directamente en la base de datos en la nube"
            >
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Guardando en la nube...</span>
                </>
              ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{hasUnsavedChanges ? 'Guardar Cambios Ahora' : 'Guardar Información'}</span>
                </>
              )}
            </button>
          )}

          {!isReadOnly && (
            <button
              onClick={() => setIsResetConfirmModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-200 bg-amber-950/60 hover:bg-amber-900/80 border border-amber-700/60 rounded-xl shadow transition-all active:scale-95 cursor-pointer"
              title="Reiniciar todos los números del mes a $0 para comenzar la carga desde cero"
            >
              <RotateCcw className="w-4 h-4 text-amber-400" />
              <span>Reiniciar a Cero (0)</span>
            </button>
          )}

          <button
            onClick={() => handleCopyPlainText('todas')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:brightness-110 border border-emerald-500/40 rounded-xl shadow-lg transition-all active:scale-95 cursor-pointer"
            title="Copiar todas las tablas formateadas en texto plano listas para pegar en Excel"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-200" /> : <Copy className="w-4 h-4" />}
            <span>Copiar Planillas (Excel)</span>
          </button>

          {!isReadOnly && (
            <button
              onClick={() => setIsNewMonthModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-200 bg-[#222a3d] hover:bg-[#2b354d] border border-[#344260] rounded-xl transition-all active:scale-95 cursor-pointer"
              title="Cerrar el mes actual e iniciar el siguiente en blanco"
            >
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>Iniciar Nuevo Mes</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Top Executive Metrics Cards (Auto-computed from formulas) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Ingresos Totales (Suma de Clientes) */}
        <div
          onClick={() => setActiveSheetTab('clientes')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeSheetTab === 'clientes'
              ? 'bg-[#182030] border-blue-500/60 ring-1 ring-blue-500/30'
              : 'bg-[#121620] border-[#22293b] hover:border-[#333e57]'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
              Ingresos Totales (Facturación)
            </span>
            <div className="p-1.5 rounded-lg bg-blue-950/60 text-blue-400 border border-blue-800/40">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-white flex items-baseline justify-between">
            <span>{formatCurrencyARS(totalIncome)}</span>
            <span className="text-[11px] font-semibold text-slate-400 font-sans">
              ({sheetsData.clientBilling.length} clientes activos)
            </span>
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#1e2638] flex flex-col gap-0.5 text-[10px] font-mono">
            <div className="flex items-center justify-between">
              <span className="text-amber-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                Pendientes de Cobro:
              </span>
              <span className="font-bold text-amber-300">
                {formatCurrencyARS(metrics.totalUnpaidAmount || 0)} ({metrics.unpaidInvoicesCount || 0} impagos)
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-emerald-400">Cobrados: {formatCurrencyARS(metrics.paidInvoicesAmount || 0)}</span>
              <span className="text-emerald-400 font-semibold text-[10px] bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-800/50">
                fx: Suma Total Neto
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Costos Directos Guardias (Sueldos Netos) */}
        <div
          onClick={() => setActiveSheetTab('sueldos')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeSheetTab === 'sueldos'
              ? 'bg-[#182030] border-amber-500/60 ring-1 ring-amber-500/30'
              : 'bg-[#121620] border-[#22293b] hover:border-[#333e57]'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              {isSacMonth ? 'Costos Directos (Sueldos + SAC)' : 'Costos Directos (Sueldos Netos)'}
            </span>
            <div className="p-1.5 rounded-lg bg-amber-950/60 text-amber-400 border border-amber-800/40">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-amber-300 flex items-baseline justify-between">
            <span>{formatCurrencyARS(totalDirectCosts)}</span>
            <span className="text-[11px] font-semibold text-slate-400 font-sans">
              ({metrics.countSalaries ?? sheetsData.salaries.length} colaboradores)
            </span>
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#1e2638] flex flex-col gap-0.5 text-[10px] font-mono">
            <div className="flex items-center justify-between">
              <span className="text-amber-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                Pendientes de Pago:
              </span>
              <span className="font-bold text-amber-300">
                {formatCurrencyARS(metrics.unpaidSalariesAmount || 0)} ({metrics.unpaidSalariesCount || 0} impagos)
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-emerald-400">
                Pagados: {formatCurrencyARS(metrics.paidSalariesAmount || 0)} ({metrics.paidSalariesCount || 0} pagados)
              </span>
              {metrics.totalAdvances > 0 ? (
                <span className="text-sky-400">Anticipos: {formatCurrencyARS(metrics.totalAdvances)}</span>
              ) : (
                <span className="text-amber-400/80">fx: Suma Recibo + X</span>
              )}
            </div>
            {isSacMonth && (
              <div className="flex items-center justify-between text-teal-300 pt-0.5 border-t border-teal-900/40 mt-0.5">
                <span className="font-semibold">Aguinaldo / SAC (Recibo + X):</span>
                <span className="font-bold">
                  {formatCurrencyARS(totalSacCost)} ({paidSacCount} pag. / {pendingSacCount} pend.)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Card 3: Gastos Fijos (Total Registrados vs Total Pendientes de Pago) */}
        <div
          onClick={() => setActiveSheetTab('gastos_fijos')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeSheetTab === 'gastos_fijos' || activeSheetTab === 'ocl' || activeSheetTab === 'gastos_bancarios'
              ? 'bg-[#182030] border-purple-500/60 ring-1 ring-purple-500/30'
              : 'bg-[#121620] border-[#22293b] hover:border-[#333e57]'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-400">
              Gastos Fijos Registrados
            </span>
            <div className="p-1.5 rounded-lg bg-purple-950/60 text-purple-400 border border-purple-800/40">
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-white flex items-baseline justify-between">
            <span>{formatCurrencyARS(totalFixedExpenses)}</span>
            <span className="text-[11px] font-semibold text-slate-400 font-sans">
              ({metrics.countFixedExpenses ?? sheetsData.fixedExpenses.length} registrados)
            </span>
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#1e2638] flex flex-col gap-0.5 text-[10px] font-mono">
            <div className="flex items-center justify-between">
              <span className="text-amber-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                Pendientes de Pago:
              </span>
              <span className="font-bold text-amber-300">
                {formatCurrencyARS(metrics.unpaidFixedExpensesAmount || 0)} ({metrics.unpaidFixedExpensesCount || 0} impagos)
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-emerald-400">Pagados: {formatCurrencyARS(metrics.paidFixedExpensesAmount || 0)}</span>
              <span className="text-cyan-400">Bancos: {formatCurrencyARS(totalBankExpenses)}</span>
            </div>
            {(totalOclExpenses > 0 || countOclExpenses > 0) && (
              <div className="flex items-center justify-between text-orange-300 pt-0.5 border-t border-orange-900/40 mt-0.5">
                <span className="font-semibold">O.C.L ({countOclExpenses} caso{countOclExpenses === 1 ? '' : 's'}):</span>
                <span className="font-bold">{formatCurrencyARS(totalOclExpenses)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Card 4: Margen Neto Consolidado */}
        <div
          onClick={() => setActiveSheetTab('rentabilidad')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeSheetTab === 'rentabilidad'
              ? 'bg-[#182030] border-emerald-500/60 ring-1 ring-emerald-500/30'
              : 'bg-[#121620] border-[#22293b] hover:border-[#333e57]'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Margen Neto Libre
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-950/60 text-emerald-400 border border-emerald-800/40">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-emerald-400 flex items-baseline justify-between">
            <span>{formatCurrencyARS(globalNetMargin)}</span>
            <span className="font-bold text-white px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800/50 text-[11px]">
              {globalNetMarginPercent}% Libre
            </span>
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#1e2638] flex flex-col gap-0.5 text-[10px] font-mono">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Costos Operativos Totales:</span>
              <span className="font-bold text-rose-300">
                {formatCurrencyARS(totalAllCosts)}
              </span>
            </div>
            {isDecember && totalYearEndWithdrawals > 0 && (
              <div className="flex items-center justify-between text-amber-300 pt-0.5 border-t border-amber-900/40 mt-0.5">
                <span className="font-semibold">Retiro Fin de Año (Dic):</span>
                <span className="font-bold">- {formatCurrencyARS(totalYearEndWithdrawals)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-slate-400">
              <span>{isDecember && totalYearEndWithdrawals > 0 ? 'Margen Operativo Pre-Retiro:' : 'Resultado Operativo:'}</span>
              {isDecember && totalYearEndWithdrawals > 0 ? (
                <span className="text-sky-300 font-bold">
                  {formatCurrencyARS(operatingNetMargin)} ({operatingNetMarginPercent}%)
                </span>
              ) : (
                <span className={globalNetMargin >= 0 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                  {globalNetMargin >= 0 ? 'Superávit C-Level' : 'Déficit Operativo'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Sub-Navigation Tabs for Sheets */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-1 border-b border-[#22293b]">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {[
            { id: 'clientes', label: '1. Clientes (Facturación)', count: sheetsData.clientBilling.length },
            { id: 'sueldos', label: '2. Sueldos Personal', count: sheetsData.salaries.length },
            { id: 'gastos_fijos', label: '3. Gastos Fijos', count: sheetsData.fixedExpenses.length },
            { id: 'ocl', label: '4. O.C.L', count: oclList.length },
            { id: 'gastos_bancarios', label: '5. Gastos Bancarios', count: (sheetsData.bankExpenses || []).length },
            { id: 'rentabilidad', label: '6. Rentabilidad por Cliente', count: profitability.length },
            { id: 'alertas', label: '7. Alertas de Cobranza', count: unpaidInvoices.length, isAlert: unpaidInvoices.length > 0 },
            { id: 'resumen', label: '8. Resumen General', count: generalSummary.length },
          ].map((tab) => {
            const isActive = activeSheetTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSheetTab(tab.id as any)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer border ${
                  isActive
                    ? 'bg-[#BE2629] text-white border-[#BE2629] shadow-md scale-[1.01]'
                    : 'bg-[#121620] hover:bg-[#181e2b] text-slate-300 border-[#22293b]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                    isActive
                      ? 'bg-black/30 text-white'
                      : tab.isAlert
                      ? 'bg-amber-600 text-black animate-pulse'
                      : 'bg-[#1d2535] text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={() => handleCopyPlainText(activeSheetTab === 'alertas' ? 'clientes' : activeSheetTab)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white bg-[#1a2130] hover:bg-[#232b3d] border border-[#2a3449] rounded-xl transition-colors cursor-pointer"
            title="Copiar la tabla actual en formato de texto plano para Excel"
          >
            <Copy className="w-3.5 h-3.5 text-slate-400" />
            <span>Copiar Esta Tabla</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* SHEET 1: CLIENTES (FACTURACIÓN) - LIVE SPREADSHEET */}
      {/* ============================================================== */}
      {activeSheetTab === 'clientes' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
            {/* Header, Search & Filter Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-blue-400" />
                  <span>Planilla Interactiva: Clientes (Facturación)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Modifica clientes, <strong>Tarifa Hora ($)</strong> y <strong>Horas Totales</strong> (soporta horas exactas con minutos sin decimales, ej: <strong>271:38hs</strong> o <strong>271:38</strong>). Selecciona si aplica <strong>IVA (21%)</strong> (SÍ / NO) e ingresa las <strong>Retenciones</strong> para calcular el <strong>Total Neto</strong>.
                </p>
              </div>

              {/* Action Buttons: Cargar Archivo, Exportar CSV/PDF, Agregar Cliente */}
              <div className="flex flex-wrap items-center gap-2">
                {!isReadOnly && (
                  <button
                    onClick={() => clientFileInputRef.current?.click()}
                    disabled={isFileLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-cyan-300 font-bold text-xs border border-cyan-800/40 shadow transition-all cursor-pointer active:scale-95"
                    title="Cargar archivo Excel (.xlsx / .xls) o CSV con clientes para importación automática"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isFileLoading ? 'Procesando...' : 'Cargar Archivo (Excel/CSV)'}</span>
                  </button>
                )}

                <button
                  onClick={() => exportClientsToCSV(filteredClients, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar la lista actual (con filtros aplicados) a CSV"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar CSV (Filtrado)</span>
                </button>

                <button
                  onClick={() => exportClientsToPDF(filteredClients, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar la lista actual (con filtros aplicados) a PDF oficial C-Level"
                >
                  <FileText className="w-3.5 h-3.5 text-red-400" />
                  <span>Exportar PDF (Filtrado)</span>
                </button>

                {!isReadOnly && (
                  <button
                    onClick={handleAddClientRow}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Agregar Cliente</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#0f131c] rounded-xl border border-[#1e2638] mb-3">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por cliente o factura..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                  <Filter className="w-3 h-3" /> Estado:
                </span>
                {(['TODOS', 'PAGO', 'IMPAGO'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setClientStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors border ${
                      clientStatusFilter === st
                        ? st === 'IMPAGO'
                          ? 'bg-red-950 text-red-300 border-red-700'
                          : st === 'PAGO'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : 'bg-blue-900/60 text-white border-blue-500'
                        : 'bg-[#151a24] text-slate-400 border-[#222a3a] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3 min-w-[200px]">Cliente</th>
                    <th className="py-2.5 px-3 text-right min-w-[120px]">
                      <span className="block">Tarifa Hora ($)</span>
                      <span className="text-[9px] text-blue-400 font-normal">Editable ($)</span>
                    </th>
                    <th className="py-2.5 px-3 text-center min-w-[125px]">
                      <span className="block text-cyan-300">Horas Totales</span>
                      <span className="text-[9px] text-cyan-400 font-normal font-mono">Ej: 720 o 271:38hs</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[130px]">
                      <span className="block text-sky-300">Subtotal ($)</span>
                      <span className="text-[9px] text-sky-400 font-normal font-mono">fx: Horas × Tarifa</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[175px]">
                      <span className="block">¿Cobra IVA (21%)?</span>
                      <span className="text-[9px] text-emerald-400 font-normal font-mono">Botón SÍ (21%) / NO ($0)</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[140px]">
                      <span className="block">Retenciones ($)</span>
                      <span className="text-[9px] text-amber-400 font-normal font-mono">Carga Manual</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[140px]">
                      <span className="block">Total Neto</span>
                      <span className="text-[9px] text-emerald-400 font-normal font-mono">fx: Sub+IVA-Ret</span>
                    </th>
                    <th className="py-2.5 px-3 text-center min-w-[100px]">Estado</th>
                    <th className="py-2.5 px-2 text-center w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2433] font-mono">
                  {filteredClients.map((client) => {
                    const originalIdx = sheetsData.clientBilling.findIndex((c) => c.id === client.id);
                    const hInfo = parseFlexibleHours(
                      client.totalHoursInput !== undefined ? client.totalHoursInput : client.totalHours
                    );
                    const subtotal = Math.round((client.hourlyRate || 0) * hInfo.decimalHours);
                    return (
                      <tr key={client.id} className="hover:bg-[#161b26]/70 transition-colors group">
                        {/* Cliente Name */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={client.clientName}
                            onChange={(e) => handleClientFieldChange(originalIdx, 'clientName', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-blue-500 rounded-lg px-2.5 py-1 text-xs text-white font-bold focus:outline-none transition-colors"
                          />
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500 font-mono">
                            <span>{client.invoiceNumber || 'Sin factura'}</span>
                            <span>· Vto: {client.dueDate || 'Vto fin de mes'}</span>
                          </div>
                        </td>

                        {/* Tarifa hora */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-slate-500 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={client.hourlyRate}
                              onChange={(e) => handleClientFieldChange(originalIdx, 'hourlyRate', e.target.value)}
                              className="w-full bg-[#161c28] border border-transparent focus:border-blue-500 rounded-lg pl-5 pr-2 py-1 text-xs text-slate-200 text-right focus:outline-none transition-colors"
                            />
                          </div>
                        </td>

                        {/* Horas totales (Soporta 271:38hs o número) */}
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            value={client.totalHoursInput !== undefined ? client.totalHoursInput : String(client.totalHours)}
                            onChange={(e) => handleClientFieldChange(originalIdx, 'totalHoursInput', e.target.value)}
                            placeholder="Ej: 720 o 271:38hs"
                            className="w-28 mx-auto bg-[#161c28] border border-[#223446] focus:border-cyan-400 rounded-lg px-2 py-1 text-xs text-cyan-200 font-semibold text-center focus:outline-none transition-colors"
                            title="Ingresar horas totales (ej: 720, 271:38hs o 271:38)"
                          />
                          {hInfo.isTimeFormat && (
                            <span className="block text-[9px] text-cyan-400 mt-0.5 font-mono">
                              {hInfo.hoursPart}h {hInfo.minutesPart}m ({hInfo.decimalHours.toFixed(2)} hs)
                            </span>
                          )}
                        </td>

                        {/* Subtotal (Horas × Tarifa Hora) */}
                        <td className="py-2 px-3 text-right text-sky-300 font-semibold bg-[#111622]/30">
                          <div>{formatCurrencyARS(subtotal)}</div>
                          {hInfo.isTimeFormat && (
                            <span className="block text-[9px] text-sky-400/80 font-mono">
                              {hInfo.formattedLabel} × {formatCurrencyARS(client.hourlyRate)}
                            </span>
                          )}
                        </td>

                        {/* IVA (Interactive Toggle SÍ 21% / NO + Automated Formula) */}
                        <td className="py-2 px-3 text-right bg-[#111622]/40">
                          {(() => {
                            const hasVat = client.includesVat !== undefined ? client.includesVat : client.vatAmount > 0;
                            return (
                              <div className="flex flex-col items-end gap-1">
                                <div className="inline-flex items-center rounded-lg bg-[#0d111a] p-0.5 border border-[#252f45]">
                                  <button
                                    type="button"
                                    onClick={() => handleClientFieldChange(originalIdx, 'includesVat', true)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                                      hasVat
                                        ? 'bg-emerald-600 text-white shadow-sm'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                    title="Cobrar con IVA (calcula automáticamente el 21%)"
                                  >
                                    SÍ (21%)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleClientFieldChange(originalIdx, 'includesVat', false)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                                      !hasVat
                                        ? 'bg-slate-700 text-slate-100 shadow-sm'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                    title="Sin IVA (no aplica el incremento del 21%)"
                                  >
                                    NO
                                  </button>
                                </div>
                                <span className={`text-xs font-semibold ${hasVat ? 'text-emerald-300' : 'text-slate-500'}`}>
                                  {hasVat ? formatCurrencyARS(client.vatAmount) : '$ 0 (Sin IVA)'}
                                </span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Retenciones (Manual Editable Input) */}
                        <td className="py-2 px-3 text-right bg-[#111622]/40">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-red-400/70 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="100"
                              value={client.withholdings}
                              onChange={(e) => handleClientFieldChange(originalIdx, 'withholdings', e.target.value)}
                              placeholder="0"
                              className="w-full bg-[#161c28] border border-[#2a344a] focus:border-amber-500 rounded-lg pl-5 pr-2 py-1 text-xs text-red-300 font-semibold text-right focus:outline-none transition-colors"
                              title="Ingresar monto de retenciones manualmente"
                            />
                          </div>
                        </td>

                        {/* Total Neto (Automated Formula) */}
                        <td className="py-2 px-3 text-right text-emerald-400 font-bold bg-emerald-950/20">
                          {formatCurrencyARS(client.totalNet)}
                        </td>

                        {/* Estado */}
                        <td className="py-2 px-3 text-center">
                          <button
                            onClick={() => handleClientFieldChange(originalIdx, 'status', client.status === 'PAGO' ? 'IMPAGO' : 'PAGO')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-transform active:scale-95 ${
                              client.status === 'PAGO'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : 'bg-red-950 text-red-300 border border-red-800 animate-pulse'
                            }`}
                          >
                            {client.status}
                          </button>
                        </td>

                        {/* Save & Delete Row */}
                        <td className="py-2 px-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleManualSaveToCloud(
                                    `Gerencia General guardó la facturación del cliente "${client.clientName || 'Cliente'}"`
                                  )
                                }
                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-600/60 font-bold text-[10px] font-sans transition-all cursor-pointer active:scale-95"
                                title="Guardar esta fila y sincronizar en la nube"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteClientRow(originalIdx)}
                              className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                              title="Eliminar fila de cliente"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Spreadsheet Totals Row */}
                <tfoot>
                  <tr className="bg-[#151a26] border-t-2 border-[#263148] font-mono font-bold text-xs">
                    <td className="py-3 px-3 text-white uppercase font-sans">
                      TOTAL CLIENTES FILTRADOS ({filteredClients.length})
                    </td>
                    <td className="py-3 px-3 text-right text-slate-400">-</td>
                    <td className="py-3 px-3 text-center text-cyan-300">
                      {(() => {
                        const totalDecHours = filteredClients.reduce(
                          (acc, c) =>
                            acc +
                            parseFlexibleHours(
                              c.totalHoursInput !== undefined ? c.totalHoursInput : c.totalHours
                            ).decimalHours,
                          0
                        );
                        return parseFlexibleHours(totalDecHours).formattedLabel;
                      })()}
                    </td>
                    <td className="py-3 px-3 text-right text-sky-300">
                      {formatCurrencyARS(
                        filteredClients.reduce((acc, c) => {
                          const h = parseFlexibleHours(
                            c.totalHoursInput !== undefined ? c.totalHoursInput : c.totalHours
                          ).decimalHours;
                          return acc + Math.round((c.hourlyRate || 0) * h);
                        }, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      {formatCurrencyARS(filteredClients.reduce((acc, c) => acc + c.vatAmount, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-red-300">
                      {formatCurrencyARS(filteredClients.reduce((acc, c) => acc + c.withholdings, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-400 text-sm">
                      {formatCurrencyARS(filteredClients.reduce((acc, c) => acc + c.totalNet, 0))}
                    </td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!isReadOnly && (
              <div className="mt-3 pt-3 border-t border-[#1f2637] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Cuando termines de cargar o modificar clientes, presiona <strong>Guardar Información en la Nube</strong> para impedir que se borren al cerrar la app.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleManualSaveToCloud()}
                  disabled={saveStatus === 'saving'}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando en la nube...</span>
                    </>
                  ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-white" />
                      <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Guardar Información en la Nube</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 2: SUELDOS PERSONAL - STRICTLY SUELDO NETO */}
      {/* ============================================================== */}
      {activeSheetTab === 'sueldos' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
            {/* Header & Action Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-amber-400" />
                  <span>Planilla Interactiva: Sueldos Personal (Recibo + X = Sueldo Neto)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Registra el monto en blanco en <strong>Recibo ($)</strong> y lo que cobra por fuera del bono en <strong>X ($)</strong>. Ambas columnas se suman automáticamente para obtener el <strong>Sueldo Neto ($)</strong> y restar anticipos.
                </p>
                {isSacMonth && (
                  <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-xl bg-teal-950/60 border border-teal-500/40 text-[11px] text-teal-200">
                    <span className="font-black uppercase text-teal-300">Mes de Aguinaldo (SAC Habilitado):</span>
                    <span>
                      Total SAC: <strong className="font-mono text-white">{formatCurrencyARS(totalSacCost)}</strong>
                    </span>
                    <span className="text-slate-400">·</span>
                    <span>
                      SAC: <strong className="font-mono text-teal-300">{formatCurrencyARS(totalSacReceipt)}</strong> + X:{' '}
                      <strong className="font-mono text-fuchsia-300">{formatCurrencyARS(totalSacExtra)}</strong>
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-emerald-300 font-semibold">{paidSacCount} PAGADO</span>
                    <span className="text-amber-300 font-semibold">{pendingSacCount} PENDIENTE</span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {!isReadOnly && (
                  <button
                    onClick={() => salaryFileInputRef.current?.click()}
                    disabled={isFileLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-cyan-300 font-bold text-xs border border-cyan-800/40 shadow transition-all cursor-pointer active:scale-95"
                    title="Cargar archivo Excel (.xlsx / .xls) o CSV con la nómina de sueldos para importación automática"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isFileLoading ? 'Procesando...' : 'Cargar Nómina (Excel/CSV)'}</span>
                  </button>
                )}

                <button
                  onClick={() => exportSalariesToCSV(filteredSalaries, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar la nómina actual (con filtros aplicados) a CSV"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar CSV (Filtrado)</span>
                </button>

                <button
                  onClick={() => exportSalariesToPDF(filteredSalaries, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar la nómina actual (con filtros aplicados) a PDF oficial C-Level"
                >
                  <FileText className="w-3.5 h-3.5 text-red-400" />
                  <span>Exportar PDF (Filtrado)</span>
                </button>

                {!isReadOnly && (
                  <button
                    onClick={() => setIsAdvanceModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-black font-bold text-xs shadow transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Cargar Anticipo Específico</span>
                  </button>
                )}

                <button
                  onClick={handleSortSalaries}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-amber-300 font-bold text-xs border border-amber-800/40 shadow transition-all cursor-pointer active:scale-95"
                  title="Ordenar toda la nómina alfabéticamente (A-Z) por apellido y nombre"
                >
                  <span>🔤 Ordenar A-Z</span>
                </button>

                {!isReadOnly && (
                  <button
                    onClick={handleOpenAddCollaboratorModal}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#202738] hover:bg-[#2b354d] text-white font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>+ Agregar Colaborador</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#0f131c] rounded-xl border border-[#1e2638] mb-3">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por colaborador, objetivo o recibo..."
                  value={salarySearch}
                  onChange={(e) => setSalarySearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                  <Filter className="w-3 h-3" /> Estado:
                </span>
                {(['TODOS', 'PAGO', 'PENDIENTE'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setSalaryStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors border ${
                      salaryStatusFilter === st
                        ? st === 'PENDIENTE'
                          ? 'bg-amber-950 text-amber-300 border-amber-700'
                          : st === 'PAGO'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : 'bg-blue-900/60 text-white border-blue-500'
                        : 'bg-[#151a24] text-slate-400 border-[#222a3a] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-2.5 text-center w-10">#</th>
                    <th className="py-2.5 px-3 min-w-[180px]">Apellido y Nombre</th>
                    <th className="py-2.5 px-3 min-w-[180px]">Servicio / Cliente Asignado</th>
                    <th className="py-2.5 px-3 min-w-[170px]">Objetivo / Función</th>
                    <th className="py-2.5 px-3 text-right min-w-[130px]">
                      <span className="block text-sky-300">Recibo ($)</span>
                      <span className="text-[9px] text-sky-400 font-normal">En Blanco (Editable)</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[125px]">
                      <span className="block text-purple-300">X ($)</span>
                      <span className="text-[9px] text-purple-400 font-normal">Fuera de Bono</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[135px]">
                      <span className="block text-emerald-300">Sueldo Neto ($)</span>
                      <span className="text-[9px] text-emerald-400 font-normal font-mono">fx: Recibo + X</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[120px]">
                      <span className="block">Anticipo ($)</span>
                      <span className="text-[9px] text-amber-400 font-normal">Editable</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[135px]">
                      <span className="block">Neto Cobrado ($)</span>
                      <span className="text-[9px] text-emerald-400 font-normal font-mono">fx: Neto - Ant.</span>
                    </th>
                    <th className="py-2.5 px-3 text-center min-w-[100px]">Estado</th>
                    {isSacMonth && (
                      <>
                        <th className="py-2.5 px-3 text-right min-w-[125px] border-l border-teal-700/50 bg-teal-950/20">
                          <span className="block text-teal-300">SAC ($)</span>
                          <span className="text-[9px] text-teal-400 font-normal">Aguinaldo Recibo</span>
                        </th>
                        <th className="py-2.5 px-3 text-right min-w-[120px] bg-fuchsia-950/15">
                          <span className="block text-fuchsia-300">X ($)</span>
                          <span className="text-[9px] text-fuchsia-400 font-normal">Aguinaldo X</span>
                        </th>
                        <th className="py-2.5 px-3 text-right min-w-[140px] bg-emerald-950/20">
                          <span className="block text-emerald-300">Neto Cobrado SAC ($)</span>
                          <span className="text-[9px] text-emerald-400 font-normal font-mono">fx: SAC + X</span>
                        </th>
                        <th className="py-2.5 px-3 text-center min-w-[115px] bg-teal-950/20">
                          <span className="block text-teal-200">Estado SAC</span>
                          <span className="text-[9px] text-slate-400 font-normal">Pagado / Pend.</span>
                        </th>
                      </>
                    )}
                    <th className="py-2.5 px-2 text-center w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2433] font-mono">
                  {filteredSalaries.map((sal) => {
                    const originalIdx = sheetsData.salaries.findIndex((s) => s.id === sal.id);
                    const recAmt = sal.receiptAmount !== undefined ? sal.receiptAmount : sal.netSalary;
                    const extAmt = sal.extraAmount !== undefined ? sal.extraAmount : 0;
                    const computedNetSalary = Math.round(recAmt + extAmt);
                    const netCobrado = Math.max(0, computedNetSalary - sal.advance);
                    return (
                      <tr key={sal.id} className="hover:bg-[#161b26]/70 transition-colors group">
                        <td className="py-2 px-2.5 text-center text-slate-500 font-sans">
                          {sal.index}
                        </td>

                        {/* Full Name */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={sal.fullName}
                            onChange={(e) => handleSalaryFieldChange(originalIdx, 'fullName', e.target.value)}
                            onBlur={handleSortSalaries}
                            className="w-full bg-[#161c28] border border-transparent focus:border-amber-500 rounded-lg px-2.5 py-1 text-xs text-white font-bold focus:outline-none transition-colors"
                            title="Nombre del colaborador. Al salir del campo se reordena alfabéticamente A-Z."
                          />
                        </td>

                        {/* Servicio / Cliente Asignado */}
                        <td className="py-2 px-3 font-sans">
                          <select
                            value={sal.assignedClientId || 'general'}
                            onChange={(e) => handleSalaryFieldChange(originalIdx, 'assignedClientId', e.target.value)}
                            className="w-full bg-[#161c28] border border-[#263148] focus:border-amber-500 rounded-lg px-2.5 py-1 text-xs text-amber-300 font-semibold focus:outline-none transition-colors cursor-pointer"
                            title="Asignar el cliente o servicio para computar costos directos y rentabilidad real"
                          >
                            <option value="general" className="bg-[#121620] text-slate-300">
                              🏛️ Supervisión / Base General
                            </option>
                            {sheetsData.clientBilling.map((cl) => (
                              <option key={cl.id} value={cl.id} className="bg-[#121620] text-white">
                                🏢 {cl.clientName}
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* Objective or Function */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={sal.objectiveOrRole}
                            onChange={(e) => handleSalaryFieldChange(originalIdx, 'objectiveOrRole', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-amber-500 rounded-lg px-2.5 py-1 text-xs text-slate-300 focus:outline-none transition-colors"
                          />
                        </td>

                        {/* RECIBO (En blanco) */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-sky-400/70 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={recAmt}
                              onChange={(e) => handleSalaryFieldChange(originalIdx, 'receiptAmount', e.target.value)}
                              className="w-full bg-[#161c28] border border-[#253248] focus:border-sky-500 rounded-lg pl-5 pr-2 py-1 text-xs text-sky-200 text-right font-semibold focus:outline-none transition-colors"
                              title="Monto cobrado por recibo en blanco"
                            />
                          </div>
                        </td>

                        {/* X (Por fuera del bono) */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-purple-400/70 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={extAmt}
                              onChange={(e) => handleSalaryFieldChange(originalIdx, 'extraAmount', e.target.value)}
                              className="w-full bg-[#161c28] border border-[#2d2546] focus:border-purple-500 rounded-lg pl-5 pr-2 py-1 text-xs text-purple-200 text-right font-semibold focus:outline-none transition-colors"
                              title="Monto cobrado en X (por fuera del bono)"
                            />
                          </div>
                        </td>

                        {/* Sueldo Neto (Automated Formula: Recibo + X) */}
                        <td className="py-2 px-3 text-right text-emerald-300 font-bold bg-emerald-950/15">
                          {formatCurrencyARS(computedNetSalary)}
                        </td>

                        {/* Anticipo */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-slate-500 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={sal.advance}
                              onChange={(e) => handleSalaryFieldChange(originalIdx, 'advance', e.target.value)}
                              className="w-full bg-[#161c28] border border-transparent focus:border-amber-500 rounded-lg pl-5 pr-2 py-1 text-xs text-amber-300 text-right font-semibold focus:outline-none transition-colors"
                            />
                          </div>
                        </td>

                        {/* Neto Cobrado (Automated Formula: Sueldo Neto - Anticipo) */}
                        <td className="py-2 px-3 text-right text-emerald-400 font-bold bg-emerald-950/25">
                          {formatCurrencyARS(netCobrado)}
                        </td>

                        {/* Estado */}
                        <td className="py-2 px-3 text-center">
                          <button
                            onClick={() => handleSalaryFieldChange(originalIdx, 'status', sal.status === 'PAGO' ? 'PENDIENTE' : 'PAGO')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-transform active:scale-95 ${
                              sal.status === 'PAGO'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : 'bg-amber-950 text-amber-300 border border-amber-800'
                            }`}
                          >
                            {sal.status}
                          </button>
                        </td>

                        {/* Aguinaldo / SAC (SÓLO JUNIO Y DICIEMBRE) */}
                        {isSacMonth && (
                          <>
                            <td className="py-2 px-3 text-right border-l border-teal-800/40 bg-teal-950/10">
                              <div className="relative">
                                <span className="absolute left-2 top-1 text-teal-400/70 text-xs">$</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1000"
                                  disabled={isReadOnly}
                                  value={sal.sacAmount ?? 0}
                                  onChange={(e) => handleSalaryFieldChange(originalIdx, 'sacAmount', e.target.value)}
                                  className="w-full bg-[#161c28] border border-teal-800/50 focus:border-teal-400 rounded-lg pl-5 pr-2 py-1 text-xs text-teal-200 text-right font-semibold focus:outline-none transition-colors"
                                  title="Monto de Aguinaldo (SAC) en recibo"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right bg-fuchsia-950/10">
                              <div className="relative">
                                <span className="absolute left-2 top-1 text-fuchsia-400/70 text-xs">$</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1000"
                                  disabled={isReadOnly}
                                  value={sal.sacExtraAmount ?? 0}
                                  onChange={(e) => handleSalaryFieldChange(originalIdx, 'sacExtraAmount', e.target.value)}
                                  className="w-full bg-[#161c28] border border-fuchsia-800/50 focus:border-fuchsia-400 rounded-lg pl-5 pr-2 py-1 text-xs text-fuchsia-200 text-right font-semibold focus:outline-none transition-colors"
                                  title="Monto de Aguinaldo en X (fuera de bono)"
                                />
                              </div>
                            </td>
                            {/* Neto Cobrado SAC (Automated Formula: SAC + X) */}
                            <td className="py-2 px-3 text-right text-emerald-300 font-bold bg-emerald-950/25">
                              {formatCurrencyARS(
                                Math.round(
                                  Math.max(0, Number(sal.sacAmount) || 0) +
                                    Math.max(0, Number(sal.sacExtraAmount) || 0)
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-center bg-teal-950/10">
                              <button
                                type="button"
                                disabled={isReadOnly}
                                onClick={() =>
                                  handleSalaryFieldChange(
                                    originalIdx,
                                    'sacStatus',
                                    sal.sacStatus === 'PAGADO' ? 'PENDIENTE' : 'PAGADO'
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-transform active:scale-95 ${
                                  sal.sacStatus === 'PAGADO'
                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-600'
                                    : 'bg-amber-950 text-amber-300 border border-amber-700'
                                }`}
                                title="Clic para alternar estado del Aguinaldo (SAC) entre PAGADO y PENDIENTE"
                              >
                                {sal.sacStatus === 'PAGADO' ? 'PAGADO' : 'PENDIENTE'}
                              </button>
                            </td>
                          </>
                        )}

                        {/* Save & Delete Row */}
                        <td className="py-2 px-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleManualSaveToCloud(
                                    `Gerencia General guardó el sueldo de "${sal.fullName || 'Colaborador'}"`
                                  )
                                }
                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-600/60 font-bold text-[10px] font-sans transition-all cursor-pointer active:scale-95"
                                title="Guardar esta fila y sincronizar en la nube"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteSalaryRow(originalIdx)}
                              className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                              title="Eliminar colaborador de la planilla"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Totals Row */}
                <tfoot>
                  <tr className="bg-[#151a26] border-t-2 border-[#263148] font-mono font-bold text-xs">
                    <td colSpan={4} className="py-3 px-3 text-white uppercase font-sans">
                      TOTAL SUELDOS ({filteredSalaries.length} colaboradores)
                    </td>
                    <td className="py-3 px-3 text-right text-sky-300">
                      {formatCurrencyARS(
                        filteredSalaries.reduce((acc, s) => acc + (s.receiptAmount !== undefined ? s.receiptAmount : s.netSalary), 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-purple-300">
                      {formatCurrencyARS(
                        filteredSalaries.reduce((acc, s) => acc + (s.extraAmount || 0), 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-400 text-sm">
                      {formatCurrencyARS(
                        filteredSalaries.reduce(
                          (acc, s) => acc + ((s.receiptAmount !== undefined ? s.receiptAmount : s.netSalary) + (s.extraAmount || 0)),
                          0
                        )
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-amber-400">
                      {formatCurrencyARS(filteredSalaries.reduce((acc, s) => acc + s.advance, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-400 text-sm">
                      {formatCurrencyARS(
                        filteredSalaries.reduce(
                          (acc, s) =>
                            acc +
                            Math.max(
                              0,
                              (s.receiptAmount !== undefined ? s.receiptAmount : s.netSalary) + (s.extraAmount || 0) - s.advance
                            ),
                          0
                        )
                      )}
                    </td>
                    <td></td>
                    {isSacMonth && (
                      <>
                        <td className="py-3 px-3 text-right text-teal-300 border-l border-teal-800/50 bg-teal-950/15">
                          {formatCurrencyARS(
                            filteredSalaries.reduce((acc, s) => acc + Math.max(0, Number(s.sacAmount) || 0), 0)
                          )}
                        </td>
                        <td className="py-3 px-3 text-right text-fuchsia-300 bg-fuchsia-950/15">
                          {formatCurrencyARS(
                            filteredSalaries.reduce((acc, s) => acc + Math.max(0, Number(s.sacExtraAmount) || 0), 0)
                          )}
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-400 text-sm bg-emerald-950/25">
                          {formatCurrencyARS(
                            filteredSalaries.reduce(
                              (acc, s) =>
                                acc +
                                Math.max(0, Number(s.sacAmount) || 0) +
                                Math.max(0, Number(s.sacExtraAmount) || 0),
                              0
                            )
                          )}
                        </td>
                        <td className="py-3 px-3 text-center text-[10px] font-sans text-teal-200 bg-teal-950/15">
                          {filteredSalaries.filter((s) => s.sacStatus === 'PAGADO').length} pag. /{' '}
                          {filteredSalaries.filter((s) => s.sacStatus !== 'PAGADO').length} pend.
                        </td>
                      </>
                    )}
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!isReadOnly && (
              <div className="mt-3 pt-3 border-t border-[#1f2637] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Cuando termines de cargar o marcar sueldos pagados, presiona <strong>Guardar Información en la Nube</strong> para impedir que se borren al cerrar la app.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleManualSaveToCloud()}
                  disabled={saveStatus === 'saving'}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando en la nube...</span>
                    </>
                  ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-white" />
                      <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Guardar Información en la Nube</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 3: GASTOS FIJOS - LIVE SPREADSHEET */}
      {/* ============================================================== */}
      {activeSheetTab === 'gastos_fijos' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-purple-400" />
                  <span>Planilla Interactiva: Gastos Fijos Societarios</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Alquiler sede, pólizas de seguros, cánones regulatorios REPRIV y asesorías contables.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {!isReadOnly && (
                  <button
                    onClick={() => fixedFileInputRef.current?.click()}
                    disabled={isFileLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-cyan-300 font-bold text-xs border border-cyan-800/40 shadow transition-all cursor-pointer active:scale-95"
                    title="Cargar archivo Excel (.xlsx / .xls) o CSV con gastos fijos para importación automática"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isFileLoading ? 'Procesando...' : 'Cargar Gastos Fijos (Excel/CSV)'}</span>
                  </button>
                )}

                <button
                  onClick={() => exportFixedExpensesToCSV(filteredFixedExpenses, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar los gastos fijos actuales a CSV"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar CSV (Filtrado)</span>
                </button>

                <button
                  onClick={() => exportFixedExpensesToPDF(filteredFixedExpenses, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar los gastos fijos actuales a PDF oficial C-Level"
                >
                  <FileText className="w-3.5 h-3.5 text-red-400" />
                  <span>Exportar PDF (Filtrado)</span>
                </button>

                {!isReadOnly && (
                  <button
                    onClick={handleAddFixedExpenseRow}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Agregar Gasto Fijo</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#0f131c] rounded-xl border border-[#1e2638] mb-3">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por concepto, categoría o comentario..."
                  value={fixedSearch}
                  onChange={(e) => setFixedSearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                  <Filter className="w-3 h-3" /> Estado:
                </span>
                {(['TODOS', 'PAGO', 'IMPAGO'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setFixedStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors border ${
                      fixedStatusFilter === st
                        ? st === 'IMPAGO'
                          ? 'bg-red-950 text-red-300 border-red-700'
                          : st === 'PAGO'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : 'bg-blue-900/60 text-white border-blue-500'
                        : 'bg-[#151a24] text-slate-400 border-[#222a3a] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3 min-w-[150px]">Categoría</th>
                    <th className="py-2.5 px-3 min-w-[240px]">Concepto</th>
                    <th className="py-2.5 px-3 text-right min-w-[140px]">
                      <span className="block">Monto $</span>
                      <span className="text-[9px] text-purple-400 font-normal">Editable</span>
                    </th>
                    <th className="py-2.5 px-3 text-center min-w-[100px]">Estado</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Comentario</th>
                    <th className="py-2.5 px-2 text-center w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2433] font-mono">
                  {filteredFixedExpenses.map((exp) => {
                    const originalIdx = sheetsData.fixedExpenses.findIndex((f) => f.id === exp.id);
                    return (
                      <tr key={exp.id} className="hover:bg-[#161b26]/70 transition-colors group">
                        {/* Categoría */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={exp.category}
                            onChange={(e) => handleFixedExpenseFieldChange(originalIdx, 'category', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-purple-500 rounded-lg px-2.5 py-1 text-xs text-purple-300 font-semibold focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Concepto */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={exp.concept}
                            onChange={(e) => handleFixedExpenseFieldChange(originalIdx, 'concept', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-purple-500 rounded-lg px-2.5 py-1 text-xs text-white font-medium focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Monto Final */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-slate-500 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={exp.amount}
                              onChange={(e) => handleFixedExpenseFieldChange(originalIdx, 'amount', e.target.value)}
                              className="w-full bg-[#161c28] border border-transparent focus:border-purple-500 rounded-lg pl-5 pr-2 py-1 text-xs text-slate-200 text-right font-bold focus:outline-none transition-colors"
                            />
                          </div>
                        </td>

                        {/* Estado */}
                        <td className="py-2 px-3 text-center">
                          <button
                            onClick={() => handleFixedExpenseFieldChange(originalIdx, 'status', exp.status === 'PAGO' ? 'IMPAGO' : 'PAGO')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-transform active:scale-95 ${
                              exp.status === 'PAGO'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : 'bg-red-950 text-red-300 border border-red-800 animate-pulse'
                            }`}
                          >
                            {exp.status}
                          </button>
                        </td>

                        {/* Comentario */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={exp.comment}
                            onChange={(e) => handleFixedExpenseFieldChange(originalIdx, 'comment', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-purple-500 rounded-lg px-2.5 py-1 text-xs text-slate-400 focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Save & Delete Row */}
                        <td className="py-2 px-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleManualSaveToCloud(
                                    `Gerencia General guardó el gasto fijo "${exp.concept || 'Gasto Fijo'}"`
                                  )
                                }
                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-600/60 font-bold text-[10px] font-sans transition-all cursor-pointer active:scale-95"
                                title="Guardar esta fila y sincronizar en la nube"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteFixedExpenseRow(originalIdx)}
                              className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                              title="Eliminar gasto fijo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Totals Row */}
                <tfoot>
                  <tr className="bg-[#151a26] border-t-2 border-[#263148] font-mono font-bold text-xs">
                    <td colSpan={2} className="py-3 px-3 text-white uppercase font-sans">
                      TOTAL GASTOS FIJOS FILTRADOS ({filteredFixedExpenses.length})
                    </td>
                    <td className="py-3 px-3 text-right text-purple-400 text-sm">
                      {formatCurrencyARS(filteredFixedExpenses.reduce((acc, f) => acc + f.amount, 0))}
                    </td>
                    <td colSpan={3}></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!isReadOnly && (
              <div className="mt-3 pt-3 border-t border-[#1f2637] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Cuando termines de cargar o modificar gastos fijos, presiona <strong>Guardar Información en la Nube</strong> para impedir que se borren al cerrar la app.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleManualSaveToCloud()}
                  disabled={saveStatus === 'saving'}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando en la nube...</span>
                    </>
                  ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-white" />
                      <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Guardar Información en la Nube</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 4: O.C.L (GASTOS VARIABLES - RESTA AL MARGEN NETO) */}
      {/* ============================================================== */}
      {activeSheetTab === 'ocl' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow space-y-4">
            {/* Header & Action Buttons */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Scale className="w-4 h-4 text-orange-400" />
                  <span>Planilla Interactiva: O.C.L</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Control de casos O.C.L del período (gasto variable eventual): seguimiento de estado (No iniciado, Legales, Por pagar), monto a abonar y estado de pago. Todo importe cargado se descuenta automáticamente del <strong>Margen Neto</strong> y se refleja en las estadísticas.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => exportOclExpensesToCSV(filteredOclExpenses, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar los registros O.C.L filtrados a CSV"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar CSV (Filtrado)</span>
                </button>

                <button
                  onClick={() => exportOclExpensesToPDF(filteredOclExpenses, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar los registros O.C.L filtrados a PDF oficial C-Level"
                >
                  <FileText className="w-3.5 h-3.5 text-red-400" />
                  <span>Exportar PDF (Filtrado)</span>
                </button>

                {!isReadOnly && (
                  <button
                    onClick={handleAddOclRow}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs shadow transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Agregar Caso O.C.L</span>
                  </button>
                )}
              </div>
            </div>

            {/* KPI Summary Cards for O.C.L */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-[#0e131e] border border-[#222c42]">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Casos O.C.L ({currentPeriod})
                </span>
                <div className="text-xl font-black font-mono text-white mt-0.5">
                  {countOclExpenses}
                </div>
                <span className="text-[10px] text-slate-400 font-mono">
                  {oclNoIniciadoCount} No inic. · {oclLegalesCount} Legales · {oclPorPagarCount} Por pagar
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0e131e] border border-orange-700/50">
                <span className="text-[10px] font-bold uppercase text-orange-400 block">
                  Total a Pagar O.C.L
                </span>
                <div className="text-xl font-black font-mono text-orange-300 mt-0.5">
                  {formatCurrencyARS(totalOclExpenses)}
                </div>
                <span className="text-[10px] text-orange-300/75 font-sans">
                  Resta directamente al Margen Neto
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0e131e] border border-emerald-800/50">
                <span className="text-[10px] font-bold uppercase text-emerald-400 block">
                  Abonado (Pagado)
                </span>
                <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
                  {formatCurrencyARS(paidOclExpensesAmount)}
                </div>
                <span className="text-[10px] text-emerald-300/80 font-mono">
                  {paidOclExpensesCount} caso{paidOclExpensesCount === 1 ? '' : 's'} pagado{paidOclExpensesCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0e131e] border border-amber-700/50">
                <span className="text-[10px] font-bold uppercase text-amber-400 block">
                  Resta por Pagar (Pendiente)
                </span>
                <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
                  {formatCurrencyARS(pendingOclExpensesAmount)}
                </div>
                <span className="text-[10px] text-amber-300/80 font-mono">
                  {pendingOclExpensesCount} caso{pendingOclExpensesCount === 1 ? '' : 's'} pendiente{pendingOclExpensesCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 border-b border-[#1f2738]">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={oclSearch}
                  onChange={(e) => setOclSearch(e.target.value)}
                  placeholder="Buscar por persona, estado u observaciones..."
                  className="w-full bg-[#161c28] border border-[#283349] focus:border-orange-500 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-slate-400 font-semibold text-[11px] flex items-center gap-1">
                    <Filter className="w-3 h-3" /> Estado:
                  </span>
                  {(['TODOS', 'NO INICIADO', 'LEGALES', 'POR PAGAR'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOclCaseStatusFilter(st)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                        oclCaseStatusFilter === st
                          ? 'bg-orange-600 text-white shadow'
                          : 'bg-[#161c28] text-slate-400 hover:text-white border border-[#242e42]'
                      }`}
                    >
                      {st === 'TODOS'
                        ? 'Todos'
                        : st === 'NO INICIADO'
                        ? 'No iniciado'
                        : st === 'LEGALES'
                        ? 'Legales'
                        : 'Por pagar'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-slate-400 font-semibold text-[11px]">Pago:</span>
                  {(['TODOS', 'PAGADO', 'PENDIENTE'] as const).map((pst) => (
                    <button
                      key={pst}
                      type="button"
                      onClick={() => setOclPaymentFilter(pst)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                        oclPaymentFilter === pst
                          ? 'bg-blue-600 text-white shadow'
                          : 'bg-[#161c28] text-slate-400 hover:text-white border border-[#242e42]'
                      }`}
                    >
                      {pst === 'TODOS' ? 'Todos' : pst}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive O.C.L Spreadsheet Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-2.5 text-center w-10">#</th>
                    <th className="py-2.5 px-3 min-w-[220px]">Persona</th>
                    <th className="py-2.5 px-3 text-center min-w-[155px]">Estado</th>
                    <th className="py-2.5 px-3 text-right min-w-[160px] text-orange-300">Total a Pagar ($)</th>
                    <th className="py-2.5 px-3 text-center min-w-[130px]">Pago / Pendiente</th>
                    <th className="py-2.5 px-3 min-w-[240px]">Observaciones</th>
                    {!isReadOnly && <th className="py-2.5 px-2 text-center w-24">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2433] font-mono">
                  {filteredOclExpenses.map((ocl, visibleIdx) => {
                    const originalIdx = oclList.findIndex((o) => o.id === ocl.id);
                    const isPaid = ocl.paymentStatus === 'PAGADO';
                    const stateColorClass =
                      ocl.caseStatus === 'LEGALES'
                        ? 'bg-rose-950/80 text-rose-300 border-rose-700/70'
                        : ocl.caseStatus === 'POR PAGAR'
                        ? 'bg-amber-950/80 text-amber-300 border-amber-700/70'
                        : 'bg-slate-800/80 text-slate-300 border-slate-600/70';

                    return (
                      <tr key={ocl.id} className="hover:bg-[#161b26]/70 transition-colors">
                        {/* 1. Enumeración */}
                        <td className="py-2 px-2.5 text-center text-slate-400 font-bold">
                          {visibleIdx + 1}
                        </td>

                        {/* 2. Persona */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={ocl.personName}
                            onChange={(e) => handleOclFieldChange(originalIdx, 'personName', e.target.value)}
                            placeholder="Apellido y Nombre..."
                            className="w-full bg-[#161c28] disabled:bg-transparent border border-[#263148] disabled:border-transparent focus:border-orange-500 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none transition-colors"
                          />
                        </td>

                        {/* 3. Estado (No iniciado / Legales / Por pagar) */}
                        <td className="py-2 px-3 text-center font-sans">
                          <select
                            disabled={isReadOnly}
                            value={ocl.caseStatus}
                            onChange={(e) => handleOclFieldChange(originalIdx, 'caseStatus', e.target.value)}
                            className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase border focus:outline-none cursor-pointer transition-colors ${stateColorClass}`}
                          >
                            <option value="NO INICIADO" className="bg-[#121620] text-slate-200">
                              No iniciado
                            </option>
                            <option value="LEGALES" className="bg-[#121620] text-rose-300">
                              Legales
                            </option>
                            <option value="POR PAGAR" className="bg-[#121620] text-amber-300">
                              Por pagar
                            </option>
                          </select>
                        </td>

                        {/* 4. Total a Pagar ($) */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2.5 top-1.5 text-orange-400/80 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              disabled={isReadOnly}
                              value={ocl.amount}
                              onChange={(e) => handleOclFieldChange(originalIdx, 'amount', e.target.value)}
                              className="w-full bg-[#161c28] disabled:bg-transparent border border-orange-900/50 disabled:border-transparent focus:border-orange-400 rounded-lg pl-6 pr-2.5 py-1.5 text-xs text-orange-200 text-right font-bold focus:outline-none transition-colors"
                            />
                          </div>
                        </td>

                        {/* 5. Pago / Pendiente */}
                        <td className="py-2 px-3 text-center font-sans">
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() =>
                              handleOclFieldChange(
                                originalIdx,
                                'paymentStatus',
                                isPaid ? 'PENDIENTE' : 'PAGADO'
                              )
                            }
                            className={`w-full px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer active:scale-95 ${
                              isPaid
                                ? 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-600/70'
                                : 'bg-amber-950/90 hover:bg-amber-900 text-amber-300 border-amber-700/70'
                            }`}
                            title="Clic para alternar entre PAGADO y PENDIENTE"
                          >
                            {isPaid ? 'PAGADO' : 'PENDIENTE'}
                          </button>
                        </td>

                        {/* 6. Observaciones */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={ocl.observations}
                            onChange={(e) => handleOclFieldChange(originalIdx, 'observations', e.target.value)}
                            placeholder="Observaciones, acuerdo, fecha de audiencia o pago..."
                            className="w-full bg-[#161c28] disabled:bg-transparent border border-[#263148] disabled:border-transparent focus:border-orange-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none transition-colors"
                          />
                        </td>

                        {/* 7. Acciones */}
                        {!isReadOnly && (
                          <td className="py-2 px-2 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleManualSaveToCloud(
                                    `Gerencia General guardó O.C.L de "${ocl.personName || `Caso #${visibleIdx + 1}`}"`
                                  )
                                }
                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-600/60 font-bold text-[10px] font-sans transition-all cursor-pointer active:scale-95"
                                title="Guardar esta fila y sincronizar en la nube"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteOclRow(originalIdx)}
                                className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                                title="Eliminar caso O.C.L"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {filteredOclExpenses.length === 0 && (
                    <tr>
                      <td colSpan={isReadOnly ? 6 : 7} className="py-10 text-center text-slate-400 text-xs font-sans">
                        <Scale className="w-8 h-8 text-orange-500/40 mx-auto mb-2" />
                        <p className="font-semibold text-slate-300">
                          No hay casos O.C.L registrados en {formatPeriodName(currentPeriod)}.
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Si este mes corresponde cargar uno o más casos O.C.L, hacé clic en <strong>+ Agregar Caso O.C.L</strong>.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#151a26] border-t-2 border-[#263148] font-mono font-bold text-xs">
                    <td colSpan={3} className="py-3 px-3 text-white uppercase font-sans">
                      TOTAL O.C.L FILTRADO ({filteredOclExpenses.length} caso{filteredOclExpenses.length === 1 ? '' : 's'})
                    </td>
                    <td className="py-3 px-3 text-right text-orange-300 text-sm">
                      {formatCurrencyARS(
                        filteredOclExpenses.reduce((acc, o) => acc + Math.max(0, Number(o.amount) || 0), 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-center text-[10px] font-sans text-slate-300">
                      {filteredOclExpenses.filter((o) => o.paymentStatus === 'PAGADO').length} pag. /{' '}
                      {filteredOclExpenses.filter((o) => o.paymentStatus !== 'PAGADO').length} pend.
                    </td>
                    <td colSpan={isReadOnly ? 1 : 2}></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!isReadOnly && (
              <div className="pt-3 border-t border-[#1f2738] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Al terminar de cargar o actualizar casos O.C.L, presioná <strong>Guardar Información en la Nube</strong> para asegurar el respaldo inmediato.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleManualSaveToCloud()}
                  disabled={saveStatus === 'saving'}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando en la nube...</span>
                    </>
                  ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-white" />
                      <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Guardar Información en la Nube</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 5: GASTOS BANCARIOS */}
      {/* ============================================================== */}
      {activeSheetTab === 'gastos_bancarios' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-cyan-400" />
                  <span>Planilla Interactiva: Gastos Bancarios & Débitos Fiscales</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Clasificación y deducción de <strong>Impuesto Ley 25.413</strong>, comisiones de mantenimiento y débitos por entidad bancaria. Puedes cargar múltiples extractos por mes reteniendo la información anterior.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {!isReadOnly && (
                  <button
                    onClick={() => bankFileInputRef.current?.click()}
                    disabled={isFileLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-cyan-300 font-bold text-xs border border-cyan-800/40 shadow transition-all cursor-pointer active:scale-95"
                    title="Cargar extracto bancario en Excel (.xlsx / .xls) o CSV sumándolo a los ya cargados este mes"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isFileLoading ? 'Procesando...' : 'Cargar Extracto Bancario'}</span>
                  </button>
                )}

                <button
                  onClick={() => exportBankExpensesToCSV(filteredBankExpenses, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar los gastos bancarios filtrados a CSV"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar CSV (Filtrado)</span>
                </button>

                <button
                  onClick={() => exportBankExpensesToPDF(filteredBankExpenses, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                  title="Exportar los gastos bancarios filtrados a PDF oficial C-Level"
                >
                  <FileText className="w-3.5 h-3.5 text-red-400" />
                  <span>Exportar PDF (Filtrado)</span>
                </button>

                {!isReadOnly && (
                  <button
                    onClick={handleAddBankExpenseRow}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Agregar Movimiento Bancario</span>
                  </button>
                )}
              </div>
            </div>

            {/* Bank Summary Chips with Explicit Colors */}
            <div className="space-y-2 pb-2 border-b border-[#1f2738] mb-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-semibold flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Subtotales por Banco & Identificación Cromática:</span>
                </span>
                <span className="text-[10px] font-mono text-slate-500 hidden sm:inline">
                  Galicia (Naranja) · Macro (Azul) · Nación (Celeste) · Santander (Rojo) · BBVA (Violeta)
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {availableBanks.map((bankName) => {
                  const totalForBank = (sheetsData.bankExpenses || [])
                    .filter((b) => b.bank === bankName)
                    .reduce((acc, curr) => acc + curr.amount, 0);
                  if (totalForBank === 0) return null;
                  const isSelected = bankNameFilter === bankName;
                  const theme = getBankColorTheme(bankName);
                  return (
                    <button
                      key={bankName}
                      onClick={() => setBankNameFilter(isSelected ? 'TODOS' : bankName)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono font-semibold flex items-center gap-2 transition-all cursor-pointer border ${
                        isSelected ? theme.chipActive : theme.chipInactive
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${theme.dotColor}`} />
                      <span>{bankName}:</span>
                      <strong className="text-white">{formatCurrencyARS(totalForBank)}</strong>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#0f131c] rounded-xl border border-[#1e2638] mb-3">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por concepto, banco, referencia..."
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 font-semibold">Banco:</span>
                  <select
                    value={bankNameFilter}
                    onChange={(e) => setBankNameFilter(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-[#151a24] text-xs text-white border border-[#222a3a] cursor-pointer"
                  >
                    <option value="TODOS">Todos los Bancos</option>
                    {availableBanks.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-400 font-semibold">Estado:</span>
                  {(['TODOS', 'PAGO', 'IMPAGO'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => setBankStatusFilter(st)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-colors border ${
                        bankStatusFilter === st
                          ? st === 'IMPAGO'
                            ? 'bg-red-950 text-red-300 border-red-700'
                            : st === 'PAGO'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : 'bg-blue-900/60 text-white border-blue-500'
                          : 'bg-[#151a24] text-slate-400 border-[#222a3a] hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3 min-w-[210px]">Banco / Entidad (Identif. Color)</th>
                    <th className="py-2.5 px-3 min-w-[240px]">Concepto / Comisión / Débito</th>
                    <th className="py-2.5 px-3 text-right min-w-[130px]">
                      <span className="block">Monto $</span>
                      <span className="text-[9px] text-cyan-400 font-normal">Editable</span>
                    </th>
                    <th className="py-2.5 px-3 text-center min-w-[110px]">Fecha</th>
                    <th className="py-2.5 px-3 text-center min-w-[130px]">Referencia</th>
                    <th className="py-2.5 px-3 text-center min-w-[100px]">Estado</th>
                    <th className="py-2.5 px-3 min-w-[180px]">Comentarios</th>
                    <th className="py-2.5 px-2 text-center w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2433] font-mono">
                  {filteredBankExpenses.map((bankItem) => {
                    const originalIdx = (sheetsData.bankExpenses || []).findIndex((b) => b.id === bankItem.id);
                    const bTheme = getBankColorTheme(bankItem.bank);
                    return (
                      <tr key={bankItem.id} className="hover:bg-[#161b26]/70 transition-colors group">
                        {/* Banco con identificación visual por color */}
                        <td className="py-2 px-3 font-sans">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${bTheme.badgeBg} ${bTheme.badgeText} ${bTheme.badgeBorder}`}
                              title={bTheme.name}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${bTheme.dotColor}`} />
                              <span className="truncate max-w-[70px]">{bTheme.name.replace('Banco ', '')}</span>
                            </span>
                            <input
                              type="text"
                              value={bankItem.bank}
                              onChange={(e) => handleBankExpenseFieldChange(originalIdx, 'bank', e.target.value)}
                              className={`w-full bg-[#161c28] border border-transparent rounded-lg px-2 py-1 text-xs font-bold focus:outline-none transition-colors ${bTheme.inputColor}`}
                            />
                          </div>
                        </td>

                        {/* Concepto */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={bankItem.concept}
                            onChange={(e) => handleBankExpenseFieldChange(originalIdx, 'concept', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-cyan-500 rounded-lg px-2.5 py-1 text-xs text-white font-medium focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Monto */}
                        <td className="py-2 px-3 text-right">
                          <div className="relative">
                            <span className="absolute left-2 top-1 text-slate-500 text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="500"
                              value={bankItem.amount}
                              onChange={(e) => handleBankExpenseFieldChange(originalIdx, 'amount', e.target.value)}
                              className="w-full bg-[#161c28] border border-transparent focus:border-cyan-500 rounded-lg pl-5 pr-2 py-1 text-xs text-slate-200 text-right font-bold focus:outline-none transition-colors"
                            />
                          </div>
                        </td>

                        {/* Fecha */}
                        <td className="py-2 px-3 text-center">
                          <input
                            type="date"
                            value={bankItem.date || `${currentPeriod}-15`}
                            onChange={(e) => handleBankExpenseFieldChange(originalIdx, 'date', e.target.value)}
                            className="bg-[#161c28] border border-transparent focus:border-cyan-500 rounded-lg px-2 py-1 text-[11px] text-slate-300 focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Referencia */}
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            value={bankItem.reference || ''}
                            onChange={(e) => handleBankExpenseFieldChange(originalIdx, 'reference', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-cyan-500 rounded-lg px-2 py-1 text-[11px] text-slate-400 text-center focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Estado */}
                        <td className="py-2 px-3 text-center">
                          <button
                            onClick={() => handleBankExpenseFieldChange(originalIdx, 'status', bankItem.status === 'PAGO' ? 'IMPAGO' : 'PAGO')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-transform active:scale-95 ${
                              bankItem.status === 'PAGO'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : 'bg-red-950 text-red-300 border border-red-800 animate-pulse'
                            }`}
                          >
                            {bankItem.status}
                          </button>
                        </td>

                        {/* Comentarios */}
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={bankItem.comment || ''}
                            onChange={(e) => handleBankExpenseFieldChange(originalIdx, 'comment', e.target.value)}
                            className="w-full bg-[#161c28] border border-transparent focus:border-cyan-500 rounded-lg px-2.5 py-1 text-xs text-slate-400 focus:outline-none transition-colors"
                          />
                        </td>

                        {/* Save & Delete Row */}
                        <td className="py-2 px-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleManualSaveToCloud(
                                    `Gerencia General guardó el movimiento bancario "${bankItem.concept || 'Movimiento'}" (${bankItem.bank})`
                                  )
                                }
                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-600/60 font-bold text-[10px] font-sans transition-all cursor-pointer active:scale-95"
                                title="Guardar esta fila y sincronizar en la nube"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteBankExpenseRow(originalIdx)}
                              className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                              title="Eliminar débito bancario"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Totals Row */}
                <tfoot>
                  <tr className="bg-[#151a26] border-t-2 border-[#263148] font-mono font-bold text-xs">
                    <td colSpan={2} className="py-3 px-3 text-white uppercase font-sans">
                      TOTAL DÉBITOS BANCARIOS ({filteredBankExpenses.length} movimientos)
                    </td>
                    <td className="py-3 px-3 text-right text-cyan-400 text-sm">
                      {formatCurrencyARS(filteredBankExpenses.reduce((acc, b) => acc + b.amount, 0))}
                    </td>
                    <td colSpan={5}></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!isReadOnly && (
              <div className="mt-3 pt-3 border-t border-[#1f2637] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Cuando termines de cargar o modificar movimientos bancarios, presiona <strong>Guardar Información en la Nube</strong> para impedir que se borren al cerrar la app.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleManualSaveToCloud()}
                  disabled={saveStatus === 'saving'}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando en la nube...</span>
                    </>
                  ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-white" />
                      <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Guardar Información en la Nube</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 5: RENTABILIDAD POR CLIENTE */}
      {/* ============================================================== */}
      {activeSheetTab === 'rentabilidad' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <span>Planilla Analítica: Rentabilidad por Cliente (Números Reales por Servicio)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cálculo basado en <strong>números reales</strong>: Facturación neta por contrato menos costo directo real de los colaboradores asignados a cada objetivo y absorción proporcional de costos societarios.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const anyCollapsed = filteredProfitability.some(
                      (item) => (item.assignedEmployeesCount || 0) > 0 && !expandedProfitabilityClients[item.clientId || item.clientName]
                    );
                    if (anyCollapsed) {
                      const next: Record<string, boolean> = {};
                      filteredProfitability.forEach((item) => {
                        if ((item.assignedEmployeesCount || 0) > 0) {
                          next[item.clientId || item.clientName] = true;
                        }
                      });
                      setExpandedProfitabilityClients(next);
                    } else {
                      setExpandedProfitabilityClients({});
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-950/70 hover:bg-blue-900/70 text-blue-200 font-bold text-xs border border-blue-700/60 shadow transition-all cursor-pointer active:scale-95"
                  title="Expandir o contraer el detalle completo de vigiladores asignados en todos los clientes"
                >
                  <Users className="w-3.5 h-3.5 text-blue-300" />
                  <span>
                    {filteredProfitability.some(
                      (item) => (item.assignedEmployeesCount || 0) > 0 && !expandedProfitabilityClients[item.clientId || item.clientName]
                    )
                      ? 'Mostrar Todos los Vigiladores'
                      : 'Contraer Vigiladores'}
                  </span>
                </button>

                <button
                  onClick={() => exportProfitabilityToCSV(filteredProfitability, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar CSV (Filtrado)</span>
                </button>

                <button
                  onClick={() => exportProfitabilityToPDF(filteredProfitability, currentPeriod)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b2333] hover:bg-[#242f45] text-slate-200 font-bold text-xs border border-[#2e3b54] shadow transition-all cursor-pointer active:scale-95"
                >
                  <FileText className="w-3.5 h-3.5 text-red-400" />
                  <span>Exportar PDF (Filtrado)</span>
                </button>
              </div>
            </div>

            {/* Filter */}
            <div className="p-3 bg-[#0f131c] rounded-xl border border-[#1e2638] mb-3">
              <div className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar cliente o vigilador asignado en el análisis de rentabilidad..."
                  value={profitabilitySearch}
                  onChange={(e) => setProfitabilitySearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#161b26] border-b border-[#252c3e] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3 min-w-[210px]">Cliente / Servicio</th>
                    <th className="py-2.5 px-3 min-w-[260px]">Vigiladores Asignados (Clic para ver detalle)</th>
                    <th className="py-2.5 px-3 text-right min-w-[130px]">Facturación Neta</th>
                    <th className="py-2.5 px-3 text-right min-w-[140px]">
                      <span className="block text-amber-300">Costo Directo Real</span>
                      <span className="text-[9px] text-amber-400 font-normal">
                        {isSacMonth ? 'fx: Sueldos + SAC' : 'fx: Sueldos Asignados'}
                      </span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[135px]">
                      <span className="block text-blue-300">Margen Bruto Real</span>
                      <span className="text-[9px] text-blue-400 font-normal">fx: Fact. - Costo Dir.</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[130px]">
                      <span className="block text-slate-300">Fijos / Indirectos</span>
                      <span className="text-[9px] text-slate-400 font-normal">Prorrateo</span>
                    </th>
                    <th className="py-2.5 px-3 text-right min-w-[150px]">Margen Neto Real (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2433] font-mono">
                  {filteredProfitability.map((item) => {
                    const rowKey = item.clientId || item.clientName;
                    const assignedList = item.assignedEmployees || [];
                    const hasGuards = assignedList.length > 0;
                    const isExpanded = Boolean(expandedProfitabilityClients[rowKey]);
                    return (
                      <React.Fragment key={rowKey}>
                        <tr
                          onClick={() => hasGuards && toggleProfitabilityClient(rowKey)}
                          className={`hover:bg-[#161b26]/80 transition-colors ${hasGuards ? 'cursor-pointer' : ''} ${
                            isExpanded ? 'bg-[#172033]/70' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-sans font-bold text-white">
                            <div className="flex items-center gap-2">
                              {hasGuards && (
                                <span className="text-blue-400 shrink-0">
                                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </span>
                              )}
                              <span>{item.clientName}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-sans">
                            {hasGuards ? (
                              <div className="space-y-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleProfitabilityClient(rowKey);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-950/80 hover:bg-blue-900/80 border border-blue-700/70 text-blue-200 text-[10px] font-bold transition cursor-pointer"
                                >
                                  <span>👤 {assignedList.length} vigilador{assignedList.length === 1 ? '' : 'es'}</span>
                                  <span className="text-blue-400">· {isExpanded ? 'Ocultar ▲' : 'Ver detalle ▼'}</span>
                                </button>
                                <div className="flex flex-wrap gap-1">
                                  {assignedList.map((emp) => (
                                    <span
                                      key={emp.id}
                                      className="px-1.5 py-0.5 rounded bg-[#182032] border border-[#293550] text-[10px] text-slate-200 font-medium"
                                      title={`${emp.fullName} · Costo: ${formatCurrencyARS(emp.totalCost)}`}
                                    >
                                      {emp.fullName}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-500 italic">
                                Sin vigilador asignado
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-200">
                            {formatCurrencyARS(item.netBilling)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-amber-300 font-semibold">
                            {formatCurrencyARS(item.directCost)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-blue-300 font-semibold">
                            <span>{formatCurrencyARS(item.grossMargin)}</span>
                            <span className="block text-[10px] text-blue-400/80">({item.grossMarginPercent ?? 0}%)</span>
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-400">
                            {formatCurrencyARS(item.allocatedFixedCost || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            <span
                              className={`px-2 py-0.5 rounded ${
                                item.netMargin >= 0
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                                  : 'bg-red-950 text-red-300 border border-red-800/60'
                              }`}
                            >
                              {formatCurrencyARS(item.netMargin)} ({item.netMarginPercent}%)
                            </span>
                          </td>
                        </tr>

                        {/* Detalle desplegable de vigiladores asignados al cliente */}
                        {isExpanded && hasGuards && (
                          <tr className="bg-[#0c111b]">
                            <td colSpan={7} className="p-3 border-l-2 border-blue-500/70">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                  <span className="text-[11px] font-bold text-blue-300 font-sans uppercase tracking-wider flex items-center gap-1.5">
                                    <Users className="w-3.5 h-3.5" />
                                    Vigiladores asignados a {item.clientName} ({assignedList.length})
                                  </span>
                                  <span className="text-[11px] font-mono text-amber-300 font-bold">
                                    Costo Directo Total: {formatCurrencyARS(item.directCost)}
                                  </span>
                                </div>
                                <div className="overflow-x-auto rounded-xl border border-[#222c40] bg-[#101624]">
                                  <table className="w-full text-left text-[11px] border-collapse">
                                    <thead>
                                      <tr className="bg-[#151c2c] border-b border-[#232e46] text-slate-400 uppercase text-[9px] font-sans">
                                        <th className="py-1.5 px-2.5 text-center w-8">#</th>
                                        <th className="py-1.5 px-2.5">Apellido y Nombre</th>
                                        <th className="py-1.5 px-2.5">Objetivo / Función</th>
                                        <th className="py-1.5 px-2.5 text-right text-sky-300">Recibo ($)</th>
                                        <th className="py-1.5 px-2.5 text-right text-purple-300">X ($)</th>
                                        <th className="py-1.5 px-2.5 text-right text-emerald-300">Sueldo Neto</th>
                                        {isSacMonth && (
                                          <>
                                            <th className="py-1.5 px-2.5 text-right text-teal-300">SAC ($)</th>
                                            <th className="py-1.5 px-2.5 text-right text-fuchsia-300">X SAC ($)</th>
                                            <th className="py-1.5 px-2.5 text-center text-teal-200">Est. SAC</th>
                                          </>
                                        )}
                                        <th className="py-1.5 px-2.5 text-right text-amber-300">Costo Total</th>
                                        <th className="py-1.5 px-2.5 text-center">Estado Sueldo</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1b2335]">
                                      {assignedList.map((emp, eIdx) => (
                                        <tr key={emp.id} className="hover:bg-[#161e2f]">
                                          <td className="py-1.5 px-2.5 text-center text-slate-500">{eIdx + 1}</td>
                                          <td className="py-1.5 px-2.5 font-sans font-bold text-white">{emp.fullName}</td>
                                          <td className="py-1.5 px-2.5 font-sans text-slate-300">{emp.objectiveOrRole || '-'}</td>
                                          <td className="py-1.5 px-2.5 text-right text-sky-200">{formatCurrencyARS(emp.receiptAmount)}</td>
                                          <td className="py-1.5 px-2.5 text-right text-purple-200">{formatCurrencyARS(emp.extraAmount)}</td>
                                          <td className="py-1.5 px-2.5 text-right text-emerald-300 font-semibold">{formatCurrencyARS(emp.netSalary)}</td>
                                          {isSacMonth && (
                                            <>
                                              <td className="py-1.5 px-2.5 text-right text-teal-200">{formatCurrencyARS(emp.sacAmount)}</td>
                                              <td className="py-1.5 px-2.5 text-right text-fuchsia-200">{formatCurrencyARS(emp.sacExtraAmount)}</td>
                                              <td className="py-1.5 px-2.5 text-center">
                                                <span
                                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                                    emp.sacStatus === 'PAGADO'
                                                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                                                      : 'bg-amber-950 text-amber-300 border border-amber-700'
                                                  }`}
                                                >
                                                  {emp.sacStatus === 'PAGADO' ? 'PAGADO' : 'PENDIENTE'}
                                                </span>
                                              </td>
                                            </>
                                          )}
                                          <td className="py-1.5 px-2.5 text-right text-amber-300 font-bold">{formatCurrencyARS(emp.totalCost)}</td>
                                          <td className="py-1.5 px-2.5 text-center">
                                            <span
                                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                                emp.status === 'PAGO'
                                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                                                  : 'bg-amber-950 text-amber-300 border border-amber-700'
                                              }`}
                                            >
                                              {emp.status}
                                            </span>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="bg-[#151a26] border-t-2 border-[#263148] font-mono font-bold text-xs">
                    <td className="py-3 px-3 text-white uppercase font-sans">
                      TOTALES CONSOLIDADOS ({filteredProfitability.length})
                    </td>
                    <td className="py-3 px-3 text-slate-300 font-sans text-[11px]">
                      {filteredProfitability.reduce((a, b) => a + (b.assignedEmployeesCount || 0), 0)} vigiladores asignados a clientes
                    </td>
                    <td className="py-3 px-3 text-right text-slate-200">
                      {formatCurrencyARS(filteredProfitability.reduce((a, b) => a + b.netBilling, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-amber-300">
                      {formatCurrencyARS(filteredProfitability.reduce((a, b) => a + b.directCost, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-blue-300">
                      {formatCurrencyARS(filteredProfitability.reduce((a, b) => a + b.grossMargin, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-400">
                      {formatCurrencyARS(filteredProfitability.reduce((a, b) => a + (b.allocatedFixedCost || 0), 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-400 text-sm">
                      {formatCurrencyARS(filteredProfitability.reduce((a, b) => a + b.netMargin, 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Personal en Base General / Supervisión / Sin cliente específico */}
            {unassignedEmployees && unassignedEmployees.length > 0 && (
              <div className="mt-4 rounded-xl border border-[#26324a] bg-[#0e131e] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowUnassignedPool((prev) => !prev)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs hover:bg-[#141b2a] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-slate-200 font-bold">
                    <Users className="w-4 h-4 text-amber-400" />
                    <span>
                      Personal de Base General / Supervisión / Sin Cliente Asignado ({unassignedEmployees.length})
                    </span>
                    <span className="text-[10px] font-normal text-slate-400">
                      (Prorrateado en Fijos / Indirectos)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-amber-300 font-bold">
                    <span>
                      {formatCurrencyARS(unassignedEmployees.reduce((acc, e) => acc + e.totalCost, 0))}
                    </span>
                    {showUnassignedPool ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>
                {showUnassignedPool && (
                  <div className="p-3 border-t border-[#20293d] flex flex-wrap gap-1.5">
                    {unassignedEmployees.map((emp) => (
                      <span
                        key={emp.id}
                        className="px-2 py-1 rounded-lg bg-[#161e2e] border border-[#28354e] text-[11px] text-slate-200"
                      >
                        <strong className="text-white">{emp.fullName}</strong>
                        {emp.objectiveOrRole ? ` · ${emp.objectiveOrRole}` : ''} ·{' '}
                        <span className="font-mono text-amber-300">{formatCurrencyARS(emp.totalCost)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 6: ALERTAS DE COBRANZA */}
      {/* ============================================================== */}
      {activeSheetTab === 'alertas' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                  <span>Alertas de Cobranza: Facturas con Estado "IMPAGO"</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Monitoreo de créditos a cobrar y seguimiento de cobranzas con clientes.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportClientsToPDF(unpaidInvoices, currentPeriod, `INVICT_Alertas_Cobranza_${currentPeriod}.pdf`)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950 hover:bg-red-900 text-red-200 font-bold text-xs border border-red-800/60 shadow transition-all cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Exportar Alertas a PDF</span>
                </button>
              </div>
            </div>

            {unpaidInvoices.length === 0 ? (
              <div className="p-8 text-center bg-[#151923] rounded-2xl border border-[#232b3d] space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <h4 className="text-sm font-bold text-white">¡No hay facturas impagas registradas!</h4>
                <p className="text-xs text-slate-400">Todos los clientes se encuentran al día con sus abonos.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#1b151b] border-b border-red-900/40 text-red-300 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3">Cliente</th>
                      <th className="py-2.5 px-3 text-center">N° Factura</th>
                      <th className="py-2.5 px-3 text-center">Fecha Vencimiento</th>
                      <th className="py-2.5 px-3 text-right">Monto Neto a Cobrar</th>
                      <th className="py-2.5 px-3 text-center">Acción Cobranza</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a1e26] font-mono">
                    {unpaidInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-red-950/20 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-white flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>{inv.clientName}</span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-300">
                          {inv.invoiceNumber || 'FAC-0001-PEND'}
                        </td>
                        <td className="py-2.5 px-3 text-center text-red-300 font-semibold">
                          {inv.dueDate || `${currentPeriod}-20`}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-400 font-bold text-sm">
                          {formatCurrencyARS(inv.totalNet)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={() => {
                              const idx = sheetsData.clientBilling.findIndex((c) => c.id === inv.id);
                              if (idx !== -1) {
                                handleClientFieldChange(idx, 'status', 'PAGO');
                                if (onNotify) onNotify(`¡Cobranza de "${inv.clientName}" registrada como PAGADA!`);
                              }
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-950 text-emerald-300 hover:bg-emerald-900 border border-emerald-700 text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            Marcar como Cobrado
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>

                  <tfoot>
                    <tr className="bg-[#1b151b] border-t-2 border-red-900/60 font-mono font-bold text-xs text-red-200">
                      <td colSpan={3} className="py-3 px-3 uppercase font-sans">
                        TOTAL DEUDAS PENDIENTES DE COBRO ({unpaidInvoices.length} facturas)
                      </td>
                      <td className="py-3 px-3 text-right text-emerald-300 text-sm">
                        {formatCurrencyARS(totalUnpaidAmount)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SHEET 7: RESUMEN GENERAL CONSOLIDADOS */}
      {/* ============================================================== */}
      {activeSheetTab === 'resumen' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: General Summary Table */}
            <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Resumen General de Rubros Financieros</span>
              </h3>

              <div className="space-y-2.5 font-mono text-xs">
                {generalSummary.map((item, idx) => {
                  const isFinal = idx === generalSummary.length - 1;
                  const isWithdrawalRow = item.concept.toLowerCase().includes('retiro de fin de año');
                  const isOpMarginRow = item.concept.toLowerCase().includes('margen operativo');
                  const isOclRow = item.concept.startsWith('O.C.L');
                  return (
                    <div
                      key={item.concept}
                      className={`flex items-center justify-between gap-2 p-3 rounded-xl border ${
                        isFinal
                          ? item.amount >= 0
                            ? 'bg-emerald-950/40 border-emerald-700/60 font-bold text-emerald-300'
                            : 'bg-red-950/40 border-red-700/60 font-bold text-red-300'
                          : isWithdrawalRow
                          ? 'bg-amber-950/35 border-amber-700/60 text-amber-200'
                          : isOclRow && item.amount > 0
                          ? 'bg-orange-950/30 border-orange-700/50 text-orange-200'
                          : isOpMarginRow
                          ? 'bg-sky-950/30 border-sky-800/60 text-sky-200'
                          : 'bg-[#151923] border-[#22293a] text-slate-300'
                      }`}
                    >
                      <div>
                        <span className="font-sans font-semibold block">{item.concept}</span>
                        {item.notes && (
                          <span className="text-[10px] text-slate-400 font-sans block mt-0.5">{item.notes}</span>
                        )}
                      </div>
                      <span className="text-sm font-bold shrink-0">
                        {item.amount < 0 ? `- ${formatCurrencyARS(Math.abs(item.amount))}` : formatCurrencyARS(item.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Cost Distribution Percentage */}
            <div className="p-4 rounded-2xl bg-[#121620] border border-[#22293b] shadow flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-purple-400" />
                  <span>Distribución de Costos & Gastos</span>
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Desglose porcentual del egreso operativo sobre el total de costos ($ {formatCurrencyARS(totalAllCosts)}).
                </p>

                <div className="space-y-3 font-mono text-xs">
                  {costDistribution.map((cd) => (
                    <div key={cd.category} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300 font-sans font-semibold">{cd.category}</span>
                        <span className="text-white font-bold">
                          {formatCurrencyARS(cd.amount)} ({cd.percentage}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#1b2230] overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, cd.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1e2538] flex items-center justify-between text-xs">
                <span className="text-slate-400 font-sans">
                  {isDecember ? 'Margen Neto Final (Tras Retiro Anual):' : 'Margen Neto Libre Calculado:'}
                </span>
                <span className={`text-sm font-black font-mono ${globalNetMargin >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {globalNetMarginPercent}% ({formatCurrencyARS(globalNetMargin)})
                </span>
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* BLOQUE EXCLUSIVO DICIEMBRE: RETIRO DE FIN DE AÑO / DISTRIBUCIÓN SOCIETARIA */}
          {/* ============================================================== */}
          {isDecember && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#161724] via-[#171a29] to-[#131722] border border-amber-500/45 shadow-xl space-y-4">
              {/* Header */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-amber-500/20 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/50">
                      Exclusivo Diciembre
                    </span>
                    <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-amber-400" />
                      <span>Retiro de Fin de Año / Distribución Societaria</span>
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl">
                    Registra aquí el retiro anual de la sociedad (como monto único o desglosado por socio). El monto ingresado se descuenta directamente del <strong>Margen Neto Final</strong> de {formatPeriodName(currentPeriod)} sin distorsionar la rentabilidad operativa de los clientes, y no se arrastra a Enero.
                  </p>
                </div>

                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={handleAddYearEndWithdrawal}
                    className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Agregar Retiro</span>
                  </button>
                )}
              </div>

              {/* Ecuación Visual del Impacto en Margen Neto */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#0f1420] border border-sky-800/50">
                  <span className="text-[10px] font-bold uppercase text-sky-400 block">
                    1. Margen Operativo (Antes de Retiro)
                  </span>
                  <div className="text-lg font-black font-mono text-sky-200 mt-0.5">
                    {formatCurrencyARS(operatingNetMargin)}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {operatingNetMarginPercent}% sobre facturación neta
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0f1420] border border-amber-700/60">
                  <span className="text-[10px] font-bold uppercase text-amber-400 block">
                    2. − Retiro de Fin de Año (Diciembre)
                  </span>
                  <div className="text-lg font-black font-mono text-amber-300 mt-0.5">
                    - {formatCurrencyARS(totalYearEndWithdrawals)}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Pagado: {formatCurrencyARS(paidYearEndWithdrawalsAmount)} ({paidYearEndWithdrawalsCount}) · Pend.:{' '}
                    {formatCurrencyARS(pendingYearEndWithdrawalsAmount)} ({pendingYearEndWithdrawalsCount})
                  </span>
                </div>

                <div
                  className={`p-3.5 rounded-xl bg-[#0f1420] border ${
                    globalNetMargin >= 0 ? 'border-emerald-600/60' : 'border-red-600/60'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase block ${
                      globalNetMargin >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    3. = Margen Neto Final Consolidado
                  </span>
                  <div
                    className={`text-lg font-black font-mono mt-0.5 ${
                      globalNetMargin >= 0 ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {formatCurrencyARS(globalNetMargin)}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {globalNetMarginPercent}% neto libre final
                  </span>
                </div>
              </div>

              {/* Tabla Editable de Retiros */}
              <div className="overflow-x-auto rounded-xl border border-[#252e42] bg-[#10141f]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#161c2b] border-b border-[#263046] text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3 text-center w-10">#</th>
                      <th className="py-2.5 px-3 min-w-[220px]">Concepto / Socio</th>
                      <th className="py-2.5 px-3 min-w-[135px]">Fecha</th>
                      <th className="py-2.5 px-3 text-right min-w-[155px] text-amber-300">Monto ($ ARS)</th>
                      <th className="py-2.5 px-3 text-center min-w-[115px]">Estado</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Observaciones</th>
                      {!isReadOnly && <th className="py-2.5 px-2 text-center w-28">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2536]">
                    {yearEndWithdrawalsList.length === 0 ? (
                      <tr>
                        <td colSpan={isReadOnly ? 6 : 7} className="py-7 px-4 text-center text-slate-400 text-xs">
                          No hay retiros de fin de año cargados para {formatPeriodName(currentPeriod)}.
                          {!isReadOnly && (
                            <>
                              {' '}Presiona <strong className="text-amber-300">+ Agregar Retiro</strong> para registrar el monto.
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      yearEndWithdrawalsList.map((w, idx) => (
                        <tr key={w.id} className="hover:bg-[#161c2a]/70 transition-colors">
                          <td className="py-2 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={w.concept}
                              onChange={(e) => handleYearEndWithdrawalChange(idx, 'concept', e.target.value)}
                              placeholder="Ej: Retiro Anual Societario / Socio..."
                              className="w-full bg-[#161c28] disabled:bg-transparent border border-[#27324a] disabled:border-transparent focus:border-amber-400 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="date"
                              disabled={isReadOnly}
                              value={w.date || ''}
                              onChange={(e) => handleYearEndWithdrawalChange(idx, 'date', e.target.value)}
                              className="w-full bg-[#161c28] disabled:bg-transparent border border-[#27324a] disabled:border-transparent focus:border-amber-400 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="relative">
                              <span className="absolute left-2.5 top-1.5 text-amber-400/70 text-xs font-mono">$</span>
                              <input
                                type="number"
                                min="0"
                                step="1000"
                                disabled={isReadOnly}
                                value={w.amount}
                                onChange={(e) => handleYearEndWithdrawalChange(idx, 'amount', e.target.value)}
                                className="w-full bg-[#161c28] disabled:bg-transparent border border-amber-700/50 disabled:border-transparent focus:border-amber-400 rounded-lg pl-6 pr-2.5 py-1.5 text-xs text-amber-300 text-right font-mono font-bold focus:outline-none"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() =>
                                handleYearEndWithdrawalChange(idx, 'status', w.status === 'PAGADO' ? 'PENDIENTE' : 'PAGADO')
                              }
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-transform active:scale-95 ${
                                w.status === 'PAGADO'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-600'
                                  : 'bg-amber-950 text-amber-300 border border-amber-700'
                              }`}
                            >
                              {w.status === 'PAGADO' ? 'PAGADO' : 'PENDIENTE'}
                            </button>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={w.notes || ''}
                              onChange={(e) => handleYearEndWithdrawalChange(idx, 'notes', e.target.value)}
                              placeholder="Observaciones opcionales..."
                              className="w-full bg-[#161c28] disabled:bg-transparent border border-[#27324a] disabled:border-transparent focus:border-amber-400 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
                            />
                          </td>
                          {!isReadOnly && (
                            <td className="py-2 px-2 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleManualSaveToCloud(
                                      `Gerencia General guardó el Retiro de Fin de Año "${w.concept || 'Societario'}"`
                                    )
                                  }
                                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-600/60 font-bold text-[10px] transition-all cursor-pointer active:scale-95"
                                  title="Guardar este retiro en la nube"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>Guardar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteYearEndWithdrawal(idx)}
                                  className="p-1.5 rounded text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                                  title="Eliminar retiro"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                  {yearEndWithdrawalsList.length > 0 && (
                    <tfoot>
                      <tr className="bg-[#151a26] border-t-2 border-amber-600/40 font-mono font-bold text-xs">
                        <td colSpan={3} className="py-2.5 px-3 text-amber-200 uppercase font-sans">
                          TOTAL RETIRO DE FIN DE AÑO ({yearEndWithdrawalsList.length})
                        </td>
                        <td className="py-2.5 px-3 text-right text-amber-300 text-sm">
                          - {formatCurrencyARS(totalYearEndWithdrawals)}
                        </td>
                        <td colSpan={isReadOnly ? 2 : 3} className="py-2.5 px-3 text-[11px] font-sans text-slate-400">
                          {paidYearEndWithdrawalsCount} pagado(s) · {pendingYearEndWithdrawalsCount} pendiente(s)
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {!isReadOnly && (
                <div className="pt-2 border-t border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Al finalizar la carga del retiro anual, presiona <strong>Guardar Información en la Nube</strong> para asegurar el respaldo.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleManualSaveToCloud(`Gerencia General guardó los Retiros de Fin de Año (${currentPeriod})`)
                    }
                    disabled={saveStatus === 'saving'}
                    className="flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs border border-emerald-400/80 shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
                  >
                    {saveStatus === 'saving' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Guardando en la nube...</span>
                      </>
                    ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-white" />
                        <span>✓ Guardado en la Nube {lastSavedAt ? `(${lastSavedAt})` : ''}</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Guardar Información en la Nube</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CONFIRMACIÓN REINICIAR A CERO */}
      {/* ============================================================== */}
      {isResetConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div
            className="w-full max-w-md bg-[#121620] border border-amber-600/50 rounded-3xl p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto">
              <RotateCcw className="w-6 h-6 animate-spin-reverse" />
            </div>
            <h3 className="text-base font-bold text-white">
              ¿Reiniciar Planillas a Cero (0)?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Esta acción restablecerá a <strong>$0</strong> todos los montos de facturación, sueldos, anticipos, gastos fijos y bancarios para el período <strong>{currentPeriod}</strong>, permitiendo comenzar la carga financiera completamente en blanco.
            </p>
            <p className="text-[11px] text-slate-400">
              Se conservarán los nombres de los clientes y la nómina de colaboradores para que puedas ingresar los números directamente.
            </p>

            <div className="pt-2 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setIsResetConfirmModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-[#1e2538] hover:bg-[#28324a] text-slate-300 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmResetToZero}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shadow transition-all cursor-pointer"
              >
                Sí, Reiniciar a Cero
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: COPIAR TABLAS EN TEXTO PLANO (EXCEL) */}
      {/* ============================================================== */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div
            className="w-full max-w-3xl bg-[#111520] border border-[#2b3752] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-gradient-to-r from-[#171d2b] to-[#121622] border-b border-[#252f44] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Tablas de Excel en Texto Plano (Listo para Copiar)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Formato de columnas estructuradas para pegar directamente en Excel o Google Sheets.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCopyModal(false)}
                className="px-3 py-1.5 rounded-xl bg-[#202738] hover:bg-[#2a3449] text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300 font-semibold">
                  Vista previa de las planillas generadas:
                </span>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(plainTextPreview);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow transition-all active:scale-95"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? '¡Copiado con éxito!' : 'Copiar Texto al Portapapeles'}</span>
                </button>
              </div>

              <pre className="p-4 rounded-2xl bg-[#090c12] border border-[#1e2538] text-emerald-300 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[500px]">
                {plainTextPreview}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CARGAR ANTICIPO A EMPLEADO */}
      {/* ============================================================== */}
      {isAdvanceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div
            className="w-full max-w-md bg-[#121620] border border-[#2b3752] rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-[#171d2c] border-b border-[#252f44] flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-amber-400" />
                <span>Cargar Anticipo a Personal</span>
              </h3>
              <button
                onClick={() => setIsAdvanceModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleSaveAdvanceModal} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1.5">Colaborador / Empleado:</label>
                <select
                  value={targetEmployee || sheetsData.salaries[0]?.fullName}
                  onChange={(e) => setTargetEmployee(e.target.value)}
                  className="w-full px-3 py-2 bg-[#171c26] border border-[#2c3850] rounded-xl text-white font-semibold cursor-pointer"
                >
                  {sheetsData.salaries.map((s) => (
                    <option key={s.id} value={s.fullName}>
                      {s.fullName} ({s.objectiveOrRole})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1.5">Monto de Anticipo ($ ARS):</label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={advanceAmountInput}
                  onChange={(e) => setAdvanceAmountInput(e.target.value)}
                  placeholder="ej: 50000"
                  className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-white font-mono text-sm font-bold focus:outline-none focus:border-amber-500"
                  required
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  El monto ingresado se actualizará inmediatamente en la planilla de Sueldos y descontará automáticamente del neto a cobrar.
                </span>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdvanceModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold shadow transition-all cursor-pointer"
                >
                  Guardar Anticipo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: REGISTRAR NUEVO COLABORADOR (AUTO-SORT A-Z) */}
      {/* ============================================================== */}
      {isAddCollaboratorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div
            className="w-full max-w-lg bg-[#121620] border border-[#2b3752] rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-[#171d2c] border-b border-[#252f44] flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-amber-400" />
                <span>Registrar Nuevo Colaborador</span>
              </h3>
              <button
                onClick={() => setIsAddCollaboratorModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                ✕ Cancelar
              </button>
            </div>

            <form onSubmit={handleConfirmAddCollaborator} className="p-5 space-y-4 text-xs">
              <p className="text-slate-300 leading-relaxed">
                Al registrar al colaborador, el sistema lo <strong>ordenará automáticamente por abecedario (A-Z)</strong> dentro de la nómina y computará su costo directo sobre el cliente asignado para la rentabilidad real.
              </p>

              <div>
                <label className="block text-slate-300 font-bold mb-1.5">
                  Apellido y Nombre:
                </label>
                <input
                  type="text"
                  value={newCollabName}
                  onChange={(e) => setNewCollabName(e.target.value)}
                  placeholder="ej: Gomez, Martin o Alvarez, Lucas"
                  className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-white text-sm font-semibold focus:outline-none focus:border-amber-500"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1.5">
                  Servicio / Cliente Asignado:
                </label>
                <select
                  value={newCollabClientId}
                  onChange={(e) => setNewCollabClientId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-amber-300 font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  <option value="general" className="bg-[#121620] text-slate-300">
                    🏛️ Supervisión / Base General (Costo indirecto)
                  </option>
                  {sheetsData.clientBilling.map((cl) => (
                    <option key={cl.id} value={cl.id} className="bg-[#121620] text-white">
                      🏢 {cl.clientName}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  El sueldo neto de este colaborador se imputará automáticamente como costo directo al cliente seleccionado.
                </span>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1.5">
                  Objetivo / Función Operativa:
                </label>
                <input
                  type="text"
                  value={newCollabRole}
                  onChange={(e) => setNewCollabRole(e.target.value)}
                  placeholder="ej: Vigilador General - Puesto Nocturno"
                  className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sky-300 font-bold mb-1.5">
                    Recibo ($ en blanco):
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={newCollabRecibo}
                    onChange={(e) => setNewCollabRecibo(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-sky-200 font-mono text-sm font-bold focus:outline-none focus:border-sky-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-purple-300 font-bold mb-1.5">
                    X ($ fuera de bono):
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={newCollabExtra}
                    onChange={(e) => setNewCollabExtra(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-purple-200 font-mono text-sm font-bold focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1.5">Estado de Pago Inicial:</label>
                <select
                  value={newCollabStatus}
                  onChange={(e) => setNewCollabStatus(e.target.value as 'PENDIENTE' | 'PAGO')}
                  className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-white text-xs font-semibold focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  <option value="PENDIENTE" className="bg-[#121620]">⏳ PENDIENTE</option>
                  <option value="PAGO" className="bg-[#121620]">✅ PAGO</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddCollaboratorModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#BE2629] hover:bg-[#a52023] text-white font-bold text-xs shadow-lg transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Guardar y Ordenar A-Z</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: INICIAR NUEVO MES */}
      {/* ============================================================== */}
      {isNewMonthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div
            className="w-full max-w-md bg-[#121620] border border-[#2b3752] rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-[#171d2c] border-b border-[#252f44] flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-blue-400" />
                <span>Iniciar Nuevo Mes</span>
              </h3>
              <button
                onClick={() => setIsNewMonthModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleStartNewMonthSubmit} className="p-5 space-y-4 text-xs">
              <p className="text-slate-300 leading-relaxed">
                Esta acción cerrará el mes actual (<strong>{currentPeriod}</strong>) y creará una nueva planilla en blanco para el período seleccionado, conservando los rubros de gastos fijos y la nómina de colaboradores.
              </p>

              <div>
                <label className="block text-slate-300 font-bold mb-1.5">Nuevo Período (AAAA-MM):</label>
                <input
                  type="text"
                  value={nextPeriodInput}
                  onChange={(e) => setNextPeriodInput(e.target.value)}
                  placeholder="ej: 2026-11"
                  className="w-full px-3.5 py-2.5 bg-[#171c26] border border-[#2c3850] rounded-xl text-white font-mono text-sm font-bold focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewMonthModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow transition-all cursor-pointer"
                >
                  Iniciar Mes en Blanco
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
