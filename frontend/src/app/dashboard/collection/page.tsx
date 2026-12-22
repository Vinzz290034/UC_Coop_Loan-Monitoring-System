'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/context/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { saveFormDraft, loadFormDraft, clearFormDraft } from '@/lib/formDraft';
import BackButton from '@/components/BackButton';
import InvoiceArExcelImportModal from '@/components/collection/InvoiceArExcelImportModal';
import CollectionReceiptPrint from '@/components/collection/CollectionReceiptPrint';
import BillingSheetModal from '@/components/collection/BillingSheetModal';
import BillingTab from '@/components/collection/BillingTab';
import SalesRegistryTab from '@/components/collection/SalesRegistryTab';
import InventorySummaryTab from '@/components/collection/InventorySummaryTab';
import { SalesRegistryItemCombobox } from '@/components/collection/SalesRegistryItemCombobox';
import { ServiceSuggestionCombobox } from '@/components/collection/ServiceSuggestionCombobox';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  HandCoins,
  CreditCard,
  ShoppingBag,
  Wrench,
  Layers,
  Search,
  Plus,
  Printer,
  Download,
  ArrowUpDown,
  CheckCircle2,
  FileSpreadsheet,
  X,
  Receipt,
  DollarSign,
  Clock,
  Sparkles,
  ChevronDown,
  RefreshCw,
  Trash2,
  Eye,
  Check,
  AlertCircle,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Edit3,
  Lock,
  Unlock,
  ShieldAlert,
  Loader2,
  Package,
  Tag,
  Building2,
  Wallet,
  Calendar,
  ArrowLeft
} from 'lucide-react';

import type {
  CollectionTab,
  TabConfig,
  CollectionLoanPayment,
  FormLoanEntry,
  CollectionMerchandiseItem,
  CollectionItem,
  PaymentMethod,
  SelectOption,
  MemberOption
} from '@/types/collection';

const COLLECTION_TABS: TabConfig[] = [
  { id: 'all', label: 'All Collections', description: 'Consolidated master collection registry across all revenue categories' },
  { id: 'credit', label: 'Credit', description: 'Daily member loan amortizations, credit repayments, share capital & deposits' },
  { id: 'sales_services', label: 'Sales & Services', description: 'Itemized merchandise sales, uniforms, store inventory, photocopying, and printing services' },
  { id: 'sales_registry', label: 'Sales Registry', description: 'Master catalog of store merchandise, uniform sizes, services, official cost and selling prices' },
  { id: 'inventory_summary', label: 'Inventory Summary', description: 'Monthly merchandise inventory cost summary linked to the Balance Sheet Inventories tab' },
  { id: 'billing', label: 'Billing', description: 'University of Cebu total billing receipts' },
];

const BANK_OPTIONS: SelectOption[] = [
  { value: 'BDO', label: 'BDO' },
  { value: 'MBTC', label: 'MBTC' },
];

const CASHIER_OPTIONS: SelectOption[] = [
  { value: 'CHINNETTE A. LAMOSTE', label: 'CHINNETTE A. LAMOSTE' },
  { value: 'VANESSA MAE A. MONDRANO', label: 'VANESSA MAE A. MONDRANO' },
  { value: 'DAILYN JAY J. LEDESMA', label: 'DAILYN JAY J. LEDESMA' },
];

const PAYMENT_METHOD_OPTIONS: SelectOption[] = [
  { value: 'Hand in', label: 'Hand in' },
  { value: 'salary deduction', label: 'salary deduction' },
  { value: 'Gcash', label: 'Gcash' },
  { value: 'Bank transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'cheque' },
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: 'Cash in vault', label: 'Cash in vault' },
  { value: 'Cash in MBTC', label: 'Cash in MBTC' },
  { value: 'Cash in BDO', label: 'Cash in BDO' },
];

const CREDIT_STATUS_OPTIONS: SelectOption[] = [
  { value: 'Cash in vault', label: 'Cash in vault' },
  { value: 'Cash in BDO', label: 'Cash in BDO' },
];

const SALES_STATUS_OPTIONS: SelectOption[] = [
  { value: 'Cash in vault', label: 'Cash in vault' },
  { value: 'Cash in MBTC', label: 'Cash in MBTC' },
];

const getStatusOptionsForTab = (tab?: string): SelectOption[] => {
  if (tab === 'credit') return CREDIT_STATUS_OPTIONS;
  if (tab === 'sales_services' || tab === 'sales' || tab === 'services') return SALES_STATUS_OPTIONS;
  return STATUS_OPTIONS;
};

const REMARKS_OPTIONS: SelectOption[] = [
  { value: 'edit', label: 'edit' },
  { value: 'sealed', label: 'sealed' },
];

const isCollectionSealed = (item?: { remarks?: string; status?: string } | null): boolean => {
  if (!item) return false;
  const rem = (item.remarks || '').trim().toLowerCase();
  const stat = (item.status || '').trim().toLowerCase();
  return rem === 'sealed' || rem === 'filed' || stat === 'filed';
};

const isServiceCollectionItem = (it: any): boolean => {
  if (!it) return false;
  if (it.item_type === 'service') return true;
  if (it.item_type === 'merchandise') return false;
  const parsedCost = parseFloat(String(it.cost_price));
  if (!Number.isNaN(parsedCost) && parsedCost > 0) return false;
  const name = String(it.item || it.item_name || '').trim().toLowerCase();
  return /^(wifi|water|gcash|bonggo|locker(\s*deposit)?|key\s*duplicate|photocopy|printing|hardbound|lamination|id\s*photo|notarial|scoresheet|toga|alteration|service)/i.test(name);
};

const getDisplayCollectionAmount = (item: CollectionItem): number => {
  if (
    (item.tab === 'sales' || item.tab === 'sales_services' || item.tab === 'services') &&
    Array.isArray(item.items) &&
    item.items.length > 0
  ) {
    return item.items.reduce((sum, it: any) => {
      const q = parseFloat(String(it.quantity)) || 0;
      const sp = parseFloat(String(it.selling_price || 0)) || 0;
      const rev = it.revenue !== undefined && it.revenue !== null && String(it.revenue) !== ''
        ? (parseFloat(String(it.revenue)) || 0)
        : (q * sp);
      return sum + rev;
    }, 0);
  }
  return Number(item.amount) || 0;
};

const SERVICE_SUGGESTIONS = [
  'Wifi',
  'Water Vendo',
  'Printing & Photocopy',
  'Photo',
  'Gcash',
  'Type A & B',
  'GALA',
];

