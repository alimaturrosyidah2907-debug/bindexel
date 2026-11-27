import React, {useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CreditCard,
  Edit3,
  Filter,
  PieChart,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {FinanceBudget, FinanceTransaction} from '../types/pixelbind';
import {
  FINANCE_EXPENSE_CATEGORIES,
  FINANCE_INCOME_CATEGORIES,
  FINANCE_WALLETS,
} from '../data/spiritualData';
import {computeFinanceSummary, toDateKey} from '../utils/analytics';

interface FinanceHubProps {
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  todayKey: string;
  onChangeTransactions: (next: FinanceTransaction[]) => void;
  onChangeBudgets: (next: FinanceBudget[]) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
}

const EXPENSE_BAR_COLORS = [
  '#2563EB',
  '#0EA5E9',
  '#0284C7',
  '#6366F1',
  '#14B8A6',
  '#F59E0B',
  '#EC4899',
  '#64748B',
];

function formatRp(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = `Rp ${abs.toLocaleString('id-ID')}`;
  return amount < 0 ? `-${formatted}` : formatted;
}

export const FinanceHub: React.FC<FinanceHubProps> = ({
  transactions,
  budgets,
  todayKey,
  onChangeTransactions,
  onChangeBudgets,
  onSoftDeleteToast,
}) => {
  const currentMonthKey = todayKey.slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterWallet, setFilterWallet] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Transaction Form State (Create & Edit)
  const [showTxForm, setShowTxForm] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState(FINANCE_EXPENSE_CATEGORIES[0]);
  const [txWallet, setTxWallet] = useState(FINANCE_WALLETS[0]);
  const [txDate, setTxDate] = useState(todayKey);
  const [txNote, setTxNote] = useState('');
  const [formError, setFormError] = useState('');

  // Budget Form State (Create & Edit)
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetCategory, setBudgetCategory] = useState(FINANCE_EXPENSE_CATEGORIES[0]);
  const [budgetLimit, setBudgetLimit] = useState('');

  const activeTransactions = useMemo(
    () =>
      transactions
        .filter((t) => !t.deletedAt)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAtMs - a.createdAtMs),
    [transactions]
  );

  const summary = useMemo(
    () => computeFinanceSummary(activeTransactions, selectedMonth),
    [activeTransactions, selectedMonth]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTransactions.filter((t) => {
      if (selectedMonth && !t.date.startsWith(selectedMonth)) return false;
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (filterCategory !== 'all' && t.category !== filterCategory) return false;
      if (filterWallet !== 'all' && t.wallet !== filterWallet) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.category.toLowerCase().includes(q) &&
        !(t.note || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeTransactions, selectedMonth, filterType, filterCategory, filterWallet, searchQuery]);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.monthKey === selectedMonth),
    [budgets, selectedMonth]
  );

  const openNewTxForm = (defaultType: 'income' | 'expense' = 'expense') => {
    setEditingTxId(null);
    setTxType(defaultType);
    setTxTitle('');
    setTxAmount('');
    setTxCategory(
      defaultType === 'income' ? FINANCE_INCOME_CATEGORIES[0] : FINANCE_EXPENSE_CATEGORIES[0]
    );
    setTxWallet(FINANCE_WALLETS[0]);
    setTxDate(todayKey || toDateKey());
    setTxNote('');
    setFormError('');
    setShowTxForm(true);
  };

  const openEditTxForm = (tx: FinanceTransaction) => {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxTitle(tx.title);
    setTxAmount(String(tx.amount));
    setTxCategory(tx.category);
    setTxWallet(tx.wallet);
    setTxDate(tx.date);
    setTxNote(tx.note || '');
    setFormError('');
    setShowTxForm(true);
  };

  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = txTitle.trim();
    const numericAmount = Number(txAmount.replace(/[^0-9.]/g, ''));
    if (!cleanTitle) {
      setFormError('Judul transaksi wajib diisi.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Nominal harus lebih besar dari Rp 0.');
      return;
    }
    if (!txDate) {
      setFormError('Tanggal wajib dipilih.');
      return;
    }

    if (editingTxId) {
      onChangeTransactions(
        transactions.map((t) =>
          t.id === editingTxId
            ? {
                ...t,
                type: txType,
                title: cleanTitle,
                amount: Math.round(numericAmount),
                category: txCategory,
                wallet: txWallet,
                date: txDate,
                note: txNote.trim() || undefined,
              }
            : t
        )
      );
    } else {
      const nextItem: FinanceTransaction = {
        id: `fin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: txType,
        title: cleanTitle,
        amount: Math.round(numericAmount),
        category: txCategory,
        wallet: txWallet,
        date: txDate,
        note: txNote.trim() || undefined,
        createdAtMs: Date.now(),
      };
      onChangeTransactions([nextItem, ...transactions]);
    }
    setShowTxForm(false);
    setEditingTxId(null);
  };

  const handleDeleteTransaction = (tx: FinanceTransaction) => {
    const prev = transactions;
    onChangeTransactions(
      transactions.map((t) =>
        t.id === tx.id ? {...t, deletedAt: new Date().toISOString()} : t
      )
    );
    onSoftDeleteToast(`Transaksi "${tx.title}" dihapus`, () => onChangeTransactions(prev));
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(budgetLimit.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(num) || num <= 0) return;

    if (editingBudgetId) {
      onChangeBudgets(
        budgets.map((b) =>
          b.id === editingBudgetId
            ? {...b, category: budgetCategory, limitAmount: Math.round(num), monthKey: selectedMonth}
            : b
        )
      );
    } else {
      const existingSameCat = budgets.find(
        (b) => b.monthKey === selectedMonth && b.category === budgetCategory
      );
      if (existingSameCat) {
        onChangeBudgets(
          budgets.map((b) =>
            b.id === existingSameCat.id ? {...b, limitAmount: Math.round(num)} : b
          )
        );
      } else {
        onChangeBudgets([
          ...budgets,
          {
            id: `bdg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            category: budgetCategory,
            limitAmount: Math.round(num),
            monthKey: selectedMonth,
            createdAtMs: Date.now(),
          },
        ]);
      }
    }
    setShowBudgetForm(false);
    setEditingBudgetId(null);
    setBudgetLimit('');
  };

  const handleDeleteBudget = (budget: FinanceBudget) => {
    const prev = budgets;
    onChangeBudgets(budgets.filter((b) => b.id !== budget.id));
    onSoftDeleteToast(`Anggaran "${budget.category}" dihapus`, () => onChangeBudgets(prev));
  };

  // Daily 14-slot / month bar data for interactive cashflow SVG chart
  const dailyFlow = useMemo(() => {
    const map: Record<string, {income: number; expense: number}> = {};
    for (const tx of activeTransactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      if (!map[tx.date]) map[tx.date] = {income: 0, expense: 0};
      if (tx.type === 'income') map[tx.date].income += tx.amount;
      else map[tx.date].expense += tx.amount;
    }
    const entries = Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12);
    const maxVal = Math.max(
      10000,
      ...entries.flatMap(([, v]) => [v.income, v.expense])
    );
    return {entries, maxVal};
  }, [activeTransactions, selectedMonth]);

  const categoryFilterOptions = useMemo(
    () => Array.from(new Set([...FINANCE_INCOME_CATEGORIES, ...FINANCE_EXPENSE_CATEGORIES])),
    []
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-sky-400">
            <Wallet className="w-4 h-4" /> Manajemen Keuangan Pribadi
          </span>
          <h2 className="text-xl sm:text-2xl font-bold mt-1">
            Pemasukan, Pengeluaran & Anggaran Bulanan
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Catat arus kas harian per dompet, pantau batas anggaran kategori, dan analisis pola belanja Anda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2">
            <Calendar className="w-4 h-4 text-blue-500" />
            <input
              type="month"
              aria-label="Pilih Bulan Keuangan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || currentMonthKey)}
              className="bg-transparent text-xs sm:text-sm font-semibold focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => openNewTxForm('income')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer transition"
          >
            <ArrowDownLeft className="w-4 h-4" /> Pemasukan
          </button>
          <button
            type="button"
            onClick={() => openNewTxForm('expense')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold text-white shadow-sm cursor-pointer transition"
            style={{backgroundColor: 'var(--primary)'}}
          >
            <Plus className="w-4 h-4" /> Pengeluaran
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Pemasukan ({selectedMonth})</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2 boss-blur-target">
            {formatRp(summary.monthlyIncome)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {summary.incomeByCategory[0]
              ? `Sumber utama: ${summary.incomeByCategory[0].category}`
              : 'Belum ada pemasukan bulan ini'}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Pengeluaran ({selectedMonth})</span>
            <ArrowUpRight className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400 mt-2 boss-blur-target">
            {formatRp(summary.monthlyExpense)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {summary.expenseByCategory[0]
              ? `Terbesar: ${summary.expenseByCategory[0].category}`
              : 'Belum ada pengeluaran bulan ini'}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Arus Kas Bersih</span>
            <TrendingUp className="w-4 h-4 text-blue-500" />
          </div>
          <p
            className={`text-xl sm:text-2xl font-bold mt-2 boss-blur-target ${
              summary.monthlyNet >= 0
                ? 'text-blue-600 dark:text-sky-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatRp(summary.monthlyNet)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Rasio simpanan bulan ini: {summary.savingsRatePct}%
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Saldo Kumulatif Dompet</span>
            <CreditCard className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold mt-2 boss-blur-target">
            {formatRp(summary.allTimeBalance)}
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {FINANCE_WALLETS.map((w) => (
              <span
                key={w}
                className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium boss-blur-target"
              >
                {w}: {formatRp(summary.walletBalances[w] || 0)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Add / Edit Transaction Modal/Drawer Inline */}
      {showTxForm && (
        <form
          onSubmit={handleSaveTransaction}
          className="glass-card rounded-3xl p-5 border-2 border-blue-200 dark:border-blue-800 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base">
              {editingTxId ? 'Edit Transaksi Keuangan' : 'Catat Transaksi Baru'}
            </h3>
            <button
              type="button"
              onClick={() => setShowTxForm(false)}
              className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setTxType('expense');
                setTxCategory(FINANCE_EXPENSE_CATEGORIES[0]);
              }}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
                txType === 'expense'
                  ? 'bg-rose-500 text-white border-rose-500'
                  : 'bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType('income');
                setTxCategory(FINANCE_INCOME_CATEGORIES[0]);
              }}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
                txType === 'income'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              Pemasukan
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Judul Transaksi
              </label>
              <input
                type="text"
                value={txTitle}
                onChange={(e) => setTxTitle(e.target.value)}
                placeholder={txType === 'income' ? 'Misal: Gaji Bulanan' : 'Misal: Makan Siang'}
                className="w-full rounded-xl px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80"
                maxLength={120}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Nominal (Rp)
              </label>
              <input
                type="number"
                min={1}
                step={100}
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="50000"
                className="w-full rounded-xl px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Tanggal
              </label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Kategori
              </label>
              <select
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80"
              >
                {(txType === 'income'
                  ? FINANCE_INCOME_CATEGORIES
                  : FINANCE_EXPENSE_CATEGORIES
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Dompet / Sumber Dana
              </label>
              <select
                value={txWallet}
                onChange={(e) => setTxWallet(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80"
              >
                {FINANCE_WALLETS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                placeholder="Keterangan tambahan..."
                maxLength={250}
                className="w-full rounded-xl px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80"
              />
            </div>
          </div>

          {formError && <p className="text-xs font-semibold text-rose-500">{formError}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTxForm(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
              style={{backgroundColor: 'var(--primary)'}}
            >
              {editingTxId ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      )}

      {/* Charts + Budget Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cashflow SVG Chart */}
        <div className="glass-card rounded-3xl p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-500" />
                Grafik Arus Kas Harian ({selectedMonth})
              </h3>
              <p className="text-xs text-slate-500">
                Perbandingan pemasukan (hijau) vs pengeluaran (merah muda) per tanggal aktif
              </p>
            </div>
          </div>

          {dailyFlow.entries.length === 0 ? (
            <div className="h-44 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
              Belum ada transaksi pada bulan {selectedMonth} untuk ditampilkan di grafik.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(420, dailyFlow.entries.length * 46)} 180`}
                className="w-full h-44"
                role="img"
                aria-label="Grafik Arus Kas Harian"
              >
                <line x1="16" y1="145" x2={Math.max(404, dailyFlow.entries.length * 46 - 12)} y2="145" stroke="currentColor" strokeOpacity="0.15" />
                {dailyFlow.entries.map(([dateKey, vals], idx) => {
                  const xBase = 24 + idx * 44;
                  const incH = Math.round((vals.income / dailyFlow.maxVal) * 116);
                  const expH = Math.round((vals.expense / dailyFlow.maxVal) * 116);
                  return (
                    <g key={dateKey}>
                      <rect
                        x={xBase}
                        y={145 - incH}
                        width="13"
                        height={Math.max(2, incH)}
                        rx="4"
                        fill="#10B981"
                      >
                        <title>{`${dateKey} Pemasukan: ${formatRp(vals.income)}`}</title>
                      </rect>
                      <rect
                        x={xBase + 16}
                        y={145 - expH}
                        width="13"
                        height={Math.max(2, expH)}
                        rx="4"
                        fill="#F43F5E"
                      >
                        <title>{`${dateKey} Pengeluaran: ${formatRp(vals.expense)}`}</title>
                      </rect>
                      <text
                        x={xBase + 14}
                        y="164"
                        textAnchor="middle"
                        fontSize="10"
                        fill="currentColor"
                        opacity="0.65"
                      >
                        {dateKey.slice(8, 10)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Category Breakdown */}
          {summary.expenseByCategory.length > 0 && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
              <p className="text-xs font-bold flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <PieChart className="w-3.5 h-3.5 text-blue-500" /> Distribusi Pengeluaran per Kategori
              </p>
              <div className="space-y-2">
                {summary.expenseByCategory.slice(0, 6).map((cat, idx) => {
                  const pct =
                    summary.monthlyExpense > 0
                      ? Math.round((cat.total / summary.monthlyExpense) * 100)
                      : 0;
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{cat.category}</span>
                        <span className="font-semibold boss-blur-target">
                          {formatRp(cat.total)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: EXPENSE_BAR_COLORS[idx % EXPENSE_BAR_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Monthly Category Budgets CRUD */}
        <div className="glass-card rounded-3xl p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base">Batas Anggaran Kategori</h3>
              <p className="text-xs text-slate-500">Pantau agar belanja tidak melebihi rencana</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingBudgetId(null);
                setBudgetCategory(FINANCE_EXPENSE_CATEGORIES[0]);
                setBudgetLimit('');
                setShowBudgetForm((v) => !v);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
              style={{backgroundColor: 'var(--primary)'}}
            >
              + Atur Batas
            </button>
          </div>

          {showBudgetForm && (
            <form
              onSubmit={handleSaveBudget}
              className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-slate-900/70 border border-blue-200 dark:border-slate-700 space-y-2.5"
            >
              <select
                value={budgetCategory}
                onChange={(e) => setBudgetCategory(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {FINANCE_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1000}
                step={5000}
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                placeholder="Batas Maksimal (Rp)"
                className="w-full rounded-xl px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBudgetForm(false)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-slate-200 dark:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 cursor-pointer"
                >
                  {editingBudgetId ? 'Perbarui' : 'Simpan'}
                </button>
              </div>
            </form>
          )}

          {monthBudgets.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
              Belum ada target batas anggaran untuk bulan {selectedMonth}. Klik "+ Atur Batas" untuk menambahkannya.
            </div>
          ) : (
            <div className="space-y-3">
              {monthBudgets.map((b) => {
                const spent =
                  summary.expenseByCategory.find((x) => x.category === b.category)?.total || 0;
                const pct = Math.min(100, Math.round((spent / b.limitAmount) * 100));
                const over = spent > b.limitAmount;
                return (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-2xl bg-white/70 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold">{b.category}</p>
                        <p className="text-[11px] text-slate-500 boss-blur-target">
                          {formatRp(spent)} / {formatRp(b.limitAmount)} ({pct}%)
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBudgetId(b.id);
                            setBudgetCategory(b.category);
                            setBudgetLimit(String(b.limitAmount));
                            setShowBudgetForm(true);
                          }}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                          title="Edit anggaran"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBudget(b)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                          title="Hapus anggaran"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          over ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-blue-600'
                        }`}
                        style={{width: `${pct}%`}}
                      />
                    </div>
                    {over && (
                      <p className="text-[10px] font-semibold text-rose-500">
                        Melebihi anggaran sebesar {formatRp(spent - b.limitAmount)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Transaction History + Filters + CRUD */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="font-bold text-base">Daftar Transaksi ({filteredTransactions.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari transaksi..."
                className="pl-8 pr-3 py-1.5 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70"
              />
            </div>
            <div className="flex items-center gap-1 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as 'all' | 'income' | 'expense')}
                className="rounded-xl px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70"
              >
                <option value="all">Semua Tipe</option>
                <option value="income">Pemasukan</option>
                <option value="expense">Pengeluaran</option>
              </select>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="rounded-xl px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70"
              >
                <option value="all">Semua Kategori</option>
                {categoryFilterOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={filterWallet}
                onChange={(e) => setFilterWallet(e.target.value)}
                className="rounded-xl px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70"
              >
                <option value="all">Semua Dompet</option>
                {FINANCE_WALLETS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
            Belum ada catatan transaksi yang sesuai filter. Klik tombol Pemasukan atau Pengeluaran di atas untuk memulai.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
            {filteredTransactions.map((tx) => (
              <div
                key={tx.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      tx.type === 'income'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600'
                        : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold">{tx.title}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                      <span>{tx.date}</span>
                      <span>·</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-medium">
                        {tx.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-sky-300 font-medium">
                        {tx.wallet}
                      </span>
                      {tx.note && <span className="italic">— {tx.note}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0">
                  <span
                    className={`text-sm font-bold boss-blur-target ${
                      tx.type === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'} {formatRp(tx.amount)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditTxForm(tx)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                      title="Edit transaksi"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTransaction(tx)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                      title="Hapus transaksi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
