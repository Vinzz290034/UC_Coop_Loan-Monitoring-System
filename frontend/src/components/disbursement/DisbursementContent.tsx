'use client';

import React, { useState, useEffect, useCallback, useMemo, Suspense, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { saveFormDraft, loadFormDraft, clearFormDraft } from '@/lib/formDraft';
import BackButton from '@/components/BackButton';
import { dedupeAccountOptions } from '@/lib/accountCategories';
import { Skeleton } from '@/components/ui/Skeleton';
import UnifiedCvLfPrintModal, { getSignatoryTitle } from '@/components/loans/UnifiedCvLfPrintModal';
import {
  FileText,
  Search,
  RefreshCw,
  Plus,
  Trash2,
  ChevronDown,
  Printer,
  FileCheck,
  Receipt,
  X,
  Loader2,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  Layers,
  DollarSign,
  Calendar,
  PieChart,
  Sparkles,
  Edit3,
  FileSpreadsheet,
  ArrowUpDown,
  RotateCcw,
  AlertTriangle,
  FolderOpen,
  Lock,
  Clock,
  Send,
  Check,
  GripVertical,
  Unlock,
  ArrowLeft,
  User
} from 'lucide-react';

// Tab configuration matching the user spreadsheet structure
type DisbursementTab =
  | 'summary'
  | 'stl_replenishment'
  | 'revolving_fund_replenishment'
  | 'petty_cash_replenishment'
  | 'merchandise_payment'
  | 'operation_expense'
  | 'services_expense';

interface TabConfig {
  id: DisbursementTab;
  label: string;
  folderFilter: string; // Used for DB query (empty string means all check vouchers)
  defaultCategory: string; // Used when creating new CV
  description: string;
}

const DISBURSEMENT_TABS: TabConfig[] = [
  {
    id: 'summary',
    label: 'All Vouchers',
    folderFilter: '',
    defaultCategory: 'STL',
    description: 'Master registry of all check vouchers in order across all categories'
  },
  {
    id: 'stl_replenishment',
    label: 'STL Replenishment',
    folderFilter: 'STL',
    defaultCategory: 'STL',
    description: 'Check vouchers for Short Term Loan revolving replenishment'
  },
  {
    id: 'revolving_fund_replenishment',
    label: 'Revolving Fund Replenishment',
    folderFilter: 'Revolving Fund',
    defaultCategory: 'Revolving Fund',
    description: 'Revolving fund check vouchers, liquidations, and expense breakdowns'
  },
  {
    id: 'petty_cash_replenishment',
    label: 'Petty Cash Replenishment',
    folderFilter: 'Petty Cash',
    defaultCategory: 'Petty Cash',
    description: 'Check vouchers for office petty cash replenishment'
  },
  {
    id: 'merchandise_payment',
    label: 'Merchandise Payment',
    folderFilter: 'Merchandise',
    defaultCategory: 'Merchandise',
    description: 'Check vouchers for merchandise suppliers and inventory'
  },
  {
    id: 'operation_expense',
    label: 'Operation Expense',
    folderFilter: 'Operation',
    defaultCategory: 'Operation',
    description: 'Administrative, utilities, rent, and operational expense vouchers'
  },
  {
    id: 'services_expense',
    label: 'Services Expense',
    folderFilter: 'Service',
    defaultCategory: 'Service',
    description: 'Professional fees, repairs, transportation, and technical service expenses'
  }
];

const CATEGORY_TABS: TabConfig[] = DISBURSEMENT_TABS.filter(t => t.id !== 'summary');

const DISBURSEMENT_CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: 'Regular Loans', label: 'Regular Loans' },
  { value: 'STL', label: 'STL Replenishment' },
  { value: 'Revolving Fund', label: 'Revolving Fund Replenishment' },
  { value: 'Petty Cash', label: 'Petty Cash Replenishment' },
  { value: 'Merchandise', label: 'Merchandise Payment' },
  { value: 'Operation', label: 'Operation Expense' },
  { value: 'Service', label: 'Services Expense' },
  { value: 'Others', label: 'Others' }
];

interface RevolvingFundClassification {
  name: string;
  defaultAmount: number;
  shortName: string;
}

const REVOLVING_FUND_CLASSIFICATIONS: RevolvingFundClassification[] = [
  { name: 'Revolving Fund - Honorarium & Wages', defaultAmount: 56100, shortName: 'Honorarium & Wages' },
  { name: 'Revolving Fund - Petty Cash', defaultAmount: 3000, shortName: 'Petty Cash' },
  { name: 'Revolving Fund - Rice', defaultAmount: 50000, shortName: 'Rice' },
  { name: 'Revolving Fund - Manager', defaultAmount: 100000, shortName: 'Manager' },
  { name: 'Revolving Fund - Petty Cash (GoodApps)', defaultAmount: 150000, shortName: 'Petty Cash (GoodApps)' },
];

const detectRfClassification = (cv?: any, rows?: any[]): string => {
  const sortedClassifications = [...REVOLVING_FUND_CLASSIFICATIONS].sort((a, b) => b.name.length - a.name.length);
  const directClass = String(cv?.rf_classification || cv?.revolving_fund_classification || '').trim();
  if (directClass) {
    for (const c of sortedClassifications) {
      if (directClass.toLowerCase().includes(c.name.toLowerCase()) || directClass.toLowerCase().includes(c.shortName.toLowerCase())) {
        return c.name;
      }
    }
  }

  const fa = cv?.fund_amount !== undefined && cv?.fund_amount !== null && cv?.fund_amount !== '' ? parseFloat(cv.fund_amount) : NaN;
  if (!isNaN(fa)) {
    const matchByAmount = REVOLVING_FUND_CLASSIFICATIONS.find(c => c.defaultAmount === fa);
    if (matchByAmount) return matchByAmount.name;
  }

  const headerText = [
    cv?.folder_name || '',
    cv?.particulars || ''
  ].join(' ').toLowerCase();

  for (const c of REVOLVING_FUND_CLASSIFICATIONS) {
    if (headerText.includes(c.name.toLowerCase()) || headerText.includes(c.shortName.toLowerCase())) {
      return c.name;
    }
  }

  if (headerText.includes('honorarium')) {
    return 'Revolving Fund - Honorarium & Wages';
  }
  if (headerText.includes('petty cash') || headerText.includes('petty')) {
    return 'Revolving Fund - Petty Cash';
  }
  if (headerText.includes('manager')) {
    return 'Revolving Fund - Manager';
  }
  if (headerText.includes('rice')) {
    return 'Revolving Fund - Rice';
  }

  let detailsArr: any[] = [];
  if (Array.isArray(cv?.details)) {
    detailsArr = cv.details;
  } else if (typeof cv?.details === 'string') {
    try {
      const parsed = JSON.parse(cv.details);
      if (Array.isArray(parsed)) detailsArr = parsed;
    } catch {}
  }
  const sourceItems = detailsArr.length > 0 ? detailsArr : (rows || []);
  const debitItems = sourceItems.filter((d: any) => {
    const desc = (d.book_of_account || d.description || '').trim();
    const val = typeof d.amount === 'number' ? d.amount : parseFloat(d.amount || d.debit || 0);
    const isCred = d.is_credit === true || d.isAutoCredit === true || /^(cib\b|cash\s*in\s*bank|revolving\s*fund\s*-)/i.test(desc) || val < 0;
    return !isCred && val > 0;
  });
  if (
    debitItems.length > 0 &&
    debitItems.every((d: any) => {
      const text = `${d.book_of_account || ''} ${d.description || ''}`.toLowerCase();
      return text.includes('honorarium') || text.includes('allowance') || text.includes('wage');
    })
  ) {
    return 'Revolving Fund - Honorarium & Wages';
  }

  return '';
};

const formatCategoryLabel = (folderName?: string, cv?: any): string => {
  const targetFolder = folderName || cv?.folder_name;
  if (targetFolder) {
    if (/revolving/i.test(targetFolder)) {
      if (cv) {
        const rfClass = detectRfClassification(cv);
        if (rfClass) {
          const matchClass = REVOLVING_FUND_CLASSIFICATIONS.find(c => c.name === rfClass);
          if (matchClass) {
            return `Revolving Fund Replenishment - ${matchClass.shortName}`;
          }
        }
      }
      return 'Revolving Fund Replenishment';
    }

    const match = DISBURSEMENT_CATEGORY_OPTIONS.find(
      opt => opt.value.toLowerCase() === targetFolder.toLowerCase() || opt.label.toLowerCase() === targetFolder.toLowerCase()
    );
    if (match) return match.label;
    if (/loan/i.test(targetFolder)) return 'Regular Loans';
    if (/stl/i.test(targetFolder)) return 'STL Replenishment';
    if (/petty/i.test(targetFolder)) return 'Petty Cash Replenishment';
    if (/merchandise/i.test(targetFolder)) return 'Merchandise Payment';
    if (/operation/i.test(targetFolder)) return 'Operation Expense';
    if (/service/i.test(targetFolder)) return 'Services Expense';
    return targetFolder;
  }

  // Fallback heuristic if folder is missing
  if (cv) {
    const part = (cv.particulars || '').toLowerCase();
    if (part.includes('stl') || part.includes('short term') || cv.stl_liquidation?.id) return 'STL Replenishment';
    if (part.includes('rf') || part.includes('revolving') || part.includes('liquidation') || cv.revolving_fund?.id) {
      const rfClass = detectRfClassification(cv);
      if (rfClass) {
        const matchClass = REVOLVING_FUND_CLASSIFICATIONS.find(c => c.name === rfClass);
        if (matchClass) {
          return `Revolving Fund Replenishment - ${matchClass.shortName}`;
        }
      }
      return 'Revolving Fund Replenishment';
    }
    if (part.includes('petty cash')) return 'Petty Cash Replenishment';
    if (
      part.includes('swimming') ||
      part.includes('pants') ||
      part.includes('coverall') ||
      part.includes('gala') ||
      part.includes('type a') ||
      part.includes('type b') ||
      part.includes('shirt') ||
      part.includes('uniform') ||
      part.includes('merchandise')
    ) {
      return 'Merchandise Payment';
    }
    if (cv.loan_id || part.includes('loan')) return 'Regular Loans';
    return 'Operation Expense';
  }

  return 'Regular Loans';
};

const DRAW_BANK_OPTIONS: { value: string; label: string }[] = [
  { value: 'BDO', label: 'BDO' },
  { value: 'MBTC', label: 'MBTC' }
];

interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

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
}: AnimatedSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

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
        <span className={`truncate ${selectedOption ? '' : 'text-neutral-400 font-normal'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 flex-shrink-0 text-neutral-400 transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
          }`}
        />
      </button>

      <div
        className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} min-w-full w-max max-w-xs mt-1.5 max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-neutral-800 border border-outline-variant/60 shadow-xl py-1 custom-scrollbar transition-all duration-200 ease-out origin-top ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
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
              <div className="flex flex-col truncate">
                <span className="truncate">{opt.label}</span>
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

interface CvRowItem {
  id?: string;
  date?: string;
  voucher_no?: string;
  description: string;
  remarks?: string;
  recipient?: string;
  debit: string;
  credit: string;
  isAutoCredit?: boolean;
  is_credit?: boolean;
  pairedWithId?: string;
}

const formatPayeeName = (name?: string): string => {
  if (!name || typeof name !== 'string') return name || '';
  const trimmed = name.trim();
  if (!trimmed) return '';

  if (trimmed.includes(',')) {
    const parts = trimmed.split(',');
    const lastName = parts[0].trim();
    const firstName = parts.slice(1).join(',').trim();
    if (firstName && lastName) {
      return `${firstName} ${lastName}`.replace(/\s+/g, ' ').toUpperCase();
    }
  }

  return trimmed.replace(/\s+/g, ' ').toUpperCase();
};

const formatSignatoryName = (name?: string, fallback: string = 'CHINNETTE A. LAMOSTE'): string => {
  if (!name) return fallback;
  const trimmed = name.trim();
  if (/^(lamoste|lamoste,?\s*chinnette(\s*a\.?)?|chinnette\s*lamoste)$/i.test(trimmed)) {
    return 'CHINNETTE A. LAMOSTE';
  }
  if (/^(michelle|michelle\s*pable|pable,?\s*michelle(\s*m\.?)?)$/i.test(trimmed)) {
    return 'MICHELLE M. PABLE';
  }
  if (/^(lariosa|marilou|lariosa,?\s*marilou)$/i.test(trimmed)) {
    return 'MARILOU LARIOSA';
  }
  return trimmed;
};

const isCreditAccountDesc = (desc?: string): boolean => {
  if (!desc) return false;
  return /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc.trim());
};

const checkIsCreditRow = (row: { isAutoCredit?: boolean; is_credit?: boolean; description?: string; credit?: any; debit?: any }): boolean => {
  if (row.isAutoCredit === true || row.is_credit === true) return true;
  if (isCreditAccountDesc(row.description)) return true;
  if (row.credit !== null && row.credit !== undefined && row.credit !== '' && Number(row.credit) > 0 && (!row.debit || Number(row.debit) === 0)) return true;
  return false;
};

const PETTY_CASH_ACCOUNT_OPTIONS = [
  'Communication',
  'COS -water',
  'COS - Water Vendo',
  'Freight in',
  'Hygiene expense',
  'key locker duplicate',
  'Meeting meals',
  'Miscellaneous',
  'Office supplies',
  'Office Use',
  'Petty Cash Replenishment',
  'Porterage',
  'Repair & Maintenance',
  'Transportation',
  'Travel & Transportation'
].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

const MERCHANDISE_ACCOUNT_OPTIONS = [
  'black shoes',
  'CE - Gala',
  'COGS - FREIGHT IN - Pershing Cap',
  'COGS-handbag',
  'COGS-Pershing cap',
  'Commission- Participation Card',
  'Commission- ROTC Manual',
  'Freight in',
  'Inventory-handbag',
  'Inventory-hardhat',
  'Inventory-safety goggles',
  'Merchandise Inventory - Gala',
  'Merchandise Inventory - Lanyard',
  'Merchandise Inventory - Pershing Cap',
  'Merchandise Inventory - Type A & B',
  'Porterage',
  'Uniform items'
].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

const OPERATION_EXPENSE_ACCOUNT_OPTIONS = [
  'Account Payable',
  'Advances to employee',
  'Allowances',
  'Audit Professional Expense',
  'Communication',
  'Credit Payable to Baterna',
  'Donation Expense',
  'Due to CETF - Apex Organization',
  'Fixture & Furniture',
  'Honorarium',
  'Incentive',
  'Insurance Payable',
  'Insurance Payable- 1CISP',
  'Insurance payable- Climbs',
  'Licenses & Taxes',
  'Meeting & Conferences',
  'Miscellaneous',
  'Office supplies',
  'Office Supplies Expenses',
  'Office Use',
  'Pag-ibig premium ER share',
  'Pag-ibig premium- EE share',
  'Philhealth -EE share',
  'Philhealth-ER share',
  'Professional and Consultancy Fee',
  'Professional Fee',
  'Repair & Maintenance',
  'Representation',
  'Salary',
  'Seminar & Training',
  'SSS premium-EE Share',
  'SSS premium-ER share',
  'Wages'
].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

const SERVICES_EXPENSE_ACCOUNT_OPTIONS = [
  'COS - Scoresheet',
  'COS -water',
  'COS - Water Vendo',
  'COS- hardbound',
  'COS- Insurance',
  'COS- printing',
  'COS-Wifi',
  'labor',
  'Repair & Maintenance',
  'Repair & Maintenance - Equipment',
  'Service Supplies',
  'Toga Rental Labor Expense',
  'Toga Rental Revenue'
].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

const REVOLVING_FUND_ACCOUNT_OPTIONS = [
  'Advances to employee',
  'Allowances',
  'Honorarium',
  'Office supplies',
  'Petty Cash Replenishment',
  'Revolving Fund - Honorarium & Wages',
  'Revolving Fund - Manager',
  'Revolving Fund - Petty Cash',
  'Revolving Fund - Rice',
  'Salary',
  'Transportation',
  'Wages'
].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

export const REPLENISHMENT_ACCOUNT_OPTIONS = Array.from(new Set([
  ...PETTY_CASH_ACCOUNT_OPTIONS,
  ...MERCHANDISE_ACCOUNT_OPTIONS,
  ...OPERATION_EXPENSE_ACCOUNT_OPTIONS,
  ...SERVICES_EXPENSE_ACCOUNT_OPTIONS,
  ...REVOLVING_FUND_ACCOUNT_OPTIONS,
  'Short Term Loan'
])).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

export const STL_CREDIT_ACCOUNT_OPTIONS = [
  'Revolving Fund - STL',
  'Service Fee',
  'Insurance Payable - 1CISP',
  'Loan Receivable - Utility',
  'Interest Received - Utility',
  'Loan Receivable - Emergency',
  'Interest Received - Emergency',
  'Loan Receivable - Cash Express',
  'Interest Received - Cash Express',
  'Loan Receivable - Special Occasion',
  'Interest Received - Special Occasion',
  'Loan Receivable - Salary',
  'Interest Received - Salary',
  'Loan Receivable - Project',
  'Interest Received - Project',
  'Common Shares',
  'Fines - Utility',
  'Fines - Emergency',
  'Fines - Cash Express',
  'Fines - Special Occasion',
  'Fines - Salary',
  'Fines - Project',
];

const normalizeDisbursementCategoryKey = (cat?: string): 'Petty Cash' | 'Merchandise' | 'Operation' | 'Service' | 'All' => {
  const lower = (cat || '').toLowerCase().trim();
  // Revolving Fund (e.g. "Revolving Fund - Operation", "revolving_fund") retains the full, unrestricted list of Book of Accounts
  if (lower.includes('revolving')) return 'All';
  if (lower.includes('petty')) return 'Petty Cash';
  if (lower.includes('merchandise')) return 'Merchandise';
  if (lower.includes('service')) return 'Service';
  if (lower.includes('operation')) return 'Operation';
  return 'All';
};

const isExpenseOrMerchandise = (folderOrCat?: string): boolean => {
  const cat = (folderOrCat || '').toLowerCase();
  return (
    cat.includes('merchandise') ||
    cat.includes('operation') ||
    cat.includes('service')
  );
};

const getTransactionRefHeader = (categoryOrFolder?: string, rfClass?: string): string => {
  const cat = (categoryOrFolder || '').toLowerCase();
  const rfc = (rfClass || '').toLowerCase();
  if (rfc.includes('honorarium') || rfc.includes('wages') || rfc.includes('salary') || cat.includes('honorarium') || cat.includes('wages') || cat.includes('salary')) {
    return 'Cash Release Form No.';
  }
  if (cat.includes('stl')) return 'LAF No.';
  if (cat.includes('petty')) return 'PCV #';
  if (cat.includes('merchandise')) return 'Invoice / PO #';
  if (cat.includes('operation')) return 'Bill / Invoice #';
  if (cat.includes('service')) return 'Service / OR #';
  return 'RF Voucher #';
};

