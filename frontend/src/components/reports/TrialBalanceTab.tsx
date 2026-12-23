'use client';

import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import * as XLSX from 'xlsx';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import AnimatedSelect from '@/components/ui/AnimatedSelect';
import { Search, RefreshCw, CheckCircle2, AlertTriangle, Scale, X, Layers, Upload, FileSpreadsheet, Loader2, ExternalLink, ChevronDown, Check, Edit3 } from 'lucide-react';

const ACCOUNT_TYPES = ['Asset', 'Liabilities', 'Equity', 'Revenue', 'Expense'] as const;

function AnimatedTypeBadgeDropdown({
  value,
  isUpdating,
  onChange,
}: {
  value: string;
  isUpdating: boolean;
  onChange: (nextType: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePos = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    setCoords({ top: rect.bottom + 4, left: rect.left });
  };

  useEffect(() => {
    if (!open) {
      setMenuVisible(false);
      return;
    }
    updatePos();
    const raf = requestAnimationFrame(() => setMenuVisible(true));
    const handleScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setMenuVisible(false);
      setOpen(false);
    };
    const handleResize = () => updatePos();
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current &&
        !btnRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setMenuVisible(false);
        setTimeout(() => setOpen(false), 140);
      }
    };
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  return (
    <div
      className="relative inline-block"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={btnRef}
        type="button"
        disabled={isUpdating}
        onClick={(e) => {
          e.stopPropagation();
          if (open) {
            setMenuVisible(false);
            setTimeout(() => setOpen(false), 140);
          } else {
            updatePos();
            setOpen(true);
          }
        }}
        title="Click to change account Type"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 dark:bg-surface-container text-neutral-700 dark:text-neutral-300 border border-transparent hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300 transition-all cursor-pointer disabled:opacity-50"
      >
        {isUpdating ? (
          <Loader2 className="w-2.5 h-2.5 animate-spin" />
        ) : (
          <span>{value}</span>
        )}
        <ChevronDown
          className={`w-2.5 h-2.5 opacity-60 transition-transform duration-150 ${
            open && menuVisible ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{ position: 'fixed', top: coords.top, left: coords.left }}
            className={`z-[10000] min-w-[132px] origin-top rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 shadow-xl py-1 transition-all duration-150 ease-out ${
              menuVisible
                ? 'opacity-100 scale-100 translate-y-0'
                : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
            }`}
          >
            {ACCOUNT_TYPES.map((t) => {
              const isSelected = t.toLowerCase() === String(value || '').toLowerCase();
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setMenuVisible(false);
                    setTimeout(() => setOpen(false), 140);
                    if (!isSelected) onChange(t);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[11px] font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  <span>{t}</span>
                  {isSelected && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}

interface TrialBalanceRow {
  account_name: string;
  account_type: string;
  debit_total: number;
  credit_total: number;
  trial_debit: number;
  trial_credit: number;
}

interface TAccountPosting {
  entry_id?: string;
  member_id?: string | number;
  date: string;
  jev_no: string;
  payee?: string;
  description: string;
  amount: number;
  source_type: string;
}

interface TAccount {
  account_name: string;
  account_type: string;
  normal: 'debit' | 'credit';
  opening_balance: number;
  debit_total: number;
  credit_total: number;
  ending_balance: number;
  debits: TAccountPosting[];
  credits: TAccountPosting[];
}

interface ImportedTbRow {
  account_code: string;
  account_name: string;
  account_type: 'Asset' | 'Liabilities' | 'Equity' | 'Revenue' | 'Expense';
  normal_balance: 'debit' | 'credit';
  opening_balance: number;
}

const parseMoney = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = String(val ?? '').trim();
  if (!s || s === '-' || s === '—') return 0;
  const isParenNeg = s.startsWith('(') && s.endsWith(')');
  const cleaned = s.replace(/[₱$,\s()]/g, '');
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n)) return 0;
  return isParenNeg ? -Math.abs(n) : n;
};

const inferTypeFromCodeOrSection = (
  code: string,
  title: string,
  activeSection: ImportedTbRow['account_type']
): ImportedTbRow['account_type'] => {
  const c = code.trim();
  const t = title.toLowerCase();
  if (/^1/.test(c)) return 'Asset';
  if (/^2/.test(c)) return 'Liabilities';
  if (/^3/.test(c)) return 'Equity';
  if (/^4/.test(c)) return 'Revenue';
  if (/^[56789]/.test(c)) return 'Expense';
  if (/cash|bank|receivable|inventory|supplies|prepaid|equipment|furniture|deposit|federation|revolving|petty|depreciation/.test(t)) return 'Asset';
  if (/payable|accrued|due to|unearned|premium|dividend|non-current liab/.test(t)) return 'Liabilities';
  if (/share|capital|surplus|reserve|cetf|optional fund|community dev|donation|grant|equity/.test(t)) return 'Equity';
  if (/interest income|revenue|sales|service fee|fines|membership fee|income/.test(t)) return 'Revenue';
  if (/expense|salary|wages|allowance|utilities|rent|repairs|stationery|depreciation expense/.test(t)) return 'Expense';
  return activeSection;
};

const fmt = (n: number) =>
  `₱${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const MONTHS = [
  { value: '', label: 'All Months' },
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export default function TrialBalanceTab({
  initialYear = 2026,
  mode = 'trial_balance',
}: {
  initialYear?: number;
  mode?: 'general_ledger' | 'trial_balance';
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tAccountParam = searchParams?.get('tAccount') || '';
  const monthParam = searchParams?.get('month') || '';
  const restoredTAccountRef = useRef<string | null>(null);
  const isGlMode = mode === 'general_ledger';
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(monthParam);
  const [typeFilter, setTypeFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState<TrialBalanceRow[]>([]);
  const [tAccountsByKey, setTAccountsByKey] = useState<Record<string, TAccount>>({});
  const [selectedTAccount, setSelectedTAccount] = useState<TAccount | null>(null);
  const [tAccountSearch, setTAccountSearch] = useState('');
  const [totals, setTotals] = useState({ total_debit: 0, total_credit: 0, variance: 0, is_balanced: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Import Trial Balance modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importTargetYear, setImportTargetYear] = useState<number>(2026);
  const [importSourceLabel, setImportSourceLabel] = useState('Imported 2025 Ending Trial Balance');
  const [importReplaceExisting, setImportReplaceExisting] = useState(true);
  const [importRows, setImportRows] = useState<ImportedTbRow[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [updatingTypeAccount, setUpdatingTypeAccount] = useState<string | null>(null);
  const [pendingTypeChange, setPendingTypeChange] = useState<{
    accountName: string;
    currentType: string;
    nextType: string;
  } | null>(null);
  const [editingOpeningAccount, setEditingOpeningAccount] = useState<{
    account_name: string;
    account_type: string;
    normal_balance: 'debit' | 'credit';
    opening_balance: string;
  } | null>(null);
  const [savingOpeningBalance, setSavingOpeningBalance] = useState(false);
  const [openingBalanceError, setOpeningBalanceError] = useState<string | null>(null);

  const handleChangeAccountType = async (accountName: string, nextType: string) => {
    try {
      setUpdatingTypeAccount(accountName);
      setError(null);
      await api.patch('/reports/trial-balance/account-type', {
        account_name: accountName,
        account_type: nextType,
      });
      setPendingTypeChange(null);
      await loadTrialBalance();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || `Failed to update type for ${accountName}.`);
    } finally {
      setUpdatingTypeAccount(null);
    }
  };

  const loadTrialBalance = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/reports/t-accounts', {
        params: {
          year,
          month: month || undefined,
          exact_month: month ? '1' : undefined,
        },
      });
      const accounts: TAccount[] = res.data.accounts || [];
      const tb = res.data.trial_balance || {};
      const map: Record<string, TAccount> = {};
      for (const acc of accounts) {
        map[`${acc.account_type}::${acc.account_name}`] = acc;
      }
      setTAccountsByKey(map);
      setSelectedTAccount((prev) => {
        if (!prev) return null;
        return map[`${prev.account_type}::${prev.account_name}`] || prev;
      });
      setRows(tb.rows || []);
      setTotals({
        total_debit: tb.total_debit || 0,
        total_credit: tb.total_credit || 0,
        variance: tb.variance || 0,
        is_balanced: tb.is_balanced ?? true,
      });
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to load General Ledger & Trial Balance.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadTrialBalance();
  }, [loadTrialBalance]);

  useEffect(() => {
    if (!tAccountParam || restoredTAccountRef.current === tAccountParam) return;
    const entries = Object.values(tAccountsByKey);
    if (entries.length === 0) return;
    const match = entries.find(
      (acc) => acc.account_name.toLowerCase() === tAccountParam.trim().toLowerCase()
    );
    if (match) {
      restoredTAccountRef.current = tAccountParam;
      setSelectedTAccount(match);
    }
  }, [tAccountParam, tAccountsByKey]);

  const handleInspectPosting = useCallback(
    (p: TAccountPosting) => {
      if (!selectedTAccount || p.source_type === 'opening') return;
      const baseParams = new URLSearchParams();
      baseParams.set('fromReport', 'general_ledger');
      baseParams.set('returnAccount', selectedTAccount.account_name);
      baseParams.set('year', String(year));
      if (month) baseParams.set('month', month);

      if (p.source_type === 'check_voucher') {
        const cvId = p.entry_id?.startsWith('cv-') ? p.entry_id.slice(3) : '';
        const voucherNo = (p.jev_no || '').replace(/^CV\s*#/i, '').trim();
        baseParams.set('tab', 'check_vouchers');
        if (cvId) baseParams.set('id', cvId);
        if (voucherNo) baseParams.set('voucher', voucherNo);
        router.push(`/dashboard/general-journal?${baseParams.toString()}`);
        return;
      }

      if (p.source_type === 'collection') {
        const orNo = (p.jev_no || '').replace(/^OR\s*#/i, '').trim();
        if (orNo) baseParams.set('search', orNo);
        router.push(`/dashboard/collection?${baseParams.toString()}`);
        return;
      }

      if (p.source_type === 'manual_jev') {
        baseParams.set('tab', 'journal');
        if (p.jev_no) baseParams.set('search', p.jev_no);
        router.push(`/dashboard/general-journal?${baseParams.toString()}`);
        return;
      }

      if (p.source_type === 'revolving_fund') {
        baseParams.set('tab', 'revolving_funds');
        router.push(`/dashboard/loans?${baseParams.toString()}`);
        return;
      }

      if (p.source_type === 'share_capital') {
        baseParams.set('tab', 'share_capital');
        if (p.member_id) baseParams.set('memberId', String(p.member_id));
        if (p.payee) baseParams.set('search', p.payee);
        router.push(`/dashboard/accounting?${baseParams.toString()}`);
        return;
      }

      baseParams.set('tab', 'journal');
      if (p.jev_no) baseParams.set('search', p.jev_no);
      router.push(`/dashboard/general-journal?${baseParams.toString()}`);
    },
    [selectedTAccount, year, month, router]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter !== 'All' && r.account_type !== typeFilter) return false;
      if (!q) return true;
      return r.account_name.toLowerCase().includes(q) || r.account_type.toLowerCase().includes(q);
    });
  }, [rows, typeFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, year, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  return (
    <div className="space-y-4">
      {/* Status Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl border border-outline-variant/60 bg-white dark:bg-surface-container-low">
          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            {isGlMode ? 'GL Accounts' : 'Trial Balance Debit'}
          </div>
          <div className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400 mt-1">
            {isGlMode ? filtered.length : fmt(totals.total_debit)}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-outline-variant/60 bg-white dark:bg-surface-container-low">
          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            {isGlMode ? 'Total Net Debit Balances' : 'Trial Balance Credit'}
          </div>
          <div className="text-2xl font-black font-mono text-sky-700 dark:text-sky-400 mt-1">
            {isGlMode ? fmt(totals.total_debit) : fmt(totals.total_credit)}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-outline-variant/60 bg-white dark:bg-surface-container-low flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              {isGlMode ? 'Ledger Balance' : 'Verification'}
            </div>
            <div className="mt-1.5">
              {totals.is_balanced ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Balanced
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" /> Variance: {fmt(totals.variance)}
                </span>
              )}
            </div>
          </div>
          <Scale className="w-7 h-7 text-neutral-300 dark:text-neutral-700" />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3 items-center justify-between p-4 rounded-2xl border border-outline-variant/60 bg-white dark:bg-surface-container-low">
        <div className="relative w-full lg:max-w-sm">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isGlMode ? 'Filter General Ledger accounts (click row for T-Account)...' : 'Filter Trial Balance accounts...'}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container text-xs text-on-surface dark:text-white outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['All', 'Asset', 'Liabilities', 'Equity', 'Revenue', 'Expense'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#064e3b] text-white'
                  : 'bg-neutral-100 dark:bg-surface-container text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              {t}
            </button>
          ))}

          <AnimatedSelect
            value={String(year)}
            onChange={(val) => {
              setYear(Number(val));
              setPage(1);
            }}
            className="min-w-[115px]"
            options={[2021, 2022, 2023, 2024, 2025, 2026, 2027].map((y) => ({ value: String(y), label: `Year ${y}` }))}
          />

          <AnimatedSelect
            value={month}
            onChange={(val) => {
              setMonth(val);
              setPage(1);
            }}
            className="min-w-[145px]"
            options={MONTHS}
          />

          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setIsImportModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-600/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-xs font-bold cursor-pointer transition-colors"
            title="Import 2025 Trial Balance Excel/CSV as opening balances"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Trial Balance</span>
          </button>

          <button
            type="button"
            onClick={loadTrialBalance}
            className="p-2 rounded-xl border border-outline-variant/60 hover:bg-neutral/5 text-neutral-600 dark:text-neutral-300 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {importBanner && (
        <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-between gap-2">
          <span>{importBanner}</span>
          <button type="button" onClick={() => setImportBanner(null)} className="p-1 hover:opacity-70 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Trial Balance Table */}
      <div className="rounded-2xl border border-outline-variant/60 bg-white dark:bg-surface-container-low">
        <div className="overflow-x-auto rounded-t-2xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
              <tr>
                <th className="p-3">Type</th>
                <th className="p-3">Account Title</th>
                {isGlMode ? (
                  <>
                    <th className="p-3 text-right">Total Debits</th>
                    <th className="p-3 text-right">Total Credits</th>
                    <th className="p-3 text-right">Ending Balance</th>
                  </>
                ) : (
                  <>
                    <th className="p-3 text-right">Debit Balance</th>
                    <th className="p-3 text-right">Credit Balance</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {loading ? (
                <tr><td colSpan={isGlMode ? 5 : 4} className="p-8 text-center text-neutral-500">Loading {isGlMode ? 'General Ledger' : 'Trial Balance'}...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={isGlMode ? 5 : 4} className="p-8 text-center text-neutral-500">No accounts found.</td></tr>
              ) : (
                paginated.map((r, i) => {
                  const tAcc = tAccountsByKey[`${r.account_type}::${r.account_name}`];
                  return (
                  <tr
                    key={`${r.account_type}-${r.account_name}-${i}`}
                    onClick={() => {
                      if (tAcc) {
                        setTAccountSearch('');
                        setSelectedTAccount(tAcc);
                      }
                    }}
                    className="hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 transition-colors cursor-pointer group"
                    title="Click to open T-Account"
                  >
                    <td className="p-2.5" onClick={isAdmin ? (e) => e.stopPropagation() : undefined}>
                      {isAdmin ? (
                        <AnimatedTypeBadgeDropdown
                          value={r.account_type}
                          isUpdating={updatingTypeAccount === r.account_name}
                          onChange={(nextType) =>
                            setPendingTypeChange({
                              accountName: r.account_name,
                              currentType: r.account_type,
                              nextType,
                            })
                          }
                        />
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 dark:bg-surface-container text-neutral-700 dark:text-neutral-300">
                          {r.account_type}
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 font-semibold text-on-surface dark:text-white">
                      <div className="flex items-center justify-between gap-2">
                        <span className="group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                          {r.account_name}
                        </span>
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          <Layers className="w-3 h-3" /> T-Account
                        </span>
                      </div>
                    </td>
                    {isGlMode ? (
                      <>
                        <td className="p-2.5 text-right font-mono text-neutral-500">{fmt(r.debit_total)}</td>
                        <td className="p-2.5 text-right font-mono text-neutral-500">{fmt(r.credit_total)}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-on-surface dark:text-white whitespace-nowrap">
                          {(() => {
                            const dr = Number(r.debit_total) || 0;
                            const cr = Number(r.credit_total) || 0;
                            const diff = Math.round((dr - cr) * 100) / 100;
                            if (Math.abs(diff) < 0.005) return fmt(0);
                            return diff > 0 ? (
                              <span>{fmt(diff)} <span className="text-[10px] font-sans font-bold text-emerald-600 dark:text-emerald-400">Dr</span></span>
                            ) : (
                              <span>{fmt(Math.abs(diff))} <span className="text-[10px] font-sans font-bold text-sky-600 dark:text-sky-400">Cr</span></span>
                            );
                          })()}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="p-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {r.trial_debit > 0 ? fmt(r.trial_debit) : '—'}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-sky-700 dark:text-sky-400">
                          {r.trial_credit > 0 ? fmt(r.trial_credit) : '—'}
                        </td>
                      </>
                    )}
                  </tr>
                  );
                })
              )}
            </tbody>
            {!loading && filtered.length > 0 && !isGlMode && (
              <tfoot className="bg-neutral-50 dark:bg-surface-container border-t-2 border-outline-variant font-mono font-black text-xs">
                <tr>
                  <td colSpan={2} className="p-3 text-right uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                    Grand Total
                  </td>
                  <td className="p-3 text-right text-emerald-700 dark:text-emerald-400">{fmt(totals.total_debit)}</td>
                  <td className="p-3 text-right text-sky-700 dark:text-sky-400">{fmt(totals.total_credit)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {!loading && filtered.length > 0 && (
          <div className="px-4 py-3 border-t border-outline-variant/40 bg-neutral-50/50 dark:bg-surface-container rounded-b-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-neutral-500 font-medium">
              Showing <span className="font-bold text-on-surface dark:text-white">{(safePage - 1) * pageSize + 1}</span>–
              <span className="font-bold text-on-surface dark:text-white">{Math.min(safePage * pageSize, filtered.length)}</span> of{' '}
              <span className="font-bold text-on-surface dark:text-white">{filtered.length}</span> accounts
            </div>
            <div className="flex items-center gap-2">
              <AnimatedSelect
                value={String(pageSize)}
                onChange={(val) => setPageSize(Number(val))}
                openUpwards
                className="min-w-[115px]"
                options={[15, 25, 50, 100].map((s) => ({ value: String(s), label: `${s} / page` }))}
              />
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-surface-container-high font-bold text-on-surface dark:text-white disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <span className="font-mono font-bold text-neutral-600 dark:text-neutral-300 px-1">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-surface-container-high font-bold text-on-surface dark:text-white disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* T-Account Drilldown Modal */}
      {selectedTAccount && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setSelectedTAccount(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/60 bg-neutral-50 dark:bg-surface-container flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                      {selectedTAccount.account_type}
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      T-Account Ledger • Year {year}
                      {month ? ` • ${MONTHS.find((m) => m.value === month)?.label || `Through Month ${month}`}` : ''}
                    </span>
                  </div>
                  <h2 className="text-base font-black text-on-surface dark:text-white mt-0.5">
                    {selectedTAccount.account_name}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">Ending Balance</div>
                  <div className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-400">
                    {(() => {
                      const dr = Number(selectedTAccount.debit_total) || 0;
                      const cr = Number(selectedTAccount.credit_total) || 0;
                      const diff = Math.round((dr - cr) * 100) / 100;
                      if (Math.abs(diff) < 0.005) return fmt(0);
                      return diff > 0 ? `${fmt(diff)} Dr` : `${fmt(Math.abs(diff))} Cr`;
                    })()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTAccount(null)}
                  className="p-2 rounded-full hover:bg-neutral/10 text-neutral-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search inside T-Account */}
            <div className="px-6 py-3 border-b border-outline-variant/40 bg-white dark:bg-surface-container-high flex items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tAccountSearch}
                  onChange={(e) => setTAccountSearch(e.target.value)}
                  placeholder="Search JEV #, date, payee, particulars..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-neutral-500 font-mono">
                  {selectedTAccount.debits.length} Dr • {selectedTAccount.credits.length} Cr
                </span>
                {isAdmin && !month && (
                  <button
                    type="button"
                    onClick={() => {
                      const openDr = selectedTAccount.debits
                        .filter((d) => d.source_type === 'opening')
                        .reduce((s, d) => s + (Number(d.amount) || 0), 0);
                      const openCr = selectedTAccount.credits
                        .filter((c) => c.source_type === 'opening')
                        .reduce((s, c) => s + (Number(c.amount) || 0), 0);
                      const netOpen = Math.round((openDr - openCr) * 100) / 100;
                      const defaultNormal: 'debit' | 'credit' =
                        netOpen < 0
                          ? 'credit'
                          : netOpen > 0
                          ? 'debit'
                          : selectedTAccount.normal === 'credit'
                          ? 'credit'
                          : 'debit';
                      setOpeningBalanceError(null);
                      setEditingOpeningAccount({
                        account_name: selectedTAccount.account_name,
                        account_type: selectedTAccount.account_type,
                        normal_balance: defaultNormal,
                        opening_balance: String(Math.abs(netOpen)),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit Opening Balance</span>
                  </button>
                )}
              </div>
            </div>

            {/* Two-Column T-Account Body */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-neutral-800 dark:divide-neutral-600 flex-1 overflow-y-auto text-xs">
              {/* DEBIT COLUMN */}
              <div className="p-4 space-y-2">
                <div className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 border-b-2 border-neutral-800 dark:border-neutral-600 pb-1.5 flex justify-between">
                  <span>Debit (Dr)</span>
                  <span>{selectedTAccount.debits.length} postings</span>
                </div>
                <div className="space-y-1.5 max-h-[45vh] overflow-y-auto pr-1">
                  {selectedTAccount.debits.filter((d) => {
                    const q = tAccountSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (d.jev_no || '').toLowerCase().includes(q) ||
                      (d.date || '').toLowerCase().includes(q) ||
                      (d.payee || '').toLowerCase().includes(q) ||
                      (d.description || '').toLowerCase().includes(q)
                    );
                  }).length === 0 ? (
                    <div className="text-neutral-400 italic py-6 text-center">No debit postings</div>
                  ) : (
                    selectedTAccount.debits
                      .filter((d) => {
                        const q = tAccountSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (d.jev_no || '').toLowerCase().includes(q) ||
                          (d.date || '').toLowerCase().includes(q) ||
                          (d.payee || '').toLowerCase().includes(q) ||
                          (d.description || '').toLowerCase().includes(q)
                        );
                      })
                      .map((d, idx) => {
                        const clickable = d.source_type !== 'opening';
                        return (
                          <div
                            key={idx}
                            role={clickable ? 'button' : undefined}
                            tabIndex={clickable ? 0 : undefined}
                            onClick={clickable ? () => handleInspectPosting(d) : undefined}
                            onKeyDown={
                              clickable
                                ? (e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      handleInspectPosting(d);
                                    }
                                  }
                                : undefined
                            }
                            title={clickable ? `Open ${d.jev_no} source transaction` : undefined}
                            className={`flex items-start justify-between gap-2 py-1.5 px-1.5 -mx-1.5 rounded-lg border-b border-outline-variant/30 last:border-b-0 ${
                              clickable
                                ? 'cursor-pointer hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-colors group'
                                : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold text-neutral-500">{d.date}</span>
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-neutral-100 dark:bg-surface-container text-on-surface dark:text-neutral-200 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/50 group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                                  {d.jev_no}
                                  {clickable && <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100" />}
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate mt-0.5" title={d.description}>
                                {d.payee ? `${d.payee} — ` : ''}{d.description}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {fmt(d.amount)}
                            </span>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>

              {/* CREDIT COLUMN */}
              <div className="p-4 space-y-2">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-400 border-b-2 border-neutral-800 dark:border-neutral-600 pb-1.5 flex justify-between">
                  <span>Credit (Cr)</span>
                  <span>{selectedTAccount.credits.length} postings</span>
                </div>
                <div className="space-y-1.5 max-h-[45vh] overflow-y-auto pr-1">
                  {selectedTAccount.credits.filter((c) => {
                    const q = tAccountSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (c.jev_no || '').toLowerCase().includes(q) ||
                      (c.date || '').toLowerCase().includes(q) ||
                      (c.payee || '').toLowerCase().includes(q) ||
                      (c.description || '').toLowerCase().includes(q)
                    );
                  }).length === 0 ? (
                    <div className="text-neutral-400 italic py-6 text-center">No credit postings</div>
                  ) : (
                    selectedTAccount.credits
                      .filter((c) => {
                        const q = tAccountSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (c.jev_no || '').toLowerCase().includes(q) ||
                          (c.date || '').toLowerCase().includes(q) ||
                          (c.payee || '').toLowerCase().includes(q) ||
                          (c.description || '').toLowerCase().includes(q)
                        );
                      })
                      .map((c, idx) => {
                        const clickable = c.source_type !== 'opening';
                        return (
                          <div
                            key={idx}
                            role={clickable ? 'button' : undefined}
                            tabIndex={clickable ? 0 : undefined}
                            onClick={clickable ? () => handleInspectPosting(c) : undefined}
                            onKeyDown={
                              clickable
                                ? (e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      handleInspectPosting(c);
                                    }
                                  }
                                : undefined
                            }
                            title={clickable ? `Open ${c.jev_no} source transaction` : undefined}
                            className={`flex items-start justify-between gap-2 py-1.5 px-1.5 -mx-1.5 rounded-lg border-b border-outline-variant/30 last:border-b-0 ${
                              clickable
                                ? 'cursor-pointer hover:bg-sky-50/70 dark:hover:bg-sky-950/30 transition-colors group'
                                : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold text-neutral-500">{c.date}</span>
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-neutral-100 dark:bg-surface-container text-on-surface dark:text-neutral-200 group-hover:bg-sky-100 dark:group-hover:bg-sky-900/50 group-hover:text-sky-800 dark:group-hover:text-sky-300 transition-colors">
                                  {c.jev_no}
                                  {clickable && <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100" />}
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate mt-0.5" title={c.description}>
                                {c.payee ? `${c.payee} — ` : ''}{c.description}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-sky-700 dark:text-sky-400 whitespace-nowrap">
                              {fmt(c.amount)}
                            </span>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>

            {/* Footer Totals */}
            <div className="grid grid-cols-2 divide-x-2 divide-neutral-800 dark:divide-neutral-600 border-t border-outline-variant/60 bg-neutral-50 dark:bg-surface-container font-mono font-black text-xs">
              <div className="px-6 py-3 flex justify-between">
                <span className="text-neutral-500">Total Debits:</span>
                <span className="text-emerald-700 dark:text-emerald-400">{fmt(selectedTAccount.debit_total)}</span>
              </div>
              <div className="px-6 py-3 flex justify-between">
                <span className="text-neutral-500">Total Credits:</span>
                <span className="text-sky-700 dark:text-sky-400">{fmt(selectedTAccount.credit_total)}</span>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Import Trial Balance Modal */}
      {isImportModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => !importing && setIsImportModalOpen(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop"
          >
            <div className="px-6 py-4 border-b border-outline-variant/60 bg-neutral-50 dark:bg-surface-container flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-on-surface dark:text-white">
                    Import Trial Balance (Continue Accounting Period)
                  </h2>
                  <p className="text-[11px] text-neutral-500">
                    Upload your 2025 exported Trial Balance (.xlsx, .xls, .csv) to carry ending balances forward as Opening Balances.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => setIsImportModalOpen(false)}
                className="p-2 rounded-full hover:bg-neutral/10 text-neutral-500 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {importError && (
                <div className="p-3 rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold">
                  {importError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                    Continue Into Year (Opening Balances)
                  </label>
                  <AnimatedSelect
                    value={String(importTargetYear)}
                    onChange={(val) => setImportTargetYear(Number(val))}
                    options={[2025, 2026, 2027].map((y) => ({
                      value: String(y),
                      label: `Year ${y} (Jan 1, ${y})`,
                    }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                    Source Label
                  </label>
                  <input
                    type="text"
                    value={importSourceLabel}
                    onChange={(e) => setImportSourceLabel(e.target.value)}
                    placeholder="e.g. Imported 2025 Ending Trial Balance"
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/15">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-on-surface dark:text-white">
                    {importFileName ? `Selected: ${importFileName}` : 'Choose Trial Balance Excel / CSV file'}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Supports Coop Trial Balance exports (Account Code, Account Title, Beg. Balance, Debits, Credits, End. Balance) or Debit/Credit columns.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{importFileName ? 'Choose Another File' : 'Select Excel File'}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        setImportError(null);
                        setImportFileName(file.name);
                        const buf = await file.arrayBuffer();
                        const wb = XLSX.read(buf, { type: 'array' });
                        const sheetName = wb.SheetNames[0];
                        if (!sheetName) {
                          setImportError('No worksheet found in the selected file.');
                          return;
                        }
                        const ws = wb.Sheets[sheetName];
                        const matrix: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

                        // Locate header row
                        let headerRowIdx = -1;
                        let colCode = -1;
                        let colTitle = -1;
                        let colEndBal = -1;
                        let colBegBal = -1;
                        let colDebit = -1;
                        let colCredit = -1;

                        for (let r = 0; r < Math.min(matrix.length, 40); r++) {
                          const row = matrix[r] || [];
                          const cells = row.map((c) => String(c ?? '').trim().toLowerCase());
                          const titleIdx = cells.findIndex((c) => c.includes('account title') || c === 'account' || c === 'account name');
                          const codeIdx = cells.findIndex((c) => c.includes('account code') || c === 'code');
                          if (titleIdx !== -1 || codeIdx !== -1) {
                            headerRowIdx = r;
                            colCode = codeIdx;
                            colTitle = titleIdx !== -1 ? titleIdx : codeIdx + 1;
                            colBegBal = cells.findIndex((c) => c.includes('beg'));
                            colEndBal = cells.findIndex((c) => c.includes('end'));
                            colDebit = cells.findIndex((c) => c.includes('debit'));
                            colCredit = cells.findIndex((c) => c.includes('credit'));
                            break;
                          }
                        }

                        if (headerRowIdx === -1) {
                          setImportError('Could not detect "Account Code" / "Account Title" header row in the spreadsheet.');
                          return;
                        }

                        let activeSection: ImportedTbRow['account_type'] = 'Asset';
                        const parsedRows: ImportedTbRow[] = [];

                        for (let r = headerRowIdx + 1; r < matrix.length; r++) {
                          const row = matrix[r] || [];
                          const rawCode = colCode >= 0 ? String(row[colCode] ?? '').trim() : '';
                          // Some exports place Account Title across merged cells or next non-empty text column
                          let rawTitle = colTitle >= 0 ? String(row[colTitle] ?? '').trim() : '';
                          if (!rawTitle && colTitle >= 0) {
                            for (let c = colTitle; c < Math.min(row.length, colTitle + 4); c++) {
                              const cand = String(row[c] ?? '').trim();
                              if (cand && Number.isNaN(Number(cand.replace(/[,.\-()]/g, '')))) {
                                rawTitle = cand;
                                break;
                              }
                            }
                          }

                          const upperLine = `${rawCode} ${rawTitle}`.trim().toUpperCase();
                          if (!upperLine) continue;

                          // Update active section when encountering major section headers
                          if (!rawCode && !/^TOTAL/.test(upperLine)) {
                            if (/^ASSETS?$/.test(upperLine) || /CURRENT ASSETS|NON-CURRENT ASSETS|CASH/.test(upperLine)) activeSection = 'Asset';
                            else if (/LIABILITIES/.test(upperLine)) activeSection = 'Liabilities';
                            else if (/EQUITY|NET WORTH|MEMBERS'? EQUITY/.test(upperLine)) activeSection = 'Equity';
                            else if (/REVENUE|INCOME/.test(upperLine)) activeSection = 'Revenue';
                            else if (/EXPENSE/.test(upperLine)) activeSection = 'Expense';
                          }

                          // Skip TOTAL / header-only rows
                          if (/^TOTAL\b|^GRAND TOTAL\b|^SUB-?TOTAL\b/.test(rawTitle.toUpperCase()) || /^TOTAL\b/.test(rawCode.toUpperCase())) {
                            continue;
                          }
                          if (!rawCode && colEndBal >= 0 && String(row[colEndBal] ?? '').trim() === '' && (colDebit < 0 || String(row[colDebit] ?? '').trim() === '')) {
                            continue;
                          }
                          if (!rawTitle) continue;

                          const accountType = inferTypeFromCodeOrSection(rawCode, rawTitle, activeSection);
                          const normalBalance: 'debit' | 'credit' = ['Liabilities', 'Equity', 'Revenue'].includes(accountType)
                            ? 'credit'
                            : 'debit';

                          let openingBal = 0;
                          if (colEndBal >= 0 && String(row[colEndBal] ?? '').trim() !== '') {
                            openingBal = parseMoney(row[colEndBal]);
                          } else if (colDebit >= 0 || colCredit >= 0) {
                            const dr = colDebit >= 0 ? parseMoney(row[colDebit]) : 0;
                            const cr = colCredit >= 0 ? parseMoney(row[colCredit]) : 0;
                            const beg = colBegBal >= 0 ? parseMoney(row[colBegBal]) : 0;
                            if (colBegBal >= 0) {
                              openingBal = normalBalance === 'debit' ? beg + dr - cr : beg + cr - dr;
                            } else {
                              openingBal = normalBalance === 'debit' ? dr - cr : cr - dr;
                            }
                          }

                          openingBal = Math.round(openingBal * 100) / 100;
                          if (Math.abs(openingBal) < 0.005) continue;

                          parsedRows.push({
                            account_code: rawCode,
                            account_name: rawTitle,
                            account_type: accountType,
                            normal_balance: normalBalance,
                            opening_balance: openingBal,
                          });
                        }

                        if (parsedRows.length === 0) {
                          setImportError('No non-zero trial balance account rows were found below the header.');
                        }
                        setImportRows(parsedRows);
                      } catch (parseErr: any) {
                        setImportError(parseErr?.message || 'Failed to parse the Excel file.');
                      }
                    }}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={importReplaceExisting}
                  onChange={(e) => setImportReplaceExisting(e.target.checked)}
                  className="rounded border-neutral-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Replace existing opening balances for Year {importTargetYear} (recommended so balances are not doubled)</span>
              </label>

              {importRows.length > 0 && (() => {
                const debitSide = importRows.reduce((s, r) => {
                  if (r.normal_balance === 'debit') return s + (r.opening_balance >= 0 ? r.opening_balance : 0);
                  return s + (r.opening_balance < 0 ? Math.abs(r.opening_balance) : 0);
                }, 0);
                const creditSide = importRows.reduce((s, r) => {
                  if (r.normal_balance === 'credit') return s + (r.opening_balance >= 0 ? r.opening_balance : 0);
                  return s + (r.opening_balance < 0 ? Math.abs(r.opening_balance) : 0);
                }, 0);
                const diff = Math.round((debitSide - creditSide) * 100) / 100;
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-2xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/50">
                        <span className="text-[10px] uppercase font-bold text-neutral-500 block">Parsed Accounts</span>
                        <span className="text-base font-black font-mono text-on-surface dark:text-white">{importRows.length}</span>
                      </div>
                      <div className="p-3 rounded-2xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/50">
                        <span className="text-[10px] uppercase font-bold text-neutral-500 block">Debit Opening Total</span>
                        <span className="text-base font-black font-mono text-emerald-700 dark:text-emerald-400">{fmt(debitSide)}</span>
                      </div>
                      <div className="p-3 rounded-2xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/50">
                        <span className="text-[10px] uppercase font-bold text-neutral-500 block">Credit Opening Total</span>
                        <span className="text-base font-black font-mono text-sky-700 dark:text-sky-400">
                          {fmt(creditSide)}{' '}
                          <span className={`text-[10px] ${Math.abs(diff) < 0.05 ? 'text-emerald-600' : 'text-amber-600'}`}>
                            ({Math.abs(diff) < 0.05 ? 'Balanced' : `Var: ${fmt(diff)}`})
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="border border-outline-variant/60 rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60 sticky top-0">
                          <tr>
                            <th className="p-2.5">Code</th>
                            <th className="p-2.5">Account Title</th>
                            <th className="p-2.5">Classification</th>
                            <th className="p-2.5 text-right">Opening Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/35">
                          {importRows.map((row, idx) => (
                            <tr key={`${row.account_code}-${idx}`} className="hover:bg-neutral/5">
                              <td className="p-2.5 font-mono text-[11px] text-neutral-500 whitespace-nowrap">{row.account_code || '—'}</td>
                              <td className="p-2.5 font-semibold text-on-surface dark:text-white">{row.account_name}</td>
                              <td className="p-2.5">
                                <select
                                  value={row.account_type}
                                  onChange={(e) => {
                                    const nextType = e.target.value as ImportedTbRow['account_type'];
                                    const nextNormal: 'debit' | 'credit' = ['Liabilities', 'Equity', 'Revenue'].includes(nextType)
                                      ? 'credit'
                                      : 'debit';
                                    setImportRows((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, account_type: nextType, normal_balance: nextNormal } : item
                                      )
                                    );
                                  }}
                                  className="px-2 py-1 rounded-lg border border-outline-variant/60 bg-white dark:bg-surface-container text-[11px] font-bold outline-none"
                                >
                                  <option value="Asset">Asset</option>
                                  <option value="Liabilities">Liabilities</option>
                                  <option value="Equity">Equity</option>
                                  <option value="Revenue">Revenue</option>
                                  <option value="Expense">Expense</option>
                                </select>
                              </td>
                              <td className="p-2.5 text-right font-mono font-bold whitespace-nowrap">{fmt(row.opening_balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-6 py-4 border-t border-outline-variant/60 bg-neutral-50 dark:bg-surface-container flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/5 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || importRows.length === 0}
                onClick={async () => {
                  try {
                    setImporting(true);
                    setImportError(null);
                    const res = await api.post('/reports/trial-balance/import', {
                      target_year: importTargetYear,
                      source_label: importSourceLabel,
                      replace_existing: importReplaceExisting,
                      accounts: importRows,
                    });
                    setImportBanner(res.data?.message || `Imported ${importRows.length} opening balances for Year ${importTargetYear}.`);
                    setIsImportModalOpen(false);
                    setImportRows([]);
                    setImportFileName('');
                    if (year !== importTargetYear) {
                      setYear(importTargetYear);
                    } else {
                      await loadTrialBalance();
                    }
                  } catch (err: any) {
                    setImportError(err?.response?.data?.error?.message || 'Failed to import trial balance.');
                  } finally {
                    setImporting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Import & Continue into {importTargetYear}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Edit Opening Balance Modal (Admin Only) */}
      {editingOpeningAccount &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => !savingOpeningBalance && setEditingOpeningAccount(null)}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-modal-pop"
            >
              <div className="px-6 py-4 border-b border-outline-variant/60 bg-neutral-50 dark:bg-surface-container flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-on-surface dark:text-white">
                    Edit Opening Balance ({year})
                  </h3>
                  <p className="text-[11px] text-neutral-500 mt-0.5 truncate max-w-[300px]">
                    {editingOpeningAccount.account_name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingOpeningBalance}
                  onClick={() => setEditingOpeningAccount(null)}
                  className="p-1.5 rounded-full hover:bg-neutral/10 text-neutral-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {openingBalanceError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                    {openingBalanceError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                    Normal Side
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['debit', 'credit'] as const).map((side) => {
                      const active = editingOpeningAccount.normal_balance === side;
                      return (
                        <button
                          key={side}
                          type="button"
                          onClick={() =>
                            setEditingOpeningAccount({ ...editingOpeningAccount, normal_balance: side })
                          }
                          className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#064e3b] text-white border-[#064e3b] shadow-xs'
                              : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-outline-variant/60 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                          }`}
                        >
                          {side === 'debit' ? 'Debit (Dr)' : 'Credit (Cr)'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                    Opening Balance (₱)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingOpeningAccount.opening_balance}
                    onChange={(e) =>
                      setEditingOpeningAccount({ ...editingOpeningAccount, opening_balance: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-sm font-mono font-bold text-on-surface dark:text-white outline-none focus:border-emerald-500"
                    placeholder="0.00"
                  />
                </div>

                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                  Updates the <span className="font-bold">OPENING</span> balance for{' '}
                  <span className="font-bold">{year}</span> in General Ledger, Trial Balance, and Balance Sheet.
                  If not offset on another account, <span className="font-bold">Ledger Balance</span> will show a variance.
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingOpeningBalance}
                    onClick={() => setEditingOpeningAccount(null)}
                    className="px-4 py-2 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-on-surface dark:text-white cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingOpeningBalance}
                    onClick={async () => {
                      const num = Number(editingOpeningAccount.opening_balance);
                      if (Number.isNaN(num)) {
                        setOpeningBalanceError('Please enter a valid amount.');
                        return;
                      }
                      try {
                        setSavingOpeningBalance(true);
                        setOpeningBalanceError(null);
                        await api.patch('/reports/trial-balance/opening-balance', {
                          year,
                          account_name: editingOpeningAccount.account_name,
                          account_type: editingOpeningAccount.account_type,
                          normal_balance: editingOpeningAccount.normal_balance,
                          opening_balance: num,
                        });
                        setEditingOpeningAccount(null);
                        await loadTrialBalance();
                      } catch (err: any) {
                        setOpeningBalanceError(
                          err?.response?.data?.error?.message || 'Failed to update opening balance.'
                        );
                      } finally {
                        setSavingOpeningBalance(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {savingOpeningBalance && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{savingOpeningBalance ? 'Saving...' : 'Save Opening Balance'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Confirmation Modal for Account Type Change */}
      {pendingTypeChange &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => {
              if (!updatingTypeAccount) setPendingTypeChange(null);
            }}
            className="fixed inset-0 z-[150] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-modal-pop"
            >
              <div className="px-5 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container-low dark:bg-surface-container-high/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <h3 className="font-headline text-sm font-bold text-on-surface dark:text-white">
                    Confirm Account Type Change
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={Boolean(updatingTypeAccount)}
                  onClick={() => setPendingTypeChange(null)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral/10 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Are you sure you want to change the account type for{' '}
                  <strong className="text-on-surface dark:text-white">{pendingTypeChange.accountName}</strong>?
                </p>

                <div className="flex items-center justify-center gap-2.5 py-2.5 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-outline-variant/40">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-neutral-200/70 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200">
                    {pendingTypeChange.currentType}
                  </span>
                  <span className="text-neutral-400 font-bold">→</span>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    {pendingTypeChange.nextType}
                  </span>
                </div>

                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  This will update its classification and normal balance (<code className="font-mono">Dr</code> / <code className="font-mono">Cr</code>) in General Ledger, Trial Balance, T-Accounts, and Book of Accounts.
                </p>
              </div>

              <div className="px-5 py-3.5 border-t border-outline-variant/40 bg-neutral-50/70 dark:bg-surface-container flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={Boolean(updatingTypeAccount)}
                  onClick={() => setPendingTypeChange(null)}
                  className="px-4 py-2 rounded-xl border border-outline-variant/60 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/10 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(updatingTypeAccount)}
                  onClick={() =>
                    handleChangeAccountType(pendingTypeChange.accountName, pendingTypeChange.nextType)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {updatingTypeAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Change</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
