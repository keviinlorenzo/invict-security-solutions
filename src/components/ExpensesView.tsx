import React from 'react';
import { Expense, UserPersona } from '../types';
import { ArrowRight, FileSpreadsheet, Lock } from 'lucide-react';
import { ManagerialFinancialSheets } from './ManagerialFinancialSheets';

interface ExpensesViewProps {
  expenses?: Expense[];
  onOpenNewExpenseModal?: () => void;
  onUpdatePaymentStatus?: (id: string, status: 'Pagado' | 'Pendiente' | 'En Revisión') => void;
  onUpdateExpense?: (updatedExpense: Expense) => void;
  onDeleteExpense?: (id: string) => void;
  onBatchUpdateExpenses?: (newExpenses: Expense[]) => void;
  onAddExpense?: (newExpData: Omit<Expense, 'id'>) => void;
  currentPersona?: UserPersona;
  onNavigateToDashboard?: () => void;
  currentPeriod?: string;
  onPeriodChange?: (period: string) => void;
  onNotify?: (msg: string) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  currentPersona,
  onNavigateToDashboard,
  currentPeriod = '2026-12',
  onPeriodChange,
  onNotify,
}) => {
  const isGerencia = Boolean(
    currentPersona && (currentPersona.department === 'GERENCIA' || currentPersona.profileType === 'GERENTE')
  );
  const isSubGerencia = Boolean(
    currentPersona && (currentPersona.department === 'SUB_GERENCIA' || currentPersona.profileType === 'SUB_GERENTE')
  );
  const isExecutive = isGerencia || isSubGerencia;

  if (!isExecutive) {
    return (
      <div className="p-8 rounded-2xl bg-[#121620] border border-[#22293b] text-center space-y-3 max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-amber-950/60 border border-amber-700/60 text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-white">Acceso Exclusivo de Gerencia</h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          Las <strong>Planillas Gerenciales</strong> (Clientes, Sueldos Personal, Gastos Fijos, Gastos Bancarios, Rentabilidad y Resumen General) son de acceso exclusivo para Dirección General y Sub Gerencia.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* C-Level Header Banner */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-red-950/40 via-[#181a26] to-red-950/40 border border-[#BE2629]/50 shadow flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
              isSubGerencia
                ? 'bg-rose-950/80 text-rose-300 border border-rose-700/80'
                : 'bg-[#BE2629]/20 text-[#BE2629] border border-[#BE2629]/40'
            }`}
          >
            {isSubGerencia ? '[Rol: Sub Gerencia / Vicepresidencia]' : '[Rol: Gerencia General]'}
          </span>
          <div className="flex flex-col">
            <span className="text-xs text-white font-bold flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              Planillas Gerenciales Interactivas (Excel) — Clientes, Sueldos, Gastos Fijos & Bancos
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              {isSubGerencia
                ? 'Acceso C-Level en Modo Solo Lectura (Sub Gerencia) · Fórmulas de IVA, extractos y rentabilidad'
                : 'Acceso exclusivo C-Level · Fórmulas de IVA, retenciones, aguinaldo (SAC), extractos bancarios y rentabilidad'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onNavigateToDashboard && (
            <button
              onClick={onNavigateToDashboard}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#BE2629] hover:bg-[#a52023] text-white text-xs font-bold transition-all shadow cursor-pointer active:scale-95"
            >
              <span>Ver Métricas en Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Planillas Gerenciales */}
      <ManagerialFinancialSheets
        currentPeriod={currentPeriod}
        onPeriodChange={onPeriodChange}
        onNotify={onNotify}
        isReadOnly={isSubGerencia}
      />
    </div>
  );
};