const getCategorySpecificAccounts = (
  targetCategory: string,
  allAccounts: string[],
  categoryMap: Record<string, string> = {}
): string[] => {
  const deleted = getRfDeletedAccountsSet();
  const normKey = normalizeDisbursementCategoryKey(targetCategory);
  if (normKey === 'All') {
    return allAccounts
      .filter(a => !deleted.has(a.trim().toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }

  let baseList: string[] = [];
  if (normKey === 'Petty Cash') {
    baseList = PETTY_CASH_ACCOUNT_OPTIONS;
  } else if (normKey === 'Merchandise') {
    baseList = MERCHANDISE_ACCOUNT_OPTIONS;
  } else if (normKey === 'Operation') {
    baseList = OPERATION_EXPENSE_ACCOUNT_OPTIONS;
  } else if (normKey === 'Service') {
    baseList = SERVICES_EXPENSE_ACCOUNT_OPTIONS;
  }

  // Filter custom and existing accounts matching this category
  const matchingFromAll = allAccounts.filter(acct => {
    if (deleted.has(acct.trim().toLowerCase())) return false;
    const cat = getCategoryForAccount(acct, categoryMap);
    if (normKey === 'Petty Cash') {
      return cat === 'Petty Cash' || PETTY_CASH_ACCOUNT_OPTIONS.some(p => p.toLowerCase() === acct.toLowerCase());
    }
    if (normKey === 'Merchandise') {
      return cat === 'Merchandise' || MERCHANDISE_ACCOUNT_OPTIONS.some(m => m.toLowerCase() === acct.toLowerCase());
    }
    if (normKey === 'Service') {
      return cat === 'Service' || SERVICES_EXPENSE_ACCOUNT_OPTIONS.some(s => s.toLowerCase() === acct.toLowerCase());
    }
    if (normKey === 'Operation') {
      return (
        cat === 'Operation' ||
        cat === 'Honorarium' ||
        cat === 'Allowances' ||
        cat === 'Wages' ||
        cat === 'Salary' ||
        cat === 'CETF' ||
        cat === 'CDF' ||
        OPERATION_EXPENSE_ACCOUNT_OPTIONS.some(o => o.toLowerCase() === acct.toLowerCase())
      );
    }
    if (normKey === 'Revolving Fund') {
      return cat === 'Revolving Fund' || acct.toLowerCase().startsWith('revolving fund') || cat === 'Honorarium' || cat === 'Allowances' || cat === 'Wages' || cat === 'Salary';
    }
    return false;
  });

  const merged = Array.from(new Set([...baseList, ...matchingFromAll]))
    .filter(a => !deleted.has(a.trim().toLowerCase()));
  return merged.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
};

const getRfDeletedAccountsSet = (): Set<string> => {
  if (typeof window === 'undefined') return new Set();
  try {
    const saved = localStorage.getItem('rf_deleted_accounts');
    if (saved) {
      const arr = JSON.parse(saved);
      if (Array.isArray(arr)) {
        return new Set(arr.map((s: string) => String(s).trim().toLowerCase()));
      }
    }
  } catch {}
  return new Set();
};

const saveRfDeletedAccount = (name: string) => {
  if (typeof window === 'undefined') return;
  try {
    const set = getRfDeletedAccountsSet();
    set.add(name.trim().toLowerCase());
    localStorage.setItem('rf_deleted_accounts', JSON.stringify(Array.from(set)));
  } catch {}
};

const restoreRfDeletedAccount = (name: string) => {
  if (typeof window === 'undefined') return;
  try {
    const set = getRfDeletedAccountsSet();
    set.delete(name.trim().toLowerCase());
    localStorage.setItem('rf_deleted_accounts', JSON.stringify(Array.from(set)));
  } catch {}
};


const ACCOUNT_CATEGORIES = [
  { value: 'Operation', label: 'Operation', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 border-blue-300 dark:border-blue-700' },
  { value: 'Merchandise', label: 'Merchandise', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 border-amber-300 dark:border-amber-700' },
  { value: 'Service', label: 'Service', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 border-purple-300 dark:border-purple-700' },
  { value: 'Petty Cash Loan', label: 'Petty Cash Loan', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700' },
  { value: 'Revolving Fund', label: 'Revolving Fund', color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 border-teal-300 dark:border-teal-700' },
  { value: 'CETF', label: 'CETF', color: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-300 dark:border-rose-700' },
  { value: 'CDF', label: 'CDF', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700' },
  { value: 'Honorarium', label: 'Honorarium', color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 border-teal-300 dark:border-teal-700' },
  { value: 'Allowances', label: 'Allowances', color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700' },
  { value: 'Wages', label: 'Wages', color: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700' }
] as const;

const BOOK_ACCOUNT_TYPES = [
  { value: 'Asset', label: 'Asset', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700' },
  { value: 'Liabilities', label: 'Liabilities', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 border-amber-300 dark:border-amber-700' },
  { value: 'Equity', label: 'Equity', color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 border-purple-300 dark:border-purple-700' },
  { value: 'Revenue', label: 'Revenue', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border-blue-300 dark:border-blue-700' },
  { value: 'Expense', label: 'Expense', color: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 border-rose-300 dark:border-rose-700' },
  { value: 'Net Income', label: 'Net Income', color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 border-teal-300 dark:border-teal-700' }
] as const;

const getCategoryForAccount = (acct: string, categoryMap?: Record<string, string>): string => {
  const trimmed = (acct || '').trim();
  if (!trimmed) return 'Operation';
  const lower = trimmed.toLowerCase();

  // 0. Explicit Petty Cash Loan accounts (always categorize as Petty Cash Loan)
  if (lower.includes('petty cash loan')) {
    return 'Petty Cash Loan';
  }

  const isFundCat = (c?: string) => Boolean(c && ACCOUNT_CATEGORIES.some(ac => ac.value.toLowerCase() === String(c).trim().toLowerCase() || String(c).trim().toLowerCase() === 'petty cash'));

  // 1. Check explicitly passed category map (only cooperative fund categories, not COA types like Expense/Asset)
  if (categoryMap && categoryMap[lower] && isFundCat(categoryMap[lower])) {
    return categoryMap[lower] === 'Petty Cash' ? 'Petty Cash Loan' : categoryMap[lower];
  }

  // 2. Check localStorage cache (only cooperative fund categories)
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('rf_account_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed[lower] && isFundCat(parsed[lower])) {
          return parsed[lower] === 'Petty Cash' ? 'Petty Cash Loan' : parsed[lower];
        }
      }
    } catch {
      // ignore
    }
  }

  // 3. Petty Cash accounts heuristic
  if (
    lower === 'petty cash replenishment' ||
    lower === 'hygiene expense' ||
    lower === 'key locker duplicate' ||
    lower === 'meeting meals' ||
    (lower.includes('petty') && !lower.includes('revolving'))
  ) {
    return 'Petty Cash Loan';
  }

  // 4. Honorarium & Wages accounts
  if (lower === 'honorarium' || (lower.includes('honorarium') && !lower.includes('allowance'))) {
    return 'Honorarium';
  }
  if (lower === 'allowances' || lower === 'allowance' || (lower.includes('allowance') && !lower.includes('honorarium'))) {
    return 'Allowances';
  }
  if (lower === 'honorarium and allowances') {
    return 'Honorarium';
  }
  if (lower.includes('wage')) {
    return 'Wages';
  }

  // 5. Revolving Fund classifications
  if (lower.startsWith('revolving fund')) {
    return 'Revolving Fund';
  }

  // 6. Service accounts
  if (
    lower.includes('wifi') ||
    lower.includes('scoresheet') ||
    lower.includes('score sheet') ||
    lower.includes('toga rental') ||
    lower.includes('printing') ||
    lower.includes('hardbound') ||
    lower.includes('photocopy') ||
    lower.includes('service supplies') ||
    lower.includes('service')
  ) {
    return 'Service';
  }

  // 7. Merchandise accounts
  if (
    lower.includes('merchandise') ||
    lower.includes('inventory') ||
    lower.includes('cogs') ||
    lower.includes('pershing') ||
    lower.includes('lanyard') ||
    lower.includes('handbag') ||
    lower.includes('hardhat') ||
    lower.includes('goggles') ||
    lower.includes('black shoes') ||
    lower.includes('shoes') ||
    lower.includes('uniform') ||
    lower.includes('gala')
  ) {
    return 'Merchandise';
  }

  if (lower.includes('water')) {
    return 'Petty Cash Loan';
  }
  if (lower.includes('transportation') || lower.includes('travel')) {
    return 'Petty Cash Loan';
  }
  if (lower.includes('freight') || lower.includes('porterage')) {
    return 'Merchandise';
  }
  if (lower.includes('cetf') || lower.includes('apex')) {
    return 'CETF';
  }
  if (lower.includes('cdf')) {
    return 'CDF';
  }
  return 'Operation';
};

export function ReplenishmentAccountDropdown({
  value,
  onChange,
  options = REPLENISHMENT_ACCOUNT_OPTIONS,
  categoryMap = {},
  voucherCounts = {},
  disbursementCategory,
  onAddAccount,
  onDeleteAccount,
  placeholder = 'Select or type account...',
  excludeOptions = []
}: {
  value: string;
  onChange: (val: string) => void;
  options?: string[];
  categoryMap?: Record<string, string>;
  voucherCounts?: Record<string, number>;
  disbursementCategory?: string;
  onAddAccount?: (name: string, category: string, bookType?: string) => void;
  onDeleteAccount?: (name: string) => void;
  placeholder?: string;
  excludeOptions?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [newAcctName, setNewAcctName] = useState('');
  const [newAcctBookType, setNewAcctBookType] = useState('Expense');
  const [newAcctCategory, setNewAcctCategory] = useState('Operation');
  const [categoryManuallySet, setCategoryManuallySet] = useState(false);

  // Normalize disbursement category to standard category key
  const targetCategoryKey = useMemo(() => {
    return normalizeDisbursementCategoryKey(disbursementCategory);
  }, [disbursementCategory]);

  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsCreating(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCreating) {
          setIsCreating(false);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCreating]);

  // Always start from top when opened
  useEffect(() => {
    if (open && listRef.current && !isCreating) {
      listRef.current.scrollTop = 0;
    }
  }, [open, isCreating]);

  // Base list of all active non-deleted options
  const allActiveOptions = useMemo(() => {
    const deleted = getRfDeletedAccountsSet();
    const excludeSet = new Set((excludeOptions || []).map(x => x.trim().toLowerCase()));
    return options.filter(a => !deleted.has(a.trim().toLowerCase()) && !excludeSet.has(a.trim().toLowerCase()));
  }, [options, excludeOptions]);

  // When browsing without typing: show category-relevant accounts first, followed by all remaining accounts
  // so NO valid account is ever hidden from the user!
  const availableOptions = useMemo(() => {
    const cleanVal = (value || '').trim();
    const deleted = getRfDeletedAccountsSet();
    const excludeSet = new Set((excludeOptions || []).map(x => x.trim().toLowerCase()));

    let list: string[] = [];
    if (targetCategoryKey === 'All') {
      list = allActiveOptions;
    } else {
      const catMatches: string[] = [];
      const others: string[] = [];
      const targetCatLower = targetCategoryKey.toLowerCase();

      allActiveOptions.forEach(acct => {
        const cat = getCategoryForAccount(acct, categoryMap);
        if (
          cat.toLowerCase() === targetCatLower ||
          (targetCatLower === 'petty cash' && (cat.toLowerCase() === 'petty cash loan' || PETTY_CASH_ACCOUNT_OPTIONS.some(p => p.toLowerCase() === acct.toLowerCase()))) ||
          (targetCatLower === 'operation' && OPERATION_EXPENSE_ACCOUNT_OPTIONS.some(o => o.toLowerCase() === acct.toLowerCase())) ||
          (targetCatLower === 'merchandise' && MERCHANDISE_ACCOUNT_OPTIONS.some(m => m.toLowerCase() === acct.toLowerCase())) ||
          (targetCatLower === 'service' && SERVICES_EXPENSE_ACCOUNT_OPTIONS.some(s => s.toLowerCase() === acct.toLowerCase()))
        ) {
          catMatches.push(acct);
        } else {
          others.push(acct);
        }
      });
      list = [...catMatches, ...others];
    }

    if (cleanVal && !deleted.has(cleanVal.toLowerCase()) && !excludeSet.has(cleanVal.toLowerCase()) && !list.some(a => a.toLowerCase() === cleanVal.toLowerCase())) {
      return [cleanVal, ...list];
    }
    return list;
  }, [allActiveOptions, targetCategoryKey, categoryMap, value, excludeOptions]);

  // When searching, search across ALL active accounts in the chart of accounts!
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return availableOptions;
    return allActiveOptions.filter(acct =>
      acct.toLowerCase().includes(term)
    );
  }, [availableOptions, allActiveOptions, search]);

  const exactMatchExists = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return false;
    return options.some(acct => acct.trim().toLowerCase() === term);
  }, [options, search]);

  const handleStartCreate = (suggestedName = search.trim()) => {
    setNewAcctName(suggestedName);
    const defaultCat = targetCategoryKey !== 'All'
      ? (targetCategoryKey === 'Petty Cash' ? 'Petty Cash Loan' : targetCategoryKey)
      : getCategoryForAccount(suggestedName, categoryMap);
    setNewAcctCategory(defaultCat);
    setNewAcctBookType('Expense');
    setCategoryManuallySet(false);
    setIsCreating(true);
  };

  const handleSaveNewAccount = () => {
    const cleanName = newAcctName.trim();
    if (!cleanName) return;
    const cat = newAcctCategory.trim() || 'Operation';
    const bookType = newAcctBookType.trim() || 'Expense';

    if (onAddAccount) {
      onAddAccount(cleanName, cat, bookType);
    }
    onChange(cleanName);
    setIsCreating(false);
    setOpen(false);
  };

  return (
    <div className={`relative w-full ${open ? 'z-50' : 'z-10'}`} ref={wrapperRef}>
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={e => {
            onChange(e.target.value);
            setSearch(e.target.value);
            setOpen(true);
            setIsCreating(false);
          }}
          onFocus={() => {
            setSearch('');
            setOpen(true);
            setIsCreating(false);
          }}
          placeholder={placeholder}
          className="w-full pr-8 px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-on-surface dark:text-white font-medium focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setOpen(prev => !prev);
            setIsCreating(false);
          }}
          className="absolute right-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer p-0.5"
          title="Toggle account list"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''}`} />
        </button>
      </div>

      {open && (
        <div
          ref={listRef}
          className="absolute left-0 top-full mt-1.5 w-full min-w-[380px] max-w-lg bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-xl shadow-2xl z-[60] ring-1 ring-black/5 dark:ring-white/5 animate-dropdown-pop origin-top overflow-hidden flex flex-col"
        >
          {isCreating ? (
            /* Inline New Account Creator View */
            <div className="p-3 bg-neutral-50/70 dark:bg-neutral-900 flex flex-col gap-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-outline-variant/20">
                <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-800 dark:text-emerald-300">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Create Book of Account</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-0.5 rounded cursor-pointer"
                  title="Back to account list"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  value={newAcctName}
                  onChange={e => {
                    setNewAcctName(e.target.value);
                    if (!categoryManuallySet) {
                      setNewAcctCategory(getCategoryForAccount(e.target.value, categoryMap));
                    }
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveNewAccount();
                    }
                  }}
                  placeholder="e.g. Communication Equipment"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-white focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                  Select Category <span className="font-normal normal-case text-neutral-400">(Disbursement Dropdown)</span>
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ACCOUNT_CATEGORIES.map(cat => {
                    const isSelected = newAcctCategory === cat.value;
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        onClick={() => {
                          setNewAcctCategory(cat.value);
                          setCategoryManuallySet(true);
                        }}
                        className={`px-2 py-1.5 rounded-lg text-xs font-bold border transition-all text-center flex items-center justify-center gap-1 cursor-pointer ${
                          isSelected
                            ? `${cat.color} ring-2 ring-emerald-500 shadow-xs font-black`
                            : 'border-outline-variant/40 bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700/50'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                  Book of Account Type <span className="font-normal normal-case text-neutral-400">(Book of Accounts Tab)</span>
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {BOOK_ACCOUNT_TYPES.map(bt => {
                    const isSelected = newAcctBookType === bt.value;
                    return (
                      <button
                        key={bt.value}
                        type="button"
                        onClick={() => setNewAcctBookType(bt.value)}
                        className={`px-2 py-1.5 rounded-lg text-xs font-bold border transition-all text-center flex items-center justify-center gap-1 cursor-pointer ${
                          isSelected
                            ? `${bt.color} ring-2 ring-emerald-500 shadow-xs font-black`
                            : 'border-outline-variant/40 bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700/50'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                        <span>{bt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-md px-2 py-1">
                Category links directly to Expense Breakdown & Financial Reports
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-2.5 py-1 text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 cursor-pointer font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newAcctName.trim()}
                  onClick={handleSaveNewAccount}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save & Select</span>
                </button>
              </div>
            </div>
          ) : (
            /* Search Results and Options List */
            <>
              <div className="max-h-56 overflow-y-auto divide-y divide-outline-variant/15 custom-scrollbar">
                {filtered.length === 0 ? (
                  <div className="p-4 text-center">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">
                      No accounts matching &quot;<span className="font-semibold text-neutral-800 dark:text-neutral-200">{search}</span>&quot;
                    </div>
                    {search.trim() && (
                      <button
                        type="button"
                        onClick={() => handleStartCreate(search.trim())}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create &quot;{search.trim()}&quot; & Set Category</span>
                      </button>
                    )}
                  </div>
                ) : (
                  filtered.map(acct => {
                    const cat = getCategoryForAccount(acct, categoryMap);
                    const isSelected = value.trim().toLowerCase() === acct.trim().toLowerCase();
                    const count = voucherCounts[acct] ?? voucherCounts[acct.trim()] ?? 0;
                    return (
                      <div
                        key={acct}
                        className={`group w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 ${
                          isSelected
                            ? 'bg-emerald-100/70 dark:bg-emerald-950/70 font-bold text-emerald-900 dark:text-emerald-200'
                            : 'hover:bg-emerald-50/80 dark:hover:bg-emerald-950/30 text-neutral-800 dark:text-neutral-200'
                        }`}
                        onClick={() => {
                          onChange(acct);
                          setOpen(false);
                        }}
                      >
                        <span className="truncate flex-1 font-medium">{acct}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md border transition-colors ${
                              count > 0
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 font-bold'
                                : 'bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500 border-neutral-200/80 dark:border-neutral-700/80 font-medium'
                            }`}
                            title={`${count} check voucher${count === 1 ? '' : 's'} recorded under "${acct}"`}
                          >
                            {count} {count === 1 ? 'voucher' : 'vouchers'}
                          </span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${
                              cat === 'Petty Cash'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                : cat === 'Service'
                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 border-purple-300 dark:border-purple-800'
                                : cat === 'Merchandise'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                                : cat === 'Revolving Fund'
                                ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 border-teal-300 dark:border-teal-800'
                                : cat === 'CETF' || cat === 'CDF'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                                : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                            }`}
                          >
                            {cat}
                          </span>
                          {onDeleteAccount && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onDeleteAccount(acct);
                                if (value.trim().toLowerCase() === acct.trim().toLowerCase()) {
                                  onChange('');
                                }
                              }}
                              className="text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 p-0.5 rounded transition-all cursor-pointer"
                              title={`Delete account "${acct}"`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Bottom Quick-Action Bar */}
              <div className="p-2 border-t border-outline-variant/20 bg-neutral-50/80 dark:bg-neutral-800/40 flex items-center justify-between gap-2">
                {search.trim() && !exactMatchExists ? (
                  <button
                    type="button"
                    onClick={() => handleStartCreate(search.trim())}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-300/80 dark:border-emerald-700/60 font-medium text-xs transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 font-bold">
                      <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Create &quot;{search.trim()}&quot;
                    </span>
                    <span className="text-[9px] bg-emerald-600 text-white px-1.5 py-0.5 rounded font-bold uppercase">
                      + Set Category
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStartCreate('')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer ml-auto px-1 py-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Create New Account</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ReplenishmentRecipientDropdown({
  value,
  onChange,
  options = [],
  onAddRecipient,
  placeholder = 'Recipient...'
}: {
  value: string;
  onChange: (val: string) => void;
  options?: string[];
  onAddRecipient?: (name: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [open]);

  // Ensure current value is in the list
  const availableOptions = useMemo(() => {
    const cleanVal = (value || '').trim();
    if (cleanVal && !options.some(o => o.toLowerCase() === cleanVal.toLowerCase())) {
      return [cleanVal, ...options];
    }
    return options;
  }, [options, value]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return availableOptions;
    return availableOptions.filter(opt => opt.toLowerCase().includes(term));
  }, [availableOptions, search]);

  const exactMatchExists = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return false;
    return options.some(opt => opt.trim().toLowerCase() === term);
  }, [options, search]);

  const handleSelect = (recipientName: string) => {
    onChange(recipientName);
    setSearch('');
    setOpen(false);
  };

  const handleAddNew = () => {
    const clean = search.trim();
    if (!clean) return;
    if (onAddRecipient) {
      onAddRecipient(clean);
    }
    onChange(clean);
    setSearch('');
    setOpen(false);
  };

  return (
    <div className={`relative w-full ${open ? 'z-50' : 'z-10'}`} ref={wrapperRef}>
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={e => {
            onChange(e.target.value);
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setSearch('');
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pr-7 px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none transition-colors"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen(prev => !prev)}
          className="absolute right-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer p-0.5"
          title="Toggle recipient list"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''}`} />
        </button>
      </div>

      {open && (
        <div
          ref={listRef}
          className="absolute left-0 top-full mt-1.5 w-full min-w-[260px] max-w-sm bg-white dark:bg-neutral-900 border border-outline-variant/60 rounded-xl shadow-2xl z-[60] ring-1 ring-black/5 dark:ring-white/5 animate-dropdown-pop origin-top overflow-hidden flex flex-col"
        >
          {/* Header indicator */}
          <div className="px-3 py-1.5 bg-neutral-50/80 dark:bg-neutral-800/60 border-b border-outline-variant/30 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <span className="flex items-center gap-1.5">
              <User className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              Recipients ({filtered.length})
            </span>
            {search.trim() && (
              <span className="text-emerald-600 dark:text-emerald-400 lowercase font-normal truncate max-w-[120px]">
                "{search.trim()}"
              </span>
            )}
          </div>

          {/* List of options */}
          <div className="max-h-52 overflow-y-auto divide-y divide-outline-variant/10">
            {filtered.length === 0 ? (
              <div className="p-3 text-center text-xs text-neutral-400 italic">
                No recipient found matching "{search}"
              </div>
            ) : (
              filtered.map(name => {
                const isSelected = value?.trim().toLowerCase() === name.trim().toLowerCase();
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => handleSelect(name)}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0 text-[10px] font-bold">
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <span className="truncate">{name}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Add custom recipient button if user typed something new */}
          {search.trim() && !exactMatchExists && (
            <div className="p-2 border-t border-outline-variant/30 bg-neutral-50/70 dark:bg-neutral-800/40">
              <button
                type="button"
                onClick={handleAddNew}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Use "{search.trim()}" as Recipient</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function DisbursementContent({
  embedded = false,
  createSignal = 0,
  onVoucherChanged,
}: {
  embedded?: boolean;
  createSignal?: number;
  onVoucherChanged?: () => void;
}) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const isAdmin = user?.role === 'admin';
  const isAdminOrStaff = user?.role === 'admin' || user?.role === 'staff';
  const rowIdCounterRef = useRef(0);
  const nextRowId = (prefix: string = 'row') => `${prefix}-${++rowIdCounterRef.current}`;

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
      : 'Expense Breakdown';

  const handleBackToReport = useCallback(() => {
    if (fromReport === 'bank_recon') {
      router.push('/dashboard/bank-recon');
      return;
    }
    if (fromReport === 'general_ledger') {
      const p = new URLSearchParams();
      p.set('tab', 'general_ledger');
      if (returnYear) p.set('year', returnYear);
      if (returnMonth) p.set('month', returnMonth);
      if (returnAccount) p.set('tAccount', returnAccount);
      router.push(`/dashboard/bank-recon?${p.toString()}`);
      return;
    }
    const p = new URLSearchParams();
    if (fromReport === 'bank_recon') {
      if (returnYear) p.set('year', returnYear);
      const qs = p.toString();
      router.push(`/dashboard/bank-recon${qs ? `?${qs}` : ''}`);
      return;
    }
    p.set('tab', fromReport || 'expenses');
    if (returnSubView) p.set('subview', returnSubView);
    if (returnAccount) p.set('account', returnAccount);
    if (returnRecipient) p.set('recipient', returnRecipient);
    if (returnPeriod) p.set('period', returnPeriod);
    if (returnYear) p.set('year', returnYear);
    if (returnMonth) p.set('month', returnMonth);
    if (returnDate) p.set('date', returnDate);
    router.push(`/dashboard/reports?${p.toString()}`);
  }, [fromReport, returnSubView, returnAccount, returnRecipient, returnPeriod, returnYear, returnMonth, returnDate, router]);

  // Active Tab state (defaults to master summary tab)
  const [activeTab, setActiveTab] = useState<DisbursementTab>('summary');
  const [cvSortOrder, setCvSortOrder] = useState<'voucher_desc' | 'voucher_asc'>('voucher_desc');

  // SSR hydration safety
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  // Members do not have access to Disbursement — redirect to Overview
  useEffect(() => {
    if (user && !isAdminOrStaff) {
      router.replace('/dashboard');
    }
  }, [user, isAdminOrStaff, router]);

  // Sync tab with URL query parameter
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'loan' || tabParam === 'loans') {
      router.replace('/dashboard/loans?tab=vouchers');
      return;
    }
    if (tabParam && DISBURSEMENT_TABS.some(t => t.id === tabParam)) {
      setActiveTab(tabParam as DisbursementTab);
    } else if (tabParam === 'revolving_funds' || tabParam === 'revolving') {
      setActiveTab('revolving_fund_replenishment');
    } else if (tabParam === 'stl_liquidations' || tabParam === 'stl_liquidation') {
      setActiveTab('stl_replenishment');
    }
  }, [searchParams, router]);

  const currentTabConfig = useMemo(() => {
    return DISBURSEMENT_TABS.find(t => t.id === activeTab) || DISBURSEMENT_TABS[0];
  }, [activeTab]);

  // Check Vouchers state
  const [checkVouchers, setCheckVouchers] = useState<any[]>([]);
  const [cvLoading, setCvLoading] = useState(false);
  const [cvSearch, setCvSearch] = useState('');
  const [cvBankFilter, setCvBankFilter] = useState('all');
  const [cvStatusFilter, setCvStatusFilter] = useState('all');
  const [cvPage, setCvPage] = useState(1);
  const [cvLimit] = useState(25);
  const [cvTotalCount, setCvTotalCount] = useState(0);
  const [cvTotalPages, setCvTotalPages] = useState(1);

  // Selection & Actions State
  const [selectedCvIds, setSelectedCvIds] = useState<string[]>([]);
  const [cvToDelete, setCvToDelete] = useState<any | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isClearAllCvModalOpen, setIsClearAllCvModalOpen] = useState(false);
  const [clearAllConfirmText, setClearAllConfirmText] = useState('');
  const [isDeletingCv, setIsDeletingCv] = useState(false);
  const [cvActionFeedback, setCvActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Custom Modal Dialog (Replaces native browser alert & confirm)
  const [modalDialog, setModalDialog] = useState<{
    isOpen: boolean;
    type?: 'confirm' | 'alert';
    title: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'amber' | 'rose' | 'emerald' | 'primary';
    onConfirm: () => void;
    onCancel?: () => void;
  } | null>(null);

  const showAppAlert = (
    title: string,
    message: string,
    variant: 'primary' | 'rose' | 'amber' | 'emerald' = 'primary',
    confirmLabel: string = 'OK'
  ) => {
    setModalDialog({
      isOpen: true,
      type: 'alert',
      title,
      message,
      confirmLabel,
      variant,
      onConfirm: () => setModalDialog(null)
    });
  };

  // View / Edit / Print State
  const [selectedCvForModal, setSelectedCvForModal] = useState<any | null>(null);
  const [modalCvViewMode, setModalCvViewMode] = useState<'summary' | 'detailed'>('summary');
  const [modalCategoryFilter, setModalCategoryFilter] = useState<string | null>(null);
  const [printingCvBreakdown, setPrintingCvBreakdown] = useState<any | null>(null);
  const [unifiedPrintModal, setUnifiedPrintModal] = useState<{
    isOpen: boolean;
    cv?: any | null;
    lf?: any | null;
    type?: 'stl' | 'rf' | null;
    mode?: 'summary' | 'detailed' | null;
  }>({
    isOpen: false,
    cv: null,
    lf: null,
    type: null,
    mode: 'detailed'
  });
  const [isEditingCvModal, setIsEditingCvModal] = useState(false);
  const [editingOriginalCv, setEditingOriginalCv] = useState<any | null>(null);
  const [editCvViewMode, setEditCvViewMode] = useState<'summary' | 'detailed'>('detailed');
  const [openedFromPrintModal, setOpenedFromPrintModal] = useState(false);
  const [initialCvEditSnapshot, setInitialCvEditSnapshot] = useState<string>('');
  const [isSavingCvEdit, setIsSavingCvEdit] = useState(false);
  const [isSyncingCvRf, setIsSyncingCvRf] = useState(false);
  const [isApprovingCv, setIsApprovingCv] = useState(false);

  // Create Check Voucher Modal State
  const [isCreateCVOpen, setIsCreateCVOpen] = useState(false);
  const [isSavingNewCv, setIsSavingNewCv] = useState(false);
  const [isFetchingNextVoucherNo, setIsFetchingNextVoucherNo] = useState(false);
  const [newCvVoucherNo, setNewCvVoucherNo] = useState('');
  const [newCvDate, setNewCvDate] = useState('');
  const [newCvReleasedDate, setNewCvReleasedDate] = useState('');
  const [newCvPayee, setNewCvPayee] = useState('');
  const [newCvBankName, setNewCvBankName] = useState('BDO');
  const [newCvCheckNo, setNewCvCheckNo] = useState('');
  const [newCvParticulars, setNewCvParticulars] = useState('');
  const [newCvFundAmount, setNewCvFundAmount] = useState('');
  const [newCvRfClassification, setNewCvRfClassification] = useState<string>('Revolving Fund - Honorarium & Wages');
  const [newCvCategory, setNewCvCategory] = useState('');
  const [newCvPreparedBy, setNewCvPreparedBy] = useState('CHINNETTE A. LAMOSTE');
  const [newCvCheckedBy, setNewCvCheckedBy] = useState('MARILOU LARIOSA');
  const [newCvApprovedBy, setNewCvApprovedBy] = useState('MICHELLE M. PABLE');
  const [newCvLiquidatedBy, setNewCvLiquidatedBy] = useState('MICHELLE M. PABLE');
  const [newCvLiquidatedByTitle, setNewCvLiquidatedByTitle] = useState('Manager');
  const [newCvDetailedApprovedBy, setNewCvDetailedApprovedBy] = useState('CANDILARIO N. TATOY');
  const [newCvDetailedApprovedByTitle, setNewCvDetailedApprovedByTitle] = useState('Chairman');
  const [newCvRows, setNewCvRows] = useState<CvRowItem[]>([
    { id: 'new-row-1', date: '', voucher_no: '', description: '', remarks: '', recipient: '', debit: '', credit: '' }
  ]);
  const [isRfPickerOpen, setIsRfPickerOpen] = useState(false);
  const [rfPickerLoading, setRfPickerLoading] = useState(false);
  const [rfPickerApplying, setRfPickerApplying] = useState(false);
  const [rfPickerForms, setRfPickerForms] = useState<any[]>([]);
  const [rfPickerSelectedIds, setRfPickerSelectedIds] = useState<string[]>([]);
  const [rfPickerSearch, setRfPickerSearch] = useState('');
  const [rfPickerIncludeAll, setRfPickerIncludeAll] = useState(false);
  const [rfPickerError, setRfPickerError] = useState<string | null>(null);

  // Edit Check Voucher State
  const [editCvFormData, setEditCvFormData] = useState({
    id: '',
    voucher_no: '',
    voucher_date: '',
    date_released: '',
    date_encashed: '',
    status: 'edit',
    check_no: '',
    payee: '',
    bank: '',
    particulars: '',
    folder_name: '',
    fund_amount: '',
    rf_classification: 'Revolving Fund - Honorarium & Wages',
    prepared_by: '',
    checked_by: '',
    approved_by: '',
    liquidated_by: '',
    liquidated_by_title: '',
    detailed_approved_by: '',
    detailed_approved_by_title: ''
  });
  const [editCvRows, setEditCvRows] = useState<CvRowItem[]>([]);
  const [editCvCibAmount, setEditCvCibAmount] = useState<string>('');
  const [deletedRowsStack, setDeletedRowsStack] = useState<{ isEdit: boolean; row: CvRowItem; index: number }[]>([]);
  const dragRowIdx = useRef<number | null>(null);
  const dragOverRowIdx = useRef<number | null>(null);
  const editModalScrollRef = useRef<HTMLDivElement | null>(null);
  const createModalScrollRef = useRef<HTMLDivElement | null>(null);

  // Dedicated modal for editing Date Sealed & Disbursed (or setting date when sealing)
  const [disbursedDateModal, setDisbursedDateModal] = useState<{
    isOpen: boolean;
    cv: any | null;
    date: string;
    isSealingAction: boolean;
  }>({
    isOpen: false,
    cv: null,
    date: '',
    isSealingAction: false
  });

  const reorderCvRows = useCallback((fromIdx: number, toIdx: number, isEdit: boolean = true) => {
    if (fromIdx === toIdx) return;
    if (isEdit) {
      setEditCvRows(prev => {
        const updated = [...prev];
        const [moved] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, moved);
        return updated;
      });
    } else {
      setNewCvRows(prev => {
        const updated = [...prev];
        const [moved] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, moved);
        return updated;
      });
    }
  }, []);

  const handleRowDragOver = useCallback((e: React.DragEvent, toIdx: number, isEdit: boolean = true) => {
    e.preventDefault();
    dragOverRowIdx.current = toIdx;
    const container = isEdit ? editModalScrollRef.current : createModalScrollRef.current;
    if (!container) return;
    const { top, bottom } = container.getBoundingClientRect();
    const threshold = 80;
    if (e.clientY < top + threshold) {
      container.scrollTop -= 12;
    } else if (e.clientY > bottom - threshold) {
      container.scrollTop += 12;
    }
  }, []);

  const [editCvRowSearch, setEditCvRowSearch] = useState('');
  const [rowActionPopup, setRowActionPopup] = useState<{
    rowId: string;
    rowNum: number;
    replenishType: 'stl' | 'rf' | null;
    top: number;
    left: number;
  } | null>(null);
  const rowActionPopupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rowActionPopup) return;
    const handleOutside = (e: MouseEvent) => {
      if (rowActionPopupRef.current && !rowActionPopupRef.current.contains(e.target as Node)) {
        setRowActionPopup(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRowActionPopup(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [rowActionPopup]);

  const matchesCvRowSearch = useCallback((row: CvRowItem, query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      row.date,
      row.voucher_no,
      row.description,
      row.remarks,
      row.recipient,
      row.debit,
      row.credit,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  }, []);

  const openRowActionPopup = useCallback((
    e: React.MouseEvent,
    rowId: string,
    rowNum: number,
    replenishType: 'stl' | 'rf' | null,
    forceOpen: boolean = false
  ) => {
    if (!forceOpen) {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select, button, a, [data-no-row-popup]')) {
        return;
      }
    }
    e.stopPropagation();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const popupWidth = 230;
    const popupHeight = 196;
    const left = Math.min(Math.max(12, e.clientX + 8), vw - popupWidth - 12);
    const top = Math.min(Math.max(12, e.clientY + 8), vh - popupHeight - 12);
    setRowActionPopup({ rowId, rowNum, replenishType, top, left });
  }, []);

  // Custom Accounts & Categories state for Book of Accounts dropdown
  const [customAccountOptions, setCustomAccountOptions] = useState<string[]>(() => {
    const deleted = getRfDeletedAccountsSet();
    let base = REPLENISHMENT_ACCOUNT_OPTIONS;
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('rf_custom_accounts');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            base = dedupeAccountOptions([...REPLENISHMENT_ACCOUNT_OPTIONS, ...parsed]);
          }
        }
      } catch {
        // ignore
      }
    }
    return base.filter(a => !deleted.has(a.trim().toLowerCase())).sort((a, b) => a.localeCompare(b));
  });

  const [accountCategoryMap, setAccountCategoryMap] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('rf_account_categories');
        if (saved) return JSON.parse(saved);
      } catch {
        // ignore
      }
    }
    return {};
  });

  // Compensation Recipients for Honorarium & Wages revolving fund
  const [recipientOptions, setRecipientOptions] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('rf_compensation_recipients');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [];
  });

  // Check voucher counts per book of account title
  const [accountVoucherCounts, setAccountVoucherCounts] = useState<Record<string, number>>({});

  // Merge server-provided all-time DB counts with live state checkVouchers
  const effectiveVoucherCounts = useMemo(() => {
    const counts: Record<string, number> = { ...accountVoucherCounts };
    checkVouchers.forEach(cv => {
      if (cv.status === 'cancelled') return;
      let detailsArr: any[] = [];
      if (Array.isArray(cv.details)) detailsArr = cv.details;
      else if (typeof cv.details === 'string') {
        try {
          const p = JSON.parse(cv.details);
          if (Array.isArray(p)) detailsArr = p;
        } catch {}
      }
      const seenInCv = new Set<string>();
      detailsArr.forEach(d => {
        const name = (d.book_of_account || d.description || '').trim();
        if (name && !seenInCv.has(name)) {
          seenInCv.add(name);
          if (counts[name] === undefined) {
            counts[name] = 1;
          }
        }
      });
      if (detailsArr.length === 0 && cv.particulars) {
        const pName = cv.particulars.trim();
        if (pName && !seenInCv.has(pName)) {
          seenInCv.add(pName);
          if (counts[pName] === undefined) {
            counts[pName] = 1;
          }
        }
      }
    });
    return counts;
  }, [accountVoucherCounts, checkVouchers]);

  // Fetch accounts from server to sync official Chart of Accounts (when imported) or custom accounts
  const fetchCustomAccounts = useCallback(async () => {
    try {
      const [coaRes, res] = await Promise.all([
        api.get('/reports/chart-of-accounts').catch(() => null),
        api.get('/revolving-funds/accounts').catch(() => null)
      ]);

      const serverCounts: Record<string, number> = {};
      if (res?.data?.voucher_counts && typeof res.data.voucher_counts === 'object') {
        Object.assign(serverCounts, res.data.voucher_counts);
      }
      if (res?.data?.success && Array.isArray(res.data.data)) {
        for (const item of res.data.data) {
          const name = typeof item === 'string' ? item : item.name;
          if (name && typeof item.voucher_count === 'number') {
            serverCounts[name] = item.voucher_count;
          }
        }
      }
      setAccountVoucherCounts(prev => ({ ...prev, ...serverCounts }));

      const serverCatMap: Record<string, string> = {};
      if (res?.data?.success && Array.isArray(res.data.data)) {
        for (const item of res.data.data) {
          const name = typeof item === 'string' ? item : item.name;
          const cat = typeof item === 'string' ? '' : item.category;
          if (name && cat) serverCatMap[name.toLowerCase()] = cat;
        }
      }

      const importedCoa = coaRes?.data?.success && Array.isArray(coaRes.data.accounts)
        ? coaRes.data.accounts
        : [];

      if (importedCoa.length > 0) {
        const coaNames: string[] = [];
        const coaCatMap: Record<string, string> = {};
        const seen = new Set<string>();
        for (const row of importedCoa) {
          const title = String(row.account_title || '').trim();
          if (!title) continue;
          const key = title.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            coaNames.push(title);
          }
          coaCatMap[key] = getCategoryForAccount(title, serverCatMap);
        }
        try { localStorage.setItem('rf_has_imported_coa', '1'); } catch {}
        setCustomAccountOptions(coaNames);
        setAccountCategoryMap(coaCatMap);
        try {
          localStorage.setItem('rf_custom_accounts', JSON.stringify(coaNames));
          localStorage.setItem('rf_account_categories', JSON.stringify(coaCatMap));
        } catch {}
        return;
      }
      try { localStorage.removeItem('rf_has_imported_coa'); } catch {}

      if (res?.data?.success && Array.isArray(res.data.data)) {
        const serverNames: string[] = [];
        const serverCatMap: Record<string, string> = {};

        for (const item of res.data.data) {
          const name = typeof item === 'string' ? item : item.name;
          const cat = typeof item === 'string' ? '' : item.category;
          if (name) {
            serverNames.push(name);
            if (cat) serverCatMap[name.toLowerCase()] = cat;
          }
        }

        // Also sync server-side deleted accounts if provided
        if (Array.isArray(res.data.deleted) && typeof window !== 'undefined') {
          try {
            const localDeleted = getRfDeletedAccountsSet();
            for (const d of res.data.deleted) {
              if (d) localDeleted.add(String(d).trim().toLowerCase());
            }
            localStorage.setItem('rf_deleted_accounts', JSON.stringify(Array.from(localDeleted)));
          } catch {}
        }

        const deleted = getRfDeletedAccountsSet();
        const recLowerSet = new Set((recipientOptions || []).map(r => r.trim().toLowerCase()));

        setCustomAccountOptions(prev => {
          const merged = dedupeAccountOptions([...REPLENISHMENT_ACCOUNT_OPTIONS, ...prev, ...serverNames], serverCounts)
            .filter(a => !deleted.has(a.trim().toLowerCase()) && !recLowerSet.has(a.trim().toLowerCase()))
            .sort((a, b) => a.localeCompare(b));
          try {
            localStorage.setItem('rf_custom_accounts', JSON.stringify(merged));
          } catch {}
          return merged;
        });
        setAccountCategoryMap(prev => {
          const merged = { ...prev, ...serverCatMap };
          try {
            localStorage.setItem('rf_account_categories', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    } catch {
      // Quietly keep local options if server endpoint fails
    }
  }, [recipientOptions]);

  const fetchRecipients = useCallback(async () => {
    try {
      const res = await api.get('/revolving-funds/recipients');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setRecipientOptions(prev => {
          const merged = Array.from(new Set([...prev, ...res.data.data]))
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b));
          try {
            localStorage.setItem('rf_compensation_recipients', JSON.stringify(merged));
          } catch {}
          return merged;
        });
        return;
      }
    } catch {}
    try {
      const expRes = await api.get('/reports/expenses-breakdown?period=all');
      if (expRes.data?.recipients && Array.isArray(expRes.data.recipients)) {
        const names = expRes.data.recipients.map((r: any) => r.name).filter(Boolean);
        setRecipientOptions(prev => {
          const merged = Array.from(new Set([...prev, ...names])).sort((a, b) => a.localeCompare(b));
          try {
            localStorage.setItem('rf_compensation_recipients', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    } catch {}
  }, []);

  const handleAddCustomRecipient = useCallback(async (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setRecipientOptions(prev => {
      if (prev.some(r => r.toLowerCase() === clean.toLowerCase())) return prev;
      const updated = [...prev, clean].sort((a, b) => a.localeCompare(b));
      try {
        localStorage.setItem('rf_compensation_recipients', JSON.stringify(updated));
      } catch {}
      return updated;
    });
    try {
      await api.post('/revolving-funds/recipients', { name: clean });
    } catch (err) {
      console.error('Failed to save recipient to backend:', err);
    }
  }, []);

  useEffect(() => {
    fetchCustomAccounts();
    fetchRecipients();
  }, [fetchCustomAccounts, fetchRecipients]);

  const handleAddCustomAccount = async (name: string, category: string, bookType?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const catToUse = category.trim() || 'Operation';
    const bookTypeToUse = (bookType || 'Expense').trim();

    restoreRfDeletedAccount(trimmed);

    // 1. Update category map in state & localStorage
    setAccountCategoryMap(prev => {
      const nextMap = { ...prev, [trimmed.toLowerCase()]: catToUse };
      try {
        localStorage.setItem('rf_account_categories', JSON.stringify(nextMap));
      } catch {}
      return nextMap;
    });

    // 2. Update options list in state & localStorage
    setCustomAccountOptions(prev => {
      const merged = Array.from(new Set([...prev, trimmed])).sort((a, b) => a.localeCompare(b));
      try {
        localStorage.setItem('rf_custom_accounts', JSON.stringify(merged));
      } catch {}
      return merged;
    });

    restoreRfDeletedAccount(trimmed);

    // 3. Persist to backend
    try {
      await api.post('/revolving-funds/accounts', { name: trimmed, category: catToUse });
      const hasCoa = typeof window !== 'undefined' && localStorage.getItem('rf_has_imported_coa') === '1';
      if (hasCoa) {
        await api.post('/reports/chart-of-accounts/import', {
          rows: [{ account_type: bookTypeToUse, account_title: trimmed, description: '' }],
          replace_existing: false
        });
      }
    } catch (err) {
      console.error('Failed to save custom account to backend:', err);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('accounts_updated'));
    }
  };

  const handleDeleteCustomAccount = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    saveRfDeletedAccount(trimmed);

    setCustomAccountOptions(prev => {
      const filtered = prev.filter(a => a.toLowerCase() !== trimmed.toLowerCase());
      try {
        localStorage.setItem('rf_custom_accounts', JSON.stringify(filtered));
      } catch {}
      return filtered;
    });

    setAccountCategoryMap(prev => {
      const nextMap = { ...prev };
      delete nextMap[trimmed.toLowerCase()];
      try {
        localStorage.setItem('rf_account_categories', JSON.stringify(nextMap));
      } catch {}
      return nextMap;
    });

    try {
      await api.delete(`/revolving-funds/accounts/${encodeURIComponent(trimmed)}`);
      const hasCoa = typeof window !== 'undefined' && localStorage.getItem('rf_has_imported_coa') === '1';
      if (hasCoa) {
        await api.delete(`/reports/chart-of-accounts/item/${encodeURIComponent(trimmed)}`);
      }
    } catch (err) {
      console.error('Failed to remove custom account:', err);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('accounts_updated'));
    }
  };

  // Calculate live disbursed amount for newly created voucher
  const getNewCvDisbursedAmount = (): number => {
    let debitTotal = 0;
    let nonCibCreditTotal = 0;
    let cibCreditTotal = 0;
    for (const r of newCvRows) {
      const isCred = checkIsCreditRow(r);
      const isCib = /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim());
      if (isCred || isCib) {
        const val = parseFloat(String(r.credit || r.debit || '0')) || 0;
        if (isCib) {
          cibCreditTotal += val;
        } else {
          nonCibCreditTotal += val;
        }
      } else {
        debitTotal += parseFloat(String(r.debit || '0')) || 0;
      }
    }
    if (cibCreditTotal > 0) return cibCreditTotal;
    if (debitTotal > 0) return Math.max(0, debitTotal - nonCibCreditTotal);
    return 0;
  };

  // Calculate live disbursed amount while editing/modifying voucher
  const getEditCvDisbursedAmount = (): number => {
    const activeCv = editingOriginalCv || selectedCvForModal;
    const replenishType = getReplenishmentType(editCvFormData.folder_name, activeCv);
    let debitTotal = 0;
    let nonCibCreditTotal = 0;
    let cibCreditTotal = 0;
    for (const r of editCvRows) {
      const isCred = checkIsCreditRow(r);
      const isCib = /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim());
      if (isCred || isCib) {
        const val = parseFloat(String(r.credit || (isCred && r.debit ? r.debit : '0') || '0')) || 0;
        if (isCib) {
          cibCreditTotal += val;
        } else if (!/^revolving\s*fund\s*-/i.test((r.description || '').trim())) {
          nonCibCreditTotal += val;
        }
      } else {
        debitTotal += parseFloat(String(r.debit || '0')) || 0;
      }
    }
    if (replenishType === 'stl') {
      if (debitTotal > 0) return Math.max(0, debitTotal - nonCibCreditTotal);
      if (activeCv?.cib_amount && parseFloat(activeCv.cib_amount) > 0) return parseFloat(activeCv.cib_amount);
      if (activeCv?.amount && parseFloat(activeCv.amount) > 0) return parseFloat(activeCv.amount);
    }
    if (!replenishType) {
      if (cibCreditTotal > 0) return cibCreditTotal;
      if (debitTotal > 0 && nonCibCreditTotal > 0 && debitTotal >= nonCibCreditTotal) {
        return debitTotal - nonCibCreditTotal;
      }
      if (debitTotal > 0) return debitTotal;
    }
    const cibVal = parseFloat(editCvCibAmount || '0') || cibCreditTotal;
    const overallCredit = nonCibCreditTotal + cibVal;
    if (debitTotal > 0) return debitTotal;
    if (overallCredit > 0) return overallCredit;

    const baseAmount = parseFloat(selectedCvForModal?.amount || 0);
    return isNaN(baseAmount) ? 0 : baseAmount;
  };

  // Load check vouchers for active tab
  const loadCheckVouchers = useCallback(async (page = 1, searchOverride?: string) => {
    try {
      setCvLoading(true);
      const searchTerm = searchOverride !== undefined ? searchOverride : cvSearch;
      const params: Record<string, string | number> = {
        page,
        limit: cvLimit,
        sort_by: cvSortOrder
      };

      if (currentTabConfig.folderFilter) {
        params.folder = currentTabConfig.folderFilter;
      }

      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (cvBankFilter !== 'all') params.bank = cvBankFilter;
      if (cvStatusFilter !== 'all') params.status = cvStatusFilter;

      const res = await api.get('/accounts/check-vouchers', { params });
      setCheckVouchers(res.data.data || []);
      if (res.data.pagination) {
        setCvTotalCount(res.data.pagination.total);
        setCvTotalPages(res.data.pagination.totalPages);
        setCvPage(res.data.pagination.page);
      }
    } catch (err) {
      console.error('Failed to load check vouchers:', err);
    } finally {
      setCvLoading(false);
    }
  }, [cvSearch, cvLimit, currentTabConfig.folderFilter, cvBankFilter, cvStatusFilter, cvSortOrder]);

  // Refetch whenever active tab, bank filter, status filter, sort order, or page changes
  useEffect(() => {
    setCvPage(1);
    setSelectedCvIds([]);
    loadCheckVouchers(1);
  }, [activeTab, cvBankFilter, cvStatusFilter, cvSortOrder]);

  // Debounced search
  useEffect(() => {
    if (!cvSearch.trim()) {
      setCvPage(1);
      loadCheckVouchers(1, '');
      return;
    }

    const timer = setTimeout(() => {
      setCvPage(1);
      loadCheckVouchers(1, cvSearch);
    }, 250);

    return () => clearTimeout(timer);
  }, [cvSearch]);

  // Unique bank options from current vouchers
  const bankOptions = useMemo(() => {
    const banks = new Set<string>();
    checkVouchers.forEach(cv => {
      if (cv.bank && cv.bank.trim()) banks.add(cv.bank.trim());
    });
    return Array.from(banks);
  }, [checkVouchers]);

  function getCvDisbursedAmount(cv: any): number {
    if (!cv) return 0;

    // Cancelled vouchers (by status or particulars) should always report ₱0.00
    const isCancelledVoucher =
      String(cv.status || '').trim().toLowerCase() === 'cancelled' ||
      /\bcancelled\b/i.test(String(cv.particulars || ''));
    if (isCancelledVoucher) return 0;

    // 0. For STL / Revolving Fund replenishment vouchers, match the exact Summary Breakdown modal CIB / debit total
    if (isStlOrRfTabOrVoucher(cv)) {
      const summary = getSummaryCvRows(cv);
      const summaryCib = summary.rows.find(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
      if (summaryCib && summaryCib.credit !== null && summaryCib.credit !== undefined && Number(summaryCib.credit) > 0) {
        return Number(summaryCib.credit);
      }
      if (summary.debitTotal > 0) return summary.debitTotal;
    }

    // 1. Explicit cib_amount field on voucher
    if (cv.cib_amount && parseFloat(String(cv.cib_amount).replace(/,/g, '')) > 0) {
      return parseFloat(String(cv.cib_amount).replace(/,/g, ''));
    }

    let details: any[] = [];
    if (Array.isArray(cv.details)) {
      details = cv.details;
    } else if (typeof cv.details === 'string') {
      try {
        const parsed = JSON.parse(cv.details);
        if (Array.isArray(parsed)) details = parsed;
      } catch {
        details = [];
      }
    }

    if (details.length > 0) {
      let cibVal = 0;
      let dSum = 0;
      let nonCibCSum = 0;

      for (const item of details) {
        const desc = (item.book_of_account || item.description || '').trim();
        const isCib = /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc);
        const creditRaw = item.credit !== null && item.credit !== undefined && item.credit !== '' ? item.credit : null;
        const amtRaw = item.amount !== null && item.amount !== undefined && item.amount !== '' ? item.amount : null;
        const rawVal = creditRaw !== null
          ? parseFloat(String(creditRaw).replace(/,/g, ''))
          : (typeof amtRaw === 'number' ? Math.abs(amtRaw) : Math.abs(parseFloat(String(amtRaw || item.debit || 0).replace(/,/g, ''))));
        const isCredit = item.is_credit === true ||
                         item.isAutoCredit === true ||
                         isCib ||
                         (typeof item.amount === 'number' && item.amount < 0) ||
                         (item.credit !== null && item.credit !== undefined && item.credit !== '' && !item.debit);

        if (isCib) {
          if (!isNaN(rawVal) && rawVal > 0) cibVal = rawVal;
        } else if (isCredit) {
          if (!isNaN(rawVal) && rawVal > 0 && !/^revolving\s*fund\s*-/i.test(desc)) nonCibCSum += rawVal;
        } else {
          const debitVal = typeof item.amount === 'number' && item.amount > 0 ? item.amount : parseFloat(String(item.debit || item.amount || 0).replace(/,/g, ''));
          if (!isNaN(debitVal) && debitVal > 0) dSum += debitVal;
        }
      }

      if (dSum > 0 && nonCibCSum > 0 && dSum > nonCibCSum) {
        // If CIB equals nonCibCSum (historical bug where CIB was saved as deductions sum) or doesn't balance,
        // the true net disbursed check amount is dSum - nonCibCSum
        if (cibVal === nonCibCSum || Math.abs((cibVal + nonCibCSum) - dSum) > 0.01) {
          return dSum - nonCibCSum;
        }
      }
      if (cibVal > 0) return cibVal;
      if (dSum > 0 && nonCibCSum > 0 && dSum >= nonCibCSum) return dSum - nonCibCSum;
      if (dSum > 0) return dSum;
      // Explicit detail rows exist with all zero/empty amounts and no attached items -> ₱0.00
      const hasRfItems = Array.isArray(cv.revolving_fund?.items) && cv.revolving_fund.items.some((it: any) => !it.is_cancelled && (parseFloat(String(it.amount || 0).replace(/,/g, '')) || 0) > 0);
      const hasStlItems = Array.isArray(cv.stl_liquidation?.items) && cv.stl_liquidation.items.some((it: any) => !it.is_cancelled && (parseFloat(String(it.amount || 0).replace(/,/g, '')) || 0) > 0);
      if (!hasRfItems && !hasStlItems) return 0;
    }

    // Check linked revolving fund items or STL items if details is not yet populated
    if (Array.isArray(cv.revolving_fund?.items) && cv.revolving_fund.items.length > 0) {
      const rfSum = cv.revolving_fund.items
        .filter((it: any) => !it.is_cancelled)
        .reduce((sum: number, it: any) => sum + (parseFloat(String(it.amount || 0).replace(/,/g, '')) || 0), 0);
      if (rfSum > 0) return rfSum;
    }
    if (Array.isArray(cv.stl_liquidation?.items) && cv.stl_liquidation.items.length > 0) {
      const stlSum = cv.stl_liquidation.items
        .filter((it: any) => !it.is_cancelled)
        .reduce((sum: number, it: any) => sum + (parseFloat(String(it.amount || 0).replace(/,/g, '')) || 0), 0);
      if (stlSum > 0) return stlSum;
    }

    return parseFloat(String(cv.amount || 0).replace(/,/g, '')) || 0;
  }

  // Utility helpers
  const formatDisbursedInWords = (amount: number): string => {
    if (!amount || isNaN(amount) || amount <= 0) return 'ZERO PESOS ONLY';
    const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE',
      'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
    const toWords = (n: number): string => {
      if (n === 0) return '';
      if (n < 20) return ones[n] + ' ';
      if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '') + ' ';
      if (n < 1000) return ones[Math.floor(n / 100)] + ' HUNDRED ' + toWords(n % 100);
      if (n < 1000000) return toWords(Math.floor(n / 1000)).trim() + ' THOUSAND ' + toWords(n % 1000);
      return toWords(Math.floor(n / 1000000)).trim() + ' MILLION ' + toWords(n % 1000000);
    };
    const pesos = Math.floor(amount);
    const centavos = Math.round((amount - pesos) * 100);
    const words = pesos === 0 ? 'ZERO' : toWords(pesos).replace(/\s+/g, ' ').trim();
    const currencyUnit = pesos === 1 ? 'PESO' : 'PESOS';

    if (centavos > 0) {
      return `${words} AND ${centavos.toString().padStart(2, '0')}/100 ${currencyUnit} ONLY`;
    }
    return `${words} ${currencyUnit} ONLY`;
  };

  const formatVoucherDescription = (particulars?: string, payee?: string) => {
    const p = (particulars || '').trim();
    if (!p) return 'Disbursement of funds';
    return p;
  };

  const cleanCvNumber = (vNo: string) => {
    if (!vNo) return '';
    return vNo.replace(/^CV\s*#?/i, '').trim();
  };

  const cleanCategoryName = (name: string): string => {
    if (!name) return 'Operation';
    return name
      .replace(/^revolving\s*fund\s*-\s*/i, '')
      .replace(/^stl\s*-\s*/i, '')
      .replace(/^short\s*term\s*loan\s*-\s*/i, '')
      .trim();
  };

  const formatCibAccountName = (bankName?: string): string => {
    const b = (bankName || '').trim().toUpperCase();
    if (!b) return 'CIB-MBTC';
    if (b.includes('METRO') || b.includes('MBTC')) return 'CIB-MBTC';
    if (b.includes('BDO')) return 'CIB-BDO';
    if (b.includes('LAND') || b.includes('LBP')) return 'CIB-LBP';
    if (b.includes('PNB')) return 'CIB-PNB';
    if (b.includes('DBP')) return 'CIB-DBP';
    if (b.includes('BPI')) return 'CIB-BPI';
    if (b.startsWith('CIB-')) return b;
    if (b.startsWith('CIB - ')) return `CIB-${b.slice(6)}`;
    if (b.startsWith('CIB ')) return `CIB-${b.slice(4)}`;
    return `CIB-${b.replace(/\s*BANK\b/i, '').trim()}`;
  };

  const resolveItemCategory = (it: any, cvDetails?: any[], lfItems?: any[], isHonorariumAndWages: boolean = false): string => {
    if (!it) return 'Operation';

    // 1. Explicit Petty Cash Loan account check
    const descDirect = (it.book_of_account || it.description || it.particulars || '').trim();
    const lowerDirect = descDirect.toLowerCase();
    if (lowerDirect.includes('petty cash loan')) {
      return 'Petty Cash Loan';
    }

    // 1a. Explicit category directly on the item
    if (it.category) {
      const cleaned = cleanCategoryName(it.category);
      if (['Wages', 'Honorarium', 'Allowances'].includes(cleaned) && !isHonorariumAndWages) return 'Operation';
      if (cleaned === 'Petty Cash') return 'Petty Cash Loan';
      if (cleaned) return cleaned;
    }

    // 1b. Direct account inspection for Honorarium, Allowances, Wages
    if (lowerDirect === 'honorarium' || (lowerDirect.includes('honorarium') && !lowerDirect.includes('allowance'))) {
      return isHonorariumAndWages ? 'Honorarium' : 'Operation';
    }
    if (lowerDirect === 'allowances' || lowerDirect === 'allowance' || (lowerDirect.includes('allowance') && !lowerDirect.includes('honorarium'))) {
      return isHonorariumAndWages ? 'Allowances' : 'Operation';
    }
    if (lowerDirect === 'honorarium and allowances') {
      return isHonorariumAndWages ? 'Honorarium' : 'Operation';
    }
    if (lowerDirect.includes('wage')) {
      return isHonorariumAndWages ? 'Wages' : 'Operation';
    }

    const vKey = it.voucher_no ? String(it.voucher_no).replace(/^CV-?0*/i, '').trim() : '';

    // 2. Look for paired credit row in cvDetails with matching voucher_no or adjacent index
    if (Array.isArray(cvDetails) && cvDetails.length > 0) {
      const itIdx = cvDetails.indexOf(it);

      // 2a. Look forward from itIdx for the immediate paired credit row (supports multi-category vouchers like 26-379)
      if (itIdx !== -1) {
        for (let j = itIdx + 1; j < cvDetails.length; j++) {
          const c = cvDetails[j];
          const isCredit = c.is_credit === true || c.isAutoCredit === true || (c.credit !== null && c.credit !== undefined && Number(c.credit) > 0);
          if (isCredit && !/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(c.book_of_account || c.description || '')) {
            const cVKey = c.voucher_no ? String(c.voucher_no).replace(/^CV-?0*/i, '').trim() : '';
            if (!vKey || !cVKey || cVKey.toLowerCase() === vKey.toLowerCase()) {
              const creditAcct = (c.book_of_account || c.description || '').trim();
              const cleaned = cleanCategoryName(creditAcct);
              if (['Operation', 'Service', 'Merchandise', 'CETF', 'CDF', 'Wages', 'Honorarium', 'Allowances'].includes(cleaned)) {
                if (['Wages', 'Honorarium', 'Allowances'].includes(cleaned) && !isHonorariumAndWages) return 'Operation';
                return cleaned;
              }
            }
            break; // Stop at the immediate subsequent credit row
          }
        }
      }

      // 2b. Match paired credit row by voucher_no fallback
      if (vKey) {
        const pairedCredit = cvDetails.find((c: any) => {
          const isCredit = c.is_credit === true || c.isAutoCredit === true || (c.credit !== null && c.credit !== undefined && Number(c.credit) > 0);
          if (!isCredit) return false;
          const cVKey = c.voucher_no ? String(c.voucher_no).replace(/^CV-?0*/i, '').trim() : '';
          return cVKey && cVKey.toLowerCase() === vKey.toLowerCase() && !/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(c.book_of_account || c.description || '');
        });

        if (pairedCredit) {
          const creditAcct = (pairedCredit.book_of_account || pairedCredit.description || '').trim();
          const cleaned = cleanCategoryName(creditAcct);
          if (['Operation', 'Service', 'Merchandise', 'CETF', 'CDF', 'Wages', 'Honorarium', 'Allowances'].includes(cleaned)) {
            if (['Wages', 'Honorarium', 'Allowances'].includes(cleaned) && !isHonorariumAndWages) return 'Operation';
            return cleaned;
          }
        }
      }

      // 2c. Adjacent index check in cvDetails (standard auto-credit pairing order)
      if (itIdx !== -1) {
        const candidates = [cvDetails[itIdx + 1], cvDetails[itIdx - 1]].filter(Boolean);
        for (const cand of candidates) {
          const isCredit = cand.is_credit === true || cand.isAutoCredit === true || (cand.credit !== null && cand.credit !== undefined && Number(cand.credit) > 0);
          if (isCredit && !/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(cand.book_of_account || cand.description || '')) {
            const creditAcct = (cand.book_of_account || cand.description || '').trim();
            const cleaned = cleanCategoryName(creditAcct);
            if (['Operation', 'Service', 'Merchandise', 'CETF', 'CDF', 'Wages', 'Honorarium', 'Allowances'].includes(cleaned)) {
              if (['Wages', 'Honorarium', 'Allowances'].includes(cleaned) && !isHonorariumAndWages) return 'Operation';
              return cleaned;
            }
          }
        }
      }
    }

    // 3. Matched liquidation schedule item
    if (Array.isArray(lfItems) && lfItems.length > 0) {
      const matchLf = lfItems.find((l: any) =>
        !l.is_cancelled &&
        ((vKey && l.voucher_no && String(l.voucher_no).replace(/^CV-?0*/i, '').trim() === vKey) ||
         (vKey && l.particulars && String(l.particulars).includes(vKey)) ||
         (it.remarks && l.remarks && String(it.remarks).trim() === String(l.remarks).trim()))
      );
      if (matchLf?.category) {
        const cleaned = cleanCategoryName(matchLf.category);
        if (['Wages', 'Honorarium', 'Allowances'].includes(cleaned) && !isHonorariumAndWages) return 'Operation';
        return cleaned;
      }
    }

    // 4. Remarks or description explicit mentions of category
    const textToCheck = `${it.remarks || ''} ${it.book_of_account || ''} ${it.description || ''}`.toLowerCase();
    if (/\bcdf\b/.test(textToCheck)) return 'CDF';
    if (/\bcetf\b/.test(textToCheck)) return 'CETF';
    if (/\bhonorarium\b/.test(textToCheck) && !/\ballowance\b/.test(textToCheck)) return isHonorariumAndWages ? 'Honorarium' : 'Operation';
    if (/\ballowance\b/.test(textToCheck) && !/\bhonorarium\b/.test(textToCheck)) return isHonorariumAndWages ? 'Allowances' : 'Operation';
    if (/\bwages?\b/.test(textToCheck)) return isHonorariumAndWages ? 'Wages' : 'Operation';

    // 5. Account heuristic fallback
    const desc = (it.book_of_account || it.description || '').trim();
    const cat = cleanCategoryName(getCategoryForAccount(desc, accountCategoryMap));
    if (['Wages', 'Honorarium', 'Allowances'].includes(cat) && !isHonorariumAndWages) return 'Operation';
    return cat;
  };

  const getSummaryCvRows = (cv: any) => {
    if (!cv) return { rows: [], debitTotal: 0, creditTotal: 0 };
    let details: any[] = [];
    if (Array.isArray(cv.details)) {
      details = cv.details;
    } else if (typeof cv.details === 'string') {
      try {
        const parsed = JSON.parse(cv.details);
        if (Array.isArray(parsed)) details = parsed;
      } catch {
        details = [];
      }
    }

    const rows: { id: string; date: string; voucher_no: string; description: string; remarks?: string; debit: number | null; credit: number | null }[] = [];
    let debitTotal = 0;
    let creditTotal = 0;

    const rawDate = cv.voucher_date || cv.date;
    const dateStr = rawDate ? (typeof rawDate === 'string' ? rawDate.split('T')[0] : '') : '';
    const vNo = (cv.voucher_no || '').replace(/^CV-?0*/i, '').trim();
    const cibName = formatCibAccountName(cv.bank_name || cv.bank);
    const replenishType = getReplenishmentType(cv.folder_name, cv);

    if (replenishType === 'stl') {
      const debitMap: Record<string, number> = {};
      const creditMap: Record<string, number> = {};

      if (details.length > 0) {
        for (const item of details) {
          const desc = (item.book_of_account || item.description || '').trim();
          if (!desc || /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc)) continue;
          const val = typeof item.amount === 'number' ? item.amount : parseFloat(item.amount || 0);
          const isCred = item.is_credit === true || item.isAutoCredit === true || val < 0;

          if (isCred) {
            const cVal = Math.abs(val) || Number(item.credit) || 0;
            if (cVal > 0) {
              let acct = 'Other Deductions';
              if (/service\s*fee/i.test(desc)) acct = 'Service Fee';
              else if (/insurance/i.test(desc)) acct = 'Insurance Payable';
              else if (/interest/i.test(desc)) acct = 'Interest Received';
              else if (/loans?\s*receivable/i.test(desc)) acct = 'Loans Receivable';
              else acct = desc.replace(/;.*$/, '').trim() || 'Other Deductions';
              creditMap[acct] = (creditMap[acct] || 0) + cVal;
            }
          } else {
            const dVal = val || Number(item.debit) || 0;
            if (dVal > 0) {
              let acct = 'Loans Receivable';
              if (/loans?\s*receivable/i.test(desc) || /short\s*term\s*loan|stl/i.test(desc)) acct = 'Loans Receivable';
              else acct = desc.replace(/;.*$/, '').trim() || 'Loans Receivable';
              debitMap[acct] = (debitMap[acct] || 0) + dVal;
            }
          }
        }
      } else if (Array.isArray(cv.stl_liquidation?.items) && cv.stl_liquidation.items.length > 0) {
        for (const it of cv.stl_liquidation.items) {
          if (it.is_cancelled) continue;
          const val = typeof it.amount === 'number' ? it.amount : parseFloat(it.amount || 0);
          if (val > 0) {
            debitMap['Loans Receivable'] = (debitMap['Loans Receivable'] || 0) + val;
          }
        }
      }

      if (Object.keys(debitMap).length === 0) {
        const fallbackAmt = parseFloat(cv.amount || 0);
        if (fallbackAmt > 0) debitMap['Loans Receivable'] = fallbackAmt;
      }

      let rowIdx = 0;
      for (const [name, amt] of Object.entries(debitMap)) {
        if (amt > 0) {
          rows.push({
            id: `cat-${rowIdx++}`,
            date: dateStr,
            voucher_no: vNo,
            description: name,
            remarks: '',
            debit: amt,
            credit: null
          });
          debitTotal += amt;
        }
      }

      const preferredOrder = ['Service Fee', 'Insurance Payable', 'Interest Received', 'Loans Receivable'];
      const sortedCreditKeys = Object.keys(creditMap).sort((a, b) => {
        const idxA = preferredOrder.indexOf(a);
        const idxB = preferredOrder.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
      });

      for (const name of sortedCreditKeys) {
        const amt = creditMap[name];
        if (amt > 0) {
          rows.push({
            id: `cat-${rowIdx++}`,
            date: dateStr,
            voucher_no: vNo,
            description: name,
            remarks: '',
            debit: null,
            credit: amt
          });
          creditTotal += amt;
        }
      }

      const balancingCib = Math.max(0, debitTotal - creditTotal);
      if (balancingCib > 0 || creditTotal === 0) {
        const cibAmount = balancingCib > 0 ? balancingCib : (cv.amount ? parseFloat(cv.amount) : 0);
        rows.push({
          id: 'credit-cib',
          date: dateStr,
          voucher_no: vNo,
          description: cibName,
          remarks: '',
          debit: null,
          credit: cibAmount
        });
        creditTotal += cibAmount;
      }

      return { rows, debitTotal, creditTotal };
    }

    const rfClass = cv?.rf_classification || cv?.revolving_fund_classification || detectRfClassification(cv);
    const isHonWages = rfClass === 'Revolving Fund - Honorarium & Wages' ||
                       (cv?.folder_name || '').toLowerCase().includes('honorarium') ||
                       (cv?.folder_name || '').toLowerCase().includes('wages');

    const catMap: Record<string, number> = {};
    const deductionCreditMap: Record<string, number> = {};
    if (details.length > 0) {
      for (const item of details) {
        const rawVal = typeof item.amount === 'number' ? item.amount : parseFloat(item.amount || item.debit || 0);
        const desc = (item.book_of_account || item.description || '').trim();
        const isCib = /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc);
        const isRfAutoCredit = /^revolving\s*fund\s*-/i.test(desc);
        const isCred =
          item.is_credit === true ||
          item.isAutoCredit === true ||
          rawVal < 0 ||
          isRfAutoCredit ||
          (item.credit !== null && item.credit !== undefined && item.credit !== '' && !item.debit);
        if (!isCred && rawVal > 0 && !isCib) {
          const cat = resolveItemCategory(item, details, [], isHonWages);
          catMap[cat] = (catMap[cat] || 0) + rawVal;
        } else if (isCred && !isCib && !isRfAutoCredit) {
          const cVal = rawVal < 0 ? Math.abs(rawVal) : (parseFloat(item.credit || item.amount || 0) || 0);
          if (cVal > 0 && desc) {
            deductionCreditMap[desc] = (deductionCreditMap[desc] || 0) + cVal;
          }
        }
      }
    } else if (Array.isArray(cv.revolving_fund?.items) && cv.revolving_fund.items.length > 0) {
      for (const it of cv.revolving_fund.items) {
        if (it.is_cancelled) continue;
        const val = typeof it.amount === 'number' ? it.amount : parseFloat(it.amount || 0);
        if (val > 0) {
          const cat = resolveItemCategory(it, [], cv.revolving_fund.items, isHonWages);
          catMap[cat] = (catMap[cat] || 0) + val;
        }
      }
    }

    const preferredOrder = isHonWages
      ? ['Honorarium', 'Allowances', 'Wages', 'Service', 'Merchandise', 'Petty Cash Loan', 'Operation', 'CETF', 'CDF']
      : ['Service', 'Merchandise', 'Petty Cash Loan', 'Operation', 'CETF', 'CDF'];
    const sortedCats = Object.keys(catMap).sort((a, b) => {
      const idxA = preferredOrder.indexOf(a);
      const idxB = preferredOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return catMap[b] - catMap[a];
    });

    if (sortedCats.length > 0) {
      let idx = 0;
      for (const cat of sortedCats) {
        const amt = catMap[cat];
        rows.push({
          id: `cat-${idx++}`,
          date: dateStr,
          voucher_no: vNo,
          description: cat,
          remarks: '',
          debit: amt,
          credit: null
        });
        debitTotal += amt;
      }
    } else {
      const fallbackAmt = parseFloat(cv.amount || 0);
      if (fallbackAmt > 0) {
        rows.push({
          id: 'cat-0',
          date: dateStr,
          voucher_no: vNo,
          description: 'Operation',
          remarks: '',
          debit: fallbackAmt,
          credit: null
        });
        debitTotal = fallbackAmt;
      }
    }

    let deductionCreditTotal = 0;
    let dedIdx = 0;
    for (const [desc, amt] of Object.entries(deductionCreditMap)) {
      if (amt > 0) {
        rows.push({
          id: `ded-${dedIdx++}`,
          date: dateStr,
          voucher_no: vNo,
          description: desc,
          remarks: '',
          debit: null,
          credit: amt
        });
        deductionCreditTotal += amt;
        creditTotal += amt;
      }
    }

    if (debitTotal > 0) {
      const balancingCib = Math.max(0, debitTotal - deductionCreditTotal);
      if (balancingCib > 0) {
        rows.push({
          id: 'credit-cib',
          date: dateStr,
          voucher_no: vNo,
          description: cibName,
          remarks: '',
          debit: null,
          credit: balancingCib
        });
        creditTotal += balancingCib;
      }
    }

    return { rows, debitTotal, creditTotal };
  };

  const getBalancedCvRows = (cv: any) => {
    if (!cv) return { rows: [], debitTotal: 0, creditTotal: 0 };
    let details: any[] = [];
    if (Array.isArray(cv.details)) {
      details = cv.details;
    } else if (typeof cv.details === 'string') {
      try {
        const parsed = JSON.parse(cv.details);
        if (Array.isArray(parsed)) details = parsed;
      } catch {
        details = [];
      }
    }

    const isBroadCategoryDesc = (desc: string) => {
      const d = (desc || '').trim().toLowerCase();
      return ['operation', 'operations', 'service', 'services', 'merchandise', 'cdf', 'cetf', 'stl', 'short term loan', 'short term loan replenishment', 'stl replenishment', 'stl fund replenishment', 'revolving fund', 'revolving fund replenishment', 'loan', 'loans receivable', 'petty cash', 'petty cash replenishment'].includes(d) ||
             /^(revolving\s*fund|stl|short\s*term\s*loan)\s*-\s*(operation|operations|service|services|stl|cdf|cetf|merchandise)$/i.test(d);
    };

    const debitDetails = details.filter(d => {
      const val = typeof d.amount === 'number' ? d.amount : parseFloat(d.amount || d.debit || 0);
      const desc = d.book_of_account || d.description || '';
      const isCredit = d.is_credit === true || /^(cib\b|cash\s*in\s*bank)/i.test(desc) || val < 0;
      return !isCredit && val > 0;
    });

    const hasAnyRemarksOrDeductions = details.some(d => Boolean((d.remarks || d.particulars || d.note || '').toString().trim()));
    const detailsAreOnlyCategories =
      debitDetails.length > 0 &&
      !hasAnyRemarksOrDeductions &&
      debitDetails.every(d => isBroadCategoryDesc(d.book_of_account || d.description || ''));

    const rfItems = Array.isArray(cv.revolving_fund?.items) ? cv.revolving_fund.items.filter((it: any) => !it.is_cancelled) : [];
    const stlItems = Array.isArray(cv.stl_liquidation?.items) ? cv.stl_liquidation.items.filter((it: any) => !it.is_cancelled) : [];
    const activeAttachedItems = rfItems.length > 0 ? rfItems : stlItems;

    if (activeAttachedItems.length > 0 && (debitDetails.length === 0 || detailsAreOnlyCategories)) {
      const rows: { id: string; date: string; voucher_no: string; description: string; remarks: string; recipient: string; debit: number | null; credit: number | null; isAutoCredit?: boolean; is_credit?: boolean }[] = [];
      let debitTotal = 0;
      let creditTotal = 0;
      const defaultVNo = (cv?.voucher_no ? String(cv.voucher_no).replace(/^CV-?0*/i, '').trim() : '') || '';

      for (let idx = 0; idx < activeAttachedItems.length; idx++) {
        const it = activeAttachedItems[idx];
        const amt = typeof it.amount === 'number' ? it.amount : parseFloat(it.amount || 0);
        if (amt <= 0) continue;
        const rawDate = it.item_date || it.item_date_raw || it.release_date || it.release_date_raw;
        const dateStr = rawDate ? String(rawDate).split('T')[0] : (cv?.voucher_date ? String(cv.voucher_date).split('T')[0] : '');
        const vNo = it.voucher_no || defaultVNo || it.particulars || '';
        const expAccount = it.account_name || it.particulars || 'Expense';

        rows.push({
          id: `item-${idx}`,
          date: dateStr,
          voucher_no: vNo,
          description: expAccount,
          remarks: it.remarks || '',
          recipient: it.recipient || it.payee || '',
          debit: amt,
          credit: null,
          isAutoCredit: false,
          is_credit: false
        });
        debitTotal += amt;
      }

      if (debitTotal > 0) {
        const rawDate = cv?.voucher_date || cv?.date;
        const dateStr = rawDate ? (typeof rawDate === 'string' ? rawDate.split('T')[0] : '') : '';
        const detectedBank = (cv?.bank_name || cv?.bank || 'MBTC').trim();
        const cibLabel = detectedBank.toUpperCase().startsWith('CIB') ? detectedBank : `CIB - ${detectedBank}`;
        rows.push({
          id: 'credit-cib-auto',
          date: dateStr,
          voucher_no: defaultVNo,
          description: cibLabel,
          remarks: '',
          recipient: '',
          debit: null,
          credit: debitTotal,
          isAutoCredit: true,
          is_credit: true
        });
        creditTotal = debitTotal;
      }

      return { rows, debitTotal, creditTotal };
    }

    const rows: { id: string; date: string; voucher_no: string; description: string; remarks: string; recipient: string; debit: number | null; credit: number | null; isAutoCredit?: boolean; is_credit?: boolean }[] = [];
    let debitTotal = 0;
    let creditTotal = 0;

    for (let idx = 0; idx < details.length; idx++) {
      const item = details[idx];
      const desc = item.book_of_account || item.description || '';
      const rawVal = typeof item.amount === 'number' ? item.amount : parseFloat(item.amount || 0);

      const isCreditItem = item.is_credit === true ||
                           item.isAutoCredit === true ||
                           isCreditAccountDesc(desc) ||
                           rawVal < 0 ||
                           (item.credit !== null && item.credit !== undefined && item.credit !== '' && !item.debit);

      const dateStr = item.date ? item.date.split('T')[0] : (cv?.voucher_date ? cv.voucher_date.split('T')[0] : '');
      const vNo = item.voucher_no || cv?.voucher_no || '';
      const itemRemarks = item.remarks || item.particulars || item.note || '';
      const itemRecipient = item.recipient || '';

      if (isCreditItem) {
        const creditAmt = rawVal < 0
          ? Math.abs(rawVal)
          : (item.credit !== null && item.credit !== undefined && item.credit !== '' ? Number(item.credit) : (item.debit && isCreditAccountDesc(desc) ? Number(item.debit) : (rawVal > 0 ? rawVal : null)));
        rows.push({
          id: `item-${idx}`,
          date: dateStr,
          voucher_no: vNo,
          description: desc || 'Credit / Deduction',
          remarks: itemRemarks,
          recipient: itemRecipient,
          debit: null,
          credit: creditAmt,
          isAutoCredit: true,
          is_credit: true
        });
        if (creditAmt) creditTotal += creditAmt;
      } else if (rawVal > 0) {
        rows.push({
          id: `item-${idx}`,
          date: dateStr,
          voucher_no: vNo,
          description: desc || 'Disbursement Line',
          remarks: itemRemarks,
          recipient: itemRecipient,
          debit: rawVal,
          credit: null,
          isAutoCredit: false,
          is_credit: false
        });
        debitTotal += rawVal;
      } else if (desc) {
        rows.push({
          id: `item-${idx}`,
          date: dateStr,
          voucher_no: vNo,
          description: desc,
          remarks: itemRemarks,
          recipient: itemRecipient,
          debit: null,
          credit: null,
          isAutoCredit: false,
          is_credit: false
        });
      }
    }

    if (rows.length === 0) {
      const fallbackAmt = parseFloat(cv?.amount || 0);
      if (fallbackAmt > 0) {
        const rawDate = cv?.voucher_date || cv?.date;
        const dateStr = rawDate ? (typeof rawDate === 'string' ? rawDate.split('T')[0] : '') : '';
        const vNo = (cv?.voucher_no || '').replace(/^CV-?0*/i, '').trim();
        rows.push({
          id: 'item-0',
          date: dateStr,
          voucher_no: vNo,
          description: cv?.particulars || 'Disbursement Line',
          remarks: '',
          recipient: '',
          debit: fallbackAmt,
          credit: null,
          isAutoCredit: false,
          is_credit: false
        });
        debitTotal = fallbackAmt;
      }
    }

    // For RF replenishment vouchers (Revolving Fund, Petty Cash, Operation) that only have debit rows + CIB row
    // (no non-CIB Revolving Fund credit rows yet), pair each debit row with its Revolving Fund - <Category> credit row
    const replenishTypeForRows = getReplenishmentType(cv?.folder_name, cv);
    if (replenishTypeForRows === 'rf') {
      const hasNonCibCredit = rows.some(
        r => (r.is_credit || r.isAutoCredit) && !/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim())
      );
      if (!hasNonCibCredit && rows.some(r => !r.is_credit && !r.isAutoCredit && (r.debit || 0) > 0)) {
        const pairedRows: typeof rows = [];
        for (const r of rows) {
          pairedRows.push(r);
          if (!r.is_credit && !r.isAutoCredit && r.debit && r.debit > 0) {
            const cat = getCategoryForAccount(r.description, accountCategoryMap);
            pairedRows.push({
              id: `credit-${r.id}`,
              date: r.date,
              voucher_no: r.voucher_no,
              description: `Revolving Fund - ${cat}`,
              remarks: '',
              recipient: '',
              debit: null,
              credit: r.debit,
              isAutoCredit: true,
              is_credit: true
            });
            creditTotal += r.debit;
          }
        }
        rows.splice(0, rows.length, ...pairedRows);
      }
    }

    // Auto-balance credit with CIB row if credit doesn't balance debitTotal
    if (debitTotal > 0) {
      const cibRowIdx = rows.findIndex(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
      const nonCibCreditTotal = rows.reduce((sum, r, idx) => {
        if (idx === cibRowIdx) return sum;
        return sum + (r.is_credit || r.isAutoCredit ? (r.credit || 0) : 0);
      }, 0);
      const requiredCibCredit = Math.max(0, debitTotal - nonCibCreditTotal);

      if (cibRowIdx >= 0) {
        // If voucher is unbalanced (e.g. historical bug where CIB was mistakenly set equal to deductions total), correct it
        if (requiredCibCredit > 0 && Math.abs(debitTotal - creditTotal) > 0.01) {
          creditTotal = creditTotal - (rows[cibRowIdx].credit || 0) + requiredCibCredit;
          rows[cibRowIdx].credit = requiredCibCredit;
        }
      } else if (requiredCibCredit > 0 && (details.length === 0 || creditTotal === 0)) {
        const rawDate = cv?.voucher_date || cv?.date;
        const dateStr = rawDate ? (typeof rawDate === 'string' ? rawDate.split('T')[0] : '') : '';
        const vNo = (cv?.voucher_no || '').replace(/^CV-?0*/i, '').trim();
        const detectedBank = (cv?.bank_name || cv?.bank || 'MBTC').trim();
        const cibLabel = detectedBank.toUpperCase().startsWith('CIB') ? detectedBank : `CIB - ${detectedBank}`;
        rows.push({
          id: 'credit-cib-auto',
          date: dateStr,
          voucher_no: vNo,
          description: cibLabel,
          remarks: '',
          recipient: '',
          debit: null,
          credit: requiredCibCredit,
          isAutoCredit: true,
          is_credit: true
        });
        creditTotal += requiredCibCredit;
      }
    }

    return { rows, debitTotal, creditTotal };
  };

  const isTrueRevolvingFundVoucher = (cv?: any, folderOverride?: string) => {
    const folder = (folderOverride ?? cv?.folder_name ?? '').toLowerCase();
    const particulars = (cv?.particulars || '').toLowerCase();
    if (folder) {
      return folder === 'revolving fund' || folder.includes('revolving');
    }
    return particulars.includes('revolving fund') || Boolean(cv?.revolving_fund?.id);
  };

  const isRevolvingVoucher = (cv: any) => {
    if (!cv) return false;
    const folder = (cv.folder_name || '').toLowerCase();
    const particulars = (cv.particulars || '').toLowerCase();
    return folder === 'revolving fund' || 
           folder.includes('revolving') || 
           folder === 'petty cash' ||
           folder.includes('petty') ||
           particulars.includes('revolving fund') || 
           particulars.includes('petty cash') ||
           Boolean(cv.revolving_fund?.id);
  };

  const isStlVoucher = (cv: any) => {
    if (!cv) return false;
    const folder = (cv.folder_name || '').toLowerCase();
    const particulars = (cv.particulars || '').toLowerCase();
    return folder === 'stl' || 
           folder.includes('stl replenishment') || 
           particulars.includes('stl replenishment') || 
           Boolean(cv.stl_liquidation?.id);
  };

  const isStlOrRfTabOrVoucher = (cv: any) => {
    // If the voucher explicitly has a non-replenishment/non-supported folder, return false
    if (cv) {
      const f = (cv.folder_name || '').toLowerCase();
      if (
        f &&
        f !== 'stl' &&
        !f.includes('stl') &&
        !f.includes('revolving') &&
        !f.includes('petty')
      ) {
        return false;
      }
      if (isStlVoucher(cv) || isRevolvingVoucher(cv)) return true;
    }

    if (
      activeTab === 'operation_expense' ||
      activeTab === 'merchandise_payment' || 
      activeTab === 'services_expense'
    ) {
      return false;
    }

    if (
      activeTab === 'stl_replenishment' ||
      activeTab === 'revolving_fund_replenishment' ||
      activeTab === 'petty_cash_replenishment'
    ) {
      return true;
    }

    return false;
  };

  const getReplenishmentType = (folderOrCat?: string, cv?: any): 'stl' | 'rf' | null => {
    const cat = (folderOrCat || cv?.folder_name || '').toLowerCase();
    if (cat) {
      if (cat === 'stl' || cat.includes('stl')) return 'stl';
      if (
        cat.includes('revolving') ||
        cat.includes('petty')
      ) return 'rf';
      return null;
    }
    const part = (cv?.particulars || '').toLowerCase();
    if (part.includes('stl') || Boolean(cv?.stl_liquidation?.id)) {
      return 'stl';
    }
    if (
      part.includes('revolving') ||
      part.includes('petty cash') ||
      Boolean(cv?.revolving_fund?.id)
    ) {
      return 'rf';
    }
    if (activeTab === 'stl_replenishment') return 'stl';
    if (
      activeTab === 'revolving_fund_replenishment' ||
      activeTab === 'petty_cash_replenishment'
    ) {
      return 'rf';
    }
    return null;
  };

  // Tab summary statistics
  const tabStats = useMemo(() => {
    const totalAmount = checkVouchers.reduce((sum, cv) => sum + getCvDisbursedAmount(cv), 0);
    const avgAmount = checkVouchers.length > 0 ? totalAmount / checkVouchers.length : 0;
    const maxAmount = checkVouchers.reduce((max, cv) => Math.max(max, getCvDisbursedAmount(cv)), 0);
    return { totalAmount, avgAmount, maxAmount, count: cvTotalCount };
  }, [checkVouchers, cvTotalCount]);

  // Helper for row editing in Check Voucher modals
  const updateCvRowField = (
    isEdit: boolean,
    rowId: string,
    field: 'date' | 'voucher_no' | 'description' | 'remarks' | 'recipient' | 'debit' | 'credit',
    val: string,
    replenishType: 'stl' | 'rf' | null
  ) => {
    const setRows = isEdit ? setEditCvRows : setNewCvRows;

    setRows(prev => {
      const rowIdx = prev.findIndex(r => r.id === rowId);
      if (rowIdx === -1) return prev;

      const currentRow = prev[rowIdx];
      const updatedRow = { ...currentRow, [field]: val };

      // If not in replenishment mode, just update the single field
      if (!replenishType) {
        return prev.map((r, i) => (i === rowIdx ? updatedRow : r));
      }

      const isCurrentCredit = checkIsCreditRow(currentRow);
      const nextRows = prev.map((r, i) => (i === rowIdx ? updatedRow : r));

      // If description was edited on a debit row in RF mode, auto-fill matching category on the credit row directly below it (or paired credit row) ONLY for true RF vouchers
      if (field === 'description' && !isCurrentCredit && replenishType === 'rf') {
        const activeCat = isEdit ? editCvFormData.folder_name : newCvCategory;
        const isTrueRf = isTrueRevolvingFundVoucher(null, activeCat);
        if (isTrueRf) {
          const cat = getCategoryForAccount(val, accountCategoryMap);
          const autoCreditDesc = `Revolving Fund - ${cat}`;
          
          let targetCreditIdx = -1;
          if (rowIdx + 1 < nextRows.length && checkIsCreditRow(nextRows[rowIdx + 1])) {
            targetCreditIdx = rowIdx + 1;
          } else {
            targetCreditIdx = nextRows.findIndex(r => r.pairedWithId === rowId);
          }

          if (targetCreditIdx !== -1) {
            const currentCreditDesc = nextRows[targetCreditIdx]?.description || '';
            if (!/cib\b|cash\s*in\s*bank/i.test(currentCreditDesc)) {
              nextRows[targetCreditIdx] = {
                ...nextRows[targetCreditIdx],
                description: autoCreditDesc
              };
            }
          }
        }
      }

      // If debit was edited on a debit row in RF mode, auto-sync the paired credit row's credit amount
      if (field === 'debit' && !isCurrentCredit && replenishType === 'rf') {
        let targetCreditIdx = nextRows.findIndex(r => r.pairedWithId === rowId);
        if (targetCreditIdx === -1 && rowIdx + 1 < nextRows.length && checkIsCreditRow(nextRows[rowIdx + 1])) {
          const nextRow = nextRows[rowIdx + 1];
          if (!nextRow.credit || nextRow.credit === currentRow.debit) {
            targetCreditIdx = rowIdx + 1;
          }
        }
        if (targetCreditIdx !== -1) {
          const currentCreditDesc = nextRows[targetCreditIdx]?.description || '';
          if (!/cib\b|cash\s*in\s*bank/i.test(currentCreditDesc)) {
            nextRows[targetCreditIdx] = {
              ...nextRows[targetCreditIdx],
              credit: val
            };
          }
        }
      }

      // If date was edited, sync paired credit/parent row if present
      if (field === 'date') {
        const pairedCreditIdx = nextRows.findIndex(r => r.pairedWithId === rowId);
        if (pairedCreditIdx !== -1) {
          nextRows[pairedCreditIdx] = {
            ...nextRows[pairedCreditIdx],
            date: val
          };
        } else if (currentRow.pairedWithId) {
          const parentIdx = nextRows.findIndex(r => r.id === currentRow.pairedWithId);
          if (parentIdx !== -1) {
            nextRows[parentIdx] = {
              ...nextRows[parentIdx],
              date: val
            };
          }
        } else if (!isCurrentCredit && currentRow.voucher_no && rowIdx + 1 < nextRows.length) {
          const nextRow = nextRows[rowIdx + 1];
          if (checkIsCreditRow(nextRow) && nextRow.voucher_no === currentRow.voucher_no) {
            nextRows[rowIdx + 1] = {
              ...nextRows[rowIdx + 1],
              date: val
            };
          }
        }
      }

      // If voucher_no was edited, sync paired credit/parent row if present
      if (field === 'voucher_no') {
        const pairedCreditIdx = nextRows.findIndex(r => r.pairedWithId === rowId);
        if (pairedCreditIdx !== -1) {
          nextRows[pairedCreditIdx] = {
            ...nextRows[pairedCreditIdx],
            voucher_no: val
          };
        } else if (currentRow.pairedWithId) {
          const parentIdx = nextRows.findIndex(r => r.id === currentRow.pairedWithId);
          if (parentIdx !== -1) {
            nextRows[parentIdx] = {
              ...nextRows[parentIdx],
              voucher_no: val
            };
          }
        } else if (!isCurrentCredit && rowIdx + 1 < nextRows.length) {
          const nextRow = nextRows[rowIdx + 1];
          if (checkIsCreditRow(nextRow) && (!nextRow.voucher_no || nextRow.voucher_no === currentRow.voucher_no)) {
            nextRows[rowIdx + 1] = {
              ...nextRows[rowIdx + 1],
              voucher_no: val
            };
          }
        }
      }

      return nextRows;
    });
  };

  const removeCvRow = (isEdit: boolean, rowId: string) => {
    const currentRows = isEdit ? editCvRows : newCvRows;
    const idx = currentRows.findIndex(r => r.id === rowId);
    if (idx !== -1) {
      const removedRow = currentRows[idx];
      setDeletedRowsStack(stack => [...stack, { isEdit, row: removedRow, index: idx }]);
    }

    const setRows = isEdit ? setEditCvRows : setNewCvRows;
    setRows(prev => prev.filter(r => r.id !== rowId));
  };

  const handleUndoDeleteRow = (isEdit: boolean) => {
    const lastIdx = deletedRowsStack.findLastIndex(item => item.isEdit === isEdit);
    if (lastIdx === -1) return;
    const target = deletedRowsStack[lastIdx];
    if (!target || !target.row) return;

    setDeletedRowsStack(prev => prev.filter((_, i) => i !== lastIdx));

    const setRows = isEdit ? setEditCvRows : setNewCvRows;
    setRows(prev => {
      const copy = [...prev];
      const restoredRow = {
        ...target.row,
        id: target.row.id && !copy.some(r => r.id === target.row.id)
          ? target.row.id
          : nextRowId('row-restored')
      };
      const insertAt = Math.min(target.index, copy.length);
      copy.splice(insertAt, 0, restoredRow);
      return copy;
    });
  };

  const addCvRow = (
    isEdit: boolean,
    replenishType: 'stl' | 'rf' | null,
    isCredit: boolean = false,
    insertTarget?: { rowId: string; position?: 'above' | 'below' }
  ) => {
    const newId = nextRowId('row');
    const currentRows = isEdit ? editCvRows : newCvRows;
    const targetRow = insertTarget
      ? currentRows.find(r => r.id === insertTarget.rowId)
      : undefined;
    const defaultDate = targetRow?.date
      ? targetRow.date
      : isEdit
      ? (editCvFormData.voucher_date || new Date().toISOString().split('T')[0])
      : (newCvDate || new Date().toISOString().split('T')[0]);
    const defaultVoucherNo = targetRow?.voucher_no !== undefined
      ? targetRow.voucher_no
      : (isEdit ? editCvFormData.voucher_no : newCvVoucherNo);

    const activeCat = isEdit ? editCvFormData.folder_name : newCvCategory;
    const catKey = normalizeDisbursementCategoryKey(activeCat);
    const isTrueRf = isTrueRevolvingFundVoucher(null, activeCat);

    let defaultDesc = '';
    if (isCredit) {
      if (replenishType === 'stl') {
        defaultDesc = 'Revolving Fund - STL';
      } else if (replenishType === 'rf') {
        if (isTrueRf) {
          const refRow = targetRow || (currentRows.length > 0 ? currentRows[currentRows.length - 1] : null);
          if (refRow && !checkIsCreditRow(refRow)) {
            const cat = getCategoryForAccount(refRow.description, accountCategoryMap);
            defaultDesc = `Revolving Fund - ${cat}`;
          } else {
            defaultDesc = '';
          }
        } else {
          const currentBank = isEdit ? editCvFormData.bank : newCvBankName;
          defaultDesc = formatCibAccountName(currentBank || 'BDO');
        }
      } else {
        defaultDesc = '';
      }
    } else if (replenishType === 'stl') {
      defaultDesc = 'Short Term Loan';
    } else if (replenishType === 'rf') {
      if (catKey === 'Petty Cash') {
        defaultDesc = 'Petty Cash Replenishment';
      } else if (catKey === 'Merchandise') {
        defaultDesc = 'Merchandise Inventory - Pershing Cap';
      } else if (catKey === 'Service') {
        defaultDesc = 'COS- printing';
      } else if (catKey === 'Operation') {
        defaultDesc = 'Advances to employee';
      } else {
        defaultDesc = 'Communication';
      }
    } else {
      defaultDesc = '';
    }

    const newRow: CvRowItem = {
      id: newId,
      date: defaultDate,
      voucher_no: defaultVoucherNo,
      description: defaultDesc,
      remarks: '',
      recipient: '',
      debit: '',
      credit: '',
      isAutoCredit: isCredit,
      is_credit: isCredit
    };

    const setRows = isEdit ? setEditCvRows : setNewCvRows;
    setRows(prev => {
      const copy = [...prev];
      if (insertTarget) {
        const tIdx = copy.findIndex(r => r.id === insertTarget.rowId);
        if (tIdx !== -1) {
          const insertIdx = insertTarget.position === 'above' ? tIdx : tIdx + 1;
          copy.splice(insertIdx, 0, newRow);
          return copy;
        }
      }
      const rowsToInsert = [newRow];
      // Keep CIB balancing row at the bottom by inserting before it
      const cibIdx = copy.findIndex(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
      if (cibIdx !== -1) {
        copy.splice(cibIdx, 0, ...rowsToInsert);
        return copy;
      }
      copy.push(...rowsToInsert);
      return copy;
    });
  };

  const openUnifiedPrintModalForCv = (
    cv: any,
    modeOrEvent?: 'summary' | 'detailed' | React.MouseEvent,
    e?: React.MouseEvent
  ) => {
    let mode: 'summary' | 'detailed' = 'detailed';
    if (typeof modeOrEvent === 'string') {
      mode = modeOrEvent;
    } else if (modeOrEvent && 'stopPropagation' in modeOrEvent) {
      modeOrEvent.stopPropagation();
    }
    if (e) e.stopPropagation();
    const type: 'stl' | 'rf' = getReplenishmentType(cv?.folder_name, cv) === 'stl' ? 'stl' : 'rf';
    setUnifiedPrintModal({
      isOpen: true,
      cv,
      lf: null,
      type,
      mode
    });
  };

  const extractRfNumber = (cv: any): string | null => {
    if (!cv) return null;
    if (cv.revolving_fund?.lf_no) return cv.revolving_fund.lf_no;
    const combined = `${cv.particulars || ''} ${cv.folder_name || ''}`;
    const match = combined.match(/RF\s*#?\s*([A-Za-z0-9\-_]+)/i) || combined.match(/LF\s*#?\s*([A-Za-z0-9\-_]+)/i);
    return match ? (match[1].startsWith('RF') || match[1].startsWith('LF') ? match[1] : `RF#${match[1]}`) : null;
  };

  // Open Check Voucher Modal by ID or No
  const openCheckVoucherModalByIdOrNo = async (
    voucherIdOrNo: string,
    fallbackVoucherNo?: string,
    viewMode: 'summary' | 'detailed' = 'detailed'
  ) => {
    if (!voucherIdOrNo) return;
    const directMatch = checkVouchers.find(v => String(v.id) === String(voucherIdOrNo) || v.voucher_no === voucherIdOrNo);
    if (directMatch) {
      setSelectedCvForModal(directMatch);
      setModalCvViewMode(viewMode);
      setModalCategoryFilter(null);
      setIsEditingCvModal(false);
      return;
    }

    try {
      setCvLoading(true);
      if (voucherIdOrNo.length > 20) {
        const res = await api.get(`/accounts/check-vouchers`, { params: { id: voucherIdOrNo } });
        if (res.data?.data?.[0]) {
          setSelectedCvForModal(res.data.data[0]);
          setModalCvViewMode(viewMode);
          setModalCategoryFilter(null);
          setIsEditingCvModal(false);
          return;
        }
      }
      const searchTarget = fallbackVoucherNo || voucherIdOrNo;
      const res = await api.get(`/accounts/check-vouchers`, { params: { search: searchTarget, limit: 10 } });
      if (res.data?.data?.length > 0) {
        const matched = res.data.data.find((v: any) => v.voucher_no === searchTarget || v.id === searchTarget) || res.data.data[0];
        setSelectedCvForModal(matched);
        setModalCvViewMode(viewMode);
        setModalCategoryFilter(null);
        setIsEditingCvModal(false);
      } else {
        showAppAlert('Voucher Not Found', `Check Voucher "${searchTarget}" was not found.`);
      }
    } catch (err) {
      console.error('Error fetching check voucher modal:', err);
    } finally {
      setCvLoading(false);
    }
  };

  // Auto-open check voucher from URL parameter (e.g. redirected from reports)
  useEffect(() => {
    const voucherParam = searchParams.get('voucher') || searchParams.get('voucher_no') || searchParams.get('cv');
    const idParam = searchParams.get('id') || searchParams.get('voucherId');
    const targetParam = idParam || voucherParam;
    if (targetParam && mounted) {
      setActiveTab('summary');
      if (voucherParam) setCvSearch(voucherParam);
      openCheckVoucherModalByIdOrNo(targetParam, voucherParam || undefined, 'detailed');
    }
  }, [searchParams, mounted]);

  // Revert status from 'on process' back to 'edit'
  const handleRevertToEdit = (cv: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setModalDialog({
      isOpen: true,
      type: 'confirm',
      title: 'Revert Voucher to Edit',
      message: `Revert Voucher #${cv.voucher_no} back to "Edit" status? This will unlock the voucher for modifications.`,
      confirmLabel: 'Revert to Edit',
      variant: 'amber',
      onConfirm: async () => {
        setModalDialog(null);
        try {
          const res = await api.put(`/accounts/check-vouchers/${cv.id}`, {
            status: 'edit'
          });
          const updated = res.data?.data;
          if (updated) {
            setCheckVouchers(prev => prev.map(v => (v.id === cv.id ? { ...v, status: 'edit' } : v)));
            if (selectedCvForModal?.id === cv.id) {
              setSelectedCvForModal((prev: any) => (prev ? { ...prev, status: 'edit' } : null));
            }
            setCvActionFeedback({
              type: 'success',
              message: `Voucher #${cv.voucher_no} reverted to Edit status.`
            });
            setTimeout(() => setCvActionFeedback(null), 4000);
          }
        } catch (err: any) {
          console.error('Failed to revert voucher status:', err);
          setCvActionFeedback({
            type: 'error',
            message: err.response?.data?.error?.message || 'Failed to revert status.'
          });
          setTimeout(() => setCvActionFeedback(null), 4000);
        }
      }
    });
  };

  // Render Status Badge
  const renderStatusBadge = (status?: string, cv?: any) => {
    const s = (status || 'edit').toLowerCase();
    switch (s) {
      case 'on process':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25">
            <Clock className="w-3 h-3" />
            <span>On Process</span>
          </span>
        );
      case 'for release':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/25">
            <Send className="w-3 h-3" />
            <span>For Release</span>
          </span>
        );
      case 'filed':
        if (cv && isAdmin) {
          return (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                startEditingCv(cv);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 hover:border-emerald-500/50 hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-xs group"
              title="Click to override lock and edit filed check voucher"
            >
              <Lock className="w-3 h-3 group-hover:hidden" />
              <Edit3 className="w-3 h-3 hidden group-hover:inline-block text-emerald-800 dark:text-emerald-200" />
              <span>Filed</span>
            </button>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
            <Lock className="w-3 h-3" />
            <span>Filed</span>
          </span>
        );
      case 'edit':
      default:
        if (cv && isAdminOrStaff) {
          return (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                startEditingCv(cv);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 hover:border-amber-500/50 hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-xs group"
              title="Click to edit check voucher"
            >
              <Edit3 className="w-3 h-3 group-hover:rotate-12 transition-transform" />
              <span>Edit</span>
            </button>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25">
            <Edit3 className="w-3 h-3" />
            <span>Edit</span>
          </span>
        );
    }
  };

  // Print CV Breakdown: opens browser print dialog cleanly without altering status
  const handlePrintCvBreakdown = (cv: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPrintingCvBreakdown(cv);

    const cleanup = () => {
      window.removeEventListener('afterprint', cleanup);
      setTimeout(() => {
        setPrintingCvBreakdown(null);
      }, 300);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  // Advance to 'on process'
  const handleMarkOnProcess = async (cv: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const res = await api.put(`/accounts/check-vouchers/${cv.id}`, {
        status: 'on process'
      });
      if (res.data?.data) {
        const updated = res.data.data;
        setCheckVouchers(prev => prev.map(v => (v.id === cv.id ? { ...v, status: updated.status } : v)));
        if (selectedCvForModal && selectedCvForModal.id === cv.id) {
          setSelectedCvForModal((prev: any) => (prev ? { ...prev, status: updated.status } : null));
        }
        setCvActionFeedback({ type: 'success', message: `Voucher #${cv.voucher_no} status updated to On Process!` });
        setTimeout(() => setCvActionFeedback(null), 4000);
      }
    } catch (err: any) {
      console.error('Failed to advance voucher status to on process:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to update status.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    }
  };

  // Advance to 'for release' (Manager / Admin Approval)
  const handleApproveForRelease = async (cv: any) => {
    try {
      setIsApprovingCv(true);
      const today = new Date().toISOString().split('T')[0];
      const res = await api.put(`/accounts/check-vouchers/${cv.id}`, {
        status: 'for release',
        managers_approval_date: today
      });
      const updated = res.data?.data;
      if (updated) {
        setCheckVouchers(prev => prev.map(v => (v.id === cv.id ? { ...v, ...updated } : v)));
        if (selectedCvForModal?.id === cv.id) {
          setSelectedCvForModal((prev: any) => (prev ? { ...prev, ...updated } : null));
        }
        setCvActionFeedback({
          type: 'success',
          message: `Voucher #${cv.voucher_no} approved by manager for release!`
        });
        setTimeout(() => setCvActionFeedback(null), 4000);
      }
    } catch (err: any) {
      console.error('Failed to approve check voucher for release:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to approve check voucher for release.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsApprovingCv(false);
    }
  };

  // Advance to 'filed' (Admin Only Release & Seal with Disbursed Date)
  const handleFileAndLockCv = (cv: any) => {
    if (!isAdmin) {
      showAppAlert('Permission Denied', 'Only administrators can release, seal, and file check vouchers.', 'amber');
      return;
    }
    const defaultDate = cv.date_released
      ? cv.date_released.split('T')[0]
      : (cv.voucher_date ? cv.voucher_date.split('T')[0] : new Date().toISOString().split('T')[0]);
    setDisbursedDateModal({
      isOpen: true,
      cv,
      date: defaultDate,
      isSealingAction: true
    });
  };

  // Open modal to directly edit Date Sealed & Disbursed (Admin Only)
  const handleOpenEditDisbursedDate = (cv: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!isAdmin) {
      showAppAlert('Permission Denied', 'Only administrators can edit the disbursed date.', 'amber');
      return;
    }
    const defaultDate = cv.date_released
      ? cv.date_released.split('T')[0]
      : (cv.voucher_date ? cv.voucher_date.split('T')[0] : new Date().toISOString().split('T')[0]);
    setDisbursedDateModal({
      isOpen: true,
      cv,
      date: defaultDate,
      isSealingAction: false
    });
  };

  // Save changes from Disbursed Date Modal (either sealing or updating date)
  const handleSaveDisbursedDateModal = async () => {
    if (!disbursedDateModal.cv) return;
    try {
      const payload: any = {
        date_released: disbursedDateModal.date || null
      };
      if (disbursedDateModal.isSealingAction) {
        payload.status = 'filed';
      }
      const res = await api.put(`/accounts/check-vouchers/${disbursedDateModal.cv.id}`, payload);
      const updated = res.data?.data;
      if (updated) {
        setCheckVouchers(prev => prev.map(v => (v.id === disbursedDateModal.cv.id ? { ...v, ...updated } : v)));
        if (selectedCvForModal?.id === disbursedDateModal.cv.id) {
          setSelectedCvForModal((prev: any) => (prev ? { ...prev, ...updated } : null));
        }
        setCvActionFeedback({
          type: 'success',
          message: disbursedDateModal.isSealingAction
            ? `Voucher #${disbursedDateModal.cv.voucher_no} is now sealed and disbursed on ${disbursedDateModal.date}!`
            : `Disbursed date updated to ${disbursedDateModal.date} for Voucher #${disbursedDateModal.cv.voucher_no}!`
        });
        setTimeout(() => setCvActionFeedback(null), 4000);
      }
      setDisbursedDateModal({ isOpen: false, cv: null, date: '', isSealingAction: false });
    } catch (err: any) {
      console.error('Failed to save disbursed date:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to update disbursed date.'
      });
      setTimeout(() => setCvActionFeedback(null), 4000);
    }
  };

  // Admin Unlock/Revert from 'filed' to 'for release'
  const handleUnlockCv = (cv: any) => {
    if (!isAdmin) return;
    setModalDialog({
      isOpen: true,
      type: 'confirm',
      title: 'Unlock Check Voucher',
      message: `Unlock Check Voucher #${cv.voucher_no}? This will re-enable editing and deletion for administrators.`,
      confirmLabel: 'Unlock Voucher',
      variant: 'rose',
      onConfirm: async () => {
        setModalDialog(null);
        try {
          const res = await api.put(`/accounts/check-vouchers/${cv.id}`, {
            status: 'for release'
          });
          const updated = res.data?.data;
          if (updated) {
            setCheckVouchers(prev => prev.map(v => (v.id === cv.id ? { ...v, ...updated } : v)));
            if (selectedCvForModal?.id === cv.id) {
              setSelectedCvForModal((prev: any) => (prev ? { ...prev, ...updated } : null));
            }
            setCvActionFeedback({
              type: 'success',
              message: `Check Voucher #${cv.voucher_no} unlocked by administrator.`
            });
            setTimeout(() => setCvActionFeedback(null), 4000);
          }
        } catch (err: any) {
          console.error('Failed to unlock check voucher:', err);
          setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to unlock check voucher.' });
          setTimeout(() => setCvActionFeedback(null), 4000);
        }
      }
    });
  };

  // Helper to open Edit Check Voucher Modal with prepared data
  const openEditCvModalActual = (cv: any, mode?: 'summary' | 'detailed', passedRows?: any[]) => {
    setEditingOriginalCv(cv);
    setEditCvViewMode(mode || 'detailed');
    setOpenedFromPrintModal(Boolean(passedRows && passedRows.length > 0) || Boolean(unifiedPrintModal.isOpen));
    const isReplenish = isStlOrRfTabOrVoucher(cv) || Boolean(getReplenishmentType(cv.folder_name, cv));

    // Determine the rows to edit:
    // Check if the voucher has detailed itemized transactions (not just category totals)
    const isCategoryOnlyRows = (rows: any[]) => {
      if ((rows || []).some(r => Boolean((r.remarks || '').toString().trim()))) {
        return false;
      }
      const debitRows = (rows || []).filter(r => {
        const val = parseFloat(r.debit || r.amount || 0);
        const desc = (r.description || r.book_of_account || '').toLowerCase();
        return val > 0 && !/^(cib\b|cash\s*in\s*bank)/i.test(desc);
      });
      return debitRows.length > 0 && debitRows.every(r => {
        const d = (r.description || r.book_of_account || '').trim().toLowerCase();
        return ['operation', 'operations', 'service', 'services', 'merchandise', 'cdf', 'cetf', 'stl', 'short term loan', 'short term loan replenishment', 'stl replenishment', 'stl fund replenishment', 'revolving fund', 'revolving fund replenishment', 'loan', 'loans receivable', 'petty cash', 'petty cash replenishment'].includes(d);
      });
    };

    const balanced = getBalancedCvRows(cv);
    const balancedHasDetailedItems = balanced.rows.length > 0 && !isCategoryOnlyRows(balanced.rows);

    let rowsToUse: any[] = [];
    if (balancedHasDetailedItems) {
      // 1. If CV has itemized transactions, ALWAYS preserve them to avoid wiping detailed records on save!
      rowsToUse = balanced.rows;
    } else if (passedRows && passedRows.length > 0 && !isCategoryOnlyRows(passedRows)) {
      // 2. If detailed rows were passed from modal, use them
      rowsToUse = passedRows;
    } else if (passedRows && passedRows.length > 0 && mode !== 'summary') {
      rowsToUse = passedRows;
    } else if (balanced.rows.length > 0) {
      rowsToUse = balanced.rows;
    } else if (mode === 'summary') {
      rowsToUse = getSummaryCvRows(cv).rows;
    } else {
      rowsToUse = balanced.rows;
    }

    let detectedBank = cv.bank || '';
    if (!detectedBank) {
      let details: any[] = [];
      if (Array.isArray(cv.details)) details = cv.details;
      else if (typeof cv.details === 'string') {
        try { details = JSON.parse(cv.details); } catch {}
      }
      for (const d of details) {
        const desc = (d.book_of_account || d.description || '').toLowerCase();
        if (desc.includes('mbtc') || desc.includes('metro')) {
          detectedBank = 'MBTC';
          break;
        } else if (desc.includes('bdo')) {
          detectedBank = 'BDO';
          break;
        }
      }
      if (!detectedBank && rowsToUse.length > 0) {
        for (const r of rowsToUse) {
          const desc = (r.description || '').toLowerCase();
          if (desc.includes('mbtc') || desc.includes('metro')) {
            detectedBank = 'MBTC';
            break;
          } else if (desc.includes('bdo')) {
            detectedBank = 'BDO';
            break;
          }
        }
      }
    }
    if (!detectedBank) detectedBank = 'BDO';

    const detectedRfClass = detectRfClassification(cv, rowsToUse);
    const isTrueRf = isTrueRevolvingFundVoucher(cv);
    const isPettyCashVoucher = (cv.folder_name || '').toLowerCase().includes('petty');
    let initialFundAmount = cv.fund_amount !== undefined && cv.fund_amount !== null && cv.fund_amount !== '' ? String(cv.fund_amount) : '';
    if (isTrueRf && !initialFundAmount && detectedRfClass) {
      const match = REVOLVING_FUND_CLASSIFICATIONS.find(c => c.name === detectedRfClass);
      if (match) initialFundAmount = String(match.defaultAmount);
    } else if (isPettyCashVoucher && !initialFundAmount) {
      initialFundAmount = '3000';
    }

    const initialForm = {
      id: cv.id,
      voucher_no: cv.voucher_no || '',
      voucher_date: cv.voucher_date ? cv.voucher_date.split('T')[0] : '',
      date_released: cv.date_released ? cv.date_released.split('T')[0] : '',
      date_encashed: cv.date_encashed ? cv.date_encashed.split('T')[0] : '',
      status: (cv.status || 'edit').toLowerCase(),
      check_no: cv.check_no || '',
      payee: cv.payee || cv.payee_name || '',
      bank: detectedBank,
      particulars: cv.particulars || '',
      folder_name: cv.folder_name || currentTabConfig.defaultCategory,
      fund_amount: initialFundAmount,
      rf_classification: isTrueRf ? detectedRfClass : '',
      prepared_by: formatSignatoryName(cv.signatories?.prepared_by, 'CHINNETTE A. LAMOSTE'),
      checked_by: formatSignatoryName(cv.signatories?.checked_by, getReplenishmentType(cv.folder_name, cv) === 'stl' ? 'CHERELYN R. NOVELA' : 'MARILOU LARIOSA'),
      approved_by: formatSignatoryName(cv.signatories?.approved_by, 'MICHELLE M. PABLE'),
      liquidated_by: cv.signatories?.liquidated_by || cv.revolving_fund?.custodian_name || 'MICHELLE M. PABLE',
      liquidated_by_title: cv.signatories?.liquidated_by_title !== undefined ? cv.signatories.liquidated_by_title : (getSignatoryTitle(cv.signatories?.liquidated_by) || 'Manager'),
      detailed_approved_by: cv.signatories?.detailed_approved_by || cv.signatories?.approved_by || 'CANDILARIO N. TATOY',
      detailed_approved_by_title: cv.signatories?.detailed_approved_by_title !== undefined
        ? cv.signatories.detailed_approved_by_title
        : (cv.signatories?.approved_by_title !== undefined
            ? cv.signatories.approved_by_title
            : (getSignatoryTitle(cv.signatories?.detailed_approved_by) || 'Chairman'))
    };
    setEditCvFormData(initialForm);

    let initialRowsList: CvRowItem[] = [];
    if (rowsToUse.length > 0) {
      initialRowsList = rowsToUse.map((r, i) => {
        const rowId = r.id || nextRowId(`edit-row-${i}`);
        const isCredit = checkIsCreditRow(r);
        const rawCredit = r.credit !== null && r.credit !== undefined && r.credit !== '' ? String(r.credit) : '';
        const rawDebit = r.debit !== null && r.debit !== undefined && r.debit !== '' ? String(r.debit) : '';
        const rawAmt = typeof r.amount === 'number' ? r.amount : parseFloat(r.amount || 0);

        let creditVal = '';
        let debitVal = '';

        if (isCredit) {
          if (rawCredit) creditVal = rawCredit;
          else if (rawDebit) creditVal = rawDebit;
          else if (rawAmt !== 0) creditVal = String(Math.abs(rawAmt));
        } else {
          if (rawDebit) debitVal = rawDebit;
          else if (rawAmt > 0) debitVal = String(rawAmt);
        }

        const rawRowDate = (r.date && r.date !== '—') ? String(r.date) : (cv.voucher_date ? String(cv.voucher_date).split('T')[0] : '');
        const rowDate = rawRowDate.includes('T') ? rawRowDate.split('T')[0] : rawRowDate;

        return {
          id: rowId,
          date: rowDate,
          voucher_no: r.voucher_no || cv.voucher_no || '',
          description: r.description || r.book_of_account || '',
          remarks: r.remarks || '',
          recipient: r.recipient || '',
          debit: debitVal,
          credit: creditVal,
          isAutoCredit: Boolean(isCredit),
          is_credit: Boolean(isCredit)
        };
      });
    } else {
      const amt = parseFloat(cv.amount || 0);
      const defaultDate = cv.voucher_date ? cv.voucher_date.split('T')[0] : '';
      const defaultVoucherNo = cv.voucher_no || '';
      const row0Id = nextRowId('row-0');

      if (isReplenish) {
        const defaultBank = formatCibAccountName(detectedBank);
        initialRowsList = [
          {
            id: row0Id,
            date: defaultDate,
            voucher_no: defaultVoucherNo,
            description: cv.particulars || (getReplenishmentType(cv.folder_name, cv) === 'stl' ? 'Short Term Loan' : 'Operation'),
            remarks: '',
            recipient: '',
            debit: amt > 0 ? String(amt) : '',
            credit: '',
            isAutoCredit: false
          },
          {
            id: `credit-${row0Id}`,
            date: defaultDate,
            voucher_no: defaultVoucherNo,
            description: defaultBank,
            remarks: '',
            recipient: '',
            debit: '',
            credit: amt > 0 ? String(amt) : '',
            isAutoCredit: true
          }
        ];
      } else {
        initialRowsList = [
          { id: row0Id, date: defaultDate, voucher_no: defaultVoucherNo, description: cv.particulars || 'Disbursement Item', remarks: '', recipient: '', debit: amt > 0 ? String(amt) : '', credit: '' },
          { id: `cib-${row0Id}`, date: defaultDate, voucher_no: defaultVoucherNo, description: `CIB - ${detectedBank}`, remarks: '', recipient: '', debit: '', credit: amt > 0 ? String(amt) : '' }
        ];
      }
    }
    // Initialize CIB manual input amount ONLY for replenishment vouchers (STL / Revolving Fund)
    let initialCibVal = '';
    const replenishType = getReplenishmentType(cv.folder_name, cv);
    if (isReplenish) {
      let rawDetails: any[] = [];
      if (Array.isArray(cv.details)) rawDetails = cv.details;
      else if (typeof cv.details === 'string') {
        try { rawDetails = JSON.parse(cv.details); } catch {}
      }
      for (const d of rawDetails) {
        const desc = (d.book_of_account || d.description || '').toLowerCase();
        if (/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc.trim())) {
          const val = typeof d.amount === 'number' ? Math.abs(d.amount) : parseFloat(d.amount || d.credit || 0);
          if (val > 0) {
            initialCibVal = String(val);
            break;
          }
        }
      }

      // Also check if initialRowsList had any CIB row, extract its value and filter it out from body rows
      const cibRowInRows = initialRowsList.find(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
      if (cibRowInRows) {
        if (!initialCibVal) {
          initialCibVal = cibRowInRows.credit || cibRowInRows.debit || '';
        }
        initialRowsList = initialRowsList.filter(r => !/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
      }

      // For Revolving Fund replenishment: CIB amount is always the full disbursed/debit total
      if (replenishType !== 'stl') {
        let dSum = 0;
        for (const r of initialRowsList) {
          const isCred = checkIsCreditRow(r);
          const dVal = !isCred ? (parseFloat(r.debit || '0') || 0) : 0;
          if (!isCred && dVal > 0) dSum += dVal;
        }
        if (dSum > 0) {
          initialCibVal = dSum.toFixed(2);
        } else if (cv.amount && parseFloat(cv.amount) > 0) {
          initialCibVal = parseFloat(cv.amount).toFixed(2);
        }
      } else if (!initialCibVal) {
        // If STL and still empty, calculate difference between debits and credits
        let dSum = 0;
        let cSum = 0;
        for (const r of initialRowsList) {
          const isCred = checkIsCreditRow(r);
          const dVal = !isCred ? (parseFloat(r.debit || '0') || 0) : 0;
          const cVal = isCred ? (parseFloat(r.credit || '0') || (r.debit ? parseFloat(r.debit) : 0) || 0) : 0;
          if (!isCred && dVal > 0) dSum += dVal;
          if (isCred && cVal > 0) cSum += cVal;
        }
        if (dSum > cSum) {
          initialCibVal = (dSum - cSum).toFixed(2);
        }
      }
    }

    const cvEditDraft = initialForm.id
      ? loadFormDraft<{ formData: typeof initialForm; rows: CvRowItem[]; cibAmount: string }>(`uc_coop_draft_edit_cv_${initialForm.id}`)
      : null;

    setInitialCvEditSnapshot(JSON.stringify({ formData: initialForm, rows: initialRowsList, cibAmount: initialCibVal }));
    if (cvEditDraft?.data) {
      setEditCvFormData(cvEditDraft.data.formData);
      setEditCvRows(cvEditDraft.data.rows);
      setEditCvCibAmount(cvEditDraft.data.cibAmount);
      setCvActionFeedback({
        type: 'success',
        message: `Restored your unsaved edit draft for CV #${initialForm.voucher_no}.`
      });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } else {
      setEditCvRows(initialRowsList);
      setEditCvCibAmount(initialCibVal);
    }
    setIsEditingCvModal(true);
  };

  useEffect(() => {
    if (!isEditingCvModal || !editCvFormData?.id) return;
    const payload = { formData: editCvFormData, rows: editCvRows, cibAmount: editCvCibAmount };
    if (JSON.stringify(payload) === initialCvEditSnapshot) return;
    const timer = setTimeout(() => {
      saveFormDraft(`uc_coop_draft_edit_cv_${editCvFormData.id}`, payload);
    }, 400);
    return () => clearTimeout(timer);
  }, [isEditingCvModal, editCvFormData, editCvRows, editCvCibAmount, initialCvEditSnapshot]);

  // Start Editing CV - supports overriding filed status check vouchers for authorized users
  const startEditingCv = (cv: any, mode?: 'summary' | 'detailed', passedRows?: any[]) => {
    if (!cv) return;
    const status = (cv.status || 'edit').toLowerCase();

    // If filed, prompt user with Override confirmation (Admin Only)
    if (status === 'filed') {
      if (!isAdmin) {
        showAppAlert(
          'Permission Denied',
          'Only administrators can override and edit a filed (sealed) check voucher.',
          'amber'
        );
        return;
      }
      setModalDialog({
        isOpen: true,
        type: 'confirm',
        variant: 'amber',
        title: 'Override Filed Voucher Lock?',
        message: `Check Voucher #${cv.voucher_no} is currently sealed and filed. As an authorized user, do you want to override the lock to edit its details, date disbursed, or line items?`,
        confirmLabel: 'Override & Edit',
        cancelLabel: 'Cancel',
        onConfirm: () => {
          setModalDialog(null);
          openEditCvModalActual(cv, mode, passedRows);
        },
        onCancel: () => setModalDialog(null)
      });
      return;
    }

    if (status !== 'edit') {
      if (isAdminOrStaff) {
        setModalDialog({
          isOpen: true,
          type: 'confirm',
          variant: 'amber',
          title: `Modify "${status.toUpperCase()}" Voucher?`,
          message: `Check Voucher #${cv.voucher_no} is currently in "${status.toUpperCase()}" status. Do you want to edit it?`,
          confirmLabel: 'Edit Voucher',
          cancelLabel: 'Cancel',
          onConfirm: () => {
            setModalDialog(null);
            openEditCvModalActual(cv, mode, passedRows);
          },
          onCancel: () => setModalDialog(null)
        });
        return;
      }
      showAppAlert(
        'Voucher Locked',
        `Check vouchers in "${cv.status?.toUpperCase() || 'LOCKED'}" status cannot be edited. Please revert the voucher to "Edit" status first to make changes.`,
        'amber'
      );
      return;
    }

    openEditCvModalActual(cv, mode, passedRows);
  };

  // Track if check voucher edit has dirty/unsaved changes
  const isCvEditDirty = useMemo(() => {
    if (!isEditingCvModal || !initialCvEditSnapshot) return false;
    const current = JSON.stringify({ formData: editCvFormData, rows: editCvRows, cibAmount: editCvCibAmount });
    return current !== initialCvEditSnapshot;
  }, [isEditingCvModal, initialCvEditSnapshot, editCvFormData, editCvRows, editCvCibAmount]);

  const performCloseEditCvModal = useCallback(() => {
    setIsEditingCvModal(false);
    if (openedFromPrintModal && editingOriginalCv) {
      openUnifiedPrintModalForCv(editingOriginalCv, editCvViewMode);
      setEditingOriginalCv(null);
    }
  }, [openedFromPrintModal, editingOriginalCv, editCvViewMode]);

  // Safe close with unsaved changes confirmation
  const handleCloseEditCvModal = useCallback(() => {
    if (isCvEditDirty) {
      setModalDialog({
        isOpen: true,
        type: 'confirm',
        variant: 'amber',
        title: 'Discard Unsaved Changes?',
        message: 'You have unsaved changes in this check voucher. Are you sure you want to close and discard your changes?',
        confirmLabel: 'Discard Changes',
        cancelLabel: 'Keep Editing',
        onConfirm: () => {
          if (editCvFormData?.id) {
            clearFormDraft(`uc_coop_draft_edit_cv_${editCvFormData.id}`);
          }
          setModalDialog(null);
          performCloseEditCvModal();
        },
        onCancel: () => setModalDialog(null),
      });
      return;
    }
    performCloseEditCvModal();
  }, [isCvEditDirty, performCloseEditCvModal]);

  // Keep session alive while Check Voucher edit or create modal is open so the user is never timed out
  useEffect(() => {
    if (!isEditingCvModal && !isCreateCVOpen) return;
    const touch = () => {
      const now = Date.now();
      if (typeof window !== 'undefined') {
        localStorage.setItem('session_last_activity', now.toString());
      }
    };
    touch();
    const interval = setInterval(touch, 15000);
    return () => clearInterval(interval);
  }, [isEditingCvModal, isCreateCVOpen]);

  // Save Edited CV
  const handleSaveCvEdit = async () => {
    if (!editCvFormData.id) return;
    try {
      setIsSavingCvEdit(true);
      let calculatedAmount = 0;
      const detailsArray = editCvRows
        .filter(r => r.description.trim() || r.debit || r.credit)
        .map(r => {
          const isCredit = checkIsCreditRow(r);
          const debitVal = !isCredit ? (parseFloat(r.debit || '0') || 0) : 0;
          const creditVal = isCredit ? (parseFloat(r.credit || '0') || (r.debit ? parseFloat(r.debit) : 0) || 0) : 0;
          if (!isCredit && debitVal > 0) calculatedAmount += debitVal;
          const netAmount = isCredit ? -Math.abs(creditVal) : debitVal;
          return {
            date: r.date || null,
            voucher_no: r.voucher_no || null,
            book_of_account: r.description.trim(),
            remarks: r.remarks ? r.remarks.trim() : null,
            recipient: r.recipient ? r.recipient.trim() : null,
            amount: netAmount,
            debit: isCredit ? null : (debitVal > 0 ? debitVal : null),
            credit: isCredit ? (creditVal > 0 ? creditVal : null) : null,
            is_credit: isCredit,
            isAutoCredit: isCredit
          };
        });

      const activeOriginalCv = editingOriginalCv || selectedCvForModal;
      const isReplenish = isStlOrRfTabOrVoucher(activeOriginalCv) || Boolean(getReplenishmentType(editCvFormData.folder_name, activeOriginalCv));
      const replenishType = getReplenishmentType(editCvFormData.folder_name, activeOriginalCv);
      const isStl = replenishType === 'stl';
      let creditRowsSum = 0;
      let debitRowsSum = 0;
      for (const r of editCvRows) {
        const isCib = /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim());
        if (isCib) continue;
        if (checkIsCreditRow(r)) {
          creditRowsSum += parseFloat(r.credit || (r.debit ? r.debit : '0') || '0') || 0;
        } else {
          debitRowsSum += parseFloat(r.debit || '0') || 0;
        }
      }
      const balancingCib = Math.max(0, debitRowsSum - creditRowsSum);
      const hasCibRowInEdit = editCvRows.some(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
      const manualCib = hasCibRowInEdit ? (parseFloat(editCvCibAmount || '0') || 0) : 0;
      const cibVal = isStl
        ? balancingCib
        : (hasCibRowInEdit
            ? (balancingCib > 0 ? balancingCib : (manualCib > 0 ? manualCib : debitRowsSum))
            : balancingCib);

      // Persist the balancing CIB row only when a CIB row is present in the edited rows
      const existingCibIdx = detailsArray.findIndex(d => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((d.book_of_account || '').trim()));
      if (cibVal > 0 && hasCibRowInEdit) {
        const cibName = formatCibAccountName(editCvFormData.bank);
        if (existingCibIdx >= 0) {
          detailsArray[existingCibIdx] = {
            ...detailsArray[existingCibIdx],
            book_of_account: cibName,
            amount: -cibVal,
            credit: cibVal,
            debit: null,
            is_credit: true,
            isAutoCredit: true
          };
        } else {
          detailsArray.push({
            date: editCvFormData.voucher_date || null,
            voucher_no: editCvFormData.voucher_no || null,
            book_of_account: cibName,
            remarks: null,
            recipient: null,
            amount: -cibVal,
            debit: null,
            credit: cibVal,
            is_credit: true,
            isAutoCredit: true
          });
        }
      } else if (existingCibIdx >= 0) {
        detailsArray.splice(existingCibIdx, 1);
      }

      const disbursedAmt = getEditCvDisbursedAmount();
      const finalAmount = cibVal > 0 ? cibVal : (disbursedAmt > 0 ? disbursedAmt : (calculatedAmount > 0 ? calculatedAmount : (activeOriginalCv?.amount || 0)));

      const payload = {
        voucher_no: editCvFormData.voucher_no.trim(),
        voucher_date: editCvFormData.voucher_date || null,
        date_released: editCvFormData.date_released || null,
        date_encashed: editCvFormData.date_encashed || null,
        status: editCvFormData.status || undefined,
        check_no: editCvFormData.check_no.trim() || null,
        payee: formatPayeeName(editCvFormData.payee),
        bank: editCvFormData.bank.trim() || null,
        particulars: editCvFormData.particulars.trim() || null,
        folder_name: editCvFormData.folder_name.trim() || null,
        amount: finalAmount,
        fund_amount: !isExpenseOrMerchandise(editCvFormData.folder_name) && editCvFormData.fund_amount !== undefined && editCvFormData.fund_amount !== null && editCvFormData.fund_amount !== '' ? parseFloat(editCvFormData.fund_amount) : null,
        details: detailsArray,
        signatories: {
          prepared_by: editCvFormData.prepared_by.trim(),
          checked_by: editCvFormData.checked_by.trim(),
          approved_by: editCvFormData.approved_by.trim(),
          liquidated_by: (editCvFormData.liquidated_by || 'MICHELLE M. PABLE').trim(),
          liquidated_by_title: (editCvFormData.liquidated_by_title || 'Manager').trim(),
          detailed_approved_by: (editCvFormData.detailed_approved_by || 'CANDILARIO N. TATOY').trim(),
          detailed_approved_by_title: (editCvFormData.detailed_approved_by_title || 'Chairman').trim()
        }
      };

      const res = await api.put(`/accounts/check-vouchers/${editCvFormData.id}`, payload);
      // Use server response as authoritative source — it includes all joined relations
      // (revolving_fund, stl_liquidation). Parse details to an array so row-render
      // functions (getBalancedCvRows / getSummaryCvRows) always receive fresh data.
      const serverData = res.data?.data || {};
      let parsedDetails = serverData.details;
      if (typeof parsedDetails === 'string') {
        try { parsedDetails = JSON.parse(parsedDetails); } catch { parsedDetails = detailsArray; }
      }
      if (!Array.isArray(parsedDetails)) parsedDetails = detailsArray;
      const updatedCv = {
        ...activeOriginalCv,
        ...serverData,
        details: parsedDetails,
      };
      setSelectedCvForModal(updatedCv);
      setModalCvViewMode(editCvViewMode);
      if (editCvFormData.id) clearFormDraft(`uc_coop_draft_edit_cv_${editCvFormData.id}`);
      setIsEditingCvModal(false);
      if (openedFromPrintModal) {
        openUnifiedPrintModalForCv(updatedCv, editCvViewMode);
      }
      setEditingOriginalCv(null);

      setCheckVouchers(prev => prev.map(cv => (cv.id === editCvFormData.id ? { ...cv, ...updatedCv } : cv)));
      setCvActionFeedback({ type: 'success', message: 'Check Voucher updated successfully!' });
      setTimeout(() => setCvActionFeedback(null), 4000);

      // Immediately refresh live table from database to sync all counts and joined relations
      loadCheckVouchers(cvPage);

      setModalDialog({
        isOpen: true,
        type: 'alert',
        variant: 'emerald',
        title: 'Changes Saved Successfully',
        confirmLabel: 'Got it',
        onConfirm: () => {
          setModalDialog(null);
          // If category changed away from current filtered tab, switch seamlessly to target category tab
          const targetTab = DISBURSEMENT_TABS.find(t => 
            t.defaultCategory.toLowerCase() === editCvFormData.folder_name.trim().toLowerCase() ||
            (t.folderFilter && t.folderFilter.toLowerCase() === editCvFormData.folder_name.trim().toLowerCase())
          );
          if (targetTab && activeTab !== 'summary' && activeTab !== targetTab.id) {
            setActiveTab(targetTab.id);
          }
        }
      });
    } catch (err: any) {
      console.error('Failed to update check voucher:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to update check voucher.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsSavingCvEdit(false);
    }
  };

  // Sync Check Voucher with Revolving Fund
  const handleSyncCvWithRf = async () => {
    if (!selectedCvForModal?.id) return;
    try {
      setIsSyncingCvRf(true);
      const res = await api.post(`/accounts/check-vouchers/${selectedCvForModal.id}/sync-revolving-fund`);
      if (res.data?.data) {
        setSelectedCvForModal(res.data.data);
        setCheckVouchers(prev => prev.map(cv => (cv.id === selectedCvForModal.id ? res.data.data : cv)));
        setCvActionFeedback({
          type: 'success',
          message: res.data.message || 'Auto-populated from linked Liquidation Form!'
        });
        setTimeout(() => setCvActionFeedback(null), 4000);
      }
    } catch (err: any) {
      console.error('Failed to sync CV with LF:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to sync with linked Liquidation Form.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsSyncingCvRf(false);
    }
  };

  // Fetch live next sequential voucher number from backend
  const fetchNextVoucherNo = async (targetDate?: string) => {
    try {
      setIsFetchingNextVoucherNo(true);
      const params = targetDate ? { date: targetDate } : {};
      const res = await api.get('/accounts/check-vouchers/next-number', { params });
      if (res.data?.data?.next_voucher_no) {
        setNewCvVoucherNo(res.data.data.next_voucher_no);
      }
    } catch (err) {
      console.error('Failed to get next voucher number:', err);
    } finally {
      setIsFetchingNextVoucherNo(false);
    }
  };

  // Handle Revolving Fund classification selection (Create & Edit)
  const handleSelectRfClassification = (classificationName: string, isEdit: boolean = false) => {
    const match = REVOLVING_FUND_CLASSIFICATIONS.find(c => c.name === classificationName);
    const defaultAmt = match ? String(match.defaultAmount) : '';

    if (isEdit) {
      setEditCvFormData(prev => ({
        ...prev,
        rf_classification: classificationName,
        fund_amount: defaultAmt
      }));
    } else {
      setNewCvRfClassification(classificationName);
      setNewCvFundAmount(defaultAmt);
      if (!newCvParticulars || newCvParticulars.startsWith('Revolving Fund Replenishment')) {
        setNewCvParticulars(`Revolving Fund Replenishment - ${match?.shortName || ''}`);
      }
    }
  };

  const fetchRfPickerForms = async (includeAll: boolean) => {
    try {
      setRfPickerLoading(true);
      setRfPickerError(null);
      const res = await api.get('/revolving-funds', {
        params: {
          limit: 100,
          status: includeAll ? 'all' : 'open',
        },
      });
      setRfPickerForms(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      setRfPickerError(err?.response?.data?.error?.message || 'Failed to load Revolving Fund vouchers.');
    } finally {
      setRfPickerLoading(false);
    }
  };

  const openRfVoucherPicker = () => {
    setRfPickerSelectedIds([]);
    setRfPickerSearch('');
    setRfPickerIncludeAll(false);
    setIsRfPickerOpen(true);
    fetchRfPickerForms(false);
  };

  const handleApplyRfVouchers = async () => {
    if (rfPickerSelectedIds.length === 0) return;
    try {
      setRfPickerApplying(true);
      setRfPickerError(null);
      const responses = await Promise.all(
        rfPickerSelectedIds.map((id) => api.get(`/revolving-funds/${id}`))
      );
      const loadedRows: CvRowItem[] = [];
      let totalDebit = 0;
      const fallbackDate = newCvDate || new Date().toISOString().split('T')[0];

      responses.forEach((res, formIdx) => {
        const form = res.data?.data;
        const items = Array.isArray(form?.items) ? form.items : [];
        items.forEach((item: any, itemIdx: number) => {
          if (item?.is_cancelled) return;
          const amt = parseFloat(item?.amount) || 0;
          if (amt <= 0) return;
          totalDebit += amt;
          const rawDate = item?.item_date ? String(item.item_date).slice(0, 10) : fallbackDate;
          loadedRows.push({
            id: `rf-import-${Date.now()}-${formIdx}-${itemIdx}`,
            date: rawDate,
            voucher_no: String(form?.lf_no || item?.form_no || item?.voucher_no || '').trim(),
            description: String(item?.account_name || 'Short Term Loan').trim(),
            remarks: String(item?.particulars || '').trim(),
            recipient: String(item?.recipient || '').trim(),
            debit: amt.toFixed(2),
            credit: '',
          });
        });
      });

      if (loadedRows.length === 0) {
        setRfPickerError('The selected Revolving Fund form(s) have no active line items with amounts > ₱0.');
        return;
      }

      const creditBankLabel =
        newCvBankName === 'MBTC'
          ? 'Cash in Bank - MBTC'
          : newCvBankName === 'Vault' || newCvBankName === 'Cash in Vault'
          ? 'Cash in Vault'
          : 'Cash in Bank - BDO';

      loadedRows.push({
        id: `rf-import-credit-${Date.now()}`,
        date: fallbackDate,
        voucher_no: '',
        description: creditBankLabel,
        remarks: `Replenishment of ${rfPickerSelectedIds.length} Revolving Fund form(s)`,
        recipient: newCvPayee || '',
        debit: '',
        credit: totalDebit.toFixed(2),
      });

      setNewCvRows(loadedRows);
      setIsRfPickerOpen(false);
    } catch (err: any) {
      setRfPickerError(err?.response?.data?.error?.message || 'Failed to load items from selected Revolving Fund form(s).');
    } finally {
      setRfPickerApplying(false);
    }
  };

  // Open Create Check Voucher Modal
  const openCreateCheckVoucherModal = () => {
    const today = new Date().toISOString().split('T')[0];
    const yr = String(new Date().getFullYear()).slice(-2);
    setNewCvVoucherNo(`${yr}-...`);
    setNewCvDate(today);
    setNewCvReleasedDate(today);
    setNewCvPayee('');
    setNewCvBankName('BDO');
    setNewCvCheckNo('');
    const defaultCat = currentTabConfig.defaultCategory || 'Loan';
    setNewCvCategory(defaultCat);
    setNewCvPreparedBy('CHINNETTE A. LAMOSTE');
    setNewCvCheckedBy(getReplenishmentType(defaultCat) === 'stl' ? 'CHERELYN R. NOVELA' : 'MARILOU LARIOSA');
    setNewCvApprovedBy('MICHELLE M. PABLE');
    setNewCvLiquidatedBy('MICHELLE M. PABLE');
    setNewCvDetailedApprovedBy('CANDILARIO N. TATOY');

    const defaultRfClass = REVOLVING_FUND_CLASSIFICATIONS[0].name;
    const defaultRfAmt = String(REVOLVING_FUND_CLASSIFICATIONS[0].defaultAmount);
    const isTrueRf = isTrueRevolvingFundVoucher(null, defaultCat);
    const isPettyCashCat = defaultCat.toLowerCase().includes('petty');

    const isReplenish = getReplenishmentType(defaultCat);
    if (isTrueRf) {
      setNewCvRfClassification(defaultRfClass);
      setNewCvFundAmount(defaultRfAmt);
      setNewCvParticulars(`Revolving Fund Replenishment - ${REVOLVING_FUND_CLASSIFICATIONS[0].shortName}`);
    } else if (isPettyCashCat) {
      setNewCvRfClassification('');
      setNewCvFundAmount('3000');
      setNewCvParticulars('');
    } else {
      setNewCvRfClassification('');
      setNewCvFundAmount('');
      setNewCvParticulars('');
    }

    const row0Id = nextRowId('new-row-0');
    if (isReplenish) {
      const defaultBank = formatCibAccountName(newCvBankName || 'MBTC');
      const initialDebitDesc = isReplenish === 'stl' ? 'Short Term Loan' : 'Communication';
      const initialCat = getCategoryForAccount(initialDebitDesc, accountCategoryMap);
      setNewCvRows([
        {
          id: row0Id,
          date: today,
          voucher_no: '',
          description: initialDebitDesc,
          remarks: '',
          recipient: '',
          debit: '',
          credit: '',
          isAutoCredit: false
        },
        {
          id: `credit-${row0Id}`,
          date: today,
          voucher_no: '',
          description: isReplenish === 'rf' ? `Revolving Fund - ${initialCat}` : (isReplenish === 'stl' ? 'Revolving Fund - STL' : defaultBank),
          remarks: '',
          recipient: '',
          debit: '',
          credit: '',
          isAutoCredit: true,
          pairedWithId: row0Id
        }
      ]);
    } else {
      setNewCvRows([
        { id: row0Id, date: today, voucher_no: '', description: defaultCat === 'Loan' ? 'Loan' : defaultCat, remarks: '', recipient: '', debit: '', credit: '' },
        { id: `cib-${row0Id}`, date: today, voucher_no: '', description: 'CIB - BDO', remarks: '', recipient: '', debit: '', credit: '' }
      ]);
    }
    const cvDraft = loadFormDraft<{
      newCvDate: string;
      newCvReleasedDate: string;
      newCvPayee: string;
      newCvBankName: string;
      newCvCheckNo: string;
      newCvParticulars: string;
      newCvFundAmount: string;
      newCvRfClassification: string;
      newCvCategory: string;
      newCvRows: CvRowItem[];
    }>('uc_coop_draft_new_cv');
    if (cvDraft?.data) {
      if (cvDraft.data.newCvDate) setNewCvDate(cvDraft.data.newCvDate);
      if (cvDraft.data.newCvReleasedDate) setNewCvReleasedDate(cvDraft.data.newCvReleasedDate);
      if (cvDraft.data.newCvPayee) setNewCvPayee(cvDraft.data.newCvPayee);
      if (cvDraft.data.newCvBankName) setNewCvBankName(cvDraft.data.newCvBankName);
      if (cvDraft.data.newCvCheckNo) setNewCvCheckNo(cvDraft.data.newCvCheckNo);
      if (cvDraft.data.newCvParticulars) setNewCvParticulars(cvDraft.data.newCvParticulars);
      if (cvDraft.data.newCvFundAmount) setNewCvFundAmount(cvDraft.data.newCvFundAmount);
      if (cvDraft.data.newCvRfClassification) setNewCvRfClassification(cvDraft.data.newCvRfClassification);
      if (cvDraft.data.newCvCategory) setNewCvCategory(cvDraft.data.newCvCategory);
      if (Array.isArray(cvDraft.data.newCvRows) && cvDraft.data.newCvRows.length > 0) {
        setNewCvRows(cvDraft.data.newCvRows);
      }
      setCvActionFeedback({ type: 'success', message: 'Restored your unsaved Check Voucher draft.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    }
    setIsCreateCVOpen(true);
    fetchNextVoucherNo(today);
  };

  useEffect(() => {
    if (!isCreateCVOpen) return;
    const hasContent =
      Boolean(newCvPayee.trim()) ||
      Boolean(newCvParticulars.trim()) ||
      Boolean(newCvCheckNo.trim()) ||
      newCvRows.some(r => Boolean(r.debit) || Boolean(r.credit) || Boolean(r.recipient));
    if (!hasContent) return;
    const timer = setTimeout(() => {
      saveFormDraft('uc_coop_draft_new_cv', {
        newCvDate,
        newCvReleasedDate,
        newCvPayee,
        newCvBankName,
        newCvCheckNo,
        newCvParticulars,
        newCvFundAmount,
        newCvRfClassification,
        newCvCategory,
        newCvRows,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [
    isCreateCVOpen,
    newCvDate,
    newCvReleasedDate,
    newCvPayee,
    newCvBankName,
    newCvCheckNo,
    newCvParticulars,
    newCvFundAmount,
    newCvRfClassification,
    newCvCategory,
    newCvRows,
  ]);

  // Create Check Voucher Submission
  const handleCreateCheckVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCvVoucherNo.trim()) return showAppAlert('Missing Information', 'Please provide a Voucher Number.');
    if (!newCvPayee.trim()) return showAppAlert('Missing Information', 'Please specify a Payee.');
    if (!newCvCategory.trim()) return showAppAlert('Missing Information', 'Please select a disbursement category.');

    try {
      setIsSavingNewCv(true);
      let calculatedAmount = 0;
      let nonCibCreditSum = 0;
      const detailsArray = newCvRows
        .filter(r => r.description.trim() || r.debit || r.credit)
        .map(r => {
          const isCredit = checkIsCreditRow(r);
          const debitVal = !isCredit ? (parseFloat(r.debit || '0') || 0) : 0;
          const creditVal = isCredit ? (parseFloat(r.credit || '0') || (r.debit ? parseFloat(r.debit) : 0) || 0) : 0;
          if (!isCredit && debitVal > 0) calculatedAmount += debitVal;
          if (isCredit && creditVal > 0 && !/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim())) {
            nonCibCreditSum += creditVal;
          }
          const netAmount = isCredit ? -Math.abs(creditVal) : debitVal;
          return {
            date: r.date || null,
            voucher_no: r.voucher_no || null,
            book_of_account: r.description.trim(),
            remarks: r.remarks ? r.remarks.trim() : null,
            recipient: r.recipient ? r.recipient.trim() : null,
            amount: netAmount,
            debit: isCredit ? null : (debitVal > 0 ? debitVal : null),
            credit: isCredit ? (creditVal > 0 ? creditVal : null) : null,
            is_credit: isCredit,
            isAutoCredit: isCredit
          };
        });

      const netCheckAmount = Math.max(0, calculatedAmount - nonCibCreditSum);
      if (netCheckAmount > 0) {
        const existingCibIdx = detailsArray.findIndex(d => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((d.book_of_account || '').trim()));
        if (existingCibIdx < 0) {
          const cibName = formatCibAccountName(newCvBankName);
          detailsArray.push({
            date: newCvDate || null,
            voucher_no: newCvVoucherNo.trim() || null,
            book_of_account: cibName,
            remarks: null,
            recipient: null,
            amount: -netCheckAmount,
            debit: null,
            credit: netCheckAmount,
            is_credit: true,
            isAutoCredit: true
          });
        }
      }

      const matchedCat = CATEGORY_TABS.find(t => t.defaultCategory === newCvCategory);
      const payload = {
        voucher_no: newCvVoucherNo.trim(),
        voucher_date: newCvDate || null,
        date_released: newCvReleasedDate || null,
        check_no: newCvCheckNo.trim() || null,
        payee: formatPayeeName(newCvPayee),
        bank: newCvBankName.trim() || null,
        particulars: newCvParticulars.trim() || `${matchedCat?.label || 'Disbursement'}`,
        folder_name: newCvCategory || 'Loan',
        amount: netCheckAmount > 0 ? netCheckAmount : calculatedAmount,
        fund_amount: !isExpenseOrMerchandise(newCvCategory) && newCvFundAmount !== '' ? parseFloat(newCvFundAmount) : null,
        details: detailsArray,
        signatories: {
          prepared_by: newCvPreparedBy.trim(),
          checked_by: newCvCheckedBy.trim(),
          approved_by: newCvApprovedBy.trim(),
          liquidated_by: (newCvLiquidatedBy || 'MICHELLE M. PABLE').trim(),
          liquidated_by_title: (newCvLiquidatedByTitle || 'Manager').trim(),
          detailed_approved_by: (newCvDetailedApprovedBy || 'CANDILARIO N. TATOY').trim(),
          detailed_approved_by_title: (newCvDetailedApprovedByTitle || 'Chairman').trim()
        }
      };

      const res = await api.post('/accounts/check-vouchers', payload);
      const issuedVoucherNo = res.data?.data?.voucher_no || newCvVoucherNo;
      clearFormDraft('uc_coop_draft_new_cv');
      setIsCreateCVOpen(false);
      loadCheckVouchers(1);
      setCvActionFeedback({ type: 'success', message: `Check Voucher #${issuedVoucherNo} issued successfully!` });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to create check voucher:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to create check voucher.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsSavingNewCv(false);
    }
  };

  // Delete Single CV
  const handleDeleteCv = async () => {
    if (!cvToDelete) return;
    try {
      setIsDeletingCv(true);
      await api.delete(`/accounts/check-vouchers/${cvToDelete.id}`);
      setCvToDelete(null);
      if (selectedCvForModal?.id === cvToDelete.id) setSelectedCvForModal(null);
      loadCheckVouchers(cvPage);
      setCvActionFeedback({ type: 'success', message: 'Check Voucher deleted successfully.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to delete check voucher:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to delete check voucher.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsDeletingCv(false);
    }
  };

  // Bulk Delete Selected
  const handleBulkDeleteCv = async () => {
    if (selectedCvIds.length === 0) return;
    try {
      setIsDeletingCv(true);
      const res = await api.post('/accounts/check-vouchers/bulk-delete', { ids: selectedCvIds });
      setIsBulkDeleteModalOpen(false);
      setSelectedCvIds([]);
      loadCheckVouchers(1);
      setCvActionFeedback({
        type: 'success',
        message: res.data?.message || `${selectedCvIds.length} vouchers deleted successfully.`
      });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to bulk delete check vouchers:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to delete selected check vouchers.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsDeletingCv(false);
    }
  };

  // Clear All CVs in Category
  const handleClearAllCv = async () => {
    if (clearAllConfirmText.trim().toUpperCase() !== 'CLEAR') {
      showAppAlert('Confirmation Required', 'Please type CLEAR in the input box to confirm deletion.', 'rose');
      return;
    }
    try {
      setIsDeletingCv(true);
      // Delete filtered by category IDs or all
      const allIds = checkVouchers.map(v => v.id);
      await api.post('/accounts/check-vouchers/bulk-delete', { ids: allIds });
      setIsClearAllCvModalOpen(false);
      setClearAllConfirmText('');
      setSelectedCvIds([]);
      loadCheckVouchers(1);
      setCvActionFeedback({ type: 'success', message: `Cleared check vouchers in ${currentTabConfig.label}.` });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to clear check vouchers:', err);
      setCvActionFeedback({ type: 'error', message: err.response?.data?.error?.message || 'Failed to clear check vouchers.' });
      setTimeout(() => setCvActionFeedback(null), 4000);
    } finally {
      setIsDeletingCv(false);
    }
  };

  // Selection toggle (only unfiled vouchers can be selected for bulk actions)
  const unfiledVouchers = useMemo(() => checkVouchers.filter(v => v.status !== 'filed'), [checkVouchers]);

  const toggleSelectAll = () => {
    if (unfiledVouchers.length > 0 && selectedCvIds.length === unfiledVouchers.length) {
      setSelectedCvIds([]);
    } else {
      setSelectedCvIds(unfiledVouchers.map(cv => cv.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedCvIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const prevCreateSignalRef = useRef(0);
  useEffect(() => {
    if (createSignal > prevCreateSignalRef.current) {
      prevCreateSignalRef.current = createSignal;
      openCreateCheckVoucherModal();
    }
  });

  useEffect(() => {
    if (cvActionFeedback?.type === 'success') {
      onVoucherChanged?.();
    }
  }, [cvActionFeedback, onVoucherChanged]);

  if (user && !isAdminOrStaff) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center space-y-4 p-6">
        <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold font-headline text-on-surface dark:text-white">
          Access Restricted
        </h2>
        <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 max-w-md">
          The Disbursement Module is accessible to cooperative administrative and accounting officers only.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-white text-xs font-bold hover:shadow-md transition-all cursor-pointer"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      {(!embedded || fromReport) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-2.5 flex-wrap">
            {fromReport ? (
              <button
                type="button"
                onClick={handleBackToReport}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-700 shadow-2xs transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to {reportTabName}{returnAccount ? ` (${returnAccount})` : returnRecipient ? ` (${returnRecipient})` : ''}</span>
              </button>
            ) : !embedded ? (
              <BackButton href="/dashboard" label="Back to Overview" />
            ) : null}
          </div>

          {!embedded && isAdminOrStaff && activeTab === 'summary' && (
            <div className="flex items-center gap-3 flex-wrap self-end sm:self-auto">
              <button
                type="button"
                onClick={openCreateCheckVoucherModal}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-headline font-bold text-xs rounded-xl shadow-xs hover:shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Check Voucher
              </button>
            </div>
          )}
        </div>
      )}

      {/* Action Feedback Toast */}
      {cvActionFeedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between shadow-lg transition-all animate-in slide-in-from-top duration-200 ${
            cvActionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            {cvActionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{cvActionFeedback.message}</span>
          </div>
          <button
            onClick={() => setCvActionFeedback(null)}
            className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Overview Cards for Active Tab */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {currentTabConfig.id === 'summary' ? 'Total Vouchers Disbursed' : `Total ${currentTabConfig.label} Disbursed`}
            </span>
            <p className="text-xl sm:text-2xl font-headline font-black text-primary dark:text-secondary">
              ₱{tabStats.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] text-neutral-500">
              {currentTabConfig.id === 'summary'
                ? `Across ${tabStats.count} total check vouchers in system`
                : `Across ${tabStats.count} recorded check vouchers`}
            </p>
          </div>
          <div className="p-3 bg-primary/10 dark:bg-secondary/10 rounded-2xl text-primary dark:text-secondary">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Total Vouchers
            </span>
            <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
              {tabStats.count}
            </p>
            <p className="text-[10px] text-neutral-500">
              {currentTabConfig.id === 'summary' ? 'All check vouchers in master registry' : 'In current category registry'}
            </p>
          </div>
          <div className="p-3 bg-emerald-700/10 dark:bg-emerald-400/10 rounded-2xl text-emerald-700 dark:text-emerald-400">
            <FileCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Average Release
            </span>
            <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
              ₱{tabStats.avgAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] text-neutral-500">Mean check release value</p>
          </div>
          <div className="p-3 bg-blue-700/10 dark:bg-blue-400/10 rounded-2xl text-blue-700 dark:text-blue-400">
            <PieChart className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Largest Voucher
            </span>
            <p className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white">
              ₱{tabStats.maxAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] text-neutral-500">Peak single check disbursement</p>
          </div>
          <div className="p-3 bg-amber-700/10 dark:bg-amber-400/10 rounded-2xl text-amber-700 dark:text-amber-400">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tabs - Same format as Loans page */}
      <div className="flex border-b border-outline-variant/50 overflow-x-auto">
        {DISBURSEMENT_TABS.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (embedded && typeof window !== 'undefined') {
                  window.history.replaceState(null, '', `/dashboard/general-journal?tab=${tab.id}`);
                } else {
                  router.replace(`/dashboard/disbursement?tab=${tab.id}`);
                }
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
      {currentTabConfig.id !== 'summary' && (
        <div className="pt-1">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {currentTabConfig.description}
          </p>
        </div>
      )}

      {/* STANDARD CHECK VOUCHER REGISTRY TABLE FOR CURRENT DISBURSEMENT TAB */}
      <div className="space-y-4">
          {/* Table Filters & Toolbar */}
          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Search Box */}
              <div className="relative flex-1 max-w-lg">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={cvSearch}
                  onChange={e => setCvSearch(e.target.value)}
                  placeholder={
                    currentTabConfig.id === 'summary'
                      ? 'Search all check vouchers by voucher #, check #, payee, or description...'
                      : `Search ${currentTabConfig.label} by voucher #, check #, payee, or description...`
                  }
                  className="w-full pl-10 pr-10 py-2.5 text-xs font-medium rounded-2xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all text-neutral-900 dark:text-white placeholder:text-neutral-400"
                />
                {cvSearch && (
                  <button
                    onClick={() => setCvSearch('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Filters & Actions */}
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Bank Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Bank:</span>
                  <AnimatedSelect
                    value={cvBankFilter}
                    onChange={setCvBankFilter}
                    options={[
                      { value: 'all', label: 'All Banks' },
                      { value: 'BDO', label: 'BDO' },
                      { value: 'MBTC', label: 'MBTC' },
                      ...bankOptions
                        .filter(b => !['BDO', 'MBTC', 'METRO BANK', 'METROBANK'].includes(b.toUpperCase()))
                        .map(b => ({ value: b, label: b }))
                    ]}
                    className="w-36"
                    buttonClassName="font-medium text-xs py-1.5"
                  />
                </div>

                {/* Status Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Status:</span>
                  <AnimatedSelect
                    value={cvStatusFilter}
                    onChange={setCvStatusFilter}
                    options={[
                      { value: 'all', label: 'All Statuses' },
                      { value: 'edit', label: 'Edit' },
                      { value: 'on process', label: 'On Process' },
                      { value: 'for release', label: 'For Release' },
                      { value: 'filed', label: 'Filed' },
                    ]}
                    className="w-36"
                    buttonClassName="font-medium text-xs py-1.5"
                  />
                </div>

                {/* Reload Button */}
                <button
                  onClick={() => loadCheckVouchers(cvPage)}
                  disabled={cvLoading}
                  className="p-2.5 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer disabled:opacity-50"
                  title="Refresh registry"
                >
                  <RefreshCw className={`w-4 h-4 ${cvLoading ? 'animate-spin text-primary' : ''}`} />
                </button>

                {/* Bulk Actions */}
                {selectedCvIds.length > 0 && isAdminOrStaff && (
                  <button
                    onClick={() => setIsBulkDeleteModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 text-white font-bold text-xs rounded-xl shadow-xs hover:bg-rose-700 active:scale-95 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected ({selectedCvIds.length})</span>
                  </button>
                )}

                {/* Clear Category */}
                {checkVouchers.length > 0 && isAdminOrStaff && activeTab !== 'summary' && (
                  <button
                    onClick={() => setIsClearAllCvModalOpen(true)}
                    className="px-3 py-2 text-xs font-bold rounded-xl border border-rose-300 dark:border-rose-900/50 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer"
                    title="Clear vouchers in this category"
                  >
                    Clear Category
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/60 bg-surface-container-low/70 dark:bg-surface-container/70 text-neutral-600 dark:text-neutral-300 font-headline uppercase tracking-wider text-[11px]">
                    {isAdminOrStaff && (
                      <th className="py-3.5 px-4 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={unfiledVouchers.length > 0 && selectedCvIds.length === unfiledVouchers.length}
                          onChange={toggleSelectAll}
                          className="rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer"
                        />
                      </th>
                    )}
                    <th 
                      onClick={() => setCvSortOrder(prev => prev === 'voucher_desc' ? 'voucher_asc' : 'voucher_desc')}
                      className="py-3.5 px-4 font-bold cursor-pointer select-none hover:text-primary dark:hover:text-secondary transition-colors group"
                      title="Click to sort by voucher number (ascending / descending)"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Voucher No.</span>
                        <ArrowUpDown className="w-3.5 h-3.5 text-primary dark:text-secondary shrink-0" />
                      </div>
                    </th>
                    <th className="py-3.5 px-4 font-bold">Date</th>
                    <th className="py-3.5 px-4 font-bold">Check No.</th>
                    <th className="py-3.5 px-4 font-bold">Payee / Entity</th>
                    <th className="py-3.5 px-4 font-bold">Bank</th>
                    <th className="py-3.5 px-4 font-bold">Description / Details</th>
                    <th className="py-3.5 px-4 font-bold text-right">Disbursed Amount</th>
                    <th className="py-3.5 px-4 font-bold text-center">Status</th>
                    <th className="py-3.5 px-4 font-bold text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {cvLoading && checkVouchers.length === 0 ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-4 px-4"><Skeleton className="h-4 w-4 rounded" /></td>
                        <td className="py-4 px-4"><Skeleton className="h-4 w-24 rounded" /></td>
                        <td className="py-4 px-4"><Skeleton className="h-4 w-20 rounded" /></td>
                        <td className="py-4 px-4"><Skeleton className="h-4 w-20 rounded" /></td>
                        <td className="py-4 px-4"><Skeleton className="h-4 w-32 rounded" /></td>
                        <td className="py-4 px-4"><Skeleton className="h-4 w-20 rounded" /></td>
                        <td className="py-4 px-4"><Skeleton className="h-4 w-40 rounded" /></td>
                        <td className="py-4 px-4 text-right"><Skeleton className="h-4 w-24 rounded ml-auto" /></td>
                        <td className="py-4 px-4 text-center"><Skeleton className="h-5 w-16 rounded-full mx-auto" /></td>
                        <td className="py-4 px-4 text-center"><Skeleton className="h-7 w-16 rounded-xl mx-auto" /></td>
                      </tr>
                    ))
                  ) : checkVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-neutral-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <FolderOpen className="w-8 h-8 text-neutral-400" />
                          <p className="font-semibold text-neutral-700 dark:text-neutral-300">
                            {currentTabConfig.id === 'summary' ? 'No check vouchers found.' : `No ${currentTabConfig.label} check vouchers found.`}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    checkVouchers.map(cv => {
                      const isSelected = selectedCvIds.includes(cv.id);
                      const isRf = isRevolvingVoucher(cv);
                      const rfNum = extractRfNumber(cv);
                      const amount = getCvDisbursedAmount(cv);

                      return (
                        <tr
                          key={cv.id}
                          onClick={() => {
                            setSelectedCvForModal(cv);
                            setModalCvViewMode('summary');
                            setModalCategoryFilter(null);
                            setIsEditingCvModal(false);
                          }}
                          className={`hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer ${
                            isSelected ? 'bg-primary/5 dark:bg-secondary/5' : ''
                          }`}
                        >
                          {isAdminOrStaff && (
                            <td className="py-3.5 px-4 text-center" onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                disabled={cv.status === 'filed'}
                                onChange={() => toggleSelectRow(cv.id)}
                                className="rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                title={cv.status === 'filed' ? 'Filed vouchers cannot be deleted' : undefined}
                              />
                            </td>
                          )}
                          <td className="py-3.5 px-4 font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                            <span className="font-mono text-primary dark:text-secondary hover:underline">
                              {cv.voucher_no}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                            {cv.voucher_date ? new Date(cv.voucher_date).toLocaleDateString() : '—'}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-neutral-800 dark:text-neutral-200 whitespace-nowrap">
                            {cv.check_no || '—'}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-neutral-900 dark:text-white max-w-[200px] truncate" title={formatPayeeName(cv.payee)}>
                            {formatPayeeName(cv.payee) || '—'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                            {cv.bank ? (
                              <span className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px] font-bold">
                                {/metro/i.test(cv.bank) ? 'MBTC' : cv.bank}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-neutral-700 dark:text-neutral-300 max-w-[280px]" title={cv.particulars}>
                            <div className="truncate font-medium">{cv.particulars || 'Disbursement voucher'}</div>
                            {(activeTab === 'summary' || activeTab === 'revolving_fund_replenishment') && (
                              <div className="mt-1">
                                <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700">
                                  {formatCategoryLabel(cv.folder_name, cv)}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-headline font-bold text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            ₱{amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap" onClick={e => e.stopPropagation()}>
                            {renderStatusBadge(cv.status, cv)}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Print Button: Check Voucher with itemized schedule for STL/RF or standard CV breakdown */}
                              {isStlOrRfTabOrVoucher(cv) ? (
                                <button
                                  type="button"
                                  onClick={e => openUnifiedPrintModalForCv(cv, e)}
                                  className="p-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 transition-all cursor-pointer group"
                                  title="Print Check Voucher with Itemized Schedule"
                                >
                                  <div className="relative">
                                    <Printer className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
                                    <span className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                  </div>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    handlePrintCvBreakdown(cv, e);
                                  }}
                                  className="p-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                                  title="Print voucher breakdown sheet"
                                >
                                  <Printer className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                                </button>
                              )}

                              {/* Delete CV: HIDDEN/REMOVED if status is 'filed'! If filed, show locked indicator */}
                              {isAdminOrStaff && (
                                cv.status === 'filed' ? (
                                  <span
                                    className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-800/60 text-neutral-400 cursor-not-allowed inline-flex items-center justify-center"
                                    title="Check voucher is Sealed & Filed (Locked - cannot be deleted)"
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      setCvToDelete(cv);
                                    }}
                                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 transition-all cursor-pointer"
                                    title="Delete check voucher"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )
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

            {/* Pagination Controls */}
            {cvTotalPages > 1 && (
              <div className="p-4 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-600 dark:text-neutral-400">
                <span>
                  Showing {checkVouchers.length} of {cvTotalCount} check vouchers {currentTabConfig.id === 'summary' ? 'total' : `in ${currentTabConfig.label}`}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setCvPage(1);
                      loadCheckVouchers(1);
                    }}
                    disabled={cvPage <= 1}
                    className="px-2.5 py-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    «
                  </button>
                  <button
                    onClick={() => {
                      const p = Math.max(1, cvPage - 1);
                      setCvPage(p);
                      loadCheckVouchers(p);
                    }}
                    disabled={cvPage <= 1}
                    className="px-2.5 py-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    ‹
                  </button>
                  <span className="px-3 py-1 font-bold text-neutral-800 dark:text-neutral-200">
                    Page {cvPage} of {cvTotalPages}
                  </span>
                  <button
                    onClick={() => {
                      const p = Math.min(cvTotalPages, cvPage + 1);
                      setCvPage(p);
                      loadCheckVouchers(p);
                    }}
                    disabled={cvPage >= cvTotalPages}
                    className="px-2.5 py-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    ›
                  </button>
                  <button
                    onClick={() => {
                      setCvPage(cvTotalPages);
                      loadCheckVouchers(cvTotalPages);
                    }}
                    disabled={cvPage >= cvTotalPages}
                    className="px-2.5 py-1.5 rounded-lg border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    »
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

      {/* CREATE CHECK VOUCHER MODAL */}
      {isCreateCVOpen && mounted && createPortal(
        <div
          data-editing-session="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 sm:p-6 animate-modal-backdrop"
          onClick={e => {
            // Prevent accidental closure when clicking backdrop
            e.stopPropagation();
          }}
        >
          <div
            className="bg-surface-container-lowest dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl animate-modal-pop overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/60 p-5 sm:p-6 shrink-0 bg-surface-container-lowest dark:bg-neutral-900">
              <div>
                <h2 className="text-xl font-headline font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <Plus className="w-5 h-5 text-primary dark:text-secondary" />
                  Issue New Check Voucher
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Select a category and record an official cooperative disbursement check with balanced double-entry breakdown.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateCVOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCheckVoucher} className="flex flex-col flex-1 overflow-hidden">
              <div ref={createModalScrollRef} className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5 text-xs custom-scrollbar">
                {/* Top Row: Category, Voucher No, Date, Draw Bank */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Disbursement Category *
                    </label>
                    <AnimatedSelect
                      value={newCvCategory}
                      onChange={selected => {
                        setNewCvCategory(selected);
                        const matched = CATEGORY_TABS.find(t => t.defaultCategory === selected);
                        const isRepl = getReplenishmentType(selected);
                        if (newCvCheckedBy === 'MARILOU LARIOSA' || newCvCheckedBy === 'CHERELYN R. NOVELA' || !newCvCheckedBy.trim()) {
                          setNewCvCheckedBy(isRepl === 'stl' ? 'CHERELYN R. NOVELA' : 'MARILOU LARIOSA');
                        }
                        const isTrueRf = isTrueRevolvingFundVoucher(null, selected);
                        const isPettyCashCat = selected.toLowerCase().includes('petty');
                        if (isRepl === 'rf') {
                          if (isTrueRf) {
                            const defaultRfClass = REVOLVING_FUND_CLASSIFICATIONS[0].name;
                            const defaultRfAmt = String(REVOLVING_FUND_CLASSIFICATIONS[0].defaultAmount);
                            setNewCvRfClassification(defaultRfClass);
                            setNewCvFundAmount(defaultRfAmt);
                            if (!newCvParticulars || newCvParticulars.startsWith('Revolving Fund Replenishment')) {
                              setNewCvParticulars(`Revolving Fund Replenishment - ${REVOLVING_FUND_CLASSIFICATIONS[0].shortName}`);
                            }
                          } else {
                            setNewCvRfClassification('');
                            setNewCvFundAmount(isPettyCashCat ? '3000' : '');
                            if (newCvParticulars && newCvParticulars.startsWith('Revolving Fund Replenishment')) {
                              setNewCvParticulars('');
                            }
                          }
                          setNewCvRows(prev => {
                            // If rows already exist, update every credit row whose row above is a debit row
                            if (prev.length > 0 && prev.some(r => !checkIsCreditRow(r))) {
                              return prev.map((r, idx, arr) => {
                                if (!checkIsCreditRow(r)) return r;
                                if (idx > 0 && !checkIsCreditRow(arr[idx - 1])) {
                                  const cat = getCategoryForAccount(arr[idx - 1].description, accountCategoryMap);
                                  return {
                                    ...r,
                                    description: `Revolving Fund - ${cat}`
                                  };
                                }
                                return r;
                              });
                            }
                            const row0Id = `new-row-0-${Date.now()}`;
                            const initDebitDesc = 'Communication';
                            const initCat = getCategoryForAccount(initDebitDesc, accountCategoryMap);
                            return [
                              {
                                id: row0Id,
                                date: newCvDate || new Date().toISOString().split('T')[0],
                                voucher_no: '',
                                description: initDebitDesc,
                                debit: '',
                                credit: ''
                              },
                              {
                                id: `credit-${row0Id}`,
                                date: newCvDate || new Date().toISOString().split('T')[0],
                                voucher_no: '',
                                description: `Revolving Fund - ${initCat}`,
                                debit: '',
                                credit: '',
                                isAutoCredit: true,
                                pairedWithId: row0Id
                              }
                            ];
                          });
                        } else if (isRepl === 'stl') {
                          setNewCvFundAmount('');
                          const row0Id = `new-row-0-${Date.now()}`;
                          setNewCvRows([
                            {
                              id: row0Id,
                              date: newCvDate || new Date().toISOString().split('T')[0],
                              voucher_no: '',
                              description: 'Short Term Loan',
                              debit: '',
                              credit: ''
                            },
                            {
                              id: `credit-${row0Id}`,
                              date: newCvDate || new Date().toISOString().split('T')[0],
                              voucher_no: '',
                              description: 'Revolving Fund - STL',
                              debit: '',
                              credit: '',
                              isAutoCredit: true,
                              pairedWithId: row0Id
                            }
                          ]);
                        } else if (matched) {
                          setNewCvRows(prev => {
                            if (prev.length > 0 && (!prev[0].description || CATEGORY_TABS.some(t => t.label === prev[0].description || t.defaultCategory === prev[0].description))) {
                              return prev.map((r, i) => i === 0 ? { ...r, description: matched.label } : r);
                            }
                            return prev;
                          });
                        }
                      }}
                      options={CATEGORY_TABS.map(cat => ({
                        value: cat.defaultCategory,
                        label: cat.label,
                      }))}
                      buttonClassName="font-bold text-primary dark:text-secondary"
                      menuClassName="min-w-[220px]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase">
                        Voucher No. *
                      </label>
                      <button
                        type="button"
                        onClick={() => fetchNextVoucherNo(newCvDate)}
                        className="text-[10px] text-primary dark:text-secondary hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                        title="Sync with next sequence number"
                      >
                        <RefreshCw className={`w-2.5 h-2.5 ${isFetchingNextVoucherNo ? 'animate-spin' : ''}`} />
                        Sync Next No.
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={newCvVoucherNo}
                      onChange={e => setNewCvVoucherNo(e.target.value)}
                      placeholder="e.g. 26-391"
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-mono font-bold"
                    />
                    <p className="text-[10px] text-neutral-500 mt-1">
                      Sequential auto-numbering with database lock protection.
                    </p>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Voucher Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={newCvDate}
                      onChange={e => setNewCvDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Draw Bank
                    </label>
                    <AnimatedSelect
                      value={newCvBankName}
                      onChange={bName => {
                        setNewCvBankName(bName);
                        setNewCvRows(prev => {
                          const bankRowIdx = prev.findIndex(r => /cib\b|cash\s*in\s*bank/i.test(r.description || ''));
                          if (bankRowIdx >= 0) {
                            return prev.map((r, i) => i === bankRowIdx ? { ...r, description: `CIB - ${bName}` } : r);
                          }
                          return prev;
                        });
                      }}
                      options={DRAW_BANK_OPTIONS}
                      buttonClassName="font-bold"
                      align="right"
                    />
                  </div>
                </div>

                {/* Second Row: Payee, Check No, Date Released */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Paid To (Payee Name) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Individual member name, supplier, or cooperative entity"
                      value={newCvPayee}
                      onChange={e => setNewCvPayee(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-medium"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Check Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 000341829"
                      value={newCvCheckNo}
                      onChange={e => setNewCvCheckNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-mono font-bold"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Date Released
                    </label>
                    <input
                      type="date"
                      value={newCvReleasedDate}
                      onChange={e => setNewCvReleasedDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60"
                    />
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Describe transaction context, purpose of disbursement, or loan contract details..."
                    value={newCvParticulars}
                    onChange={e => setNewCvParticulars(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 resize-none"
                  />
                </div>

                {/* Revolving Fund Classification & Fund Amount */}
                {isTrueRevolvingFundVoucher(null, newCvCategory) ? (
                  <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Revolving Fund Classification
                      </span>
                      <button
                        type="button"
                        onClick={openRfVoucherPicker}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Load Open Revolving Vouchers</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-7">
                        <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                          Classification *
                        </label>
                        <AnimatedSelect
                          value={newCvRfClassification}
                          onChange={val => handleSelectRfClassification(val, false)}
                          options={REVOLVING_FUND_CLASSIFICATIONS.map(c => ({
                            value: c.name,
                            label: `${c.name} (₱${c.defaultAmount.toLocaleString()})`
                          }))}
                          buttonClassName="font-bold text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                          menuClassName="min-w-[280px]"
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                          Fund Amount (₱) *
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 font-bold text-sm">₱</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={newCvFundAmount}
                            onChange={e => setNewCvFundAmount(e.target.value)}
                            className="w-full pl-7 pr-3 py-2 rounded-xl bg-white dark:bg-neutral-800 border border-emerald-300 dark:border-emerald-800 font-mono font-bold text-neutral-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : !isExpenseOrMerchandise(newCvCategory) && (newCvCategory === 'STL' || (newCvCategory || '').toLowerCase().includes('stl') || (newCvCategory || '').toLowerCase().includes('petty')) ? (
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                      Fund Amount <span className="text-neutral-400 font-normal normal-case">(Total fund amount)</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 font-bold text-sm">₱</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={newCvFundAmount}
                        onChange={e => setNewCvFundAmount(e.target.value)}
                        className="w-full pl-7 pr-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-mono font-bold"
                      />
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-1">
                      Used to compute Fund Balance on the detailed check voucher.
                    </p>
                  </div>
                ) : null}

                {/* Line Items Rows (Balanced Double Entry) */}
                {(() => {
                  const replenishType = getReplenishmentType(newCvCategory);
                  const isReplenish = Boolean(replenishType);
                  let debitTotal = 0;
                  let creditTotal = 0;
                  newCvRows.forEach(r => {
                    debitTotal += parseFloat(r.debit || '0') || 0;
                    creditTotal += parseFloat(r.credit || '0') || 0;
                  });
                  const disbursedAmt = getNewCvDisbursedAmount();

                  return (
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-neutral-900 dark:text-white uppercase text-[11px] tracking-wider block">
                            {isReplenish ? 'Transaction Details' : 'Accounting Line Items & Breakdown'}
                          </span>
                          <span className="text-[10px] text-neutral-500">
                            {isReplenish
                              ? 'Selecting an expense account auto-generates the balancing credit row with matching fund category.'
                              : 'Specify debit and credit entries to match disbursed check amount.'}
                          </span>
                        </div>
                      </div>

                      <div className="border border-emerald-950/20 dark:border-emerald-800/40 rounded-2xl shadow-xs overflow-visible relative">
                        {isReplenish ? (
                          <>
                            {/* Top Banner matching Image 2 */}
                            <div className="bg-[#064e3b] text-white py-2 px-3 text-center font-bold text-xs uppercase tracking-wider rounded-t-2xl">
                              TRANSACTION DETAILS
                            </div>

                            {/* Table Column Header for Replenishment */}
                            <div className={`grid ${replenishType === 'rf' ? 'grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px]' : 'grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px]'} px-3 py-2 bg-[#ecfdf5] dark:bg-emerald-950/40 font-bold text-[10px] uppercase tracking-wider text-[#064e3b] dark:text-emerald-300 gap-2 border-b border-emerald-950/10 items-center`}>
                              <div className="text-center">#</div>
                              <div>Date</div>
                              <div>{getTransactionRefHeader(newCvCategory, newCvRfClassification)}</div>
                              <div>Book of Accounts</div>
                              {replenishType === 'rf' ? (
                                <>
                                  <div>Remarks</div>
                                  <div>Recipient / Supplier</div>
                                </>
                              ) : (
                                <div>{replenishType === 'stl' || (newCvRfClassification || '').toLowerCase().includes('honorarium') || (newCvRfClassification || '').toLowerCase().includes('wages') ? 'Recipient' : 'Remarks'}</div>
                              )}
                              <div className="text-center">Debit (₱)</div>
                              <div className="text-center">Credit (₱)</div>
                              <div className="text-center">Action</div>
                            </div>

                            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-surface-container-lowest overflow-visible">
                              {newCvRows.map((row, idx) => {
                                const isCreditRow = checkIsCreditRow(row);
                                const isHonWagesRow = (newCvRfClassification || '').toLowerCase().includes('honorarium') || (newCvRfClassification || '').toLowerCase().includes('wages');
                                const refPlaceholder = isHonWagesRow
                                  ? 'Cash Release Form No.'
                                  : replenishType === 'stl'
                                  ? 'LAF No.'
                                  : `${getTransactionRefHeader(newCvCategory, newCvRfClassification)}`;
                                return (
                                  <div
                                    key={row.id || idx}
                                    draggable
                                    onDragStart={() => { dragRowIdx.current = idx; }}
                                    onDragOver={e => handleRowDragOver(e, idx, false)}
                                    onDrop={() => {
                                      if (dragRowIdx.current !== null && dragOverRowIdx.current !== null) {
                                        reorderCvRows(dragRowIdx.current, dragOverRowIdx.current, false);
                                      }
                                      dragRowIdx.current = null;
                                      dragOverRowIdx.current = null;
                                    }}
                                    onDragEnd={() => { dragRowIdx.current = null; dragOverRowIdx.current = null; }}
                                    style={{ zIndex: newCvRows.length - idx + 10 }}
                                    className={`relative grid ${replenishType === 'rf' ? 'grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px]' : 'grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px]'} px-3 py-2 items-center gap-2 cursor-grab active:cursor-grabbing transition-colors select-none ${
                                      isCreditRow
                                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                                    }`}
                                  >
                                    <div className="text-center font-mono font-medium text-xs text-neutral-600 dark:text-neutral-400 flex items-center justify-center gap-0.5 cursor-grab" title="Drag to reorder row">
                                      <GripVertical className="w-3 h-3 text-neutral-400 shrink-0 opacity-60" />
                                      <span>{idx + 1}</span>
                                    </div>
                                    <div>
                                      <input
                                        type="date"
                                        value={row.date ? (row.date.includes('T') ? row.date.split('T')[0] : row.date) : ''}
                                        onChange={e => updateCvRowField(false, row.id!, 'date', e.target.value, replenishType)}
                                        className="w-full px-1.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-[11px] text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                        title="Transaction Date"
                                      />
                                    </div>
                                    <div>
                                      <input
                                        type="text"
                                        placeholder={refPlaceholder}
                                        value={row.voucher_no || ''}
                                        onChange={e => updateCvRowField(false, row.id!, 'voucher_no', e.target.value, replenishType)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-xs font-bold text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                      />
                                    </div>
                                    <div>
                                      {isCreditRow && replenishType === 'stl' ? (
                                        <ReplenishmentAccountDropdown
                                          value={row.description}
                                          onChange={val => updateCvRowField(false, row.id!, 'description', val, replenishType)}
                                          options={STL_CREDIT_ACCOUNT_OPTIONS}
                                          placeholder="Select Credit Account..."
                                        />
                                      ) : isCreditRow ? (
                                        <input
                                          type="text"
                                          value={row.description}
                                          onChange={e => updateCvRowField(false, row.id!, 'description', e.target.value, replenishType)}
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-bold text-emerald-900 dark:text-emerald-200 italic"
                                          placeholder="Credit Account (e.g. CIB-MBTC)"
                                        />
                                      ) : (
                                        <ReplenishmentAccountDropdown
                                          value={row.description}
                                          onChange={val => updateCvRowField(false, row.id!, 'description', val, replenishType)}
                                          options={customAccountOptions}
                                          excludeOptions={recipientOptions}
                                          categoryMap={accountCategoryMap}
                                          voucherCounts={effectiveVoucherCounts}
                                          disbursementCategory={newCvCategory}
                                          onAddAccount={handleAddCustomAccount}
                                          onDeleteAccount={handleDeleteCustomAccount}
                                          placeholder="Book of Accounts"
                                        />
                                      )}
                                    </div>
                                    {replenishType === 'rf' ? (
                                      <>
                                        <div>
                                          <input
                                            type="text"
                                            placeholder="Remarks..."
                                            value={row.remarks || ''}
                                            onChange={e => updateCvRowField(false, row.id!, 'remarks', e.target.value, replenishType)}
                                            className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                          />
                                        </div>
                                        <div>
                                          {isHonWagesRow && !isCreditRow ? (
                                            <ReplenishmentRecipientDropdown
                                              value={row.recipient || ''}
                                              onChange={val => updateCvRowField(false, row.id!, 'recipient', val, replenishType)}
                                              options={recipientOptions}
                                              onAddRecipient={handleAddCustomRecipient}
                                              placeholder="Recipient / Supplier..."
                                            />
                                          ) : (
                                            <input
                                              type="text"
                                              placeholder="Recipient / Supplier..."
                                              value={row.recipient || ''}
                                              onChange={e => updateCvRowField(false, row.id!, 'recipient', e.target.value, replenishType)}
                                              className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                            />
                                          )}
                                        </div>
                                      </>
                                    ) : (
                                      <div>
                                        {isHonWagesRow || replenishType === 'stl' ? (
                                          <ReplenishmentRecipientDropdown
                                            value={row.remarks || ''}
                                            onChange={val => updateCvRowField(false, row.id!, 'remarks', val, replenishType)}
                                            options={recipientOptions}
                                            onAddRecipient={handleAddCustomRecipient}
                                            placeholder="Recipient..."
                                          />
                                        ) : (
                                          <input
                                            type="text"
                                            placeholder={replenishType === 'stl' ? 'Borrower...' : 'Remarks...'}
                                            value={row.remarks || ''}
                                            onChange={e => updateCvRowField(false, row.id!, 'remarks', e.target.value, replenishType)}
                                            className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                          />
                                        )}
                                      </div>
                                    )}
                                    <div>
                                      {isCreditRow ? (
                                        <div className="text-center font-mono text-xs text-neutral-400 dark:text-neutral-500 py-1.5">—</div>
                                      ) : (
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="0.00"
                                          value={row.debit}
                                          onChange={e => updateCvRowField(false, row.id!, 'debit', e.target.value, replenishType)}
                                          className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-center text-xs font-bold text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                        />
                                      )}
                                    </div>
                                    <div>
                                      {isCreditRow ? (
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="0.00"
                                          value={row.credit}
                                          onChange={e => updateCvRowField(false, row.id!, 'credit', e.target.value, replenishType)}
                                          className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 font-mono text-center text-xs font-bold text-rose-600 dark:text-rose-400 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                        />
                                      ) : (
                                        <div className="text-center font-mono text-xs text-neutral-400 dark:text-neutral-500 py-1.5">—</div>
                                      )}
                                    </div>
                                    <div className="col-span-1 text-center">
                                      {(() => {
                                        const hasMultipleDebits = newCvRows.filter(r => !checkIsCreditRow(r)).length > 1;
                                        const hasMultipleCredits = newCvRows.filter(r => checkIsCreditRow(r)).length > 1;
                                        const canDelete = isCreditRow ? true : hasMultipleDebits;
                                        return canDelete ? (
                                          <button
                                            type="button"
                                            onClick={() => removeCvRow(false, row.id!)}
                                            className="text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                            title="Remove row"
                                          >
                                            <X className="w-3.5 h-3.5 mx-auto" />
                                          </button>
                                        ) : null;
                                      })()}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Table Total Footer matching Image 2 */}
                            <div className={`grid ${replenishType === 'rf' ? 'grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px]' : 'grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px]'} px-3 py-2 bg-[#ecfdf5] dark:bg-emerald-950/40 font-bold text-xs border-t border-emerald-950/10 items-center rounded-b-2xl`}>
                              <div className={`${replenishType === 'rf' ? 'col-span-6' : 'col-span-5'} text-right pr-4 font-bold uppercase tracking-wider text-xs text-emerald-950 dark:text-emerald-200`}>
                                TOTAL:
                              </div>
                              <div className="text-center font-mono font-bold text-neutral-900 dark:text-white">
                                ₱{debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </div>
                              <div className="text-center font-mono font-bold text-rose-600 dark:text-rose-400">
                                ₱{creditTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </div>
                              <div></div>
                            </div>
                          </>
                        ) : (
                          <>
                            {/* Standard Column Header */}
                            <div className="grid grid-cols-[32px_115px_1.4fr_1.1fr_95px_95px_32px] px-3 py-2 bg-[#ecfdf5] dark:bg-emerald-950/40 font-bold text-[10px] uppercase tracking-wider text-[#064e3b] dark:text-emerald-300 items-center gap-2 border-b border-emerald-950/10">
                              <div className="text-center font-bold">#</div>
                              <div>Date</div>
                              <div>Book of Account / Item Description</div>
                              <div>Remarks</div>
                              <div className="text-center">Debit (₱)</div>
                              <div className="text-center">Credit (₱)</div>
                              <div className="text-center">Action</div>
                            </div>

                            <div className="divide-y divide-outline-variant/20 bg-white dark:bg-surface-container-lowest">
                              {newCvRows.map((row, idx) => (
                                <div
                                  key={row.id || idx}
                                  draggable
                                  onDragStart={() => { dragRowIdx.current = idx; }}
                                  onDragOver={e => handleRowDragOver(e, idx, false)}
                                  onDrop={() => {
                                    if (dragRowIdx.current !== null && dragOverRowIdx.current !== null) {
                                      reorderCvRows(dragRowIdx.current, dragOverRowIdx.current, false);
                                    }
                                    dragRowIdx.current = null;
                                    dragOverRowIdx.current = null;
                                  }}
                                  onDragEnd={() => { dragRowIdx.current = null; dragOverRowIdx.current = null; }}
                                  className={`grid grid-cols-[32px_115px_1.4fr_1.1fr_95px_95px_32px] px-3 py-2 items-center gap-2 cursor-grab active:cursor-grabbing select-none transition-colors ${
                                    row.is_credit || checkIsCreditRow(row)
                                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                                  }`}
                                >
                                  <div className="text-center font-mono font-medium text-xs text-neutral-500 flex items-center justify-center gap-0.5 cursor-grab" title="Drag to reorder row">
                                    <GripVertical className="w-3 h-3 text-neutral-400 shrink-0 opacity-60" />
                                    <span>{idx + 1}</span>
                                  </div>
                                  <div>
                                    <input
                                      type="date"
                                      value={row.date ? (row.date.includes('T') ? row.date.split('T')[0] : row.date) : ''}
                                      onChange={e => updateCvRowField(false, row.id!, 'date', e.target.value, null)}
                                      className="w-full px-1.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-[11px] text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                      title="Transaction Date"
                                    />
                                  </div>
                                  <div>
                                    <ReplenishmentAccountDropdown
                                      value={row.description}
                                      onChange={val => updateCvRowField(false, row.id!, 'description', val, null)}
                                      options={customAccountOptions}
                                      categoryMap={accountCategoryMap}
                                      voucherCounts={effectiveVoucherCounts}
                                      disbursementCategory={newCvCategory}
                                      onAddAccount={handleAddCustomAccount}
                                      onDeleteAccount={handleDeleteCustomAccount}
                                      placeholder={row.is_credit || checkIsCreditRow(row) ? 'Credit Account / Deduction (e.g. Common Share)' : 'Book of Account / Item Description'}
                                    />
                                  </div>
                                  <div>
                                    <input
                                      type="text"
                                      placeholder="Remarks..."
                                      value={row.remarks || ''}
                                      onChange={e => updateCvRowField(false, row.id!, 'remarks', e.target.value, null)}
                                      className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs"
                                    />
                                  </div>
                                  <div>
                                    <input
                                      type="number"
                                      step="0.01"
                                      placeholder="Debit"
                                      value={row.debit}
                                      onChange={e => updateCvRowField(false, row.id!, 'debit', e.target.value, null)}
                                      className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-right text-xs"
                                    />
                                  </div>
                                  <div>
                                    <input
                                      type="number"
                                      step="0.01"
                                      placeholder="Credit"
                                      value={row.credit}
                                      onChange={e => updateCvRowField(false, row.id!, 'credit', e.target.value, null)}
                                      className={`w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-right text-xs ${
                                        row.is_credit || checkIsCreditRow(row) || (row.credit !== '' && row.credit !== null && Number(row.credit) > 0)
                                          ? 'font-bold text-rose-600 dark:text-rose-400 border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30'
                                          : ''
                                      }`}
                                    />
                                  </div>
                                  <div className="text-center">
                                    {newCvRows.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => removeCvRow(false, row.id!)}
                                        className="text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer"
                                        title="Remove row"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </div>

                      {/* Action Buttons Row below table box - enabled for all categories */}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {deletedRowsStack.some(item => !item.isEdit) && (
                          <button
                            type="button"
                            onClick={() => handleUndoDeleteRow(false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 dark:bg-amber-400/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                            title="Undo last deleted line item"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Undo Delete</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => addCvRow(false, replenishType, false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 dark:bg-secondary/10 text-primary dark:text-secondary hover:bg-primary/20 dark:hover:bg-secondary/20 text-xs font-bold transition-all cursor-pointer"
                          title="Add an expense debit line item"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Debit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => addCvRow(false, replenishType, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/10 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20 dark:hover:bg-emerald-400/20 text-xs font-bold transition-all cursor-pointer"
                          title="Add a credit / replenishment line item"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Credit</span>
                        </button>
                      </div>

                      {/* Calculated summary row */}
                      <div className="p-3.5 rounded-2xl bg-surface-container-low dark:bg-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border border-outline-variant/40">
                        <div className="flex items-center gap-4 flex-wrap">
                          <span className="font-bold text-neutral-600 dark:text-neutral-300">
                            Total Debit: <span className="font-mono text-neutral-900 dark:text-neutral-100 font-extrabold">₱{debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </span>
                          <span className="font-bold text-neutral-600 dark:text-neutral-300">
                            Total Credit: <span className="font-mono text-neutral-900 dark:text-neutral-100 font-extrabold">₱{creditTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </span>
                          {Math.abs(debitTotal - creditTotal) < 0.01 && debitTotal > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                              <Check className="w-3 h-3" /> Balanced
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                            Disbursed Amount
                          </span>
                          <span className="font-mono font-extrabold text-sm text-emerald-700 dark:text-emerald-300">
                            ₱{disbursedAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Signatories Section */}
                {(() => {
                  const isReplenish = Boolean(getReplenishmentType(newCvCategory)) && !isExpenseOrMerchandise(newCvCategory);
                  return (
                    <div className="space-y-4 pt-2 border-t border-outline-variant/60">
                      {/* Summary Check Voucher Signatories */}
                      <div className="p-3.5 rounded-2xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                            Summary Voucher Signatories
                          </span>
                          <span className="text-[9px] font-semibold text-neutral-400">Used for Summary Check Voucher printouts</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">Prepared By</label>
                            <input
                              type="text"
                              value={newCvPreparedBy}
                              onChange={e => setNewCvPreparedBy(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 text-xs font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">Checked By</label>
                            <input
                              type="text"
                              value={newCvCheckedBy}
                              onChange={e => setNewCvCheckedBy(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 text-xs font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">
                              {isReplenish ? 'Approved By (Summary)' : 'Approved By'}
                            </label>
                            <input
                              type="text"
                              value={newCvApprovedBy}
                              onChange={e => setNewCvApprovedBy(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 text-xs font-semibold"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Detailed Check Voucher Signatories */}
                      {isReplenish && (
                        <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-500/30 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              Detailed Check Voucher Signatories (Replenishment / Liquidation)
                            </span>
                            <span className="text-[9px] font-semibold text-emerald-700/80 dark:text-emerald-400/80">Used on Detailed Check Voucher page</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                              <div>
                                <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 uppercase block mb-1">Liquidated By (Name)</label>
                                <input
                                  type="text"
                                  value={newCvLiquidatedBy}
                                  onChange={e => setNewCvLiquidatedBy(e.target.value)}
                                  placeholder="Full Name (e.g. MICHELLE M. PABLE)"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-white dark:bg-neutral-800 text-xs font-semibold uppercase"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 uppercase block mb-1">Position / Title</label>
                                <input
                                  type="text"
                                  value={newCvLiquidatedByTitle}
                                  onChange={e => setNewCvLiquidatedByTitle(e.target.value)}
                                  placeholder="Position (e.g. Manager)"
                                  className="w-full px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-white dark:bg-neutral-800 text-xs font-semibold"
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div>
                                <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 uppercase block mb-1">Approved By (Name)</label>
                                <input
                                  type="text"
                                  value={newCvDetailedApprovedBy}
                                  onChange={e => setNewCvDetailedApprovedBy(e.target.value)}
                                  placeholder="Full Name (e.g. CANDILARIO N. TATOY)"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-white dark:bg-neutral-800 text-xs font-semibold uppercase"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 uppercase block mb-1">Position / Title</label>
                                <input
                                  type="text"
                                  value={newCvDetailedApprovedByTitle}
                                  onChange={e => setNewCvDetailedApprovedByTitle(e.target.value)}
                                  placeholder="Position (e.g. Chairman)"
                                  className="w-full px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-white dark:bg-neutral-800 text-xs font-semibold"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 p-4 sm:p-5 border-t border-outline-variant/60 shrink-0 bg-surface-container-lowest dark:bg-neutral-900">
                <button
                  type="button"
                  onClick={() => setIsCreateCVOpen(false)}
                  className="px-5 py-2.5 rounded-full border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingNewCv}
                  className="px-6 py-2.5 rounded-full bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSavingNewCv ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Create Voucher</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* VIEW CHECK VOUCHER MODAL */}
      {selectedCvForModal && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop"
          onClick={() => setSelectedCvForModal(null)}
        >
          <div
            className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-3xl shadow-2xl relative animate-modal-pop overflow-hidden max-h-[90vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/30 flex items-center justify-between bg-neutral-50/50 dark:bg-neutral-900/40 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-headline font-bold text-base text-on-surface dark:text-white">
                      Check Voucher
                    </h3>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-bold border border-emerald-300 dark:border-emerald-800/60">
                      CV #{selectedCvForModal.voucher_no}
                    </span>
                    {selectedCvForModal.loan_id && (
                      <Link
                        href={`/dashboard/loans?search=${selectedCvForModal.voucher_no}`}
                        className="inline-flex items-center gap-1 font-sans text-xs px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-bold border border-blue-300 dark:border-blue-800/60 hover:underline"
                        title="View Loan in Loan Tracker"
                        onClick={e => e.stopPropagation()}
                      >
                        <ExternalLink className="w-3 h-3" />
                        Loan #{selectedCvForModal.voucher_no}
                      </Link>
                    )}
                    {renderStatusBadge(selectedCvForModal.status, selectedCvForModal)}
                  </div>
                  <p className="text-xs text-neutral-500">
                    Accounting line items &amp; deduction details
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {fromReport && (
                  <button
                    type="button"
                    onClick={handleBackToReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-700 shadow-2xs transition-all cursor-pointer"
                    title={`Return directly to ${reportTabName} modal`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Back to</span>
                    <span className="max-w-[200px] truncate">{returnAccount || returnRecipient || reportTabName}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedCvForModal(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar flex-1">
              {/* Voucher Meta Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Voucher Date</span>
                  <span className="text-sm font-bold text-on-surface dark:text-white truncate block mt-0.5">
                    {selectedCvForModal.voucher_date ? new Date(selectedCvForModal.voucher_date).toLocaleDateString() : '—'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Disbursement Category</span>
                  <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300 truncate block mt-0.5">
                    {formatCategoryLabel(selectedCvForModal.folder_name, selectedCvForModal)}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Payee</span>
                  <span className="text-sm font-bold text-on-surface dark:text-white truncate block mt-0.5" title={selectedCvForModal.payee || '—'}>
                    {selectedCvForModal.payee || '—'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Bank</span>
                  <span className="text-sm font-bold text-on-surface dark:text-white truncate block mt-0.5">
                    {selectedCvForModal.bank_name || selectedCvForModal.bank || '—'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Check No.</span>
                  <span className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400 truncate block mt-0.5">
                    {selectedCvForModal.check_no || '—'}
                  </span>
                </div>

                {/* Fund Amount Card */}
                {!isExpenseOrMerchandise(selectedCvForModal.folder_name) && (Number(selectedCvForModal.fund_amount) > 0 || isTrueRevolvingFundVoucher(selectedCvForModal) || (selectedCvForModal.folder_name || '').toLowerCase().includes('petty')) && (
                  <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40">
                    <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Fund Amount</span>
                    <span className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400 truncate block mt-0.5">
                      ₱{parseFloat(String(selectedCvForModal.fund_amount || ((selectedCvForModal.folder_name || '').toLowerCase().includes('petty') ? '3000' : '0'))).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {/* Date Sealed & Disbursed Card */}
                {(selectedCvForModal.status === 'filed' || selectedCvForModal.date_released || isStlOrRfTabOrVoucher(selectedCvForModal)) && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-500/40 flex flex-col justify-between group relative">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block">
                        Date Disbursed
                      </span>
                      {isAdminOrStaff && (
                        <button
                          type="button"
                          onClick={e => handleOpenEditDisbursedDate(selectedCvForModal, e)}
                          className="p-1 rounded-md text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200/50 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                          title="Edit Date Disbursed"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="text-sm font-bold text-emerald-900 dark:text-emerald-100 truncate block mt-0.5 font-mono">
                      {selectedCvForModal.date_released
                        ? new Date(selectedCvForModal.date_released).toLocaleDateString()
                        : '—'}
                    </span>
                  </div>
                )}
              </div>

              {/* Description */}
              {(selectedCvForModal.particulars || selectedCvForModal.payee) && (
                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/40 border border-outline-variant/30 text-xs">
                  <span className="font-bold text-neutral-500 block mb-0.5">Description:</span>
                  <p className="text-neutral-700 dark:text-neutral-300 italic">
                    {formatVoucherDescription(selectedCvForModal.particulars, selectedCvForModal.payee)}
                  </p>
                </div>
              )}


              {/* Transaction Details Table */}
              {(() => {
                const isReplenish = isStlOrRfTabOrVoucher(selectedCvForModal);
                const summaryData = getSummaryCvRows(selectedCvForModal);
                const detailedData = getBalancedCvRows(selectedCvForModal);
                const activeData = isReplenish ? summaryData : detailedData;
                const { rows, debitTotal, creditTotal } = activeData;
                const cibRow = rows.find(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
                const isRfReplenish = getReplenishmentType(selectedCvForModal.folder_name, selectedCvForModal) === 'rf';
                const actualDisbursedAmount = (isRfReplenish && debitTotal > 0)
                  ? debitTotal
                  : (cibRow && cibRow.credit !== null && cibRow.credit !== undefined && Number(cibRow.credit) > 0)
                    ? Number(cibRow.credit)
                    : (isReplenish ? (getCvDisbursedAmount(selectedCvForModal) || summaryData.debitTotal || debitTotal) : getCvDisbursedAmount(selectedCvForModal));

                return (
                  <div className="space-y-3">
                    {isReplenish ? (
                      /* Replenishment Summary Breakdown Table */
                      <div className="border border-emerald-300 dark:border-emerald-700/60 rounded-2xl overflow-hidden text-[10px] shadow-2xs">
                        <div className="bg-[#064e3b] text-white px-4 py-2 text-center">
                          <span className="font-extrabold uppercase text-[10px] tracking-wider text-white">
                            TRANSACTION DETAILS
                          </span>
                        </div>
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-[#ecfdf5] dark:bg-emerald-950/40 text-[#064e3b] dark:text-emerald-300 font-extrabold uppercase text-[9px] border-b border-emerald-200 dark:border-emerald-800">
                            <tr>
                              <th className="p-2.5 w-12 text-center border-r border-emerald-200 dark:border-emerald-800">#</th>
                              <th className="p-2.5 border-r border-emerald-200 dark:border-emerald-800">BOOK OF ACCOUNTS</th>
                              <th className="p-2.5 w-36 text-right border-r border-emerald-200 dark:border-emerald-800">DEBIT (₱)</th>
                              <th className="p-2.5 w-36 text-right">CREDIT (₱)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {summaryData.rows.map((item, idx) => (
                              <tr key={idx} className="border-b border-neutral-200 dark:border-neutral-800 hover:bg-emerald-50/30">
                                <td className="p-2.5 text-center font-mono font-medium text-neutral-600 dark:text-neutral-400 border-r border-neutral-200 dark:border-neutral-800">
                                  {idx + 1}
                                </td>
                                <td className="p-2.5 border-r border-neutral-200 dark:border-neutral-800 font-bold text-neutral-900 dark:text-white">
                                  {item.description}
                                </td>
                                <td className="p-2.5 text-right font-mono font-bold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800">
                                  {item.debit !== null ? item.debit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : <span className="text-neutral-400 font-bold">–</span>}
                                </td>
                                <td className="p-2.5 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                                  {item.credit !== null ? item.credit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : <span className="text-rose-500 font-bold">–</span>}
                                </td>
                              </tr>
                            ))}
                            <tr className="bg-[#ecfdf5] dark:bg-emerald-950/40 font-bold border-t border-emerald-300 dark:border-emerald-700 text-[10px]">
                              <td colSpan={2} className="p-2.5 text-right uppercase tracking-wider text-neutral-900 dark:text-white font-extrabold">TOTAL:</td>
                              <td className="p-2.5 text-right font-mono font-extrabold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800">
                                ₱{summaryData.debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-2.5 text-right font-mono font-extrabold text-rose-600 dark:text-rose-400">
                                ₱{summaryData.creditTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      /* Standard Loan Disbursement Table */
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h5 className="text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                            TRANSACTION DETAILS
                          </h5>
                        </div>
                        <div className="border border-emerald-200 dark:border-emerald-800/60 rounded-2xl overflow-hidden shadow-2xs">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-[#ecfdf5] dark:bg-emerald-950/40 text-[#064e3b] dark:text-emerald-300 font-bold uppercase text-[10px] tracking-wider border-b border-emerald-200 dark:border-emerald-800/60">
                                <th className="px-4 py-2.5 text-left w-12 font-bold">#</th>
                                <th className="px-4 py-2.5 text-left font-bold">Book of Accounts</th>
                                <th className="px-4 py-2.5 text-right w-36 font-bold">Debit</th>
                                <th className="px-4 py-2.5 text-right w-36 font-bold">Credit</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/20 bg-white dark:bg-surface-container-lowest">
                              {rows.map((item, idx) => (
                                <tr key={idx} className="hover:bg-emerald-50/20 dark:hover:bg-neutral-800/40 transition-colors">
                                  <td className="px-4 py-2.5 text-neutral-400 font-mono">{idx + 1}</td>
                                  <td className="px-4 py-2.5 font-medium text-on-surface dark:text-white">
                                    {item.description}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono font-bold whitespace-nowrap text-neutral-900 dark:text-neutral-100">
                                    {item.debit !== null ? `₱${item.debit.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono font-bold whitespace-nowrap text-rose-600 dark:text-rose-400">
                                    {item.credit !== null ? `₱${item.credit.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : <span className="text-rose-500 font-bold">—</span>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot className="font-bold bg-[#ecfdf5]/60 dark:bg-emerald-950/30 border-t border-emerald-200 dark:border-emerald-800/60 text-xs">
                              <tr>
                                <td colSpan={2} className="px-4 py-2.5 font-bold text-right uppercase tracking-wide text-neutral-700 dark:text-neutral-200">TOTAL:</td>
                                <td className="px-4 py-2.5 text-right font-mono font-bold text-neutral-900 dark:text-white">
                                  {debitTotal > 0 ? `₱${debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                                  {creditTotal > 0 ? `₱${creditTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Disbursed Amount Box below table */}
                    <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block mb-1">
                          DISBURSED AMOUNT:
                        </span>
                        <p className="text-xs font-bold text-neutral-800 dark:text-neutral-100 uppercase tracking-wide leading-relaxed">
                          {formatDisbursedInWords(actualDisbursedAmount)}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="font-mono font-extrabold text-base text-emerald-700 dark:text-emerald-300">
                          ₱{actualDisbursedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>


                    {/* Signatures Block matching physical document */}
                    <div className="pt-4 border-t border-outline-variant/30 space-y-4">
                      {/* Row 1: Prepared By, Checked By, Approved By */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider block">PREPARED BY:</span>
                          <div className="h-4"></div>
                          <p className="text-[10.5px] font-bold text-on-surface dark:text-white mb-1 uppercase tracking-wide">
                            {formatSignatoryName(selectedCvForModal.signatories?.prepared_by, 'CHINNETTE A. LAMOSTE')}
                          </p>
                          <div className="border-b border-neutral-300 dark:border-neutral-700"></div>
                        </div>
                        <div>
                          <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider block">CHECKED BY:</span>
                          <div className="h-4"></div>
                          <p className="text-[10.5px] font-bold text-on-surface dark:text-white mb-1 uppercase tracking-wide">
                            {selectedCvForModal.signatories?.checked_by || (getReplenishmentType(selectedCvForModal.folder_name, selectedCvForModal) === 'stl' ? 'CHERELYN R. NOVELA' : 'MARILOU LARIOSA')}
                          </p>
                          <div className="border-b border-neutral-300 dark:border-neutral-700"></div>
                        </div>
                        <div>
                          <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider block">APPROVED BY:</span>
                          <div className="h-4"></div>
                          <p className="text-[10.5px] font-bold text-on-surface dark:text-white mb-1 uppercase tracking-wide">
                            {selectedCvForModal.signatories?.approved_by || 'MICHELLE M. PABLE'}
                          </p>
                          <div className="border-b border-neutral-300 dark:border-neutral-700"></div>
                        </div>
                      </div>

                      {/* Row 2: Received By, Date */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                        <div>
                          <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider block">RECEIVED BY:</span>
                          <div className="h-4"></div>
                          <p className="text-[10.5px] font-bold text-on-surface dark:text-white mb-1 uppercase tracking-wide min-h-[16px]">
                            &nbsp;
                          </p>
                          <div className="border-b border-neutral-300 dark:border-neutral-700"></div>
                          <span className="text-[8px] text-neutral-400 block mt-0.5">Signature over Printed Name</span>
                        </div>
                        <div>
                          <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider block">DATE:</span>
                          <div className="h-4"></div>
                          <p className="text-[10.5px] font-bold text-on-surface dark:text-white mb-1 uppercase tracking-wide min-h-[16px]">
                            &nbsp;
                          </p>
                          <div className="border-b border-neutral-300 dark:border-neutral-700"></div>
                        </div>
                        <div>{/* Spacer */}</div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-outline-variant/30 flex items-center justify-between bg-neutral-50/50 dark:bg-neutral-900/40 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedCvForModal(null)}
                className="px-5 py-2 text-xs font-semibold rounded-full border border-outline-variant text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                Close
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Staff / Admin: Approve for Release when 'on process' */}
                {selectedCvForModal.status === 'on process' && isAdminOrStaff && (
                  <button
                    type="button"
                    disabled={isApprovingCv}
                    onClick={() => handleApproveForRelease(selectedCvForModal)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isApprovingCv ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{isApprovingCv ? 'Approving...' : 'Approve for Release'}</span>
                  </button>
                )}

                {/* If on process: allow staff/admin to Revert to Edit */}
                {selectedCvForModal.status === 'on process' && isAdminOrStaff && (
                  <button
                    type="button"
                    onClick={() => handleRevertToEdit(selectedCvForModal)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold text-xs transition-all cursor-pointer"
                    title="Revert back to Edit status if printing was cancelled or details need changes"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Revert to Edit</span>
                  </button>
                )}

                {/* Admin ONLY: Release & File (Seal & Disburse) when 'for release' */}
                {selectedCvForModal.status === 'for release' && isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleFileAndLockCv(selectedCvForModal)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold text-xs transition-all cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Seal &amp; Disburse</span>
                  </button>
                )}

                {/* Admin ONLY: Override & Edit for Filed Vouchers */}
                {selectedCvForModal.status === 'filed' && isAdmin && (
                  <button
                    type="button"
                    onClick={() => startEditingCv(selectedCvForModal, modalCvViewMode)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold text-xs transition-all cursor-pointer shadow-xs active:scale-95"
                    title="Override lock and edit this filed check voucher"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Override &amp; Edit</span>
                  </button>
                )}

                {/* Edit Voucher for vouchers in 'edit' status */}
                {isAdminOrStaff && (!selectedCvForModal.status || selectedCvForModal.status.toLowerCase() === 'edit') && (
                  <button
                    type="button"
                    onClick={() => startEditingCv(selectedCvForModal, modalCvViewMode)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold text-xs transition-all cursor-pointer shadow-xs active:scale-95"
                    title="Edit check voucher line items and details"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Voucher</span>
                  </button>
                )}

                {/* Admin ONLY: Edit Disbursed Date button for Filed Vouchers */}
                {selectedCvForModal.status === 'filed' && isAdmin && (
                  <button
                    type="button"
                    onClick={e => handleOpenEditDisbursedDate(selectedCvForModal, e)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 font-bold text-xs transition-all cursor-pointer shadow-xs active:scale-95"
                    title="Edit date when voucher was sealed and disbursed"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Edit Date Disbursed</span>
                  </button>
                )}

                {/* Advance to On Process if currently 'edit' */}
                {isAdminOrStaff && (!selectedCvForModal.status || selectedCvForModal.status.toLowerCase() === 'edit') && (
                  <button
                    type="button"
                    onClick={() => handleMarkOnProcess(selectedCvForModal)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-bold text-xs transition-all cursor-pointer"
                    title="Advance voucher status to On Process"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Mark On Process</span>
                  </button>
                )}


                {isStlOrRfTabOrVoucher(selectedCvForModal) ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handlePrintCvBreakdown(selectedCvForModal)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full border border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-all active:scale-95 cursor-pointer"
                      title="Print only the single check voucher sheet"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Voucher Only</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openUnifiedPrintModalForCv(selectedCvForModal, modalCvViewMode)}
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                      title="Print Check Voucher with integrated itemized expense breakdown"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Check Voucher (Full Schedule)</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePrintCvBreakdown(selectedCvForModal)}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Breakdown</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* EDIT CHECK VOUCHER MODAL */}
      {isEditingCvModal && mounted && createPortal(
        <div
          data-editing-session="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 sm:p-6 animate-modal-backdrop"
          onClick={e => {
            // Prevent accidental closure when clicking backdrop during voucher edits
            e.stopPropagation();
          }}
        >
          <div
            className="bg-surface-container-lowest dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl animate-modal-pop overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/60 p-5 sm:p-6 shrink-0 bg-surface-container-lowest dark:bg-neutral-900">
              <div>
                <h2 className="text-xl font-headline font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-primary dark:text-secondary" />
                  Modify Check Voucher #{editCvFormData.voucher_no}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Update disbursement details, line items, and signatories.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseEditCvModal}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div ref={editModalScrollRef} className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5 text-xs custom-scrollbar">
              {/* Override Banner when editing a filed check voucher */}
              {editCvFormData.status === 'filed' && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
                      <Unlock className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-xs block">Override Mode (Filed Voucher)</span>
                      <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                        You are modifying a sealed &amp; filed check voucher. Any changes to amounts, description, dates, or line items will be updated.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Status:</span>
                    <select
                      value={editCvFormData.status}
                      onChange={e => setEditCvFormData(prev => ({ ...prev, status: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-xl border border-amber-500/40 bg-white dark:bg-neutral-800 text-xs font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
                    >
                      <option value="filed">Keep as Filed (Locked)</option>
                      <option value="edit">Revert to Edit</option>
                      <option value="for release">Revert to For Release</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Voucher No.
                  </label>
                  <input
                    type="text"
                    value={editCvFormData.voucher_no}
                    onChange={e => setEditCvFormData({ ...editCvFormData, voucher_no: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Voucher Date
                  </label>
                  <input
                    type="date"
                    value={editCvFormData.voucher_date}
                    onChange={e => setEditCvFormData({ ...editCvFormData, voucher_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Check No.
                  </label>
                  <input
                    type="text"
                    value={editCvFormData.check_no}
                    onChange={e => setEditCvFormData({ ...editCvFormData, check_no: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Bank
                  </label>
                  <AnimatedSelect
                    value={editCvFormData.bank}
                    onChange={val => {
                      setEditCvFormData(prev => ({ ...prev, bank: val }));
                      const replenishType = getReplenishmentType(editCvFormData.folder_name, selectedCvForModal);
                      if (replenishType) {
                        const cibName = formatCibAccountName(val);
                        setEditCvRows(rows =>
                          rows.map(r =>
                            (/cib\b|cash\s*in\s*bank/i.test(r.description || '') || (!r.description && r.isAutoCredit))
                              ? { ...r, description: cibName }
                              : r
                          )
                        );
                      }
                    }}
                    options={
                      DRAW_BANK_OPTIONS.some(o => o.value === editCvFormData.bank)
                        ? DRAW_BANK_OPTIONS
                        : editCvFormData.bank
                        ? [...DRAW_BANK_OPTIONS, { value: editCvFormData.bank, label: `${editCvFormData.bank} (Current)` }]
                        : DRAW_BANK_OPTIONS
                    }
                    buttonClassName="font-medium"
                    align="right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Payee Name
                  </label>
                  <input
                    type="text"
                    value={editCvFormData.payee}
                    onChange={e => setEditCvFormData({ ...editCvFormData, payee: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Disbursement Category
                  </label>
                  <AnimatedSelect
                    value={editCvFormData.folder_name}
                    onChange={val => {
                      const isRf = getReplenishmentType(val) === 'rf';
                      const isTrueRf = isTrueRevolvingFundVoucher(null, val);
                      const isPettyCashCat = val.toLowerCase().includes('petty');
                      const defaultRf = REVOLVING_FUND_CLASSIFICATIONS[0];
                      setEditCvFormData(prev => ({
                        ...prev,
                        folder_name: val,
                        ...(isTrueRf && !prev.fund_amount ? {
                          fund_amount: String(defaultRf.defaultAmount),
                          rf_classification: defaultRf.name
                        } : !isTrueRf ? {
                          rf_classification: '',
                          fund_amount: isPettyCashCat && !prev.fund_amount ? '3000' : prev.fund_amount
                        } : {})
                      }));
                      if (isRf) {
                        setEditCvRows(prev => {
                          return prev.map((r, idx, arr) => {
                            if (!checkIsCreditRow(r)) return r;
                            if (idx > 0 && !checkIsCreditRow(arr[idx - 1])) {
                              const cat = getCategoryForAccount(arr[idx - 1].description, accountCategoryMap);
                              return {
                                ...r,
                                description: `Revolving Fund - ${cat}`
                              };
                            }
                            return r;
                          });
                        });
                      }
                    }}
                    options={[
                      ...DISBURSEMENT_CATEGORY_OPTIONS,
                      ...(editCvFormData.folder_name && !DISBURSEMENT_CATEGORY_OPTIONS.some(t => t.value.toLowerCase() === editCvFormData.folder_name.toLowerCase())
                        ? [{ value: editCvFormData.folder_name, label: editCvFormData.folder_name }]
                        : [])
                    ]}
                    buttonClassName="font-medium"
                    menuClassName="min-w-[220px]"
                    align="right"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1 flex items-center justify-between">
                    <span>Date Disbursed</span>
                    {editCvFormData.date_released && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold lowercase tracking-normal">sealed/disbursed</span>
                    )}
                  </label>
                  <input
                    type="date"
                    disabled={!isAdmin}
                    title={!isAdmin ? 'Only administrators can edit the disbursed date' : undefined}
                    value={editCvFormData.date_released}
                    onChange={e => setEditCvFormData({ ...editCvFormData, date_released: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 ${!isAdmin ? 'opacity-60 cursor-not-allowed' : ''}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1 flex items-center justify-between">
                    <span>Date Encashed / Cleared</span>
                    <span className="text-[10px] text-neutral-400 font-normal lowercase tracking-normal">optional</span>
                  </label>
                  <input
                    type="date"
                    value={editCvFormData.date_encashed}
                    onChange={e => setEditCvFormData({ ...editCvFormData, date_encashed: e.target.value })}
                    title="Actual date the cheque was claimed and encashed at the bank (used by General Ledger)"
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editCvFormData.particulars}
                  onChange={e => setEditCvFormData({ ...editCvFormData, particulars: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 resize-none"
                />
              </div>

              {/* Revolving Fund Classification & Fund Amount (Edit Mode) */}
              {isTrueRevolvingFundVoucher(selectedCvForModal, editCvFormData.folder_name) ? (
                <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Revolving Fund Classification
                    </span>
                    <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 font-medium">
                      Selecting classification updates fund amount and balances credit accounts.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                        Classification *
                      </label>
                      <AnimatedSelect
                        value={editCvFormData.rf_classification || REVOLVING_FUND_CLASSIFICATIONS[0].name}
                        onChange={val => handleSelectRfClassification(val, true)}
                        options={REVOLVING_FUND_CLASSIFICATIONS.map(c => ({
                          value: c.name,
                          label: `${c.name} (₱${c.defaultAmount.toLocaleString()})`
                        }))}
                        buttonClassName="font-bold text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                        menuClassName="min-w-[280px]"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                        Fund Amount (₱) *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 font-bold text-sm">₱</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={editCvFormData.fund_amount}
                          onChange={e => setEditCvFormData({ ...editCvFormData, fund_amount: e.target.value })}
                          className="w-full pl-7 pr-3 py-2 rounded-xl bg-white dark:bg-neutral-800 border border-emerald-300 dark:border-emerald-800 font-mono font-bold text-neutral-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : !isExpenseOrMerchandise(editCvFormData.folder_name) && (getReplenishmentType(editCvFormData.folder_name, selectedCvForModal) === 'rf' || getReplenishmentType(editCvFormData.folder_name, selectedCvForModal) === 'stl') ? (
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1">
                    Fund Amount (₱) <span className="text-neutral-400 font-normal normal-case">(Optional / Total fund amount)</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 font-bold text-sm">₱</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={editCvFormData.fund_amount}
                      onChange={e => setEditCvFormData({ ...editCvFormData, fund_amount: e.target.value })}
                      className="w-full pl-7 pr-3 py-2 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-mono font-bold"
                    />
                  </div>
                </div>
              ) : null}

              {/* Rows */}
              {(() => {
                const replenishType = getReplenishmentType(editCvFormData.folder_name, selectedCvForModal);
                const isReplenish = Boolean(replenishType);
                let debitTotal = 0;
                let creditTotal = 0;
                editCvRows.forEach(r => {
                  debitTotal += parseFloat(r.debit || '0') || 0;
                  creditTotal += parseFloat(r.credit || '0') || 0;
                });

                return (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-neutral-900 dark:text-white uppercase text-[11px] tracking-wider block">
                          {isReplenish ? 'Transaction Details' : 'Breakdown Rows'}
                        </span>
                        <span className="text-[10px] text-neutral-500">
                          {isReplenish
                            ? 'Selecting an expense account auto-generates the balancing credit row with matching fund category.'
                            : 'Specify debit and credit entries to balance disbursed check amount.'}
                        </span>
                      </div>
                    </div>

                    <div className="border border-emerald-950/20 dark:border-emerald-800/40 rounded-2xl shadow-xs overflow-visible relative">
                      {isReplenish ? (
                        <>
                          {/* Sticky Banner + Row Search Filter + Column Header */}
                          <div className="sticky -top-5 sm:-top-6 z-[120] rounded-t-2xl overflow-hidden shadow-md bg-[#064e3b]">
                            <div className="bg-[#064e3b] text-white py-2 px-3 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-xs uppercase tracking-wider">TRANSACTION DETAILS</span>
                              <div className="flex items-center gap-2">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-emerald-200/80 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={editCvRowSearch}
                                    onChange={e => setEditCvRowSearch(e.target.value)}
                                    placeholder="Search row (account, recipient, remarks, amount)..."
                                    className="w-56 sm:w-72 pl-8 pr-7 py-1 rounded-lg bg-white/10 hover:bg-white/15 focus:bg-white/20 border border-white/20 text-[11px] text-white placeholder:text-emerald-100/70 outline-none focus:border-emerald-300 transition-colors"
                                  />
                                  {editCvRowSearch && (
                                    <button
                                      type="button"
                                      onClick={() => setEditCvRowSearch('')}
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-emerald-200 hover:text-white p-0.5 rounded cursor-pointer"
                                      title="Clear row filter"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                {editCvRowSearch.trim() && (
                                  <span className="text-[10px] font-mono bg-white/15 px-2 py-0.5 rounded-md text-emerald-100">
                                    {editCvRows.filter(r => matchesCvRowSearch(r, editCvRowSearch)).length}/{editCvRows.length}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Table Column Header for Replenishment */}
                            <div className={`grid ${replenishType === 'rf' ? 'grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px]' : 'grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px]'} px-3 py-2 bg-[#ecfdf5] dark:bg-[#042f24] font-bold text-[10px] uppercase tracking-wider text-[#064e3b] dark:text-emerald-300 gap-2 border-b border-emerald-950/10 items-center`}>
                              <div className="text-center">#</div>
                              <div>Date</div>
                              <div>{getTransactionRefHeader(editCvFormData.folder_name, editCvFormData.rf_classification)}</div>
                              <div>Book of Accounts</div>
                              {replenishType === 'rf' ? (
                                <>
                                  <div>Remarks</div>
                                  <div>Recipient / Supplier</div>
                                </>
                              ) : (
                                <div>{replenishType === 'stl' || (editCvFormData.rf_classification || editCvFormData.folder_name || '').toLowerCase().includes('honorarium') || (editCvFormData.rf_classification || editCvFormData.folder_name || '').toLowerCase().includes('wages') ? 'Recipient' : 'Remarks'}</div>
                              )}
                              <div className="text-right">Debit (₱)</div>
                              <div className="text-right">Credit (₱)</div>
                              <div className="text-center">Action</div>
                            </div>
                          </div>

                          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-surface-container-lowest overflow-visible">
                            {(() => {
                              const indexedRows = editCvRows
                                .map((r, origIdx) => ({ row: r, idx: origIdx }))
                                .filter(({ row }) => matchesCvRowSearch(row, editCvRowSearch));
                              if (indexedRows.length === 0) {
                                return (
                                  <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                                    No rows match &ldquo;{editCvRowSearch}&rdquo;.
                                  </div>
                                );
                              }
                              return indexedRows.map(({ row, idx }) => {
                              const isCreditRow = checkIsCreditRow(row);
                              const isHonWagesRow = (editCvFormData.rf_classification || editCvFormData.folder_name || '').toLowerCase().includes('honorarium') || (editCvFormData.rf_classification || editCvFormData.folder_name || '').toLowerCase().includes('wages');
                              const refPlaceholder = isHonWagesRow
                                ? 'Cash Release Form No.'
                                : replenishType === 'stl'
                                ? 'LAF No.'
                                : `${getTransactionRefHeader(editCvFormData.folder_name, editCvFormData.rf_classification)}`;
                              return (
                                <div
                                  key={row.id || idx}
                                  draggable
                                  onDragStart={() => { dragRowIdx.current = idx; }}
                                  onDragOver={e => handleRowDragOver(e, idx)}
                                  onDrop={() => {
                                    if (dragRowIdx.current !== null && dragOverRowIdx.current !== null) {
                                      reorderCvRows(dragRowIdx.current, dragOverRowIdx.current);
                                    }
                                    dragRowIdx.current = null;
                                    dragOverRowIdx.current = null;
                                  }}
                                  onDragEnd={() => { dragRowIdx.current = null; dragOverRowIdx.current = null; }}
                                  onClick={(e) => openRowActionPopup(e, row.id!, idx + 1, replenishType)}
                                  style={{ zIndex: editCvRows.length - idx + 10 }}
                                  className={`relative grid ${replenishType === 'rf' ? 'grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px]' : 'grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px]'} px-3 py-2 items-center gap-2 cursor-pointer transition-colors select-none ${
                                    rowActionPopup?.rowId === row.id
                                      ? 'bg-emerald-100/70 dark:bg-emerald-900/35 ring-1 ring-inset ring-emerald-500/50'
                                      : isCreditRow
                                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                                  }`}
                                >
                                  <div
                                    onClick={(e) => openRowActionPopup(e, row.id!, idx + 1, replenishType, true)}
                                    title="Click to insert Debit or Credit row"
                                    className="flex items-center justify-center gap-0.5 text-neutral-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer rounded py-1"
                                  >
                                    <GripVertical className="w-3 h-3 cursor-grab opacity-60" />
                                    <span className="font-mono text-xs font-medium text-neutral-600 dark:text-neutral-400">{idx + 1}</span>
                                  </div>
                                  <div>
                                    <input
                                      type="date"
                                      value={row.date ? (row.date.includes('T') ? row.date.split('T')[0] : row.date) : ''}
                                      onChange={e => updateCvRowField(true, row.id!, 'date', e.target.value, replenishType)}
                                      className="w-full px-1.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-[11px] text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                      title="Transaction Date"
                                    />
                                  </div>
                                  <div>
                                    <input
                                      type="text"
                                      placeholder={refPlaceholder}
                                      value={row.voucher_no || ''}
                                      onChange={e => updateCvRowField(true, row.id!, 'voucher_no', e.target.value, replenishType)}
                                      className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-xs font-bold text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                    />
                                  </div>
                                  <div>
                                    {isCreditRow && replenishType === 'stl' ? (
                                      <ReplenishmentAccountDropdown
                                        value={row.description}
                                        onChange={val => updateCvRowField(true, row.id!, 'description', val, replenishType)}
                                        options={STL_CREDIT_ACCOUNT_OPTIONS}
                                        placeholder="Select Credit Account..."
                                      />
                                    ) : isCreditRow ? (
                                      <input
                                        type="text"
                                        value={row.description}
                                        onChange={e => updateCvRowField(true, row.id!, 'description', e.target.value, replenishType)}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-bold text-emerald-900 dark:text-emerald-200 italic"
                                        placeholder="Credit Account (e.g. CIB-MBTC)"
                                      />
                                    ) : (
                                      <ReplenishmentAccountDropdown
                                        value={row.description}
                                        onChange={val => updateCvRowField(true, row.id!, 'description', val, replenishType)}
                                        options={customAccountOptions}
                                        categoryMap={accountCategoryMap}
                                        voucherCounts={effectiveVoucherCounts}
                                        disbursementCategory={editCvFormData.folder_name}
                                        excludeOptions={recipientOptions}
                                        onAddAccount={handleAddCustomAccount}
                                        onDeleteAccount={handleDeleteCustomAccount}
                                        placeholder="Book of Accounts"
                                      />
                                    )}
                                  </div>
                                  {replenishType === 'rf' ? (
                                    <>
                                      <div>
                                        <input
                                          type="text"
                                          placeholder="Remarks..."
                                          value={row.remarks || ''}
                                          onChange={e => updateCvRowField(true, row.id!, 'remarks', e.target.value, replenishType)}
                                          className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                        />
                                      </div>
                                      <div>
                                        {isHonWagesRow && !isCreditRow ? (
                                          <ReplenishmentRecipientDropdown
                                            value={row.recipient || ''}
                                            onChange={val => updateCvRowField(true, row.id!, 'recipient', val, replenishType)}
                                            options={recipientOptions}
                                            onAddRecipient={handleAddCustomRecipient}
                                            placeholder="Recipient / Supplier..."
                                          />
                                        ) : (
                                          <input
                                            type="text"
                                            placeholder="Recipient / Supplier..."
                                            value={row.recipient || ''}
                                            onChange={e => updateCvRowField(true, row.id!, 'recipient', e.target.value, replenishType)}
                                            className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                          />
                                        )}
                                      </div>
                                    </>
                                  ) : (
                                    <div>
                                      {isHonWagesRow || replenishType === 'stl' ? (
                                        <ReplenishmentRecipientDropdown
                                          value={row.remarks || ''}
                                          onChange={val => updateCvRowField(true, row.id!, 'remarks', val, replenishType)}
                                          options={recipientOptions}
                                          onAddRecipient={handleAddCustomRecipient}
                                          placeholder="Recipient..."
                                        />
                                      ) : (
                                        <input
                                          type="text"
                                          placeholder={replenishType === 'stl' ? 'Borrower...' : 'Remarks...'}
                                          value={row.remarks || ''}
                                          onChange={e => updateCvRowField(true, row.id!, 'remarks', e.target.value, replenishType)}
                                          className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-neutral-800 dark:text-neutral-200 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                        />
                                      )}
                                    </div>
                                  )}
                                  <div>
                                    {isCreditRow ? (
                                      <div className="text-center font-mono text-xs text-neutral-400 dark:text-neutral-500 py-1.5">—</div>
                                    ) : (
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={row.debit}
                                        onChange={e => updateCvRowField(true, row.id!, 'debit', e.target.value, replenishType)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-center text-xs font-bold text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                      />
                                    )}
                                  </div>
                                  <div>
                                    {isCreditRow ? (
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={row.credit}
                                        onChange={e => updateCvRowField(true, row.id!, 'credit', e.target.value, replenishType)}
                                        className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 font-mono text-center text-xs font-bold text-rose-600 dark:text-rose-400 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                      />
                                    ) : (
                                      <div className="text-center font-mono text-xs text-neutral-400 dark:text-neutral-500 py-1.5">—</div>
                                    )}
                                  </div>
                                  <div className="text-center">
                                    {(() => {
                                      const hasMultipleDebits = editCvRows.filter(r => !checkIsCreditRow(r)).length > 1;
                                      const hasMultipleCredits = editCvRows.filter(r => checkIsCreditRow(r)).length > 1;
                                      const canDelete = isCreditRow ? true : hasMultipleDebits;
                                      return canDelete ? (
                                        <button
                                          type="button"
                                          onClick={e => { e.stopPropagation(); removeCvRow(true, row.id!); }}
                                          className="text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                          title="Remove row"
                                        >
                                          <X className="w-3.5 h-3.5 mx-auto" />
                                        </button>
                                      ) : null;
                                    })()}
                                  </div>
                                </div>
                              );
                            });
                            })()}
                          </div>

                          {/* Footer: 3-row for STL Replenishment only, 2-row (TOTAL & CIB only) for Revolving Check Voucher */}
                          <div className="border-t border-emerald-950/10 bg-[#ecfdf5] dark:bg-emerald-950/40 divide-y divide-emerald-200/60 dark:divide-emerald-800/40 rounded-b-2xl">
                            {replenishType === 'stl' ? (
                              <>
                                {/* Row 1: TOTAL (deductions) */}
                                <div className="grid grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px] px-3 py-2 items-center gap-2 font-bold text-xs">
                                  <div className="col-span-5 text-right pr-4 font-bold uppercase tracking-wider text-xs text-emerald-950 dark:text-emerald-200">
                                    TOTAL:
                                  </div>
                                  <div className="text-center font-mono font-bold text-neutral-400 dark:text-neutral-500">
                                    —
                                  </div>
                                  <div className="text-center font-mono font-bold text-rose-600 dark:text-rose-400">
                                    ₱{creditTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                  <div></div>
                                </div>

                                {/* Row 2: Fixed auto-computed CIB Account for credit column */}
                                <div className="grid grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px] px-3 py-1.5 items-center gap-2 font-bold text-xs bg-emerald-100/40 dark:bg-emerald-950/60">
                                  <div className="col-span-5 text-right pr-4 font-extrabold uppercase tracking-wider text-xs text-[#064e3b] dark:text-emerald-300">
                                    {formatCibAccountName(editCvFormData.bank).replace('-', ':')}:
                                  </div>
                                  <div className="text-center font-mono font-bold text-neutral-400 dark:text-neutral-500">
                                    —
                                  </div>
                                  <div className="text-center font-mono font-extrabold text-[#064e3b] dark:text-emerald-300">
                                    ₱{Math.max(0, debitTotal - creditTotal).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                  <div></div>
                                </div>

                                {/* Row 3: OVERALL (balanced) */}
                                <div className="grid grid-cols-[32px_115px_105px_1.4fr_1.1fr_95px_95px_42px] px-3 py-2.5 items-center gap-2 font-extrabold text-xs bg-[#d1fae5]/70 dark:bg-emerald-900/40 rounded-b-2xl">
                                  <div className="col-span-5 text-right pr-4 font-black uppercase tracking-wider text-xs text-[#064e3b] dark:text-emerald-200">
                                    OVERALL:
                                  </div>
                                  <div className="text-center font-mono font-black text-[#064e3b] dark:text-emerald-200">
                                    ₱{debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                  <div className="text-center font-mono font-black text-[#064e3b] dark:text-emerald-200">
                                    ₱{(creditTotal + Math.max(0, debitTotal - creditTotal)).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                  <div></div>
                                </div>
                              </>
                            ) : (
                              <>
                                {/* Row 1: TOTAL for Revolving: Debit has total, Credit is — */}
                                <div className="grid grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px] px-3 py-2 items-center gap-2 font-bold text-xs">
                                  <div className="col-span-6 text-right pr-4 font-bold uppercase tracking-wider text-xs text-emerald-950 dark:text-emerald-200">
                                    TOTAL:
                                  </div>
                                  <div className="text-center font-mono font-bold text-neutral-900 dark:text-white">
                                    ₱{debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                  <div className="text-center font-mono font-bold text-neutral-400 dark:text-neutral-500">
                                    —
                                  </div>
                                  <div></div>
                                </div>

                                {/* Row 2: CIB Account for Revolving: Debit is —, Credit has CIB check amount */}
                                <div className="grid grid-cols-[28px_105px_85px_1.2fr_1fr_0.95fr_95px_95px_42px] px-3 py-1.5 items-center gap-2 font-bold text-xs bg-emerald-100/40 dark:bg-emerald-950/60 rounded-b-2xl">
                                  <div className="col-span-6 text-right pr-4 font-extrabold uppercase tracking-wider text-xs text-[#064e3b] dark:text-emerald-300">
                                    {formatCibAccountName(editCvFormData.bank).replace('-', ':')}:
                                  </div>
                                  <div className="text-center font-mono font-bold text-neutral-400 dark:text-neutral-500">
                                    —
                                  </div>
                                  <div className="text-center font-mono font-extrabold text-[#064e3b] dark:text-emerald-300">
                                    ₱{(creditTotal > 0 ? creditTotal : (parseFloat(editCvCibAmount || '0') || debitTotal)).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                  <div></div>
                                </div>
                              </>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Sticky Search Filter + Standard Column Header */}
                          <div className="sticky -top-5 sm:-top-6 z-[120] rounded-t-2xl overflow-hidden shadow-md bg-[#064e3b]">
                            <div className="bg-[#064e3b] text-white py-2 px-3 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-xs uppercase tracking-wider">BREAKDOWN ROWS</span>
                              <div className="flex items-center gap-2">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-emerald-200/80 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={editCvRowSearch}
                                    onChange={e => setEditCvRowSearch(e.target.value)}
                                    placeholder="Search row (account, remarks, amount)..."
                                    className="w-56 sm:w-72 pl-8 pr-7 py-1 rounded-lg bg-white/10 hover:bg-white/15 focus:bg-white/20 border border-white/20 text-[11px] text-white placeholder:text-emerald-100/70 outline-none focus:border-emerald-300 transition-colors"
                                  />
                                  {editCvRowSearch && (
                                    <button
                                      type="button"
                                      onClick={() => setEditCvRowSearch('')}
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-emerald-200 hover:text-white p-0.5 rounded cursor-pointer"
                                      title="Clear row filter"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                {editCvRowSearch.trim() && (
                                  <span className="text-[10px] font-mono bg-white/15 px-2 py-0.5 rounded-md text-emerald-100">
                                    {editCvRows.filter(r => matchesCvRowSearch(r, editCvRowSearch)).length}/{editCvRows.length}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-[32px_115px_1.4fr_1.1fr_95px_95px_32px] px-3 py-2 bg-[#ecfdf5] dark:bg-[#042f24] text-[10px] font-bold uppercase tracking-wider text-[#064e3b] dark:text-emerald-300 items-center gap-2 border-b border-emerald-950/10">
                              <div className="text-center font-bold">#</div>
                              <div>Date</div>
                              <div>Book of Account</div>
                              <div>Remarks</div>
                              <div className="text-right">Debit (₱)</div>
                              <div className="text-right">Credit (₱)</div>
                              <div className="text-center">Action</div>
                            </div>
                          </div>

                          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-surface-container-lowest">
                            {(() => {
                              const indexedRows = editCvRows
                                .map((r, origIdx) => ({ row: r, idx: origIdx }))
                                .filter(({ row }) => matchesCvRowSearch(row, editCvRowSearch));
                              if (indexedRows.length === 0) {
                                return (
                                  <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                                    No rows match &ldquo;{editCvRowSearch}&rdquo;.
                                  </div>
                                );
                              }
                              return indexedRows.map(({ row, idx }) => (
                              <div
                                key={row.id || idx}
                                draggable
                                onDragStart={() => { dragRowIdx.current = idx; }}
                                onDragOver={e => handleRowDragOver(e, idx)}
                                onDrop={() => {
                                  if (dragRowIdx.current !== null && dragOverRowIdx.current !== null) {
                                    reorderCvRows(dragRowIdx.current, dragOverRowIdx.current);
                                  }
                                  dragRowIdx.current = null;
                                  dragOverRowIdx.current = null;
                                }}
                                onDragEnd={() => { dragRowIdx.current = null; dragOverRowIdx.current = null; }}
                                onClick={(e) => openRowActionPopup(e, row.id!, idx + 1, null)}
                                className={`grid grid-cols-[32px_115px_1.4fr_1.1fr_95px_95px_32px] px-3 py-2 items-center gap-2 cursor-pointer transition-colors select-none ${
                                  rowActionPopup?.rowId === row.id
                                    ? 'bg-emerald-100/70 dark:bg-emerald-900/35 ring-1 ring-inset ring-emerald-500/50'
                                    : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                                }`}
                              >
                                <div
                                  onClick={(e) => openRowActionPopup(e, row.id!, idx + 1, null, true)}
                                  title="Click to insert Debit or Credit row"
                                  className="flex items-center justify-center gap-0.5 text-neutral-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer rounded py-1"
                                >
                                  <GripVertical className="w-3 h-3 cursor-grab opacity-60" />
                                  <span className="font-mono text-xs font-medium text-neutral-500">{idx + 1}</span>
                                </div>
                                <div>
                                  <input
                                    type="date"
                                    value={row.date ? (row.date.includes('T') ? row.date.split('T')[0] : row.date) : ''}
                                    onChange={e => updateCvRowField(true, row.id!, 'date', e.target.value, null)}
                                    className="w-full px-1.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-[11px] text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                    title="Transaction Date"
                                  />
                                </div>
                                <div>
                                  <ReplenishmentAccountDropdown
                                    value={row.description}
                                    onChange={val => updateCvRowField(true, row.id!, 'description', val, null)}
                                    options={customAccountOptions}
                                    categoryMap={accountCategoryMap}
                                    voucherCounts={effectiveVoucherCounts}
                                    disbursementCategory={editCvFormData.folder_name}
                                    onAddAccount={handleAddCustomAccount}
                                    onDeleteAccount={handleDeleteCustomAccount}
                                    placeholder={row.is_credit || checkIsCreditRow(row) ? 'Credit Account / Deduction (e.g. CIB-MBTC)' : 'Book of Account / Item Description'}
                                  />
                                </div>
                                <div>
                                  <input
                                    type="text"
                                    value={row.remarks || ''}
                                    onChange={e => updateCvRowField(true, row.id!, 'remarks', e.target.value, null)}
                                    placeholder="Remarks..."
                                    className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs cursor-text"
                                  />
                                </div>
                                <div>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={row.debit}
                                    onChange={e => updateCvRowField(true, row.id!, 'debit', e.target.value, null)}
                                    placeholder="Debit"
                                    className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-right text-xs cursor-text"
                                  />
                                </div>
                                <div>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={row.credit}
                                    onChange={e => updateCvRowField(true, row.id!, 'credit', e.target.value, null)}
                                    placeholder="Credit"
                                    className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-right text-xs cursor-text"
                                  />
                                </div>
                                <div className="text-center">
                                  {editCvRows.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={e => { e.stopPropagation(); removeCvRow(true, row.id!); }}
                                      className="text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5 mx-auto" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ));
                            })()}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Action Buttons Row below table box - enabled for all categories */}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      {deletedRowsStack.some(item => item.isEdit) && (
                        <button
                          type="button"
                          onClick={() => handleUndoDeleteRow(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 dark:bg-amber-400/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                          title="Undo last deleted line item"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Undo Delete</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => addCvRow(true, replenishType, false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 dark:bg-secondary/10 text-primary dark:text-secondary hover:bg-primary/20 dark:hover:bg-secondary/20 text-xs font-bold transition-all cursor-pointer"
                        title="Add an expense debit line item"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Debit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addCvRow(true, replenishType, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/10 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20 dark:hover:bg-emerald-400/20 text-xs font-bold transition-all cursor-pointer"
                        title="Add a credit / replenishment line item"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Credit</span>
                      </button>
                    </div>

                    {rowActionPopup && (
                      <div
                        ref={rowActionPopupRef}
                        style={{ top: rowActionPopup.top, left: rowActionPopup.left }}
                        className="fixed z-[140] w-56 rounded-xl bg-white dark:bg-neutral-900 border border-outline-variant/60 dark:border-neutral-700 shadow-2xl p-1.5 animate-dropdown-pop origin-top-left"
                      >
                        <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-neutral-100 dark:border-neutral-800 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            Row #{rowActionPopup.rowNum} — Insert
                          </span>
                          <button
                            type="button"
                            onClick={() => setRowActionPopup(null)}
                            className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-0.5 rounded cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            addCvRow(true, rowActionPopup.replenishType, false, { rowId: rowActionPopup.rowId, position: 'below' });
                            setRowActionPopup(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-primary dark:text-secondary hover:bg-primary/10 dark:hover:bg-secondary/10 transition-colors cursor-pointer text-left"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add Debit Row Below</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            addCvRow(true, rowActionPopup.replenishType, true, { rowId: rowActionPopup.rowId, position: 'below' });
                            setRowActionPopup(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition-colors cursor-pointer text-left"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add Credit Row Below</span>
                        </button>
                        <div className="border-t border-neutral-100 dark:border-neutral-800 mt-1 pt-1 grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              addCvRow(true, rowActionPopup.replenishType, false, { rowId: rowActionPopup.rowId, position: 'above' });
                              setRowActionPopup(null);
                            }}
                            className="px-2 py-1.5 rounded-lg text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer text-center"
                          >
                            + Debit Above
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              addCvRow(true, rowActionPopup.replenishType, true, { rowId: rowActionPopup.rowId, position: 'above' });
                              setRowActionPopup(null);
                            }}
                            className="px-2 py-1.5 rounded-lg text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer text-center"
                          >
                            + Credit Above
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Summary row */}
                    {(() => {
                      const isStl = replenishType === 'stl';
                      const manualCib = parseFloat(editCvCibAmount || '0') || 0;
                      const hasCibInRows = editCvRows.some(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
                      const balancingCib = hasCibInRows ? 0 : Math.max(0, debitTotal - creditTotal);
                      const cibVal = isStl
                        ? balancingCib
                        : (creditTotal > 0 ? balancingCib : (manualCib > 0 ? manualCib : balancingCib));
                      const overallCreditTotal = creditTotal + (hasCibInRows ? 0 : cibVal);
                      const isBalanced = Math.abs(debitTotal - overallCreditTotal) < 0.01 && debitTotal > 0;
                      return (
                        <div className="p-3 rounded-xl bg-surface-container-low dark:bg-surface-container flex items-center justify-between text-xs border border-outline-variant/40">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-neutral-600 dark:text-neutral-300">
                              Total Debit: <span className="font-mono text-neutral-900 dark:text-neutral-100 font-extrabold">₱{debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </span>
                            <span className="font-bold text-neutral-600 dark:text-neutral-300">
                              Total Credit: <span className="font-mono text-neutral-900 dark:text-neutral-100 font-extrabold">₱{overallCreditTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </span>
                            {isBalanced && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                <Check className="w-3 h-3" /> Balanced
                              </span>
                            )}
                            {!isBalanced && debitTotal > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                                Difference: ₱{Math.abs(debitTotal - overallCreditTotal).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Disbursed Amount Banner */}
              {(() => {
                const disbursedAmt = getEditCvDisbursedAmount();
                return (
                  <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block mb-1">
                        Disbursed Amount:
                      </span>
                      <p className="text-xs font-bold text-neutral-800 dark:text-neutral-100 uppercase tracking-wide leading-relaxed">
                        {formatDisbursedInWords(disbursedAmt)}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className="font-mono font-extrabold text-base text-emerald-700 dark:text-emerald-300">
                        ₱{disbursedAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Signatories */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-outline-variant/60">
                <div>
                  <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">Prepared By</label>
                  <input
                    type="text"
                    value={editCvFormData.prepared_by}
                    onChange={e => setEditCvFormData({ ...editCvFormData, prepared_by: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">Checked By</label>
                  <input
                    type="text"
                    value={editCvFormData.checked_by}
                    onChange={e => setEditCvFormData({ ...editCvFormData, checked_by: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">
                    {Boolean(getReplenishmentType(editCvFormData.folder_name, selectedCvForModal)) && !isExpenseOrMerchandise(editCvFormData.folder_name) ? 'Approved By (Summary)' : 'Approved By'}
                  </label>
                  <input
                    type="text"
                    value={editCvFormData.approved_by}
                    onChange={e => setEditCvFormData({ ...editCvFormData, approved_by: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold"
                  />
                </div>
              </div>

              {/* Detailed Check Voucher Signatories (only for replenishments) */}
              {Boolean(getReplenishmentType(editCvFormData.folder_name, selectedCvForModal)) && !isExpenseOrMerchandise(editCvFormData.folder_name) && (
                <div className="pt-2 border-t border-outline-variant/40">
                  <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
                    Detailed Check Voucher Signatories
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div>
                        <label className="text-[10px] font-bold text-neutral-500 uppercase block mb-1">Liquidated By (Name)</label>
                        <input
                          type="text"
                          value={editCvFormData.liquidated_by}
                          onChange={e => setEditCvFormData({ ...editCvFormData, liquidated_by: e.target.value })}
                          placeholder="e.g. MICHELLE M. PABLE"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-neutral-500 uppercase block mb-1">Position / Title</label>
                        <input
                          type="text"
                          value={editCvFormData.liquidated_by_title}
                          onChange={e => setEditCvFormData({ ...editCvFormData, liquidated_by_title: e.target.value })}
                          placeholder="e.g. Manager"
                          className="w-full px-2.5 py-1 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div>
                        <label className="text-[10px] font-bold text-neutral-500 uppercase block mb-1">Approved By (Name)</label>
                        <input
                          type="text"
                          value={editCvFormData.detailed_approved_by}
                          onChange={e => setEditCvFormData({ ...editCvFormData, detailed_approved_by: e.target.value })}
                          placeholder="e.g. CANDILARIO N. TATOY"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-neutral-500 uppercase block mb-1">Position / Title</label>
                        <input
                          type="text"
                          value={editCvFormData.detailed_approved_by_title}
                          onChange={e => setEditCvFormData({ ...editCvFormData, detailed_approved_by_title: e.target.value })}
                          placeholder="e.g. Chairman"
                          className="w-full px-2.5 py-1 rounded-lg border border-outline-variant/60 bg-transparent text-xs font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Footer */}
            <div className="flex items-center justify-end gap-3 p-4 sm:p-5 border-t border-outline-variant/60 shrink-0 bg-surface-container-lowest dark:bg-neutral-900">
              <button
                type="button"
                onClick={handleCloseEditCvModal}
                className="px-5 py-2 rounded-full border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-bold text-xs transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCvEdit}
                disabled={isSavingCvEdit}
                className="px-6 py-2 rounded-full bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold text-xs shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingCvEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* DELETE SINGLE VOUCHER CONFIRMATION MODAL */}
      {cvToDelete && mounted && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-sm animate-modal-backdrop">
          <div className="bg-surface-container-lowest dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-modal-pop">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-2xl bg-rose-500/10">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="font-headline font-bold text-base text-neutral-900 dark:text-white">Delete Check Voucher</h3>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Are you sure you want to permanently delete Voucher #{cvToDelete.voucher_no} for{' '}
              <strong className="text-neutral-900 dark:text-white">{cvToDelete.payee}</strong>? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCvToDelete(null)}
                className="px-4 py-2 text-xs font-bold rounded-full border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCv}
                disabled={isDeletingCv}
                className="px-5 py-2 text-xs font-bold rounded-full bg-rose-600 text-white hover:bg-rose-700 active:scale-95 transition-all flex items-center gap-1.5"
              >
                {isDeletingCv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Delete Voucher</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* BULK DELETE CONFIRMATION MODAL */}
      {isBulkDeleteModalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-sm animate-modal-backdrop">
          <div className="bg-surface-container-lowest dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-modal-pop">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-2xl bg-rose-500/10">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="font-headline font-bold text-base text-neutral-900 dark:text-white">Delete Selected Vouchers</h3>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Are you sure you want to permanently delete{' '}
              <strong className="text-neutral-900 dark:text-white">{selectedCvIds.length} selected vouchers</strong>?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-bold rounded-full border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDeleteCv}
                disabled={isDeletingCv}
                className="px-5 py-2 text-xs font-bold rounded-full bg-rose-600 text-white hover:bg-rose-700 active:scale-95 transition-all flex items-center gap-1.5"
              >
                {isDeletingCv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Delete {selectedCvIds.length} Vouchers</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* CLEAR ALL IN CATEGORY CONFIRMATION MODAL */}
      {isClearAllCvModalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-sm animate-modal-backdrop">
          <div className="bg-surface-container-lowest dark:bg-neutral-900 border border-rose-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-modal-pop">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-2xl bg-rose-500/10">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="font-headline font-bold text-base text-rose-700 dark:text-rose-400">
                Clear All {currentTabConfig.label} Vouchers
              </h3>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              This will permanently delete all check vouchers in the{' '}
              <strong className="text-neutral-900 dark:text-white">{currentTabConfig.label}</strong> category. Type{' '}
              <span className="font-mono font-bold text-rose-600">CLEAR</span> below to confirm:
            </p>
            <input
              type="text"
              value={clearAllConfirmText}
              onChange={e => setClearAllConfirmText(e.target.value)}
              placeholder="Type CLEAR to confirm"
              className="w-full px-3 py-2 text-xs rounded-xl bg-surface-container-low dark:bg-surface-container border border-rose-300 dark:border-rose-900 font-mono"
            />
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsClearAllCvModalOpen(false);
                  setClearAllConfirmText('');
                }}
                className="px-4 py-2 text-xs font-bold rounded-full border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAllCv}
                disabled={isDeletingCv || clearAllConfirmText.trim().toUpperCase() !== 'CLEAR'}
                className="px-5 py-2 text-xs font-bold rounded-full bg-rose-600 text-white hover:bg-rose-700 active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-40"
              >
                {isDeletingCv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Clear All</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* UNIFIED CUSTOM ALERT & CONFIRM MODAL */}
      {modalDialog && mounted && createPortal(
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-sm animate-modal-backdrop"
          onClick={() => {
            if (modalDialog.onCancel) modalDialog.onCancel();
            setModalDialog(null);
          }}
        >
          <div
            className={`bg-surface-container-lowest dark:bg-neutral-900 border border-outline-variant/60 rounded-3xl p-6 ${modalDialog.message ? 'max-w-md' : 'max-w-sm'} w-full shadow-2xl space-y-4 animate-modal-pop`}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-2xl ${
                  modalDialog.variant === 'rose'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    : modalDialog.variant === 'amber'
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : modalDialog.variant === 'emerald'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-primary/10 text-primary dark:text-secondary'
                }`}
              >
                {modalDialog.variant === 'rose' ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : modalDialog.variant === 'amber' ? (
                  <RotateCcw className="w-6 h-6" />
                ) : modalDialog.variant === 'emerald' ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <AlertCircle className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="font-headline font-bold text-base text-neutral-900 dark:text-white">
                  {modalDialog.title}
                </h3>
              </div>
            </div>

            {modalDialog.message ? (
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {modalDialog.message}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              {modalDialog.type === 'confirm' && (
                <button
                  type="button"
                  onClick={() => {
                    if (modalDialog.onCancel) modalDialog.onCancel();
                    setModalDialog(null);
                  }}
                  className="px-4 py-2 text-xs font-bold rounded-full border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-all cursor-pointer"
                >
                  {modalDialog.cancelLabel || 'Cancel'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  modalDialog.onConfirm();
                }}
                className={`px-5 py-2 text-xs font-bold rounded-full text-white active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                  modalDialog.variant === 'rose'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : modalDialog.variant === 'amber'
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : modalDialog.variant === 'emerald'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-primary dark:bg-secondary dark:text-neutral-950 hover:opacity-90'
                }`}
              >
                <span>{modalDialog.confirmLabel || (modalDialog.type === 'confirm' ? 'Confirm' : 'OK')}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* HIDDEN PRINT-ONLY CONTAINER: CHECK VOUCHER */}
      {printingCvBreakdown && typeof document !== 'undefined' && createPortal(
        <div id="cv-breakdown-print-section" className="hidden print:block text-black bg-white font-sans" style={{ fontFamily: 'sans-serif', color: '#000000', backgroundColor: '#ffffff', boxSizing: 'border-box' }}>
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              @page {
                size: portrait;
                margin: 10mm 15mm;
              }
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
              }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: white !important;
                height: auto !important;
                overflow: visible !important;
              }
              body > *:not(#cv-breakdown-print-section):not(#loan-printable-cv-sheet):not(#coop-printable-lf-sheet):not(#stl-printable-lf-sheet):not(#unified-cv-lf-print-section) {
                display: none !important;
              }
              #cv-breakdown-print-section {
                display: block !important;
                width: 100% !important;
                height: auto !important;
                background: white !important;
                color: black !important;
                margin: 0 !important;
                padding: 0 !important;
                box-sizing: border-box !important;
              }
            }
          `}} />
          <div className="w-full mx-auto" style={{ display: 'flex', flexDirection: 'column', gap: '16px', boxSizing: 'border-box', padding: '28px 58px 28px 36px' }}>

            {/* Brand Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #064e3b', paddingBottom: '14px', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
                <img src="/Coop.jpeg" alt="UC-METC Multipurpose Cooperative Logo" style={{ height: '48px', width: '48px', borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                <div>
                  <h2 style={{ fontSize: '15px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#064e3b', margin: 0 }}>University of Cebu METC-MPC</h2>
                  <p style={{ fontSize: '10px', color: '#4b5563', fontWeight: '600', margin: '3px 0 0 0' }}>Loans, Savings, and Investment Portal</p>
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <h1 style={{ fontSize: '15px', fontWeight: '800', color: '#111827', textTransform: 'uppercase', margin: 0, whiteSpace: 'nowrap', letterSpacing: '0.03em' }}>Check Voucher</h1>
                <p style={{ fontSize: '18px', fontFamily: 'monospace', color: '#064e3b', fontWeight: '800', margin: '3px 0 0 0', letterSpacing: '0.03em' }}>CV #{cleanCvNumber(printingCvBreakdown.voucher_no)}</p>
              </div>
            </div>

            {/* Info Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2.2fr 1fr 0.8fr', gap: '16px', backgroundColor: '#ecfdf5', padding: '16px 22px', borderRadius: '14px', border: '1px solid #d1fae5' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Voucher Date</span>
                <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#1f2937', margin: '3px 0 0 0' }}>
                  {printingCvBreakdown.voucher_date ? new Date(printingCvBreakdown.voucher_date).toLocaleDateString() : '—'}
                </p>
              </div>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Name</span>
                <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#1f2937', margin: '3px 0 0 0' }}>
                  {printingCvBreakdown.payee || printingCvBreakdown.payee_name || '—'}
                </p>
              </div>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Check No.</span>
                <p style={{ fontSize: '16px', fontWeight: 'bold', color: '#064e3b', margin: '3px 0 0 0', fontFamily: 'monospace', letterSpacing: '0.02em' }}>
                  {printingCvBreakdown.check_no || 'PENDING'}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Bank</span>
                <p style={{ fontSize: '16px', fontWeight: 'bold', color: '#1f2937', margin: '3px 0 0 0' }}>
                  {printingCvBreakdown.bank || '—'}
                </p>
              </div>
            </div>

            {/* Description */}
            {(printingCvBreakdown.particulars || printingCvBreakdown.payee) && (
              <div style={{ backgroundColor: '#f9fafb', padding: '10px 16px', borderRadius: '10px', border: '1px solid #e5e7eb', fontSize: '11px' }}>
                <strong style={{ color: '#374151' }}>DESCRIPTION:</strong>{' '}
                <span style={{ color: '#1f2937', fontStyle: 'italic' }}>
                  {formatVoucherDescription(printingCvBreakdown.particulars, printingCvBreakdown.payee || printingCvBreakdown.payee_name)}
                </span>
              </div>
            )}

            {/* Transaction Details Table */}
            {(() => {
              const isReplenish = isStlOrRfTabOrVoucher(printingCvBreakdown);
              const summaryData = getSummaryCvRows(printingCvBreakdown);
              const detailedData = getBalancedCvRows(printingCvBreakdown);
              const { rows, debitTotal, creditTotal } = isReplenish ? summaryData : detailedData;
              const cibRow = rows.find(r => /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test((r.description || '').trim()));
              const isRfReplenish = getReplenishmentType(printingCvBreakdown.folder_name, printingCvBreakdown) === 'rf';
              const actualPrintDisbursedAmount = (isRfReplenish && debitTotal > 0)
                ? debitTotal
                : (cibRow && cibRow.credit !== null && cibRow.credit !== undefined && Number(cibRow.credit) > 0)
                  ? Number(cibRow.credit)
                  : (isReplenish ? (getCvDisbursedAmount(printingCvBreakdown) || debitTotal) : getCvDisbursedAmount(printingCvBreakdown));
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ border: '1px solid #6ee7b7', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#ffffff' }}>
                    <div style={{ backgroundColor: '#064e3b', color: '#ffffff', padding: '8px 14px', fontWeight: 'bold', fontSize: '11px', letterSpacing: '0.06em', textTransform: 'uppercase', textAlign: 'center' }}>
                      TRANSACTION DETAILS
                    </div>
                    <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '10px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#ecfdf5', color: '#064e3b', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #a7f3d0' }}>
                          <th style={{ padding: '8px 12px', width: '40px', textAlign: 'center', borderRight: '1px solid #d1fae5' }}>#</th>
                          <th style={{ padding: '8px 12px', borderRight: '1px solid #d1fae5' }}>BOOK OF ACCOUNTS</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right', width: '130px', borderRight: '1px solid #d1fae5' }}>DEBIT (₱)</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right', width: '130px' }}>CREDIT (₱)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.length > 0 ? (
                          rows.map((item, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid #e5e7eb', backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fcfdfd' }}>
                              <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'monospace', color: '#6b7280', borderRight: '1px solid #e5e7eb' }}>
                                {idx + 1}
                              </td>
                              <td style={{ padding: '8px 12px', fontWeight: 'bold', color: '#111827', borderRight: '1px solid #e5e7eb' }}>
                                {item.description}
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', color: '#111827', borderRight: '1px solid #e5e7eb' }}>
                                {item.debit !== null ? item.debit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : <span style={{ color: '#9ca3af' }}>–</span>}
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', color: '#dc2626' }}>
                                {item.credit !== null ? item.credit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : <span style={{ color: '#dc2626' }}>–</span>}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} style={{ padding: '16px', textAlign: 'center', color: '#6b7280', fontStyle: 'italic' }}>
                              No breakdown line items recorded.
                            </td>
                          </tr>
                        )}
                        {/* Total row */}
                        <tr style={{ backgroundColor: '#ecfdf5', fontWeight: 'bold', fontSize: '10px', borderTop: '1px solid #6ee7b7' }}>
                          <td colSpan={2} style={{ padding: '8px 12px', textAlign: 'right', color: '#111827', textTransform: 'uppercase', letterSpacing: '0.05em', borderRight: '1px solid #d1fae5' }}>
                            TOTAL:
                          </td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#111827', borderRight: '1px solid #d1fae5' }}>
                            ₱{debitTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#dc2626' }}>
                            ₱{creditTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Below the table: Disbursed Amount with words and number */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ecfdf5', padding: '12px 18px', borderRadius: '10px', border: '1px solid #d1fae5', gap: '16px' }}>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#064e3b', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
                        Disbursed Amount:
                      </span>
                      <p style={{ fontSize: '11px', fontWeight: 'bold', color: '#111827', margin: 0, textTransform: 'uppercase', letterSpacing: '0.02em', lineHeight: 1.4 }}>
                        {formatDisbursedInWords(actualPrintDisbursedAmount)}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span style={{ fontSize: '15px', fontFamily: 'monospace', fontWeight: '800', color: '#064e3b' }}>
                        ₱{actualPrintDisbursedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Signature Block matching physical document */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingTop: '16px', fontSize: '9px' }}>
              {/* Row 1: Prepared By, Checked By, Approved By */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '28px' }}>
                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                    PREPARED BY:
                  </span>
                  <div style={{ height: '22px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em' }}>
                    {formatSignatoryName(printingCvBreakdown.signatories?.prepared_by, 'CHINNETTE A. LAMOSTE')}
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                </div>

                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                    CHECKED BY:
                  </span>
                  <div style={{ height: '22px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em' }}>
                    {printingCvBreakdown.signatories?.checked_by || (getReplenishmentType(printingCvBreakdown.folder_name, printingCvBreakdown) === 'stl' ? 'CHERELYN R. NOVELA' : 'MARILOU LARIOSA')}
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                </div>

                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                    APPROVED BY:
                  </span>
                  <div style={{ height: '22px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em' }}>
                    {printingCvBreakdown.signatories?.approved_by || 'MICHELLE M. PABLE'}
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                </div>
              </div>

              {/* Row 2: Received By, Date */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '28px', paddingTop: '4px' }}>
                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                    RECEIVED BY:
                  </span>
                  <div style={{ height: '22px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em', minHeight: '16px' }}>
                    &nbsp;
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                  <span style={{ fontSize: '7.5px', color: '#6b7280', display: 'block', marginTop: '2px' }}>
                    Signature over Printed Name
                  </span>
                </div>

                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                    DATE:
                  </span>
                  <div style={{ height: '22px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em', minHeight: '16px' }}>
                    &nbsp;
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                </div>

                <div>{/* Spacer */}</div>
              </div>
            </div>

            {/* Print Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderTop: '1px solid #e5e7eb', paddingTop: '10px', fontSize: '8px', color: '#9ca3af' }}>
              <div>
                <div>Generated via UC-METC MPC Portal</div>
                <div style={{ marginTop: '2px' }}>KADT Solutions</div>
              </div>
              <span>Printed on: {new Date().toLocaleString()}</span>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* MODAL FOR SEAL & DISBURSE DATE / EDIT DISBURSED DATE */}
      {disbursedDateModal.isOpen && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop"
          onClick={() => setDisbursedDateModal({ isOpen: false, cv: null, date: '', isSealingAction: false })}
        >
          <div
            className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-headline font-bold text-base text-on-surface dark:text-white">
                    {disbursedDateModal.isSealingAction ? 'Seal & Disburse Voucher' : 'Edit Disbursed Date'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Check Voucher #{disbursedDateModal.cv?.voucher_no}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDisbursedDateModal({ isOpen: false, cv: null, date: '', isSealingAction: false })}
                className="p-1 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {disbursedDateModal.isSealingAction && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl text-emerald-900 dark:text-emerald-200">
                  <p className="leading-relaxed">
                    Setting this date will seal, disburse, and lock Check Voucher #{disbursedDateModal.cv?.voucher_no}.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 uppercase mb-1.5">
                  Date Sealed &amp; Disbursed *
                </label>
                <input
                  type="date"
                  required
                  value={disbursedDateModal.date}
                  onChange={e => setDisbursedDateModal(prev => ({ ...prev, date: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-low dark:bg-surface-container border border-outline-variant/60 font-medium text-sm text-on-surface dark:text-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDisbursedDateModal({ isOpen: false, cv: null, date: '', isSealingAction: false })}
                  className="px-4 py-2 text-xs font-semibold rounded-full border border-outline-variant text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!disbursedDateModal.date}
                  onClick={handleSaveDisbursedDateModal}
                  className="px-5 py-2 text-xs font-bold rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {disbursedDateModal.isSealingAction ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Seal &amp; Disburse</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Date</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* UNIFIED CV + LF MERGED PRINT MODAL */}
      <UnifiedCvLfPrintModal
        isOpen={unifiedPrintModal.isOpen}
        onClose={() => setUnifiedPrintModal(prev => ({ ...prev, isOpen: false }))}
        initialCv={unifiedPrintModal.cv}
        initialLf={unifiedPrintModal.lf}
        initialType={unifiedPrintModal.type}
        initialMode={unifiedPrintModal.mode || 'detailed'}
        onSignatoriesSaved={(updatedCv) => {
          if (updatedCv?.id) {
            setUnifiedPrintModal(prev => ({ ...prev, cv: updatedCv }));
            setCheckVouchers(prev => prev.map(v => v.id === updatedCv.id ? { ...v, signatories: updatedCv.signatories } : v));
          }
        }}
        onEdit={(cv, mode, rows) => {
          setUnifiedPrintModal(prev => ({ ...prev, isOpen: false }));
          setSelectedCvForModal(null);
          startEditingCv(cv || unifiedPrintModal.cv, mode, rows);
        }}
        onLinkSuccess={() => {
          loadCheckVouchers();
        }}
      />

      {/* Load Open Revolving Fund Vouchers Picker Modal */}
      {isRfPickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => !rfPickerApplying && setIsRfPickerOpen(false)}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden animate-modal-pop flex flex-col max-h-[86vh]"
            >
              <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container-low dark:bg-surface-container-high/40">
                <div>
                  <h3 className="font-headline text-base font-bold text-on-surface dark:text-white">
                    Load Open Revolving Fund Vouchers
                  </h3>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Select signed Revolving Fund liquidation forms to auto-fill all Debit lines and the balancing Credit row.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rfPickerApplying}
                  onClick={() => setIsRfPickerOpen(false)}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={rfPickerSearch}
                    onChange={(e) => setRfPickerSearch(e.target.value)}
                    placeholder="Search LF #, sheet name, custodian..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rfPickerIncludeAll}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRfPickerIncludeAll(next);
                      fetchRfPickerForms(next);
                    }}
                    className="rounded border-outline-variant text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Include replenished/closed forms</span>
                </label>
              </div>

              <div className="px-6 py-3 overflow-y-auto flex-1">
                {rfPickerError && (
                  <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                    {rfPickerError}
                  </div>
                )}

                {rfPickerLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-xs text-neutral-500">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span>Loading Revolving Fund forms...</span>
                  </div>
                ) : (() => {
                  const q = rfPickerSearch.trim().toLowerCase();
                  const filtered = q
                    ? rfPickerForms.filter((f) =>
                        [f.lf_no, f.sheet_name, f.custodian_name, f.voucher_no]
                          .filter(Boolean)
                          .join(' ')
                          .toLowerCase()
                          .includes(q)
                      )
                    : rfPickerForms;

                  if (filtered.length === 0) {
                    return (
                      <div className="border border-dashed border-outline-variant/50 rounded-2xl py-10 text-center text-xs text-neutral-400 italic">
                        No Revolving Fund forms found.
                      </div>
                    );
                  }

                  return (
                    <div className="border border-outline-variant/40 rounded-2xl overflow-hidden">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase text-neutral-500 border-b border-outline-variant/40">
                          <tr>
                            <th className="p-3 w-10"></th>
                            <th className="p-3">LF No.</th>
                            <th className="p-3">Classification / Sheet</th>
                            <th className="p-3">Custodian</th>
                            <th className="p-3 text-center">Items</th>
                            <th className="p-3 text-right">Liquidated (₱)</th>
                            <th className="p-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/30">
                          {filtered.map((f) => {
                            const idStr = String(f.id);
                            const selected = rfPickerSelectedIds.includes(idStr);
                            return (
                              <tr
                                key={idStr}
                                onClick={() =>
                                  setRfPickerSelectedIds((prev) =>
                                    prev.includes(idStr)
                                      ? prev.filter((x) => x !== idStr)
                                      : [...prev, idStr]
                                  )
                                }
                                className={`cursor-pointer transition-colors ${
                                  selected
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                                    : 'hover:bg-neutral/5'
                                }`}
                              >
                                <td className="p-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() => {}}
                                    className="rounded border-outline-variant text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                  />
                                </td>
                                <td className="p-3 font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                  {f.lf_no || `LF-${f.id}`}
                                </td>
                                <td className="p-3 font-semibold text-on-surface dark:text-white">
                                  {f.sheet_name || '—'}
                                </td>
                                <td className="p-3 text-neutral-600 dark:text-neutral-300">
                                  {f.custodian_name || '—'}
                                </td>
                                <td className="p-3 text-center font-mono">
                                  {f.item_count ?? 0}
                                </td>
                                <td className="p-3 text-right font-mono font-bold">
                                  ₱{Number(f.total_liquidated || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                </td>
                                <td className="p-3 text-center">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                      f.status === 'open'
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    {f.status || 'open'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              <div className="px-6 py-4 border-t border-outline-variant/40 flex items-center justify-between gap-3 bg-surface-container-low dark:bg-surface-container-high/40">
                <span className="text-xs text-neutral-500">
                  {rfPickerSelectedIds.length} form{rfPickerSelectedIds.length === 1 ? '' : 's'} selected
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={rfPickerApplying}
                    onClick={() => setIsRfPickerOpen(false)}
                    className="px-4 py-2 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-on-surface dark:text-white cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={rfPickerApplying || rfPickerSelectedIds.length === 0}
                    onClick={handleApplyRfVouchers}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {rfPickerApplying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {rfPickerApplying ? 'Loading Rows...' : 'Load Selected into Check Voucher'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