const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const parseCollectionDate = (rawDate?: string) => {
  if (!rawDate) return { year: null, month: null, day: null, dateKey: null };
  const makeDateKey = (y: string, m: number, d: number | null) =>
    d !== null && !isNaN(d) && !isNaN(m)
      ? `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      : null;
  const str = String(rawDate).trim();
  if (str.includes('-')) {
    const p = str.split('T')[0].split('-');
    if (p.length >= 3 && p[0].length === 4) {
      let y = p[0];
      if (Number(y) < 2026) y = '2026';
      const m = parseInt(p[1], 10) - 1;
      const d = parseInt(p[2], 10);
      return {
        year: y,
        month: isNaN(m) ? null : m,
        day: isNaN(d) ? null : d,
        dateKey: makeDateKey(y, m, isNaN(d) ? null : d)
      };
    }
  }
  if (str.includes('/')) {
    const p = str.split('/');
    if (p.length === 3) {
      if (p[2].length === 4) {
        // DD/MM/YYYY or MM/DD/YYYY
        let y = p[2];
        if (Number(y) < 2026) y = '2026';
        const m = parseInt(p[1], 10) - 1;
        const d = parseInt(p[0], 10);
        return {
          year: y,
          month: isNaN(m) ? null : m,
          day: isNaN(d) ? null : d,
          dateKey: makeDateKey(y, m, isNaN(d) ? null : d)
        };
      } else if (p[0].length === 4) {
        // YYYY/MM/DD
        let y = p[0];
        if (Number(y) < 2026) y = '2026';
        const m = parseInt(p[1], 10) - 1;
        const d = parseInt(p[2], 10);
        return {
          year: y,
          month: isNaN(m) ? null : m,
          day: isNaN(d) ? null : d,
          dateKey: makeDateKey(y, m, isNaN(d) ? null : d)
        };
      }
    }
  }
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    let yr = d.getFullYear();
    if (yr < 2026) yr = 2026;
    const m = d.getMonth();
    const day = d.getDate();
    return {
      year: String(yr),
      month: m,
      day,
      dateKey: makeDateKey(String(yr), m, day)
    };
  }
  return { year: null, month: null, day: null, dateKey: null };
};

const normalizeLoanAccountName = (val?: string | null) => {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '';
  if (/^Loans\s+(?:Payable|Receivable)\b/i.test(trimmed)) {
    return trimmed.replace(/^Loans\s+Payable\b/i, 'Loans Receivable');
  }
  const lower = trimmed.toLowerCase();
  if (/regular\s*loan|salary/.test(lower)) return 'Loans Receivable - Salary';
  if (/project/.test(lower)) return 'Loans Receivable - Project';
  if (/product/.test(lower)) return 'Loans Receivable - Product';
  if (/calamity/.test(lower)) return 'Loans Receivable - Calamity Loan';
  if (/mortuary|columbary/.test(lower)) return 'Loans Receivable - Mortuary Loan (Columbary Loan)';
  if (/petty\s*cash/.test(lower)) return 'Loans Receivable - Petty Cash Loan';
  if (/cash\s*express|express/.test(lower)) return 'Loans Receivable - Cash Express';
  if (/emergency/.test(lower)) return 'Loans Receivable - Emergency';
  if (/special\s*occasion|occasion/.test(lower)) return 'Loans Receivable - Special Occasion';
  if (/utility/.test(lower)) return 'Loans Receivable - Utility';
  if (/rice/.test(lower)) return 'Loans Receivable - Rice';
  if (/soap/.test(lower)) return 'Loans Receivable - Laundry Soap';
  return trimmed;
};

const LOANS_PAYABLE_OPTIONS: SelectOption[] = [
  { value: 'Loans Receivable - Salary', label: 'Loans Receivable - Salary' },
  { value: 'Loans Receivable - Project', label: 'Loans Receivable - Project' },
  { value: 'Loans Receivable - Product', label: 'Loans Receivable - Product' },
  { value: 'Loans Receivable - Calamity Loan', label: 'Loans Receivable - Calamity Loan' },
  { value: 'Loans Receivable - Mortuary Loan (Columbary Loan)', label: 'Loans Receivable - Mortuary Loan (Columbary Loan)' },
  { value: 'Loans Receivable - Petty Cash Loan', label: 'Loans Receivable - Petty Cash Loan' },
  { value: 'Loans Receivable - Cash Express', label: 'Loans Receivable - Cash Express' },
  { value: 'Loans Receivable - Emergency', label: 'Loans Receivable - Emergency' },
  { value: 'Loans Receivable - Special Occasion', label: 'Loans Receivable - Special Occasion' },
  { value: 'Loans Receivable - Utility', label: 'Loans Receivable - Utility' },
  { value: 'Loans Receivable - Rice', label: 'Loans Receivable - Rice' },
  { value: 'Loans Receivable - Laundry Soap', label: 'Loans Receivable - Laundry Soap' },
];

const INTEREST_RECEIVED_OPTIONS: SelectOption[] = [
  { value: 'Interest Received - Salary', label: 'Interest Received - Salary' },
  { value: 'Interest Received - Project', label: 'Interest Received - Project' },
  { value: 'Interest Received - Product', label: 'Interest Received - Product' },
  { value: 'Interest Received - Calamity Loan', label: 'Interest Received - Calamity Loan' },
  { value: 'Interest Received - Mortuary Loan (Columbary Loan)', label: 'Interest Received - Mortuary Loan (Columbary Loan)' },
  { value: 'Interest Received - Petty Cash Loan', label: 'Interest Received - Petty Cash Loan' },
  { value: 'Interest Received - Cash Express', label: 'Interest Received - Cash Express' },
  { value: 'Interest Received - Emergency', label: 'Interest Received - Emergency' },
  { value: 'Interest Received - Special Occasion', label: 'Interest Received - Special Occasion' },
  { value: 'Interest Received - Utility', label: 'Interest Received - Utility' },
  { value: 'Interest Received - Rice', label: 'Interest Received - Rice' },
  { value: 'Interest Received - Laundry Soap', label: 'Interest Received - Laundry Soap' },
];

const FINES_OPTIONS: SelectOption[] = [
  { value: 'Fines - Salary', label: 'Fines - Salary' },
  { value: 'Fines - Project', label: 'Fines - Project' },
  { value: 'Fines - Product', label: 'Fines - Product' },
  { value: 'Fines - Calamity Loan', label: 'Fines - Calamity Loan' },
  { value: 'Fines - Mortuary Loan (Columbary Loan)', label: 'Fines - Mortuary Loan (Columbary Loan)' },
  { value: 'Fines - Petty Cash Loan', label: 'Fines - Petty Cash Loan' },
  { value: 'Fines - Cash Express', label: 'Fines - Cash Express' },
  { value: 'Fines - Emergency', label: 'Fines - Emergency' },
  { value: 'Fines - Special Occasion', label: 'Fines - Special Occasion' },
  { value: 'Fines - Utility', label: 'Fines - Utility' },
  { value: 'Fines - Rice', label: 'Fines - Rice' },
  { value: 'Fines - Laundry Soap', label: 'Fines - Laundry Soap' },
];

const CREDIT_PARTICULARS_OPTIONS: SelectOption[] = [
  { value: 'Insurance Payment', label: 'Insurance Payment' },
  { value: 'Insurance Claims Received', label: 'Insurance Claims Received' },
  { value: 'CTPL Payment', label: 'CTPL Payment' },
  { value: 'Raffle Ticket', label: 'Raffle Ticket' },
  { value: 'Donation & Grants', label: 'Donation & Grants' },
  { value: 'Withdrawal Fee', label: 'Withdrawal Fee' },
  { value: 'Income from PE Shorts', label: 'Income from PE Shorts' },
];

interface AnimatedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  disabled?: boolean;
  openUpward?: boolean;
}

function AnimatedSelect({
  value,
  onChange,
  options,
  placeholder = 'Select an option...',
  className = '',
  buttonClassName = '',
  menuClassName = '',
  align = 'left',
  disabled = false,
  openUpward = false,
}: AnimatedSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [autoUpward, setAutoUpward] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || openUpward) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      setAutoUpward(spaceBelow < 240 && rect.top > spaceBelow);
    }
  }, [isOpen, openUpward]);

  const shouldOpenUp = openUpward || autoUpward;

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const selectedOption = options.find(o => o.value === value);

  return (
    <div
      ref={containerRef}
      className={`relative ${isOpen ? 'z-50' : 'z-10'} ${className}`}
      data-dropdown-container
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(prev => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-all duration-150 cursor-pointer outline-none ${
          isOpen
            ? 'border-primary ring-2 ring-primary/20 bg-surface-container-lowest dark:bg-neutral-800 border-primary text-neutral-900 dark:text-white'
            : 'bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 hover:border-outline-variant text-neutral-900 dark:text-white'
        } ${buttonClassName} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className={`truncate ${selectedOption || value ? '' : 'text-neutral-400 font-normal'}`}>
          {selectedOption ? selectedOption.label : (value || placeholder)}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 flex-shrink-0 text-neutral-400 transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
          }`}
        />
      </button>

      <div
        className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
          shouldOpenUp ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top'
        } min-w-full w-max max-w-md max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-neutral-800 border border-outline-variant/60 shadow-2xl py-1 custom-scrollbar transition-all duration-200 ease-out ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : `opacity-0 scale-95 ${shouldOpenUp ? 'translate-y-1' : '-translate-y-1'} pointer-events-none`
        } ${menuClassName}`}
      >
        {options.map(opt => {
          const isSelected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-xs font-semibold text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-secondary font-bold'
                  : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/60'
              }`}
            >
              <div className="flex flex-col">
                <span>{opt.label}</span>
                {opt.description && (
                  <span className="text-[10px] text-neutral-400 font-normal truncate">{opt.description}</span>
                )}
              </div>
              {isSelected && (
                <Check className="w-3.5 h-3.5 flex-shrink-0 text-primary dark:text-secondary" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CollectionPageContent() {
  const { user, loading: authLoading } = useAuth();
  const isAdminUser = user?.role === 'admin';
  const router = useRouter();

  // Dynamic DB-backed dropdown options for Credit & Loan Repayment Breakdown
  type DropdownCategoryKey = 'loan_principal' | 'loan_interest' | 'loan_fines' | 'other_particulars';
  type ManagedDropdownOption = { id?: number; value: string; label: string };
  const [managedOptions, setManagedOptions] = useState<Record<DropdownCategoryKey, ManagedDropdownOption[]>>({
    loan_principal: LOANS_PAYABLE_OPTIONS,
    loan_interest: INTEREST_RECEIVED_OPTIONS,
    loan_fines: FINES_OPTIONS,
    other_particulars: CREDIT_PARTICULARS_OPTIONS,
  });
  const [isDropdownManagerOpen, setIsDropdownManagerOpen] = useState(false);
  const [activeOptionTab, setActiveOptionTab] = useState<DropdownCategoryKey>('loan_principal');
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [editingOptionId, setEditingOptionId] = useState<number | null>(null);
  const [editingOptionLabel, setEditingOptionLabel] = useState('');
  const [confirmDeleteOptionId, setConfirmDeleteOptionId] = useState<number | null>(null);
  const [optionActionLoading, setOptionActionLoading] = useState(false);
  const [optionActionError, setOptionActionError] = useState<string | null>(null);

  const loadDropdownOptions = useCallback(async () => {
    try {
      const res = await api.get('/collections/dropdown-options');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setManagedOptions({
          loan_principal: Array.isArray(d.loan_principal) && d.loan_principal.length > 0 ? d.loan_principal : LOANS_PAYABLE_OPTIONS,
          loan_interest: Array.isArray(d.loan_interest) && d.loan_interest.length > 0 ? d.loan_interest : INTEREST_RECEIVED_OPTIONS,
          loan_fines: Array.isArray(d.loan_fines) && d.loan_fines.length > 0 ? d.loan_fines : FINES_OPTIONS,
          other_particulars: Array.isArray(d.other_particulars) && d.other_particulars.length > 0 ? d.other_particulars : CREDIT_PARTICULARS_OPTIONS,
        });
      }
    } catch {
      // Fall back silently to defaults if endpoint unavailable
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      loadDropdownOptions();
    }
  }, [authLoading, user, loadDropdownOptions]);

  const loansPayableOptions = managedOptions.loan_principal;
  const interestReceivedOptions = managedOptions.loan_interest;
  const finesOptions = managedOptions.loan_fines;
  const creditParticularsOptions = managedOptions.other_particulars;
  const searchParams = useSearchParams();

  // Return to Reports navigation
  const fromReport = searchParams.get('fromReport');
  const returnAccount = searchParams.get('returnAccount');
  const returnRecipient = searchParams.get('returnRecipient');
  const returnSubView = searchParams.get('returnSubView');
  const returnPeriod = searchParams.get('period');
  const returnYear = searchParams.get('year');
  const returnMonth = searchParams.get('month');
  const returnDate = searchParams.get('date');

  const reportTabName =
    fromReport === 'categories'
      ? 'Book of Accounts'
      : fromReport === 'statement_of_operations'
      ? 'Statement of Operations'
      : fromReport === 'financial_statement'
      ? 'Balance Sheet'
      : fromReport === 'bank_recon'
      ? 'Bank Recon'
      : fromReport === 'general_ledger'
      ? 'General Ledger'
      : fromReport === 'merchandise'
      ? 'Merchandise Sales & Profit'
      : 'Reports';

  const handleBackToReport = useCallback(() => {
    const p = new URLSearchParams();
    if (fromReport === 'bank_recon') {
      if (returnYear) p.set('year', returnYear);
      const qs = p.toString();
      router.push(`/dashboard/bank-recon${qs ? `?${qs}` : ''}`);
      return;
    }
    if (fromReport === 'general_ledger') {
      p.set('tab', 'general_ledger');
      if (returnYear) p.set('year', returnYear);
      if (returnMonth) p.set('month', returnMonth);
      if (returnAccount) p.set('tAccount', returnAccount);
      router.push(`/dashboard/bank-recon?${p.toString()}`);
      return;
    }
    p.set('tab', fromReport || 'statement_of_operations');
    if (returnSubView) p.set('subview', returnSubView);
    if (returnAccount) p.set('account', returnAccount);
    if (returnRecipient) p.set('recipient', returnRecipient);
    if (returnPeriod) p.set('period', returnPeriod);
    if (returnYear) p.set('year', returnYear);
    if (returnMonth) p.set('month', returnMonth);
    if (returnDate) p.set('date', returnDate);
    router.push(`/dashboard/reports?${p.toString()}`);
  }, [fromReport, returnSubView, returnAccount, returnRecipient, returnPeriod, returnYear, returnMonth, returnDate, router]);

  const renderBackToReportButton = (compact = false) => {
    if (!fromReport) return null;
    return (
      <button
        type="button"
        onClick={handleBackToReport}
        className={`inline-flex items-center gap-1.5 ${compact ? 'px-3' : 'px-3.5'} py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-700 shadow-2xs transition-all cursor-pointer`}
        title={compact ? `Return directly to ${reportTabName} modal` : undefined}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {compact ? (
          <>
            <span className="hidden sm:inline">Back to</span>
            <span className="max-w-[200px] truncate">{returnAccount || returnRecipient || reportTabName}</span>
          </>
        ) : (
          <span>Back to {reportTabName}{returnAccount ? ` (${returnAccount})` : returnRecipient ? ` (${returnRecipient})` : ''}</span>
        )}
      </button>
    );
  };

  // Role Guard: Staff & Admin Only
  const isAdmin = user?.role === 'admin';
  const isAdminOrStaff = user?.role === 'admin' || user?.role === 'staff';

  useEffect(() => {
    if (!authLoading && user && !isAdminOrStaff) {
      router.push('/dashboard');
    }
  }, [user, authLoading, isAdminOrStaff, router]);

  // Active Tab: Defaults to 'all' for consolidated overview, identical to Disbursement
  const [activeTab, setActiveTab] = useState<CollectionTab>('all');
  const currentTabConfig = COLLECTION_TABS.find(t => t.id === activeTab) || COLLECTION_TABS[0];
  const [billingSheetItem, setBillingSheetItem] = useState<CollectionItem | null>(null);

  // Support ?tab= and ?search= URL query param (e.g. ?tab=billing or ?search=OR#2499)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'billing' || tabParam === 'credit' || tabParam === 'sales_services' || tabParam === 'all') {
        setActiveTab(tabParam as CollectionTab);
      }
      const searchParam = params.get('search') || params.get('q') || params.get('or_no');
      if (searchParam) {
        setSearchQuery(searchParam);
        if (!tabParam) setActiveTab('all');
      }
    }
  }, []);

  // Stored collections (100% PostgreSQL database-driven)
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(true);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [vaultDepositsMap, setVaultDepositsMap] = useState<Record<string, { mbtc_from_vault: number; bdo_from_vault: number; mbtc_confirmed?: boolean; bdo_confirmed?: boolean; updated_by?: string | null }>>({});
  const [savingVaultDeposit, setSavingVaultDeposit] = useState<'mbtc' | 'bdo' | null>(null);
  const rowCounterRef = useRef(0);

  const fetchVaultDeposits = async () => {
    try {
      const res = await api.get('/collections/vault-deposits', { params: { _t: Date.now() } });
      if (res.data?.success && res.data?.data) {
        setVaultDepositsMap(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load vault deposits:', err);
    }
  };

  // Fetch collections strictly from server database
  const fetchCollections = async () => {
    try {
      setLoadingCollections(true);
      fetchVaultDeposits();
      const res = await api.get('/collections', { params: { _t: Date.now() } });
      const serverItems: CollectionItem[] = (res.data?.data || []).map((col: CollectionItem) => {
        let cleanDate = col.date;
        if (cleanDate) {
          if (cleanDate.includes('-')) {
            const parts = cleanDate.split('T')[0].split('-');
            if (parts.length >= 3 && parts[0].length === 4 && Number(parts[0]) < 2026) {
              cleanDate = `2026-${parts[1]}-${parts[2]}`;
            }
          } else if (cleanDate.includes('/')) {
            const parts = cleanDate.split('/');
            if (parts.length === 3) {
              if (parts[2].length === 4 && Number(parts[2]) < 2026) {
                cleanDate = `${parts[0]}/${parts[1]}/2026`;
              } else if (parts[0].length === 4 && Number(parts[0]) < 2026) {
                cleanDate = `2026/${parts[1]}/${parts[2]}`;
              }
            }
          }
        }
        let stat = col.status;
        if ((!stat || stat === 'completed' || stat === 'pending') && cleanDate) {
          const parsed = parseCollectionDate(cleanDate);
          if (parsed.year === '2026' && parsed.month !== null && parsed.month <= 9) {
            const tab = (col.tab || '').toLowerCase().trim();
            if (tab === 'sales' || tab === 'services' || tab === 'sales_services') {
              stat = 'Cash in MBTC';
            } else if (tab === 'credit' || tab === 'billing') {
              stat = 'Cash in BDO';
            }
          }
        }
        return { ...col, date: cleanDate, status: stat };
      });
      setCollections(serverItems);
    } catch (err: any) {
      console.error('Failed to load collections from database:', err);
      setActionFeedback({ type: 'error', message: 'Failed to load collections from database.' });
      setTimeout(() => setActionFeedback(null), 5000);
    } finally {
      setLoadingCollections(false);
    }
  };

  useEffect(() => {
    // Clear any legacy localStorage collection cache so everything is 100% database-driven
    if (typeof window !== 'undefined') {
      localStorage.removeItem('uc_coop_collections');
    }
    fetchCollections();
  }, []);

  // Filter & Toolbar States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedRemarks, setSelectedRemarks] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('2026');
  const [selectedMonth, setSelectedMonth] = useState<string | number>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<'or_no' | 'date'>('or_no');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isCustomBank, setIsCustomBank] = useState(false);

  // Available years dynamically discovered from collection dates
  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>();
    yearsSet.add('2026');
    collections.forEach(c => {
      const parsed = parseCollectionDate(c.date);
      if (parsed.year && Number(parsed.year) > 1990 && Number(parsed.year) < 2100) {
        yearsSet.add(parsed.year);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b.localeCompare(a));
  }, [collections]);

  // Activity map per month (0..11) for currently selected year
  const monthActivity = useMemo(() => {
    const act: Record<number, boolean> = {};
    collections.forEach(c => {
      const parsed = parseCollectionDate(c.date);
      if (parsed.month !== null && (selectedYear === 'all' || parsed.year === selectedYear)) {
        act[parsed.month] = true;
      }
    });
    return act;
  }, [collections, selectedYear]);

  // Future month disable rule (e.g. December disabled until Dec 1 for 2026)
  const isMonthDisabled = useCallback((mIdx: number) => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth(); // 0 = Jan, 10 = Nov, 11 = Dec
    const yr = selectedYear === 'all' ? curYear : parseInt(selectedYear, 10);

    if (yr > curYear) return true;
    if (yr === curYear && mIdx > curMonth) return true;
    if (yr === 2026 && mIdx > 10 && (curYear < 2026 || (curYear === 2026 && curMonth < 11))) {
      return true;
    }
    return false;
  }, [selectedYear]);

  // Safeguard: if active month filter is disabled, revert to 'all'
  useEffect(() => {
    if (typeof selectedMonth === 'number' && isMonthDisabled(selectedMonth)) {
      setSelectedMonth('all');
    }
  }, [selectedMonth, isMonthDisabled]);

  // Pagination States
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(10);
  const [isExpandedAll, setIsExpandedAll] = useState(false);

  // Selected item for detail view modal
  const [selectedItemForModal, setSelectedItemForModal] = useState<CollectionItem | null>(null);
  const [inventoryReturnContext, setInventoryReturnContext] = useState<{
    month: number;
    year: number;
    item_name: string;
    size: string;
  } | null>(null);
  const [pendingInventoryRestore, setPendingInventoryRestore] = useState<{
    month: number;
    year: number;
    item_name: string;
    size: string;
  } | null>(null);

  // Edit & Seal/File Modal States (Admin Only)
  const [editingItem, setEditingItem] = useState<CollectionItem | null>(null);
  const [editFormData, setEditFormData] = useState<any>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isEditOverride, setIsEditOverride] = useState(false);
  const isEditLocked = isCollectionSealed(editingItem) && !isEditOverride;
  const [isEditCustomBank, setIsEditCustomBank] = useState(false);
  const [isEditMemberDropdownOpen, setIsEditMemberDropdownOpen] = useState(false);
  const editMemberComboboxRef = useRef<HTMLDivElement>(null);

  // Item currently being printed as an Acknowledgement Receipt
  const [printingReceipt, setPrintingReceipt] = useState<CollectionItem | null>(null);

  const handlePrintReceipt = (item: CollectionItem) => {
    setPrintingReceipt(item);
    const cleanup = () => {
      window.removeEventListener('afterprint', cleanup);
      setTimeout(() => setPrintingReceipt(null), 300);
    };
    window.addEventListener('afterprint', cleanup);
    // Give React a moment to mount the print portal (and load the logo) before printing
    setTimeout(() => window.print(), 300);
  };

  // Current user display name
  const currentUserDisplayName = user?.profile?.first_name
    ? `${user.profile.first_name} ${user.profile.last_name || ''}`.trim()
    : (user?.username || 'Chinnette Lamoste');

  // Modals state
  const [mounted, setMounted] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBillingRecordMode, setIsBillingRecordMode] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<CollectionItem | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [isSealModalOpen, setIsSealModalOpen] = useState(false);

  // Pre-loaded members list for Member Name dropdown & automatic Member ID
  const [membersList, setMembersList] = useState<MemberOption[]>([]);
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);
  const memberComboboxRef = useRef<HTMLDivElement>(null);

  // Sales Registry catalog state for top KPI header cards when on Sales Registry tab and auto-fill in collections
  const [salesCatalogItems, setSalesCatalogItems] = useState<any[]>([]);
  const [onlyMissingCost, setOnlyMissingCost] = useState(false);

  const isMerchCostCheckable = useCallback((it: any) => {
    if (!it) return false;
    if (String(it.item_type || '').toLowerCase() === 'service') return false;
    const name = String(it.item || it.item_name || '').trim();
    if (!name) return false;
    if (/^(wifi|water|gcash|bonggo|locker(\s*deposit)?|key\s*duplicate|photocopy|print(?:ing)?|hardbound|lamination|(?:id\s*photo|photo\s*id)(?:\s*2x2)?|2x2|notarial|scoresheet|toga|alteration|service)/i.test(name)) {
      return false;
    }
    const sp = parseFloat(String(it.selling_price || it.unit_price || 0)) || 0;
    const rev = parseFloat(String(it.revenue || 0)) || 0;
    return sp > 0 || rev > 0;
  }, []);

  const hasMissingMerchCost = useCallback((item: CollectionItem) => {
    if (!['sales', 'sales_services'].includes(item.tab)) return false;
    if (!Array.isArray(item.items) || item.items.length === 0) return false;
    return item.items.some((it: any) => isMerchCostCheckable(it) && (parseFloat(String(it.cost_price || 0)) || 0) <= 0);
  }, [isMerchCostCheckable]);

  const missingCostCount = useMemo(() => {
    return collections.filter(hasMissingMerchCost).length;
  }, [collections, hasMissingMerchCost]);
  const serviceDropdownSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ item: string; description?: string }> = [];
    for (const c of salesCatalogItems) {
      if (!['services', 'coop services'].includes(String(c.category || '').trim().toLowerCase())) continue;
      const item = String(c.item_name || '').trim();
      if (!item) continue;
      const rawDesc = String(c.description || '').trim();
      const description = rawDesc && rawDesc !== '—' ? rawDesc : '';
      const key = `${item.toLowerCase()}:::${description.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        options.push({ item, description });
      }
    }
    return options.length > 0 ? options : SERVICE_SUGGESTIONS.map(s => ({ item: s, description: '' }));
  }, [salesCatalogItems]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Fetch sales catalog on mount so it's instantly available for recording collections across all tabs
  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const res = await api.get('/collections/catalog');
        const data = res.data?.data || [];
        setSalesCatalogItems(data);
      } catch (err) {
        console.error('Failed to prefetch sales registry catalog:', err);
      }
    };
    fetchCatalog();
  }, []);

  // Fetch official members list on mount (deduplicated by member_no and normalized name)
  useEffect(() => {
    const fetchMembers = async () => {
      try {
        const res = await api.get('/members');
        const data = res.data?.data || [];
        const seenMemberNos = new Set<string>();
        const seenNames = new Set<string>();
        const mapped: MemberOption[] = [];

        for (const m of data) {
          const isStaffOrAdminRole = m.user_role === 'admin' || m.user_role === 'staff' || m.user_role === 'manager';
          const memberNo = String(m.member_no || m.member_id || '').trim();
          const isStaffOrAdminNo = memberNo.startsWith('ADM-') || memberNo.startsWith('STF-');
          if (isStaffOrAdminRole || isStaffOrAdminNo) continue;

          const fullName = `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.name || m.full_name || 'Member';
          const normName = fullName.toLowerCase().replace(/\s+/g, ' ').trim();
          const normNo = memberNo.toLowerCase();

          if (normNo && seenMemberNos.has(normNo)) continue;
          if (seenNames.has(normName)) continue;

          if (normNo) seenMemberNos.add(normNo);
          seenNames.add(normName);

          mapped.push({
            id: String(m.id),
            name: fullName,
            member_no: memberNo,
          });
        }

        setMembersList(mapped);
      } catch (err) {
        console.error('Failed to load members from api:', err);
        const fallback: MemberOption[] = [];
        const seenNos = new Set<string>();
        const seenNames = new Set<string>();
        collections.forEach(col => {
          const name = String(col.payor_name || '').trim();
          const memberNo = String(col.member_id || '').trim();
          if (!name) return;
          const normName = name.toLowerCase().replace(/\s+/g, ' ');
          const normNo = memberNo.toLowerCase();
          if ((normNo && seenNos.has(normNo)) || seenNames.has(normName)) return;
          if (normNo) seenNos.add(normNo);
          seenNames.add(normName);
          fallback.push({
            id: `col-${name}`,
            name,
            member_no: memberNo,
          });
        });
        setMembersList(fallback);
      }
    };
    fetchMembers();
  }, []);

  // Click outside to close member dropdown
  useEffect(() => {
    if (!isMemberDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (memberComboboxRef.current && !memberComboboxRef.current.contains(e.target as Node)) {
        setIsMemberDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMemberDropdownOpen]);

  // Click outside to close edit member dropdown
  useEffect(() => {
    if (!isEditMemberDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (editMemberComboboxRef.current && !editMemberComboboxRef.current.contains(e.target as Node)) {
        setIsEditMemberDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isEditMemberDropdownOpen]);

  // Form Data for adding a new collection
  const [formData, setFormData] = useState({
    tab: 'credit' as 'credit' | 'sales_services',
    sales_service_type: 'merchandise' as 'merchandise' | 'service',
    date: new Date().toISOString().split('T')[0],
    or_no: '',
    payor_name: '',
    member_id: '',
    // Credit Multi-Loan
    loans: [
      {
        id: 'loan-1',
        loan_account: 'Loans Receivable - Salary',
        principal_amount: '',
        interest_account: 'Interest Received - Salary',
        interest_amount: '',
        fines_account: 'Fines - Salary',
        fines_amount: '',
      }
    ] as FormLoanEntry[],
    loan_account: 'Loans Receivable - Salary',
    principal_amount: '',
    interest_account: 'Interest Received - Salary',
    interest_amount: '',
    fines_account: 'Fines - Salary',
    fines_amount: '',
    common_share_amount: '',
    membership_fee: '',
    billing_amount: '',
    other_category: 'Insurance Payment',
    particulars_amount: '',
    // Sales
    items: [
      {
        id: 'item-1',
        item: '',
        description: '',
        size: '',
        quantity: '1',
        cost_price: '',
        selling_price: '',
        revenue: 0,
        gross_profit: 0
      }
    ] as CollectionMerchandiseItem[],
    item_name: '',
    item_category: 'Uniform',
    quantity: '1',
    unit_price: '',
    // Services (Multi-row table)
    service_items: [
      {
        id: 'svc-1',
        item_type: 'service' as const,
        item: '',
        description: '',
        size: '',
        quantity: '1',
        cost_price: '0',
        selling_price: '',
        revenue: 0,
        gross_profit: 0
      }
    ] as CollectionMerchandiseItem[],
    service_type: 'Photocopying Services',
    service_copies: '1',
    service_rate: '',
    // Common
    amount: '',
    payment_method: 'Hand in' as PaymentMethod,
    reference_no: '',
    bank_name: '',
    status: 'Cash in vault' as any,
    remarks: 'edit',
    collected_by: 'CHINNETTE A. LAMOSTE'
  });

  // Merchandise Item Handlers for Create Modal
  const handleAddItem = () => {
    setFormData(prev => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }
      ]
    }));
  };

  const handleAddMultipleItems = (count: number = 1) => {
    setFormData(prev => ({
      ...prev,
      items: [
        ...prev.items,
        ...Array.from({ length: count }, (_, i) => ({
          id: `item-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }))
      ]
    }));
  };

  const handleRemoveItem = (index: number) => {
    setFormData(prev => {
      if (prev.items.length <= 1) {
        return {
          ...prev,
          items: [{
            id: `item-${Date.now()}`,
            item: '',
            description: '',
            size: '',
            quantity: '1',
            cost_price: '',
            selling_price: '',
            revenue: 0,
            gross_profit: 0
          }]
        };
      }
      return {
        ...prev,
        items: prev.items.filter((_, i) => i !== index)
      };
    });
  };

  const handleItemFieldChange = (index: number, field: keyof CollectionMerchandiseItem, value: string) => {
    setFormData(prev => {
      const updated = prev.items.map((it, i) => {
        if (i !== index) return it;
        const updatedItem = { ...it, [field]: value };
        const q = parseFloat(String(field === 'quantity' ? value : updatedItem.quantity)) || 0;
        const cp = parseFloat(String(field === 'cost_price' ? value : updatedItem.cost_price)) || 0;
        const sp = parseFloat(String(field === 'selling_price' ? value : updatedItem.selling_price)) || 0;
        const revenue = q * sp;
        const gross_profit = revenue - (q * cp);
        return {
          ...updatedItem,
          revenue,
          gross_profit
        };
      });
      return {
        ...prev,
        items: updated
      };
    });
  };

  // Handler when selecting an item from the Sales Registry catalog in Record New Collection
  const handleSelectCatalogItem = (index: number, catItem: any) => {
    setFormData(prev => {
      const currentItems = [...prev.items];
      const it = currentItems[index] || {};
      const q = parseFloat(String(it.quantity)) > 0 ? parseFloat(String(it.quantity)) : 1;
      const cp = parseFloat(String(catItem.cost_price || 0)) || 0;
      const sp = parseFloat(String(catItem.selling_price || 0)) || 0;
      const revenue = q * sp;
      const gross_profit = revenue - (q * cp);

      currentItems[index] = {
        ...it,
        item: catItem.item_name || '',
        description: catItem.description || catItem.category || '',
        size: catItem.size || '',
        quantity: String(q),
        cost_price: String(catItem.cost_price ?? 0),
        selling_price: String(catItem.selling_price ?? 0),
        revenue,
        gross_profit
      };

      return {
        ...prev,
        items: currentItems
      };
    });
  };

  // Handler when size is changed or selected, auto-updating variant pricing if found in catalog
  const handleItemSizeChange = (index: number, newSize: string) => {
    setFormData(prev => {
      const currentItems = [...prev.items];
      const it = currentItems[index] || {};
      const itName = (it.item || '').trim().toLowerCase();
      const nSize = newSize.trim().toLowerCase();

      // Check if catalog has variant with this item name and size
      const variant = salesCatalogItems.find(c =>
        (c.item_name || '').trim().toLowerCase() === itName &&
        (c.size || '').trim().toLowerCase() === nSize &&
        (!it.description || !c.description || (c.description || '').trim().toLowerCase() === (it.description || '').trim().toLowerCase())
      ) || salesCatalogItems.find(c =>
        (c.item_name || '').trim().toLowerCase() === itName &&
        (c.size || '').trim().toLowerCase() === nSize
      );

      const q = parseFloat(String(it.quantity)) || 1;
      const cp = variant ? (parseFloat(String(variant.cost_price || 0)) || 0) : (parseFloat(String(it.cost_price || 0)) || 0);
      const sp = variant ? (parseFloat(String(variant.selling_price || 0)) || 0) : (parseFloat(String(it.selling_price || 0)) || 0);
      const revenue = q * sp;
      const gross_profit = revenue - (q * cp);

      currentItems[index] = {
        ...it,
        size: newSize,
        ...(variant ? {
          cost_price: String(variant.cost_price ?? 0),
          selling_price: String(variant.selling_price ?? 0),
          ...(variant.description ? { description: variant.description } : {})
        } : {}),
        revenue,
        gross_profit
      };

      return {
        ...prev,
        items: currentItems
      };
    });
  };

  // Service Item Handlers for Create Modal
  const handleAddServiceItem = () => {
    setFormData(prev => ({
      ...prev,
      service_items: [
        ...(prev.service_items || []),
        {
          id: `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          item_type: 'service',
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '0',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }
      ]
    }));
  };

  const handleAddMultipleServiceItems = (count: number = 5) => {
    setFormData(prev => ({
      ...prev,
      service_items: [
        ...(prev.service_items || []),
        ...Array.from({ length: count }).map((_, idx) => ({
          id: `svc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          item_type: 'service' as const,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '0',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }))
      ]
    }));
  };

  const handleRemoveServiceItem = (index: number) => {
    setFormData(prev => {
      const list = prev.service_items || [];
      if (list.length <= 1) {
        return {
          ...prev,
          service_items: [{
            id: `svc-${Date.now()}`,
            item_type: 'service',
            item: '',
            description: '',
            size: '',
            quantity: '1',
            cost_price: '0',
            selling_price: '',
            revenue: 0,
            gross_profit: 0
          }]
        };
      }
      return {
        ...prev,
        service_items: list.filter((_, i) => i !== index)
      };
    });
  };

  const handleServiceItemFieldChange = (index: number, field: keyof CollectionMerchandiseItem, value: string) => {
    setFormData(prev => {
      const updated = (prev.service_items || []).map((it, i) => {
        if (i !== index) return it;
        const updatedItem = { ...it, [field]: value };
        const q = parseFloat(String(field === 'quantity' ? value : updatedItem.quantity)) || 0;
        const sp = parseFloat(String(field === 'selling_price' ? value : updatedItem.selling_price)) || 0;
        return {
          ...updatedItem,
          item_type: 'service' as const,
          cost_price: '0',
          revenue: q * sp,
          gross_profit: 0
        };
      });
      return {
        ...prev,
        service_items: updated
      };
    });
  };

  // Handler for updating a specific loan entry field and synchronizing interest/fines accounts
  const handleLoanFieldChange = (index: number, field: keyof FormLoanEntry, value: string) => {
    setFormData(prev => {
      const updatedLoans = prev.loans.map((loan, i) => {
        if (i !== index) return loan;
        if (field === 'loan_account') {
          const suffix = value.replace(/^Loans (?:Payable|Receivable)\s*-\s*/, '');
          const matchingInterest = `Interest Received - ${suffix}`;
          const matchingFines = `Fines - ${suffix}`;
          return {
            ...loan,
            loan_account: value,
            interest_account: interestReceivedOptions.some(o => o.value === matchingInterest)
              ? matchingInterest
              : loan.interest_account,
            fines_account: finesOptions.some(o => o.value === matchingFines)
              ? matchingFines
              : loan.fines_account,
          };
        }
        return { ...loan, [field]: value };
      });

      return {
        ...prev,
        loans: updatedLoans,
        loan_account: updatedLoans[0]?.loan_account || '',
        principal_amount: updatedLoans[0]?.principal_amount || '',
        interest_account: updatedLoans[0]?.interest_account || '',
        interest_amount: updatedLoans[0]?.interest_amount || '',
        fines_account: updatedLoans[0]?.fines_account || '',
        fines_amount: updatedLoans[0]?.fines_amount || '',
      };
    });
  };

  // Add another loan entry
  const handleAddLoan = () => {
    setFormData(prev => {
      const usedAccounts = prev.loans.map(l => l.loan_account);
      const nextOpt = loansPayableOptions.find(opt => !usedAccounts.includes(opt.value)) || loansPayableOptions[0];
      const suffix = nextOpt.value.replace(/^Loans (?:Payable|Receivable)\s*-\s*/, '');
      const matchingInterest = `Interest Received - ${suffix}`;
      const matchingFines = `Fines - ${suffix}`;

      const newEntry: FormLoanEntry = {
        id: `loan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        loan_account: nextOpt.value,
        principal_amount: '',
        interest_account: matchingInterest,
        interest_amount: '',
        fines_account: matchingFines,
        fines_amount: '',
      };

      return {
        ...prev,
        loans: [...prev.loans, newEntry],
      };
    });
  };

  // Remove a loan entry
  const handleRemoveLoan = (index: number) => {
    setFormData(prev => {
      if (prev.loans.length <= 1) return prev;
      const updatedLoans = prev.loans.filter((_, i) => i !== index);
      return {
        ...prev,
        loans: updatedLoans,
        loan_account: updatedLoans[0]?.loan_account || '',
        principal_amount: updatedLoans[0]?.principal_amount || '',
        interest_account: updatedLoans[0]?.interest_account || '',
        interest_amount: updatedLoans[0]?.interest_amount || '',
        fines_account: updatedLoans[0]?.fines_account || '',
        fines_amount: updatedLoans[0]?.fines_amount || '',
      };
    });
  };

  // Legacy single loan handler for backward compatibility
  const handleLoanAccountChange = (val: string) => {
    handleLoanFieldChange(0, 'loan_account', val);
  };

  // Filtered members based on typed input
  const filteredMembers = useMemo(() => {
    const q = (formData.payor_name || '').toLowerCase().trim();
    if (!q) return membersList;
    return membersList.filter(
      m => m.name.toLowerCase().includes(q) || (m.member_no && m.member_no.toLowerCase().includes(q))
    );
  }, [membersList, formData.payor_name]);

  const handleMemberNameChange = (val: string) => {
    // Automatically match member ID if entered name matches an existing member
    const matched = membersList.find(m => m.name.toLowerCase() === val.trim().toLowerCase());
    setFormData(prev => ({
      ...prev,
      payor_name: val,
      member_id: matched ? (matched.member_no || prev.member_id) : prev.member_id,
    }));
    setIsMemberDropdownOpen(true);
  };

  const handleSelectMember = (member: MemberOption) => {
    setFormData(prev => ({
      ...prev,
      payor_name: member.name,
      member_id: member.member_no || '',
    }));
    setIsMemberDropdownOpen(false);
  };

  // Filtered members for Edit Modal
  const editFilteredMembers = useMemo(() => {
    const q = (editFormData?.payor_name || '').toLowerCase().trim();
    if (!q) return membersList;
    return membersList.filter(
      m => m.name.toLowerCase().includes(q) || (m.member_no && m.member_no.toLowerCase().includes(q))
    );
  }, [membersList, editFormData?.payor_name]);

  const handleEditMemberNameChange = (val: string) => {
    const matched = membersList.find(m => m.name.toLowerCase() === val.trim().toLowerCase());
    setEditFormData((prev: any) => ({
      ...prev,
      payor_name: val,
      member_id: matched ? (matched.member_no || prev?.member_id) : prev?.member_id,
    }));
    setIsEditMemberDropdownOpen(true);
  };

  const handleSelectEditMember = (member: MemberOption) => {
    setEditFormData((prev: any) => ({
      ...prev,
      payor_name: member.name,
      member_id: member.member_no || '',
    }));
    setIsEditMemberDropdownOpen(false);
  };

  // Open Edit & Seal/File Modal (Admin Only)
  const handleOpenEditModal = (item: CollectionItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    let initialLoans: FormLoanEntry[] = [];
    if (item.loans && item.loans.length > 0) {
      initialLoans = item.loans
        .filter(l => !/shared\s*capital|share\s*capital|fixed\s*deposit|common\s*share/i.test(l.loan_account || ''))
        .map((l, idx) => ({
          id: `edit-loan-${idx}-${Date.now()}`,
          loan_account: normalizeLoanAccountName(l.loan_account) || 'Loans Receivable - Salary',
          principal_amount: l.principal_amount ? String(l.principal_amount) : '',
          interest_account: l.interest_account || 'Interest Received - Salary',
          interest_amount: l.interest_amount ? String(l.interest_amount) : '',
          fines_account: l.fines_account || 'Fines - Salary',
          fines_amount: l.fines_amount ? String(l.fines_amount) : '',
        }));
    }

    if (initialLoans.length === 0 && item.tab === 'credit') {
      const isLegacyShareCapital = /shared\s*capital|share\s*capital|fixed\s*deposit|common\s*share/i.test(item.loan_account || '');
      initialLoans = [
        {
          id: `edit-loan-0-${++rowCounterRef.current}`,
          loan_account: isLegacyShareCapital ? 'Loans Receivable - Salary' : (normalizeLoanAccountName(item.loan_account) || 'Loans Receivable - Salary'),
          principal_amount: isLegacyShareCapital ? '' : (item.principal_amount ? String(item.principal_amount) : ''),
          interest_account: isLegacyShareCapital ? 'Interest Received - Salary' : (item.interest_account || 'Interest Received - Salary'),
          interest_amount: isLegacyShareCapital ? '' : (item.interest_amount ? String(item.interest_amount) : ''),
          fines_account: isLegacyShareCapital ? 'Fines - Salary' : (item.fines_account || 'Fines - Salary'),
          fines_amount: isLegacyShareCapital ? '' : (item.fines_amount ? String(item.fines_amount) : ''),
        }
      ];
    } else if (initialLoans.length === 0) {
      initialLoans = [
        {
          id: `edit-loan-0-${++rowCounterRef.current}`,
          loan_account: 'Loans Receivable - Salary',
          principal_amount: '',
          interest_account: 'Interest Received - Salary',
          interest_amount: '',
          fines_account: 'Fines - Salary',
          fines_amount: '',
        }
      ];
    }

    const legacyShareAmt = (item.tab === 'credit' && /shared\s*capital|share\s*capital|fixed\s*deposit|common\s*share/i.test(item.loan_account || ''))
      ? (item.principal_amount || item.amount || 0)
      : 0;
    const resolvedCommonShare = (item.common_share_amount && item.common_share_amount > 0)
      ? item.common_share_amount
      : legacyShareAmt;

    const isCustom = item.payment_method === 'Cheque' && item.bank_name
      ? !BANK_OPTIONS.some(b => b.value === item.bank_name)
      : false;
    setIsEditCustomBank(isCustom);

    const allRawItems = (item.items && item.items.length > 0) ? item.items : [];
    const merchRaw = allRawItems.filter(it => !isServiceCollectionItem(it));
    const serviceRaw = allRawItems.filter(it => isServiceCollectionItem(it));

    const mapItem = (it: any, idx: number, prefix: string, forceService: boolean): CollectionMerchandiseItem => {
      const q = parseFloat(String(it.quantity || 1)) || 1;
      const cp = forceService ? 0 : (parseFloat(String(it.cost_price || 0)) || 0);
      const sp = parseFloat(String(it.selling_price ?? it.unit_price ?? 0)) || 0;
      const rev = it.revenue !== undefined ? Number(it.revenue) : (q * sp);
      return {
        id: it.id || `${prefix}-${idx}-${Date.now()}`,
        item_type: forceService ? 'service' : 'merchandise',
        item: it.item || it.item_name || '',
        description: it.description || it.item_category || '',
        size: it.size || '',
        quantity: String(it.quantity || 1),
        cost_price: forceService ? '0' : (it.cost_price !== undefined ? String(it.cost_price) : ''),
        selling_price: it.selling_price !== undefined ? String(it.selling_price) : String(it.unit_price || ''),
        revenue: rev,
        gross_profit: forceService ? 0 : (it.gross_profit !== undefined ? Number(it.gross_profit) : (rev - (q * cp)))
      };
    };

    const initialItems: CollectionMerchandiseItem[] = merchRaw.length > 0
      ? merchRaw.map((it, idx) => mapItem(it, idx, 'edit-item', false))
      : (!allRawItems.length && item.item_name && !isServiceCollectionItem({ item: item.item_name }))
      ? [{
          id: `edit-item-0-${++rowCounterRef.current}`,
          item_type: 'merchandise',
          item: item.item_name || '',
          description: item.item_category || '',
          size: (item as any).size || '',
          quantity: item.quantity ? String(item.quantity) : '1',
          cost_price: (item as any).cost_price ? String((item as any).cost_price) : '',
          selling_price: item.unit_price ? String(item.unit_price) : ((item as any).selling_price ? String((item as any).selling_price) : ''),
          revenue: (parseFloat(String(item.quantity || 1)) || 1) * (parseFloat(String(item.unit_price || 0)) || 0),
          gross_profit: ((parseFloat(String(item.quantity || 1)) || 1) * (parseFloat(String(item.unit_price || 0)) || 0)) - ((parseFloat(String(item.quantity || 1)) || 1) * (parseFloat(String((item as any).cost_price || 0)) || 0))
        }]
      : [{
          id: `edit-item-0-${++rowCounterRef.current}`,
          item_type: 'merchandise',
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }];

    const initialServiceItems: CollectionMerchandiseItem[] = serviceRaw.length > 0
      ? serviceRaw.map((it, idx) => mapItem(it, idx, 'edit-svc', true))
      : (item.service_type || item.tab === 'services')
      ? [{
          id: `edit-svc-0-${++rowCounterRef.current}`,
          item_type: 'service',
          item: item.service_type || '',
          description: '',
          size: '',
          quantity: item.service_copies ? String(item.service_copies) : '1',
          cost_price: '0',
          selling_price: item.service_rate ? String(item.service_rate) : (item.amount ? String(item.amount) : ''),
          revenue: (parseFloat(String(item.service_copies || 1)) || 1) * (parseFloat(String(item.service_rate || item.amount || 0)) || 0),
          gross_profit: 0
        }]
      : [{
          id: `edit-svc-0-${++rowCounterRef.current}`,
          item_type: 'service',
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '0',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }];

    const hasMerchData = initialItems.some(it => it.item.trim().length > 0 || (parseFloat(String(it.selling_price)) || 0) > 0);
    const hasServiceData = initialServiceItems.some(it => it.item.trim().length > 0 || (parseFloat(String(it.selling_price)) || 0) > 0);
    const isService = !hasMerchData && (hasServiceData || item.tab === 'services');

    const initialEditFormData = {
      id: item.id,
      tab: (item.tab === 'sales' || item.tab === 'services') ? 'sales_services' : item.tab,
      sales_service_type: isService ? 'service' : 'merchandise',
      date: item.date ? item.date.split('T')[0] : new Date().toISOString().split('T')[0],
      or_no: item.or_no || '',
      payor_name: item.payor_name || '',
      member_id: item.member_id || '',
      loans: initialLoans,
      loan_account: normalizeLoanAccountName(item.loan_account) || 'Loans Receivable - Salary',
      principal_amount: item.principal_amount ? String(item.principal_amount) : '',
      interest_account: item.interest_account || 'Interest Received - Salary',
      interest_amount: item.interest_amount ? String(item.interest_amount) : '',
      fines_account: item.fines_account || 'Fines - Salary',
      fines_amount: item.fines_amount ? String(item.fines_amount) : '',
      common_share_amount: resolvedCommonShare ? String(resolvedCommonShare) : '',
      membership_fee: item.membership_fee ? String(item.membership_fee) : '',
      billing_amount: item.billing_amount ? String(item.billing_amount) : '',
      other_category: item.other_category && creditParticularsOptions.some(o => o.value === item.other_category)
        ? item.other_category
        : 'Insurance Payment',
      particulars_amount: item.particulars_amount ? String(item.particulars_amount) : '',
      items: initialItems,
      service_items: initialServiceItems,
      item_name: item.item_name || '',
      item_category: item.item_category || 'Uniform',
      quantity: item.quantity ? String(item.quantity) : '1',
      unit_price: item.unit_price ? String(item.unit_price) : '',
      service_type: item.service_type || 'Photocopying Services',
      service_copies: item.service_copies ? String(item.service_copies) : '1',
      service_rate: item.service_rate ? String(item.service_rate) : '',
      amount: item.amount ? String(item.amount) : '',
      payment_method: item.payment_method || 'Hand in',
      reference_no: item.reference_no || '',
      bank_name: item.bank_name || '',
      status: item.status || 'Cash in vault',
      remarks: item.remarks || (isCollectionSealed(item) ? 'sealed' : 'edit'),
      collected_by: item.collected_by || 'CHINNETTE A. LAMOSTE',
    };
    const editDraftKey = `uc_coop_draft_edit_collection_${item.id}`;
    const savedEditDraft = loadFormDraft<any>(editDraftKey);
    if (savedEditDraft?.data) {
      setEditFormData(savedEditDraft.data);
      setActionFeedback({
        type: 'success',
        message: `Restored your unsaved edit draft for Receipt #${item.or_no}.`
      });
      setTimeout(() => setActionFeedback(null), 4000);
    } else {
      setEditFormData(initialEditFormData);
    }

    setIsEditOverride(false);
    setEditingItem(item);
  };

  useEffect(() => {
    if (!editingItem || !editFormData) return;
    const timer = setTimeout(() => {
      saveFormDraft(`uc_coop_draft_edit_collection_${editingItem.id}`, editFormData);
    }, 400);
    return () => clearTimeout(timer);
  }, [editingItem, editFormData]);

  // Merchandise Item Handlers for Edit Modal
  const handleEditAddItem = () => {
    setEditFormData((prev: any) => ({
      ...prev,
      items: [
        ...(prev.items || []),
        {
          id: `edit-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }
      ]
    }));
  };

  const handleEditAddMultipleItems = (count: number = 1) => {
    setEditFormData((prev: any) => ({
      ...prev,
      items: [
        ...(prev.items || []),
        ...Array.from({ length: count }, (_, i) => ({
          id: `edit-item-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }))
      ]
    }));
  };

  const handleEditRemoveItem = (index: number) => {
    setEditFormData((prev: any) => {
      const currentItems = prev.items || [];
      if (currentItems.length <= 1) {
        return {
          ...prev,
          items: [{
            id: `edit-item-${Date.now()}`,
            item: '',
            description: '',
            size: '',
            quantity: '1',
            cost_price: '',
            selling_price: '',
            revenue: 0,
            gross_profit: 0
          }]
        };
      }
      return {
        ...prev,
        items: currentItems.filter((_: any, i: number) => i !== index)
      };
    });
  };

  const handleEditItemFieldChange = (index: number, field: keyof CollectionMerchandiseItem, value: string) => {
    setEditFormData((prev: any) => {
      const currentItems = prev.items || [];
      const updated = currentItems.map((it: any, i: number) => {
        if (i !== index) return it;
        const updatedItem = { ...it, [field]: value };
        const q = parseFloat(String(field === 'quantity' ? value : updatedItem.quantity)) || 0;
        const cp = parseFloat(String(field === 'cost_price' ? value : updatedItem.cost_price)) || 0;
        const sp = parseFloat(String(field === 'selling_price' ? value : updatedItem.selling_price)) || 0;
        const revenue = q * sp;
        const gross_profit = revenue - (q * cp);
        return {
          ...updatedItem,
          revenue,
          gross_profit
        };
      });
      return {
        ...prev,
        items: updated
      };
    });
  };

  // Handler when selecting an item from the Sales Registry catalog in Edit Collection
  const handleEditSelectCatalogItem = (index: number, catItem: any) => {
    setEditFormData((prev: any) => {
      const currentItems = [...(prev.items || [])];
      const it = currentItems[index] || {};
      const q = parseFloat(String(it.quantity)) > 0 ? parseFloat(String(it.quantity)) : 1;
      const cp = parseFloat(String(catItem.cost_price || 0)) || 0;
      const sp = parseFloat(String(catItem.selling_price || 0)) || 0;
      const revenue = q * sp;
      const gross_profit = revenue - (q * cp);

      currentItems[index] = {
        ...it,
        item: catItem.item_name || '',
        description: catItem.description || catItem.category || '',
        size: catItem.size || '',
        quantity: String(q),
        cost_price: String(catItem.cost_price ?? 0),
        selling_price: String(catItem.selling_price ?? 0),
        revenue,
        gross_profit
      };

      return {
        ...prev,
        items: currentItems
      };
    });
  };

  // Handler when size is changed or selected in Edit Collection, auto-updating variant pricing if found in catalog
  const handleEditItemSizeChange = (index: number, newSize: string) => {
    setEditFormData((prev: any) => {
      const currentItems = [...(prev.items || [])];
      const it = currentItems[index] || {};
      const itName = (it.item || '').trim().toLowerCase();
      const nSize = newSize.trim().toLowerCase();

      // Check if catalog has variant with this item name and size
      const variant = salesCatalogItems.find(c =>
        (c.item_name || '').trim().toLowerCase() === itName &&
        (c.size || '').trim().toLowerCase() === nSize &&
        (!it.description || !c.description || (c.description || '').trim().toLowerCase() === (it.description || '').trim().toLowerCase())
      ) || salesCatalogItems.find(c =>
        (c.item_name || '').trim().toLowerCase() === itName &&
        (c.size || '').trim().toLowerCase() === nSize
      );

      const q = parseFloat(String(it.quantity)) || 1;
      const cp = variant ? (parseFloat(String(variant.cost_price || 0)) || 0) : (parseFloat(String(it.cost_price || 0)) || 0);
      const sp = variant ? (parseFloat(String(variant.selling_price || 0)) || 0) : (parseFloat(String(it.selling_price || 0)) || 0);
      const revenue = q * sp;
      const gross_profit = revenue - (q * cp);

      currentItems[index] = {
        ...it,
        size: newSize,
        ...(variant ? {
          cost_price: String(variant.cost_price ?? 0),
          selling_price: String(variant.selling_price ?? 0),
          ...(variant.description ? { description: variant.description } : {})
        } : {}),
        revenue,
        gross_profit
      };

      return {
        ...prev,
        items: currentItems
      };
    });
  };

  // Service Item Handlers for Edit Modal
  const handleEditAddServiceItem = () => {
    setEditFormData((prev: any) => ({
      ...prev,
      service_items: [
        ...(prev.service_items || []),
        {
          id: `edit-svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          item_type: 'service',
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '0',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }
      ]
    }));
  };

  const handleEditAddMultipleServiceItems = (count: number = 5) => {
    setEditFormData((prev: any) => ({
      ...prev,
      service_items: [
        ...(prev.service_items || []),
        ...Array.from({ length: count }).map((_, idx) => ({
          id: `edit-svc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          item_type: 'service' as const,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '0',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }))
      ]
    }));
  };

  const handleEditRemoveServiceItem = (index: number) => {
    setEditFormData((prev: any) => {
      const list = prev.service_items || [];
      if (list.length <= 1) {
        return {
          ...prev,
          service_items: [{
            id: `edit-svc-${Date.now()}`,
            item_type: 'service',
            item: '',
            description: '',
            size: '',
            quantity: '1',
            cost_price: '0',
            selling_price: '',
            revenue: 0,
            gross_profit: 0
          }]
        };
      }
      return {
        ...prev,
        service_items: list.filter((_: any, i: number) => i !== index)
      };
    });
  };

  const handleEditTransferZeroCostToServices = () => {
    setEditFormData((prev: any) => {
      const currentMerch = prev.items || [];
      const toMove = currentMerch.filter(
        (it: any) =>
          (parseFloat(String(it.cost_price)) || 0) <= 0 &&
          (String(it.item || '').trim() !== '' || (parseFloat(String(it.selling_price)) || 0) > 0)
      );
      if (toMove.length === 0) return prev;

      const remainingMerch = currentMerch.filter((it: any) => !toMove.includes(it));
      const existingSvc = (prev.service_items || []).filter(
        (s: any) => String(s.item || '').trim() !== '' || (parseFloat(String(s.selling_price)) || 0) > 0
      );

      const movedAsServices = toMove.map((it: any) => {
        const descParts = [String(it.description || '').trim(), String(it.size || '').trim()].filter(Boolean);
        const q = parseFloat(String(it.quantity)) || 1;
        const sp = parseFloat(String(it.selling_price)) || 0;
        return {
          ...it,
          id: it.id || `edit-svc-xfer-${++rowCounterRef.current}`,
          item_type: 'service',
          description: descParts.join(' • '),
          size: '',
          cost_price: '0',
          revenue: q * sp,
          gross_profit: 0,
        };
      });

      const nextMerch =
        remainingMerch.length > 0
          ? remainingMerch
          : [{
              id: `edit-item-${++rowCounterRef.current}`,
              item_type: 'merchandise',
              item: '',
              description: '',
              size: '',
              quantity: '1',
              cost_price: '',
              selling_price: '',
              revenue: 0,
              gross_profit: 0,
            }];

      return {
        ...prev,
        items: nextMerch,
        service_items: [...existingSvc, ...movedAsServices],
      };
    });
  };

  const isLikelyMerchandiseInService = (it: any): boolean => {
    const name = String(it?.item || '').trim();
    if (!name) return false;
    const lower = name.toLowerCase();

    const catalogMerch = salesCatalogItems.some(
      c => (c.item_name || '').trim().toLowerCase() === lower && (c.category || '').trim().toLowerCase() !== 'coop services'
    );
    if (catalogMerch) return true;

    const catalogService = salesCatalogItems.some(
      c => (c.item_name || '').trim().toLowerCase() === lower && (c.category || '').trim().toLowerCase() === 'coop services'
    );
    if (catalogService) return false;

    if (/^(printing|locker|gcash|g-cash|wifi|wi-fi|water|photocopy|key duplicate|bookbind|lamination|clearance|delivery|id\b|membership|share capital|interest|fine|penalty|service)/i.test(lower)) {
      return false;
    }

    return /(button|cover\s*all|coverall|glove|handbag|hard\s*hat|hardhat|lanyard|shoe|uniform|gala|pershing|goggle|sock|belt|buckle|nameplate|patch|epaulette|scarf|polo|pants|skirt|blouse|shirt|jacket|apron|sling|tote|cap\b)/i.test(lower);
  };

  const convertServiceRowToMerchItem = (it: any) => {
    const name = String(it.item || '').trim();
    const lower = name.toLowerCase();
    const rawDesc = String(it.description || '').trim();
    const parts = rawDesc.split(/\s*•\s*/);
    let desc = rawDesc;
    let size = String(it.size || '').trim();

    if (!size && parts.length > 1) {
      size = parts[parts.length - 1].trim();
      desc = parts.slice(0, -1).join(' • ').trim();
    }

    const q = parseFloat(String(it.quantity)) || 1;
    const sp = parseFloat(String(it.selling_price)) || 0;

    const catalogMatches = salesCatalogItems.filter(
      c => (c.item_name || '').trim().toLowerCase() === lower && (c.category || '').trim().toLowerCase() !== 'coop services'
    );
    const matched =
      catalogMatches.find(c => size && (c.size || '').trim().toLowerCase() === size.toLowerCase()) ||
      catalogMatches.find(c => sp > 0 && Math.abs((parseFloat(String(c.selling_price)) || 0) - sp) < 0.01) ||
      catalogMatches[0];

    const cp = matched && matched.cost_price !== undefined && matched.cost_price !== null
      ? (parseFloat(String(matched.cost_price)) || 0)
      : (parseFloat(String(it.cost_price)) || 0);

    if (!size && matched?.size) {
      size = String(matched.size).trim();
    }
    if (!desc && matched?.category && matched.category !== 'Coop Services') {
      desc = String(matched.category).trim();
    }

    const rev = q * sp;
    const gp = rev - (q * cp);

    return {
      ...it,
      id: it.id || `edit-merch-xfer-${++rowCounterRef.current}`,
      item_type: 'merchandise',
      description: desc,
      size,
      cost_price: cp > 0 ? String(cp) : (it.cost_price || '0'),
      selling_price: String(it.selling_price ?? sp),
      revenue: rev,
      gross_profit: gp,
    };
  };

  const handleEditTransferMerchFromServices = () => {
    setEditFormData((prev: any) => {
      const currentSvc = prev.service_items || [];
      const toMove = currentSvc.filter(isLikelyMerchandiseInService);
      if (toMove.length === 0) return prev;

      const remainingSvc = currentSvc.filter((it: any) => !toMove.includes(it));
      const existingMerch = (prev.items || []).filter(
        (m: any) => String(m.item || '').trim() !== '' || (parseFloat(String(m.selling_price)) || 0) > 0
      );

      const movedAsMerch = toMove.map(convertServiceRowToMerchItem);

      const nextSvc =
        remainingSvc.length > 0
          ? remainingSvc
          : [{
              id: `edit-svc-${++rowCounterRef.current}`,
              item_type: 'service',
              item: '',
              description: '',
              size: '',
              quantity: '1',
              cost_price: '0',
              selling_price: '',
              revenue: 0,
              gross_profit: 0,
            }];

      return {
        ...prev,
        items: [...existingMerch, ...movedAsMerch],
        service_items: nextSvc,
      };
    });
  };

  const handleEditMoveSingleServiceToMerch = (index: number) => {
    setEditFormData((prev: any) => {
      const currentSvc = prev.service_items || [];
      const target = currentSvc[index];
      if (!target) return prev;

      const remainingSvc = currentSvc.filter((_: any, i: number) => i !== index);
      const existingMerch = (prev.items || []).filter(
        (m: any) => String(m.item || '').trim() !== '' || (parseFloat(String(m.selling_price)) || 0) > 0
      );

      const movedItem = convertServiceRowToMerchItem(target);

      const nextSvc =
        remainingSvc.length > 0
          ? remainingSvc
          : [{
              id: `edit-svc-${++rowCounterRef.current}`,
              item_type: 'service',
              item: '',
              description: '',
              size: '',
              quantity: '1',
              cost_price: '0',
              selling_price: '',
              revenue: 0,
              gross_profit: 0,
            }];

      return {
        ...prev,
        items: [...existingMerch, movedItem],
        service_items: nextSvc,
      };
    });
  };

  const handleAutoFillEditCosts = useCallback(() => {
    if (!editFormData || !Array.isArray(editFormData.items)) return;
    const normalizeSizeToken = (s: string) => {
      const t = s.trim().toLowerCase();
      if (t === 's') return 'small';
      if (t === 'm' || t === 'mediu') return 'medium';
      if (t === 'l') return 'large';
      return t;
    };
    const normalizeItemName = (raw: string) => {
      let n = raw.trim().toLowerCase();
      n = n.replace(/\([^)]*\)/g, ' ');
      n = n.replace(/\s*-\s*(small|medium|large|xl|2xl|3xl|4xl|5xl|s|m|l|bsmt|bsmare|jhs|shs|bundle\s*[abc])\b/gi, ' ');
      n = n.replace(/\b(uniform|set)\b/gi, ' ');
      n = n.replace(/\bpe\s*t[\s-]*shirt\b/i, 'pe shirt');
      n = n.replace(/\s+/g, ' ').trim();
      return n;
    };

    const candidates = salesCatalogItems.filter((c: any) => (parseFloat(String(c.cost_price || 0)) || 0) > 0);
    let updatedCount = 0;
    const nextItems = (editFormData.items || []).map((it: any) => {
      const curCp = parseFloat(String(it.cost_price || 0)) || 0;
      const sp = parseFloat(String(it.selling_price || 0)) || 0;
      if (curCp > 0 || !isMerchCostCheckable({ ...it, selling_price: sp })) return it;

      const rawName = String(it.item || '').trim().toLowerCase();
      const normName = normalizeItemName(rawName);
      const desc = String(it.description || '').trim().toLowerCase();
      const size = normalizeSizeToken(String(it.size || ''));
      const rawCombined = `${rawName} ${desc}`.trim();

      let bestMatch: any = null;
      let bestScore = 0;

      for (const c of candidates) {
        const cn = String(c.item_name || '').trim().toLowerCase();
        const normCn = normalizeItemName(cn);
        const cd = String(c.description || '').trim().toLowerCase();
        const cs = normalizeSizeToken(String(c.size || ''));
        const csp = parseFloat(String(c.selling_price || 0)) || 0;

        let score = 0;
        if (cn === rawName) score += 50;
        else if (normCn && normCn === normName) score += 40;
        else if (normName && normCn && (normName.includes(normCn) || normCn.includes(normName))) score += 25;
        else if (cn && rawCombined.includes(cn)) score += 20;
        else continue;

        if (desc && cd && (cd === desc || cd.includes(desc) || desc.includes(cd))) score += 15;
        if (cd && rawName.includes(cd)) score += 10;
        if (size && cs && cs === size) score += 15;
        if (sp > 0 && csp > 0 && Math.abs(sp - csp) < 0.01) score += 20;

        if (score > bestScore) {
          bestScore = score;
          bestMatch = c;
        }
      }

      if (!bestMatch || bestScore < 20) return it;
      const matchedCp = parseFloat(String(bestMatch.cost_price || 0)) || 0;
      if (matchedCp <= 0) return it;
      updatedCount += 1;
      const q = parseFloat(String(it.quantity || 1)) || 1;
      const rev = q * sp;
      return {
        ...it,
        cost_price: String(matchedCp),
        revenue: rev,
        gross_profit: rev - (q * matchedCp),
      };
    });

    if (updatedCount > 0) {
      setEditFormData((prev: any) => ({ ...prev, items: nextItems }));
      setActionFeedback({ type: 'success', message: `Auto-filled cost for ${updatedCount} item(s) from Sales Registry.` });
    } else {
      setActionFeedback({ type: 'error', message: 'No matching Sales Registry cost found for the ₱0 cost items.' });
    }
    setTimeout(() => setActionFeedback(null), 4000);
  }, [editFormData, isMerchCostCheckable, salesCatalogItems]);

  const handleEditServiceItemFieldChange = (index: number, field: keyof CollectionMerchandiseItem, value: string) => {
    setEditFormData((prev: any) => {
      const updated = (prev.service_items || []).map((it: any, i: number) => {
        if (i !== index) return it;
        const updatedItem = { ...it, [field]: value };
        const q = parseFloat(String(field === 'quantity' ? value : updatedItem.quantity)) || 0;
        const sp = parseFloat(String(field === 'selling_price' ? value : updatedItem.selling_price)) || 0;
        return {
          ...updatedItem,
          item_type: 'service' as const,
          cost_price: '0',
          revenue: q * sp,
          gross_profit: 0
        };
      });
      return {
        ...prev,
        service_items: updated
      };
    });
  };

  const handleEditLoanFieldChange = (index: number, field: keyof FormLoanEntry, val: string) => {
    setEditFormData((prev: any) => {
      const nextLoans = [...prev.loans];
      if (field === 'loan_account') {
        const suffix = val.replace(/^Loans (?:Payable|Receivable)\s*-\s*/, '');
        const matchingInterest = `Interest Received - ${suffix}`;
        const matchingFines = `Fines - ${suffix}`;
        nextLoans[index] = {
          ...nextLoans[index],
          loan_account: val,
          interest_account: interestReceivedOptions.some(o => o.value === matchingInterest)
            ? matchingInterest
            : nextLoans[index].interest_account,
          fines_account: finesOptions.some(o => o.value === matchingFines)
            ? matchingFines
            : nextLoans[index].fines_account,
        };
      } else {
        nextLoans[index] = { ...nextLoans[index], [field]: val };
      }
      return { ...prev, loans: nextLoans };
    });
  };

  const handleAddEditLoan = () => {
    setEditFormData((prev: any) => {
      const usedAccounts = (prev.loans || []).map((l: any) => l.loan_account);
      const nextOpt = loansPayableOptions.find(opt => !usedAccounts.includes(opt.value)) || loansPayableOptions[0];
      const suffix = nextOpt.value.replace(/^Loans (?:Payable|Receivable)\s*-\s*/, '');
      const matchingInterest = `Interest Received - ${suffix}`;
      const matchingFines = `Fines - ${suffix}`;

      return {
        ...prev,
        loans: [
          ...prev.loans,
          {
            id: `edit-loan-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            loan_account: nextOpt.value,
            principal_amount: '',
            interest_account: matchingInterest,
            interest_amount: '',
            fines_account: matchingFines,
            fines_amount: '',
          }
        ]
      };
    });
  };

  const handleRemoveEditLoan = (index: number) => {
    setEditFormData((prev: any) => {
      if (prev.loans.length <= 1) return prev;
      return {
        ...prev,
        loans: prev.loans.filter((_: any, i: number) => i !== index),
      };
    });
  };

  // Update or Seal & File collection
  const handleUpdateCollection = async (markAsFiled: boolean = false, unsealToCompleted: boolean = false) => {
    if (!editFormData || !editingItem) return;

    if (isCollectionSealed(editingItem) && !isEditOverride) {
      setActionFeedback({ type: 'error', message: 'Sealed collection entries are locked. Click "Override Lock" to edit.' });
      setTimeout(() => setActionFeedback(null), 4000);
      return;
    }

    // Validate Cheque fields
    const isCheque = String(editFormData.payment_method || '').toLowerCase().includes('cheque') || String(editFormData.payment_method || '').toLowerCase().includes('check');
    if (isCheque) {
      if (!editFormData.reference_no?.trim()) {
        setActionFeedback({ type: 'error', message: 'Cheque number is required for Cheque payments.' });
        setTimeout(() => setActionFeedback(null), 4000);
        return;
      }
      if (!editFormData.bank_name?.trim() || editFormData.bank_name === 'Other Bank') {
        setActionFeedback({ type: 'error', message: 'Please select or specify the issuing bank.' });
        setTimeout(() => setActionFeedback(null), 4000);
        return;
      }
    }

    let calculatedAmount = parseFloat(editFormData.amount || '0') || 0;

    let savedLoans: CollectionLoanPayment[] = [];
    if (editFormData.tab === 'credit') {
      const loansSum = (editFormData.loans || []).reduce((acc: number, l: FormLoanEntry) => {
        return acc + (parseFloat(l.principal_amount || '0') || 0) +
                     (parseFloat(l.interest_amount || '0') || 0) +
                     (parseFloat(l.fines_amount || '0') || 0);
      }, 0);
      const cs = parseFloat(editFormData.common_share_amount || '0') || 0;
      const mf = parseFloat(editFormData.membership_fee || '0') || 0;
      const billing = parseFloat(editFormData.billing_amount || '0') || 0;
      const partAmt = parseFloat(editFormData.particulars_amount || '0') || 0;
      if (loansSum + cs + mf + billing + partAmt > 0) calculatedAmount = loansSum + cs + mf + billing + partAmt;

      savedLoans = (editFormData.loans || [])
        .map((l: FormLoanEntry) => ({
          loan_account: l.loan_account,
          principal_amount: parseFloat(l.principal_amount || '0') || undefined,
          interest_account: l.interest_account,
          interest_amount: parseFloat(l.interest_amount || '0') || undefined,
          fines_account: l.fines_account,
          fines_amount: parseFloat(l.fines_amount || '0') || undefined,
        }))
        .filter((l: CollectionLoanPayment) => (l.principal_amount || 0) > 0 || (l.interest_amount || 0) > 0 || (l.fines_amount || 0) > 0);
    } else if (editFormData.tab === 'sales' || editFormData.tab === 'sales_services' || editFormData.tab === 'services') {
      const merchRev = (editFormData.items || []).reduce((sum: number, it: any) => {
        const q = parseFloat(String(it.quantity)) || 0;
        const sp = parseFloat(String(it.selling_price)) || 0;
        return sum + (q * sp);
      }, 0);
      const svcRev = (editFormData.service_items || []).reduce((sum: number, it: any) => {
        const q = parseFloat(String(it.quantity)) || 0;
        const sp = parseFloat(String(it.selling_price)) || 0;
        return sum + (q * sp);
      }, 0);
      if (merchRev + svcRev > 0) {
        calculatedAmount = merchRev + svcRev;
      } else {
        const q = parseInt(editFormData.quantity || '1', 10) || 1;
        const u = parseFloat(editFormData.unit_price || '0') || 0;
        if (u > 0) calculatedAmount = q * u;
      }
    }

    const savedMerchItems: CollectionMerchandiseItem[] = (editFormData.items || [])
      .map((it: any) => ({
        id: it.id,
        item_type: 'merchandise' as const,
        item: String(it.item || '').trim(),
        description: String(it.description || '').trim(),
        size: String(it.size || '').trim(),
        quantity: parseInt(String(it.quantity || '1'), 10) || 1,
        cost_price: parseFloat(String(it.cost_price || '0')) || 0,
        selling_price: parseFloat(String(it.selling_price || '0')) || 0,
        revenue: (parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.selling_price || '0')) || 0),
        gross_profit: ((parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.selling_price || '0')) || 0)) -
                     ((parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.cost_price || '0')) || 0)),
      }))
      .filter((it: CollectionMerchandiseItem) => it.item.length > 0 || (it.selling_price as number) > 0);

    const savedServiceItems: CollectionMerchandiseItem[] = (editFormData.service_items || [])
      .map((it: any) => ({
        id: it.id,
        item_type: 'service' as const,
        item: String(it.item || '').trim(),
        description: String(it.description || '').trim(),
        size: '',
        quantity: parseInt(String(it.quantity || '1'), 10) || 1,
        cost_price: 0,
        selling_price: parseFloat(String(it.selling_price || '0')) || 0,
        revenue: (parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.selling_price || '0')) || 0),
        gross_profit: 0,
      }))
      .filter((it: CollectionMerchandiseItem) => it.item.length > 0 || (it.selling_price as number) > 0);

    const combinedItems = [...savedMerchItems, ...savedServiceItems];

    const payload: Partial<CollectionItem> = {
      tab: editFormData.tab,
      date: editFormData.date,
      or_no: editFormData.or_no.trim(),
      payor_name: editFormData.payor_name.trim(),
      member_id: editFormData.member_id?.trim() || undefined,
      loans: savedLoans.length > 0 ? savedLoans : undefined,
      loan_account: savedLoans[0]?.loan_account || (editFormData.tab === 'credit' ? undefined : editFormData.loan_account),
      principal_amount: savedLoans.length > 0 ? (savedLoans.reduce((sum, l) => sum + (l.principal_amount || 0), 0) || undefined) : undefined,
      interest_account: savedLoans[0]?.interest_account || (editFormData.tab === 'credit' ? undefined : editFormData.interest_account),
      interest_amount: savedLoans.length > 0 ? (savedLoans.reduce((sum, l) => sum + (l.interest_amount || 0), 0) || undefined) : undefined,
      fines_account: savedLoans[0]?.fines_account || (editFormData.tab === 'credit' ? undefined : editFormData.fines_account),
      fines_amount: savedLoans.length > 0 ? (savedLoans.reduce((sum, l) => sum + (l.fines_amount || 0), 0) || undefined) : undefined,
      common_share_amount: parseFloat(editFormData.common_share_amount || '0') || undefined,
      membership_fee: parseFloat(editFormData.membership_fee || '0') || undefined,
      billing_amount: parseFloat(editFormData.billing_amount || '0') || undefined,
      particulars_amount: editFormData.tab === 'credit'
        ? (parseFloat(editFormData.particulars_amount || '0') || undefined)
        : undefined,
      other_category: editFormData.tab === 'credit'
        ? (parseFloat(editFormData.particulars_amount || '0') > 0 ? (editFormData.other_category || 'Insurance Payment') : '')
        : undefined,
      items: combinedItems.length > 0 ? combinedItems : undefined,
      item_name: savedMerchItems[0]?.item || undefined,
      item_category: savedMerchItems[0]?.description || undefined,
      quantity: savedMerchItems.length > 0
        ? savedMerchItems.reduce((sum, it) => sum + Number(it.quantity), 0)
        : undefined,
      unit_price: savedMerchItems.length > 0
        ? Number(savedMerchItems[0].selling_price)
        : undefined,
      service_type: savedServiceItems.length > 0
        ? savedServiceItems.map(s => s.item).filter(Boolean).slice(0, 3).join(', ')
        : undefined,
      service_copies: savedServiceItems.length > 0
        ? savedServiceItems.reduce((sum, it) => sum + Number(it.quantity), 0)
        : undefined,
      service_rate: savedServiceItems.length > 0
        ? Number(savedServiceItems[0].selling_price)
        : undefined,
      particulars: editFormData.tab === 'credit'
        ? (() => {
            const parts: string[] = [];
            for (const l of savedLoans) {
              if (l.principal_amount && l.principal_amount > 0) parts.push(l.loan_account);
              if (l.interest_amount && l.interest_amount > 0) parts.push(l.interest_account);
              if (l.fines_amount && l.fines_amount > 0) parts.push(l.fines_account);
            }
            if (parseFloat(editFormData.common_share_amount || '0') > 0) parts.push('Common Share');
            if (parseFloat(editFormData.membership_fee || '0') > 0) parts.push('Membership Fee');
            if (parseFloat(editFormData.billing_amount || '0') > 0) parts.push('University of Cebu Inc. (Billing)');
            if (parseFloat(editFormData.particulars_amount || '0') > 0) parts.push(editFormData.other_category || 'Insurance Payment');
            return parts.length > 0 ? parts.join(' + ') : (editFormData.loans?.[0]?.loan_account || 'Credit Collection');
          })()
        : (editFormData.tab === 'sales_services' || editFormData.tab === 'sales' || editFormData.tab === 'services')
        ? (() => {
            const parts: string[] = [];
            if (savedMerchItems.length > 0) {
              parts.push(savedMerchItems.length > 3 ? `Merchandise (${savedMerchItems.length} items)` : savedMerchItems.map(it => it.item).join(', '));
            }
            if (savedServiceItems.length > 0) {
              parts.push(savedServiceItems.length > 3 ? `Services (${savedServiceItems.length} items)` : savedServiceItems.map(it => it.item).join(', '));
            }
            return parts.length > 0 ? parts.join(' + ') : 'Store Sales & Services';
          })()
        : editFormData.particulars || undefined,
      amount: calculatedAmount,
      payment_method: editFormData.payment_method,
      reference_no: (editFormData.payment_method === 'GCash' || editFormData.payment_method === 'Bank Transfer' || editFormData.payment_method === 'Cheque')
        ? editFormData.reference_no?.trim() || undefined
        : undefined,
      bank_name: editFormData.payment_method === 'Cheque' ? editFormData.bank_name?.trim() || undefined : undefined,
      status: editFormData.status || 'Cash in vault',
      deposit_confirmed: /vault/i.test(editFormData.status || '') ? false : Boolean(editingItem?.deposit_confirmed),
      remarks: unsealToCompleted ? 'edit' : markAsFiled ? 'sealed' : (editFormData.remarks || 'edit'),
      collected_by: editFormData.collected_by?.trim() || 'CHINNETTE A. LAMOSTE',
    };

    setIsSavingEdit(true);
    try {
      const res = await api.put(`/collections/${editFormData.id}`, payload);
      const updated: CollectionItem = res.data?.data || { ...editingItem, ...payload };
      setCollections(prev => prev.map(c => c.id === updated.id ? updated : c));
      clearFormDraft(`uc_coop_draft_edit_collection_${updated.id}`);
      setEditingItem(null);
      setEditFormData(null);
      setIsEditOverride(false);
      setIsSealModalOpen(false);
      if (selectedItemForModal?.id === updated.id) {
        setSelectedItemForModal(updated);
      }
      setActionFeedback({
        type: 'success',
        message: unsealToCompleted
          ? `Collection receipt #${updated.or_no} unsealed and reverted to Edit via Admin Override.`
          : markAsFiled
          ? `Collection receipt #${updated.or_no} is now sealed & filed (locked).`
          : isCollectionSealed(editingItem)
          ? `Sealed collection receipt #${updated.or_no} updated via Admin Override.`
          : `Collection receipt #${updated.or_no} updated successfully.`
      });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to update collection entry:', err);
      setActionFeedback({
        type: 'error',
        message: err?.response?.data?.error?.message || 'Failed to update collection receipt.'
      });
      setTimeout(() => setActionFeedback(null), 5000);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const isUniversityOfCebuBilling = (item: CollectionItem): boolean => {
    if (item.billing_amount && Number(item.billing_amount) > 0) return true;
    const fields = [
      item.payor_name,
      item.particulars,
      item.other_category,
      item.loan_account,
      item.remarks,
    ];
    return fields.some(f => typeof f === 'string' && /university\s+of\s+cebu/i.test(f));
  };

  // Filtered and Sorted Collections
  const filteredCollections = useMemo(() => {
    const result = collections.filter(item => {
      // Tab filter
      if (activeTab !== 'all') {
        if (activeTab === 'billing') {
          if (!isUniversityOfCebuBilling(item)) return false;
        } else if (activeTab === 'sales_services') {
          if (item.tab !== 'sales_services' && item.tab !== 'sales' && item.tab !== 'services') return false;
        } else if (item.tab !== activeTab) {
          return false;
        }
      }

      // Method / Payment Mode filter
      if (selectedMethod !== 'all') {
        const itemPm = (item.payment_method || '').toLowerCase();
        const sel = selectedMethod.toLowerCase();
        if (sel === 'hand in') {
          if (!itemPm.includes('hand in') && !itemPm.includes('cash')) return false;
        } else if (sel === 'salary deduction') {
          if (!itemPm.includes('salary') && !itemPm.includes('payroll')) return false;
        } else if (sel === 'gcash') {
          if (!itemPm.includes('gcash')) return false;
        } else if (sel === 'bank transfer') {
          if (!itemPm.includes('bank transfer')) return false;
        } else if (sel === 'cheque') {
          if (!itemPm.includes('cheque') && !itemPm.includes('check')) return false;
        } else if (item.payment_method !== selectedMethod) {
          return false;
        }
      }

      // Status filter (Cash in vault, Cash in MBTC, Cash in BDO)
      if (selectedStatus !== 'all') {
        const itemStat = (item.status || 'Cash in vault').toLowerCase();
        const sel = selectedStatus.toLowerCase();
        if (sel.includes('mbtc') || sel.includes('metrobank')) {
          if (!itemStat.includes('mbtc') && !itemStat.includes('metrobank')) return false;
        } else if (sel.includes('bdo')) {
          if (!itemStat.includes('bdo')) return false;
        } else if (sel.includes('vault')) {
          if (!itemStat.includes('vault') && itemStat !== 'completed') return false;
        } else if (itemStat !== sel) {
          return false;
        }
      }

      // Remarks filter (edit, sealed)
      if (selectedRemarks !== 'all') {
        const isSealed = isCollectionSealed(item);
        if (selectedRemarks === 'sealed' && !isSealed) return false;
        if (selectedRemarks === 'edit' && isSealed) return false;
      }

      // Missing Cost filter
      if (onlyMissingCost && !hasMissingMerchCost(item)) return false;

      // Specific date filter (set via date picker or Collection Today / Invoices Issued Today cards)
      if (selectedDate) {
        const parsed = parseCollectionDate(item.date);
        if (parsed.dateKey !== selectedDate) return false;
      } else {
        // Year filter
        if (selectedYear !== 'all') {
          const parsed = parseCollectionDate(item.date);
          if (parsed.year && parsed.year !== selectedYear) return false;
        }

        // Month filter (0..11 or 'all')
        if (selectedMonth !== 'all') {
          const parsed = parseCollectionDate(item.date);
          if (parsed.month !== null && parsed.month !== Number(selectedMonth)) return false;
        }
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesOr = item.or_no.toLowerCase().includes(q);
        const matchesName = item.payor_name.toLowerCase().includes(q);
        const matchesRemarks = item.remarks?.toLowerCase().includes(q) || false;
        const matchesItem = item.item_name?.toLowerCase().includes(q) || false;
        const matchesAccount = item.loan_account?.toLowerCase().includes(q) || false;
        const matchesInterest = item.interest_account?.toLowerCase().includes(q) || false;
        const matchesFines = item.fines_account?.toLowerCase().includes(q) || false;
        const matchesService = item.service_type?.toLowerCase().includes(q) || false;
        const matchesParticulars = item.particulars?.toLowerCase().includes(q) || false;
        if (!matchesOr && !matchesName && !matchesRemarks && !matchesItem && !matchesAccount && !matchesInterest && !matchesFines && !matchesService && !matchesParticulars) {
          return false;
        }
      }

      return true;
    });

    // Sorting primarily by receipt number or date
    result.sort((a, b) => {
      if (sortBy === 'date') {
        const cmpDate = (b.date || '').localeCompare(a.date || '');
        if (cmpDate !== 0) return sortOrder === 'desc' ? cmpDate : -cmpDate;
        const numA = parseInt(a.or_no.replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(b.or_no.replace(/\D/g, ''), 10) || 0;
        if (numA !== numB) return sortOrder === 'desc' ? numB - numA : numA - numB;
        return sortOrder === 'desc'
          ? b.or_no.localeCompare(a.or_no, undefined, { numeric: true })
          : a.or_no.localeCompare(b.or_no, undefined, { numeric: true });
      }

      // Default: Sort strictly by numeric receipt number so receipts are in order
      const numA = parseInt(a.or_no.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.or_no.replace(/\D/g, ''), 10) || 0;
      if (numA !== numB) {
        return sortOrder === 'desc' ? numB - numA : numA - numB;
      }
      const cmpOr = b.or_no.localeCompare(a.or_no, undefined, { numeric: true });
      if (cmpOr !== 0) {
        return sortOrder === 'desc' ? cmpOr : -cmpOr;
      }
      const cmpDate = (b.date || '').localeCompare(a.date || '');
      return sortOrder === 'desc' ? cmpDate : -cmpDate;
    });

    return result;
  }, [collections, activeTab, selectedMethod, selectedStatus, selectedRemarks, selectedYear, selectedMonth, selectedDate, searchQuery, sortBy, sortOrder]);

  // Tab Stats for 5 KPI Cards (Calculated over current tab's scope + active month/year filters)
  const tabStats = useMemo(() => {
    const scopeItems = activeTab === 'all'
      ? collections
      : activeTab === 'billing'
      ? collections.filter(isUniversityOfCebuBilling)
      : activeTab === 'sales_services'
      ? collections.filter(c => c.tab === 'sales_services' || c.tab === 'sales' || c.tab === 'services')
      : collections.filter(c => c.tab === activeTab);

    const now = new Date();
    const currentYearStr = String(now.getFullYear());
    const todayKey = `${currentYearStr}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const targetYear = selectedYear === 'all' ? currentYearStr : String(selectedYear);
    const targetMonth = selectedMonth === 'all' ? now.getMonth() : Number(selectedMonth);

    let todayTotal = 0;
    let todayCount = 0;
    let monthTotal = 0;
    let ytdTotal = 0;
    let periodTotalForAvg = 0;
    const activeDays = new Set<string>();

    const count = scopeItems.length;
    let totalAmount = 0;
    let maxAmount = 0;

    for (const item of scopeItems) {
      const amt = getDisplayCollectionAmount(item);
      totalAmount += amt;
      if (amt > maxAmount) maxAmount = amt;

      const parsed = parseCollectionDate(item.date);
      if (parsed.dateKey === todayKey) {
        todayTotal += amt;
        todayCount += 1;
      }
      if (parsed.month === targetMonth && (!parsed.year || parsed.year === targetYear)) {
        monthTotal += amt;
      }
      if (!parsed.year || parsed.year === targetYear) {
        if (targetYear !== currentYearStr || !parsed.dateKey || parsed.dateKey <= todayKey) {
          ytdTotal += amt;
        }
      }

      const matchesAvgYear = selectedYear === 'all' || !parsed.year || parsed.year === String(selectedYear);
      const matchesAvgMonth = selectedMonth === 'all' || parsed.month === Number(selectedMonth);
      if (matchesAvgYear && matchesAvgMonth) {
        periodTotalForAvg += amt;
        const dayKey = parsed.dateKey || String(item.date || '').trim();
        if (dayKey) activeDays.add(dayKey);
      }
    }

    const avgAmount = count > 0 ? totalAmount / count : 0;
    const activeDaysCount = activeDays.size;
    const avgDailyAmount = activeDaysCount > 0 ? periodTotalForAvg / activeDaysCount : 0;

    return {
      count,
      totalAmount,
      avgAmount,
      maxAmount,
      todayTotal,
      todayCount,
      monthTotal,
      ytdTotal,
      avgDailyAmount,
      activeDaysCount,
      targetMonth,
      targetYear
    };
  }, [collections, activeTab, selectedYear, selectedMonth]);

  // Monthly Deposit Custody Breakdown (Cash in vault, Cash in MBTC, Cash in BDO)
  const currentVaultPeriodKey = `${selectedYear}-${selectedMonth}`;
  const currentVaultDeposit = vaultDepositsMap[currentVaultPeriodKey] || {
    mbtc_from_vault: 0,
    bdo_from_vault: 0,
    mbtc_confirmed: false,
    bdo_confirmed: false
  };

  const nowDate = new Date();
  const currentCalMonth = nowDate.getMonth();
  const currentCalYear = selectedYear === 'all' ? nowDate.getFullYear() : Number(selectedYear);

  const monthlyDepositStats = useMemo(() => {
    let rawVaultTotal = 0;
    let rawMbtcTotal = 0;
    let rawBdoTotal = 0;
    let confirmedMbtcTotal = 0;
    let confirmedBdoTotal = 0;
    let unconfirmedMbtcTotal = 0;
    let unconfirmedBdoTotal = 0;
    let mbtcThisMonthInVault = 0;
    let bdoThisMonthInVault = 0;
    const periodMbtcConfirmed = Boolean(currentVaultDeposit.mbtc_confirmed);
    const periodBdoConfirmed = Boolean(currentVaultDeposit.bdo_confirmed);

    filteredCollections.forEach(c => {
      const amt = getDisplayCollectionAmount(c);
      const s = (c.status || 'Cash in vault').toLowerCase();
      const t = (c.tab || '').toLowerCase();
      const isRowConfirmed = Boolean(c.deposit_confirmed);
      const isSalesTab = t === 'sales' || t === 'services' || t === 'sales_services';
      const isCreditTab = t === 'credit' || t === 'billing';
      const isMbtcBucket = s.includes('mbtc') || s.includes('metrobank') || (s.includes('vault') && isSalesTab);
      const isBdoBucket = !isMbtcBucket && (s.includes('bdo') || (s.includes('vault') && isCreditTab));
      const parsedDate = parseCollectionDate(c.date);
      const isCurrentCalMonth = parsedDate.month === currentCalMonth && (!parsedDate.year || parsedDate.year === String(currentCalYear));

      if (isMbtcBucket) {
        rawMbtcTotal += amt;
        if (isRowConfirmed || periodMbtcConfirmed) {
          confirmedMbtcTotal += amt;
        } else {
          unconfirmedMbtcTotal += amt;
          if (isCurrentCalMonth) mbtcThisMonthInVault += amt;
        }
      } else if (isBdoBucket) {
        rawBdoTotal += amt;
        if (isRowConfirmed || periodBdoConfirmed) {
          confirmedBdoTotal += amt;
        } else {
          unconfirmedBdoTotal += amt;
          if (isCurrentCalMonth) bdoThisMonthInVault += amt;
        }
      } else {
        rawVaultTotal += amt;
      }
    });
    const mbtcInVault = unconfirmedMbtcTotal;
    const bdoInVault = unconfirmedBdoTotal;
    const vaultTotal = rawVaultTotal + mbtcInVault + bdoInVault;
    const mbtcTotal = confirmedMbtcTotal;
    const bdoTotal = confirmedBdoTotal;
    const mbtcConfirmed = rawMbtcTotal > 0 && mbtcInVault === 0;
    const bdoConfirmed = rawBdoTotal > 0 && bdoInVault === 0;
    return {
      vaultTotal,
      mbtcTotal,
      bdoTotal,
      rawVaultTotal,
      rawMbtcTotal,
      rawBdoTotal,
      mbtcInVault,
      bdoInVault,
      mbtcThisMonthInVault,
      bdoThisMonthInVault,
      mbtcConfirmed,
      bdoConfirmed
    };
  }, [filteredCollections, currentVaultDeposit.mbtc_confirmed, currentVaultDeposit.bdo_confirmed, currentCalMonth, currentCalYear]);

  const [confirmingReceiptId, setConfirmingReceiptId] = useState<string | null>(null);

  const handleConfirmSingleDeposit = async (item: CollectionItem, confirmed: boolean) => {
    if (!isAdmin) return;
    try {
      setConfirmingReceiptId(item.id);
      const isVaultStatus = /vault/i.test(item.status || 'Cash in vault');
      const isSalesTab = item.tab === 'sales' || item.tab === 'services' || item.tab === 'sales_services';
      const nextStatus = confirmed && isVaultStatus
        ? (isSalesTab ? 'Cash in MBTC' : 'Cash in BDO')
        : item.status;
      const res = await api.put(`/collections/${item.id}`, {
        deposit_confirmed: confirmed,
        ...(nextStatus ? { status: nextStatus } : {})
      });
      const updatedConfirm = res.data?.data?.deposit_confirmed ?? confirmed;
      const updatedConfirmAt = res.data?.data?.deposit_confirmed_at ?? (confirmed ? new Date().toISOString() : null);
      const updatedStatus = res.data?.data?.status ?? nextStatus;
      setCollections(prev => prev.map(c => c.id === item.id ? { ...c, deposit_confirmed: Boolean(updatedConfirm), deposit_confirmed_at: updatedConfirmAt, status: updatedStatus } : c));
      if (!confirmed) {
        const s = (updatedStatus || '').toLowerCase();
        const bankFlag = (s.includes('mbtc') || s.includes('metrobank') || isSalesTab) ? { mbtc_confirmed: false } : { bdo_confirmed: false };
        if (currentVaultDeposit.mbtc_confirmed || currentVaultDeposit.bdo_confirmed) {
          await api.put('/collections/vault-deposits', { period_key: currentVaultPeriodKey, ...bankFlag });
          setVaultDepositsMap(prev => ({
            ...prev,
            [currentVaultPeriodKey]: { ...currentVaultDeposit, ...bankFlag }
          }));
        }
      }
    } catch (err) {
      console.error('Failed to update receipt deposit confirmation:', err);
      setActionFeedback({ type: 'error', message: 'Failed to update deposit confirmation for receipt.' });
    } finally {
      setConfirmingReceiptId(null);
    }
  };

  const handleToggleVaultDepositConfirm = async (
    bank: 'mbtc' | 'bdo',
    confirmed: boolean,
    scope: 'filtered' | 'this_month' = 'filtered'
  ) => {
    if (!isAdmin) return;
    try {
      setSavingVaultDeposit(bank);
      const targetStatus = bank === 'mbtc' ? 'Cash in MBTC' : 'Cash in BDO';
      const isThisMonthOnly = scope === 'this_month' && selectedMonth === 'all';
      const matchingIds = filteredCollections
        .filter(c => {
          if (isThisMonthOnly) {
            const parsedDate = parseCollectionDate(c.date);
            if (parsedDate.month !== currentCalMonth || (parsedDate.year && parsedDate.year !== String(currentCalYear))) {
              return false;
            }
          }
          const s = (c.status || 'Cash in vault').toLowerCase();
          const t = (c.tab || '').toLowerCase();
          const isSalesTab = t === 'sales' || t === 'services' || t === 'sales_services';
          const isCreditTab = t === 'credit' || t === 'billing';
          return bank === 'mbtc'
            ? (s.includes('mbtc') || s.includes('metrobank') || (s.includes('vault') && isSalesTab))
            : (s.includes('bdo') || (s.includes('vault') && isCreditTab));
        })
        .map(c => c.id);

      let updatedById: Map<string, { deposit_confirmed: boolean; deposit_confirmed_at?: string | null; status?: string }> | null = null;
      if (matchingIds.length > 0) {
        const bulkRes = await api.put('/collections/confirm-deposits', {
          ids: matchingIds,
          deposit_confirmed: confirmed,
          target_status: targetStatus
        });
        updatedById = new Map<string, { deposit_confirmed: boolean; deposit_confirmed_at?: string | null; status?: string }>();
        if (Array.isArray(bulkRes.data?.data)) {
          for (const row of bulkRes.data.data) {
            updatedById.set(String(row.id), {
              deposit_confirmed: Boolean(row.deposit_confirmed),
              deposit_confirmed_at: row.deposit_confirmed_at || null,
              status: row.status
            });
          }
        }
      }

      const periodKey = isThisMonthOnly ? `${currentCalYear}-${currentCalMonth}` : currentVaultPeriodKey;
      const payload = {
        period_key: periodKey,
        ...(bank === 'mbtc' ? { mbtc_confirmed: confirmed } : { bdo_confirmed: confirmed })
      };
      const res = await api.put('/collections/vault-deposits', payload);

      if (matchingIds.length > 0) {
        const idSet = new Set(matchingIds.map(id => String(id)));
        setCollections(prev => prev.map(c => {
          if (!idSet.has(String(c.id))) return c;
          const serverRow = updatedById?.get(String(c.id));
          if (serverRow) {
            return {
              ...c,
              deposit_confirmed: serverRow.deposit_confirmed,
              deposit_confirmed_at: serverRow.deposit_confirmed_at ?? (confirmed ? new Date().toISOString() : null),
              status: (serverRow.status as any) || c.status
            };
          }
          const isVault = /vault/i.test(c.status || 'Cash in vault');
          return {
            ...c,
            deposit_confirmed: confirmed,
            deposit_confirmed_at: confirmed ? new Date().toISOString() : null,
            status: confirmed && isVault ? targetStatus : c.status
          };
        }));
      }

      if (res.data?.success && res.data?.data) {
        setVaultDepositsMap(prev => ({
          ...prev,
          [periodKey]: {
            mbtc_from_vault: res.data.data.mbtc_from_vault,
            bdo_from_vault: res.data.data.bdo_from_vault,
            mbtc_confirmed: res.data.data.mbtc_confirmed,
            bdo_confirmed: res.data.data.bdo_confirmed,
            updated_by: res.data.data.updated_by
          }
        }));
      }
    } catch (err) {
      console.error('Failed to update vault deposit confirmation:', err);
      setActionFeedback({ type: 'error', message: 'Failed to update bank deposit confirmation.' });
    } finally {
      setSavingVaultDeposit(null);
    }
  };

  // Sales Registry Catalog Stats for top 4 KPI cards when on Sales Registry tab
  const salesRegistryStats = useMemo(() => {
    const totalItems = salesCatalogItems.length;
    const avgMargin = totalItems > 0
      ? salesCatalogItems.reduce((acc, it) => {
          const sp = Number(it.selling_price) || 0;
          const cp = Number(it.cost_price) || 0;
          return acc + (sp - cp);
        }, 0) / totalItems
      : 0;
    const servicesCount = salesCatalogItems.filter(c => c.category === 'Coop Services').length;
    const merchCount = salesCatalogItems.filter(c => c.category !== 'Coop Services').length;
    return { totalItems, avgMargin, servicesCount, merchCount };
  }, [salesCatalogItems]);

  // Reset pagination on filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, selectedMethod, selectedStatus, selectedRemarks, selectedYear, selectedMonth, selectedDate, sortBy, sortOrder, itemsPerPage]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredCollections.length / itemsPerPage));
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const paginatedCollections = isExpandedAll
    ? filteredCollections
    : filteredCollections.slice(indexOfFirstItem, indexOfLastItem);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const getPaginationNumbers = (current: number, total: number): (number | string)[] => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    if (current <= 4) {
      return [1, 2, 3, 4, 5, '...', total];
    }
    if (current >= total - 3) {
      return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
    }
    return [1, '...', current - 1, current, current + 1, '...', total];
  };

  // Selection handlers: Filed items cannot be selected for deletion
  const toggleSelectAll = () => {
    const pageItems = (isExpandedAll ? filteredCollections : paginatedCollections).filter(c => !isCollectionSealed(c));
    const pageIds = pageItems.map(c => c.id);
    if (pageIds.length === 0) return;
    const allPageSelected = pageIds.every(id => selectedIds.includes(id));
    if (allPageSelected) {
      setSelectedIds(prev => prev.filter(id => !pageIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectRow = (id: string) => {
    const item = collections.find(c => c.id === id);
    if (isCollectionSealed(item)) return;
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  // Open Add Modal with auto-generated receipt number
  const openRecordModal = async () => {
    const billingMode = activeTab === 'billing';
    setIsBillingRecordMode(billingMode);
    const targetCategory = (activeTab === 'sales_services' ? 'sales_services' : 'credit') as 'credit' | 'sales_services';

    // Instant optimistic calculation from loaded collections
    const maxLocalNo = collections.reduce((max, c) => {
      const clean = (c.or_no || '').replace(/\D/g, '');
      const n = parseInt(clean, 10);
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    const initialNo = maxLocalNo > 0 ? String(maxLocalNo + 1) : '1001';

    const nowLocal = new Date();
    const localTodayStr = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;

    setFormData({
      tab: targetCategory,
      sales_service_type: 'merchandise',
      date: localTodayStr,
      or_no: initialNo,
      payor_name: billingMode ? 'University of Cebu, Inc.' : '',
      member_id: '',
      loans: [
        {
          id: `loan-${Date.now()}`,
          loan_account: 'Loans Receivable - Salary',
          principal_amount: '',
          interest_account: 'Interest Received - Salary',
          interest_amount: '',
          fines_account: 'Fines - Salary',
          fines_amount: '',
        }
      ],
      loan_account: 'Loans Receivable - Salary',
      principal_amount: '',
      interest_account: 'Interest Received - Salary',
      interest_amount: '',
      fines_account: 'Fines - Salary',
      fines_amount: '',
      common_share_amount: '',
      membership_fee: '',
      billing_amount: '',
      other_category: 'Insurance Payment',
      particulars_amount: '',
      items: [
        {
          id: `item-${Date.now()}`,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }
      ],
      item_name: '',
      item_category: 'Uniform',
      quantity: '1',
      unit_price: '',
      service_items: [
        {
          id: `svc-${Date.now()}`,
          item_type: 'service' as const,
          item: '',
          description: '',
          size: '',
          quantity: '1',
          cost_price: '0',
          selling_price: '',
          revenue: 0,
          gross_profit: 0
        }
      ],
      service_type: 'Photocopying Services',
      service_copies: '1',
      service_rate: '',
      amount: '',
      payment_method: billingMode ? 'Cheque' : 'Hand in',
      reference_no: '',
      bank_name: '',
      status: billingMode ? 'Cash in MBTC' : 'Cash in vault',
      remarks: 'edit',
      collected_by: 'CHINNETTE A. LAMOSTE'
    });
    setIsCustomBank(false);
    const savedDraft = billingMode ? null : loadFormDraft<typeof formData>('uc_coop_draft_record_collection');
    if (savedDraft?.data) {
      setFormData(savedDraft.data);
      setActionFeedback({ type: 'success', message: 'Restored your unsaved Record Collection draft.' });
      setTimeout(() => setActionFeedback(null), 4000);
    }
    setIsAddModalOpen(true);

    // Fetch authoritative sequence from server to guarantee sync with other staff
    try {
      const res = await api.get('/collections/next-receipt-no');
      if (res.data?.data?.next_receipt_no && !savedDraft?.data?.or_no) {
        setFormData(prev => ({ ...prev, or_no: String(res.data.data.next_receipt_no) }));
      }
    } catch (err) {
      console.warn('Failed to fetch authoritative next receipt number:', err);
    }
  };

  useEffect(() => {
    if (!isAddModalOpen) return;
    const hasContent =
      Boolean(formData.payor_name?.trim()) ||
      Boolean(formData.amount) ||
      Boolean(formData.principal_amount) ||
      Boolean(formData.common_share_amount) ||
      Boolean(formData.membership_fee) ||
      Boolean(formData.billing_amount) ||
      Boolean(formData.particulars_amount);
    if (!hasContent) return;
    const timer = setTimeout(() => {
      saveFormDraft('uc_coop_draft_record_collection', formData);
    }, 400);
    return () => clearTimeout(timer);
  }, [isAddModalOpen, formData]);

  // Save new collection
  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    let calculatedAmount = parseFloat(formData.amount || '0') || 0;

    if (formData.tab === 'credit') {
      const loansSum = formData.loans.reduce((acc, l) => {
        return acc + (parseFloat(l.principal_amount || '0') || 0) +
                     (parseFloat(l.interest_amount || '0') || 0) +
                     (parseFloat(l.fines_amount || '0') || 0);
      }, 0);
      const cs = parseFloat(formData.common_share_amount || '0') || 0;
      const mf = parseFloat(formData.membership_fee || '0') || 0;
      const billing = parseFloat(formData.billing_amount || '0') || 0;
      const partAmt = parseFloat(formData.particulars_amount || '0') || 0;
      if (loansSum + cs + mf + billing + partAmt > 0) calculatedAmount = loansSum + cs + mf + billing + partAmt;
    } else if (formData.tab === 'sales_services' || (formData.tab as any) === 'sales' || (formData.tab as any) === 'services') {
      const merchRev = (formData.items || []).reduce((sum, it) => {
        const q = parseFloat(String(it.quantity)) || 0;
        const sp = parseFloat(String(it.selling_price)) || 0;
        return sum + (q * sp);
      }, 0);
      const svcRev = (formData.service_items || []).reduce((sum, it) => {
        const q = parseFloat(String(it.quantity)) || 0;
        const sp = parseFloat(String(it.selling_price)) || 0;
        return sum + (q * sp);
      }, 0);
      if (merchRev + svcRev > 0) {
        calculatedAmount = merchRev + svcRev;
      } else {
        const q = parseInt(formData.quantity || '1', 10) || 1;
        const u = parseFloat(formData.unit_price || '0') || 0;
        if (u > 0) calculatedAmount = q * u;
      }
    }

    const savedLoans: CollectionLoanPayment[] = formData.loans
      .map(l => ({
        loan_account: l.loan_account,
        principal_amount: parseFloat(l.principal_amount || '0') || undefined,
        interest_account: l.interest_account,
        interest_amount: parseFloat(l.interest_amount || '0') || undefined,
        fines_account: l.fines_account,
        fines_amount: parseFloat(l.fines_amount || '0') || undefined,
      }))
      .filter(l => (l.principal_amount || 0) > 0 || (l.interest_amount || 0) > 0 || (l.fines_amount || 0) > 0);

    const savedMerchItems: CollectionMerchandiseItem[] = (formData.items || [])
      .map(it => ({
        id: it.id,
        item_type: 'merchandise' as const,
        item: it.item.trim(),
        description: it.description.trim(),
        size: it.size.trim(),
        quantity: parseInt(String(it.quantity || '1'), 10) || 1,
        cost_price: parseFloat(String(it.cost_price || '0')) || 0,
        selling_price: parseFloat(String(it.selling_price || '0')) || 0,
        revenue: (parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.selling_price || '0')) || 0),
        gross_profit: ((parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.selling_price || '0')) || 0)) -
                     ((parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.cost_price || '0')) || 0)),
      }))
      .filter(it => it.item.length > 0 || (it.selling_price as number) > 0);

    const savedServiceItems: CollectionMerchandiseItem[] = (formData.service_items || [])
      .map(it => ({
        id: it.id,
        item_type: 'service' as const,
        item: it.item.trim(),
        description: it.description.trim(),
        size: '',
        quantity: parseInt(String(it.quantity || '1'), 10) || 1,
        cost_price: 0,
        selling_price: parseFloat(String(it.selling_price || '0')) || 0,
        revenue: (parseInt(String(it.quantity || '1'), 10) || 1) * (parseFloat(String(it.selling_price || '0')) || 0),
        gross_profit: 0,
      }))
      .filter(it => it.item.length > 0 || (it.selling_price as number) > 0);

    const combinedItems = [...savedMerchItems, ...savedServiceItems];

    const newItem: CollectionItem = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tab: formData.tab,
      date: formData.date,
      or_no: formData.or_no.trim(),
      payor_name: formData.payor_name.trim(),
      member_id: formData.member_id.trim() || undefined,
      loans: savedLoans.length > 0 ? savedLoans : undefined,
      loan_account: savedLoans[0]?.loan_account,
      principal_amount: savedLoans.length > 0 ? (savedLoans.reduce((sum, l) => sum + (l.principal_amount || 0), 0) || undefined) : undefined,
      interest_account: savedLoans[0]?.interest_account,
      interest_amount: savedLoans.length > 0 ? (savedLoans.reduce((sum, l) => sum + (l.interest_amount || 0), 0) || undefined) : undefined,
      fines_account: savedLoans[0]?.fines_account,
      fines_amount: savedLoans.length > 0 ? (savedLoans.reduce((sum, l) => sum + (l.fines_amount || 0), 0) || undefined) : undefined,
      common_share_amount: parseFloat(formData.common_share_amount || '0') || undefined,
      membership_fee: parseFloat(formData.membership_fee || '0') || undefined,
      billing_amount: parseFloat(formData.billing_amount || '0') || undefined,
      particulars_amount: formData.tab === 'credit'
        ? (parseFloat(formData.particulars_amount || '0') || undefined)
        : undefined,
      items: combinedItems.length > 0 ? combinedItems : undefined,
      item_name: savedMerchItems[0]?.item || undefined,
      item_category: savedMerchItems[0]?.description || undefined,
      quantity: savedMerchItems.length > 0
        ? savedMerchItems.reduce((sum, it) => sum + Number(it.quantity), 0)
        : undefined,
      unit_price: savedMerchItems.length > 0
        ? Number(savedMerchItems[0].selling_price)
        : undefined,
      service_type: savedServiceItems.length > 0
        ? savedServiceItems.map(s => s.item).filter(Boolean).slice(0, 3).join(', ')
        : undefined,
      service_copies: savedServiceItems.length > 0
        ? savedServiceItems.reduce((sum, it) => sum + Number(it.quantity), 0)
        : undefined,
      service_rate: savedServiceItems.length > 0
        ? Number(savedServiceItems[0].selling_price)
        : undefined,
      particulars: formData.tab === 'credit'
        ? (() => {
            const parts: string[] = [];
            for (const l of savedLoans) {
              if (l.principal_amount && l.principal_amount > 0) parts.push(l.loan_account);
              if (l.interest_amount && l.interest_amount > 0) parts.push(l.interest_account);
              if (l.fines_amount && l.fines_amount > 0) parts.push(l.fines_account);
            }
            if (parseFloat(formData.common_share_amount || '0') > 0) parts.push('Common Share');
            if (parseFloat(formData.membership_fee || '0') > 0) parts.push('Membership Fee');
            if (parseFloat(formData.billing_amount || '0') > 0) parts.push('University of Cebu Inc. (Billing)');
            if (parseFloat(formData.particulars_amount || '0') > 0) parts.push(formData.other_category || 'Insurance Payment');
            return parts.length > 0 ? parts.join(' + ') : (formData.loans[0]?.loan_account || 'Credit Collection');
          })()
        : formData.tab === 'sales_services'
        ? (() => {
            const parts: string[] = [];
            if (savedMerchItems.length > 0) {
              parts.push(savedMerchItems.length > 3 ? `Merchandise (${savedMerchItems.length} items)` : savedMerchItems.map(it => it.item).join(', '));
            }
            if (savedServiceItems.length > 0) {
              parts.push(savedServiceItems.length > 3 ? `Services (${savedServiceItems.length} items)` : savedServiceItems.map(it => it.item).join(', '));
            }
            return parts.length > 0 ? parts.join(' + ') : 'Store Sales & Services';
          })()
        : undefined,
      other_category: formData.tab === 'credit' && parseFloat(formData.particulars_amount || '0') > 0
        ? (formData.other_category || 'Insurance Payment')
        : undefined,
      amount: calculatedAmount,
      payment_method: formData.payment_method,
      reference_no: (formData.payment_method === 'GCash' || formData.payment_method === 'Bank Transfer' || formData.payment_method === 'Cheque')
        ? formData.reference_no.trim() || undefined
        : undefined,
      bank_name: formData.payment_method === 'Cheque' ? formData.bank_name.trim() || undefined : undefined,
      status: formData.status || 'Cash in vault',
      remarks: formData.remarks || 'edit',
      collected_by: formData.collected_by.trim() || 'CHINNETTE A. LAMOSTE'
    };

    const isCheque = String(formData.payment_method || '').toLowerCase().includes('cheque') || String(formData.payment_method || '').toLowerCase().includes('check');
    if (isCheque) {
      if (!formData.reference_no.trim()) {
        setActionFeedback({ type: 'error', message: 'Cheque number is required for Cheque payments.' });
        setTimeout(() => setActionFeedback(null), 4000);
        return;
      }
      if (!formData.bank_name.trim() || formData.bank_name === 'Other Bank') {
        setActionFeedback({ type: 'error', message: 'Please select or specify the issuing bank.' });
        setTimeout(() => setActionFeedback(null), 4000);
        return;
      }
    }

    try {
      const res = await api.post('/collections', newItem);
      const savedItem: CollectionItem = res.data?.data || newItem;
      setCollections(prev => [savedItem, ...prev]);
      clearFormDraft('uc_coop_draft_record_collection');
      setIsAddModalOpen(false);
      // Clear active search/page filters if they would hide the newly created receipt
      if (searchQuery.trim() && !String(savedItem.or_no || '').toLowerCase().includes(searchQuery.trim().toLowerCase())) {
        setSearchQuery('');
      }
      setCurrentPage(1);
      const orChanged = newItem.or_no && savedItem.or_no && String(savedItem.or_no) !== String(newItem.or_no);
      setActionFeedback({
        type: 'success',
        message: orChanged
          ? `Collection receipt recorded as #${savedItem.or_no} (Receipt #${newItem.or_no} already existed).`
          : `Collection receipt ${savedItem.or_no} recorded successfully!`
      });
      setTimeout(() => setActionFeedback(null), 5000);
    } catch (err: any) {
      console.error('Failed to create collection entry:', err);
      setActionFeedback({ type: 'error', message: err?.response?.data?.error?.message || 'Failed to save collection receipt to database.' });
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  // Open single collection delete confirmation modal
  const handleDeleteItem = (idOrItem: string | CollectionItem, e?: React.MouseEvent, allowOverride: boolean = false) => {
    if (e) e.stopPropagation();
    const target = typeof idOrItem === 'string' ? collections.find(c => c.id === idOrItem) : idOrItem;
    if (!target) return;
    if (isCollectionSealed(target) && !isAdmin && !allowOverride) {
      setActionFeedback({ type: 'error', message: 'Sealed collection receipts are permanently locked and cannot be deleted.' });
      setTimeout(() => setActionFeedback(null), 4000);
      return;
    }
    setItemToDelete(target);
  };

  // Perform single collection deletion after modal confirmation
  const confirmDeleteSingleItem = async () => {
    if (!itemToDelete) return;
    if (isCollectionSealed(itemToDelete) && !isAdmin) {
      setActionFeedback({ type: 'error', message: 'Sealed collection receipts are permanently locked and cannot be deleted.' });
      setTimeout(() => setActionFeedback(null), 4000);
      setItemToDelete(null);
      return;
    }

    setIsDeletingItem(true);
    try {
      const url = isCollectionSealed(itemToDelete)
        ? `/collections/${itemToDelete.id}?override=true`
        : `/collections/${itemToDelete.id}`;
      await api.delete(url);
      setCollections(prev => prev.filter(c => c.id !== itemToDelete.id));
      if (selectedItemForModal?.id === itemToDelete.id) setSelectedItemForModal(null);
      if (editingItem?.id === itemToDelete.id) {
        setEditingItem(null);
        setEditFormData(null);
        setIsEditOverride(false);
      }
      setSelectedIds(prev => prev.filter(x => x !== itemToDelete.id));
      setActionFeedback({
        type: 'success',
        message: isCollectionSealed(itemToDelete)
          ? `Sealed collection receipt #${itemToDelete.or_no} removed via Admin Override.`
          : `Collection receipt #${itemToDelete.or_no} removed successfully.`
      });
      setTimeout(() => setActionFeedback(null), 4000);
      setItemToDelete(null);
    } catch (err: any) {
      console.error('Failed to delete collection entry:', err);
      setActionFeedback({ type: 'error', message: err?.response?.data?.error?.message || 'Failed to delete collection entry.' });
      setTimeout(() => setActionFeedback(null), 4000);
    } finally {
      setIsDeletingItem(false);
    }
  };

  // Bulk delete selected
  const handleBulkDelete = async () => {
    const deletableIds = isAdmin
      ? selectedIds
      : selectedIds.filter(id => {
          const c = collections.find(item => item.id === id);
          return c && !isCollectionSealed(c);
        });
    if (deletableIds.length === 0) {
      setIsBulkDeleteModalOpen(false);
      setActionFeedback({ type: 'error', message: 'Filed collection receipts cannot be deleted.' });
      setTimeout(() => setActionFeedback(null), 4000);
      return;
    }
    try {
      await api.post('/collections/bulk-delete', { ids: deletableIds, override: isAdmin });
      setCollections(prev => prev.filter(c => !deletableIds.includes(c.id)));
      setSelectedIds([]);
      setIsBulkDeleteModalOpen(false);
      setActionFeedback({ type: 'success', message: `${deletableIds.length} collection entries deleted.` });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to bulk delete collections:', err);
      setActionFeedback({ type: 'error', message: err?.response?.data?.error?.message || 'Failed to bulk delete collections.' });
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  // Export CSV
  const handleExportCsv = () => {
    const headers = ['Date', 'Receipt #', 'Payor / Member', 'Category', 'Particulars / Description', 'Amount', 'Payment Mode', 'Reference #', 'Status', 'Remarks', 'Collected By'];
    const rows = filteredCollections.map(item => {
      let desc = (item.remarks || '').trim();
      if (!desc) {
        if (item.tab === 'credit') {
          const parts: string[] = [];
          if (item.loans && item.loans.length > 0) {
            for (const loan of item.loans) {
              if (loan.principal_amount && loan.principal_amount > 0) parts.push(normalizeLoanAccountName(loan.loan_account));
              if (loan.interest_amount && loan.interest_amount > 0) parts.push(loan.interest_account || 'Interest');
              if (loan.fines_amount && loan.fines_amount > 0) parts.push(loan.fines_account || 'Fines & Late Charges');
            }
          } else {
            if (item.principal_amount && item.principal_amount > 0) parts.push(normalizeLoanAccountName(item.loan_account) || 'Principal');
            if (item.interest_amount && item.interest_amount > 0) parts.push(item.interest_account || 'Interest');
            if (item.fines_amount && item.fines_amount > 0) parts.push(item.fines_account || 'Fines & Late Charges');
          }
          if (item.fines_amount && item.fines_amount > 0 && !parts.some(p => /fine|penalty|charge/i.test(p))) {
            parts.push(item.fines_account || 'Fines & Late Charges');
          }
          if (item.common_share_amount && item.common_share_amount > 0) parts.push('Common Share');
          if (item.membership_fee && item.membership_fee > 0) parts.push('Membership Fee');
          if (item.billing_amount && item.billing_amount > 0) parts.push('University of Cebu Inc. (Billing)');
          if (item.particulars_amount && item.particulars_amount > 0) parts.push(item.other_category || 'Particulars');
          desc = parts.length > 0 ? parts.join(' + ') : (normalizeLoanAccountName(item.loan_account) || 'Credit Collection');
        } else if (item.items && item.items.length > 1) {
          desc = `${item.items.length} items (${item.item_name || item.items[0]?.item || 'Item'} + ${item.items.length - 1} more)`;
        } else if (item.tab === 'sales' || (item.tab === 'sales_services' && item.item_name)) {
          desc = `${item.item_name || 'Store Item'} (${item.quantity || 1} pcs @ ₱${item.unit_price || 0})`;
        } else if (item.tab === 'services' || (item.tab === 'sales_services' && item.service_type)) {
          desc = `${item.service_type || 'Service'} (${item.service_copies || 1} @ ₱${item.service_rate || 0})`;
        } else if (item.tab === 'sales_services') {
          desc = item.particulars || item.item_name || item.service_type || 'Sales & Services';
        } else if (item.tab === 'others') {
          desc = item.particulars || 'Miscellaneous';
        }
      }

      const catLabel = (item.tab === 'sales' || item.tab === 'services' || item.tab === 'sales_services')
        ? 'SALES & SERVICES'
        : item.tab.toUpperCase();

      return [
        item.date,
        item.or_no,
        item.payor_name,
        catLabel,
        desc,
        item.amount.toFixed(2),
        item.payment_method || 'Hand in',
        String(item.payment_method || '').toLowerCase().includes('cheque')
          ? `${item.bank_name ? `${item.bank_name} ` : ''}Chk #${item.reference_no || ''}`
          : (item.reference_no || ''),
        item.status || 'Cash in vault',
        isCollectionSealed(item) ? 'sealed' : 'edit',
        item.collected_by || 'CHINNETTE A. LAMOSTE'
      ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `UC_Coop_Collection_${activeTab.toUpperCase()}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print Summary
  const handlePrintSummary = () => {
    window.print();
  };

  // Import handler with smart deduplication (100% database-driven)
  const handleImportComplete = async (importedItems: CollectionItem[]) => {
    try {
      const res = await api.post('/collections/bulk', { items: importedItems });
      const { inserted = 0, updated = 0, skipped = 0 } = res.data || {};

      // Refresh list directly from database to guarantee 100% data fidelity
      await fetchCollections();

      let feedbackMsg = `Processed ${importedItems.length} records`;
      if (inserted > 0 && updated > 0) {
        feedbackMsg = `Import completed: ${inserted} new records added, ${updated} existing records updated.`;
      } else if (updated > 0 && inserted === 0) {
        feedbackMsg = `All ${updated} existing records updated without duplicates.`;
      } else if (inserted > 0) {
        feedbackMsg = `Imported ${inserted} new collection records saved to database.`;
      }
      if (skipped > 0) {
        feedbackMsg += ` (${skipped} filed records preserved)`;
      }

      setActionFeedback({ type: 'success', message: feedbackMsg });
      setTimeout(() => setActionFeedback(null), 5000);
    } catch (err: any) {
      console.error('Failed to save imported collections to database:', err);
      setActionFeedback({ type: 'error', message: err?.response?.data?.error?.message || 'Failed to save imported collections to cloud database.' });
      setTimeout(() => setActionFeedback(null), 5000);
      throw err;
    }
  };

  // Helper format Category Label
  const formatCategoryBadge = (tab: 'credit' | 'sales' | 'services' | 'sales_services' | 'others') => {
    switch (tab) {
      case 'credit':
        return 'CREDIT / LOAN';
      case 'sales':
      case 'services':
      case 'sales_services':
        return 'SALES & SERVICES';
      case 'others':
        return 'OTHER RECEIPTS';
    }
  };

  // Status Badge Renderer: Cash in vault, Cash in MBTC, Cash in BDO
  const renderStatusBadge = (status?: string) => {
    const s = (status || 'Cash in vault').toLowerCase();
    if (s.includes('mbtc') || s.includes('metrobank')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25">
          <Building2 className="w-3 h-3 text-blue-600 dark:text-blue-400" />
          <span>Cash in MBTC</span>
        </span>
      );
    }
    if (s.includes('bdo')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
          <Building2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          <span>Cash in BDO</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30">
        <Wallet className="w-3 h-3 text-amber-600 dark:text-amber-400" />
        <span>Cash in vault</span>
      </span>
    );
  };

  // Remarks Badge Renderer: edit vs sealed
  const renderRemarksBadge = (remarks?: string, status?: string) => {
    const isSealed = isCollectionSealed({ remarks, status });
    if (isSealed) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-emerald-600/15 text-emerald-800 dark:text-emerald-200 border border-emerald-600/30" title="Sealed & Filed receipt (locked)">
          <Lock className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
          <span>sealed</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25" title="Editable receipt">
        <Edit3 className="w-3 h-3 text-blue-600 dark:text-blue-400" />
        <span>edit</span>
      </span>
    );
  };

  if (authLoading) return null;
  if (!isAdminOrStaff) return null;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Header & Actions (Matching Disbursement Format) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          {fromReport ? (
            renderBackToReportButton(false)
          ) : (
            <BackButton href="/dashboard" label="Back to Overview" />
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap self-end sm:self-auto">
          <button
            type="button"
            onClick={openRecordModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-headline font-bold text-xs rounded-xl shadow-xs hover:shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{activeTab === 'billing' ? 'Record Billing' : 'Record Collection'}</span>
          </button>
        </div>
      </div>

      {/* Action Feedback Toast */}
      {actionFeedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between shadow-lg transition-all animate-in slide-in-from-top duration-200 ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            onClick={() => setActionFeedback(null)}
            className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3 KPI Overview Cards (Rendered above tabs for sales registry) */}
      {(activeTab === 'billing' || activeTab === 'inventory_summary') ? null : activeTab === 'sales_registry' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          {/* Card 1: Total Catalog Items */}
          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Total Catalog Items</span>
              <div className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
                {salesRegistryStats.totalItems}
              </div>
              <p className="text-[10px] text-neutral-500">Active items in master registry</p>
            </div>
            <div className="p-3 bg-primary/10 text-primary dark:text-secondary rounded-2xl">
              <Package className="w-5 h-5" />
            </div>
          </div>

          {/* Card 2: Merchandise Products */}
          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Merchandise Products</span>
              <div className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
                {salesRegistryStats.merchCount}
              </div>
              <p className="text-[10px] text-neutral-500">Uniforms, caps, badges &amp; supplies</p>
            </div>
            <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-2xl">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>

          {/* Card 3: Average Profit / Unit */}
          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Average Profit / Unit</span>
              <div className="text-xl sm:text-2xl font-headline font-black text-emerald-600 dark:text-emerald-400">
                ₱{salesRegistryStats.avgMargin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[10px] text-neutral-500">Across all priced catalogue entries</p>
            </div>
            <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-2xl">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 items-stretch">
          {/* Card 1: Collection Today */}
          {(() => {
            const now = new Date();
            const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const isTodaySelected = selectedDate === todayKey;
            return (
              <button
                type="button"
                onClick={() => setSelectedDate(prev => (prev === todayKey ? '' : todayKey))}
                title={isTodaySelected ? 'Click to show all receipts' : "Click to filter today's receipts"}
                className={`p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border text-left shadow-xs flex items-center justify-between transition-all cursor-pointer ${
                  isTodaySelected
                    ? 'border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                    : 'border-outline-variant/60 hover:border-primary/50 dark:hover:border-secondary/50'
                }`}
              >
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Collection Today
                  </span>
                  <p className="text-xl sm:text-2xl font-headline font-black text-primary dark:text-secondary">
                    ₱{tabStats.todayTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    {isTodaySelected ? 'Showing today only · Click to reset' : 'Total collected for today'}
                  </p>
                </div>
                <div className="p-3 bg-primary/10 dark:bg-secondary/10 rounded-2xl text-primary dark:text-secondary">
                  <DollarSign className="w-5 h-5" />
                </div>
              </button>
            );
          })()}

          {/* Card 2: Collection This Month */}
          <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {selectedMonth !== 'all' ? `Collection (${MONTH_NAMES[tabStats.targetMonth]})` : 'Collection This Month'}
              </span>
              <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
                ₱{tabStats.monthTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-neutral-500">
                {MONTH_NAMES[tabStats.targetMonth]} {tabStats.targetYear}
              </p>
            </div>
            <div className="p-3 bg-emerald-700/10 dark:bg-emerald-400/10 rounded-2xl text-emerald-700 dark:text-emerald-400">
              <Calendar className="w-5 h-5" />
            </div>
          </div>

          {/* Card 3: Collection YTD */}
          <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Collection YTD
              </span>
              <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
                ₱{tabStats.ytdTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-neutral-500">
                Year-to-date ({tabStats.targetYear})
              </p>
            </div>
            <div className="p-3 bg-teal-700/10 dark:bg-teal-400/10 rounded-2xl text-teal-700 dark:text-teal-400">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>

          {/* Card 4: Invoices Issued Today */}
          {(() => {
            const now = new Date();
            const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const isTodaySelected = selectedDate === todayKey;
            return (
              <button
                type="button"
                onClick={() => setSelectedDate(prev => (prev === todayKey ? '' : todayKey))}
                title={isTodaySelected ? 'Click to show all receipts' : "Click to filter today's receipts"}
                className={`p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border text-left shadow-xs flex items-center justify-between transition-all cursor-pointer ${
                  isTodaySelected
                    ? 'border-amber-500 ring-2 ring-amber-500/20'
                    : 'border-outline-variant/60 hover:border-amber-500/50'
                }`}
              >
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Invoices Issued Today
                  </span>
                  <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
                    {tabStats.todayCount}
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    {isTodaySelected ? 'Showing today only · Click to reset' : 'Receipts issued today'}
                  </p>
                </div>
                <div className="p-3 bg-amber-700/10 dark:bg-amber-400/10 rounded-2xl text-amber-700 dark:text-amber-400">
                  <Receipt className="w-5 h-5" />
                </div>
              </button>
            );
          })()}

          {/* Card 5: Average Daily Collection */}
          <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Average Daily Collection
              </span>
              <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
                ₱{tabStats.avgDailyAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-neutral-500">
                Across {tabStats.activeDaysCount} recorded day{tabStats.activeDaysCount === 1 ? '' : 's'}
              </p>
            </div>
            <div className="p-3 bg-blue-700/10 dark:bg-blue-400/10 rounded-2xl text-blue-700 dark:text-blue-400">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Tabs Header - Same format as Disbursement & Loans pages */}
      <div className="flex border-b border-outline-variant/50 overflow-x-auto">
        {COLLECTION_TABS.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSelectedIds([]);
              }}
              className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                  : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Context Subtitle */}
      {currentTabConfig.id !== 'all' && currentTabConfig.id !== 'billing' && (
        <div className="pt-1">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {currentTabConfig.description}
          </p>
        </div>
      )}

      {/* Table Filters & Toolbar */}
      {activeTab === 'billing' ? (
        <BillingTab
          collections={collections.filter(isUniversityOfCebuBilling)}
          getDisplayAmount={getDisplayCollectionAmount}
          parseDate={parseCollectionDate}
          initialSearch={searchQuery}
          initialYear={selectedYear}
          onDeleteItem={(item, e) => handleDeleteItem(item, e)}
          formatDetails={item => {
            if (item.tab === 'credit') {
              const parts: string[] = [];
              if (item.loans && item.loans.length > 0) {
                for (const l of item.loans) {
                  if (l.principal_amount && l.principal_amount > 0) parts.push(normalizeLoanAccountName(l.loan_account) || 'Principal');
                  if (l.interest_amount && l.interest_amount > 0) parts.push(l.interest_account || 'Interest');
                  if (l.fines_amount && l.fines_amount > 0) parts.push(l.fines_account || 'Fines & Late Charges');
                }
              } else {
                if (item.principal_amount && item.principal_amount > 0) parts.push(normalizeLoanAccountName(item.loan_account) || 'Principal');
                if (item.interest_amount && item.interest_amount > 0) parts.push(item.interest_account || 'Interest');
                if (item.fines_amount && item.fines_amount > 0) parts.push(item.fines_account || 'Fines & Late Charges');
              }
              if (item.common_share_amount && item.common_share_amount > 0) parts.push('Common Share');
              if (item.membership_fee && item.membership_fee > 0) parts.push('Membership Fee');
              if (item.billing_amount && item.billing_amount > 0) parts.push('University of Cebu Inc. (Billing)');
              if (item.particulars_amount && item.particulars_amount > 0) parts.push(item.other_category || 'Particulars');
              return parts.length > 0 ? parts.join(' + ') : (normalizeLoanAccountName(item.loan_account) || item.particulars || 'Loan Repayment');
            }
            if (item.items && item.items.length > 1) {
              return `${item.items.length} items (${item.item_name || item.items[0]?.item || 'Item'} + ${item.items.length - 1} more)`;
            }
            if (item.tab === 'sales' || (item.tab === 'sales_services' && item.item_name)) {
              return `${item.item_name || 'Store Item'}${item.quantity ? ` (${item.quantity} pcs)` : ''}`;
            }
            if (item.tab === 'services' || (item.tab === 'sales_services' && item.service_type)) {
              return `${item.service_type || 'Service'}${item.service_copies ? ` (${item.service_copies} units)` : ''}`;
            }
            return item.particulars || item.item_name || item.service_type || 'Billing Collection';
          }}
        />
      ) : activeTab === 'sales_registry' ? (
        <SalesRegistryTab
          isAdmin={isAdmin}
          hideHeaderStats={true}
          onCatalogLoaded={items => setSalesCatalogItems(items)}
        />
      ) : activeTab === 'inventory_summary' ? (
        <InventorySummaryTab
          collections={collections}
          parseDate={parseCollectionDate}
          restoreContext={pendingInventoryRestore}
          onRestored={() => setPendingInventoryRestore(null)}
          onInspectReceipt={(col, ctx) => {
            setInventoryReturnContext(ctx);
            setActiveTab('sales_services');
            setSearchQuery(String(col.or_no || '').replace(/^INV#\s*/i, ''));
            handleOpenEditModal(col);
          }}
        />
      ) : (
      <div className="space-y-4">
        {inventoryReturnContext && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300/70 dark:border-emerald-800/70">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              <span>
                Tracing receipt from{' '}
                <strong className="font-bold">
                  Inventory Summary — {inventoryReturnContext.item_name}
                  {inventoryReturnContext.size ? ` (${inventoryReturnContext.size})` : ''}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingInventoryRestore(inventoryReturnContext);
                setInventoryReturnContext(null);
                setEditingItem(null);
                setEditFormData(null);
                setSearchQuery('');
                setActiveTab('inventory_summary');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Inventory Summary</span>
            </button>
          </div>
        )}
        <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Search Box */}
            <div className="relative flex-1 max-w-lg">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'all'
                    ? 'Search all collections by receipt #, payor, or description...'
                    : `Search ${currentTabConfig.label} by receipt #, payor, or description...`
                }
                className="w-full pl-10 pr-10 py-2.5 text-xs font-medium rounded-2xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all text-neutral-900 dark:text-white placeholder:text-neutral-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filters & Actions */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Payment Mode Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Payment Mode:</span>
                <AnimatedSelect
                  value={selectedMethod}
                  onChange={setSelectedMethod}
                  options={[
                    { value: 'all', label: 'All Modes' },
                    { value: 'Hand in', label: 'Hand in' },
                    { value: 'salary deduction', label: 'salary deduction' },
                    { value: 'Gcash', label: 'Gcash' },
                    { value: 'Bank transfer', label: 'Bank transfer' },
                    { value: 'cheque', label: 'cheque' },
                  ]}
                  className="w-40"
                  buttonClassName="font-medium text-xs py-1.5"
                />
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Status:</span>
                <AnimatedSelect
                  value={selectedStatus}
                  onChange={setSelectedStatus}
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'Cash in vault', label: 'Cash in vault' },
                    { value: 'Cash in MBTC', label: 'Cash in MBTC' },
                    { value: 'Cash in BDO', label: 'Cash in BDO' },
                  ]}
                  className="w-36"
                  buttonClassName="font-medium text-xs py-1.5"
                />
              </div>

              {/* Remarks Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Remarks:</span>
                <AnimatedSelect
                  value={selectedRemarks}
                  onChange={setSelectedRemarks}
                  options={[
                    { value: 'all', label: 'All Remarks' },
                    { value: 'edit', label: 'edit' },
                    { value: 'sealed', label: 'sealed' },
                  ]}
                  className="w-32"
                  buttonClassName="font-medium text-xs py-1.5"
                />
              </div>

              {/* Missing Cost Filter Chip */}
              {(missingCostCount > 0 || onlyMissingCost) && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyMissingCost(prev => !prev);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    onlyMissingCost
                      ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                      : 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                  }`}
                  title="Show only Sales Receipts with ₱0 cost merchandise items"
                >
                  <span>Missing Cost</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    onlyMissingCost ? 'bg-white/25 text-white' : 'bg-amber-500/20 text-amber-900 dark:text-amber-200'
                  }`}>
                    {missingCostCount}
                  </span>
                </button>
              )}

              {/* Import Excel */}
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-emerald-600/30 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 transition-all cursor-pointer shadow-2xs"
                title="Import Excel records (INVOICE & Acknowledgement Receipt)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Import</span>
              </button>

              {/* Export CSV */}
              <button
                type="button"
                onClick={handleExportCsv}
                className="p-2.5 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                title="Export filtered records to CSV"
              >
                <Download className="w-4 h-4" />
              </button>

              {/* Reload / Refresh Button */}
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedMethod('all');
                  setSelectedStatus('all');
                  setSelectedRemarks('all');
                  setSelectedYear('2026');
                  setSelectedMonth('all');
                  setSelectedDate('');
                }}
                className="p-2.5 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                title="Reset all filters"
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              {/* Bulk Actions */}
              {selectedIds.length > 0 && (
                <button
                  onClick={() => setIsBulkDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 text-white font-bold text-xs rounded-xl shadow-xs hover:bg-rose-700 active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedIds.length})</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Monthly Filter Pills Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-2xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-2xs">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                Filter by Month:
              </span>
              {selectedDate ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  Date: {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              ) : selectedMonth !== 'all' ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                  {MONTH_NAMES[selectedMonth as number]} {selectedYear === 'all' ? '' : selectedYear}
                </span>
              ) : (
                <span className="text-[11px] text-neutral-400">
                  {selectedYear === 'all' ? 'All Time' : `Full Year ${selectedYear}`}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-neutral-500">Date:</span>
              <div className="relative flex items-center">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container text-xs font-semibold text-neutral-800 dark:text-neutral-200 outline-none focus:border-emerald-500 cursor-pointer"
                  title="Filter receipts by specific date"
                />
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate('')}
                    className="ml-1 p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    title="Clear date filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {availableYears.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-semibold text-neutral-500">Year:</span>
                <AnimatedSelect
                  value={selectedYear}
                  onChange={(val) => { setSelectedDate(''); setSelectedYear(val); }}
                  options={[
                    { value: 'all', label: 'All Years' },
                    ...availableYears.map(y => ({ value: y, label: y }))
                  ]}
                  className="w-28"
                  buttonClassName="font-bold text-xs py-1.5"
                />
              </div>
            )}

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => { setSelectedDate(''); setSelectedMonth('all'); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  !selectedDate && selectedMonth === 'all'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <span>All Months</span>
              </button>

            {MONTHS_SHORT.map((mShort, idx) => {
              const isSelected = !selectedDate && selectedMonth === idx;
              const hasData = !!monthActivity[idx];
              const disabled = isMonthDisabled(idx);
              return (
                <button
                  key={mShort}
                  type="button"
                  disabled={disabled}
                  onClick={() => { if (!disabled) { setSelectedDate(''); setSelectedMonth(idx); } }}
                  className={`relative px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
                    disabled
                      ? 'opacity-30 bg-neutral-100 dark:bg-neutral-800/40 text-neutral-400 dark:text-neutral-600 cursor-not-allowed select-none'
                      : isSelected
                      ? 'bg-emerald-700 text-white shadow-xs cursor-pointer'
                      : hasData
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 hover:bg-emerald-100/80 cursor-pointer'
                      : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 cursor-pointer'
                  }`}
                  title={disabled ? `${MONTH_NAMES[idx]} is disabled until ${MONTH_NAMES[idx]} 1` : `Filter collections by ${MONTH_NAMES[idx]} ${selectedYear === 'all' ? '' : selectedYear}`}
                >
                  <span>{mShort}</span>
                  {!disabled && hasData && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-amber-300' : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

        {/* Monthly Deposit Distribution Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-bold text-neutral-800 dark:text-neutral-200">
                Deposit Custody Breakdown {selectedDate ? `— ${new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : selectedMonth !== 'all' ? `— ${MONTH_NAMES[selectedMonth as number]} ${selectedYear === 'all' ? '' : selectedYear}` : selectedYear !== 'all' ? `— Full Year ${selectedYear}` : '— All Records'}
              </span>
              <span className="text-[11px] text-neutral-400 font-medium">
                ({filteredCollections.length} receipt{filteredCollections.length === 1 ? '' : 's'} · Total: ₱{filteredCollections.reduce((sum, c) => sum + getDisplayCollectionAmount(c), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </span>
            </div>
            {selectedDate ? (
              <button
                type="button"
                onClick={() => setSelectedDate('')}
                className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline font-semibold cursor-pointer"
              >
                Clear date filter
              </button>
            ) : selectedMonth !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Clear month filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs">
          <div className="flex items-start gap-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Cash in Vault</span>
              <div className="text-base font-black text-neutral-900 dark:text-white">
                ₱{monthlyDepositStats.vaultTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[9.5px] text-neutral-500">Physical cash &amp; unconfirmed bank deposits</p>
              {(monthlyDepositStats.mbtcInVault > 0 || monthlyDepositStats.bdoInVault > 0) && (
                <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 mt-1">
                  Pending bank confirm: ₱{(monthlyDepositStats.mbtcInVault + monthlyDepositStats.bdoInVault).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20">
            <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-700 dark:text-blue-300 shrink-0 mt-0.5">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">Cash in MBTC</span>
              <div className="text-base font-black text-neutral-900 dark:text-white">
                ₱{monthlyDepositStats.mbtcTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[9.5px] text-neutral-500">
                {monthlyDepositStats.mbtcConfirmed ? 'Confirmed deposited into Metrobank account' : 'Pending deposit into Metrobank account (still in Vault)'}
              </p>
              <div className="mt-1.5 pt-1.5 border-t border-blue-500/20 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10px] font-semibold text-blue-800 dark:text-blue-300">
                  Cash in Vault (MBTC): <strong className="font-mono">₱{monthlyDepositStats.mbtcInVault.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                </span>
                {monthlyDepositStats.mbtcConfirmed ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">✓ Confirmed</span>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={savingVaultDeposit === 'mbtc'}
                        onClick={() => handleToggleVaultDepositConfirm('mbtc', false)}
                        className="px-1.5 py-0.5 rounded bg-neutral-500/15 hover:bg-neutral-500/25 text-neutral-600 dark:text-neutral-300 text-[10px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {selectedMonth !== 'all' ? 'Undo This Month' : 'Undo All'}
                      </button>
                    )}
                  </div>
                ) : (
                  isAdmin && monthlyDepositStats.mbtcInVault > 0 && (
                    <button
                      type="button"
                      disabled={savingVaultDeposit === 'mbtc'}
                      onClick={() => handleToggleVaultDepositConfirm('mbtc', true, 'filtered')}
                      className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {savingVaultDeposit === 'mbtc'
                        ? 'Confirming...'
                        : selectedMonth !== 'all'
                          ? 'Confirm This Month'
                          : 'Confirm All'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">Cash in BDO</span>
              <div className="text-base font-black text-neutral-900 dark:text-white">
                ₱{monthlyDepositStats.bdoTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[9.5px] text-neutral-500">
                {monthlyDepositStats.bdoConfirmed ? 'Confirmed deposited into BDO account' : 'Pending deposit into BDO account (still in Vault)'}
              </p>
              <div className="mt-1.5 pt-1.5 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                  Cash in Vault (BDO): <strong className="font-mono">₱{monthlyDepositStats.bdoInVault.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                </span>
                {monthlyDepositStats.bdoConfirmed ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">✓ Confirmed</span>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={savingVaultDeposit === 'bdo'}
                        onClick={() => handleToggleVaultDepositConfirm('bdo', false)}
                        className="px-1.5 py-0.5 rounded bg-neutral-500/15 hover:bg-neutral-500/25 text-neutral-600 dark:text-neutral-300 text-[10px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {selectedMonth !== 'all' ? 'Undo This Month' : 'Undo All'}
                      </button>
                    )}
                  </div>
                ) : (
                  isAdmin && monthlyDepositStats.bdoInVault > 0 && (
                    <button
                      type="button"
                      disabled={savingVaultDeposit === 'bdo'}
                      onClick={() => handleToggleVaultDepositConfirm('bdo', true, 'filtered')}
                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {savingVaultDeposit === 'bdo'
                        ? 'Confirming...'
                        : selectedMonth !== 'all'
                          ? 'Confirm This Month'
                          : 'Confirm All'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

        {/* Master Registry Table Container */}
        <div className="rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/60 bg-surface-container-low/70 dark:bg-surface-container/70 text-neutral-600 dark:text-neutral-300 font-headline uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        (isExpandedAll ? filteredCollections : paginatedCollections).filter(c => !isCollectionSealed(c)).length > 0 &&
                        (isExpandedAll ? filteredCollections : paginatedCollections).filter(c => !isCollectionSealed(c)).every(c => selectedIds.includes(c.id))
                      }
                      onChange={toggleSelectAll}
                      className="rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer"
                    />
                  </th>
                  <th
                    onClick={() => {
                      if (sortBy === 'or_no') {
                        setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
                      } else {
                        setSortBy('or_no');
                        setSortOrder('desc');
                      }
                    }}
                    className="py-3 px-3 font-bold cursor-pointer select-none hover:text-primary dark:hover:text-secondary transition-colors group whitespace-nowrap"
                    title="Click to sort by receipt number"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={sortBy === 'or_no' ? 'text-primary dark:text-secondary' : ''}>Receipt No.</span>
                      <ArrowUpDown className={`w-3.5 h-3.5 shrink-0 ${sortBy === 'or_no' ? 'text-primary dark:text-secondary' : 'text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-200'}`} />
                    </div>
                  </th>
                  <th
                    onClick={() => {
                      if (sortBy === 'date') {
                        setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
                      } else {
                        setSortBy('date');
                        setSortOrder('desc');
                      }
                    }}
                    className="py-3 px-3 font-bold cursor-pointer select-none hover:text-primary dark:hover:text-secondary transition-colors group whitespace-nowrap"
                    title="Click to sort by date"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={sortBy === 'date' ? 'text-primary dark:text-secondary' : ''}>Date</span>
                      <ArrowUpDown className={`w-3.5 h-3.5 shrink-0 ${sortBy === 'date' ? 'text-primary dark:text-secondary' : 'text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-200'}`} />
                    </div>
                  </th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">
                    {activeTab === 'sales_services' ? 'Customer Name' : 'Member Name'}
                  </th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">Payment Mode</th>
                  <th className="py-3 px-3 font-bold">Description / Details</th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">Collected Amount</th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">Remarks</th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {loadingCollections && collections.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-neutral-500">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <RefreshCw className="w-8 h-8 text-primary dark:text-secondary animate-spin" />
                        <p className="font-semibold text-neutral-700 dark:text-neutral-300">
                          Loading collection records from database...
                        </p>
                        <p className="text-xs text-neutral-400">
                          Retrieving real-time official receipts across all staff & admin devices.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : filteredCollections.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-neutral-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FolderOpen className="w-8 h-8 text-neutral-400" />
                        <p className="font-semibold text-neutral-700 dark:text-neutral-300">
                          {activeTab === 'all'
                            ? 'No collection records found in master registry.'
                            : `No ${currentTabConfig.label} collection records found.`}
                        </p>
                        <p className="text-xs text-neutral-400">
                          Click &quot;Record Collection&quot; or &quot;Import&quot; to register official receipts.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedCollections.map((item, idx) => {
                    const isSelected = selectedIds.includes(item.id);

                    // Formulate primary description (prioritize remarks if provided)
                    let detailsDesc = '';
                    if (item.tab === 'credit') {
                      const parts: string[] = [];
                      if (item.loans && item.loans.length > 0) {
                        for (const loan of item.loans) {
                          if (loan.principal_amount && loan.principal_amount > 0) parts.push(normalizeLoanAccountName(loan.loan_account));
                          if (loan.interest_amount && loan.interest_amount > 0) parts.push(loan.interest_account || 'Interest');
                          if (loan.fines_amount && loan.fines_amount > 0) parts.push(loan.fines_account || 'Fines & Late Charges');
                        }
                      } else {
                        if (item.principal_amount && item.principal_amount > 0) parts.push(normalizeLoanAccountName(item.loan_account) || 'Principal');
                        if (item.interest_amount && item.interest_amount > 0) parts.push(item.interest_account || 'Interest');
                        if (item.fines_amount && item.fines_amount > 0) parts.push(item.fines_account || 'Fines & Late Charges');
                      }
                      if (item.fines_amount && item.fines_amount > 0 && !parts.some(p => /fine|penalty|charge/i.test(p))) {
                        parts.push(item.fines_account || 'Fines & Late Charges');
                      }
                      if (item.common_share_amount && item.common_share_amount > 0) parts.push('Common Share');
                      if (item.membership_fee && item.membership_fee > 0) parts.push('Membership Fee');
                      if (item.billing_amount && item.billing_amount > 0) parts.push('University of Cebu Inc. (Billing)');
                      if (item.particulars_amount && item.particulars_amount > 0) parts.push(item.other_category || 'Particulars');
                      detailsDesc = parts.length > 0 ? parts.join(' + ') : (normalizeLoanAccountName(item.loan_account) || item.particulars || 'Loan Repayment');
                    } else if (item.items && item.items.length > 1) {
                      detailsDesc = `${item.items.length} items (${item.item_name || item.items[0]?.item || 'Item'} + ${item.items.length - 1} more)`;
                    } else if (item.tab === 'sales' || (item.tab === 'sales_services' && item.item_name)) {
                      detailsDesc = `${item.item_name || 'Store Item'}${item.quantity ? ` (${item.quantity} pcs)` : ''}`;
                    } else if (item.tab === 'services' || (item.tab === 'sales_services' && item.service_type)) {
                      detailsDesc = `${item.service_type || 'Service'}${item.service_copies ? ` (${item.service_copies} units)` : ''}`;
                    } else if (item.tab === 'sales_services') {
                      detailsDesc = item.particulars || item.item_name || item.service_type || 'Sales & Services';
                    } else {
                      detailsDesc = item.particulars || 'Collection Receipt';
                    }

                    const remarksText = (item.remarks || '').trim();
                    const primaryDesc = remarksText || detailsDesc;

                    return (
                      <tr
                        key={item.id}
                        onClick={() => {
                          if (isAdmin) {
                            handleOpenEditModal(item);
                          } else {
                            setSelectedItemForModal(item);
                          }
                        }}
                        className={`hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer ${
                          isSelected ? 'bg-primary/5 dark:bg-secondary/5' : ''
                        }`}
                      >
                        <td className="py-3 px-3 text-center" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isCollectionSealed(item)}
                            onChange={() => toggleSelectRow(item.id)}
                            className="rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            title={isCollectionSealed(item) ? 'Sealed collections cannot be deleted' : undefined}
                          />
                        </td>
                        <td className="py-3 px-3 font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                          <span className="font-mono text-primary dark:text-secondary hover:underline">
                            {item.or_no ? item.or_no.replace(/^INV#\s*/i, '') : ''}
                          </span>
                          {hasMissingMerchCost(item) && (
                            <div className="mt-0.5">
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[9px] font-bold uppercase tracking-wider">
                                ₱0 Cost
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                          {item.date ? new Date(item.date).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-3 px-3 font-semibold text-neutral-900 dark:text-white max-w-[200px] truncate" title={item.payor_name}>
                          <div>{item.payor_name || '—'}</div>
                          {item.tab !== 'sales_services' && item.tab !== 'sales' && item.tab !== 'services' && item.member_id && (
                            <div className="text-[10px] text-neutral-400 font-mono">{item.member_id}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                          <span className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px] font-bold">
                            {item.payment_method}
                          </span>
                          {item.payment_method === 'Cheque' ? (
                            <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-semibold mt-0.5">
                              {item.bank_name ? `${item.bank_name} ` : ''}Chk #{item.reference_no || '—'}
                            </div>
                          ) : item.reference_no ? (
                            <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-semibold mt-0.5">
                              {item.payment_method === 'GCash' ? `****${item.reference_no}` : item.reference_no}
                            </div>
                          ) : null}
                        </td>
                        <td
                          className="py-3 px-3 text-neutral-700 dark:text-neutral-300 max-w-[220px] lg:max-w-[260px] xl:max-w-[300px]"
                          title={
                            item.items && item.items.length > 1
                              ? `${item.items.length} items:\n` + item.items.map((it: any) => `• ${it.item || 'Item'} (${it.quantity || 1} pcs)`).join('\n') + (remarksText ? `\n\nRemarks: ${remarksText}` : '')
                              : (remarksText && detailsDesc && remarksText !== detailsDesc ? `${remarksText} (${detailsDesc})` : (remarksText || detailsDesc))
                          }
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {item.items && item.items.length > 1 && (
                              <span className="px-1.5 py-0.5 rounded font-mono text-[9px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shrink-0">
                                {item.items.length} Items
                              </span>
                            )}
                            <span className="truncate font-medium text-neutral-900 dark:text-white min-w-0">{primaryDesc}</span>
                          </div>
                          {remarksText && detailsDesc && remarksText !== detailsDesc && (
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                              {detailsDesc}
                            </div>
                          )}
                          <div className="mt-1">
                            <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700">
                              {formatCategoryBadge(item.tab)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-headline font-bold text-center text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          ₱{getDisplayCollectionAmount(item).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <div className="flex flex-col items-center gap-1">
                            {renderStatusBadge(item.status)}
                            {isAdmin && (/mbtc|metrobank|bdo/i.test(item.status || '') || ((/vault/i.test(item.status || 'Cash in vault')) && item.tab !== 'others')) && (
                              item.deposit_confirmed ? (
                                <div className="flex flex-col items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={confirmingReceiptId === item.id}
                                    onClick={() => handleConfirmSingleDeposit(item, false)}
                                    className="text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                                    title="Click to undo deposit confirmation for this receipt"
                                  >
                                    {confirmingReceiptId === item.id ? 'Updating...' : '✓ Deposited'}
                                  </button>
                                  {item.deposit_confirmed_at && (
                                    <span className="text-[8.5px] font-mono text-neutral-500 dark:text-neutral-400">
                                      {new Date(item.deposit_confirmed_at).toLocaleString('en-US', {
                                        month: '2-digit',
                                        day: '2-digit',
                                        year: 'numeric',
                                        hour: 'numeric',
                                        minute: '2-digit'
                                      })}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={confirmingReceiptId === item.id}
                                  onClick={() => handleConfirmSingleDeposit(item, true)}
                                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                                  title="Confirm deposit for this receipt only"
                                >
                                  {confirmingReceiptId === item.id ? 'Confirming...' : 'Confirm'}
                                </button>
                              )
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          {renderRemarksBadge(item.remarks, item.status)}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            {isAdmin ? (
                              <>
                                {/* Admin Edit Button (Replaces Print & Eye) */}
                                <button
                                  type="button"
                                  onClick={e => handleOpenEditModal(item, e)}
                                  className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                    isCollectionSealed(item)
                                      ? 'border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                                      : 'border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-primary dark:text-secondary'
                                  }`}
                                  title={isCollectionSealed(item) ? 'View or Override Sealed & Filed Collection' : 'Edit Collection & Seal/File'}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>

                                {/* Delete or Override Delete Button */}
                                {isCollectionSealed(item) ? (
                                  <button
                                    type="button"
                                    onClick={e => handleDeleteItem(item.id, e, true)}
                                    className="p-1.5 rounded-lg border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-all cursor-pointer inline-flex items-center justify-center"
                                    title="Sealed & Filed — Click to Delete via Admin Override"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={e => handleDeleteItem(item.id, e)}
                                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition-all cursor-pointer"
                                    title="Delete Collection Item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                {/* Non-Admin Staff: Print Receipt */}
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    handlePrintReceipt(item);
                                  }}
                                  className="p-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                                  title="Print Collection Receipt"
                                >
                                  <Printer className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                                </button>

                                {/* View Details */}
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setSelectedItemForModal(item);
                                  }}
                                  className="p-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                                  title="View Collection Details"
                                >
                                  <Eye className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
                                </button>

                                {/* Delete or Locked Indicator */}
                                {isCollectionSealed(item) ? (
                                  <span
                                    className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-800/60 text-neutral-400 cursor-not-allowed inline-flex items-center justify-center"
                                    title="Collection receipt is Sealed & Filed (Locked - cannot be deleted)"
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={e => handleDeleteItem(item.id, e)}
                                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition-all cursor-pointer"
                                    title="Delete Collection Item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredCollections.length > 0 && (
            <div className="border-t border-outline-variant/60 px-4 py-3 bg-neutral-50/50 dark:bg-surface-container-low/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-neutral-600 dark:text-neutral-400">
                <span>
                  {isExpandedAll ? (
                    <>Displaying all <strong className="font-bold text-neutral-900 dark:text-white font-mono">{filteredCollections.length}</strong> collections</>
                  ) : (
                    <>
                      Displaying{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {indexOfFirstItem + 1}
                      </strong>{' '}
                      -{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {Math.min(indexOfLastItem, filteredCollections.length)}
                      </strong>{' '}
                      of{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {filteredCollections.length}
                      </strong>{' '}
                      collections
                    </>
                  )}
                </span>

                {/* Items per page selector */}
                {!isExpandedAll && (
                  <div className="flex items-center gap-1.5 ml-0 sm:ml-2 pl-0 sm:pl-2 border-l-0 sm:border-l border-outline-variant/60">
                    <span className="text-neutral-500 text-[11px]">Rows:</span>
                    <select
                      value={itemsPerPage}
                      onChange={e => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="px-2 py-1 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-semibold focus:outline-none focus:border-primary cursor-pointer"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Page navigation controls */}
              <div className="flex flex-wrap items-center gap-1.5 justify-center">
                {isExpandedAll ? (
                  <button
                    type="button"
                    onClick={() => setIsExpandedAll(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                    title="Restore pagination"
                  >
                    <Minimize2 className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                    <span>Minimize Table</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-neutral-700 dark:text-neutral-300"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>

                    {getPaginationNumbers(currentPage, totalPages).map((p, idx) => {
                      if (p === '...') {
                        return (
                          <span
                            key={`ellipsis-${idx}`}
                            className="w-7 h-7 flex items-center justify-center text-xs text-neutral-400 font-bold select-none"
                          >
                            ...
                          </span>
                        );
                      }
                      const pageNum = Number(p);
                      return (
                        <button
                          key={`page-${pageNum}`}
                          type="button"
                          onClick={() => setCurrentPage(pageNum)}
                          className={`w-7 h-7 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            currentPage === pageNum
                              ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 border-primary dark:border-secondary shadow-xs'
                              : 'border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-neutral-700 dark:text-neutral-300"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {filteredCollections.length > itemsPerPage && (
                      <button
                        type="button"
                        onClick={() => setIsExpandedAll(true)}
                        className="ml-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/5 hover:bg-primary/10 dark:bg-secondary/10 dark:hover:bg-secondary/20 text-primary dark:text-secondary text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                        title="Expand table to display all records on one page"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>All</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {/* RECORD NEW COLLECTION MODAL */}
      {isAddModalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop">
          <div className={`bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl ${formData.tab === 'sales_services' ? 'max-w-5xl' : 'max-w-2xl'} w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop transition-all duration-200`}>
            {/* Modal Header */}
            <div className="p-5 border-b border-outline-variant/60 flex items-center justify-between bg-surface-container-lowest dark:bg-neutral-900">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary dark:text-secondary flex items-center justify-center">
                  <HandCoins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-neutral-900 dark:text-white">
                    {isBillingRecordMode ? 'Record UC Billing' : 'Record New Collection'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    {isBillingRecordMode
                      ? 'Add a University of Cebu billing receipt directly to the Billing tab.'
                      : 'Add official collection receipt into the cooperative register.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveCollection} className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Category / Tab Selector */}
              {!isBillingRecordMode && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Collection Category
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'credit', label: 'Credit' },
                      { id: 'sales_services', label: 'Sales & Services' },
                    ].map(tabOpt => (
                      <button
                        key={tabOpt.id}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, tab: tabOpt.id as any }))}
                        className={`py-2 px-2.5 rounded-xl font-bold uppercase text-[11px] transition-all cursor-pointer border ${
                          formData.tab === tabOpt.id
                            ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 border-primary dark:border-secondary shadow-2xs'
                            : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-outline-variant/60 hover:bg-neutral-100'
                        }`}
                      >
                        {tabOpt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Basic Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300">
                      Receipt #
                    </label>
                    <span className="text-[10px] font-semibold text-primary dark:text-secondary flex items-center gap-1">
                      Auto-generated
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={formData.or_no}
                    onChange={e => setFormData({ ...formData, or_no: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent font-mono font-bold text-xs text-neutral-900 dark:text-white focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                    placeholder="Auto-generated"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    Transaction Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent text-xs text-neutral-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Payor Name / Member Fields */}
              {isBillingRecordMode ? null : formData.tab === 'sales_services' ? (
                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.payor_name}
                    onChange={e => setFormData({ ...formData, payor_name: e.target.value, member_id: '' })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent text-xs text-neutral-900 dark:text-white font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                    placeholder="Enter customer / buyer name..."
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div ref={memberComboboxRef} className="relative">
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Member Name
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={formData.payor_name}
                        onFocus={() => setIsMemberDropdownOpen(true)}
                        onChange={e => handleMemberNameChange(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 rounded-xl border border-outline-variant/60 bg-transparent text-xs text-neutral-900 dark:text-white font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                        placeholder="Search or enter member name..."
                      />
                      <button
                        type="button"
                        onClick={() => setIsMemberDropdownOpen(prev => !prev)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isMemberDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    {/* Dropdown list */}
                    {isMemberDropdownOpen && (
                      <div className="absolute left-0 right-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl bg-white dark:bg-neutral-800 border border-outline-variant/60 shadow-2xl py-1 custom-scrollbar origin-top">
                        {filteredMembers.length === 0 ? (
                          <div className="px-3 py-3 text-center text-xs text-neutral-400">
                            No matching member found. You can keep typing custom name.
                          </div>
                        ) : (
                          filteredMembers.map(m => {
                            const isSelected = m.name.toLowerCase() === (formData.payor_name || '').toLowerCase();
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handleSelectMember(m)}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-secondary font-bold'
                                    : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/60'
                                }`}
                              >
                                <div className="flex flex-col min-w-0">
                                  <span className="font-semibold truncate">{m.name}</span>
                                  {m.member_no && (
                                    <span className="text-[10px] font-mono text-neutral-400">ID: {m.member_no}</span>
                                  )}
                                </div>
                                {isSelected && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Member ID
                    </label>
                    <input
                      type="text"
                      value={formData.member_id}
                      onChange={e => setFormData({ ...formData, member_id: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent font-mono text-xs text-neutral-900 dark:text-white"
                      placeholder="Auto-filled on member select"
                    />
                  </div>
                </div>
              )}

              {/* Dynamic Fields for Billing-only Mode */}
              {isBillingRecordMode ? (
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-300/70 dark:border-emerald-800/40 space-y-3">
                  <div className="flex items-center justify-between border-b border-emerald-200/80 dark:border-emerald-800/50 pb-2">
                    <div>
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300 block">
                        University of Cebu Billing Details
                      </span>
                      <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400 font-medium">
                        After saving, click &quot;Open Sheet&quot; on the row to encode the member breakdown.
                      </span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      Total: ₱{(parseFloat(formData.billing_amount || '0') || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-2 items-center">
                    <input
                      type="text"
                      readOnly
                      value="University of Cebu Inc. (Billing)"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                    />
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={formData.billing_amount}
                        onChange={e => setFormData({ ...formData, billing_amount: e.target.value })}
                        className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        placeholder="0.00"
                        autoFocus
                      />
                    </div>
                  </div>
                </div>
              ) : formData.tab === 'credit' && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-300/70 dark:border-emerald-800/40 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-emerald-200/80 dark:border-emerald-800/50 pb-2 gap-1">
                    <div>
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300 block">
                        Credit & Loan Repayment Breakdown
                      </span>
                      <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400 font-medium">
                        Pay Principal, Interest, Fines, Common Share, Membership Fee, or UC Billing (leave unneeded fields at 0.00)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isAdminUser && (
                        <button
                          type="button"
                          onClick={() => {
                            setOptionActionError(null);
                            setIsDropdownManagerOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 text-[10px] font-bold transition-colors cursor-pointer"
                          title="Add, rename, or remove dropdown options"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Manage Options</span>
                        </button>
                      )}
                      <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        Total: ₱{(formData.loans.reduce((acc, l) => acc + (parseFloat(l.principal_amount || '0') || 0) + (parseFloat(l.interest_amount || '0') || 0) + (parseFloat(l.fines_amount || '0') || 0), 0) + (parseFloat(formData.common_share_amount || '0') || 0) + (parseFloat(formData.membership_fee || '0') || 0) + (parseFloat(formData.billing_amount || '0') || 0) + (parseFloat(formData.particulars_amount || '0') || 0)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Multi-Loan Cards List */}
                  <div className="space-y-3">
                    {formData.loans.map((loan, idx) => (
                      <div
                        key={loan.id}
                        className={`p-3 rounded-xl bg-white/80 dark:bg-neutral-900/70 border border-emerald-200/90 dark:border-emerald-800/50 space-y-2.5 transition-all ${
                          formData.loans.length > 1 ? 'shadow-xs' : ''
                        }`}
                      >
                        {formData.loans.length > 1 && (
                          <div className="flex items-center justify-between border-b border-emerald-100 dark:border-emerald-900/50 pb-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                              Loan / Payment Item #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLoan(idx)}
                              className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 flex items-center gap-1 cursor-pointer transition-colors"
                              title="Remove this loan"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove
                            </button>
                          </div>
                        )}

                        {/* 1. Account / Particulars (Principal) */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Account / Particulars (Principal)
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                            <AnimatedSelect
                              value={loan.loan_account}
                              onChange={val => handleLoanFieldChange(idx, 'loan_account', val)}
                              options={loansPayableOptions}
                              placeholder="Select Loans Receivable..."
                              buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                            />
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={loan.principal_amount}
                                onChange={e => handleLoanFieldChange(idx, 'principal_amount', e.target.value)}
                                className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        </div>

                        {/* 2. Interest Received */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Interest Received
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                            <AnimatedSelect
                              value={loan.interest_account}
                              onChange={val => handleLoanFieldChange(idx, 'interest_account', val)}
                              options={interestReceivedOptions}
                              placeholder="Select Interest Received..."
                              buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                            />
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={loan.interest_amount}
                                onChange={e => handleLoanFieldChange(idx, 'interest_amount', e.target.value)}
                                className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        </div>

                        {/* 3. Fines & Penalties */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Fines & Penalties
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                            <AnimatedSelect
                              value={loan.fines_account}
                              onChange={val => handleLoanFieldChange(idx, 'fines_account', val)}
                              options={finesOptions}
                              placeholder="Select Fines..."
                              buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                            />
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={loan.fines_amount}
                                onChange={e => handleLoanFieldChange(idx, 'fines_amount', e.target.value)}
                                className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* "+ Add Another Loan / Payment Item" button */}
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={handleAddLoan}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-emerald-500/70 dark:border-emerald-500/50 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 transition-all cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Another Loan / Payment Item
                    </button>
                  </div>

                  {/* 4. Common Share */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <input
                        type="text"
                        readOnly
                        value="Common Share"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.common_share_amount}
                          onChange={e => setFormData({ ...formData, common_share_amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 5. Membership Fee */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <input
                        type="text"
                        readOnly
                        value="Membership Fee"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.membership_fee}
                          onChange={e => setFormData({ ...formData, membership_fee: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 6. University of Cebu Inc. (Billing) */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <input
                        type="text"
                        readOnly
                        value="University of Cebu Inc. (Billing)"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.billing_amount}
                          onChange={e => setFormData({ ...formData, billing_amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 7. OTHERS */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50 space-y-1">
                    <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                      OTHERS
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <AnimatedSelect
                        value={formData.other_category || 'Insurance Payment'}
                        onChange={val => setFormData({ ...formData, other_category: val })}
                        options={creditParticularsOptions}
                        placeholder="Select Others..."
                        buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.particulars_amount}
                          onChange={e => setFormData({ ...formData, particulars_amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Fields for Sales & Services */}
              {(formData.tab === 'sales_services' || (formData.tab as any) === 'sales' || (formData.tab as any) === 'services') && (
                <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-300/60 dark:border-emerald-800/40 space-y-3">
                  <div className="space-y-5">
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-emerald-200/60 dark:border-emerald-800/40">
                        <div>
                          <span className="text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300 block">
                            Merchandise Items &amp; Sales Breakdown
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => handleAddMultipleItems(5)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                            title="Add 5 empty rows"
                          >
                            + 5 Rows
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddMultipleItems(10)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                            title="Add 10 empty rows"
                          >
                            + 10 Rows
                          </button>
                          <button
                            type="button"
                            onClick={handleAddItem}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-[10.5px] font-bold text-white transition-all shadow-xs cursor-pointer active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Item</span>
                          </button>
                        </div>
                      </div>

                      {/* Items Table (Spacious Horizontal Layout for 50+ items) */}
                      <div className="border border-emerald-300 dark:border-emerald-800/80 rounded-2xl overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-[#064e3b] text-white font-bold uppercase text-[9px] tracking-wider sticky top-0 z-10 border-b border-emerald-800">
                              <tr>
                                <th className="p-2 w-9 text-center border-r border-emerald-700/60">#</th>
                                <th className="p-2 min-w-[210px] border-r border-emerald-700/60">Item Name</th>
                                <th className="p-2 min-w-[140px] border-r border-emerald-700/60">Description / Category</th>
                                <th className="p-2 w-24 border-r border-emerald-700/60 text-center">Size</th>
                                <th className="p-2 w-16 text-center border-r border-emerald-700/60">Qty</th>
                                <th className="p-2 w-24 text-right border-r border-emerald-700/60">Cost (₱)</th>
                                <th className="p-2 w-24 text-right border-r border-emerald-700/60">Selling (₱)</th>
                                <th className="p-2 w-28 text-right border-r border-emerald-700/60">Revenue (₱)</th>
                                <th className="p-2 w-28 text-right border-r border-emerald-700/60">Profit (₱)</th>
                                <th className="p-2 w-10 text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-neutral-900 text-xs">
                              {formData.items.map((it, idx) => {
                                const q = parseFloat(String(it.quantity)) || 0;
                                const cp = parseFloat(String(it.cost_price)) || 0;
                                const sp = parseFloat(String(it.selling_price)) || 0;
                                const rev = q * sp;
                                const gp = rev - (q * cp);

                                // Available size variants from Sales Registry catalog for datalist suggestions
                                const availableSizes = Array.from(
                                  new Set(
                                    salesCatalogItems
                                      .filter(c => (c.item_name || '').trim().toLowerCase() === (it.item || '').trim().toLowerCase() && c.size)
                                      .map(c => c.size.trim())
                                  )
                                );

                                return (
                                  <tr key={it.id || idx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors">
                                    <td className="p-1.5 text-center font-mono font-bold text-neutral-500 border-r border-neutral-200 dark:border-neutral-800">
                                      {idx + 1}
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <SalesRegistryItemCombobox
                                        value={it.item}
                                        catalog={salesCatalogItems}
                                        onChange={val => handleItemFieldChange(idx, 'item', val)}
                                        onSelectItem={item => handleSelectCatalogItem(idx, item)}
                                        placeholder="Select item from Sales Registry..."
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="text"
                                        value={it.description}
                                        onChange={e => handleItemFieldChange(idx, 'description', e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                                        placeholder="e.g. BSMT Gala Set"
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="text"
                                        list={`sizes-record-${idx}`}
                                        value={it.size}
                                        onChange={e => handleItemSizeChange(idx, e.target.value)}
                                        className="w-full px-1.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-center font-mono font-medium text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                                        placeholder="M, L, XL"
                                      />
                                      {availableSizes.length > 0 && (
                                        <datalist id={`sizes-record-${idx}`}>
                                          {availableSizes.map(sz => (
                                            <option key={sz} value={sz} />
                                          ))}
                                        </datalist>
                                      )}
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        min="1"
                                        value={it.quantity}
                                        onChange={e => handleItemFieldChange(idx, 'quantity', e.target.value)}
                                        className="w-full px-1 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-center font-mono font-bold text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                                        placeholder="1"
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={it.cost_price}
                                        onChange={e => handleItemFieldChange(idx, 'cost_price', e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-right font-mono font-medium text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                                        placeholder="0.00"
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={it.selling_price}
                                        onChange={e => handleItemFieldChange(idx, 'selling_price', e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-right font-mono font-bold text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                                        placeholder="0.00"
                                      />
                                    </td>
                                    <td className="p-2 text-right font-mono font-bold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                                      ₱{rev.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className={`p-2 text-right font-mono font-bold border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap ${gp >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                      ₱{gp.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-1.5 text-center">
                                      {formData.items.length > 1 ? (
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveItem(idx)}
                                          className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                          title="Remove row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 mx-auto" />
                                        </button>
                                      ) : (
                                        <span className="text-neutral-300 dark:text-neutral-700 text-xs">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Summary Bar Footer */}
                        <div className="bg-[#ecfdf5] dark:bg-emerald-950/50 p-2.5 px-4 border-t border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider text-[10.5px]">
                              Total Items: {formData.items.length}
                            </span>
                            <span className="text-neutral-400">•</span>
                            <span className="font-medium text-emerald-800 dark:text-emerald-300 text-[10.5px]">
                              Total Qty: {formData.items.reduce((acc, it) => acc + (parseFloat(String(it.quantity)) || 0), 0)} pcs
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-right">
                            <div>
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase font-bold block">Revenue</span>
                              <span className="text-sm font-mono font-extrabold text-neutral-900 dark:text-white">
                                ₱{formData.items.reduce((acc, it) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase font-bold block">Income</span>
                              <span className="text-sm font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                                ₱{formData.items.reduce((acc, it) => {
                                  const q = parseFloat(String(it.quantity)) || 0;
                                  const cp = parseFloat(String(it.cost_price)) || 0;
                                  const sp = parseFloat(String(it.selling_price)) || 0;
                                  return acc + ((q * sp) - (q * cp));
                                }, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-emerald-200/60 dark:border-emerald-800/40">
                        <div>
                          <span className="text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300 block">
                            Coop Services &amp; Fees Breakdown
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => handleAddMultipleServiceItems(5)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                          >
                            + 5 Rows
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddMultipleServiceItems(10)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                          >
                            + 10 Rows
                          </button>
                          <button
                            type="button"
                            onClick={handleAddServiceItem}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-[10.5px] font-bold text-white transition-all shadow-xs cursor-pointer active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Service</span>
                          </button>
                        </div>
                      </div>

                      <div className="border border-emerald-300 dark:border-emerald-800/80 rounded-2xl overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-[#064e3b] text-white font-bold uppercase text-[9px] tracking-wider sticky top-0 z-10 border-b border-emerald-800">
                              <tr>
                                <th className="p-2 w-9 text-center border-r border-emerald-700/60">#</th>
                                <th className="p-2 min-w-[210px] border-r border-emerald-700/60">Service Name</th>
                                <th className="p-2 min-w-[160px] border-r border-emerald-700/60">Description / Location</th>
                                <th className="p-2 w-20 text-center border-r border-emerald-700/60">Qty</th>
                                <th className="p-2 w-28 text-right border-r border-emerald-700/60">Rate (₱)</th>
                                <th className="p-2 w-32 text-right border-r border-emerald-700/60">Revenue (₱)</th>
                                <th className="p-2 w-10 text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-neutral-900 text-xs">
                              {(formData.service_items || []).map((it, idx) => {
                                const q = parseFloat(String(it.quantity)) || 0;
                                const sp = parseFloat(String(it.selling_price)) || 0;
                                const rev = q * sp;
                                return (
                                  <tr key={it.id || idx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors">
                                    <td className="p-1.5 text-center font-mono font-bold text-neutral-500 border-r border-neutral-200 dark:border-neutral-800">
                                      {idx + 1}
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <ServiceSuggestionCombobox
                                        value={it.item}
                                        onChange={val => handleServiceItemFieldChange(idx, 'item', val)}
                                        onSelectOption={opt => {
                                          handleServiceItemFieldChange(idx, 'item', opt.item);
                                          if (opt.description) {
                                            handleServiceItemFieldChange(idx, 'description', opt.description);
                                          }
                                        }}
                                        suggestions={serviceDropdownSuggestions}
                                        placeholder="e.g. Wifi, Water, Locker..."
                                      />
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="text"
                                        value={it.description}
                                        onChange={e => handleServiceItemFieldChange(idx, 'description', e.target.value)}
                                        className="w-full px-2 py-1 rounded-md border border-transparent hover:border-emerald-300 focus:border-emerald-500 bg-transparent text-xs text-neutral-700 dark:text-neutral-300 focus:outline-none"
                                        placeholder="e.g. A bldg, Mashop, SHS..."
                                      />
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        min="1"
                                        value={it.quantity}
                                        onChange={e => handleServiceItemFieldChange(idx, 'quantity', e.target.value)}
                                        className="w-full px-1.5 py-1 rounded-md border border-transparent hover:border-emerald-300 focus:border-emerald-500 bg-transparent font-mono text-xs font-bold text-center text-neutral-900 dark:text-white focus:outline-none"
                                        placeholder="1"
                                      />
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={it.selling_price}
                                        onChange={e => handleServiceItemFieldChange(idx, 'selling_price', e.target.value)}
                                        className="w-full px-1.5 py-1 rounded-md border border-transparent hover:border-emerald-300 focus:border-emerald-500 bg-transparent font-mono text-xs text-right font-semibold text-neutral-900 dark:text-white focus:outline-none"
                                        placeholder="0.00"
                                      />
                                    </td>
                                    <td className="p-1.5 text-right font-mono font-bold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-800/30">
                                      ₱{rev.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-1 text-center">
                                      {(formData.service_items || []).length > 1 ? (
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveServiceItem(idx)}
                                          className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                          title="Remove service row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      ) : (
                                        <span className="text-neutral-300 dark:text-neutral-700 text-[10px]">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="bg-emerald-950/5 dark:bg-emerald-950/40 border-t border-emerald-200 dark:border-emerald-800/60 p-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3 text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">
                            <span>SERVICE ITEMS: {(formData.service_items || []).filter(i => i.item.trim() || (parseFloat(String(i.selling_price)) || 0) > 0).length}</span>
                            <span className="text-emerald-400">•</span>
                            <span>
                              Total Qty: {(formData.service_items || []).reduce((acc, it) => acc + (parseInt(String(it.quantity)) || 0), 0)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[9.5px] font-bold uppercase text-neutral-500 block">Service Revenue</span>
                            <span className="font-mono font-black text-sm text-neutral-900 dark:text-white">
                              ₱{(formData.service_items || []).reduce((acc, it) => {
                                const q = parseFloat(String(it.quantity)) || 0;
                                const sp = parseFloat(String(it.selling_price)) || 0;
                                return acc + (q * sp);
                              }, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Combined Grand Total Receipt Summary */}
                  <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                    <div className="flex items-center gap-4 text-neutral-600 dark:text-neutral-300">
                      <span>
                        Merchandise (Revenue): <strong className="font-mono text-neutral-900 dark:text-white">₱{formData.items.reduce((acc, it) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      </span>
                      <span>
                        Services: <strong className="font-mono text-neutral-900 dark:text-white">₱{(formData.service_items || []).reduce((acc, it) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      </span>
                    </div>
                    <div className="font-bold text-emerald-900 dark:text-emerald-300">
                      Grand Total Receipt: <span className="font-mono text-sm font-black ml-1">₱{(
                        formData.items.reduce((acc, it) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0) +
                        (formData.service_items || []).reduce((acc, it) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0)
                      ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              )}



              {/* Payment Method, Reference, Cashier, and Remarks */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Payment Mode
                    </label>
                    <AnimatedSelect
                      value={formData.payment_method}
                      onChange={val => setFormData({ ...formData, payment_method: val as any, reference_no: '' })}
                      options={PAYMENT_METHOD_OPTIONS}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Status (Cash Custody / Deposit)
                    </label>
                    <AnimatedSelect
                      value={formData.status || 'Cash in vault'}
                      onChange={val => setFormData({ ...formData, status: val as any })}
                      options={getStatusOptionsForTab(formData.tab)}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2.5 text-xs"
                    />
                  </div>
                </div>

                {/* Conditional Reference No for GCash, Bank Transfer, or Cheque */}
                {String(formData.payment_method).toLowerCase().includes('gcash') && (
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      GCash Reference (Last 4 Digits) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={formData.reference_no}
                      onChange={e => {
                        const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setFormData({ ...formData, reference_no: val });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 font-mono text-xs font-bold tracking-widest text-neutral-900 dark:text-white"
                      placeholder="e.g. 1234"
                    />
                  </div>
                )}

                {String(formData.payment_method).toLowerCase().includes('bank transfer') && (
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Bank Transfer Reference (Full) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.reference_no}
                      onChange={e => setFormData({ ...formData, reference_no: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-neutral-900 dark:text-white"
                      placeholder="Enter full transaction reference"
                    />
                  </div>
                )}

                {(String(formData.payment_method).toLowerCase().includes('cheque') || String(formData.payment_method).toLowerCase().includes('check')) && (
                  <div className="p-3 rounded-2xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <div>
                        <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                          Cheque Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.reference_no}
                          onChange={e => setFormData({ ...formData, reference_no: e.target.value })}
                          className="w-full px-3 py-2.5 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-neutral-900 dark:text-white"
                          placeholder="e.g. 0001234567"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                          Bank Name <span className="text-rose-500">*</span>
                        </label>
                        <AnimatedSelect
                          value={
                            BANK_OPTIONS.some(b => b.value === formData.bank_name)
                              ? formData.bank_name
                              : ''
                          }
                          onChange={val => {
                            setIsCustomBank(false);
                            setFormData({ ...formData, bank_name: val });
                          }}
                          options={BANK_OPTIONS}
                          placeholder="Select Bank (BDO / MBTC)"
                          buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2.5 text-xs"
                          menuClassName="w-full"
                        />
                      </div>
                    </div>

                    <p className="text-[10px] text-amber-700 dark:text-amber-300 flex items-center gap-1 font-medium">
                      <span>💡</span> Cheque number and issuing bank will be saved and printed on the official receipt.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Remarks (Status of Receipt)
                    </label>
                    <AnimatedSelect
                      value={formData.remarks || 'edit'}
                      onChange={val => setFormData({ ...formData, remarks: val as any })}
                      options={REMARKS_OPTIONS}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Collected By / Cashier
                    </label>
                    <AnimatedSelect
                      value={formData.collected_by}
                      onChange={val => setFormData({ ...formData, collected_by: val })}
                      options={CASHIER_OPTIONS}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-outline-variant/60 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-primary dark:bg-secondary text-white dark:text-neutral-950 transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  Save Collection Entry
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* EDIT & SEAL/FILE COLLECTION MODAL (ADMIN ONLY) */}
      {editingItem && editFormData && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop">
          <div className={`bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl ${editFormData.tab === 'sales_services' ? 'max-w-5xl' : 'max-w-2xl'} w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop transition-all duration-200`}>
            {/* Modal Header */}
            <div className="p-5 border-b border-outline-variant/60 flex items-center justify-between bg-surface-container-lowest dark:bg-neutral-900">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  isCollectionSealed(editingItem)
                    ? isEditOverride
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-primary/10 text-primary dark:text-secondary'
                }`}>
                  {isCollectionSealed(editingItem) ? (
                    isEditOverride ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />
                  ) : (
                    <Edit3 className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-neutral-900 dark:text-white">
                      {isCollectionSealed(editingItem)
                        ? (isEditOverride ? 'Override Sealed Collection' : 'Sealed & Filed Collection')
                        : 'Edit Collection Receipt'}
                    </h3>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 font-bold text-primary dark:text-secondary">
                      {editFormData.or_no}
                    </span>
                    {isCollectionSealed(editingItem) && isEditOverride && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        Override Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500">
                    {isCollectionSealed(editingItem)
                      ? (isEditOverride
                          ? 'Admin Override is enabled. You can now modify or delete this filed collection entry.'
                          : 'This collection entry is filed and locked in the official registry. Use Override to edit or delete.')
                      : 'Modify collection receipt details or seal as filed into master registry.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {renderBackToReportButton(true)}
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setEditFormData(null);
                    setIsEditOverride(false);
                  }}
                  className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <form
              onSubmit={e => {
                e.preventDefault();
                handleUpdateCollection(false);
              }}
              className="p-5 overflow-y-auto space-y-4 text-xs"
            >
              {/* Permanent Lock Banner & Admin Override Controls if already filed */}
              {isCollectionSealed(editingItem) && (
                isEditOverride ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Unlock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-bold text-amber-900 dark:text-amber-200">
                          Admin Override Unlocked — Editing Enabled
                        </p>
                        <p className="text-amber-800 dark:text-amber-300/90 text-[11px] mt-0.5">
                          All fields are unlocked. You can save modifications while keeping it filed, unseal it back to Completed, or delete it.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(editingItem, undefined, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition-all shadow-xs cursor-pointer active:scale-95"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Entry</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditOverride(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/40 bg-white/80 dark:bg-neutral-900/80 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-bold text-[11px] transition-all cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Re-Lock</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Lock className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-bold text-emerald-900 dark:text-emerald-200">
                          Collection Entry is Sealed &amp; Filed (Locked)
                        </p>
                        <p className="text-emerald-700 dark:text-emerald-300 text-[11px] mt-0.5">
                          This entry is sealed in the registry. Use Admin Override to unlock editing or delete this entry.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => setIsEditOverride(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] transition-all shadow-xs cursor-pointer active:scale-95"
                        title="Unlock fields to edit this filed collection receipt"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Override &amp; Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(editingItem, undefined, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 font-bold text-[11px] transition-all cursor-pointer active:scale-95"
                        title="Delete this filed collection receipt via Admin Override"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Override Delete</span>
                      </button>
                    </div>
                  </div>
                )
              )}


              {/* Basic Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    Receipt #
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isEditLocked}
                    value={editFormData.or_no}
                    onChange={e => setEditFormData({ ...editFormData, or_no: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent font-mono font-bold text-xs text-neutral-900 dark:text-white focus:border-primary focus:ring-1 focus:ring-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                    placeholder="Enter receipt number"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    Transaction Date
                  </label>
                  <input
                    type="date"
                    required
                    disabled={isEditLocked}
                    value={editFormData.date}
                    onChange={e => setEditFormData({ ...editFormData, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent text-xs text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Payor Name / Member Fields */}
              {editFormData.tab === 'sales_services' ? (
                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isEditLocked}
                    value={editFormData.payor_name}
                    onChange={e => setEditFormData({ ...editFormData, payor_name: e.target.value, member_id: '' })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent text-xs text-neutral-900 dark:text-white font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                    placeholder="Enter customer / buyer name..."
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div ref={editMemberComboboxRef} className="relative">
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Member Name
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        disabled={isEditLocked}
                        value={editFormData.payor_name}
                        onFocus={() => {
                          if (!isEditLocked) setIsEditMemberDropdownOpen(true);
                        }}
                        onChange={e => handleEditMemberNameChange(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 rounded-xl border border-outline-variant/60 bg-transparent text-xs text-neutral-900 dark:text-white font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                        placeholder="Search or enter member name..."
                      />
                      {!isEditLocked && (
                        <button
                          type="button"
                          onClick={() => setIsEditMemberDropdownOpen(prev => !prev)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                        >
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isEditMemberDropdownOpen ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                    </div>

                    {/* Dropdown list */}
                    {isEditMemberDropdownOpen && !isEditLocked && (
                      <div className="absolute left-0 right-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl bg-white dark:bg-neutral-800 border border-outline-variant/60 shadow-2xl py-1 custom-scrollbar origin-top">
                        {editFilteredMembers.length === 0 ? (
                          <div className="px-3 py-3 text-center text-xs text-neutral-400">
                            No matching member found. You can keep typing custom name.
                          </div>
                        ) : (
                          editFilteredMembers.map(m => {
                            const isSelected = m.name.toLowerCase() === (editFormData.payor_name || '').toLowerCase();
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handleSelectEditMember(m)}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-secondary font-bold'
                                    : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/60'
                                }`}
                              >
                                <div className="flex flex-col min-w-0">
                                  <span className="font-semibold truncate">{m.name}</span>
                                  {m.member_no && (
                                    <span className="text-[10px] font-mono text-neutral-400">ID: {m.member_no}</span>
                                  )}
                                </div>
                                {isSelected && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Member ID
                    </label>
                    <input
                      type="text"
                      disabled={isEditLocked}
                      value={editFormData.member_id}
                      onChange={e => setEditFormData({ ...editFormData, member_id: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-transparent font-mono text-xs text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                      placeholder="Auto-filled on member select"
                    />
                  </div>
                </div>
              )}

              {/* Dynamic Fields for Credit */}
              {editFormData.tab === 'credit' && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-300/70 dark:border-emerald-800/40 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-emerald-200/80 dark:border-emerald-800/50 pb-2 gap-1">
                    <div>
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300 block">
                        Credit &amp; Loan Repayment Breakdown
                      </span>
                      <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400 font-medium">
                        Pay Principal, Interest, Fines, Common Share, Membership Fee, or UC Billing
                      </span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      Total: ₱{(editFormData.loans.reduce((acc: number, l: FormLoanEntry) => acc + (parseFloat(l.principal_amount || '0') || 0) + (parseFloat(l.interest_amount || '0') || 0) + (parseFloat(l.fines_amount || '0') || 0), 0) + (parseFloat(editFormData.common_share_amount || '0') || 0) + (parseFloat(editFormData.membership_fee || '0') || 0) + (parseFloat(editFormData.billing_amount || '0') || 0) + (parseFloat(editFormData.particulars_amount || '0') || 0)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* Multi-Loan Cards List */}
                  <div className="space-y-3">
                    {editFormData.loans.map((loan: FormLoanEntry, idx: number) => (
                      <div
                        key={loan.id}
                        className={`p-3 rounded-xl bg-white/80 dark:bg-neutral-900/70 border border-emerald-200/90 dark:border-emerald-800/50 space-y-2.5 transition-all ${
                          editFormData.loans.length > 1 ? 'shadow-xs' : ''
                        }`}
                      >
                        {editFormData.loans.length > 1 && (
                          <div className="flex items-center justify-between border-b border-emerald-100 dark:border-emerald-900/50 pb-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                              Loan / Payment Item #{idx + 1}
                            </span>
                            {!isEditLocked && (
                              <button
                                type="button"
                                onClick={() => handleRemoveEditLoan(idx)}
                                className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 flex items-center gap-1 cursor-pointer transition-colors"
                                title="Remove this loan"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            )}
                          </div>
                        )}

                        {/* Principal */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Account / Particulars (Principal)
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                            <AnimatedSelect
                              value={loan.loan_account}
                              onChange={val => handleEditLoanFieldChange(idx, 'loan_account', val)}
                              options={loansPayableOptions}
                              placeholder="Select Loans Receivable..."
                              disabled={isEditLocked}
                              buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                            />
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={isEditLocked}
                                value={loan.principal_amount}
                                onChange={e => handleEditLoanFieldChange(idx, 'principal_amount', e.target.value)}
                                className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Interest */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Interest Received
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                            <AnimatedSelect
                              value={loan.interest_account}
                              onChange={val => handleEditLoanFieldChange(idx, 'interest_account', val)}
                              options={interestReceivedOptions}
                              placeholder="Select Interest Received..."
                              disabled={isEditLocked}
                              buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                            />
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={isEditLocked}
                                value={loan.interest_amount}
                                onChange={e => handleEditLoanFieldChange(idx, 'interest_amount', e.target.value)}
                                className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Fines */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Fines &amp; Penalties
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                            <AnimatedSelect
                              value={loan.fines_account}
                              onChange={val => handleEditLoanFieldChange(idx, 'fines_account', val)}
                              options={finesOptions}
                              placeholder="Select Fines..."
                              disabled={isEditLocked}
                              buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                            />
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={isEditLocked}
                                value={loan.fines_amount}
                                onChange={e => handleEditLoanFieldChange(idx, 'fines_amount', e.target.value)}
                                className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add Another Loan Item */}
                  {!isEditLocked && (
                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={handleAddEditLoan}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-emerald-500/70 dark:border-emerald-500/50 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 transition-all cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Another Loan / Payment Item
                      </button>
                    </div>
                  )}

                  {/* Common Share */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <input
                        type="text"
                        readOnly
                        value="Common Share"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={isEditLocked}
                          value={editFormData.common_share_amount}
                          onChange={e => setEditFormData({ ...editFormData, common_share_amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Membership Fee */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <input
                        type="text"
                        readOnly
                        value="Membership Fee"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={isEditLocked}
                          value={editFormData.membership_fee}
                          onChange={e => setEditFormData({ ...editFormData, membership_fee: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* University of Cebu Inc. (Billing) */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <input
                        type="text"
                        readOnly
                        value="University of Cebu Inc. (Billing)"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-default select-none focus:outline-none"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={isEditLocked}
                          value={editFormData.billing_amount}
                          onChange={e => setEditFormData({ ...editFormData, billing_amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* OTHERS */}
                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50 space-y-1">
                    <label className="block text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                      OTHERS
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2 items-center">
                      <AnimatedSelect
                        value={editFormData.other_category || 'Insurance Payment'}
                        onChange={val => setEditFormData({ ...editFormData, other_category: val })}
                        options={creditParticularsOptions}
                        placeholder="Select Others..."
                        disabled={isEditLocked}
                        buttonClassName="bg-white dark:bg-neutral-900 border-emerald-300 dark:border-emerald-800 font-medium py-2"
                      />
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-bold">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={isEditLocked}
                          value={editFormData.particulars_amount}
                          onChange={e => setEditFormData({ ...editFormData, particulars_amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-right text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Fields for Sales & Services */}
              {(editFormData.tab === 'sales_services' || editFormData.tab === 'sales' || editFormData.tab === 'services') && (
                <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-300/60 dark:border-emerald-800/40 space-y-3">
                  <div className="space-y-5">
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-emerald-200/60 dark:border-emerald-800/40">
                        <div>
                          <span className="text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300 block">
                            Merchandise Items &amp; Sales Breakdown
                          </span>
                        </div>
                        {!isEditLocked && (
                          <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-auto">
                            {(() => {
                              const zeroCostCount = (editFormData.items || []).filter(
                                (it: any) =>
                                  (parseFloat(String(it.cost_price)) || 0) <= 0 &&
                                  (String(it.item || '').trim() !== '' || (parseFloat(String(it.selling_price)) || 0) > 0)
                              ).length;
                              if (zeroCostCount === 0) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={handleEditTransferZeroCostToServices}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400/80 bg-amber-50 dark:bg-amber-950/40 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 transition-colors cursor-pointer"
                                  title="Move all merchandise rows with Cost = ₱0 into Coop Services / Fees"
                                >
                                  <span>Move Cost=₱0 to Services ({zeroCostCount})</span>
                                </button>
                              );
                            })()}
                            {(editFormData.items || []).some((it: any) => isMerchCostCheckable(it) && (parseFloat(String(it.cost_price || 0)) || 0) <= 0) && (
                              <button
                                type="button"
                                onClick={handleAutoFillEditCosts}
                                className="px-2.5 py-1 rounded-lg border border-amber-500/50 bg-amber-500/15 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                                title="Auto-fill ₱0 cost items from Sales Registry catalog"
                              >
                                Auto-Fill Costs
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleEditAddMultipleItems(5)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                              title="Add 5 empty rows"
                            >
                              + 5 Rows
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditAddMultipleItems(10)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                              title="Add 10 empty rows"
                            >
                              + 10 Rows
                            </button>
                            <button
                              type="button"
                              onClick={handleEditAddItem}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-[10.5px] font-bold text-white transition-all shadow-xs cursor-pointer active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Item</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Items Table (Spacious Horizontal Layout for 50+ items) */}
                      <div className="border border-emerald-300 dark:border-emerald-800/80 rounded-2xl overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-[#064e3b] text-white font-bold uppercase text-[9px] tracking-wider sticky top-0 z-10 border-b border-emerald-800">
                              <tr>
                                <th className="p-2 w-9 text-center border-r border-emerald-700/60">#</th>
                                <th className="p-2 min-w-[210px] border-r border-emerald-700/60">Item Name</th>
                                <th className="p-2 min-w-[140px] border-r border-emerald-700/60">Description / Category</th>
                                <th className="p-2 w-24 border-r border-emerald-700/60 text-center">Size</th>
                                <th className="p-2 w-16 text-center border-r border-emerald-700/60">Qty</th>
                                <th className="p-2 w-24 text-right border-r border-emerald-700/60">Cost (₱)</th>
                                <th className="p-2 w-24 text-right border-r border-emerald-700/60">Selling (₱)</th>
                                <th className="p-2 w-28 text-right border-r border-emerald-700/60">Revenue (₱)</th>
                                <th className="p-2 w-28 text-right border-r border-emerald-700/60">Profit (₱)</th>
                                <th className="p-2 w-10 text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-neutral-900 text-xs">
                              {(editFormData.items || []).map((it: any, idx: number) => {
                                const q = parseFloat(String(it.quantity)) || 0;
                                const cp = parseFloat(String(it.cost_price)) || 0;
                                const sp = parseFloat(String(it.selling_price)) || 0;
                                const rev = q * sp;
                                const gp = rev - (q * cp);

                                // Available size variants from Sales Registry catalog for datalist suggestions
                                const availableSizes = Array.from(
                                  new Set(
                                    salesCatalogItems
                                      .filter(c => (c.item_name || '').trim().toLowerCase() === (it.item || '').trim().toLowerCase() && c.size)
                                      .map(c => c.size.trim())
                                  )
                                );

                                return (
                                  <tr key={it.id || idx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors">
                                    <td className="p-1.5 text-center font-mono font-bold text-neutral-500 border-r border-neutral-200 dark:border-neutral-800">
                                      {idx + 1}
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <SalesRegistryItemCombobox
                                        value={it.item}
                                        catalog={salesCatalogItems}
                                        disabled={isEditLocked}
                                        onChange={val => handleEditItemFieldChange(idx, 'item', val)}
                                        onSelectItem={item => handleEditSelectCatalogItem(idx, item)}
                                        placeholder="Select item from Sales Registry..."
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="text"
                                        disabled={isEditLocked}
                                        value={it.description}
                                        onChange={e => handleEditItemFieldChange(idx, 'description', e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="e.g. BSMT Gala Set"
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="text"
                                        list={`sizes-edit-${idx}`}
                                        disabled={isEditLocked}
                                        value={it.size}
                                        onChange={e => handleEditItemSizeChange(idx, e.target.value)}
                                        className="w-full px-1.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-center font-mono font-medium text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="M, L, XL"
                                      />
                                      {availableSizes.length > 0 && (
                                        <datalist id={`sizes-edit-${idx}`}>
                                          {availableSizes.map(sz => (
                                            <option key={sz} value={sz} />
                                          ))}
                                        </datalist>
                                      )}
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        min="1"
                                        disabled={isEditLocked}
                                        value={it.quantity}
                                        onChange={e => handleEditItemFieldChange(idx, 'quantity', e.target.value)}
                                        className="w-full px-1 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-center font-mono font-bold text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="1"
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        disabled={isEditLocked}
                                        value={it.cost_price}
                                        onChange={e => handleEditItemFieldChange(idx, 'cost_price', e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-right font-mono font-medium text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="0.00"
                                      />
                                    </td>
                                    <td className="p-1.5 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        disabled={isEditLocked}
                                        value={it.selling_price}
                                        onChange={e => handleEditItemFieldChange(idx, 'selling_price', e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-right font-mono font-bold text-neutral-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="0.00"
                                      />
                                    </td>
                                    <td className="p-2 text-right font-mono font-bold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                                      ₱{rev.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className={`p-2 text-right font-mono font-bold border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap ${gp >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                      ₱{gp.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-1.5 text-center">
                                      {(editFormData.items || []).length > 1 && !isEditLocked ? (
                                        <button
                                          type="button"
                                          onClick={() => handleEditRemoveItem(idx)}
                                          className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                          title="Remove row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 mx-auto" />
                                        </button>
                                      ) : (
                                        <span className="text-neutral-300 dark:text-neutral-700 text-xs">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Summary Bar Footer */}
                        <div className="bg-[#ecfdf5] dark:bg-emerald-950/50 p-2.5 px-4 border-t border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider text-[10.5px]">
                              Total Items: {(editFormData.items || []).length}
                            </span>
                            <span className="text-neutral-400">•</span>
                            <span className="font-medium text-emerald-800 dark:text-emerald-300 text-[10.5px]">
                              Total Qty: {(editFormData.items || []).reduce((acc: number, it: any) => acc + (parseFloat(String(it.quantity)) || 0), 0)} pcs
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-right">
                            <div>
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase font-bold block">Revenue</span>
                              <span className="text-sm font-mono font-extrabold text-neutral-900 dark:text-white">
                                ₱{(editFormData.items || []).reduce((acc: number, it: any) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase font-bold block">Income</span>
                              <span className="text-sm font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                                ₱{(editFormData.items || []).reduce((acc: number, it: any) => {
                                  const q = parseFloat(String(it.quantity)) || 0;
                                  const cp = parseFloat(String(it.cost_price)) || 0;
                                  const sp = parseFloat(String(it.selling_price)) || 0;
                                  return acc + ((q * sp) - (q * cp));
                                }, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-emerald-200/60 dark:border-emerald-800/40">
                        <div>
                          <span className="text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300 block">
                            Coop Services &amp; Fees Breakdown
                          </span>
                        </div>
                        {!isEditLocked && (
                          <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-auto">
                            {(() => {
                              const merchInSvcCount = (editFormData.service_items || []).filter(isLikelyMerchandiseInService).length;
                              if (merchInSvcCount === 0) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={handleEditTransferMerchFromServices}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400/80 bg-amber-50 dark:bg-amber-950/40 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 transition-colors cursor-pointer"
                                  title="Move all detected merchandise rows into Store Merchandise / Sales"
                                >
                                  <span>Move Merch to Merchandise ({merchInSvcCount})</span>
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => handleEditAddMultipleServiceItems(5)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                            >
                              + 5 Rows
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditAddMultipleServiceItems(10)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                            >
                              + 10 Rows
                            </button>
                            <button
                              type="button"
                              onClick={handleEditAddServiceItem}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-[10.5px] font-bold text-white transition-all shadow-xs cursor-pointer active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Service</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="border border-emerald-300 dark:border-emerald-800/80 rounded-2xl overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-[#064e3b] text-white font-bold uppercase text-[9px] tracking-wider sticky top-0 z-10 border-b border-emerald-800">
                              <tr>
                                <th className="p-2 w-9 text-center border-r border-emerald-700/60">#</th>
                                <th className="p-2 min-w-[210px] border-r border-emerald-700/60">Service Name</th>
                                <th className="p-2 min-w-[160px] border-r border-emerald-700/60">Description / Location</th>
                                <th className="p-2 w-20 text-center border-r border-emerald-700/60">Qty</th>
                                <th className="p-2 w-28 text-right border-r border-emerald-700/60">Rate (₱)</th>
                                <th className="p-2 w-32 text-right border-r border-emerald-700/60">Revenue (₱)</th>
                                <th className="p-2 w-10 text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-neutral-900 text-xs">
                              {(editFormData.service_items || []).map((it: any, idx: number) => {
                                const q = parseFloat(String(it.quantity)) || 0;
                                const sp = parseFloat(String(it.selling_price)) || 0;
                                const rev = q * sp;
                                return (
                                  <tr key={it.id || idx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors">
                                    <td className="p-1.5 text-center font-mono font-bold text-neutral-500 border-r border-neutral-200 dark:border-neutral-800">
                                      {idx + 1}
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <ServiceSuggestionCombobox
                                        value={it.item}
                                        disabled={isEditLocked}
                                        onChange={val => handleEditServiceItemFieldChange(idx, 'item', val)}
                                        onSelectOption={opt => {
                                          handleEditServiceItemFieldChange(idx, 'item', opt.item);
                                          if (opt.description) {
                                            handleEditServiceItemFieldChange(idx, 'description', opt.description);
                                          }
                                        }}
                                        suggestions={serviceDropdownSuggestions}
                                        placeholder="e.g. Wifi, Water, Locker..."
                                      />
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="text"
                                        disabled={isEditLocked}
                                        value={it.description}
                                        onChange={e => handleEditServiceItemFieldChange(idx, 'description', e.target.value)}
                                        className="w-full px-2 py-1 rounded-md border border-transparent hover:border-emerald-300 focus:border-emerald-500 bg-transparent text-xs text-neutral-700 dark:text-neutral-300 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="e.g. A bldg, Mashop, SHS..."
                                      />
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        min="1"
                                        disabled={isEditLocked}
                                        value={it.quantity}
                                        onChange={e => handleEditServiceItemFieldChange(idx, 'quantity', e.target.value)}
                                        className="w-full px-1.5 py-1 rounded-md border border-transparent hover:border-emerald-300 focus:border-emerald-500 bg-transparent font-mono text-xs font-bold text-center text-neutral-900 dark:text-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="1"
                                      />
                                    </td>
                                    <td className="p-1 border-r border-neutral-200 dark:border-neutral-800">
                                      <input
                                        type="number"
                                        step="0.01"
                                        disabled={isEditLocked}
                                        value={it.selling_price}
                                        onChange={e => handleEditServiceItemFieldChange(idx, 'selling_price', e.target.value)}
                                        className="w-full px-1.5 py-1 rounded-md border border-transparent hover:border-emerald-300 focus:border-emerald-500 bg-transparent font-mono text-xs text-right font-semibold text-neutral-900 dark:text-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                                        placeholder="0.00"
                                      />
                                    </td>
                                    <td className="p-1.5 text-right font-mono font-bold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-800/30">
                                      ₱{rev.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-1 text-center">
                                      {!isEditLocked ? (
                                        <div className="inline-flex items-center justify-center gap-0.5">
                                          {(String(it.item || '').trim() !== '' || (parseFloat(String(it.selling_price)) || 0) > 0) && (
                                            <button
                                              type="button"
                                              onClick={() => handleEditMoveSingleServiceToMerch(idx)}
                                              className="p-1 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                                              title="Move row to Store Merchandise / Sales"
                                            >
                                              <ShoppingBag className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          {(editFormData.service_items || []).length > 1 && (
                                            <button
                                              type="button"
                                              onClick={() => handleEditRemoveServiceItem(idx)}
                                              className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                              title="Remove service row"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-neutral-300 dark:text-neutral-700 text-[10px]">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="bg-emerald-950/5 dark:bg-emerald-950/40 border-t border-emerald-200 dark:border-emerald-800/60 p-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3 text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">
                            <span>SERVICE ITEMS: {(editFormData.service_items || []).filter((i: any) => String(i.item || '').trim() || (parseFloat(String(i.selling_price)) || 0) > 0).length}</span>
                            <span className="text-emerald-400">•</span>
                            <span>
                              Total Qty: {(editFormData.service_items || []).reduce((acc: number, it: any) => acc + (parseInt(String(it.quantity)) || 0), 0)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[9.5px] font-bold uppercase text-neutral-500 block">Service Revenue</span>
                            <span className="font-mono font-black text-sm text-neutral-900 dark:text-white">
                              ₱{(editFormData.service_items || []).reduce((acc: number, it: any) => {
                                const q = parseFloat(String(it.quantity)) || 0;
                                const sp = parseFloat(String(it.selling_price)) || 0;
                                return acc + (q * sp);
                              }, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Combined Grand Total Receipt Summary */}
                  <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                    <div className="flex items-center gap-4 text-neutral-600 dark:text-neutral-300">
                      <span>
                        Merchandise (Revenue): <strong className="font-mono text-neutral-900 dark:text-white">₱{(editFormData.items || []).reduce((acc: number, it: any) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      </span>
                      <span>
                        Services: <strong className="font-mono text-neutral-900 dark:text-white">₱{(editFormData.service_items || []).reduce((acc: number, it: any) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      </span>
                    </div>
                    <div className="font-bold text-emerald-900 dark:text-emerald-300">
                      Grand Total Receipt: <span className="font-mono text-sm font-black ml-1">₱{(
                        (editFormData.items || []).reduce((acc: number, it: any) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0) +
                        (editFormData.service_items || []).reduce((acc: number, it: any) => acc + ((parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.selling_price)) || 0)), 0)
                      ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Method, Reference, Cashier, and Remarks */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Payment Mode
                    </label>
                    <AnimatedSelect
                      value={editFormData.payment_method}
                      onChange={val => setEditFormData({ ...editFormData, payment_method: val as PaymentMethod })}
                      options={PAYMENT_METHOD_OPTIONS}
                      placeholder="Select Payment Mode..."
                      disabled={isEditLocked}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Status (Cash Custody / Deposit)
                    </label>
                    <AnimatedSelect
                      value={editFormData.status || 'Cash in vault'}
                      onChange={val => setEditFormData({ ...editFormData, status: val as any })}
                      options={getStatusOptionsForTab(editFormData.tab)}
                      placeholder="Select Status..."
                      disabled={isEditLocked}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Remarks (Status of Receipt)
                    </label>
                    <AnimatedSelect
                      value={editFormData.remarks || 'edit'}
                      onChange={val => setEditFormData({ ...editFormData, remarks: val as any })}
                      options={REMARKS_OPTIONS}
                      placeholder="Select Remarks..."
                      disabled={isEditLocked}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Cashier / Collector
                    </label>
                    <AnimatedSelect
                      value={editFormData.collected_by}
                      onChange={val => setEditFormData({ ...editFormData, collected_by: val })}
                      options={CASHIER_OPTIONS}
                      placeholder="Select Cashier..."
                      disabled={isEditLocked}
                      buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2 text-xs"
                    />
                  </div>
                </div>

                {String(editFormData.payment_method).toLowerCase().includes('gcash') && (
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      GCash Reference (Last 4 Digits) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      disabled={isEditLocked}
                      value={editFormData.reference_no}
                      onChange={e => setEditFormData({ ...editFormData, reference_no: e.target.value.replace(/\D/g, '') })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                      placeholder="e.g. 1234"
                    />
                  </div>
                )}

                {String(editFormData.payment_method).toLowerCase().includes('bank transfer') && (
                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      Bank Transfer Reference (Full) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={isEditLocked}
                      value={editFormData.reference_no}
                      onChange={e => setEditFormData({ ...editFormData, reference_no: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                      placeholder="Enter full transaction reference"
                    />
                  </div>
                )}

                {(String(editFormData.payment_method).toLowerCase().includes('cheque') || String(editFormData.payment_method).toLowerCase().includes('check')) && (
                  <div className="p-3 rounded-2xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <div>
                        <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                          Cheque Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          disabled={isEditLocked}
                          value={editFormData.reference_no}
                          onChange={e => setEditFormData({ ...editFormData, reference_no: e.target.value })}
                          className="w-full px-3 py-2.5 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 font-mono text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                          placeholder="e.g. 0001234567"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                          Bank Name <span className="text-rose-500">*</span>
                        </label>
                        <AnimatedSelect
                          value={
                            BANK_OPTIONS.some(b => b.value === editFormData.bank_name)
                              ? editFormData.bank_name
                              : editFormData.bank_name
                              ? 'Other Bank'
                              : ''
                          }
                          onChange={val => {
                            if (val === 'Other Bank') {
                              setIsEditCustomBank(true);
                              if (BANK_OPTIONS.some(b => b.value === editFormData.bank_name)) {
                                setEditFormData({ ...editFormData, bank_name: '' });
                              }
                            } else {
                              setIsEditCustomBank(false);
                              setEditFormData({ ...editFormData, bank_name: val });
                            }
                          }}
                          options={BANK_OPTIONS}
                          placeholder="Select Bank (BDO / MBTC)"
                          disabled={isEditLocked}
                          buttonClassName="bg-white dark:bg-neutral-900 border-outline-variant/60 font-semibold py-2.5 text-xs"
                          menuClassName="w-full"
                        />
                      </div>
                    </div>

                    {isEditCustomBank && (
                      <div className="animate-in fade-in duration-150">
                        <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                          Specify Other Bank Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          autoFocus
                          disabled={isEditLocked}
                          value={editFormData.bank_name}
                          onChange={e => setEditFormData({ ...editFormData, bank_name: e.target.value })}
                          className="w-full px-3 py-2.5 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
                          placeholder="Enter issuing bank name"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintReceipt(editingItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                    title="Print collection receipt"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Receipt</span>
                  </button>

                  {(!isEditLocked) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(editingItem, undefined, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition-all cursor-pointer"
                      title={isCollectionSealed(editingItem) ? 'Delete filed collection entry via Admin Override' : 'Delete collection entry'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isCollectionSealed(editingItem) ? 'Override Delete' : 'Delete'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isEditLocked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsEditOverride(true)}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-all shadow-xs active:scale-95 cursor-pointer flex items-center gap-1.5"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Override Lock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(null);
                          setEditFormData(null);
                          setIsEditOverride(false);
                        }}
                        className="px-5 py-2 rounded-xl text-xs font-bold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:opacity-90 transition-all cursor-pointer"
                      >
                        Close
                      </button>
                    </>
                  ) : isCollectionSealed(editingItem) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(null);
                          setEditFormData(null);
                          setIsEditOverride(false);
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        disabled={isSavingEdit}
                        onClick={() => handleUpdateCollection(false, true)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 transition-all cursor-pointer flex items-center gap-1.5"
                        title="Save changes and unseal status back to Edit"
                      >
                        {isSavingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlock className="w-3.5 h-3.5" />}
                        <span>Unseal &amp; Save</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isSavingEdit}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                        title="Save override changes and keep status as Sealed"
                      >
                        {isSavingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>Save Override (Keep Sealed)</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(null);
                          setEditFormData(null);
                          setIsEditOverride(false);
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={isSavingEdit}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                      >
                        {isSavingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>Save Changes</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* VIEW COLLECTION DETAIL MODAL */}
      {selectedItemForModal && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop">
            <div className="p-5 border-b border-outline-variant/60 flex items-center justify-between bg-surface-container-lowest dark:bg-neutral-900">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary dark:text-secondary flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-neutral-900 dark:text-white">
                    Collection Receipt Details
                  </h3>
                  <p className="text-xs text-neutral-500 font-mono">
                    {selectedItemForModal.or_no}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {renderBackToReportButton(true)}
                <button
                  type="button"
                  onClick={() => setSelectedItemForModal(null)}
                  className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-neutral-50 dark:bg-surface-container-low border border-outline-variant/60">
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-400">Date</span>
                  <p className="font-semibold text-neutral-900 dark:text-white mt-0.5">{selectedItemForModal.date}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-400">Category</span>
                  <p className="font-semibold text-primary dark:text-secondary mt-0.5">{formatCategoryBadge(selectedItemForModal.tab)}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-400">
                    {(selectedItemForModal.tab === 'sales_services' || selectedItemForModal.tab === 'sales' || selectedItemForModal.tab === 'services') ? 'Customer Name' : 'Member Name'}
                  </span>
                  <p className="font-semibold text-neutral-900 dark:text-white mt-0.5">{selectedItemForModal.payor_name}</p>
                  {selectedItemForModal.tab !== 'sales_services' && selectedItemForModal.tab !== 'sales' && selectedItemForModal.tab !== 'services' && selectedItemForModal.member_id && (
                    <p className="font-mono text-[10px] text-neutral-400">{selectedItemForModal.member_id}</p>
                  )}
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-400">Payment Method</span>
                  <p className="font-semibold text-neutral-900 dark:text-white mt-0.5">{selectedItemForModal.payment_method}</p>
                  {selectedItemForModal.payment_method === 'Cheque' ? (
                    <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 space-y-0.5">
                      {selectedItemForModal.bank_name && (
                        <div>Bank: <span className="font-bold text-neutral-900 dark:text-white">{selectedItemForModal.bank_name}</span></div>
                      )}
                      <div>Cheque #: <span className="font-bold text-neutral-900 dark:text-white">{selectedItemForModal.reference_no || '—'}</span></div>
                    </div>
                  ) : selectedItemForModal.reference_no ? (
                    <p className="text-[10px] text-neutral-500 font-mono mt-0.5">
                      Ref: {selectedItemForModal.payment_method === 'GCash' ? `****${selectedItemForModal.reference_no}` : selectedItemForModal.reference_no}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Category specifics */}
              <div className="p-4 rounded-2xl border border-outline-variant/60 space-y-2">
                <span className="text-[10px] uppercase font-bold text-neutral-400">Particulars Breakdown</span>
                {selectedItemForModal.tab === 'credit' && (
                  <div className="space-y-2">
                    {selectedItemForModal.loans && selectedItemForModal.loans.length > 0 ? (
                      selectedItemForModal.loans
                        .filter(loan => (loan.principal_amount || 0) > 0 || (loan.interest_amount || 0) > 0 || (loan.fines_amount || 0) > 0)
                        .map((loan, idx) => (
                          <div key={idx} className="p-2.5 rounded-xl bg-neutral-100/70 dark:bg-neutral-800/60 border border-outline-variant/40 space-y-1">
                            <p className="font-bold text-neutral-900 dark:text-white">
                              {loan.loan_account || `Loan #${idx + 1}`}
                            </p>
                            {loan.principal_amount !== undefined && loan.principal_amount > 0 && (
                              <p className="text-neutral-500">Principal: ₱{loan.principal_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                            )}
                            {loan.interest_amount !== undefined && loan.interest_amount > 0 && (
                              <p className="text-neutral-500">{loan.interest_account || 'Interest'}: ₱{loan.interest_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                            )}
                            {loan.fines_amount !== undefined && loan.fines_amount > 0 && (
                              <p className="text-neutral-500">{loan.fines_account || 'Fines & Penalties'}: ₱{loan.fines_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                            )}
                          </div>
                        ))
                    ) : (
                      (selectedItemForModal.principal_amount || selectedItemForModal.interest_amount || selectedItemForModal.fines_amount) ? (
                        <div className="space-y-1">
                          <p className="font-medium text-neutral-800 dark:text-neutral-200">Account: {normalizeLoanAccountName(selectedItemForModal.loan_account) || 'Loans Receivable'}</p>
                          {selectedItemForModal.principal_amount !== undefined && selectedItemForModal.principal_amount > 0 && (
                            <p className="text-neutral-500">Principal: ₱{selectedItemForModal.principal_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                          )}
                          {selectedItemForModal.interest_amount !== undefined && selectedItemForModal.interest_amount > 0 && (
                            <p className="text-neutral-500">{selectedItemForModal.interest_account || 'Interest'}: ₱{selectedItemForModal.interest_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                          )}
                          {selectedItemForModal.fines_amount !== undefined && selectedItemForModal.fines_amount > 0 && (
                            <p className="text-neutral-500">{selectedItemForModal.fines_account || 'Fines & Penalties'}: ₱{selectedItemForModal.fines_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                          )}
                        </div>
                      ) : null
                    )}
                    {selectedItemForModal.common_share_amount !== undefined && selectedItemForModal.common_share_amount > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-emerald-950 dark:text-emerald-200">Common Share</p>
                          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400">Share Capital Contribution</p>
                        </div>
                        <span className="font-mono font-bold text-xs text-emerald-800 dark:text-emerald-300">
                          ₱{selectedItemForModal.common_share_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                    {selectedItemForModal.membership_fee !== undefined && selectedItemForModal.membership_fee > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-emerald-950 dark:text-emerald-200">Membership Fee</p>
                          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400">Membership / Entry Fee</p>
                        </div>
                        <span className="font-mono font-bold text-xs text-emerald-800 dark:text-emerald-300">
                          ₱{selectedItemForModal.membership_fee.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                    {selectedItemForModal.billing_amount !== undefined && selectedItemForModal.billing_amount > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-emerald-950 dark:text-emerald-200">University of Cebu Inc. (Billing)</p>
                          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400">Institutional Billing Collection</p>
                        </div>
                        <span className="font-mono font-bold text-xs text-emerald-800 dark:text-emerald-300">
                          ₱{selectedItemForModal.billing_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                    {selectedItemForModal.particulars_amount !== undefined && selectedItemForModal.particulars_amount > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-emerald-950 dark:text-emerald-200">{selectedItemForModal.other_category || 'Particulars'}</p>
                          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400">Cooperative Particular Collection</p>
                        </div>
                        <span className="font-mono font-bold text-xs text-emerald-800 dark:text-emerald-300">
                          ₱{selectedItemForModal.particulars_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {(selectedItemForModal.tab === 'sales' || (selectedItemForModal.tab === 'sales_services' && (selectedItemForModal.item_name || (selectedItemForModal.items && selectedItemForModal.items.some((it) => !isServiceCollectionItem(it)))))) && (
                  <div className="space-y-2">
                    {(() => {
                      const merchItems = (selectedItemForModal.items || []).filter((it) => !isServiceCollectionItem(it));
                      if (merchItems.length > 0) {
                        const totalMerchProfit = merchItems.reduce((sum, it) => sum + (Number(it.gross_profit) || 0), 0);
                        return (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                                Merchandise Items Sold ({merchItems.length})
                              </span>
                              <span className="text-[10px] font-bold font-mono text-emerald-600 dark:text-emerald-400">
                                Merch Profit: ₱{totalMerchProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="overflow-x-auto rounded-xl border border-outline-variant/60">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-neutral-100 dark:bg-neutral-800 text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400">
                                  <tr>
                                    <th className="p-2">Item</th>
                                    <th className="p-2">Size</th>
                                    <th className="p-2 text-center">Qty</th>
                                    <th className="p-2 text-right">Selling</th>
                                    <th className="p-2 text-right">Revenue</th>
                                    <th className="p-2 text-right">Profit</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/40">
                                  {merchItems.map((it, idx) => (
                                    <tr key={it.id || idx}>
                                      <td className="p-2 font-semibold">
                                        {it.item}
                                        {it.description && <span className="block text-[10px] text-neutral-400 font-normal">{it.description}</span>}
                                      </td>
                                      <td className="p-2 font-mono text-[10px] text-neutral-500">{it.size || '—'}</td>
                                      <td className="p-2 text-center font-mono font-bold">{it.quantity}</td>
                                      <td className="p-2 text-right font-mono">₱{(Number(it.selling_price) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                                      <td className="p-2 text-right font-mono font-bold text-neutral-900 dark:text-white">₱{(Number(it.revenue) || (Number(it.quantity) * Number(it.selling_price)) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                                      <td className="p-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">₱{(Number(it.gross_profit) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      }
                      if (selectedItemForModal.item_name) {
                        return (
                          <div className="space-y-1">
                            <p className="font-medium text-neutral-800 dark:text-neutral-200">Item: {selectedItemForModal.item_name || 'Store Item'}</p>
                            <p className="text-neutral-500">Category: {selectedItemForModal.item_category || 'Uniform'}</p>
                            <p className="text-neutral-500">Quantity: {selectedItemForModal.quantity || 1} pcs @ ₱{(selectedItemForModal.unit_price || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                )}
                {(() => {
                  const serviceItems = (selectedItemForModal.items || []).filter((it) => isServiceCollectionItem(it));
                  if (serviceItems.length > 0) {
                    const totalServiceRev = serviceItems.reduce((sum, it) => sum + (Number(it.revenue) || (Number(it.quantity) * Number(it.selling_price)) || 0), 0);
                    return (
                      <div className="space-y-1.5 pt-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300 block">
                            Coop Services / Fees ({serviceItems.length})
                          </span>
                          <span className="text-[10px] font-bold font-mono text-teal-600 dark:text-teal-400">
                            Service Revenue: ₱{totalServiceRev.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="overflow-x-auto rounded-xl border border-outline-variant/60">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-neutral-100 dark:bg-neutral-800 text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400">
                              <tr>
                                <th className="p-2">Service</th>
                                <th className="p-2 text-center">Qty</th>
                                <th className="p-2 text-right">Rate</th>
                                <th className="p-2 text-right">Revenue</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/40">
                              {serviceItems.map((it, idx) => (
                                <tr key={it.id || idx}>
                                  <td className="p-2 font-semibold">
                                    {it.item}
                                    {it.description && <span className="block text-[10px] text-neutral-400 font-normal">{it.description}</span>}
                                  </td>
                                  <td className="p-2 text-center font-mono font-bold">{it.quantity}</td>
                                  <td className="p-2 text-right font-mono">₱{(Number(it.selling_price) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                                  <td className="p-2 text-right font-mono font-bold text-teal-700 dark:text-teal-300">₱{(Number(it.revenue) || (Number(it.quantity) * Number(it.selling_price)) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  }
                  if (selectedItemForModal.tab === 'services' || (selectedItemForModal.tab === 'sales_services' && selectedItemForModal.service_type)) {
                    return (
                      <div className="space-y-1">
                        <p className="font-medium text-neutral-800 dark:text-neutral-200">Service: {selectedItemForModal.service_type || 'Services'}</p>
                        <p className="text-neutral-500">Count / Units: {selectedItemForModal.service_copies || 1} @ ₱{(selectedItemForModal.service_rate || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                      </div>
                    );
                  }
                  return null;
                })()}
                {selectedItemForModal.tab === 'others' && (
                  <div className="space-y-1">
                    <p className="font-medium text-neutral-800 dark:text-neutral-200">{selectedItemForModal.particulars || 'General Miscellaneous'}</p>
                    {selectedItemForModal.other_category && <p className="text-neutral-500">Classification: {selectedItemForModal.other_category}</p>}
                  </div>
                )}
                {selectedItemForModal.remarks && (
                  <p className="text-neutral-400 italic text-[11px] pt-1 border-t border-outline-variant/40">
                    Remarks: {selectedItemForModal.remarks}
                  </p>
                )}
              </div>

              {/* Total Amount Box */}
              <div className="p-4 rounded-2xl bg-primary/5 dark:bg-secondary/5 border border-primary/20 dark:border-secondary/20 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-500">Total Collected</span>
                  <div className="text-xl font-headline font-black text-primary dark:text-secondary mt-0.5">
                    ₱{getDisplayCollectionAmount(selectedItemForModal).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-neutral-500">Cashier</span>
                  <div className="font-medium text-neutral-800 dark:text-neutral-200 text-xs mt-0.5">
                    {selectedItemForModal.collected_by}
                  </div>
                </div>
              </div>

              {/* Actions inside Detail Modal */}
              <div className="pt-3 border-t border-outline-variant/60 flex items-center justify-between">
                {isCollectionSealed(selectedItemForModal) ? (
                  isAdmin ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(selectedItemForModal, undefined, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition-all cursor-pointer"
                      title="Delete sealed collection entry via Admin Override"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Override Delete</span>
                    </button>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-neutral-400 bg-neutral-100 dark:bg-neutral-800 cursor-not-allowed border border-neutral-200 dark:border-neutral-700"
                      title="Sealed collections cannot be deleted"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Locked / Sealed</span>
                    </span>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(selectedItemForModal.id)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all cursor-pointer"
                  >
                    Delete Entry
                  </button>
                )}
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        const itemToEdit = selectedItemForModal;
                        const wasFiled = isCollectionSealed(itemToEdit);
                        setSelectedItemForModal(null);
                        handleOpenEditModal(itemToEdit);
                        if (wasFiled) setIsEditOverride(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isCollectionSealed(selectedItemForModal)
                          ? 'bg-amber-500 hover:bg-amber-600 text-white'
                          : 'bg-primary text-white dark:bg-secondary dark:text-neutral-950 hover:brightness-110'
                      }`}
                    >
                      {isCollectionSealed(selectedItemForModal) ? <Unlock className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                      <span>{isCollectionSealed(selectedItemForModal) ? 'Override & Edit' : 'Edit & Seal'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePrintReceipt(selectedItemForModal)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedItemForModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:opacity-90 transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* SINGLE ITEM DELETE CONFIRMATION MODAL */}
      {itemToDelete && mounted && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-modal-pop">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/50 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-neutral-900 dark:text-white">
                  {isCollectionSealed(itemToDelete) ? 'Override Delete Sealed Collection' : 'Delete Collection Entry'}
                </h3>
                <p className="text-xs text-neutral-500 font-mono">Receipt #{itemToDelete.or_no}</p>
              </div>
            </div>

            {isCollectionSealed(itemToDelete) && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-900 dark:text-amber-200">
                    Admin Override Required
                  </p>
                  <p className="text-amber-800 dark:text-amber-300/90 text-[11px] mt-0.5">
                    This collection receipt is already marked as <span className="font-bold uppercase">Sealed &amp; Filed</span>. Proceeding will bypass the registry lock and permanently delete it.
                  </p>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-surface-container-low/60 dark:bg-neutral-800/60 border border-outline-variant/60 text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">{(itemToDelete.tab === 'sales_services' || itemToDelete.tab === 'sales' || itemToDelete.tab === 'services') ? 'Customer:' : 'Payor / Member:'}</span>
                <span className="font-semibold text-neutral-900 dark:text-white text-right max-w-[200px] truncate">{itemToDelete.payor_name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Amount Collected:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  ₱{itemToDelete.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Transaction Date:</span>
                <span className="text-neutral-700 dark:text-neutral-300">{itemToDelete.date ? new Date(itemToDelete.date).toLocaleDateString() : '—'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Payment Method:</span>
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">{itemToDelete.payment_method}</span>
              </div>
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Are you sure you want to permanently delete this collection receipt? This action cannot be undone.
            </p>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={confirmDeleteSingleItem}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                {isDeletingItem ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{isCollectionSealed(itemToDelete) ? 'Override & Delete' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* SEAL & FILE CONFIRMATION MODAL (ADMIN ONLY) */}
      {isSealModalOpen && editFormData && mounted && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-modal-pop">
            <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
              <div className="p-3 bg-emerald-100 dark:bg-emerald-950/60 rounded-2xl">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-neutral-900 dark:text-white">Seal &amp; File Collection Receipt</h3>
                <p className="text-xs text-neutral-500 font-mono">Receipt #{editFormData.or_no}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1.5">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                Warning: Permanent Lock
              </p>
              <p className="text-emerald-800 dark:text-emerald-300 text-[11px] leading-relaxed">
                Once sealed and filed, this collection entry status will become <span className="font-bold uppercase tracking-wider">Filed</span> and will be permanently locked against all future edits and deletions (identical to check vouchers on the disbursement page).
              </p>
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low/60 dark:bg-neutral-800/60 border border-outline-variant/60 text-xs space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Payor / Member:</span>
                <span className="font-semibold text-neutral-900 dark:text-white">{editFormData.payor_name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Total Amount:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  ₱{(parseFloat(editFormData.amount || '0') || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setIsSealModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => handleUpdateCollection(true)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                {isSavingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                <span>Confirm &amp; File</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* BULK DELETE CONFIRMATION MODAL */}
      {isBulkDeleteModalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-modal-pop">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/50 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-neutral-900 dark:text-white">Delete Selected Items</h3>
                <p className="text-xs text-neutral-500">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Are you sure you want to permanently delete <span className="font-bold text-rose-600">{selectedIds.length}</span> selected collection entries?
            </p>
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsBulkDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-all shadow-md active:scale-95 cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* PRINT-ONLY OFFICIAL UC-METC MPC DAILY COLLECTION SUMMARY SHEET */}
      <div className="hidden print:block text-black p-4 font-sans space-y-4">
        <div className="text-center border-b pb-3">
          <h2 className="text-sm font-black uppercase tracking-wider">
            UNIVERSITY OF CEBU - METC MULTIPURPOSE COOPERATIVE (UC-METC MPC)
          </h2>
          <p className="text-[10px] text-neutral-600">Alumnos, Mambaling, Cebu City • CDA Reg. No. 9520-1070000000029729</p>
          <h3 className="text-base font-black mt-2 uppercase tracking-wide">
            DAILY COLLECTION & CASH SUMMARY REPORT
          </h3>
          <p className="text-xs font-mono text-neutral-700">Date: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs border p-3 rounded bg-neutral-50 font-bold">
          <div>Credit Collections: ₱{collections.filter(c => c.tab === 'credit').reduce((s, c) => s + c.amount, 0).toFixed(2)}</div>
          <div>Sales & Services: ₱{collections.filter(c => c.tab === 'sales' || c.tab === 'services' || c.tab === 'sales_services').reduce((s, c) => s + getDisplayCollectionAmount(c), 0).toFixed(2)}</div>
          <div className="col-span-2 text-sm font-black text-right border-t pt-1">
            GRAND TOTAL COLLECTED: ₱{collections.reduce((s, c) => s + getDisplayCollectionAmount(c), 0).toFixed(2)}
          </div>
        </div>

        <div className="pt-8 grid grid-cols-3 gap-6 text-xs text-center">
          <div>
            <div className="border-b border-black pb-1 font-bold">CHINNETTE A. LAMOSTE</div>
            <div className="text-[10px] text-neutral-600 mt-0.5">Cashier / Collector</div>
          </div>
          <div>
            <div className="border-b border-black pb-1 font-bold">MARILOU LARIOSA</div>
            <div className="text-[10px] text-neutral-600 mt-0.5">Bookkeeper</div>
          </div>
          <div>
            <div className="border-b border-black pb-1 font-bold">MICHELLE M. PABLE</div>
            <div className="text-[10px] text-neutral-600 mt-0.5">General Manager</div>
          </div>
        </div>
      </div>

      {/* Print-only Acknowledgement Receipt */}
      <CollectionReceiptPrint item={printingReceipt} />

      {/* Invoice & AR Excel Import Modal */}
      {isImportModalOpen && (
        <InvoiceArExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onImportComplete={handleImportComplete}
          currentUser={currentUserDisplayName}
        />
      )}

      {/* UC Billing Endorsement Sheet Modal */}
      {billingSheetItem && (
        <BillingSheetModal
          item={billingSheetItem}
          receiptAmount={getDisplayCollectionAmount(billingSheetItem)}
          onClose={() => setBillingSheetItem(null)}
        />
      )}

      {/* Admin Manage Collection Dropdown Options Modal */}
      {isDropdownManagerOpen && isAdminUser && (
        <div
          onClick={() => !optionActionLoading && setIsDropdownManagerOpen(false)}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-modal-pop flex flex-col max-h-[85vh]"
          >
            <div className="px-5 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60">
              <div>
                <h3 className="font-headline text-sm font-bold text-on-surface dark:text-white">
                  Manage Collection Dropdown Options
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Add, rename, or remove options for Principal, Interest, Fines, and Others.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDropdownManagerOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 border-b border-outline-variant/30 flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'loan_principal', label: 'Principal' },
                  { key: 'loan_interest', label: 'Interest' },
                  { key: 'loan_fines', label: 'Fines' },
                  { key: 'other_particulars', label: 'Others' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveOptionTab(tab.key);
                    setEditingOptionId(null);
                    setConfirmDeleteOptionId(null);
                    setOptionActionError(null);
                  }}
                  className={`px-3 py-1.5 rounded-t-xl text-xs font-bold transition-colors cursor-pointer ${
                    activeOptionTab === tab.key
                      ? 'bg-[#064e3b] text-white'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  {tab.label} ({managedOptions[tab.key].length})
                </button>
              ))}
            </div>

            <div className="p-5 space-y-3 overflow-y-auto flex-1">
              {optionActionError && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {optionActionError}
                </div>
              )}

              {/* Add New Option */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newOptionLabel}
                  onChange={(e) => setNewOptionLabel(e.target.value)}
                  placeholder="Enter new dropdown option name..."
                  className="flex-1 px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-800 text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  disabled={optionActionLoading || !newOptionLabel.trim()}
                  onClick={async () => {
                    try {
                      setOptionActionLoading(true);
                      setOptionActionError(null);
                      await api.post('/collections/dropdown-options', {
                        category: activeOptionTab,
                        label: newOptionLabel.trim(),
                      });
                      setNewOptionLabel('');
                      await loadDropdownOptions();
                    } catch (err: any) {
                      setOptionActionError(err?.response?.data?.error?.message || 'Failed to add option.');
                    } finally {
                      setOptionActionLoading(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {/* Existing Options List */}
              <div className="divide-y divide-outline-variant/30 border border-outline-variant/40 rounded-xl overflow-hidden">
                {managedOptions[activeOptionTab].map((opt, oIdx) => {
                  const optId = opt.id;
                  const isEditingThis = optId !== undefined && editingOptionId === optId;
                  const isConfirmingDel = optId !== undefined && confirmDeleteOptionId === optId;

                  return (
                    <div
                      key={`${activeOptionTab}-${optId ?? opt.value}-${oIdx}`}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                    >
                      {isEditingThis ? (
                        <input
                          type="text"
                          value={editingOptionLabel}
                          onChange={(e) => setEditingOptionLabel(e.target.value)}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-emerald-500/60 bg-white dark:bg-neutral-800 text-xs text-on-surface dark:text-white outline-none"
                        />
                      ) : (
                        <span className="text-xs font-medium text-on-surface dark:text-neutral-200 truncate">
                          {opt.label}
                        </span>
                      )}

                      {optId !== undefined && (
                        <div className="flex items-center gap-1 shrink-0">
                          {isEditingThis ? (
                            <>
                              <button
                                type="button"
                                disabled={optionActionLoading || !editingOptionLabel.trim()}
                                onClick={async () => {
                                  try {
                                    setOptionActionLoading(true);
                                    setOptionActionError(null);
                                    await api.put(`/collections/dropdown-options/${optId}`, {
                                      label: editingOptionLabel.trim(),
                                    });
                                    setEditingOptionId(null);
                                    await loadDropdownOptions();
                                  } catch (err: any) {
                                    setOptionActionError(err?.response?.data?.error?.message || 'Failed to rename option.');
                                  } finally {
                                    setOptionActionLoading(false);
                                  }
                                }}
                                className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                                title="Save rename"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingOptionId(null)}
                                className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : isConfirmingDel ? (
                            <>
                              <button
                                type="button"
                                disabled={optionActionLoading}
                                onClick={async () => {
                                  try {
                                    setOptionActionLoading(true);
                                    setOptionActionError(null);
                                    await api.delete(`/collections/dropdown-options/${optId}`);
                                    setConfirmDeleteOptionId(null);
                                    await loadDropdownOptions();
                                  } catch (err: any) {
                                    setOptionActionError(err?.response?.data?.error?.message || 'Failed to delete option.');
                                  } finally {
                                    setOptionActionLoading(false);
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold hover:bg-rose-500/25 cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOptionId(null)}
                                className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteOptionId(null);
                                  setEditingOptionId(optId);
                                  setEditingOptionLabel(opt.label);
                                }}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                                title="Rename option"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOptionId(null);
                                  setConfirmDeleteOptionId(optId);
                                }}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                title="Delete option"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-outline-variant/40 bg-neutral-50 dark:bg-neutral-800/60 flex justify-end">
              <button
                type="button"
                onClick={() => setIsDropdownManagerOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CollectionPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 space-y-6 animate-pulse">
          <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/4"></div>
          <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded"></div>
          <div className="h-96 bg-gray-200 dark:bg-gray-700 rounded"></div>
        </div>
      }
    >
      <CollectionPageContent />
    </Suspense>
  );
}
