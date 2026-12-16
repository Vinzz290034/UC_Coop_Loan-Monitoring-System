'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef, Suspense } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import BackButton from '@/components/BackButton';
import { useAuth } from '@/context/AuthContext';
import { SkeletonTable, SkeletonCard } from '@/components/ui/Skeleton';
import LoanAmortizationCalculator from '@/components/loans/LoanAmortizationCalculator';
import SearchInput from '@/components/SearchInput';
import AnimatedSelect from '@/components/ui/AnimatedSelect';
import * as XLSX from 'xlsx';
import {
  Banknote,
  Percent,
  Calendar,
  AlertTriangle,
  PlusCircle,
  FileCheck,
  CheckCircle,
  XCircle,
  CreditCard,
  DollarSign,
  User,
  Clock,
  Eye,
  EyeOff,
  Search,
  X,
  ArrowLeft,
  Info,
  ShieldCheck,
  CheckCircle2,
  Users,
  Printer,
  Download,
  Loader2,
  Lock,
  Unlock,
  Maximize2,
  Minimize2,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  FileText,
  FileEdit,
  ShoppingCart,
  Minus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Check,
  ChevronLeft,
  Receipt,
  ReceiptText,
  Pencil,
  Plus,
  Save,
  RefreshCw,
  Filter,
  Layers,
  RotateCcw,
  ArrowRight,
  ExternalLink,
  Zap,
  History
} from 'lucide-react';
import LoanApprovalModal from '@/components/loans/LoanApprovalModal';
import RevolvingFundsTab from '@/components/loans/RevolvingFundsTab';
import LoanVouchersTab from '@/components/loans/LoanVouchersTab';
import RepaymentSummaryTab from '@/components/loans/RepaymentSummaryTab';

interface LoanProduct {
  id: number | string;
  name: string;
  interest_rate: string;
  term_months: number;
  amortization_type: 'flat_rate' | 'diminishing_balance';
  category?: string;
  min_amount: string;
  max_amount: string;
  is_active: boolean;
}

interface Loan {
  id: number | string;
  member_id: number | string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  product_name?: string;
  principal_amount: string;
  interest_rate: string;
  term_months: number;
  amortization_type: string;
  status: 'pending_approval' | 'approved' | 'disbursed' | 'fully_paid' | 'rejected' | 'defaulted';
  created_at: string;
  disbursed_at?: string | null;
  maturity_date?: string | null;
  laf_no?: string;
  payment_mode?: string;
  member_no?: string;
  co_maker_name?: string | null;
  account_classification?: string | null;
  purpose?: string | null;
  remarks?: string | null;
  age?: number | string | null;
  date_of_birth?: string | null;
  membership_type?: string | null;
  next_due_date?: string | null;
  first_due_date?: string | null;
  current_month_amortization?: number | string | null;
  current_installment_number?: number | null;
  unpaid_installments_count?: number | null;
  total_installments_count?: number | null;
  remaining_balance?: string | null;
  total_paid?: string | null;
}

// Standard cooperative loan purpose choices and account classifications
const LOAN_PURPOSES = [
  'Education',
  'Medical/Emergency',
  'House Renovation',
  'Utilities',
  'Appliance',
  'Consumption',
  'Business',
  'Special Events',
  'Loan Restructure',
  'Others'
] as const;

const ACCOUNT_CLASSIFICATIONS = ['Non DOSRI', 'DOSRI'] as const;
const PAYMENT_MODES = ['SD 2', 'Hand -in', 'SD 30', 'SD 15'] as const;

// --- Google Drive Spreadsheet Formatters & Helpers ---
const formatSheetDate = (dateVal: string | Date | null | undefined, shortYear = false) => {
  if (!dateVal) return '—';
  try {
    let y: number, m: number, day: number;
    if (dateVal instanceof Date) {
      y = dateVal.getFullYear();
      m = dateVal.getMonth();
      day = dateVal.getDate();
    } else if (typeof dateVal === 'string' && dateVal.includes('-')) {
      const parts = dateVal.split(/[-T :]/);
      if (parts.length >= 3) {
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10) - 1;
        day = parseInt(parts[2], 10);
      } else {
        const dt = new Date(dateVal);
        y = dt.getFullYear();
        m = dt.getMonth();
        day = dt.getDate();
      }
    } else {
      const dt = new Date(dateVal);
      y = dt.getFullYear();
      m = dt.getMonth();
      day = dt.getDate();
    }
    if (isNaN(y) || isNaN(m) || isNaN(day)) return '—';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const yearStr = shortYear ? String(y).slice(-2) : String(y);
    return `${day}-${months[m]}-${yearStr}`;
  } catch {
    return '—';
  }
};

const computeDueDate = (loan: Loan, shortYear = true) => {
  // If loan is not yet disbursed, due date has not started
  if (!loan.disbursed_at && loan.status !== 'disbursed') return '—';

  // If loan is fully paid off, display —
  const isFullyPaid = loan.status === 'fully_paid' || 
    (loan.unpaid_installments_count === 0 && (loan.total_installments_count || 0) > 0) ||
    (loan.disbursed_at && parseFloat(loan.remaining_balance || '0') <= 0 && parseFloat(loan.total_paid || '0') > 0);
  if (isFullyPaid) return '—';

  // 1. Next pending / active installment due date from repayment schedule
  if (loan.next_due_date) return formatSheetDate(loan.next_due_date, shortYear);

  // 2. First due date from repayment schedule
  if (loan.first_due_date) return formatSheetDate(loan.first_due_date, shortYear);

  // 3. Fallback: calculate first due date (1 month after disbursement)
  if (loan.disbursed_at) {
    try {
      const parts = String(loan.disbursed_at).split(/[-T :]/);
      if (parts.length >= 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        const dt = new Date(y, m + 1, d);
        return formatSheetDate(dt, shortYear);
      }
    } catch {
      // fallback
    }
  }

  if (loan.maturity_date) return formatSheetDate(loan.maturity_date, shortYear);
  return '—';
};

const computeMonthlyAmort = (loan: Loan) => {
  const isFullyPaid = loan.status === 'fully_paid' || 
    (loan.unpaid_installments_count === 0 && (loan.total_installments_count || 0) > 0) ||
    (loan.disbursed_at && parseFloat(loan.remaining_balance || '0') <= 0 && parseFloat(loan.total_paid || '0') > 0);
  if (isFullyPaid) return '0.00';

  // Current month amortization from repayment schedule
  if (loan.current_month_amortization !== undefined && loan.current_month_amortization !== null) {
    const curAmt = parseFloat(String(loan.current_month_amortization));
    if (!isNaN(curAmt) && curAmt > 0) {
      return curAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  }

  const principal = parseFloat(loan.principal_amount || '0');
  const term = loan.term_months || 1;
  const rate = (parseFloat(loan.interest_rate || '0')) / 100;
  if (principal <= 0 || term <= 0) return '0.00';
  const totalInterest = principal * rate * term;
  const totalDue = principal + totalInterest;
  const monthly = totalDue / term;
  return monthly.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatBorrowerName = (loan: Loan) => {
  const fName = (loan.first_name || '').trim();
  const lName = (loan.last_name || '').trim();
  const mName = (loan.middle_name || '').trim();

  // Check if first_name already ends with a middle initial like "RAYMOND P." or "MAYETT B"
  const hasInitialInFirst = /\b[A-Za-z]\.?$/.test(fName);

  const parts: string[] = [];
  if (fName) parts.push(fName);

  if (mName && !hasInitialInFirst) {
    const mi = mName.trim();
    parts.push(mi.length === 1 ? `${mi}.` : mi.endsWith('.') ? mi : `${mi.slice(0, 1)}.`);
  }

  if (lName) parts.push(lName);
  if (parts.length > 0) return parts.join(' ').toUpperCase();
  return '—';
};

const formatProductType = (name: string | null | undefined) => {
  if (!name) return 'Regular-Salary';
  const n = name.toLowerCase();
  if (n.includes('cash express')) return 'STL- Cash Express';
  if (n.includes('emergency')) return 'STL- Emergency';
  if (n.includes('special occasion') || n.includes('special events')) return 'STL- Special Occasion';
  if (n.includes('utility')) return 'STL- Utility';
  if (n.includes('calamity')) return 'STL- Calamity';
  if (n.includes('mortuary') || n.includes('columbary')) return 'Special- Mortuary';
  if (n.includes('salary') || n.includes('regular')) return 'Regular-Salary';
  return name;
};

const formatPaymentMode = (mode: string | null | undefined) => {
  if (!mode) return 'SD 2';
  const m = mode.trim();
  const lower = m.toLowerCase().replace(/[-_\s]/g, '');
  if (lower.includes('hand') || lower.includes('hin')) return 'Hand -in';
  if (lower === 'sd2' || lower.includes('sd2')) return 'SD 2';
  if (lower === 'sd30' || lower.includes('sd30')) return 'SD 30';
  if (lower === 'sd15' || lower.includes('sd15')) return 'SD 15';
  if (lower === 'sd') return 'SD 2';
  return m;
};

const resolveAccountClassification = (loan: Loan) => {
  if (loan.account_classification && loan.account_classification.trim()) {
    return loan.account_classification;
  }
  const memType = (loan.membership_type || '').toLowerCase();
  if (memType.includes('dosri') || memType.includes('board') || memType.includes('officer')) {
    return 'DOSRI';
  }
  return 'Non DOSRI';
};

const resolvePurpose = (loan: Loan) => {
  if (loan.purpose && loan.purpose.trim()) return loan.purpose;
  const p = (loan.product_name || '').toLowerCase();
  if (p.includes('emergency')) return 'Medical/Emergency';
  if (p.includes('special occasion')) return 'Special Events';
  if (p.includes('education')) return 'Education';
  if (p.includes('business')) return 'Business';
  return 'Medical/Emergency';
};

const resolveMemberAge = (m: any): string | number => {
  if (!m) return '';
  if (m.age !== null && m.age !== undefined && String(m.age).trim() !== '') {
    const parsed = parseInt(String(m.age), 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  if (m.date_of_birth) {
    try {
      const dob = new Date(m.date_of_birth);
      const diff = Date.now() - dob.getTime();
      const ageDate = new Date(diff);
      const computed = Math.abs(ageDate.getUTCFullYear() - 1970);
      if (!isNaN(computed) && computed > 0 && computed < 120) return computed;
    } catch {
      // fallback
    }
  }
  return '';
};

const formatAge = (loan: Loan) => {
  if (loan.age !== null && loan.age !== undefined && loan.age !== '') {
    const parsed = parseInt(String(loan.age), 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  if (loan.date_of_birth) {
    try {
      const dob = new Date(loan.date_of_birth);
      const diff = Date.now() - dob.getTime();
      const ageDate = new Date(diff);
      const computed = Math.abs(ageDate.getUTCFullYear() - 1970);
      if (!isNaN(computed) && computed > 0 && computed < 120) return computed;
    } catch {
      // fallback
    }
  }
  return '—';
};

const resolveLoanStatus = (loan: Loan) => {
  const isFullyPaid = loan.status === 'fully_paid' || 
    (loan.unpaid_installments_count === 0 && (loan.total_installments_count || 0) > 0) ||
    (loan.disbursed_at && parseFloat(loan.remaining_balance || '0') <= 0 && parseFloat(loan.total_paid || '0') > 0);

  if (isFullyPaid) {
    return { text: 'FULLY PAID', isPaid: true };
  }

  // If remarks indicates payment details like "PAID THRU 26-108" or "C/O DIVIDENDS"
  if (loan.remarks && (
    loan.remarks.toLowerCase().includes('paid thru') || 
    loan.remarks.toLowerCase().includes('c/o dividends') ||
    loan.remarks.toLowerCase().startsWith('paid')
  )) {
    return { text: loan.remarks, isPaid: true };
  }

  // Disbursed loans are ACTIVE
  if (loan.status === 'disbursed' || loan.disbursed_at) {
    return { text: 'ACTIVE', isPaid: false };
  }

  // Not yet disbursed
  if (loan.status === 'approved') {
    return { text: 'APPROVED', isPaid: false };
  }
  if (loan.status === 'pending_approval') {
    return { text: 'PENDING', isPaid: false };
  }
  if (loan.status === 'defaulted') {
    return { text: 'DEFAULTED', isPaid: false };
  }
  if (loan.status === 'rejected') {
    return { text: 'REJECTED', isPaid: false };
  }

  return { text: loan.status ? loan.status.toUpperCase() : 'PENDING', isPaid: false };
};

const LOAN_CATEGORIES = {
  REGULAR: 'Regular Loan',
  STL: 'Short Term Loan or STL',
  SPECIAL: 'Special Loan',
  PRODUCT: 'Product Loan',
};

const getProductCategory = (name: string, explicitCategory?: string) => {
  if (explicitCategory && Object.values(LOAN_CATEGORIES).includes(explicitCategory)) {
    return explicitCategory;
  }
  if (!name) return LOAN_CATEGORIES.REGULAR;
  const lowercaseName = name.toLowerCase();
  // Calamity Loan, Mortuary, and Columbary Loans are strictly Special Loans
  if (
    lowercaseName.includes('calamity') || 
    lowercaseName.includes('special loan') ||
    lowercaseName.includes('mortuary') ||
    lowercaseName.includes('columbary')
  ) {
    return LOAN_CATEGORIES.SPECIAL;
  }
  if (
    lowercaseName.includes('short term') ||
    lowercaseName.includes('stl') ||
    lowercaseName.includes('utility') ||
    lowercaseName.includes('emergency') ||
    lowercaseName.includes('express') ||
    lowercaseName.includes('special occasion')
  ) {
    return LOAN_CATEGORIES.STL;
  }
  if (lowercaseName.includes('product loan')) {
    return LOAN_CATEGORIES.PRODUCT;
  }
  return LOAN_CATEGORIES.REGULAR;
};

const LOAN_DESCRIPTIONS: Record<string, { desc: string; helper?: string }> = {
  'Regular - Salary Loan': {
    desc: 'Regular salary-based credit line with automatic payroll deduction.',
    helper: '₱10,000 to ₱75,000. Maximum term: 1 year (12 months).'
  },
  'Regular - Project Loan': {
    desc: 'Project or entrepreneurial funding for business expansions or asset acquisitions.',
    helper: '₱76,000 to ₱300,000. Maximum term: 2 years (24 months).'
  },
  'Regular Loan - Salary Loan': {
    desc: 'Regular salary-based credit line with automatic payroll deduction.',
    helper: '₱10,000 to ₱75,000. Maximum term: 1 year (12 months).'
  },
  'Regular Loan - Salary Deduction': {
    desc: 'Regular salary-based credit line with automatic payroll deduction.',
    helper: '₱10,000 to ₱75,000. Maximum term: 1 year (12 months).'
  },
  'Regular Loan - Project Loan': {
    desc: 'Project or entrepreneurial funding for business expansions or asset acquisitions.',
    helper: '₱76,000 to ₱300,000. Maximum term: 2 years (24 months).'
  },
  'Special Loan - Mortuary Loan (Columbary Loan)': {
    desc: 'Assistance for funeral, memorial services, and columbarium vault/niche acquisition.',
    helper: '₱10,000 to ₱100,000. Custom interest rate & flexible term duration.'
  },
  'Special Loan - Mortuary Loan': {
    desc: 'Assistance for funeral, memorial services, and columbarium vault/niche acquisition.',
    helper: '₱10,000 to ₱100,000. Custom interest rate & flexible term duration.'
  },
  'Mortuary Loan (Columbary Loan)': {
    desc: 'Assistance for funeral, memorial services, and columbarium vault/niche acquisition.',
    helper: '₱10,000 to ₱100,000. Custom interest rate & flexible term duration.'
  },
  'Special Loan - Calamity Loan': {
    desc: 'Emergency financial assistance released during officially declared State of Calamity.',
    helper: '₱10,000 to ₱50,000. Maximum term: 1-2 years (24 months).'
  },
  'Short Term Loan (STL) - Utility Loan': {
    desc: 'Quick cash relief for paying electricity, water, internet, or other home utilities.',
    helper: 'Fixed amount: ₱3,000. Term: 1 month.'
  },
  'Short Term Loan (STL) - Emergency Loan': {
    desc: 'Emergency funding for medical needs or unplanned urgent expenses.',
    helper: 'Fixed amount: ₱5,000. Term: 1-2 months.'
  },
  'Short Term Loan (STL) - Cash Express': {
    desc: 'Quick cash release to bridge short-term financing gaps.',
    helper: 'Fixed amount: ₱7,000. Term: 1-2 months.'
  },
  'Short Term Loan (STL) - Special Occasion': {
    desc: 'Financial support for seasonal expenses, holidays, and school registration periods.',
    helper: 'Fixed amount: ₱10,000. Term: 1-3 months.'
  }
};

function LoansPageContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const statusParam = searchParams.get('status');

  const isAdmin = user?.role === 'admin';
  const isAdminOrManager = user?.role === 'admin' || user?.role === 'staff' || (user?.role as string) === 'manager';
  const isVerified = isAdminOrManager || user?.profile?.status === 'approved' || user?.profile?.status === 'active' || user?.profile?.is_verified === true;

  const [activeTab, setActiveTab] = useState<'loans' | 'vouchers' | 'payments' | 'repayment_summary' | 'products'>('loans');

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  // Loan Payments State
  const [loanPayments, setLoanPayments] = useState<any[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentsSearch, setPaymentsSearch] = useState('');
  const [paymentsMethodFilter, setPaymentsMethodFilter] = useState('all');
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsPerPage] = useState(15);
  const [selectedPaymentForModal, setSelectedPaymentForModal] = useState<any | null>(null);

  const formatDisplayPaymentMethod = (method?: string, ref?: string) => {
    const m = (method || '').trim();
    const r = (ref || '').trim();

    if (m === 'SD' || m.toLowerCase() === 'salary_deduction' || r === 'SD' || r.toLowerCase() === 'salary_deduction') {
      return { label: 'Salary Deduction', color: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' };
    }
    if (m.toUpperCase() === 'HAND-IN' || m.toUpperCase() === 'HAND -IN' || m.toLowerCase() === 'cash') {
      return { label: 'Cash / Over-The-Counter', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' };
    }
    if (m.toLowerCase().includes('bank') || m.toLowerCase().includes('transfer') || ['bdo', 'mbtc', 'bpi'].includes(m.toLowerCase())) {
      return { label: m.toUpperCase().includes('BANK') ? m : `Bank (${m})`, color: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300' };
    }
    if (m.toLowerCase().includes('check') || m.toLowerCase().includes('pdc')) {
      return { label: 'Check Payment', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' };
    }
    if (m.toLowerCase().includes('paid thru')) {
      return { label: m, color: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300' };
    }
    if (!isNaN(Number(m)) && Number(m) > 0) {
      return { label: 'Salary Deduction', color: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' };
    }
    return { label: m || 'Salary Deduction', color: 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-300' };
  };

  const getCleanReceiptIdentifier = (payment: any) => {
    const ref = (payment?.reference_no || '').trim();
    if (ref && !['SD', 'HAND-IN', 'HAND -IN'].includes(ref.toUpperCase()) && isNaN(Number(ref))) {
      return ref.toUpperCase().startsWith('OR') || ref.toUpperCase().startsWith('RCPT') ? ref : `OR-${ref}`;
    }
    if (ref && !isNaN(Number(ref))) {
      return `OR-${ref}`;
    }
    return `OR-${String(payment?.id || '').slice(0, 8).toUpperCase()}`;
  };

  const loadLoanPayments = useCallback(async () => {
    try {
      setPaymentsLoading(true);
      const params: Record<string, string> = {};
      if (paymentsSearch.trim()) params.search = paymentsSearch.trim();
      if (paymentsMethodFilter && paymentsMethodFilter !== 'all') params.payment_method = paymentsMethodFilter;
      const res = await api.get('/loans/repayments', { params });
      setLoanPayments(res.data.data || []);
      setPaymentsPage(1);
    } catch (err) {
      console.error('Failed to load loan payments:', err);
    } finally {
      setPaymentsLoading(false);
    }
  }, [paymentsSearch, paymentsMethodFilter]);

  useEffect(() => {
    if (activeTab === 'payments') {
      loadLoanPayments();
    }
  }, [activeTab, loadLoanPayments]);

  // Check Voucher Registry state
  const [checkVouchers, setCheckVouchers] = useState<any[]>([]);
  const [cvLoading, setCvLoading] = useState(false);
  const [cvSearch, setCvSearch] = useState('');
  const [cvPage, setCvPage] = useState(1);
  const [cvLimit] = useState(25);
  const [cvTotalCount, setCvTotalCount] = useState(0);
  const [cvTotalPages, setCvTotalPages] = useState(1);

  const loadCheckVouchers = useCallback(async (page = 1, searchOverride?: string) => {
    try {
      setCvLoading(true);
      const searchTerm = searchOverride !== undefined ? searchOverride : cvSearch;
      const params: Record<string, string | number> = { page, limit: cvLimit };
      if (searchTerm.trim()) params.search = searchTerm.trim();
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
  }, [cvSearch, cvLimit]);

  // Live real-time debounced search & instant revert on erase
  useEffect(() => {
    if ((activeTab as any) !== 'vouchers' || !isAdminOrManager) return;

    // If search is empty or erased, instantly revert to original full list
    if (!cvSearch.trim()) {
      setCvPage(1);
      loadCheckVouchers(1, '');
      return;
    }

    // Debounce typing by 250ms so user sees matching vouchers appear as they type
    const timer = setTimeout(() => {
      setCvPage(1);
      loadCheckVouchers(1, cvSearch);
    }, 250);

    return () => clearTimeout(timer);
  }, [cvSearch, activeTab]);

  // Check Voucher Deletion & Selection State
  const [selectedCvIds, setSelectedCvIds] = useState<string[]>([]);
  const [cvToDelete, setCvToDelete] = useState<any | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isClearAllCvModalOpen, setIsClearAllCvModalOpen] = useState(false);
  const [clearAllConfirmText, setClearAllConfirmText] = useState('');
  const [isDeletingCv, setIsDeletingCv] = useState(false);
  // Check Voucher Expansion / Details State
  const [expandedCvIds, setExpandedCvIds] = useState<string[]>([]);
  const [selectedCvForModal, setSelectedCvForModal] = useState<any | null>(null);
  const [printingCvBreakdown, setPrintingCvBreakdown] = useState<any | null>(null);
  const [cvActionFeedback, setCvActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handlePrintCvBreakdown = (cv: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPrintingCvBreakdown(cv);
    const cleanup = () => {
      window.removeEventListener('afterprint', cleanup);
      setPrintingCvBreakdown(null);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const toggleExpandCv = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedCvIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const formatVoucherDescription = (particulars?: string, payee?: string) => {
    const p = (particulars || '').trim();
    if (!p) return 'Loan disbursement';
    return p;
  };

  const formatSignatoryFullName = (name?: string, role: 'prepared' | 'checked' | 'approved' = 'prepared') => {
    const raw = (name || '').trim();
    if (!raw) {
      if (role === 'prepared') return 'CHINNETTE A. LAMOSTE';
      if (role === 'checked') return 'MARILOU LARIOSA';
      if (role === 'approved') return 'MICHELLE M. PABLE';
    }
    const upper = raw.toUpperCase();
    if (role === 'prepared') {
      if (upper === 'LAMOSTE' || upper === 'LAMOSTE, CHINNETTE A.' || upper === 'CHINNETTE LAMOSTE') {
        return 'CHINNETTE A. LAMOSTE';
      }
    }
    if (role === 'approved') {
      if (upper === 'MICHELLE' || upper === 'MICHELLE PABLE' || upper === 'PABLE, MICHELLE M.') {
        return 'MICHELLE M. PABLE';
      }
    }
    if (role === 'checked') {
      if (upper === 'LARIOSA' || upper === 'MARILOU' || upper === 'LARIOSA, MARILOU') {
        return 'MARILOU LARIOSA';
      }
    }
    return raw;
  };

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

  const getCvDisbursedAmount = (cv: any): number => {
    if (!cv) return 0;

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
      // 2. Search for explicit CIB (Cash In Bank) entry representing actual check disbursed
      for (const item of details) {
        const desc = (item.book_of_account || item.description || '').trim();
        if (/^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc)) {
          const creditRaw = item.credit !== null && item.credit !== undefined && item.credit !== '' ? item.credit : null;
          const amtRaw = item.amount !== null && item.amount !== undefined && item.amount !== '' ? item.amount : null;
          const val = creditRaw !== null
            ? parseFloat(String(creditRaw).replace(/,/g, ''))
            : (typeof amtRaw === 'number' ? Math.abs(amtRaw) : Math.abs(parseFloat(String(amtRaw || item.debit || 0).replace(/,/g, ''))));
          if (!isNaN(val) && val > 0) return val;
        }
      }

      // 3. If no explicit CIB row, compute net disbursed: Total Debits minus deductions (other credits)
      let dSum = 0;
      let cSum = 0;
      for (const item of details) {
        const desc = (item.book_of_account || item.description || '').trim();
        if (/^(cib\b|cib[-_\s]|cash\s*in\s*bank|revolving\s*fund\s*-)/i.test(desc)) continue;
        const val = typeof item.amount === 'number' ? item.amount : parseFloat(String(item.amount || item.debit || 0).replace(/,/g, ''));
        const isCredit = item.is_credit === true ||
                         item.isAutoCredit === true ||
                         /^(cib\b|cib[-_\s]|cash\s*in\s*bank)/i.test(desc) ||
                         val < 0 ||
                         (item.credit !== null && item.credit !== undefined && item.credit !== '' && !item.debit);
        if (isCredit) {
          const creditVal = val < 0 ? Math.abs(val) : (item.credit !== null && item.credit !== undefined && item.credit !== '' ? parseFloat(String(item.credit).replace(/,/g, '')) : Math.abs(val));
          if (!isNaN(creditVal)) cSum += creditVal;
        } else if (!isNaN(val) && val > 0) {
          dSum += val;
        }
      }
      if (dSum > 0 && cSum > 0 && dSum >= cSum) {
        return dSum - cSum;
      }
      if (dSum > 0) return dSum;
    }

    return parseFloat(String(cv.amount || 0).replace(/,/g, '')) || 0;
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

    const rows: { description: string; debit: number | null; credit: number | null }[] = [];
    let debitTotal = 0;
    let creditTotal = 0;

    for (const item of details) {
      const val = typeof item.amount === 'number' ? item.amount : parseFloat(item.amount || 0);
      if (val > 0) {
        rows.push({
          description: item.book_of_account || 'Loan Principal',
          debit: val,
          credit: null
        });
        debitTotal += val;
      } else if (val < 0) {
        const creditVal = Math.abs(val);
        rows.push({
          description: item.book_of_account || 'Deduction',
          debit: null,
          credit: creditVal
        });
        creditTotal += creditVal;
      } else if (item.book_of_account) {
        rows.push({
          description: item.book_of_account,
          debit: null,
          credit: null
        });
      }
    }

    return { rows, debitTotal, creditTotal };
  };

  // Check Voucher Modal Edit State
  const [isEditingCvModal, setIsEditingCvModal] = useState(false);
  const [isSavingCvEdit, setIsSavingCvEdit] = useState(false);
  const [isSyncingCvRf, setIsSyncingCvRf] = useState(false);
  const [editCvFormData, setEditCvFormData] = useState<any>({
    id: '',
    voucher_no: '',
    voucher_date: '',
    check_no: '',
    payee: '',
    bank: '',
    date_released: '',
    particulars: '',
    signatories: {
      prepared_by: 'CHINNETTE A. LAMOSTE',
      checked_by: 'MARILOU LARIOSA',
      approved_by: 'MICHELLE M. PABLE',
      received_by: ''
    },
    rows: [] as { description: string; debit: string; credit: string }[]
  });

  const startEditingCv = (cv: any) => {
    const { rows } = getBalancedCvRows(cv);
    setEditCvFormData({
      id: cv.id,
      voucher_no: cv.voucher_no || '',
      voucher_date: cv.voucher_date ? String(cv.voucher_date).split('T')[0] : '',
      check_no: cv.check_no || '',
      payee: cv.payee || cv.payee_name || '',
      bank: cv.bank || '',
      date_released: cv.date_released ? String(cv.date_released).split('T')[0] : '',
      particulars: cv.particulars || '',
      signatories: {
        prepared_by: formatSignatoryFullName(cv.signatories?.prepared_by, 'prepared'),
        checked_by: formatSignatoryFullName(cv.signatories?.checked_by, 'checked'),
        approved_by: formatSignatoryFullName(cv.signatories?.approved_by, 'approved'),
        received_by: cv.signatories?.received_by || ''
      },
      rows: rows.length > 0 ? rows.map(r => ({
        description: r.description,
        debit: r.debit !== null ? String(r.debit) : '',
        credit: r.credit !== null ? String(r.credit) : ''
      })) : [
        { description: 'Loans Receivable- Regular', debit: String(cv.amount || 0), credit: '' }
      ]
    });
    setSelectedCvForModal(cv); // needed so the modal portal renders
    setIsEditingCvModal(true);
  };

  const openCheckVoucherModalByIdOrNo = async (voucherIdOrNo: string, fallbackVoucherNo?: string) => {
    if (!voucherIdOrNo && !fallbackVoucherNo) return;
    try {
      const primary = (voucherIdOrNo || '').trim();
      const secondary = (fallbackVoucherNo || '').trim();

      // Check current in-memory vouchers first
      let cv = checkVouchers.find(v => 
        (primary && (v.id === primary || v.voucher_no === primary)) || 
        (secondary && (v.id === secondary || v.voucher_no === secondary))
      );

      // If not in memory, fetch directly from backend API
      if (!cv) {
        if (primary) {
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(primary);
          const params: Record<string, any> = { limit: 1 };
          if (isUuid) {
            params.id = primary;
          } else {
            params.search = primary;
          }
          const res = await api.get('/accounts/check-vouchers', { params });
          if (res.data?.success && res.data?.data && res.data.data.length > 0) {
            cv = res.data.data[0];
          }
        }

        if (!cv && secondary && secondary !== primary) {
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(secondary);
          const params: Record<string, any> = { limit: 1 };
          if (isUuid) {
            params.id = secondary;
          } else {
            params.search = secondary;
          }
          const res = await api.get('/accounts/check-vouchers', { params });
          if (res.data?.success && res.data?.data && res.data.data.length > 0) {
            cv = res.data.data[0];
          }
        }
      }

      if (cv) {
        router.push(`/dashboard/disbursement?tab=loan&search=${encodeURIComponent(cv.voucher_no || '')}`);
        return;
      }
    } catch (err) {
      console.error('Failed to open check voucher modal:', err);
    }
  };

  // Vice-versa link states & navigation to Revolving Funds
  const [rfTargetSearch, setRfTargetSearch] = useState<string>('');
  const [rfTargetId, setRfTargetId] = useState<string>('');

  const isRevolvingVoucher = (cv: any) => {
    if (!cv) return false;
    if (cv.revolving_fund) return true;
    const desc = ((cv.particulars || '') + ' ' + (cv.folder_name || '')).toLowerCase();
    if (desc.includes('revolving') || desc.includes('replenishment') || /rf\s*#?\s*\d+/i.test(desc)) return true;
    if (cv.details && Array.isArray(cv.details)) {
      return cv.details.some((d: any) => 
        /revolving|replenishment/i.test(d.book_of_account || '') ||
        /revolving|replenishment/i.test(d.particulars || '')
      );
    }
    return false;
  };

  const extractRfNumber = (cv: any) => {
    if (!cv) return '';
    if (cv.revolving_fund?.lf_no) return cv.revolving_fund.lf_no;
    const match = (cv.particulars || '').match(/RF\s*#?\s*(\d+)/i);
    if (match) return `LF-${match[1]}`;
    return '';
  };

  const jumpToRevolvingFund = (rfObj?: any, fallbackLfNo?: string) => {
    setSelectedCvForModal(null);
    setIsEditingCvModal(false);
    const target = rfObj?.lf_no || rfObj?.sheet_name || fallbackLfNo || '';
    router.push(`/dashboard/disbursement?tab=revolving_fund_replenishment&search=${encodeURIComponent(target)}`);
  };

  const handleEditCvRowChange = (index: number, field: 'description' | 'debit' | 'credit', value: string) => {
    setEditCvFormData((prev: any) => {
      const updatedRows = [...prev.rows];
      updatedRows[index] = { ...updatedRows[index], [field]: value };
      return { ...prev, rows: updatedRows };
    });
  };

  const handleEditCvAddRow = () => {
    setEditCvFormData((prev: any) => ({
      ...prev,
      rows: [...prev.rows, { description: '', debit: '', credit: '' }]
    }));
  };

  const handleEditCvRemoveRow = (index: number) => {
    setEditCvFormData((prev: any) => ({
      ...prev,
      rows: prev.rows.filter((_: any, i: number) => i !== index)
    }));
  };

  const calculateEditCvTotals = () => {
    let debitTotal = 0;
    let creditTotal = 0;
    let cibAmount = 0;
    for (const r of editCvFormData.rows || []) {
      const d = parseFloat(r.debit) || 0;
      const c = parseFloat(r.credit) || 0;
      debitTotal += d;
      creditTotal += c;

      const desc = (r.description || '').trim();
      if (/cib\b|cash\s*in\s*bank/i.test(desc)) {
        cibAmount = c || d || 0;
      }
    }

    let disbursed = 0;
    if (cibAmount > 0) {
      disbursed = cibAmount;
    } else {
      const netDiff = Math.max(0, debitTotal - creditTotal);
      disbursed = (debitTotal > 0 && creditTotal > 0) ? netDiff : (debitTotal || creditTotal || 0);
    }

    return { debitTotal, creditTotal, disbursed };
  };

  const handleSaveCvEdit = async () => {
    if (!editCvFormData.id) return;
    try {
      setIsSavingCvEdit(true);
      const { disbursed } = calculateEditCvTotals();

      const detailsToSave: { book_of_account: string; amount: number }[] = [];
      for (const r of editCvFormData.rows) {
        const desc = (r.description || '').trim();
        const d = parseFloat(r.debit) || 0;
        const c = parseFloat(r.credit) || 0;
        if (d > 0) {
          detailsToSave.push({
            book_of_account: desc || 'Disbursed Item',
            amount: d
          });
        }
        if (c > 0) {
          detailsToSave.push({
            book_of_account: desc || 'Deduction',
            amount: -c
          });
        }
        if (d === 0 && c === 0 && desc) {
          detailsToSave.push({
            book_of_account: desc,
            amount: 0
          });
        }
      }

      const payload = {
        voucher_no: editCvFormData.voucher_no,
        voucher_date: editCvFormData.voucher_date || null,
        check_no: editCvFormData.check_no,
        payee: editCvFormData.payee,
        bank: editCvFormData.bank,
        particulars: editCvFormData.particulars,
        date_released: editCvFormData.date_released || null,
        amount: disbursed,
        details: detailsToSave,
        signatories: editCvFormData.signatories
      };

      const res = await api.put(`/accounts/check-vouchers/${editCvFormData.id}`, payload);
      const updatedVoucher = res.data.data;

      setCheckVouchers((prev: any[]) =>
        prev.map(v => (v.id === updatedVoucher.id ? { ...v, ...updatedVoucher } : v))
      );

      setSelectedCvForModal((prev: any) => ({ ...prev, ...updatedVoucher }));
      if (printingCvBreakdown && printingCvBreakdown.id === updatedVoucher.id) {
        setPrintingCvBreakdown((prev: any) => ({ ...prev, ...updatedVoucher }));
      }

      setIsEditingCvModal(false);
      setCvActionFeedback({
        type: 'success',
        message: `Check voucher ${updatedVoucher.voucher_no} updated successfully.`
      });
    } catch (err: any) {
      console.error('Failed to update check voucher:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to update check voucher.'
      });
    } finally {
      setIsSavingCvEdit(false);
    }
  };

  const handleSyncCvRevolvingFund = async () => {
    if (!selectedCvForModal?.id) return;
    try {
      setIsSyncingCvRf(true);
      const res = await api.post(`/accounts/check-vouchers/${selectedCvForModal.id}/sync-revolving-fund`);
      if (res.data?.success && res.data?.data) {
        const updatedCv = res.data.data;
        setSelectedCvForModal(updatedCv);
        setCheckVouchers((prev: any[]) =>
          prev.map(v => (v.id === updatedCv.id ? { ...v, ...updatedCv } : v))
        );
        if (printingCvBreakdown && printingCvBreakdown.id === updatedCv.id) {
          setPrintingCvBreakdown((prev: any) => ({ ...prev, ...updatedCv }));
        }
        setCvActionFeedback({
          type: 'success',
          message: res.data.message || `Amounts synchronized from ${res.data.lf?.lf_no || 'liquidation form'} successfully!`
        });
      }
    } catch (err: any) {
      console.error('Failed to sync check voucher with revolving fund:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to synchronize amounts from Revolving Fund.'
      });
    } finally {
      setIsSyncingCvRf(false);
    }
  };

  const handleAutoFillEditCvFromRf = async () => {
    if (!editCvFormData.id) return;
    try {
      setIsSyncingCvRf(true);
      const res = await api.post(`/accounts/check-vouchers/${editCvFormData.id}/sync-revolving-fund`);
      if (res.data?.success && res.data?.data) {
        const updatedCv = res.data.data;
        const { rows } = getBalancedCvRows(updatedCv);
        setEditCvFormData((prev: any) => ({
          ...prev,
          amount: updatedCv.amount,
          rows: rows.map(r => ({
            description: r.description,
            debit: r.debit !== null ? String(r.debit) : '',
            credit: r.credit !== null ? String(r.credit) : ''
          }))
        }));
        setSelectedCvForModal(updatedCv);
        setCheckVouchers((prev: any[]) =>
          prev.map(v => (v.id === updatedCv.id ? { ...v, ...updatedCv } : v))
        );
        setCvActionFeedback({
          type: 'success',
          message: res.data.message || 'Check Voucher rows auto-populated from linked Liquidation Form!'
        });
      }
    } catch (err: any) {
      console.error('Failed to auto-fill edit rows from RF:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to auto-fill amounts from Revolving Fund.'
      });
    } finally {
      setIsSyncingCvRf(false);
    }
  };

  useEffect(() => {
    if (cvActionFeedback) {
      const timer = setTimeout(() => setCvActionFeedback(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [cvActionFeedback]);

  const toggleSelectCv = (id: string) => {
    setSelectedCvIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllCvs = () => {
    if (selectedCvIds.length === checkVouchers.length && checkVouchers.length > 0) {
      setSelectedCvIds([]);
    } else {
      setSelectedCvIds(checkVouchers.map((cv: any) => cv.id));
    }
  };

  const handleDeleteSingleVoucher = async () => {
    if (!cvToDelete) return;
    try {
      setIsDeletingCv(true);
      await api.delete(`/accounts/check-vouchers/${cvToDelete.id}`);
      setCvActionFeedback({
        type: 'success',
        message: `Check voucher ${cvToDelete.voucher_no || ''} deleted successfully.`
      });
      setSelectedCvIds(prev => prev.filter(id => id !== cvToDelete.id));
      setCvToDelete(null);
      await loadCheckVouchers();
    } catch (err: any) {
      console.error('Failed to delete voucher:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to remove check voucher.'
      });
    } finally {
      setIsDeletingCv(false);
    }
  };

  const handleBulkDeleteVouchers = async () => {
    if (selectedCvIds.length === 0) return;
    try {
      setIsDeletingCv(true);
      const res = await api.post('/accounts/check-vouchers/bulk-delete', { ids: selectedCvIds });
      setCvActionFeedback({
        type: 'success',
        message: res.data?.message || `${selectedCvIds.length} check vouchers deleted successfully.`
      });
      setSelectedCvIds([]);
      setIsBulkDeleteModalOpen(false);
      await loadCheckVouchers();
    } catch (err: any) {
      console.error('Failed to bulk delete vouchers:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to remove selected check vouchers.'
      });
    } finally {
      setIsDeletingCv(false);
    }
  };

  const handleClearAllVouchers = async () => {
    if (clearAllConfirmText.trim().toUpperCase() !== 'DELETE') return;
    try {
      setIsDeletingCv(true);
      const res = await api.post('/accounts/check-vouchers/bulk-delete', { all: true });
      setCvActionFeedback({
        type: 'success',
        message: res.data?.message || 'All check vouchers removed successfully.'
      });
      setSelectedCvIds([]);
      setIsClearAllCvModalOpen(false);
      setClearAllConfirmText('');
      await loadCheckVouchers();
    } catch (err: any) {
      console.error('Failed to clear all vouchers:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to clear check vouchers.'
      });
    } finally {
      setIsDeletingCv(false);
    }
  };

  // Check Voucher Creation State (standardized format matching loan check voucher)
  const [isPurchaseCVOpen, setIsPurchaseCVOpen] = useState(false);
  const [isSavingNewCv, setIsSavingNewCv] = useState(false);
  const [cvVoucherNo, setCvVoucherNo] = useState('');
  const [cvDate, setCvDate] = useState('');
  const [cvReleasedDate, setCvReleasedDate] = useState('');
  const [cvPayee, setCvPayee] = useState('');
  const [cvBankName, setCvBankName] = useState('BDO');
  const [cvCheckNo, setCvCheckNo] = useState('');
  const [cvRemarks, setCvRemarks] = useState('');
  const [cvPreparedBy, setCvPreparedBy] = useState('CHINNETTE A. LAMOSTE');
  const [cvCheckedBy, setCvCheckedBy] = useState('MARILOU LARIOSA');
  const [cvApprovedBy, setCvApprovedBy] = useState('MICHELLE M. PABLE');
  const [cvTransactionRows, setCvTransactionRows] = useState<{ description: string; debit: string; credit: string }[]>([
    { description: '', debit: '', credit: '' }
  ]);

  const getNextVoucherNo = async (targetDate?: string) => {
    try {
      const params = targetDate ? { date: targetDate } : {};
      const res = await api.get('/accounts/check-vouchers/next-number', { params });
      if (res.data?.data?.next_voucher_no) {
        return res.data.data.next_voucher_no;
      }
    } catch (err) {
      console.error('Failed to get next voucher number from server:', err);
    }

    const currentYearPrefix = String(new Date().getFullYear()).slice(-2);
    let highestNum = 266;

    (checkVouchers || []).forEach((v: any) => {
      if (!v || !v.voucher_no) return;
      const str = String(v.voucher_no).trim();
      const match = str.match(/(?:^|[^\d])(\d{2})-(\d+)(?:$|[^\d])/);
      if (match && match[1] === currentYearPrefix) {
        const parsed = parseInt(match[2], 10);
        if (!isNaN(parsed) && parsed > highestNum) {
          highestNum = parsed;
        }
      }
    });

    return `${currentYearPrefix}-${highestNum + 1}`;
  };

  const openPurchaseCVModal = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const yr = String(now.getFullYear()).slice(-2);
    setCvDate(todayIso);
    setCvReleasedDate(todayIso);
    setCvVoucherNo(`${yr}-...`);
    getNextVoucherNo(todayIso).then(nextNo => {
      if (nextNo) setCvVoucherNo(nextNo);
    });
    setCvPayee('');
    setCvBankName('BDO');
    setCvCheckNo('');
    setCvRemarks('');
    setCvPreparedBy('CHINNETTE A. LAMOSTE');
    setCvCheckedBy('MARILOU LARIOSA');
    setCvApprovedBy('MICHELLE M. PABLE');
    setCvTransactionRows([
      { description: '', debit: '', credit: '' }
    ]);
    setIsPurchaseCVOpen(true);
  };

  const handleNewCvRowChange = (idx: number, field: 'description' | 'debit' | 'credit', val: string) => {
    setCvTransactionRows(prev => prev.map((row, i) => i === idx ? { ...row, [field]: val } : row));
  };

  const addNewCvRow = () => {
    setCvTransactionRows(prev => [...prev, { description: '', debit: '', credit: '' }]);
  };

  const removeNewCvRow = (idx: number) => {
    if (cvTransactionRows.length > 1) {
      setCvTransactionRows(prev => prev.filter((_, i) => i !== idx));
    }
  };

  const calculateNewCvTotals = () => {
    let debitTotal = 0;
    let creditTotal = 0;
    let cibAmount = 0;
    for (const r of cvTransactionRows) {
      const d = parseFloat(r.debit) || 0;
      const c = parseFloat(r.credit) || 0;
      debitTotal += d;
      creditTotal += c;

      const desc = (r.description || '').trim();
      if (/cib\b|cash\s*in\s*bank/i.test(desc)) {
        cibAmount = c || d || 0;
      }
    }

    let disbursed = 0;
    if (cibAmount > 0) {
      disbursed = cibAmount;
    } else {
      const netDiff = Math.max(0, debitTotal - creditTotal);
      disbursed = (debitTotal > 0 && creditTotal > 0) ? netDiff : (debitTotal || creditTotal || 0);
    }

    return { debitTotal, creditTotal, disbursed };
  };

  const handleSaveAndSubmitNewCv = async (shouldPrint: boolean = false) => {
    if (!cvPayee.trim() || !cvVoucherNo.trim()) {
      setCvActionFeedback({
        type: 'error',
        message: 'Please provide both a Voucher Number and Payee name.'
      });
      return;
    }

    try {
      setIsSavingNewCv(true);
      const { disbursed } = calculateNewCvTotals();

      const detailsToSave: { book_of_account: string; amount: number }[] = [];
      for (const r of cvTransactionRows) {
        const desc = (r.description || '').trim();
        const d = parseFloat(r.debit) || 0;
        const c = parseFloat(r.credit) || 0;
        if (d > 0) {
          detailsToSave.push({
            book_of_account: desc || 'Disbursed Item',
            amount: d
          });
        }
        if (c > 0) {
          detailsToSave.push({
            book_of_account: desc || 'Deduction',
            amount: -c
          });
        }
        if (d === 0 && c === 0 && desc) {
          detailsToSave.push({
            book_of_account: desc,
            amount: 0
          });
        }
      }

      const payload = {
        voucher_no: cvVoucherNo.trim(),
        voucher_date: cvDate || null,
        check_no: cvCheckNo.trim(),
        payee: cvPayee.trim(),
        bank: cvBankName.trim(),
        particulars: cvRemarks.trim(),
        date_released: cvReleasedDate || null,
        amount: disbursed,
        details: detailsToSave,
        signatories: {
          prepared_by: cvPreparedBy.trim() || 'CHINNETTE A. LAMOSTE',
          checked_by: cvCheckedBy.trim() || 'MARILOU LARIOSA',
          approved_by: cvApprovedBy.trim() || 'MICHELLE M. PABLE'
        }
      };

      const res = await api.post('/accounts/check-vouchers', payload);
      const createdVoucher = res.data.data;

      // Prepend to checkVouchers list
      setCheckVouchers(prev => [createdVoucher, ...prev]);

      setIsPurchaseCVOpen(false);
      setCvActionFeedback({
        type: 'success',
        message: `Check voucher ${createdVoucher.voucher_no} created successfully.`
      });

      if (shouldPrint) {
        handlePrintCvBreakdown(createdVoucher);
      }
    } catch (err: any) {
      console.error('Failed to create check voucher:', err);
      setCvActionFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to create check voucher.'
      });
    } finally {
      setIsSavingNewCv(false);
    }
  };
  const [loans, setLoans] = useState<Loan[]>([]);
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [members, setMembers] = useState<any[]>([]); // for apply dropdown
  const [loansPage, setLoansPage] = useState(1);
  const [loansSearch, setLoansSearch] = useState('');
  const [loansSortBy, setLoansSortBy] = useState('date_desc');
  const [isLoansExpandedAll, setIsLoansExpandedAll] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'payments' || tab === 'products' || tab === 'loans' || tab === 'vouchers') {
      setActiveTab(tab as any);
    } else if (tab === 'revolving_funds' || tab === 'revolving') {
      router.replace('/dashboard/disbursement?tab=revolving_fund_replenishment');
    }
    const searchQ = searchParams.get('search');
    if (searchQ) {
      setLoansSearch(searchQ);
    }
  }, [searchParams, router]);

  // Truncated pagination helper matching Members Directory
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

  // Loading & error state
  const [loansLoading, setLoansLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Renovation KPI summary states
  const [memberMetrics, setMemberMetrics] = useState<any>(null);
  const [adminMetrics, setAdminMetrics] = useState<any>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);

  // Active Loan Details Drawer/Collapsible state
  const [expandedLoanId, setExpandedLoanId] = useState<number | string | null>(null);
  const [loanDetails, setLoanDetails] = useState<any>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Modals state
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isRepaymentModalOpen, setIsRepaymentModalOpen] = useState(false);
  const [isUnverifiedModalOpen, setIsUnverifiedModalOpen] = useState(false);

  // Form Fields: Product
  const [prodName, setProdName] = useState('');
  const [prodInterestRate, setProdInterestRate] = useState('');
  const [prodTermMonths, setProdTermMonths] = useState('');
  const [prodAmortType, setProdAmortType] = useState<'flat_rate' | 'diminishing_balance'>('diminishing_balance');
  const [prodCategory, setProdCategory] = useState<string>(LOAN_CATEGORIES.REGULAR);
  const [prodMinAmount, setProdMinAmount] = useState('');
  const [prodMaxAmount, setProdMaxAmount] = useState('');
  const [productSubmitting, setProductSubmitting] = useState(false);
  const [productError, setProductError] = useState<string | null>(null);

  // Form Fields: Apply
  const [applyMemberId, setApplyMemberId] = useState('');
  const [applyProductId, setApplyProductId] = useState('');
  const [applyAmount, setApplyAmount] = useState(0); // Note: change applyAmount to number
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  // Apply Wizard states matching main dashboard flow
  const [wizardStep, setWizardStep] = useState(1);
  const [selectedLoanCategory, setSelectedLoanCategory] = useState<string>(LOAN_CATEGORIES.REGULAR);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [coMakerName, setCoMakerName] = useState('');
  const [coMakerPhone, setCoMakerPhone] = useState('');
  const [applyTermMonths, setApplyTermMonths] = useState<number>(1);
  const [applyInterestRate, setApplyInterestRate] = useState<string>('2');
  const [applyLafNo, setApplyLafNo] = useState('');
  const [loadingLafNo, setLoadingLafNo] = useState(false);

  // Physical Form Fields (Admin Desk Entry matching Paper Slip)
  const [applyDate, setApplyDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [applyBorrowerName, setApplyBorrowerName] = useState<string>('');
  const [applyAge, setApplyAge] = useState<number | string>('');
  const [applyInvestmentAmount, setApplyInvestmentAmount] = useState<number | string>('');
  const [applyAccountClassification, setApplyAccountClassification] = useState<'Non DOSRI' | 'DOSRI'>('Non DOSRI');
  const [applyPurpose, setApplyPurpose] = useState<string>('Education');
  const [applyCustomPurpose, setApplyCustomPurpose] = useState<string>('');
  const [applyPaymentMode, setApplyPaymentMode] = useState<string>('SD 2');
  const [applyRemarks, setApplyRemarks] = useState<string>('');

  // Dropdown open states for Apply Loan Modal
  const [isApplyAccountDropdownOpen, setIsApplyAccountDropdownOpen] = useState(false);
  const applyAccountDropdownRef = useRef<HTMLDivElement>(null);
  const [isApplyPurposeDropdownOpen, setIsApplyPurposeDropdownOpen] = useState(false);
  const applyPurposeDropdownRef = useRef<HTMLDivElement>(null);
  const [isApplyModeDropdownOpen, setIsApplyModeDropdownOpen] = useState(false);
  const applyModeDropdownRef = useRef<HTMLDivElement>(null);

  // Section 2 Borrower Searchable Dropdown State
  const [isSection2MemberDropdownOpen, setIsSection2MemberDropdownOpen] = useState(false);
  const section2MemberDropdownRef = useRef<HTMLDivElement>(null);
  const [section2MemberSearch, setSection2MemberSearch] = useState('');

  const section2SearchInputRef = useRef<HTMLInputElement>(null);

  const filteredSection2Members = useMemo(() => {
    if (!section2MemberSearch.trim()) return members;
    const term = section2MemberSearch.toLowerCase();
    return members.filter((m: any) => {
      const fullName = `${m.first_name || ''} ${m.middle_name || ''} ${m.last_name || ''}`.toLowerCase();
      const reversedName = `${m.last_name || ''}, ${m.first_name || ''}`.toLowerCase();
      const memberNo = String(m.member_no || '').toLowerCase();
      return fullName.includes(term) || reversedName.includes(term) || memberNo.includes(term);
    });
  }, [members, section2MemberSearch]);

  // Focus search input when Section 2 borrower dropdown opens
  useEffect(() => {
    if (isSection2MemberDropdownOpen) {
      const timer = setTimeout(() => {
        section2SearchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isSection2MemberDropdownOpen]);
  const [updatingLoanFieldId, setUpdatingLoanFieldId] = useState<string | null>(null);

  // Table In-line Edit Lock & Confirmation State
  const [isTableEditLocked, setIsTableEditLocked] = useState(true);
  const [pendingLoanFieldUpdate, setPendingLoanFieldUpdate] = useState<{
    loanId: string | number;
    loanLaf?: string | null;
    borrowerName?: string;
    fieldKey: 'account_classification' | 'purpose' | 'payment_mode';
    fieldName: string;
    oldValue: string;
    newValue: string;
  } | null>(null);

  const handleConfirmLoanFieldUpdate = async () => {
    if (!pendingLoanFieldUpdate) return;
    const { loanId, fieldKey, newValue } = pendingLoanFieldUpdate;
    setPendingLoanFieldUpdate(null);
    await handleQuickUpdateLoan(loanId, { [fieldKey]: newValue });
  };

  // Table Floating Dropdown State (Account, Purpose, Mode)
  const [tableDropdownState, setTableDropdownState] = useState<{
    loanId: string | number;
    type: 'account' | 'purpose' | 'mode';
    rect: { top: number; left: number; bottom: number; width: number };
  } | null>(null);

  const [customPurposeModalLoan, setCustomPurposeModalLoan] = useState<Loan | null>(null);
  const [customPurposeInput, setCustomPurposeInput] = useState('');
  const customPurposeInputRef = useRef<HTMLInputElement>(null);

  // Close Apply Loan custom dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (applyAccountDropdownRef.current && !applyAccountDropdownRef.current.contains(target)) {
        setIsApplyAccountDropdownOpen(false);
      }
      if (applyPurposeDropdownRef.current && !applyPurposeDropdownRef.current.contains(target)) {
        setIsApplyPurposeDropdownOpen(false);
      }
      if (applyModeDropdownRef.current && !applyModeDropdownRef.current.contains(target)) {
        setIsApplyModeDropdownOpen(false);
      }
      if (section2MemberDropdownRef.current && !section2MemberDropdownRef.current.contains(target)) {
        setIsSection2MemberDropdownOpen(false);
      }
    };
    if (isApplyAccountDropdownOpen || isApplyPurposeDropdownOpen || isApplyModeDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isApplyAccountDropdownOpen, isApplyPurposeDropdownOpen, isApplyModeDropdownOpen, isSection2MemberDropdownOpen]);

  // Close custom purpose modal on Escape key
  useEffect(() => {
    if (!customPurposeModalLoan) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCustomPurposeModalLoan(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const timer = setTimeout(() => {
      customPurposeInputRef.current?.focus();
      customPurposeInputRef.current?.select();
    }, 50);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
    };
  }, [customPurposeModalLoan]);

  // Close table floating dropdown on outside click or external scroll
  useEffect(() => {
    if (!tableDropdownState) return;

    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      // If the scroll event originated INSIDE the dropdown list itself, do NOT close!
      if (target && typeof target.closest === 'function' && target.closest('[data-table-dropdown-popover="true"]')) {
        return;
      }
      setTableDropdownState(null);
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('[data-table-dropdown-popover="true"]')) {
        return;
      }
      setTableDropdownState(null);
    };

    const handleResize = () => setTableDropdownState(null);

    const timer = setTimeout(() => {
      document.addEventListener('click', handleClickOutside);
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', handleResize);
    }, 10);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [tableDropdownState]);

  const handleQuickUpdateLoan = async (loanId: number | string, fields: { account_classification?: string; purpose?: string; payment_mode?: string; remarks?: string }) => {
    if (!isAdminOrManager) {
      console.warn('Unauthorized: In-table editing is restricted to administrators and staff.');
      return;
    }
    try {
      const fieldKey = Object.keys(fields)[0];
      setUpdatingLoanFieldId(`${loanId}-${fieldKey}`);
      setLoans((prev) =>
        prev.map((l) => (String(l.id) === String(loanId) ? { ...l, ...fields } : l))
      );
      if (expandedLoanId && String(expandedLoanId) === String(loanId)) {
        setLoanDetails((prev: any) => prev ? { ...prev, ...fields } : prev);
      }
      await api.put(`/loans/${loanId}`, fields);
    } catch (err: any) {
      console.error('Failed to update loan field:', err);
      fetchLoans();
    } finally {
      setUpdatingLoanFieldId(null);
    }
  };
  // Remarks Modal State
  const [remarksModalLoan, setRemarksModalLoan] = useState<Loan | null>(null);
  const [remarksInputVal, setRemarksInputVal] = useState<string>('');
  const [remarksSubmitting, setRemarksSubmitting] = useState<boolean>(false);

  const handleOpenRemarksModal = (loan: Loan, e?: React.MouseEvent) => {
    if (!isAdminOrManager) return;
    if (e) e.stopPropagation();
    setRemarksModalLoan(loan);
    setRemarksInputVal(loan.remarks || '');
  };

  const handleSaveRemarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarksModalLoan) return;
    try {
      setRemarksSubmitting(true);
      await handleQuickUpdateLoan(remarksModalLoan.id, { remarks: remarksInputVal.trim() });
      setRemarksModalLoan(null);
    } catch (err) {
      console.error('Failed to save remarks:', err);
    } finally {
      setRemarksSubmitting(false);
    }
  };
  // Disbursement / Release Date Modal State
  const [disburseDateModalLoan, setDisburseDateModalLoan] = useState<Loan | null>(null);
  const [disburseDateInputVal, setDisburseDateInputVal] = useState<string>('');
  const [disburseDateRecalc, setDisburseDateRecalc] = useState<boolean>(true);
  const [disburseDateActivate, setDisburseDateActivate] = useState<boolean>(true);
  const [disburseDateMarkPaid, setDisburseDateMarkPaid] = useState<boolean>(false);
  const [disburseDateSubmitting, setDisburseDateSubmitting] = useState<boolean>(false);

  const handleOpenDisburseDateModal = (loan: Loan, e?: React.MouseEvent) => {
    if (!isAdminOrManager) return;
    if (e) e.stopPropagation();
    const raw = loan.disbursed_at || '';
    const datePart = raw ? String(raw).slice(0, 10) : '';
    setDisburseDateModalLoan(loan);
    setDisburseDateInputVal(/^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : '');
    setDisburseDateRecalc(true);
    setDisburseDateActivate(loan.status === 'approved' || loan.status === 'pending_approval');
    setDisburseDateMarkPaid(loan.status === 'fully_paid');
  };

  const handleSaveDisburseDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disburseDateModalLoan) return;
    try {
      setDisburseDateSubmitting(true);
      const nextDisbursedAt = disburseDateInputVal ? disburseDateInputVal : null;
      const payload: any = {
        disbursed_at: nextDisbursedAt,
        recalculate_schedules: disburseDateRecalc,
      };
      if (disburseDateRecalc) {
        payload.maturity_date = null;
      }
      if (disburseDateMarkPaid) {
        payload.mark_fully_paid = true;
        payload.status = 'fully_paid';
      } else if (
        disburseDateActivate &&
        nextDisbursedAt &&
        (disburseDateModalLoan.status === 'approved' || disburseDateModalLoan.status === 'pending_approval')
      ) {
        payload.status = 'disbursed';
      }
      await api.put(`/loans/${disburseDateModalLoan.id}`, payload);
      await fetchLoans();
      if (expandedLoanId && String(expandedLoanId) === String(disburseDateModalLoan.id)) {
        try {
          const response = await api.get(`/loans/${disburseDateModalLoan.id}`);
          setLoanDetails(response.data.data);
        } catch (err) {
          console.warn('Failed to refresh expanded loan details:', err);
        }
      }
      setDisburseDateModalLoan(null);
      showDialog('Release Date Updated', 'Disbursement date has been updated successfully.', 'success');
    } catch (err: any) {
      console.error('Failed to save disbursement date:', err);
      showDialog('Update Failed', err.response?.data?.error?.message || 'Failed to update disbursement date.', 'error');
    } finally {
      setDisburseDateSubmitting(false);
    }
  };

  const handleQuickMarkFullyPaid = (loan: Loan, e?: React.MouseEvent) => {
    if (!isAdminOrManager || isTableEditLocked) return;
    if (e) e.stopPropagation();
    const lafDisplay = loan.laf_no ? `LAF #${loan.laf_no}` : `Contract #${String(loan.id).slice(0, 8)}`;
    const borrower = formatBorrowerName(loan);
    showDialog(
      'Mark Loan as Fully Paid',
      `Mark ${lafDisplay} for ${borrower} as Fully Paid? All remaining installments will be marked as paid and remaining balance set to ₱0.00.`,
      'confirm',
      async () => {
        try {
          setUpdatingLoanFieldId(`${loan.id}-status`);
          await api.put(`/loans/${loan.id}`, {
            mark_fully_paid: true,
            status: 'fully_paid',
          });
          await fetchLoans();
          if (expandedLoanId && String(expandedLoanId) === String(loan.id)) {
            try {
              const response = await api.get(`/loans/${loan.id}`);
              setLoanDetails(response.data.data);
            } catch (err) {
              console.warn('Failed to refresh expanded loan details:', err);
            }
          }
          showDialog('Loan Marked Fully Paid', `${lafDisplay} for ${borrower} is now marked as Fully Paid.`, 'success');
        } catch (err: any) {
          console.error('Failed to mark loan fully paid:', err);
          showDialog('Update Failed', err.response?.data?.error?.message || 'Failed to mark loan as fully paid.', 'error');
        } finally {
          setUpdatingLoanFieldId(null);
        }
      },
      'Mark Fully Paid',
      'Cancel'
    );
  };
  const [applyServiceFee, setApplyServiceFee] = useState<string>('100');
  const [applyInsurance, setApplyInsurance] = useState<string>('11');
  const [applyFixedDeposit, setApplyFixedDeposit] = useState<string>('0');
  const [applyPrevBalance, setApplyPrevBalance] = useState<string>('0');
  const [selectedPrevLoanId, setSelectedPrevLoanId] = useState<string>('');
  const [prevLoanDeductions, setPrevLoanDeductions] = useState<Array<{ id: string; loanId: string; amount: string }>>([
    { id: 'pld-1', loanId: '', amount: '0' }
  ]);
  const [openPrevLoanDropdownId, setOpenPrevLoanDropdownId] = useState<string | null>(null);
  const prevLoanSectionRef = useRef<HTMLDivElement>(null);
  const [memberActiveLoans, setMemberActiveLoans] = useState<any[]>([]);
  const [loadingMemberActiveLoans, setLoadingMemberActiveLoans] = useState<boolean>(false);
  // Multi-Loan Fines & Interest selection (3-5 rows supported)
  const [finesDeductions, setFinesDeductions] = useState<Array<{ id: string; loanId: string; amount: string }>>([
    { id: 'fines-1', loanId: '', amount: '0' }
  ]);
  const [interestDeductions, setInterestDeductions] = useState<Array<{ id: string; loanId: string; amount: string }>>([
    { id: 'int-1', loanId: '', amount: '0' }
  ]);
  const [openFinesDropdownId, setOpenFinesDropdownId] = useState<string | null>(null);
  const [openInterestDropdownId, setOpenInterestDropdownId] = useState<string | null>(null);
  const finesSectionRef = useRef<HTMLDivElement>(null);
  const interestSectionRef = useRef<HTMLDivElement>(null);
  const [applyScheduleAmounts, setApplyScheduleAmounts] = useState<Record<number, string>>({});

  // Animated Member Selector Dropdown State
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);
  const [memberDropdownSearch, setMemberDropdownSearch] = useState('');
  const memberDropdownRef = useRef<HTMLDivElement>(null);
  const memberSearchInputRef = useRef<HTMLInputElement>(null);

  // Close member dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (memberDropdownRef.current && !memberDropdownRef.current.contains(event.target as Node)) {
        setIsMemberDropdownOpen(false);
      }
    };
    if (isMemberDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMemberDropdownOpen]);

  // Animated Previous Loan Selector Dropdown State
  const [isPrevLoanDropdownOpen, setIsPrevLoanDropdownOpen] = useState(false);
  const prevLoanDropdownRef = useRef<HTMLDivElement>(null);

  // Close prev loan dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (prevLoanDropdownRef.current && !prevLoanDropdownRef.current.contains(event.target as Node)) {
        setIsPrevLoanDropdownOpen(false);
      }
    };
    if (isPrevLoanDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isPrevLoanDropdownOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isMemberDropdownOpen) {
      const timer = setTimeout(() => {
        memberSearchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isMemberDropdownOpen]);

  const filteredBorrowerMembers = useMemo(() => {
    if (!memberDropdownSearch.trim()) return members;
    const q = memberDropdownSearch.toLowerCase();
    return members.filter((m: any) => {
      const fullName = `${m.first_name || ''} ${m.middle_name || ''} ${m.last_name || ''}`.toLowerCase();
      const reversedName = `${m.last_name || ''}, ${m.first_name || ''}`.toLowerCase();
      const memberNo = String(m.member_no || '').toLowerCase();
      return fullName.includes(q) || reversedName.includes(q) || memberNo.includes(q);
    });
  }, [members, memberDropdownSearch]);

  const selectedMemberObj = useMemo(() => {
    return members.find((m: any) => String(m.id) === String(applyMemberId));
  }, [members, applyMemberId]);

  const handleSelectMember = (newMemId: string) => {
    setApplyMemberId(newMemId);
    setIsMemberDropdownOpen(false);
    setMemberDropdownSearch('');
    if (newMemId) {
      if (!selectedProduct) {
        const catProducts = products.filter(p => getProductCategory(p.name, p.category) === selectedLoanCategory);
        if (catProducts.length > 0) {
          setSelectedProduct(catProducts[0]);
          const defAmt = isAdminOrManager ? (parseFloat(catProducts[0].min_amount) || 5000) : parseFloat(catProducts[0].min_amount);
          setApplyAmount(defAmt);
          const defTerm = catProducts[0].term_months >= 2 && selectedLoanCategory === LOAN_CATEGORIES.STL ? 2 : catProducts[0].term_months;
          setApplyTermMonths(defTerm);
        }
      }
      const mem = members.find((m: any) => String(m.id) === String(newMemId));
      if (mem) {
        const computedName = [mem.first_name, mem.middle_name, mem.last_name].filter(Boolean).join(' ');
        setApplyBorrowerName(computedName);
        const autoAge = resolveMemberAge(mem);
        if (autoAge) setApplyAge(autoAge);
        if (mem.share_capital_balance !== undefined) {
          setApplyInvestmentAmount(mem.share_capital_balance);
        }
      }
    } else {
      setSelectedProduct(null);
      setApplyBorrowerName('');
      setApplyAge('');
      setApplyInvestmentAmount('');
    }
  };

  // LAF Assign/Edit Modal (Admin & Staff only)
  const [lafModalLoan, setLafModalLoan] = useState<any | null>(null);
  const [lafInputVal, setLafInputVal] = useState('');
  const [lafModalSubmitting, setLafModalSubmitting] = useState(false);
  const [lafModalError, setLafModalError] = useState<string | null>(null);

  // State of Calamity toggle
  const [isCalamityDeclared, setIsCalamityDeclared] = useState(false);

  // Selected Member CBU & details
  const [selectedMemberSummary, setSelectedMemberSummary] = useState<any>(null);
  const [loadingMemberSummary, setLoadingMemberSummary] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);

  // Form Fields: Repayment
  const [repayLoanId, setRepayLoanId] = useState('');
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState('Cash');
  const [repayRefNo, setRepayRefNo] = useState('');
  const [repaySubmitting, setRepaySubmitting] = useState(false);
  const [repayError, setRepayError] = useState<string | null>(null);

  // Loan Approval & Deductions Modal State
  const [approvalModalLoan, setApprovalModalLoan] = useState<any>(null);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);

  const openApprovalModal = (loanItem: any, details?: any) => {
    const combined = { ...loanItem, ...(details || {}) };
    setApprovalModalLoan(combined);
    setIsApprovalModalOpen(true);
  };

  const handleApprovalSuccess = async (updatedLoan: any, message: string) => {
    showDialog('Success', message, 'success');
    fetchLoans();
    if (expandedLoanId && updatedLoan?.id && String(expandedLoanId) === String(updatedLoan.id)) {
      try {
        const response = await api.get(`/loans/${updatedLoan.id}`);
        setLoanDetails(response.data.data);
      } catch (err) {
        console.warn('Failed to refresh expanded loan details:', err);
      }
    }
  };

  // Print & Document Generation States
  const [printLoan, setPrintLoan] = useState<any>(null);
  const [printPayment, setPrintPayment] = useState<any>(null);
  const [printMode, setPrintMode] = useState<'voucher' | 'schedule' | 'receipt' | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [downloadingPaymentId, setDownloadingPaymentId] = useState<string | number | null>(null);
  const [includeGuarantor, setIncludeGuarantor] = useState(true);

  // Voucher Template State Fields (Matching UC-METC Standard Format)
  const [voucherNo, setVoucherNo] = useState('');
  const [voucherDate, setVoucherDate] = useState('');
  const [printedDate, setPrintedDate] = useState('');
  const [bankName, setBankName] = useState('BDO');
  const [checkNo, setCheckNo] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [voucherDescription, setVoucherDescription] = useState('');
  const [preparedBy, setPreparedBy] = useState('CHINNETTE A. LAMOSTE');
  const [checkedBy, setCheckedBy] = useState('MARILOU LARIOSA');
  const [approvedBy, setApprovedBy] = useState('MICHELLE M. PABLE');
  const [releasedBy, setReleasedBy] = useState('Michelle Pable');
  const [voucherId, setVoucherId] = useState<string | null>(null);
  const [isSavingVoucherModal, setIsSavingVoucherModal] = useState(false);
  const [voucherModalFeedback, setVoucherModalFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Voucher Breakdown Rows
  const [voucherRows, setVoucherRows] = useState<{ description: string; debit: string; credit: string }[]>([]);

  const voucherDebitTotal = useMemo(() => {
    return voucherRows.reduce((sum, r) => sum + (parseFloat(r.debit) || 0), 0);
  }, [voucherRows]);

  const voucherCreditTotal = useMemo(() => {
    return voucherRows.reduce((sum, r) => sum + (parseFloat(r.credit) || 0), 0);
  }, [voucherRows]);

  const voucherDisbursedAmount = useMemo(() => {
    let cibAmount = 0;
    for (const r of voucherRows) {
      const desc = (r.description || '').trim();
      if (/\bcib|cash\s*in\s*bank|\b(metrobank|mbtc|bdo)\b/i.test(desc)) {
        const c = parseFloat(r.credit) || 0;
        const d = parseFloat(r.debit) || 0;
        cibAmount += (c > 0 ? c : d);
      }
    }

    if (cibAmount > 0) {
      return cibAmount;
    }

    const netDiff = Math.max(0, voucherDebitTotal - voucherCreditTotal);
    return (voucherDebitTotal > 0 && voucherCreditTotal > 0) ? netDiff : (voucherDebitTotal || voucherCreditTotal || 0);
  }, [voucherRows, voucherDebitTotal, voucherCreditTotal]);

  const voucherNetTakeHome = voucherDisbursedAmount;

  const cleanCvNumber = (vNo: string) => {
    if (!vNo) return '';
    return vNo.replace(/^CV\s*#?/i, '').trim();
  };

  const formatVoucherDateDisplay = (dateVal: string | Date | undefined) => {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  };

  const formatVoucherDateTime = (dateVal: string | Date | undefined) => {
    if (!dateVal) return 'N/A';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const formatBorrowerFullName = (loan: any) => {
    if (!loan) return '';
    const first = (loan.first_name || '').trim();
    const middle = (loan.middle_name || '').trim();
    const last = (loan.last_name || '').trim();

    if (first || last) {
      // If first_name already ends with a middle initial (e.g. "GIRLGRACE A."), avoid duplicating middle name
      const alreadyHasMiddleInitial = /\s+[A-Za-z]\.?$/.test(first);
      const middlePart = (!alreadyHasMiddleInitial && middle) ? middle : '';
      return [first, middlePart, last].filter(Boolean).join(' ').trim();
    }

    if (loan.borrower_name) {
      const raw = String(loan.borrower_name).trim();
      if (raw.includes(',')) {
        const parts = raw.split(',').map((s: string) => s.trim());
        const lName = parts[0];
        const fName = parts.slice(1).join(' ').trim();
        return `${fName} ${lName}`.trim();
      }
      return raw;
    }
    return 'Borrower';
  };

  const openVoucherModal = (loanObj: any) => {
    setPrintLoan(loanObj);
    setPrintMode('voucher');
    setIsPrintModalOpen(true);
    setVoucherId(null);
    setVoucherModalFeedback(null);

    const yearSuffix = new Date().getFullYear().toString().slice(-2);
    setVoucherNo(`${yearSuffix}-...`);
    getNextVoucherNo().then(nextNo => {
      if (nextNo) setVoucherNo(prev => prev.endsWith('...') ? nextNo : prev);
    });

    setCheckNo(loanObj.check_no || '');
    setBankName(loanObj.bank || 'BDO');

    const fullName = formatBorrowerFullName(loanObj);
    setPayeeName(fullName.toUpperCase());

    const rawDate = loanObj.disbursement_date || loanObj.disbursed_at || loanObj.created_at || new Date();
    const d = new Date(rawDate);
    const pad = (n: number) => String(n).padStart(2, '0');
    const localDateStr = !isNaN(d.getTime())
      ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      : `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setVoucherDate(localDateStr);

    const defaultDesc = loanObj.purpose
      ? `Balance Settlement / Loan Proceeds - ${loanObj.product_name} (${loanObj.purpose})`
      : `Loan Proceeds for ${loanObj.product_name || 'Loan'} (LAF #${loanObj.laf_no || String(loanObj.id).slice(0, 8)})`;
    setVoucherDescription(defaultDesc);
    const initialBookOfAccount = 'Accounts Payable';
    setPreparedBy('CHINNETTE A. LAMOSTE');
    setCheckedBy('MARILOU LARIOSA');
    setApprovedBy('MICHELLE M. PABLE');

    let deds: any[] = [];
    if (loanObj.deductions_breakdown) {
      try {
        deds = typeof loanObj.deductions_breakdown === 'string'
          ? JSON.parse(loanObj.deductions_breakdown)
          : loanObj.deductions_breakdown;
      } catch {}
    }
    const initialRows: { description: string; debit: string; credit: string }[] = [
      {
        description: initialBookOfAccount,
        debit: loanObj.principal_amount ? String(parseFloat(loanObj.principal_amount)) : '',
        credit: ''
      }
    ];
    if (Array.isArray(deds)) {
      for (const d of deds) {
        if (d && d.name) {
          initialRows.push({
            description: `Less: ${d.name}`,
            debit: '',
            credit: d.amount ? String(parseFloat(d.amount)) : ''
          });
        }
      }
    }
    setVoucherRows(initialRows);
    setPrintedDate(new Date().toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }));

    // Asynchronously check if a saved check voucher exists for this loan
    (async () => {
      try {
        const cleanLaf = (loanObj.laf_no || '').replace(/^LAF\s*#?/i, '').trim();
        const borrowerLast = (loanObj.last_name || '').trim().toLowerCase();
        const res = await api.get('/accounts/check-vouchers', {
          params: { search: cleanLaf || loanObj.last_name || '', limit: 10 }
        });
        const vouchersList: any[] = res.data?.data || [];
        const match =
          vouchersList.find((v: any) => v.loan_id === loanObj.id) ||
          vouchersList.find((v: any) => {
            if (!cleanLaf) return false;
            const part = String(v.particulars || '').toLowerCase();
            const payee = String(v.payee || '').toLowerCase();
            const hasLafRef = part.includes(`laf #${cleanLaf.toLowerCase()}`) || part.includes(`laf ${cleanLaf.toLowerCase()}`);
            const sameVoucherAndBorrower =
              (v.voucher_no === cleanLaf || v.voucher_no === `CV-${cleanLaf}`) &&
              Boolean(borrowerLast) &&
              payee.includes(borrowerLast);
            return hasLafRef || sameVoucherAndBorrower;
          });
        if (match) {
          setVoucherId(match.id);
          if (match.voucher_no) setVoucherNo(match.voucher_no);
          if (match.check_no) setCheckNo(match.check_no);
          if (match.bank) setBankName(match.bank);
          if (match.payee) setPayeeName(match.payee);
          if (match.particulars) setVoucherDescription(match.particulars);
          if (match.voucher_date) {
            const vd = new Date(match.voucher_date);
            if (!isNaN(vd.getTime())) {
              setVoucherDate(`${vd.getFullYear()}-${pad(vd.getMonth() + 1)}-${pad(vd.getDate())}`);
            }
          }
          if (match.signatories) {
            const sigs = typeof match.signatories === 'string' ? JSON.parse(match.signatories) : match.signatories;
            if (sigs.prepared_by) setPreparedBy(formatSignatoryFullName(sigs.prepared_by, 'prepared'));
            if (sigs.checked_by) setCheckedBy(formatSignatoryFullName(sigs.checked_by, 'checked'));
            if (sigs.approved_by) setApprovedBy(formatSignatoryFullName(sigs.approved_by, 'approved'));
          }
          if (match.details) {
            const dets = typeof match.details === 'string' ? JSON.parse(match.details) : match.details;
            if (Array.isArray(dets) && dets.length > 0) {
              const loadedRows = dets.map((item: any) => {
                const amt = typeof item.amount === 'number' ? item.amount : parseFloat(item.amount || 0);
                return {
                  description: item.book_of_account || item.description || '',
                  debit: amt > 0 ? String(amt) : '',
                  credit: amt < 0 ? String(Math.abs(amt)) : ''
                };
              });
              setVoucherRows(loadedRows);
            }
          }
        }
      } catch (err) {
        console.warn('Could not query check voucher for loan:', err);
      }
    })();
  };

  const handleSaveVoucherModal = async () => {
    if (!voucherNo.trim()) {
      setVoucherModalFeedback({ type: 'error', message: 'Voucher number is required.' });
      return;
    }
    if (!payeeName.trim()) {
      setVoucherModalFeedback({ type: 'error', message: 'Payee name is required.' });
      return;
    }

    try {
      setIsSavingVoucherModal(true);
      setVoucherModalFeedback(null);

      const detailsToSave: { book_of_account: string; amount: number }[] = [];
      for (const r of voucherRows) {
        const desc = (r.description || '').trim();
        const d = parseFloat(r.debit) || 0;
        const c = parseFloat(r.credit) || 0;
        if (d > 0) {
          detailsToSave.push({ book_of_account: desc || 'Disbursed Item', amount: d });
        } else if (c > 0) {
          detailsToSave.push({ book_of_account: desc || 'Deduction', amount: -c });
        } else if (desc) {
          detailsToSave.push({ book_of_account: desc, amount: 0 });
        }
      }

      const prodName = printLoan?.product_name || 'Loan';
      const isSpecial = /special|calamity/i.test(prodName);
      const isStl = !isSpecial && /stl|short\s*term/i.test(prodName);
      const isProduct = !isSpecial && !isStl && (printLoan?.product_category === LOAN_CATEGORIES.PRODUCT || /product\s*loan/i.test(prodName));
      const folderName = isSpecial ? 'Special Loans' : isStl ? 'Short Term Loans' : isProduct ? 'Product Loans' : 'Regular Loans';

      const payload: any = {
        loan_id: printLoan?.id || null,
        voucher_no: voucherNo.trim(),
        voucher_date: voucherDate || null,
        check_no: checkNo.trim(),
        payee: payeeName.trim(),
        bank: bankName.trim() || 'BDO',
        particulars: voucherDescription.trim(),
        amount: voucherDisbursedAmount,
        folder_name: folderName,
        status: printLoan?.status === 'disbursed' || printLoan?.status === 'fully_paid' ? 'filed' : 'for release',
        details: detailsToSave,
        signatories: {
          prepared_by: formatSignatoryFullName(preparedBy, 'prepared'),
          checked_by: formatSignatoryFullName(checkedBy, 'checked'),
          approved_by: formatSignatoryFullName(approvedBy, 'approved')
        }
      };

      let savedVoucher: any = null;
      if (voucherId) {
        const res = await api.put(`/accounts/check-vouchers/${voucherId}`, payload);
        savedVoucher = res.data?.data;
      } else {
        const res = await api.post('/accounts/check-vouchers', payload);
        savedVoucher = res.data?.data;
        if (savedVoucher?.id) {
          setVoucherId(savedVoucher.id);
        }
        if (savedVoucher?.voucher_no) {
          setVoucherNo(savedVoucher.voucher_no);
        }
      }

      if (savedVoucher) {
        setCheckVouchers((prev: any[]) => {
          const idx = prev.findIndex(v => v.id === savedVoucher.id);
          if (idx >= 0) {
            return prev.map(v => v.id === savedVoucher.id ? { ...v, ...savedVoucher } : v);
          }
          return [savedVoucher, ...prev];
        });
      }

      if (printLoan?.id) {
        setLoans(prev => prev.map(l => l.id === printLoan.id ? { ...l, check_no: checkNo.trim(), bank: bankName.trim() } : l));
      }

      setVoucherModalFeedback({
        type: 'success',
        message: 'Check voucher saved successfully!'
      });
    } catch (err: any) {
      console.error('Failed to save check voucher:', err);
      setVoucherModalFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to save check voucher.'
      });
    } finally {
      setIsSavingVoucherModal(false);
    }
  };

  const openPrintAmortizationModal = async (loanObj: any) => {
    if (!loanObj) return;
    if (loanObj.schedule && loanObj.schedule.length > 0) {
      setPrintLoan(loanObj);
      setPrintMode('schedule');
      setIsPrintModalOpen(true);
      const hasCoMaker = Boolean(loanObj.co_maker_name && loanObj.co_maker_name.trim());
      setCoMakerName(loanObj.co_maker_name || '');
      setIncludeGuarantor(hasCoMaker);
      return;
    }

    try {
      const res = await api.get(`/loans/${loanObj.id}`);
      const full = res.data.data;
      setPrintLoan(full);
      setPrintMode('schedule');
      setIsPrintModalOpen(true);
      const hasCoMaker = Boolean(full.co_maker_name && full.co_maker_name.trim());
      setCoMakerName(full.co_maker_name || '');
      setIncludeGuarantor(hasCoMaker);
    } catch (err) {
      console.error('Failed to load schedule for print modal:', err);
      setPrintLoan(loanObj);
      setPrintMode('schedule');
      setIsPrintModalOpen(true);
    }
  };

  const openReceiptModal = (loanObj: any, paymentObj: any) => {
    setPrintLoan(loanObj);
    setPrintPayment(paymentObj);
    setPrintMode('receipt');
    setIsPrintModalOpen(true);
  };

  const closePrintModal = () => {
    setIsPrintModalOpen(false);
    setPrintMode(null);
    setPrintLoan(null);
    setPrintPayment(null);
  };

  // Excel Export Functions
  const exportLoansToExcel = () => {
    if (!isAdminOrManager || !loans || loans.length === 0) return;

    const excelData = loans.map((l) => ({
      'LAF NO.': l.laf_no || '—',
      'BORROWER': formatBorrowerName(l),
      'Account': resolveAccountClassification(l),
      'Age': formatAge(l),
      'Purpose': resolvePurpose(l),
      'DATE APPLIED': formatSheetDate(l.created_at),
      'Applied Amount': parseFloat(l.principal_amount || '0'),
      'TYPE': formatProductType(l.product_name),
      'Mode': formatPaymentMode(l.payment_mode),
      'RELEASE DATE': formatSheetDate(l.disbursed_at),
      'TERM': l.term_months || '—',
      'DUE DATE': computeDueDate(l, true),
      'Monthly Amortization': parseFloat(computeMonthlyAmort(l).replace(/,/g, '')),
      'STATUS': resolveLoanStatus(l).text,
      'REMARKS': l.remarks || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Loan Tracker');
    XLSX.writeFile(workbook, `UC_COOP_Loan_Tracker_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportPaymentsToExcel = () => {
    if (!loanPayments || loanPayments.length === 0) return;

    const excelData = loanPayments.map((p) => ({
      'Receipt / OR No': `OR-${new Date(p.payment_date).getFullYear()}-${String(p.id).padStart(6, '0')}`,
      'Payment Date': p.payment_date ? new Date(p.payment_date).toLocaleDateString() : 'N/A',
      'Borrower Name': `${p.last_name || ''}, ${p.first_name || ''} ${p.middle_name ? p.middle_name[0] + '.' : ''}`.trim() || 'N/A',
      'Member No': p.member_no || 'N/A',
      'Loan ID': `#${p.loan_id}`,
      'LAF No': p.laf_no || '—',
      'Loan Product': p.product_name || 'N/A',
      'Payment Method': p.payment_method || 'Cash',
      'Reference / Check No': p.reference_no || '—',
      'Total Amount Paid (PHP)': parseFloat(p.amount || 0),
      'Principal Allocated (PHP)': parseFloat(p.principal_paid || 0),
      'Interest Allocated (PHP)': parseFloat(p.interest_paid || 0),
      'Recorded At': p.created_at ? new Date(p.created_at).toLocaleString() : 'N/A',
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Loan Payments');
    XLSX.writeFile(workbook, `UC_COOP_Loan_Payments_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleViewPaymentReceipt = (payment: any) => {
    const loanObj = {
      id: payment.loan_id,
      first_name: payment.first_name,
      last_name: payment.last_name,
      member_no: payment.member_no,
      member_id: payment.member_id,
      product_name: payment.product_name,
      laf_no: payment.laf_no,
      principal_amount: payment.principal_amount,
      remaining_balance: payment.remaining_balance,
    };
    const paymentObj = {
      id: payment.id,
      loan_id: payment.loan_id,
      amount: payment.amount,
      payment_date: payment.payment_date,
      payment_method: payment.payment_method,
      reference_no: payment.reference_no,
      principal_paid: payment.principal_paid,
      interest_paid: payment.interest_paid,
    };
    openReceiptModal(loanObj, paymentObj);
  };

  const handleDownloadPaymentReceipt = (payment: any) => {
    const loanObj = {
      id: payment.loan_id,
      first_name: payment.first_name,
      last_name: payment.last_name,
      member_no: payment.member_no,
      member_id: payment.member_id,
      product_name: payment.product_name,
      laf_no: payment.laf_no,
      principal_amount: payment.principal_amount,
      remaining_balance: payment.remaining_balance,
    };
    const paymentObj = {
      id: payment.id,
      loan_id: payment.loan_id,
      amount: payment.amount,
      payment_date: payment.payment_date,
      payment_method: payment.payment_method,
      reference_no: payment.reference_no,
      principal_paid: payment.principal_paid,
      interest_paid: payment.interest_paid,
    };
    downloadReceipt(loanObj, paymentObj);
  };

  const exportSingleLoanScheduleToExcel = (loanDetailsObj: any) => {
    if (!loanDetailsObj || !loanDetailsObj.schedule) return;

    const summaryData = [
      { Parameter: 'Loan ID', Value: `#${loanDetailsObj.id}` },
      { Parameter: 'Borrower', Value: `${loanDetailsObj.last_name || ''}, ${loanDetailsObj.first_name || ''}`.trim() },
      { Parameter: 'Product', Value: loanDetailsObj.product_name || 'N/A' },
      { Parameter: 'Principal Amount', Value: `PHP ${parseFloat(loanDetailsObj.principal_amount).toLocaleString()}` },
      { Parameter: 'Interest Rate', Value: `${parseFloat(loanDetailsObj.interest_rate)}% p.a.` },
      { Parameter: 'Term', Value: `${loanDetailsObj.term_months} Months` },
      { Parameter: 'Amortization Type', Value: loanDetailsObj.amortization_type?.replace('_', ' ').toUpperCase() },
      { Parameter: 'Status', Value: loanDetailsObj.status?.toUpperCase() },
      { Parameter: 'Disbursement Date', Value: loanDetailsObj.disbursement_date ? new Date(loanDetailsObj.disbursement_date).toLocaleDateString() : 'N/A' },
      {}
    ];

    let runningBal = parseFloat(loanDetailsObj.principal_amount);
    const scheduleRows = loanDetailsObj.schedule.map((sch: any) => {
      const schTotalDue = parseFloat(sch.principal_due) + parseFloat(sch.interest_due);
      runningBal = Math.round((runningBal - parseFloat(sch.principal_due)) * 100) / 100;
      return {
        'Month': sch.installment_number,
        'Principal Due (PHP)': parseFloat(sch.principal_due),
        'Interest Due (PHP)': parseFloat(sch.interest_due),
        'Total Due (PHP)': schTotalDue,
        'Remaining Balance (PHP)': Math.max(0, runningBal),
        'Principal Paid (PHP)': parseFloat(sch.principal_paid),
        'Interest Paid (PHP)': parseFloat(sch.interest_paid),
        'Due Date': new Date(sch.due_date).toLocaleDateString(),
        'Status': sch.status?.toUpperCase()
      };
    });

    const workbook = XLSX.utils.book_new();

    // Schedule sheet
    const scheduleWs = XLSX.utils.json_to_sheet(scheduleRows);
    XLSX.utils.book_append_sheet(workbook, scheduleWs, 'Amortization Schedule');

    // Summary sheet
    const summaryWs = XLSX.utils.json_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(workbook, summaryWs, 'Loan Summary');

    XLSX.writeFile(workbook, `Loan_#${loanDetailsObj.id}_Amortization_Schedule.xlsx`);
  };

  const handlePrint = () => {
    setPrintedDate(new Date().toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }));
    // Dismiss the modal immediately so the user knows it's currently printing
    setIsPrintModalOpen(false);
    const cleanup = () => {
      window.removeEventListener('afterprint', cleanup);
      setPrintMode(null);
      setPrintLoan(null);
      setPrintPayment(null);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const downloadReceipt = async (loanObj: any, paymentObj: any) => {
    try {
      setDownloadingPaymentId(paymentObj.id);
      const html2canvas = (await import('html2canvas-pro')).default;
      const receiptNo = `OR-${new Date(paymentObj.payment_date).getFullYear()}-${String(paymentObj.id).padStart(6, '0')}`;

      // If print state is not already set to this receipt, temporarily set it to render print-section in DOM
      const alreadyConfigured = printLoan?.id === loanObj.id && printPayment?.id === paymentObj.id && printMode === 'receipt';

      if (!alreadyConfigured) {
        setPrintLoan(loanObj);
        setPrintPayment(paymentObj);
        setPrintMode('receipt');
        // Wait for React state updates to reflect in the DOM
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      const printEl = document.getElementById('print-section');
      if (!printEl) {
        console.error('Print element not found in DOM');
        if (!alreadyConfigured) {
          setPrintLoan(null);
          setPrintPayment(null);
          setPrintMode(null);
        }
        return;
      }

      // Clone the print element so we can modify it for off-screen rendering
      const clone = printEl.cloneNode(true) as HTMLElement;

      // Remove the printing classes that make it hidden on screen
      clone.classList.remove('hidden', 'print:block');

      // Apply off-screen layout styling with standard sizing and background color
      clone.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        z-index: -9999;
        pointer-events: none;
        width: 800px;
        box-sizing: border-box !important;
        padding: 32px;
        background: #ffffff;
        color: #000000;
        display: block !important;
        visibility: visible !important;
      `;

      document.body.appendChild(clone);

      try {
        const canvas = await html2canvas(clone, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          width: clone.offsetWidth,
          height: clone.offsetHeight,
          windowWidth: clone.offsetWidth,
          windowHeight: clone.offsetHeight,
          scrollX: 0,
          scrollY: 0
        });

        const link = document.createElement('a');
        link.download = `Receipt_${receiptNo}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      } finally {
        if (document.body.contains(clone)) {
          document.body.removeChild(clone);
        }
      }
    } catch (err) {
      console.error('Failed to generate image from print element:', err);
    } finally {
      setDownloadingPaymentId(null);
      // Revert temporary state changes if they were not already configured by user interaction
      if (!isPrintModalOpen) {
        setPrintLoan(null);
        setPrintPayment(null);
        setPrintMode(null);
      }
    }
  };

  // Unified Dialogue & Confirm System
  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    type: 'success' | 'error' | 'confirm' | 'danger';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
    confirmText: 'OK',
    cancelText: '',
    type: 'success'
  });

  const showDialog = (
    title: string,
    message: string,
    type: 'success' | 'error' | 'confirm' | 'danger' = 'success',
    onConfirm?: () => void,
    confirmText = 'OK',
    cancelText = ''
  ) => {
    setDialogConfig({
      isOpen: true,
      title,
      message,
      type,
      onConfirm: onConfirm || (() => { }),
      confirmText,
      cancelText
    });
  };

  // Filters — pre-populated from URL query if present
  const [statusFilter, setStatusFilter] = useState(statusParam || '');
  const [yearFilter, setYearFilter] = useState<string>('');
  const getLoanYear = (loan: Loan): string => {
    const raw = loan.disbursed_at || loan.created_at;
    if (!raw) return '';
    const m = String(raw).match(/^(\d{4})/);
    if (m) return m[1];
    const d = new Date(raw);
    return isNaN(d.getTime()) ? '' : String(d.getFullYear());
  };

  useEffect(() => {
    if (statusParam !== null && statusParam !== undefined) {
      setStatusFilter(statusParam);
    }
  }, [statusParam]);

  const fetchLoans = useCallback(async () => {
    try {
      setLoansLoading(true);
      setError(null);
      const params: any = {};
      if (statusFilter) params.status = statusFilter;

      const response = await api.get('/loans', { params });
      setLoans(response.data.data || []);
    } catch (err: any) {
      console.error('Error fetching loans:', err);
      setError(err.response?.data?.message || 'Failed to retrieve active credit ledger.');
    } finally {
      setLoansLoading(false);
    }
  }, [statusFilter]);

  const handleDeleteLoan = (loan: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const borrower = loan.last_name ? `${loan.last_name}, ${loan.first_name}` : (loan.borrower_name || 'Borrower');
    const lafDisplay = loan.laf_no ? `LAF #${loan.laf_no}` : `Contract #${String(loan.id).slice(0, 8)}`;
    const amt = parseFloat(loan.principal_amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 });

    showDialog(
      'Delete Loan Contract',
      `Are you sure you want to permanently delete ${lafDisplay} for ${borrower} (₱${amt})? This will delete the loan, repayment schedules, and any pending check vouchers. Loans with recorded payments cannot be deleted.`,
      'danger',
      async () => {
        try {
          await api.delete(`/loans/${loan.id}`);
          setLoans(prev => prev.filter(l => l.id !== loan.id));
          if (expandedLoanId === loan.id) setExpandedLoanId(null);
          showDialog('Loan Deleted', `${lafDisplay} for ${borrower} was successfully deleted.`, 'success');
          fetchMetrics();
          fetchLoans();
        } catch (err: any) {
          console.error('Failed to delete loan:', err);
          showDialog(
            'Cannot Delete Loan',
            err.response?.data?.error?.message || err.response?.data?.message || 'Failed to delete loan record.',
            'error'
          );
        }
      },
      'Delete Loan',
      'Cancel'
    );
  };

  const fetchProducts = useCallback(async () => {
    try {
      setProductsLoading(true);
      const response = await api.get('/loans/products');
      setProducts(response.data.data || []);
    } catch (err) {
      console.error('Error fetching loan products:', err);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const handleToggleProductStatus = async (productId: number | string, currentStatus: boolean) => {
    try {
      await api.patch(`/loans/products/${productId}/status`, { is_active: !currentStatus });
      fetchProducts();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to update product status');
    }
  };

  // Pre-load members list for dropdown autocomplete
  const fetchMembersList = async () => {
    try {
      const response = await api.get('/members');
      setMembers(response.data.data || []);
    } catch (err) {
      console.error('Error pre-loading members:', err);
    }
  };

  const fetchMetrics = useCallback(async () => {
    try {
      setMetricsLoading(true);
      if (isAdminOrManager) {
        const response = await api.get('/loans/metrics/summary');
        setAdminMetrics(response.data.data || null);
      } else {
        const memberId = user?.profile?.id;
        if (memberId) {
          const response = await api.get(`/members/${memberId}/dashboard-summary`);
          setMemberMetrics(response.data.data || null);
        }
      }
    } catch (err) {
      console.error('Error fetching metrics summary:', err);
    } finally {
      setMetricsLoading(false);
    }
  }, [isAdminOrManager, user]);

  const fetchCalamityStatus = useCallback(async () => {
    try {
      const response = await api.get('/loans/calamity-status');
      setIsCalamityDeclared(response.data.is_calamity_declared || false);
    } catch (err) {
      console.error('Error fetching calamity status:', err);
    }
  }, []);

  const fetchTableEditStatus = useCallback(async () => {
    try {
      const response = await api.get('/loans/table-edit-status');
      setIsTableEditLocked(!Boolean(response.data?.is_table_edit_unlocked));
    } catch (err) {
      console.error('Error fetching table edit status:', err);
    }
  }, []);

  const handleToggleTableEditLock = async () => {
    if (!isAdmin) return;
    const nextUnlocked = isTableEditLocked;
    setIsTableEditLocked(!nextUnlocked);
    try {
      await api.patch('/loans/table-edit-status', { is_table_edit_unlocked: nextUnlocked });
    } catch (err: any) {
      setIsTableEditLocked(nextUnlocked);
      showDialog('Update Failed', err.response?.data?.message || 'Failed to update table editing status.', 'error');
    }
  };

  const handleToggleCalamityStatus = async (newStatus: boolean) => {
    try {
      await api.patch('/loans/calamity-status', { is_calamity_declared: newStatus });
      setIsCalamityDeclared(newStatus);
      showDialog(
        newStatus ? 'State of Calamity Declared' : 'State of Calamity Deactivated',
        newStatus
          ? 'Calamity loan product is now automatically active and visible to all members.'
          : 'Calamity loan product is now hidden from member applications.',
        'success'
      );
    } catch (err: any) {
      showDialog('Update Failed', err.response?.data?.message || 'Failed to update calamity status.', 'error');
    }
  };

  useEffect(() => {
    fetchLoans();
    fetchProducts();
    fetchMetrics();
    fetchCalamityStatus();
    if (isAdminOrManager) {
      fetchMembersList();
      fetchTableEditStatus();
    }
  }, [fetchLoans, fetchProducts, fetchMetrics, fetchCalamityStatus, fetchTableEditStatus, isAdminOrManager]);

  // Load selected member's CBU / financial summary reactively to enforce progressive limit & co-maker triggers
  useEffect(() => {
    const fetchSelectedMemberSummary = async () => {
      if (!applyMemberId) {
        setSelectedMemberSummary(null);
        setApplyBorrowerName('');
        setApplyAge('');
        setApplyInvestmentAmount('');
        return;
      }

      // Auto-populate borrower name and age from member list
      const mem = members.find((m: any) => String(m.id) === String(applyMemberId));
      if (mem) {
        const computedName = [mem.first_name, mem.middle_name, mem.last_name].filter(Boolean).join(' ');
        if (computedName) setApplyBorrowerName(computedName);
        const autoAge = resolveMemberAge(mem);
        if (autoAge) setApplyAge(autoAge);
        if (mem.share_capital_balance !== undefined) {
          setApplyInvestmentAmount(mem.share_capital_balance);
        }
      }

      try {
        setLoadingMemberSummary(true);
        const res = await api.get(`/members/${applyMemberId}/dashboard-summary`);
        setSelectedMemberSummary(res.data.data);
        if (res.data?.data?.full_name) {
          setApplyBorrowerName(res.data.data.full_name);
        } else if (res.data?.data?.first_name || res.data?.data?.last_name) {
          setApplyBorrowerName(`${res.data.data.first_name || ''} ${res.data.data.last_name || ''}`.trim());
        }
        if (res.data?.data?.balances?.share_capital !== undefined) {
          setApplyInvestmentAmount(res.data.data.balances.share_capital);
        }
        const summaryAge = resolveMemberAge(res.data?.data);
        if (summaryAge) {
          setApplyAge(summaryAge);
        }
      } catch (err) {
        console.error('Error fetching selected member summary:', err);
      } finally {
        setLoadingMemberSummary(false);
      }
    };
    fetchSelectedMemberSummary();
  }, [applyMemberId, members]);

  // Fetch active loans for the selected member to populate previous loan deduction dropdown
  useEffect(() => {
    const fetchMemberActiveLoans = async () => {
      if (!applyMemberId) {
        setMemberActiveLoans([]);
        setSelectedPrevLoanId('');
        setApplyPrevBalance('0');
        setPrevLoanDeductions([{ id: 'pld-1', loanId: '', amount: '0' }]);
        setFinesDeductions([{ id: 'fines-1', loanId: '', amount: '0' }]);
        setInterestDeductions([{ id: 'int-1', loanId: '', amount: '0' }]);
        return;
      }
      try {
        setLoadingMemberActiveLoans(true);
        const loansRes = await api.get('/loans', { params: { member_id: applyMemberId } });
        const allLoans = loansRes.data?.data || [];
        const activeLoans = allLoans.filter((l: any) => {
          const isFinished = ['fully_paid', 'rejected', 'cancelled'].includes(l.status);
          const rem = parseFloat(l.remaining_balance);
          return !isFinished && (isNaN(rem) || rem > 0);
        });
        setMemberActiveLoans(activeLoans);

        // Auto-select latest active loan if available
        if (activeLoans.length > 0) {
          const firstLoan = activeLoans[0];
          setSelectedPrevLoanId(String(firstLoan.id));
          const balance = parseFloat(firstLoan.remaining_balance ?? firstLoan.principal_amount ?? 0);
          setApplyPrevBalance(String(!isNaN(balance) ? balance : 0));
          setPrevLoanDeductions([
            { id: 'pld-1', loanId: String(firstLoan.id), amount: String(!isNaN(balance) ? balance : 0) }
          ]);

          // Initialize fines and interest rows (default to only one row first)
          const loansWithFines = activeLoans.filter((l: any) => parseFloat(l.total_fines || 0) > 0);
          if (loansWithFines.length > 0) {
            const firstLoanWithFines = loansWithFines[0];
            setFinesDeductions([
              {
                id: 'fines-1',
                loanId: String(firstLoanWithFines.id),
                amount: String(parseFloat(firstLoanWithFines.total_fines || 0) || 0)
              }
            ]);
          } else {
            setFinesDeductions([{ id: 'fines-1', loanId: '', amount: '0' }]);
          }

          // Interest defaults to only one row (optional / manual entry)
          setInterestDeductions([{ id: 'int-1', loanId: '', amount: '0' }]);
        } else {
          setSelectedPrevLoanId('');
          setApplyPrevBalance('0');
          setPrevLoanDeductions([{ id: 'pld-1', loanId: '', amount: '0' }]);
          setFinesDeductions([{ id: 'fines-1', loanId: '', amount: '0' }]);
          setInterestDeductions([{ id: 'int-1', loanId: '', amount: '0' }]);
        }
      } catch (err) {
        console.error('Error fetching member loans for deductions:', err);
        setMemberActiveLoans([]);
      } finally {
        setLoadingMemberActiveLoans(false);
      }
    };
    fetchMemberActiveLoans();
  }, [applyMemberId]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (prevLoanSectionRef.current && !prevLoanSectionRef.current.contains(event.target as Node)) {
        setOpenPrevLoanDropdownId(null);
      }
      if (finesSectionRef.current && !finesSectionRef.current.contains(event.target as Node)) {
        setOpenFinesDropdownId(null);
      }
      if (interestSectionRef.current && !interestSectionRef.current.contains(event.target as Node)) {
        setOpenInterestDropdownId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handlers for previous active loan deductions list
  const handleAddPrevLoanDeduction = () => {
    const unselected = memberActiveLoans.find(
      (l) => !prevLoanDeductions.some((p) => String(p.loanId) === String(l.id))
    );
    const newLoanId = unselected ? String(unselected.id) : '';
    const newAmount = unselected ? String(unselected.remaining_balance ?? unselected.principal_amount ?? 0) : '0';
    setPrevLoanDeductions((prev) => [
      ...prev,
      {
        id: `pld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        loanId: newLoanId,
        amount: newAmount
      }
    ]);
  };

  const handleRemovePrevLoanDeduction = (id: string) => {
    setPrevLoanDeductions((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      return updated.length > 0 ? updated : [{ id: `pld-${Date.now()}`, loanId: '', amount: '0' }];
    });
  };

  const handlePrevLoanSelect = (rowId: string, loanId: string) => {
    setPrevLoanDeductions((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        if (!loanId) {
          return { ...item, loanId: '', amount: '0' };
        }
        const found = memberActiveLoans.find((l) => String(l.id) === String(loanId));
        const bal = found ? (found.remaining_balance ?? found.principal_amount ?? 0) : 0;
        return {
          ...item,
          loanId,
          amount: String(!isNaN(bal) ? bal : 0)
        };
      })
    );
    setOpenPrevLoanDropdownId(null);
    if (loanId) {
      setSelectedPrevLoanId(loanId);
    }
  };

  const handlePrevLoanAmountChange = (rowId: string, amount: string) => {
    setPrevLoanDeductions((prev) =>
      prev.map((item) => (item.id === rowId ? { ...item, amount } : item))
    );
  };

  const totalPrevBalanceCalc = useMemo(() => {
    return prevLoanDeductions.reduce((sum, item) => sum + (parseFloat(String(item.amount)) || 0), 0);
  }, [prevLoanDeductions]);


  // Handlers for Fines deductions
  const handleAddFinesDeduction = () => {
    if (finesDeductions.length >= 5) return;
    const unselected = memberActiveLoans.find(
      (l) => !finesDeductions.some((f) => String(f.loanId) === String(l.id)) && parseFloat(l.total_fines || 0) > 0
    ) || memberActiveLoans.find(
      (l) => !finesDeductions.some((f) => String(f.loanId) === String(l.id))
    );
    const newLoanId = unselected ? String(unselected.id) : '';
    const newAmount = unselected ? String(parseFloat(unselected.total_fines || 0) || 0) : '0';
    setFinesDeductions((prev) => [
      ...prev,
      {
        id: `fines-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        loanId: newLoanId,
        amount: newAmount
      }
    ]);
  };

  const handleRemoveFinesDeduction = (id: string) => {
    setFinesDeductions((prev) => {
      const updated = prev.filter((f) => f.id !== id);
      return updated.length > 0 ? updated : [{ id: `fines-${Date.now()}`, loanId: '', amount: '0' }];
    });
  };

  const handleFinesLoanSelect = (rowId: string, loanId: string) => {
    setFinesDeductions((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        if (!loanId) {
          return { ...item, loanId: '', amount: '0' };
        }
        const found = memberActiveLoans.find((l) => String(l.id) === String(loanId));
        const finesVal = found ? (parseFloat(found.total_fines || 0) || 0) : 0;
        return {
          ...item,
          loanId,
          amount: String(!isNaN(finesVal) ? finesVal : 0)
        };
      })
    );
    setOpenFinesDropdownId(null);
  };

  const handleFinesAmountChange = (rowId: string, amount: string) => {
    setFinesDeductions((prev) =>
      prev.map((item) => (item.id === rowId ? { ...item, amount } : item))
    );
  };

  // Handlers for Interest deductions
  const handleAddInterestDeduction = () => {
    if (interestDeductions.length >= 5) return;
    const unselected = memberActiveLoans.find(
      (l) => !interestDeductions.some((i) => String(i.loanId) === String(l.id)) && parseFloat(l.remaining_interest || 0) > 0
    ) || memberActiveLoans.find(
      (l) => !interestDeductions.some((i) => String(i.loanId) === String(l.id))
    );
    const newLoanId = unselected ? String(unselected.id) : '';
    const newAmount = unselected ? String(parseFloat(unselected.remaining_interest || 0) || 0) : '0';
    setInterestDeductions((prev) => [
      ...prev,
      {
        id: `int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        loanId: newLoanId,
        amount: newAmount
      }
    ]);
  };

  const handleRemoveInterestDeduction = (id: string) => {
    setInterestDeductions((prev) => {
      const updated = prev.filter((i) => i.id !== id);
      return updated.length > 0 ? updated : [{ id: `int-${Date.now()}`, loanId: '', amount: '0' }];
    });
  };

  const handleInterestLoanSelect = (rowId: string, loanId: string) => {
    setInterestDeductions((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        if (!loanId) {
          return { ...item, loanId: '', amount: '0' };
        }
        const found = memberActiveLoans.find((l) => String(l.id) === String(loanId));
        const intVal = found ? (parseFloat(found.remaining_interest || 0) || 0) : 0;
        return {
          ...item,
          loanId,
          amount: String(!isNaN(intVal) ? intVal : 0)
        };
      })
    );
    setOpenInterestDropdownId(null);
  };

  const handleInterestAmountChange = (rowId: string, amount: string) => {
    setInterestDeductions((prev) =>
      prev.map((item) => (item.id === rowId ? { ...item, amount } : item))
    );
  };

  const totalFinesCalc = useMemo(() => {
    return finesDeductions.reduce((sum, item) => sum + (parseFloat(String(item.amount)) || 0), 0);
  }, [finesDeductions]);

  const totalInterestCalc = useMemo(() => {
    return interestDeductions.reduce((sum, item) => sum + (parseFloat(String(item.amount)) || 0), 0);
  }, [interestDeductions]);

  // Compute total charges (deductions)
  const totalDeductionsCalc = useMemo(() => {
    return (
      (parseFloat(String(applyServiceFee)) || 0) +
      (parseFloat(String(applyInsurance)) || 0) +
      (parseFloat(String(applyFixedDeposit)) || 0) +
      totalPrevBalanceCalc +
      totalFinesCalc +
      totalInterestCalc
    );
  }, [applyServiceFee, applyInsurance, applyFixedDeposit, totalPrevBalanceCalc, totalFinesCalc, totalInterestCalc]);

  // Compute net proceeds
  const netProceedsCalc = useMemo(() => {
    return Math.max(0, (applyAmount || 0) - totalDeductionsCalc);
  }, [applyAmount, totalDeductionsCalc]);

  // Compute required monthly payment schedule preview
  const monthlySchedulePreview = useMemo(() => {
    const principal = applyAmount || 0;
    const terms = applyTermMonths || 1;
    if (principal <= 0 || terms <= 0) return [];
    const parsedCustomRate = parseFloat(applyInterestRate);
    const rate = !isNaN(parsedCustomRate) && parsedCustomRate >= 0
      ? parsedCustomRate / 100
      : (selectedProduct?.interest_rate ? parseFloat(selectedProduct.interest_rate) : 0.02);
    const monthlyPrincipal = principal / terms;
    const schedule: { monthLabel: string; payment: number }[] = [];
    
    let remaining = principal;
    for (let i = 1; i <= terms; i++) {
      let interest = 0;
      if (selectedProduct?.amortization_type === 'flat_rate') {
        interest = principal * rate;
      } else {
        interest = remaining * rate;
      }
      const due = monthlyPrincipal + interest;
      schedule.push({
        monthLabel: i === 1 ? '1st Month' : i === 2 ? '2nd Month' : i === 3 ? '3rd Month' : `Month ${i}`,
        payment: Math.round(due * 100) / 100
      });
      remaining -= monthlyPrincipal;
    }
    return schedule;
  }, [applyAmount, applyTermMonths, selectedProduct, applyInterestRate]);

  const toggleLoanExpand = async (loanId: number | string) => {
    if (expandedLoanId === loanId) {
      setExpandedLoanId(null);
      setLoanDetails(null);
      return;
    }

    setExpandedLoanId(loanId);
    setLoadingDetails(true);
    setLoanDetails(null);

    try {
      const response = await api.get(`/loans/${loanId}`);
      setLoanDetails(response.data.data);
    } catch (err) {
      console.error('Failed to load loan details:', err);
      showDialog('Load Failure', 'Failed to load amortization schedules.', 'error');
    } finally {
      setLoadingDetails(false);
    }
  };

  // Actions
  const handleDisburseLoan = (loanId: number | string) => {
    showDialog(
      'Confirm Disbursement',
      'Verify that principal funds are ready for disbursement. Proceed?',
      'confirm',
      async () => {
        try {
          await api.post(`/loans/${loanId}/disburse`);
          showDialog('Disbursement Successful', 'Loan successfully disbursed! Amortization schedules generated.', 'success');
          fetchLoans();
          if (expandedLoanId === loanId) {
            // reload details
            const response = await api.get(`/loans/${loanId}`);
            setLoanDetails(response.data.data);
          }
        } catch (err: any) {
          showDialog('Disbursement Failed', err.response?.data?.message || 'Failed to disburse credit.', 'error');
        }
      },
      'Disburse Funds',
      'Cancel'
    );
  };

  const handleRejectLoan = (loanId: number | string) => {
    showDialog(
      'Reject Application',
      'Are you sure you want to reject this application?',
      'danger',
      async () => {
        try {
          await api.patch(`/loans/${loanId}/reject`);
          showDialog('Application Rejected', 'Application successfully rejected and removed from list.', 'success');
          setLoans((prev) => prev.filter((l) => String(l.id) !== String(loanId)));
          fetchLoans();
        } catch (err: any) {
          showDialog('Operation Failed', err.response?.data?.message || 'Failed to reject application.', 'error');
        }
      },
      'Reject Request',
      'Cancel'
    );
  };

  const handleCreateProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName || !prodInterestRate || !prodTermMonths || !prodMaxAmount) {
      setProductError('Please fill out all required attributes.');
      return;
    }

    setProductError(null);
    setProductSubmitting(true);

    try {
      await api.post('/loans/products', {
        name: prodName,
        interest_rate: parseFloat(prodInterestRate),
        term_months: parseInt(prodTermMonths, 10),
        amortization_type: prodAmortType,
        category: prodCategory,
        min_amount: prodMinAmount ? parseFloat(prodMinAmount) : undefined,
        max_amount: parseFloat(prodMaxAmount)
      });

      setProdName('');
      setProdInterestRate('');
      setProdTermMonths('');
      setProdAmortType('diminishing_balance');
      setProdCategory(LOAN_CATEGORIES.REGULAR);
      setProdMinAmount('');
      setProdMaxAmount('');
      setIsProductModalOpen(false);
      fetchProducts();
    } catch (err: any) {
      setProductError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to create product.');
    } finally {
      setProductSubmitting(false);
    }
  };

  const fetchNextLafNo = async () => {
    try {
      setLoadingLafNo(true);
      const res = await api.get('/loans/next-laf-no');
      if (res.data?.data?.next_laf_no) {
        setApplyLafNo(res.data.data.next_laf_no);
      }
    } catch (err) {
      console.error('Failed to fetch next LAF number:', err);
    } finally {
      setLoadingLafNo(false);
    }
  };

  const openApplyModal = () => {
    if (!isAdminOrManager) return;
    setWizardStep(1);
    setSelectedProduct(null);
    setSelectedLoanCategory(LOAN_CATEGORIES.REGULAR);
    setApplyMemberId(!isAdminOrManager && user?.profile?.id ? String(user.profile.id) : '');
    setApplyAmount(0);
    setApplyDate(new Date().toISOString().split('T')[0]);
    setApplyBorrowerName('');
    setApplyAge('');
    setApplyInvestmentAmount('');
    setApplyServiceFee('100');
    setApplyInsurance('11');
    setApplyFixedDeposit('0');
    setApplyPrevBalance('0');
    setSelectedPrevLoanId('');
    setPrevLoanDeductions([{ id: 'pld-1', loanId: '', amount: '0' }]);
    setOpenPrevLoanDropdownId(null);
    setMemberActiveLoans([]);
    setFinesDeductions([{ id: 'fines-1', loanId: '', amount: '0' }]);
    setInterestDeductions([{ id: 'int-1', loanId: '', amount: '0' }]);
    setOpenFinesDropdownId(null);
    setOpenInterestDropdownId(null);
    setApplyScheduleAmounts({});
    setCoMakerName('');
    setCoMakerPhone('');
    setApplyLafNo('');
    setSuccessData(null);
    setApplyError(null);
    setIsMemberDropdownOpen(false);
    setIsPrevLoanDropdownOpen(false);
    setMemberDropdownSearch('');
    setIsApplyModalOpen(true);
    if (isAdminOrManager) {
      fetchNextLafNo();
    }
  };

  const handleOpenLafModal = async (loan: any, e?: React.MouseEvent) => {
    if (!isAdminOrManager) return;
    if (e) e.stopPropagation();
    setLafModalLoan(loan);
    setLafModalError(null);
    if (loan.laf_no) {
      setLafInputVal(loan.laf_no);
    } else {
      setLafInputVal('');
      try {
        const res = await api.get('/loans/next-laf-no');
        if (res.data?.data?.next_laf_no) {
          setLafInputVal(res.data.data.next_laf_no);
        }
      } catch (err) {
        console.error('Failed to auto-suggest LAF:', err);
      }
    }
  };

  const handleSaveLafNo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lafModalLoan || !lafInputVal.trim()) {
      setLafModalError('Please enter a valid LAF No.');
      return;
    }

    try {
      setLafModalSubmitting(true);
      setLafModalError(null);
      await api.patch(`/loans/${lafModalLoan.id}/laf-no`, {
        laf_no: lafInputVal.trim()
      });
      setLafModalLoan(null);
      fetchLoans();
      if (expandedLoanId === lafModalLoan.id) {
        const response = await api.get(`/loans/${lafModalLoan.id}`);
        setLoanDetails(response.data.data);
      }
    } catch (err: any) {
      setLafModalError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to update LAF No.');
    } finally {
      setLafModalSubmitting(false);
    }
  };

  const handleApplyLoanSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!applyMemberId || !selectedProduct || !applyAmount || applyAmount <= 0) {
      setApplyError('Please fill in all requested fields (Member, Product, and Loan Amount).');
      return;
    }

    // Enforce co-maker details check if principal exceeds member's CBU ONLY for member self-application
    const shareCapital = parseFloat(String(applyInvestmentAmount)) || selectedMemberSummary?.balances?.share_capital || 0;
    const coMakerRequired = !isAdminOrManager && applyAmount > shareCapital;
    if (coMakerRequired && !coMakerName.trim()) {
      setApplyError('A Co-Maker is required since the loan amount exceeds 100% of Share Capital.');
      return;
    }

    setApplyError(null);
    setApplySubmitting(true);

    try {
      const prevLoanDeductionItems = prevLoanDeductions
        .map((item) => {
          const amt = parseFloat(String(item.amount)) || 0;
          if (amt <= 0) return null;
          const found = memberActiveLoans.find((l: any) => String(l.id) === String(item.loanId));
          const label = found
            ? `Previous Loan Balance (${found.laf_no ? `LAF: ${found.laf_no}` : found.product_name || 'Active Loan'})`
            : 'Previous Loan Balance';
          return { name: label, amount: amt };
        })
        .filter((d): d is { name: string; amount: number } => d !== null);

      // Build Fines deduction items
      const finesDeductionItems = finesDeductions
        .map((item) => {
          const amt = parseFloat(String(item.amount)) || 0;
          if (amt <= 0) return null;
          const fl = memberActiveLoans.find((l: any) => String(l.id) === String(item.loanId));
          const label = fl
            ? `Fines (${fl.laf_no ? `LAF: ${fl.laf_no}` : fl.product_name || 'Loan'})`
            : 'Fines';
          return { name: label, amount: amt };
        })
        .filter((d): d is { name: string; amount: number } => d !== null);

      // Build Interest deduction items
      const interestDeductionItems = interestDeductions
        .map((item) => {
          const amt = parseFloat(String(item.amount)) || 0;
          if (amt <= 0) return null;
          const il = memberActiveLoans.find((l: any) => String(l.id) === String(item.loanId));
          const label = il
            ? `Interest (${il.laf_no ? `LAF: ${il.laf_no}` : il.product_name || 'Loan'})`
            : 'Interest';
          return { name: label, amount: amt };
        })
        .filter((d): d is { name: string; amount: number } => d !== null);

      const deductionsPayload = [
        { name: 'Service Fee', amount: parseFloat(String(applyServiceFee)) || 0 },
        { name: 'Insurance', amount: parseFloat(String(applyInsurance)) || 0 },
        { name: 'Fixed Deposit', amount: parseFloat(String(applyFixedDeposit)) || 0 },
        ...prevLoanDeductionItems,
        ...finesDeductionItems,
        ...interestDeductionItems
      ].filter(d => d.amount > 0);

      const customSchedulePayload = monthlySchedulePreview.map((item, idx) => {
        const customVal = applyScheduleAmounts[idx];
        const paymentAmount = customVal !== undefined && !isNaN(parseFloat(customVal))
          ? parseFloat(customVal)
          : item.payment;
        return {
          month_index: idx + 1,
          month_label: item.monthLabel,
          payment: paymentAmount
        };
      });

      const finalPurposeToSubmit = applyPurpose === 'Others'
        ? (applyCustomPurpose.trim() || 'Others')
        : applyPurpose;

      const response = await api.post('/loans', {
        member_id: applyMemberId,
        loan_product_id: selectedProduct.id,
        principal_amount: applyAmount,
        term_months: applyTermMonths,
        interest_rate: !isNaN(parseFloat(applyInterestRate)) ? (parseFloat(applyInterestRate) / 100) : undefined,
        co_maker_name: isAdminOrManager ? null : (coMakerName.trim() || null),
        co_maker_phone: isAdminOrManager ? null : (coMakerPhone.trim() || null),
        laf_no: isAdminOrManager ? (applyLafNo.trim() || undefined) : undefined,
        application_date: applyDate || undefined,
        deductions: deductionsPayload,
        custom_schedule: customSchedulePayload,
        account_classification: applyAccountClassification,
        purpose: finalPurposeToSubmit,
        payment_mode: applyPaymentMode || 'SD 2',
        remarks: applyRemarks.trim() || null,
        age: applyAge && !isNaN(parseInt(String(applyAge), 10)) ? parseInt(String(applyAge), 10) : undefined
      });

      setSuccessData(response.data.data);
      setWizardStep(3);

      // Reset state fields
      setApplyAmount(0);
      setCoMakerName('');
      setCoMakerPhone('');
      setApplyLafNo('');
      setApplyScheduleAmounts({});
      setApplyPaymentMode('SD 2');
      setApplyRemarks('');
      setApplyPurpose('Education');
      setApplyCustomPurpose('');
      setApplyAccountClassification('Non DOSRI');
      fetchLoans();
      fetchMetrics();
    } catch (err: any) {
      setApplyError(err.response?.data?.error?.message || err.response?.data?.message || 'Application creation failed.');
    } finally {
      setApplySubmitting(false);
    }
  };

  const handleRepaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayLoanId || !repayAmount || !repayMethod) {
      setRepayError('Loan ID, Amount, and Payment Method are required.');
      return;
    }

    setRepayError(null);
    setRepaySubmitting(true);

    try {
      await api.post('/loans/repayments', {
        loan_id: repayLoanId,
        amount: parseFloat(repayAmount),
        payment_method: repayMethod,
        reference_no: repayRefNo || undefined
      });

      setRepayLoanId('');
      setRepayAmount('');
      setRepayMethod('Cash');
      setRepayRefNo('');
      setIsRepaymentModalOpen(false);
      fetchLoans();
      loadLoanPayments();
    } catch (err: any) {
      setRepayError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to record repayment.');
    } finally {
      setRepaySubmitting(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(val || 0);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'disbursed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary">
            <CheckCircle className="w-3.5 h-3.5" />
            Active / Disbursed
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle className="w-3.5 h-3.5" />
            Approved
          </span>
        );
      case 'pending_approval':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-500">
            <Clock className="w-3.5 h-3.5" />
            Pending Approval
          </span>
        );
      case 'fully_paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-secondary/15 text-primary">
            <CheckCircle className="w-3.5 h-3.5" />
            Fully Paid
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-neutral/15 text-neutral-600 dark:text-neutral-400">
            <X className="w-3.5 h-3.5" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-tertiary/10 text-tertiary">
            <AlertTriangle className="w-3.5 h-3.5" />
            Defaulted
          </span>
        );
    }
  };

  return (
    <>
      <div className="space-y-6 animate-micro-elevate">
        {/* Top Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <BackButton href="/dashboard">Back to Overview</BackButton>
          </div>
          {isAdminOrManager && (
            <div className="flex flex-wrap items-center gap-3 self-end sm:self-auto">
              <button
                onClick={exportLoansToExcel}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 rounded-full hover:shadow-md transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Ledger (.xlsx)
              </button>
              <button
                onClick={openApplyModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full hover:shadow-lg transition-all cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                Apply for Loan
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Dashboard KPI Cards */}
        {metricsLoading ? (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdminOrManager ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} gap-4 sm:gap-5 items-stretch`}>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            {isAdminOrManager && <SkeletonCard />}
          </div>
        ) : (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdminOrManager ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} gap-4 sm:gap-5 items-stretch`}>
            {isAdminOrManager ? (
              <>
                {/* Card 1: Capital Deployed */}
                <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow h-full min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                    <Banknote className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Capital Deployed</span>
                    <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-on-surface dark:text-white block mt-0.5 truncate">
                      {formatCurrency(adminMetrics?.ledger_aggregates?.total_capital_deployed || 0)}
                    </span>
                    <span className="text-[9px] font-bold text-neutral-500 block mt-0.5 truncate">
                      Outstanding: {formatCurrency(adminMetrics?.ledger_aggregates?.current_outstanding_balance || 0)} ({adminMetrics?.portfolio_health?.active_loans || 0} active)
                    </span>
                  </div>
                </div>

                {/* Card 2: Interest Collected */}
                <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow h-full min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-secondary/10 dark:bg-secondary/15 text-primary dark:text-secondary flex items-center justify-center flex-shrink-0">
                    <Percent className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Interest Revenue</span>
                    <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-on-surface dark:text-white block mt-0.5 truncate">
                      {formatCurrency(adminMetrics?.ledger_aggregates?.total_interest_earned || 0)}
                    </span>
                    <span className="text-[9px] font-bold text-green-600 dark:text-green-400 block mt-0.5 truncate">
                      Cumulative interest earned p.a.
                    </span>
                  </div>
                </div>

                {/* Card 3: Total Repayments */}
                <div
                  onClick={() => setActiveTab('repayment_summary')}
                  className="bg-white dark:bg-surface-container-low border border-outline-variant/65 hover:border-primary/40 dark:hover:border-secondary/40 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-all h-full min-w-0 cursor-pointer"
                  title="Open Repayment Summary"
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Total Repayments</span>
                    <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-on-surface dark:text-white block mt-0.5 truncate">
                      {formatCurrency(adminMetrics?.ledger_aggregates?.total_repayments_collected || 0)}
                    </span>
                    <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 block mt-0.5 truncate">
                      Principal: {formatCurrency(adminMetrics?.ledger_aggregates?.total_principal_recovered || 0)} · {adminMetrics?.portfolio_health?.total_payments_count || 0} payments
                    </span>
                  </div>
                </div>

                {/* Card 4: Contract Status */}
                <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow h-full min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center flex-shrink-0">
                    <FileCheck className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Contract Status</span>
                    <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-on-surface dark:text-white block mt-0.5 truncate">
                      {adminMetrics?.portfolio_health?.active_loans || 0} Active · {adminMetrics?.portfolio_health?.paid_loans || 0} Paid
                    </span>
                    <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 block mt-0.5 truncate">
                      This Month: {formatCurrency(adminMetrics?.ledger_aggregates?.month_repayments || 0)}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Member Card 1: Active Loan Count */}
                <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow h-full min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                    <FileCheck className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Active Loans</span>
                    <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-on-surface dark:text-white block mt-0.5 truncate">
                      {memberMetrics?.loans?.active_count || 0} Active Loans
                    </span>
                    <span className="text-[9px] font-bold text-neutral-500 block mt-0.5 truncate">
                      Current active contracts
                    </span>
                  </div>
                </div>

                {/* Member Card 2: Outstanding Balance */}
                <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow h-full min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-secondary/10 dark:bg-secondary/15 text-primary dark:text-secondary flex items-center justify-center flex-shrink-0">
                    <Banknote className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Outstanding Balance</span>
                    <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-on-surface dark:text-white block mt-0.5 truncate">
                      {formatCurrency(memberMetrics?.loans?.outstanding_balance || 0)}
                    </span>
                    <span className="text-[9px] font-bold text-neutral-500 block mt-0.5 truncate">
                      Original Principal: {formatCurrency(memberMetrics?.loans?.original_principal || 0)}
                    </span>
                  </div>
                </div>


                {/* Member Card 4: Borrowing Limit */}
                {(() => {
                  const shareCapital = memberMetrics?.balances?.share_capital || 0;
                  const historicalCount = memberMetrics?.loans?.historical_count || 0;
                  const outstandingBalance = memberMetrics?.loans?.outstanding_balance || 0;
                  const limit = historicalCount === 0 ? 0.8 * shareCapital : historicalCount === 1 ? 2.0 * shareCapital : 3.0 * shareCapital;
                  const remaining = outstandingBalance > 0 ? 0 : limit;
                  return (
                    <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow h-full min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                        <ShieldCheck className="w-6 h-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block tracking-wider font-label truncate">Max Credit Line Limit</span>
                        <span className="text-xl font-headline font-extrabold tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400 block mt-0.5 truncate">
                          {formatCurrency(remaining)}
                        </span>
                        <span className="text-[9px] font-bold text-neutral-500 block mt-0.5 truncate">
                          Total borrowing capacity: {formatCurrency(limit)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-outline-variant/50 overflow-x-auto">
          <button
            onClick={() => setActiveTab('loans')}
            className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'loans'
              ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
              : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
              }`}
          >
            {isAdminOrManager ? 'Loan Tracker' : 'My Loans'}
          </button>
          {isAdminOrManager && (
            <button
              onClick={() => setActiveTab('vouchers')}
              className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === 'vouchers'
                ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                }`}
            >
              <FileCheck className="w-4 h-4" />
              <span>Loan Vouchers</span>
            </button>
          )}
          {isAdminOrManager ? (
            <button
              onClick={() => setActiveTab('payments')}
              className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === 'payments'
                ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                }`}
            >
              <Banknote className="w-4 h-4" />
              <span>Loan Payments</span>
              {loanPayments.length > 0 && (
                <span className="ml-1 px-2 py-0.5 text-[10px] rounded-full bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-extrabold">
                  {loanPayments.length}
                </span>
              )}
            </button>
          ) : (
            <button
              onClick={() => setActiveTab('payments')}
              className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === 'payments'
                ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                }`}
            >
              <History className="w-4 h-4" />
              <span>Transaction History</span>
              {loanPayments.length > 0 && (
                <span className="ml-1 px-2 py-0.5 text-[10px] rounded-full bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-extrabold">
                  {loanPayments.length}
                </span>
              )}
            </button>
          )}
          {isAdminOrManager && (
            <button
              onClick={() => setActiveTab('repayment_summary')}
              className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === 'repayment_summary'
                ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Repayment Summary</span>
            </button>
          )}
          {isAdminOrManager && (
            <button
              onClick={() => setActiveTab('products')}
              className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'products'
                ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                }`}
            >
              Loan Products Registry
            </button>
          )}
        </div>

        {/* TABS CONTAINER */}
        {activeTab === 'loans' ? (
          <div className="space-y-6">
            {/* Filter & Sort Desk */}
            <div className="flex flex-col lg:flex-row gap-4 items-center justify-between bg-white dark:bg-surface-container-low p-4 rounded-3xl border border-outline-variant/50 shadow-sm">
              <div className="w-full lg:w-auto flex-1 max-w-md">
                <SearchInput
                  placeholder={isAdminOrManager ? "Search by LAF No., borrower, product, contract ID..." : "Search by LAF No., product, or contract ID..."}
                  defaultValue={loansSearch}
                  onSearch={(val) => {
                    setLoansSearch(val);
                    setLoansPage(1);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-start lg:justify-end">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold font-label text-neutral-600 dark:text-neutral-400 whitespace-nowrap">Sort By:</label>
                  <AnimatedSelect
                    value={loansSortBy}
                    onChange={(val) => {
                      setLoansSortBy(val);
                      setLoansPage(1);
                    }}
                    className="min-w-[215px]"
                    options={[
                      { value: 'laf_desc', label: 'LAF No: Highest First (Newest)' },
                      { value: 'laf_asc', label: 'LAF No: Lowest First (26-01, 26-02...)' },
                      { value: 'date_desc', label: 'Date Granted: Newest First' },
                      { value: 'date_asc', label: 'Date Granted: Oldest First' },
                      { value: 'amount_desc', label: 'Principal (Highest → Lowest)' },
                      { value: 'amount_asc', label: 'Principal (Lowest → Highest)' },
                      { value: 'name_asc', label: 'Borrower (A → Z)' },
                      { value: 'name_desc', label: 'Borrower (Z → A)' },
                      { value: 'status', label: 'Status' },
                    ]}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold font-label text-neutral-600 dark:text-neutral-400 whitespace-nowrap">Status:</label>
                  <AnimatedSelect
                    value={statusFilter}
                    onChange={(val) => {
                      setStatusFilter(val);
                      setLoansPage(1);
                    }}
                    className="min-w-[165px]"
                    options={[
                      { value: '', label: 'All Loans' },
                      { value: 'pending_approval', label: 'Pending Approval' },
                      { value: 'approved', label: 'Approved' },
                      { value: 'disbursed', label: 'Active / Disbursed' },
                      { value: 'fully_paid', label: 'Fully Paid' },
                      { value: 'defaulted', label: 'Defaulted' },
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* Year Separation Pills (2026, 2025, 2024, 2023, etc.) */}
            {(() => {
              const activeContracts = loans.filter((l) => l.status !== 'rejected');
              const counts: Record<string, number> = {};
              activeContracts.forEach((l) => {
                const y = getLoanYear(l);
                if (y) counts[y] = (counts[y] || 0) + 1;
              });
              const years = Array.from(new Set(['2026', '2025', '2024', '2023', ...Object.keys(counts)]))
                .sort((a, b) => Number(b) - Number(a));
              return (
                <div className="flex flex-wrap items-center gap-2 px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mr-1">
                    Loan Year:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setYearFilter('');
                      setLoansPage(1);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      yearFilter === ''
                        ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 shadow-sm'
                        : 'bg-white dark:bg-surface-container-low text-neutral-600 dark:text-neutral-300 border border-outline-variant/60 hover:border-primary/50 dark:hover:border-secondary/50'
                    }`}
                  >
                    All Years ({activeContracts.length})
                  </button>
                  {years.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        setYearFilter(yr);
                        setLoansPage(1);
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        yearFilter === yr
                          ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 shadow-sm'
                          : 'bg-white dark:bg-surface-container-low text-neutral-600 dark:text-neutral-300 border border-outline-variant/60 hover:border-primary/50 dark:hover:border-secondary/50'
                      }`}
                    >
                      {yr} ({counts[yr] || 0})
                    </button>
                  ))}
                </div>
              );
            })()}

            {/* Loans List */}
            {loansLoading ? (
              <SkeletonTable rows={5} cols={isAdminOrManager ? 8 : 7} />
            ) : error ? (
              <div className="p-6 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-3xl">
                <p className="text-sm font-bold">{error}</p>
              </div>
            ) : loans.length === 0 ? (
              <div className="text-center py-16 bg-white dark:bg-surface-container-low rounded-3xl border border-outline-variant/60">
                <AlertTriangle className="w-8 h-8 text-neutral-600 dark:text-neutral-400/45 mx-auto mb-2" />
                <h3 className="font-headline font-bold text-on-surface dark:text-white">No Loans Found</h3>
              </div>
            ) : (
              (() => {
                const filteredLoans = loans
                  .filter((loan) => {
                    // Exclude rejected loans from table list
                    if (loan.status === 'rejected') return false;
                    if (yearFilter && getLoanYear(loan) !== yearFilter) return false;
                    const rawQ = loansSearch.toLowerCase().trim();
                    if (rawQ) {
                      const cleanQ = rawQ.replace(/^(?:cv|laf)\s*(?:no\.?|#)?\s*/i, '').trim();

                      const fName = (loan.first_name || '').toLowerCase();
                      const mName = (loan.middle_name || '').toLowerCase();
                      const lName = (loan.last_name || '').toLowerCase();
                      const borrowerName = ((loan as any).borrower_name || '').toLowerCase();

                      const names = [
                        `${fName} ${lName}`.trim(),
                        `${fName} ${mName} ${lName}`.trim(),
                        `${lName} ${fName}`.trim(),
                        `${lName}, ${fName}`.trim(),
                        `${lName} ${mName} ${fName}`.trim(),
                        borrowerName
                      ].filter(Boolean);

                      const pName = (loan.product_name || '').toLowerCase();
                      const idStr = String(loan.id || '').toLowerCase();
                      const lafStr = (loan.laf_no || '').toLowerCase();
                      const statusStr = (loan.status || '').toLowerCase();
                      const memberNoStr = (loan.member_no || '').toLowerCase();

                      // Direct inclusion check on name variations & fields
                      const directMatch =
                        names.some(n => n.includes(rawQ) || rawQ.includes(n)) ||
                        pName.includes(rawQ) ||
                        idStr.includes(rawQ) ||
                        lafStr.includes(rawQ) ||
                        statusStr.includes(rawQ) ||
                        memberNoStr.includes(rawQ) ||
                        (cleanQ ? (lafStr.includes(cleanQ) || idStr.includes(cleanQ)) : false);

                      if (directMatch) return true;

                      // Token-based matching: all words in query appear in the loan searchable text
                      const tokens = rawQ.replace(/[.,#]/g, ' ').split(/\s+/).filter(Boolean);
                      const purposeStr = (loan.purpose || '').toLowerCase();
                      const remarksStr = (loan.remarks || '').toLowerCase();
                      const modeStr = (loan.payment_mode || '').toLowerCase();
                      const acctStr = (loan.account_classification || '').toLowerCase();
                      const searchableText = `${fName} ${mName} ${lName} ${borrowerName} ${pName} ${idStr} ${lafStr} ${statusStr} ${memberNoStr} ${purposeStr} ${remarksStr} ${modeStr} ${acctStr}`.replace(/[.,#]/g, ' ').toLowerCase();

                      const tokenMatch = tokens.length > 0 && tokens.every(t => searchableText.includes(t));
                      if (!tokenMatch) return false;
                    }
                    return true;
                  })
                  .sort((a, b) => {
                    if (loansSortBy === 'laf_asc') {
                      const parseLaf = (laf: string | null | undefined) => {
                        if (!laf) return { year: 999999, num: 999999, raw: '' };
                        const m = String(laf).match(/^(\d+)-(\d+)$/);
                        if (m) return { year: parseInt(m[1], 10), num: parseInt(m[2], 10), raw: laf };
                        const n = parseInt(String(laf).replace(/\D/g, ''), 10);
                        return { year: 9999, num: isNaN(n) ? 999999 : n, raw: laf };
                      };
                      const lafA = parseLaf(a.laf_no);
                      const lafB = parseLaf(b.laf_no);
                      if (lafA.year !== lafB.year) return lafA.year - lafB.year;
                      if (lafA.num !== lafB.num) return lafA.num - lafB.num;
                      return lafA.raw.localeCompare(lafB.raw);
                    }
                    if (loansSortBy === 'laf_desc') {
                      const parseLaf = (laf: string | null | undefined) => {
                        if (!laf) return { year: -1, num: -1, raw: '' };
                        const m = String(laf).match(/^(\d+)-(\d+)$/);
                        if (m) return { year: parseInt(m[1], 10), num: parseInt(m[2], 10), raw: laf };
                        const n = parseInt(String(laf).replace(/\D/g, ''), 10);
                        return { year: 0, num: isNaN(n) ? -1 : n, raw: laf };
                      };
                      const lafA = parseLaf(a.laf_no);
                      const lafB = parseLaf(b.laf_no);
                      if (lafA.year !== lafB.year) return lafB.year - lafA.year;
                      if (lafA.num !== lafB.num) return lafB.num - lafA.num;
                      return lafB.raw.localeCompare(lafA.raw);
                    }
                    if (loansSortBy === 'date_desc') {
                      const tA = new Date(a.disbursed_at || a.created_at || 0).getTime();
                      const tB = new Date(b.disbursed_at || b.created_at || 0).getTime();
                      return tB - tA;
                    }
                    if (loansSortBy === 'date_asc') {
                      const tA = new Date(a.disbursed_at || a.created_at || 0).getTime();
                      const tB = new Date(b.disbursed_at || b.created_at || 0).getTime();
                      return tA - tB;
                    }
                    if (loansSortBy === 'amount_desc') {
                      return parseFloat(b.principal_amount || '0') - parseFloat(a.principal_amount || '0');
                    }
                    if (loansSortBy === 'amount_asc') {
                      return parseFloat(a.principal_amount || '0') - parseFloat(b.principal_amount || '0');
                    }
                    if (loansSortBy === 'name_asc') {
                      const nameA = `${a.last_name || ''}, ${a.first_name || ''}`.toLowerCase();
                      const nameB = `${b.last_name || ''}, ${b.first_name || ''}`.toLowerCase();
                      return nameA.localeCompare(nameB);
                    }
                    if (loansSortBy === 'name_desc') {
                      const nameA = `${a.last_name || ''}, ${a.first_name || ''}`.toLowerCase();
                      const nameB = `${b.last_name || ''}, ${b.first_name || ''}`.toLowerCase();
                      return nameB.localeCompare(nameA);
                    }
                    if (loansSortBy === 'status') {
                      return (a.status || '').localeCompare(b.status || '');
                    }
                    return 0;
                  });

                const totalLoansCount = filteredLoans.length;
                const LOANS_PER_PAGE = 15;
                const totalLoansPages = Math.ceil(totalLoansCount / LOANS_PER_PAGE) || 1;
                const loansStartIdx = (loansPage - 1) * LOANS_PER_PAGE;
                const visibleLoans = isLoansExpandedAll
                  ? filteredLoans
                  : filteredLoans.slice(loansStartIdx, loansStartIdx + LOANS_PER_PAGE);

                return (
                  <div className="space-y-3">
                    {/* Table Header Bar with Count & Expand All Toggle */}
                    <div className="flex items-center justify-between px-1 flex-wrap gap-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-on-surface dark:text-white">
                          {isAdminOrManager ? 'Loan Tracker Table' : 'Loan Application Table'}
                        </span>
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 font-semibold border border-outline-variant/30">
                          {isLoansExpandedAll ? `Showing all ${totalLoansCount} contracts (Full Table)` : `Showing ${visibleLoans.length} of ${totalLoansCount} contracts`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={handleToggleTableEditLock}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-2xl border transition-all cursor-pointer shadow-2xs active:scale-95 ${
                              isTableEditLocked
                                ? 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 border-outline-variant/60'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 border-amber-500/40 ring-1 ring-amber-500/30'
                            }`}
                            title={isTableEditLocked ? 'Click to unlock in-table quick editing for Admin and Staff' : 'Click to lock table and prevent accidental edits'}
                          >
                            {isTableEditLocked ? (
                              <>
                                <Lock className="w-3.5 h-3.5 text-neutral-500" />
                                <span>Editing Locked</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                <span>Editing Enabled</span>
                              </>
                            )}
                          </button>
                        ) : isAdminOrManager && !isTableEditLocked ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-2xl border bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/40 ring-1 ring-amber-500/30">
                            <Unlock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Editing Enabled</span>
                          </span>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => setIsLoansExpandedAll((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-2xl border transition-all cursor-pointer shadow-2xs active:scale-95 ${
                          isLoansExpandedAll
                            ? 'bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary border-primary/30 hover:bg-primary/20'
                            : 'bg-white dark:bg-surface-container-low text-neutral-700 dark:text-neutral-300 border-outline-variant hover:bg-neutral-50 dark:hover:bg-neutral-800'
                        }`}
                        title={isLoansExpandedAll ? 'Restore pagination (8 per page)' : 'Expand table to display all contracts on page'}
                      >
                        {isLoansExpandedAll ? (
                          <>
                            <Minimize2 className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                            <span>Minimize Table</span>
                          </>
                        ) : (
                          <>
                            <Maximize2 className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                            <span>Expand All List</span>
                          </>
                        )}
                        </button>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-2xl md:rounded-3xl shadow-sm overflow-hidden">
                      <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#14532d] dark:bg-[#0f3d21] text-white border-b border-[#0f3d21] text-[10px] font-headline font-bold uppercase tracking-tight select-none shadow-xs">
                              <th 
                                className="px-2 py-2.5 cursor-pointer group hover:bg-[#166534] transition-colors whitespace-nowrap first:rounded-tl-2xl"
                                onClick={() => {
                                  setLoansSortBy(prev => prev === 'laf_asc' ? 'laf_desc' : 'laf_asc');
                                  setLoansPage(1);
                                }}
                                title="Sort by LAF No."
                              >
                                <div className="flex items-center gap-1">
                                  <span>LAF NO.</span>
                                  {loansSortBy === 'laf_asc' ? (
                                    <ArrowUp className="w-3 h-3 text-emerald-300" />
                                  ) : loansSortBy === 'laf_desc' ? (
                                    <ArrowDown className="w-3 h-3 text-emerald-300" />
                                  ) : (
                                    <ArrowUpDown className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="px-2 py-2.5 cursor-pointer group hover:bg-[#166534] transition-colors whitespace-nowrap"
                                onClick={() => {
                                  setLoansSortBy(prev => prev === 'name_asc' ? 'name_desc' : 'name_asc');
                                  setLoansPage(1);
                                }}
                                title="Sort by Borrower name"
                              >
                                <div className="flex items-center gap-1">
                                  <span>BORROWER</span>
                                  {loansSortBy === 'name_asc' ? (
                                    <ArrowUp className="w-3 h-3 text-emerald-300" />
                                  ) : loansSortBy === 'name_desc' ? (
                                    <ArrowDown className="w-3 h-3 text-emerald-300" />
                                  ) : (
                                    <ArrowUpDown className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                                  )}
                                </div>
                              </th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap">Account</th>
                              <th className="px-1 py-2.5 text-center whitespace-nowrap">Age</th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap">Purpose</th>
                              <th 
                                className="px-1.5 py-2.5 text-center cursor-pointer group hover:bg-[#166534] transition-colors whitespace-nowrap"
                                onClick={() => {
                                  setLoansSortBy(prev => prev === 'date_desc' ? 'date_asc' : 'date_desc');
                                  setLoansPage(1);
                                }}
                                title="Sort by Date Applied"
                              >
                                <div className="flex items-center justify-center gap-1">
                                  <span>DATE APPLIED</span>
                                  {loansSortBy === 'date_desc' ? (
                                    <ArrowDown className="w-3 h-3 text-emerald-300" />
                                  ) : loansSortBy === 'date_asc' ? (
                                    <ArrowUp className="w-3 h-3 text-emerald-300" />
                                  ) : (
                                    <ArrowUpDown className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="px-1.5 py-2.5 text-center cursor-pointer group hover:bg-[#166534] transition-colors whitespace-nowrap"
                                onClick={() => {
                                  setLoansSortBy(prev => prev === 'amount_desc' ? 'amount_asc' : 'amount_desc');
                                  setLoansPage(1);
                                }}
                                title="Sort by Applied Amount"
                              >
                                <div className="flex items-center justify-center gap-1">
                                  <span>Applied Amount</span>
                                  {loansSortBy === 'amount_desc' ? (
                                    <ArrowDown className="w-3 h-3 text-emerald-300" />
                                  ) : loansSortBy === 'amount_asc' ? (
                                    <ArrowUp className="w-3 h-3 text-emerald-300" />
                                  ) : (
                                    <ArrowUpDown className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100" />
                                  )}
                                </div>
                              </th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap">TYPE</th>
                              <th className="px-1 py-2.5 text-center whitespace-nowrap">Mode</th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap">RELEASE DATE</th>
                              <th className="px-1 py-2.5 text-center whitespace-nowrap">TERM</th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap bg-[#166534] border-x border-[#14532d]">DUE DATE</th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap">Monthly Amort.</th>
                              <th className="px-1.5 py-2.5 text-center whitespace-nowrap">STATUS</th>
                              <th className="px-1.5 py-2.5 whitespace-nowrap">REMARKS</th>
                              <th className="px-1 py-2.5 text-center whitespace-nowrap last:rounded-tr-2xl">Act</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-outline-variant/30 font-body text-[11px] text-on-surface dark:text-white/90">
                            {visibleLoans.length === 0 ? (
                              <tr>
                                <td colSpan={16} className="px-6 py-10 text-center text-neutral-500 italic">
                                  No contracts found matching search criteria.
                                </td>
                              </tr>
                            ) : (
                              visibleLoans.map((loan) => {
                                const isExpanded = expandedLoanId === loan.id;
                                const statusObj = resolveLoanStatus(loan);
                                const borrowerFormatted = formatBorrowerName(loan);
                                const acctClassification = resolveAccountClassification(loan);
                                const purposeFormatted = resolvePurpose(loan);
                                const modeFormatted = formatPaymentMode(loan.payment_mode);
                                const productTypeFormatted = formatProductType(loan.product_name);
                                const appliedAmtFormatted = Number(parseFloat(loan.principal_amount || '0')).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                const monthlyAmortFormatted = computeMonthlyAmort(loan);
                                const appliedDateFormatted = formatSheetDate(loan.created_at);
                                const releaseDateFormatted = formatSheetDate(loan.disbursed_at);
                                const dueDateFormatted = computeDueDate(loan, true);
                                const cleanRemarks = loan.remarks && loan.remarks.trim() ? loan.remarks : '—';

                                return (
                                  <React.Fragment key={loan.id}>
                                    <tr
                                      onClick={() => toggleLoanExpand(loan.id)}
                                      className={`hover:bg-emerald-500/5 dark:hover:bg-emerald-500/10 transition-colors divide-x divide-outline-variant/10 cursor-pointer text-[10.5px] ${
                                        isExpanded ? 'bg-emerald-500/[0.07] dark:bg-emerald-500/[0.12]' : ''
                                      }`}
                                      title="Click row to view loan details & disbursement schedule"
                                    >
                                      {/* 1. LAF NO. */}
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        <div className="flex items-center gap-1">
                                          {loan.laf_no ? (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md font-mono font-bold text-[10px] bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25">
                                              {loan.laf_no}
                                            </span>
                                          ) : (
                                            <span className="text-neutral-400 dark:text-neutral-500 font-sans text-[10px]">—</span>
                                          )}
                                          {isAdminOrManager && !isTableEditLocked && (
                                            <button
                                              type="button"
                                              onClick={(e) => handleOpenLafModal(loan, e)}
                                              className="p-0.5 text-neutral-400 hover:text-primary dark:hover:text-secondary rounded transition-colors cursor-pointer"
                                              title={loan.laf_no ? 'Edit LAF No.' : 'Assign LAF No.'}
                                            >
                                              <Pencil className="w-2.5 h-2.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>

                                      {/* 2. BORROWER */}
                                      <td className="px-2 py-2 font-bold uppercase text-on-surface dark:text-white tracking-tight truncate max-w-[125px]" title={borrowerFormatted}>
                                        {borrowerFormatted}
                                      </td>

                                      {/* 3. Account */}
                                      <td className="px-1 py-2 text-center whitespace-nowrap">
                                        {isAdminOrManager && !isTableEditLocked ? (
                                          <div className="relative inline-flex items-center justify-center">
                                            <button
                                              type="button"
                                              disabled={updatingLoanFieldId === `${loan.id}-account_classification`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                const rect = e.currentTarget.getBoundingClientRect();
                                                if (tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'account') {
                                                  setTableDropdownState(null);
                                                } else {
                                                  setTableDropdownState({
                                                    loanId: loan.id,
                                                    type: 'account',
                                                    rect: { top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width }
                                                  });
                                                }
                                              }}
                                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold border transition-all cursor-pointer ${
                                                acctClassification === 'DOSRI'
                                                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                                  : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                                              } ${tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'account' ? 'ring-1 ring-primary/40' : ''}`}
                                              title="Account: DOSRI or Non DOSRI"
                                            >
                                              <span>{acctClassification}</span>
                                              <ChevronDown
                                                className={`w-2.5 h-2.5 text-neutral-500 transition-transform duration-200 ${
                                                  tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'account' ? 'rotate-180' : ''
                                                }`}
                                              />
                                            </button>
                                          </div>
                                        ) : (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold border bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700">
                                            {acctClassification}
                                          </span>
                                        )}
                                      </td>

                                      {/* 4. Age */}
                                      <td className="px-1 py-2 text-center font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                                        {formatAge(loan)}
                                      </td>

                                      {/* 5. Purpose */}
                                      <td className="px-1 py-2 text-center whitespace-nowrap">
                                        {isAdminOrManager && !isTableEditLocked ? (
                                          <div className="relative inline-flex items-center justify-center max-w-[110px]">
                                            <button
                                              type="button"
                                              disabled={updatingLoanFieldId === `${loan.id}-purpose`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                const rect = e.currentTarget.getBoundingClientRect();
                                                if (tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'purpose') {
                                                  setTableDropdownState(null);
                                                } else {
                                                  setTableDropdownState({
                                                    loanId: loan.id,
                                                    type: 'purpose',
                                                    rect: { top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width }
                                                  });
                                                }
                                              }}
                                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 transition-all cursor-pointer max-w-[110px] ${
                                                tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'purpose' ? 'ring-1 ring-primary/40' : ''
                                              }`}
                                              title={purposeFormatted}
                                            >
                                              <span className="truncate max-w-[80px]">{purposeFormatted}</span>
                                              <ChevronDown
                                                className={`w-2.5 h-2.5 text-neutral-500 shrink-0 transition-transform duration-200 ${
                                                  tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'purpose' ? 'rotate-180' : ''
                                                }`}
                                              />
                                            </button>
                                          </div>
                                        ) : (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 max-w-[95px]" title={purposeFormatted}>
                                            <span className="truncate">{purposeFormatted}</span>
                                          </span>
                                        )}
                                      </td>

                                      {/* 6. DATE APPLIED */}
                                      <td className="px-1.5 py-2 text-center text-neutral-600 dark:text-neutral-300 whitespace-nowrap font-medium text-[10px]">
                                        {appliedDateFormatted}
                                      </td>

                                      {/* 7. Applied Amount (Centered) */}
                                      <td className="px-1.5 py-2 text-center tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                                        {appliedAmtFormatted}
                                      </td>

                                      {/* 8. TYPE */}
                                      <td className="px-1 py-2 text-center whitespace-nowrap">
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700" title={loan.product_name || productTypeFormatted}>
                                          <span className="truncate max-w-[85px]">{productTypeFormatted}</span>
                                        </span>
                                      </td>

                                      {/* 9. Mode */}
                                      <td className="px-1 py-2 text-center whitespace-nowrap">
                                        {isAdminOrManager && !isTableEditLocked ? (
                                          <div className="relative inline-flex items-center justify-center">
                                            <button
                                              type="button"
                                              disabled={updatingLoanFieldId === `${loan.id}-payment_mode`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                const rect = e.currentTarget.getBoundingClientRect();
                                                if (tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'mode') {
                                                  setTableDropdownState(null);
                                                } else {
                                                  setTableDropdownState({
                                                    loanId: loan.id,
                                                    type: 'mode',
                                                    rect: { top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width }
                                                  });
                                                }
                                              }}
                                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 transition-all cursor-pointer ${
                                                tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'mode' ? 'ring-1 ring-primary/40' : ''
                                              }`}
                                              title={`Mode: ${modeFormatted}`}
                                            >
                                              <span>{modeFormatted}</span>
                                              <ChevronDown
                                                className={`w-2.5 h-2.5 text-neutral-500 shrink-0 transition-transform duration-200 ${
                                                  tableDropdownState?.loanId === loan.id && tableDropdownState?.type === 'mode' ? 'rotate-180' : ''
                                                }`}
                                              />
                                            </button>
                                          </div>
                                        ) : (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700">
                                            {modeFormatted}
                                          </span>
                                        )}
                                      </td>

                                      {/* 10. RELEASE DATE */}
                                      <td className="px-1.5 py-2 text-center text-neutral-600 dark:text-neutral-300 whitespace-nowrap font-medium text-[10px]">
                                        <div className="inline-flex items-center justify-center gap-1">
                                          <span>{releaseDateFormatted}</span>
                                          {isAdminOrManager && !isTableEditLocked && (
                                            <button
                                              type="button"
                                              onClick={(e) => handleOpenDisburseDateModal(loan, e)}
                                              className="p-0.5 text-neutral-400 hover:text-primary dark:hover:text-secondary rounded transition-colors cursor-pointer shrink-0"
                                              title="Edit Release / Disbursement Date"
                                            >
                                              <Pencil className="w-2.5 h-2.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>

                                      {/* 11. TERM */}
                                      <td className="px-1 py-2 text-center font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap">
                                        {loan.term_months || '—'}
                                      </td>

                                      {/* 12. DUE DATE */}
                                      <td className="px-1.5 py-2 text-center font-bold bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-300 whitespace-nowrap border-x border-emerald-100 dark:border-emerald-900/40 text-[10px]">
                                        {dueDateFormatted}
                                      </td>

                                      {/* 13. Monthly Amortization (Centered) */}
                                      <td className="px-1.5 py-2 text-center tabular-nums font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                                        {monthlyAmortFormatted}
                                      </td>

                                      {/* 14. STATUS */}
                                      <td className="px-1 py-2 text-center whitespace-nowrap">
                                        {statusObj.isPaid ? (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 border border-neutral-700/20">
                                            <Check className="w-2.5 h-2.5 text-emerald-400 dark:text-emerald-600" />
                                            <span>{statusObj.text}</span>
                                          </span>
                                        ) : isAdminOrManager && !isTableEditLocked ? (
                                          <button
                                            type="button"
                                            disabled={updatingLoanFieldId === `${loan.id}-status`}
                                            onClick={(e) => handleQuickMarkFullyPaid(loan, e)}
                                            title="Click to mark this loan as Fully Paid"
                                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold border transition-all cursor-pointer hover:brightness-95 active:scale-95 ${
                                              statusObj.text === 'ACTIVE'
                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                                : statusObj.text === 'APPROVED'
                                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                            }`}
                                          >
                                            {statusObj.text === 'ACTIVE' && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            )}
                                            <span>{updatingLoanFieldId === `${loan.id}-status` ? 'SAVING...' : statusObj.text}</span>
                                          </button>
                                        ) : statusObj.text === 'ACTIVE' ? (
                                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            <span>ACTIVE</span>
                                          </span>
                                        ) : statusObj.text === 'APPROVED' ? (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300 dark:border-blue-700">
                                            APPROVED
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                            {statusObj.text}
                                          </span>
                                        )}
                                      </td>

                                      {/* 15. REMARKS */}
                                      <td className="px-1.5 py-2 text-[10px] whitespace-nowrap">
                                        <div className="flex items-center justify-between gap-1 group/rem max-w-[80px]">
                                          <span className="text-neutral-700 dark:text-neutral-300 font-medium truncate" title={loan.remarks || 'No remarks'}>
                                            {loan.remarks && loan.remarks.trim() ? (
                                              loan.remarks
                                            ) : (
                                              <span className="text-neutral-400 dark:text-neutral-500 italic">—</span>
                                            )}
                                          </span>
                                          {isAdminOrManager && !isTableEditLocked && (
                                            <button
                                              type="button"
                                              onClick={(e) => handleOpenRemarksModal(loan, e)}
                                              className="p-0.5 text-neutral-400 hover:text-primary dark:hover:text-secondary rounded transition-colors cursor-pointer shrink-0"
                                              title={loan.remarks ? 'Edit Remark' : 'Add Remark'}
                                            >
                                              <Pencil className="w-2.5 h-2.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>

                                      {/* 16. Actions */}
                                      <td className="px-1 py-2 text-center whitespace-nowrap">
                                        <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                                          {isAdminOrManager && (
                                            <button
                                              type="button"
                                              onClick={(e) => handleDeleteLoan(loan, e)}
                                              className="p-1 rounded-full text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/40 transition-all cursor-pointer active:scale-95"
                                              title={`Delete ${loan.laf_no ? `LAF #${loan.laf_no}` : `Contract #${String(loan.id).slice(0, 8)}`}`}
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>

                                    {/* Expanded Details Row */}
                                    {isExpanded && (
                                      <tr>
                                        <td colSpan={16} className="px-6 py-6 bg-surface dark:bg-surface-container-high/30 border-y border-outline-variant/40">
                                          {loadingDetails ? (
                                            <div className="flex items-center gap-2 py-4 justify-center">
                                              <div className="w-5 h-5 rounded-full border-2 border-primary/20 border-t-primary animate-spin"></div>
                                              <span className="text-neutral-600 dark:text-neutral-400 font-semibold text-xs">Loading schedules and ledger data...</span>
                                            </div>
                                          ) : !loanDetails ? (
                                            <p className="text-center text-xs text-neutral-600 dark:text-neutral-400">Failed to parse loan details.</p>
                                          ) : (
                                            <div className="space-y-6">
                                              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant/40 pb-4">
                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-xs">
                                                  <div>
                                                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase">Interest Amortization Type</span>
                                                    <p className="font-semibold text-on-surface dark:text-white capitalize mt-0.5">
                                                      {loanDetails.amortization_type?.replace('_', ' ')}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase">Registered Date</span>
                                                    <p className="font-semibold text-on-surface dark:text-white mt-0.5">
                                                      {new Date(loanDetails.created_at).toLocaleDateString()}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase">Disbursement Date</span>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                      <p className="font-semibold text-on-surface dark:text-white">
                                                        {loanDetails.disbursement_date
                                                          ? new Date(loanDetails.disbursement_date).toLocaleDateString()
                                                          : <span className="italic text-neutral-600 dark:text-neutral-400/50">Un-disbursed</span>}
                                                      </p>
                                                      {isAdminOrManager && !isTableEditLocked && (
                                                        <button
                                                          type="button"
                                                          onClick={(e) => handleOpenDisburseDateModal(loan, e)}
                                                          className="p-1 text-neutral-400 hover:text-primary dark:hover:text-secondary rounded transition-colors cursor-pointer"
                                                          title="Edit Disbursement Date"
                                                        >
                                                          <Pencil className="w-3 h-3" />
                                                        </button>
                                                      )}
                                                    </div>
                                                  </div>
                                                  <div>
                                                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase">
                                                      {loanDetails.status === 'pending_approval' ? 'Net Take-Home (Est.)' : 'Net Proceeds Released'}
                                                    </span>
                                                    <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                                      ₱{parseFloat(loanDetails.net_proceeds || loanDetails.principal_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </p>
                                                    {parseFloat(loanDetails.total_deductions || 0) > 0 && (
                                                      <span className="text-[10px] text-neutral-500 block">
                                                        (Less: ₱{parseFloat(loanDetails.total_deductions).toLocaleString('en-US', { minimumFractionDigits: 2 })} deductions)
                                                      </span>
                                                    )}
                                                  </div>
                                                </div>

                                                {/* Action Buttons: Check Voucher, Print Schedule, Excel Export, Disburse / Reject */}
                                                <div className="flex flex-wrap items-center gap-2">
                                                  {loan.status !== 'pending_approval' && (
                                                    <>
                                                      {isAdminOrManager && (
                                                        <button
                                                          type="button"
                                                          onClick={() => openVoucherModal(loanDetails)}
                                                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-outline-variant bg-white dark:bg-surface-container-low hover:bg-neutral-50 dark:hover:bg-neutral-800 text-on-surface dark:text-white font-bold rounded-full text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
                                                          title="Configure, edit, and print check disbursement voucher"
                                                        >
                                                          <FileEdit className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                                                          Check Voucher
                                                        </button>
                                                      )}

                                                      <button
                                                        type="button"
                                                        onClick={() => exportSingleLoanScheduleToExcel(loanDetails)}
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-outline-variant bg-white dark:bg-surface-container-low hover:bg-neutral-50 dark:hover:bg-neutral-800 text-on-surface dark:text-white font-bold rounded-full text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
                                                        title="Export amortization ledger to Excel"
                                                      >
                                                        <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                                        Export (Excel)
                                                      </button>
                                                    </>
                                                  )}

                                                  {isAdminOrManager && (loan.status === 'pending_approval' || (loan.status === 'approved' && !loan.disbursed_at)) && (
                                                    <>
                                                      {loan.status === 'pending_approval' && (
                                                        <button
                                                          type="button"
                                                          onClick={() => handleRejectLoan(loan.id)}
                                                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-tertiary/40 bg-tertiary/10 hover:bg-tertiary/20 text-tertiary font-bold rounded-full text-xs transition-all active:scale-95 cursor-pointer"
                                                        >
                                                          <XCircle className="w-3.5 h-3.5" />
                                                          Reject
                                                        </button>
                                                      )}
                                                      <button
                                                        type="button"
                                                        onClick={() => openApprovalModal(loan, loanDetails)}
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary dark:text-secondary font-bold rounded-full text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
                                                        title="Edit loan amount, term months, and configure deductions before disbursement"
                                                      >
                                                        <Pencil className="w-3.5 h-3.5" />
                                                        Edit & Adjust Months / Terms
                                                      </button>
                                                    </>
                                                  )}
                                                </div>
                                              </div>

                                              {loan.status === 'pending_approval' && (
                                                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center gap-3 text-amber-700 dark:text-amber-300">
                                                  <Clock className="w-5 h-5 shrink-0" />
                                                  <div className="text-xs">
                                                    <span className="font-bold">Application Pending Review:</span> Amortization schedules, disbursement vouchers, and repayment ledgers will be generated once this loan has been approved and disbursed.
                                                  </div>
                                                </div>
                                              )}


                                              {/* Repayment Schedules Info Card */}
                                              {loanDetails.schedule && loanDetails.schedule.length > 0 && (
                                                <div className="p-4 bg-neutral-50 dark:bg-surface-container-low rounded-2xl border border-outline-variant/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                                  <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary flex items-center justify-center shrink-0">
                                                      <Calendar className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                      <h5 className="font-headline font-bold text-xs text-on-surface dark:text-white uppercase">
                                                        Amortization Repayment Ledger Schedule
                                                      </h5>
                                                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                                                        {loanDetails.schedule.length} Repayment Installments • Click Print Amortization to view and print full schedule ledger
                                                      </p>
                                                    </div>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() => openPrintAmortizationModal(loanDetails)}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold rounded-xl text-xs shadow-xs hover:opacity-90 transition-all cursor-pointer shrink-0"
                                                  >
                                                    <Printer className="w-3.5 h-3.5" />
                                                    <span>View & Print Amortization</span>
                                                  </button>
                                                </div>
                                              )}

                                              {/* Payment Ledger Log */}
                                              {loanDetails.payments && loanDetails.payments.length > 0 && (
                                                <div className="space-y-3">
                                                  <h5 className="font-headline text-xs font-bold text-neutral-600 dark:text-neutral-400 uppercase">Repayment Receipts Ledger</h5>
                                                  <div className="overflow-x-auto border border-outline-variant/40 rounded-2xl">
                                                    <table className="w-full text-left text-xs border-collapse">
                                                      <thead className="bg-surface-container-low dark:bg-surface-container-high/40 border-b border-outline-variant/40">
                                                        <tr>
                                                          <th className="px-4 py-2.5 font-bold text-neutral-600 dark:text-neutral-400 font-mono">Reference No</th>
                                                          <th className="px-4 py-2.5 font-bold text-neutral-600 dark:text-neutral-400">Amount Paid</th>
                                                          <th className="px-4 py-2.5 font-bold text-neutral-600 dark:text-neutral-400">Payment Method</th>
                                                          <th className="px-4 py-2.5 font-bold text-neutral-600 dark:text-neutral-400">Booking Date</th>
                                                          <th className="px-4 py-2.5 font-bold text-neutral-600 dark:text-neutral-400 text-right">Receipt</th>
                                                        </tr>
                                                      </thead>
                                                      <tbody className="divide-y divide-outline-variant/35 font-mono">
                                                        {loanDetails.payments?.map((pay: any) => (
                                                          <tr key={pay.id} className="hover:bg-neutral/5">
                                                            <td className="px-4 py-2 font-bold">{pay.reference_no || 'N/A'}</td>
                                                            <td className="px-4 py-2 text-primary font-bold">{formatCurrency(parseFloat(pay.amount))}</td>
                                                            <td className="px-4 py-2 font-sans">{pay.payment_method}</td>
                                                            <td className="px-4 py-2 font-sans">{new Date(pay.payment_date).toLocaleString()}</td>
                                                            <td className="px-4 py-2 text-right">
                                                              <div className="flex items-center justify-end gap-1.5">
                                                                <button
                                                                  onClick={() => downloadReceipt(loanDetails, pay)}
                                                                  disabled={downloadingPaymentId === pay.id}
                                                                  className="px-3 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-750 dark:text-emerald-300 border border-emerald-250/30 hover:bg-emerald-100 hover:border-emerald-300 rounded-lg text-[9px] font-bold tracking-wide transition-all active:scale-95 flex items-center gap-1 disabled:opacity-50"
                                                                >
                                                                  {downloadingPaymentId === pay.id ? (
                                                                    <>
                                                                      <Loader2 className="w-2.5 h-2.5 animate-spin" /> Saving...
                                                                    </>
                                                                  ) : (
                                                                    <>
                                                                      <Download className="w-2.5 h-2.5" /> Download
                                                                    </>
                                                                  )}
                                                                </button>
                                                                <button
                                                                  onClick={() => openReceiptModal(loanDetails, pay)}
                                                                  className="px-3 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-750 dark:text-emerald-300 border border-emerald-250/30 hover:bg-emerald-100 hover:border-emerald-300 rounded-lg text-[9px] font-bold tracking-wide transition-all active:scale-95 flex items-center gap-1"
                                                                >
                                                                  <Printer className="w-2.5 h-2.5" /> Print
                                                                </button>
                                                              </div>
                                                            </td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    )}
                                  </React.Fragment>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Quick Edit Confirmation Dialog */}
                    {pendingLoanFieldUpdate && isAdminOrManager && typeof document !== 'undefined' && createPortal(
                      <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-neutral-950/60 backdrop-blur-xs p-4 animate-modal-backdrop">
                        <div className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl shadow-2xl p-6 max-w-sm w-full space-y-4 animate-modal-pop">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                              <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-bold text-sm text-on-surface dark:text-white">Confirm Field Change</h4>
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                {pendingLoanFieldUpdate.loanLaf ? `LAF #${pendingLoanFieldUpdate.loanLaf}` : `Contract ID #${pendingLoanFieldUpdate.loanId}`}
                              </p>
                            </div>
                          </div>

                          <div className="p-3.5 bg-neutral-50 dark:bg-surface-container rounded-2xl border border-outline-variant/50 text-xs space-y-2">
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              Are you sure you want to change <strong>{pendingLoanFieldUpdate.fieldName}</strong> for <strong>{pendingLoanFieldUpdate.borrowerName}</strong>?
                            </p>
                            <div className="flex items-center justify-between gap-2 pt-1 font-mono text-xs bg-white dark:bg-surface-container-high p-2 rounded-xl border border-outline-variant/30">
                              <span className="px-2 py-0.5 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 line-through truncate max-w-[100px]">
                                {pendingLoanFieldUpdate.oldValue}
                              </span>
                              <span className="text-neutral-400 font-sans">&rarr;</span>
                              <span className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold truncate max-w-[120px]">
                                {pendingLoanFieldUpdate.newValue}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setPendingLoanFieldUpdate(null)}
                              className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleConfirmLoanFieldUpdate}
                              className="px-4 py-2 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-xl text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5 shadow-xs"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirm Update</span>
                            </button>
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}

                    {/* Animated Floating Dropdown Popover for Table Rows */}
                    {tableDropdownState && isAdminOrManager && typeof document !== 'undefined' && (() => {
                      const targetLoan = loans.find(l => String(l.id) === String(tableDropdownState.loanId));
                      if (!targetLoan) return null;

                      const shouldOpenUpwards = typeof window !== 'undefined' && (tableDropdownState.rect.bottom + 300 > window.innerHeight) && (tableDropdownState.rect.top > 300);

                      return createPortal(
                        <div
                          data-table-dropdown-popover="true"
                          className="fixed z-[9999] bg-white/95 dark:bg-surface-container-high/95 backdrop-blur-md border border-outline-variant/80 rounded-2xl shadow-2xl p-1.5 animate-in fade-in zoom-in-95 duration-150 custom-scrollbar"
                          style={{
                            ...(shouldOpenUpwards
                              ? { bottom: `${window.innerHeight - tableDropdownState.rect.top + 6}px` }
                              : { top: `${tableDropdownState.rect.bottom + 6}px` }),
                            left: `${tableDropdownState.rect.left + tableDropdownState.rect.width / 2}px`,
                            transform: 'translateX(-50%)',
                            minWidth: tableDropdownState.type === 'account' ? '150px' : (tableDropdownState.type === 'mode' ? '140px' : '220px'),
                            maxHeight: '360px',
                            overflowY: 'auto'
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {tableDropdownState.type === 'account' && (
                            <div className="space-y-1">
                              <div className="px-2.5 py-1 text-[10px] font-bold text-neutral-400 dark:text-neutral-400 uppercase tracking-wider">
                                Select Account
                              </div>
                              {ACCOUNT_CLASSIFICATIONS.map((acct) => {
                                const isSelected = resolveAccountClassification(targetLoan) === acct;
                                return (
                                  <button
                                    key={acct}
                                    type="button"
                                    onClick={() => {
                                      const currentAcct = resolveAccountClassification(targetLoan);
                                      setTableDropdownState(null);
                                      if (currentAcct === acct) return;
                                      setPendingLoanFieldUpdate({
                                        loanId: targetLoan.id,
                                        loanLaf: targetLoan.laf_no,
                                        borrowerName: formatBorrowerName(targetLoan),
                                        fieldKey: 'account_classification',
                                        fieldName: 'Account Classification',
                                        oldValue: currentAcct,
                                        newValue: acct
                                      });
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                    }`}
                                  >
                                    <span>{acct}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {tableDropdownState.type === 'purpose' && (
                            <div className="space-y-0.5">
                              <div className="px-2.5 py-1 text-[10px] font-bold text-neutral-400 dark:text-neutral-400 uppercase tracking-wider">
                                Select Purpose
                              </div>
                              {LOAN_PURPOSES.map((purp) => {
                                const currentPurp = resolvePurpose(targetLoan);
                                const isSelected = currentPurp === purp || (purp === 'Others' && currentPurp && !(LOAN_PURPOSES as readonly string[]).includes(currentPurp));
                                return (
                                  <button
                                    key={purp}
                                    type="button"
                                    onClick={() => {
                                      if (purp === 'Others') {
                                        setTableDropdownState(null);
                                        setCustomPurposeModalLoan(targetLoan);
                                        setCustomPurposeInput(currentPurp && !(LOAN_PURPOSES as readonly string[]).includes(currentPurp) ? currentPurp : '');
                                      } else {
                                        setTableDropdownState(null);
                                        if (currentPurp === purp) return;
                                        setPendingLoanFieldUpdate({
                                          loanId: targetLoan.id,
                                          loanLaf: targetLoan.laf_no,
                                          borrowerName: formatBorrowerName(targetLoan),
                                          fieldKey: 'purpose',
                                          fieldName: 'Loan Purpose',
                                          oldValue: currentPurp || '—',
                                          newValue: purp
                                        });
                                      }
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                    }`}
                                  >
                                    <span>{purp}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {tableDropdownState.type === 'mode' && (
                            <div className="space-y-1">
                              <div className="px-2.5 py-1 text-[10px] font-bold text-neutral-400 dark:text-neutral-400 uppercase tracking-wider">
                                Payment Mode
                              </div>
                              {['SD 2', 'Hand -in', 'SD 30', 'SD 15'].map((mode) => {
                                const currentMode = formatPaymentMode(targetLoan.payment_mode);
                                const isSelected = currentMode === mode;
                                return (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => {
                                      const currentMode = formatPaymentMode(targetLoan.payment_mode);
                                      setTableDropdownState(null);
                                      if (currentMode === mode) return;
                                      setPendingLoanFieldUpdate({
                                        loanId: targetLoan.id,
                                        loanLaf: targetLoan.laf_no,
                                        borrowerName: formatBorrowerName(targetLoan),
                                        fieldKey: 'payment_mode',
                                        fieldName: 'Payment Mode',
                                        oldValue: currentMode,
                                        newValue: mode
                                      });
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                    }`}
                                  >
                                    <span>{mode}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>,
                        document.body
                      );
                    })()}

                    {/* Custom Purpose Modal (Portaled to document.body for true viewport centering matching other modals) */}
                    {customPurposeModalLoan && isAdminOrManager && typeof document !== 'undefined' && createPortal(
                      <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop"
                        onClick={() => setCustomPurposeModalLoan(null)}
                      >
                        <div
                          className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop space-y-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Header */}
                          <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30">
                            <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                              <FileEdit className="w-5 h-5 text-primary dark:text-secondary" />
                              <span>Specify Loan Purpose</span>
                            </h3>
                            <button
                              type="button"
                              onClick={() => setCustomPurposeModalLoan(null)}
                              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all cursor-pointer"
                              title="Close (Esc)"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Borrower & Contract Details Info Card */}
                          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-outline-variant/40 space-y-1 text-xs">
                            <div className="text-neutral-500 font-semibold">Borrower:</div>
                            <div className="font-bold text-on-surface dark:text-white text-sm">
                              {formatBorrowerName(customPurposeModalLoan)}
                            </div>
                            <div className="text-[11px] text-neutral-400 font-mono">
                              {customPurposeModalLoan.product_name || 'Loan'} • {customPurposeModalLoan.laf_no ? `LAF #${customPurposeModalLoan.laf_no}` : `Contract #${String(customPurposeModalLoan.id).slice(0, 8)}`}
                            </div>
                          </div>

                          {/* Purpose Form */}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const finalPurpose = customPurposeInput.trim() || 'Others';
                              handleQuickUpdateLoan(customPurposeModalLoan.id, { purpose: finalPurpose });
                              setCustomPurposeModalLoan(null);
                            }}
                            className="space-y-4"
                          >
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-on-surface dark:text-white">
                                Purpose Description *
                              </label>
                              <div className="relative">
                                <input
                                  ref={customPurposeInputRef}
                                  type="text"
                                  value={customPurposeInput}
                                  onChange={(e) => setCustomPurposeInput(e.target.value)}
                                  placeholder="e.g. Travel, Tuition / School Fees, Farm Inputs, House Repair..."
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                                {customPurposeInput && (
                                  <button
                                    type="button"
                                    onClick={() => setCustomPurposeInput('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-1 rounded-full cursor-pointer"
                                    title="Clear"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons matching other modals */}
                            <div className="flex gap-3 pt-2">
                              <button
                                type="button"
                                onClick={() => setCustomPurposeModalLoan(null)}
                                className="flex-1 py-2.5 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-neutral-700 dark:text-neutral-300 rounded-xl font-bold transition-colors cursor-pointer text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="flex-1 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-xl font-bold hover:opacity-90 transition-opacity cursor-pointer text-xs shadow-md flex items-center justify-center gap-1.5"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Save Purpose</span>
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>,
                      document.body
                    )}
                    {/* Manual Remarks Modal (Portaled to document.body for true viewport centering) */}
                    {remarksModalLoan && typeof document !== 'undefined' && createPortal(
                      <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop"
                        onClick={() => setRemarksModalLoan(null)}
                      >
                        <div
                          className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop space-y-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Header */}
                          <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30">
                            <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                              <FileEdit className="w-5 h-5 text-primary dark:text-secondary" />
                              <span>Manual Loan Remarks</span>
                            </h3>
                            <button
                              type="button"
                              onClick={() => setRemarksModalLoan(null)}
                              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all cursor-pointer"
                              title="Close (Esc)"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Borrower & Contract Details Info Card */}
                          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-outline-variant/40 space-y-1 text-xs">
                            <div className="text-neutral-500 font-semibold">Borrower:</div>
                            <div className="font-bold text-on-surface dark:text-white text-sm">
                              {formatBorrowerName(remarksModalLoan)}
                            </div>
                            <div className="text-[11px] text-neutral-400 font-mono">
                              {remarksModalLoan.product_name || 'Loan'} • {remarksModalLoan.laf_no ? `LAF #${remarksModalLoan.laf_no}` : `Contract #${String(remarksModalLoan.id).slice(0, 8)}`}
                            </div>
                          </div>

                          {/* Remarks Form */}
                          <form
                            onSubmit={handleSaveRemarks}
                            className="space-y-4"
                          >
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-on-surface dark:text-white">
                                Remarks / Notes
                              </label>
                              <div className="relative">
                                <textarea
                                  rows={3}
                                  value={remarksInputVal}
                                  onChange={(e) => setRemarksInputVal(e.target.value)}
                                  placeholder="e.g. 06/29/2026, PAID THRU 26-108, C/O DIVIDENDS, Special collateral..."
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                                  autoFocus
                                />
                                {remarksInputVal && (
                                  <button
                                    type="button"
                                    onClick={() => setRemarksInputVal('')}
                                    className="absolute right-2.5 top-2.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-1 rounded-full cursor-pointer"
                                    title="Clear"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-3 pt-2">
                              <button
                                type="button"
                                onClick={() => setRemarksModalLoan(null)}
                                className="flex-1 py-2.5 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-neutral-700 dark:text-neutral-300 rounded-xl font-bold transition-colors cursor-pointer text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={remarksSubmitting}
                                className="flex-1 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-xl font-bold hover:opacity-90 transition-opacity cursor-pointer text-xs shadow-md flex items-center justify-center gap-1.5 disabled:opacity-50"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{remarksSubmitting ? 'Saving...' : 'Save Remarks'}</span>
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>,
                      document.body
                    )}

                    {/* DISBURSEMENT / RELEASE DATE EDIT MODAL */}
                    {disburseDateModalLoan && typeof document !== 'undefined' && createPortal(
                      <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop"
                        onClick={() => setDisburseDateModalLoan(null)}
                      >
                        <div
                          className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop space-y-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30">
                            <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                              <Calendar className="w-5 h-5 text-primary dark:text-secondary" />
                              <span>Edit Release / Disbursement Date</span>
                            </h3>
                            <button
                              type="button"
                              onClick={() => setDisburseDateModalLoan(null)}
                              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all cursor-pointer"
                              title="Close (Esc)"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-outline-variant/40 space-y-1 text-xs">
                            <div className="text-neutral-500 font-semibold">Borrower:</div>
                            <div className="font-bold text-on-surface dark:text-white text-sm">
                              {formatBorrowerName(disburseDateModalLoan)}
                            </div>
                            <div className="text-[11px] text-neutral-400 font-mono">
                              {disburseDateModalLoan.product_name || 'Loan'} • {disburseDateModalLoan.laf_no ? `LAF #${disburseDateModalLoan.laf_no}` : `Contract #${String(disburseDateModalLoan.id).slice(0, 8)}`}
                            </div>
                          </div>

                          <form onSubmit={handleSaveDisburseDate} className="space-y-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-on-surface dark:text-white">
                                Release / Disbursement Date
                              </label>
                              <input
                                type="date"
                                value={disburseDateInputVal}
                                onChange={(e) => setDisburseDateInputVal(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                                autoFocus
                              />
                            </div>

                            <label className="group flex items-start gap-3 p-2.5 -mx-2.5 rounded-2xl hover:bg-neutral-100/70 dark:hover:bg-neutral-800/40 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer select-none transition-colors duration-200">
                              <input
                                type="checkbox"
                                checked={disburseDateRecalc}
                                onChange={(e) => setDisburseDateRecalc(e.target.checked)}
                                className="sr-only"
                              />
                              <span
                                className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-all duration-200 group-active:scale-90 ${
                                  disburseDateRecalc
                                    ? 'bg-primary dark:bg-secondary border-primary dark:border-secondary text-white dark:text-neutral-950 shadow-xs scale-100'
                                    : 'bg-white dark:bg-surface-container-high border-outline-variant group-hover:border-primary/60 dark:group-hover:border-secondary/60'
                                }`}
                              >
                                <Check className={`w-3 h-3 stroke-[3] transition-all duration-200 ${disburseDateRecalc ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} />
                              </span>
                              <span>
                                <strong className="font-semibold text-on-surface dark:text-white">Recalculate Due Dates & Maturity Date</strong>
                                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                                  Updates installment due dates if no payments have been recorded yet.
                                </span>
                              </span>
                            </label>

                            {(disburseDateModalLoan.status === 'approved' || disburseDateModalLoan.status === 'pending_approval') && disburseDateInputVal && !disburseDateMarkPaid && (
                              <label className="group flex items-start gap-3 p-2.5 -mx-2.5 rounded-2xl hover:bg-neutral-100/70 dark:hover:bg-neutral-800/40 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer select-none transition-colors duration-200 animate-in fade-in slide-in-from-top-1 duration-200">
                                <input
                                  type="checkbox"
                                  checked={disburseDateActivate}
                                  onChange={(e) => setDisburseDateActivate(e.target.checked)}
                                  className="sr-only"
                                />
                                <span
                                  className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-all duration-200 group-active:scale-90 ${
                                    disburseDateActivate
                                      ? 'bg-primary dark:bg-secondary border-primary dark:border-secondary text-white dark:text-neutral-950 shadow-xs scale-100'
                                      : 'bg-white dark:bg-surface-container-high border-outline-variant group-hover:border-primary/60 dark:group-hover:border-secondary/60'
                                  }`}
                                >
                                  <Check className={`w-3 h-3 stroke-[3] transition-all duration-200 ${disburseDateActivate ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} />
                                </span>
                                <span>
                                  <strong className="font-semibold text-on-surface dark:text-white">Mark Loan as Active (Disbursed)</strong>
                                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                                    Changes status from Approved/Pending to Active without creating a Check Voucher.
                                  </span>
                                </span>
                              </label>
                            )}

                            <label className="group flex items-start gap-3 p-2.5 -mx-2.5 rounded-2xl hover:bg-neutral-100/70 dark:hover:bg-neutral-800/40 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer select-none transition-colors duration-200">
                              <input
                                type="checkbox"
                                checked={disburseDateMarkPaid}
                                onChange={(e) => setDisburseDateMarkPaid(e.target.checked)}
                                className="sr-only"
                              />
                              <span
                                className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-all duration-200 group-active:scale-90 ${
                                  disburseDateMarkPaid
                                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs scale-100'
                                    : 'bg-white dark:bg-surface-container-high border-outline-variant group-hover:border-emerald-500/60'
                                }`}
                              >
                                <Check className={`w-3 h-3 stroke-[3] transition-all duration-200 ${disburseDateMarkPaid ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} />
                              </span>
                              <span>
                                <strong className="font-semibold text-on-surface dark:text-white">Mark as Fully Paid</strong>
                                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                                  Marks all installments as paid and sets remaining balance to ₱0.00 (for settled prior-year loans).
                                </span>
                              </span>
                            </label>

                            <div className="flex gap-3 pt-2">
                              <button
                                type="button"
                                onClick={() => setDisburseDateModalLoan(null)}
                                className="flex-1 py-2.5 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-neutral-700 dark:text-neutral-300 rounded-xl font-bold transition-colors cursor-pointer text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={disburseDateSubmitting}
                                className="flex-1 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-xl font-bold hover:opacity-90 transition-opacity cursor-pointer text-xs shadow-md flex items-center justify-center gap-1.5 disabled:opacity-50"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{disburseDateSubmitting ? 'Saving...' : 'Save Date'}</span>
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>,
                      document.body
                    )}

                    {/* Table Footer: Pagination or Expanded Banner */}
                    {isLoansExpandedAll ? (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border border-outline-variant/65 rounded-3xl p-4 bg-white dark:bg-surface-container-low shadow-sm animate-in fade-in duration-200">
                        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                          <span className="w-2 h-2 rounded-full bg-primary dark:bg-secondary animate-pulse" />
                          <span>Expanded Full Table: Displaying all {totalLoansCount} contracts</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsLoansExpandedAll(false)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 border border-outline-variant rounded-full text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                          title="Restore pagination (8 contracts per page)"
                        >
                          <Minimize2 className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                          <span>Minimize Table</span>
                        </button>
                      </div>
                    ) : totalLoansPages > 1 ? (
                      <div className="flex flex-col md:flex-row items-center justify-between gap-4 border border-outline-variant/65 rounded-3xl p-4 bg-white dark:bg-surface-container-low shadow-sm">
                        <span className="font-body text-xs text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                          Displaying {loansStartIdx + 1} - {Math.min(loansStartIdx + LOANS_PER_PAGE, totalLoansCount)} of {totalLoansCount} contracts
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 justify-center">
                          <button
                            disabled={loansPage === 1}
                            onClick={() => setLoansPage(p => Math.max(1, p - 1))}
                            className="px-3.5 py-1.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 transition-colors disabled:opacity-40 cursor-pointer text-neutral-700 dark:text-neutral-300"
                          >
                            Previous
                          </button>
                          {getPaginationNumbers(loansPage, totalLoansPages).map((p, idx) => {
                            if (p === '...') {
                              return (
                                <span key={`ellipsis-${idx}`} className="w-8 h-8 flex items-center justify-center text-xs text-neutral-400 font-bold select-none">
                                  ...
                                </span>
                              );
                            }
                            const pageNum = Number(p);
                            return (
                              <button
                                key={`page-${pageNum}`}
                                onClick={() => setLoansPage(pageNum)}
                                className={`w-8 h-8 rounded-full text-xs font-bold border transition-all cursor-pointer ${loansPage === pageNum
                                  ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 border-primary dark:border-secondary shadow-xs'
                                  : 'border-outline-variant hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400'
                                  }`}
                              >
                                {pageNum}
                              </button>
                            );
                          })}
                          <button
                            disabled={loansPage >= totalLoansPages}
                            onClick={() => setLoansPage(p => Math.min(totalLoansPages, p + 1))}
                            className="px-3.5 py-1.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 transition-colors disabled:opacity-40 cursor-pointer text-neutral-700 dark:text-neutral-300"
                          >
                            Next
                          </button>

                          {/* Expand All Button */}
                          <button
                            type="button"
                            onClick={() => setIsLoansExpandedAll(true)}
                            className="ml-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-primary/30 bg-primary/5 hover:bg-primary/10 dark:bg-secondary/10 dark:hover:bg-secondary/20 text-primary dark:text-secondary text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                            title="Expand table to display all contracts on page"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Expand All</span>
                          </button>
                        </div>
                      </div>
                    ) : totalLoansCount > 0 ? (
                      <div className="flex items-center justify-between border border-outline-variant/65 rounded-3xl p-4 bg-white dark:bg-surface-container-low shadow-sm">
                        <span className="font-body text-xs text-neutral-600 dark:text-neutral-400">
                          Displaying all {totalLoansCount} contracts
                        </span>
                      </div>
                    ) : null}
                  </div>
                );
              })()
            )}
          </div>
        ) : activeTab === 'vouchers' ? (
          <LoanVouchersTab 
            isAdminOrManager={isAdminOrManager} 
            initialSearch={searchParams.get('search') || ''}
          />
        ) : activeTab === 'payments' ? (
          <div className="space-y-6">
            {/* Header & Quick Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="font-headline font-bold text-base text-on-surface dark:text-white flex items-center gap-2">
                  {isAdminOrManager ? (
                    <>
                      <Banknote className="w-5 h-5 text-primary dark:text-secondary" /> Loan Repayments Ledger
                    </>
                  ) : (
                    <>
                      <History className="w-5 h-5 text-primary dark:text-secondary" /> Loan Payment Transaction History
                    </>
                  )}
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  {isAdminOrManager
                    ? 'Complete audit log of all loan amortizations, collections, and official payment receipts.'
                    : 'Personal transaction history of all loan repayments, amortization receipts, and payments toward your loan balance.'}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {isAdminOrManager && (
                  <button
                    onClick={() => setIsRepaymentModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Book Repayment
                  </button>
                )}
                <button
                  onClick={exportPaymentsToExcel}
                  disabled={loanPayments.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-outline-variant/60 rounded-full hover:bg-neutral-50 dark:hover:bg-neutral-800 text-on-surface dark:text-white transition-all active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Export Excel
                </button>
                <button
                  onClick={() => loadLoanPayments()}
                  className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-outline-variant/60 rounded-full hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95 cursor-pointer"
                  title="Refresh payments list"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${paymentsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Quick Metrics Cards */}
            {(() => {
              const totalCollected = loanPayments.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
              const totalPrincipal = loanPayments.reduce((acc, curr) => acc + parseFloat(curr.principal_paid || 0), 0);
              const totalInterest = loanPayments.reduce((acc, curr) => acc + parseFloat(curr.interest_paid || 0), 0);
              const transactionCount = loanPayments.length;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-3xl bg-white dark:bg-surface-container-low border border-outline-variant/65 shadow-xs">
                    <div className="flex items-center justify-between text-neutral-500 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                        {isAdminOrManager ? 'Total Collections' : 'Total Repayments'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary flex items-center justify-center">
                        <Banknote className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="font-mono text-xl font-bold text-on-surface dark:text-white">
                      {formatCurrency(totalCollected)}
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1 font-medium">
                      {isAdminOrManager ? 'All recorded loan repayments' : 'Total payments on loan balance'}
                    </p>
                  </div>

                  <div className="p-4 rounded-3xl bg-white dark:bg-surface-container-low border border-outline-variant/65 shadow-xs">
                    <div className="flex items-center justify-between text-neutral-500 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                        {isAdminOrManager ? 'Principal Recovered' : 'Principal Paid'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                        <CreditCard className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(totalPrincipal)}
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1 font-medium">
                      {isAdminOrManager ? 'Credited to principal balance' : 'Credited towards principal'}
                    </p>
                  </div>

                  <div className="p-4 rounded-3xl bg-white dark:bg-surface-container-low border border-outline-variant/65 shadow-xs">
                    <div className="flex items-center justify-between text-neutral-500 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                        {isAdminOrManager ? 'Interest Earned' : 'Interest Paid'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                        <Percent className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="font-mono text-xl font-bold text-blue-700 dark:text-blue-400">
                      {formatCurrency(totalInterest)}
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1 font-medium">Finance charges & interest paid</p>
                  </div>

                  <div className="p-4 rounded-3xl bg-white dark:bg-surface-container-low border border-outline-variant/65 shadow-xs">
                    <div className="flex items-center justify-between text-neutral-500 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Transactions</span>
                      <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="font-mono text-xl font-bold text-on-surface dark:text-white">
                      {transactionCount}
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1 font-medium">
                      {isAdminOrManager ? 'Successful payment entries' : 'Payment receipts recorded'}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Filter and Search Controls */}
            <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-4 shadow-xs">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={paymentsSearch}
                    onChange={(e) => setPaymentsSearch(e.target.value)}
                    placeholder={isAdminOrManager ? "Search borrower name, member ID, LAF #, receipt OR #, or reference no..." : "Search LAF #, loan product, receipt OR #, or reference no..."}
                    className="w-full pl-10 pr-4 py-2 text-xs bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/50 rounded-2xl focus:outline-none focus:ring-1 focus:ring-primary dark:focus:ring-secondary text-on-surface dark:text-white"
                  />
                  {paymentsSearch && (
                    <button
                      onClick={() => setPaymentsSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 px-3 py-2 bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/50 rounded-2xl text-xs">
                    <Filter className="w-3.5 h-3.5 text-neutral-500" />
                    <select
                      value={paymentsMethodFilter}
                      onChange={(e) => setPaymentsMethodFilter(e.target.value)}
                      className="bg-transparent border-none text-xs text-on-surface dark:text-white font-semibold focus:outline-none cursor-pointer pr-2"
                    >
                      <option value="all">All Payment Channels</option>
                      <option value="Cash">Cash</option>
                      <option value="Salary Deduction">Salary Deduction</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Check">Check</option>
                      <option value="Online">Online Payment</option>
                    </select>
                  </div>

                  {(paymentsSearch || paymentsMethodFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setPaymentsSearch('');
                        setPaymentsMethodFilter('all');
                      }}
                      className="px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-2xl border border-rose-200 dark:border-rose-900/50 transition-all font-semibold cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Payments Table */}
            <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl overflow-hidden shadow-xs">
              {paymentsLoading ? (
                <div className="p-6">
                  <SkeletonTable rows={5} cols={isAdminOrManager ? 10 : 9} />
                </div>
              ) : loanPayments.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <div className="w-14 h-14 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto mb-3 text-neutral-400">
                    <Banknote className="w-7 h-7" />
                  </div>
                  <h4 className="font-headline font-bold text-sm text-on-surface dark:text-white">No Payment Records Found</h4>
                  {(paymentsSearch || paymentsMethodFilter !== 'all') && (
                    <p className="text-xs text-neutral-500 mt-1 max-w-sm mx-auto">
                      No repayment records matched your current search filters.
                    </p>
                  )}
                  {(paymentsSearch || paymentsMethodFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setPaymentsSearch('');
                        setPaymentsMethodFilter('all');
                      }}
                      className="mt-3 px-4 py-1.5 text-xs font-bold text-primary dark:text-secondary hover:underline cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                (() => {
                  const totalPaymentPages = Math.ceil(loanPayments.length / paymentsPerPage) || 1;
                  const indexOfFirstPayment = (paymentsPage - 1) * paymentsPerPage;
                  const indexOfLastPayment = paymentsPage * paymentsPerPage;
                  const paginatedPayments = loanPayments.slice(indexOfFirstPayment, indexOfLastPayment);

                  return (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-neutral-50 dark:bg-neutral-900/60 border-b border-outline-variant/50 text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider">
                              <th className="px-4 py-3.5 whitespace-nowrap">Receipt</th>
                              <th className="px-4 py-3.5 whitespace-nowrap">Payment Date</th>
                              {isAdminOrManager && <th className="px-4 py-3.5 whitespace-nowrap">Borrower</th>}
                              <th className="px-4 py-3.5 whitespace-nowrap">LAF</th>
                              <th className="px-4 py-3.5 whitespace-nowrap">Product</th>
                              <th className="px-4 py-3.5 whitespace-nowrap">Payment Method</th>
                              <th className="px-4 py-3.5 whitespace-nowrap text-right">Principal Paid</th>
                              <th className="px-4 py-3.5 whitespace-nowrap text-right">Interest Paid</th>
                              <th className="px-4 py-3.5 whitespace-nowrap text-right">Total Paid</th>
                              <th className="px-4 py-3.5 whitespace-nowrap text-right">Receipt Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-outline-variant/30">
                            {paginatedPayments.map((p: any) => {
                              const cleanReceipt = getCleanReceiptIdentifier(p);
                              const borrowerName = `${p.last_name || ''}, ${p.first_name || ''}`.trim() || 'N/A';
                              const paymentDateFormatted = p.payment_date
                                ? new Date(p.payment_date).toLocaleDateString('en-US', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric'
                                  })
                                : '—';
                              const paymentTime = p.payment_date
                                ? new Date(p.payment_date).toLocaleTimeString('en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : '';
                              const methodInfo = formatDisplayPaymentMethod(p.payment_method, p.reference_no);

                              return (
                                <tr
                                  key={p.id}
                                  onClick={() => setSelectedPaymentForModal(p)}
                                  className="hover:bg-neutral-50/90 dark:hover:bg-neutral-900/60 transition-colors cursor-pointer group"
                                  title="Click to view payment transaction details"
                                >
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className="font-mono font-bold text-primary dark:text-secondary bg-primary/5 dark:bg-secondary/10 px-2.5 py-1 rounded-lg border border-primary/20 dark:border-secondary/20">
                                      {cleanReceipt}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="font-medium text-on-surface dark:text-white">{paymentDateFormatted}</div>
                                    {paymentTime && (
                                      <div className="text-[10px] text-neutral-500">{paymentTime}</div>
                                    )}
                                  </td>
                                  {isAdminOrManager && (
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <div className="font-bold text-on-surface dark:text-white group-hover:text-primary dark:group-hover:text-secondary transition-colors">
                                        {borrowerName}
                                      </div>
                                      <div className="text-[10px] font-mono text-neutral-500">
                                        {p.member_no ? `ID: ${p.member_no}` : `#${p.member_id || '—'}`}
                                      </div>
                                    </td>
                                  )}
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    {p.laf_no ? (
                                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                        {p.laf_no}
                                      </span>
                                    ) : (
                                      <span className="text-neutral-400 font-medium">—</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                                      {p.product_name || 'Loan'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${methodInfo.color}`}>
                                      {methodInfo.label}
                                    </span>
                                    {p.reference_no && !['SD', 'HAND-IN', 'HAND -IN'].includes(p.reference_no.toUpperCase()) && p.reference_no !== p.payment_method && (
                                      <div className="text-[10px] font-mono text-neutral-500 mt-0.5">
                                        Ref: {p.reference_no}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono font-semibold text-neutral-700 dark:text-neutral-300">
                                    {formatCurrency(parseFloat(p.principal_paid || 0))}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono font-semibold text-neutral-700 dark:text-neutral-300">
                                    {formatCurrency(parseFloat(p.interest_paid || 0))}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono font-bold text-primary dark:text-secondary text-sm">
                                    {formatCurrency(parseFloat(p.amount || 0))}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleViewPaymentReceipt(p)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-primary dark:text-secondary bg-primary/5 hover:bg-primary/10 dark:bg-secondary/10 dark:hover:bg-secondary/20 border border-primary/20 dark:border-secondary/20 rounded-xl transition-all active:scale-95 cursor-pointer shadow-2xs"
                                        title="View and print official payment receipt"
                                      >
                                        <Receipt className="w-3.5 h-3.5" />
                                        <span>Receipt</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadPaymentReceipt(p)}
                                        className="inline-flex items-center gap-1 p-1 text-neutral-500 hover:text-neutral-800 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-all active:scale-95 cursor-pointer"
                                        title="Download receipt as PNG"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Pagination Footer */}
                      {totalPaymentPages > 1 && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-outline-variant/40 bg-white dark:bg-surface-container-low">
                          <div className="text-xs text-neutral-600 dark:text-neutral-400">
                            Displaying <strong className="text-on-surface dark:text-white">{indexOfFirstPayment + 1}</strong> to <strong className="text-on-surface dark:text-white">{Math.min(indexOfLastPayment, loanPayments.length)}</strong> of <strong className="text-on-surface dark:text-white">{loanPayments.length}</strong> payments
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap justify-center">
                            <button
                              disabled={paymentsPage === 1}
                              onClick={() => setPaymentsPage(prev => Math.max(1, prev - 1))}
                              className="px-3 py-1.5 rounded-full border border-outline-variant/60 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
                            >
                              Previous
                            </button>
                            {getPaginationNumbers(paymentsPage, totalPaymentPages).map((pItem, idx) => {
                              if (pItem === '...') {
                                return (
                                  <span key={`ell-${idx}`} className="w-8 h-8 flex items-center justify-center text-xs text-neutral-400 font-bold">
                                    ...
                                  </span>
                                );
                              }
                              const pageNum = Number(pItem);
                              return (
                                <button
                                  key={`page-${pageNum}`}
                                  onClick={() => setPaymentsPage(pageNum)}
                                  className={`w-8 h-8 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                    paymentsPage === pageNum
                                      ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 border border-primary dark:border-secondary shadow-xs'
                                      : 'border border-outline-variant/60 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                                  }`}
                                >
                                  {pageNum}
                                </button>
                              );
                            })}
                            <button
                              disabled={paymentsPage === totalPaymentPages}
                              onClick={() => setPaymentsPage(prev => Math.min(totalPaymentPages, prev + 1))}
                              className="px-3 py-1.5 rounded-full border border-outline-variant/60 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          </div>
        ) : activeTab === 'repayment_summary' ? (
          <RepaymentSummaryTab />
        ) : (
          /* PRODUCTS TAB */
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-bold text-base text-on-surface dark:text-white">Active Loan Templates Catalog</h3>
              {isAdminOrManager && (
                <button
                  onClick={() => setIsProductModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full hover:shadow-lg transition-all active:scale-95"
                >
                  <PlusCircle className="w-4 h-4" />
                  Configure New Product
                </button>
              )}
            </div>

            {isAdminOrManager && (
              <div className="mb-6 p-4 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-500/20 text-amber-700 dark:text-amber-300 rounded-2xl">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-headline font-bold text-sm text-on-surface dark:text-white">State of Calamity Status</h4>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      When declared by Admin, Calamity Loan is automatically activated and displayed to members.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-3 cursor-pointer bg-white dark:bg-surface-container-low px-4 py-2 rounded-full border border-amber-500/30 shadow-sm hover:border-amber-500 transition-all">
                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300">State of Calamity Declared:</span>
                  <input
                    type="checkbox"
                    checked={isCalamityDeclared}
                    onChange={(e) => handleToggleCalamityStatus(e.target.checked)}
                    className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                  />
                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${isCalamityDeclared ? 'bg-amber-500 text-white' : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'}`}>
                    {isCalamityDeclared ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </label>
              </div>
            )}

            {productsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : products.length === 0 ? (
              <div className="text-center py-16 bg-white dark:bg-surface-container-low rounded-3xl border border-outline-variant/60">
                <AlertTriangle className="w-8 h-8 text-neutral-600 dark:text-neutral-400/45 mx-auto mb-2" />
                <h3 className="font-headline font-bold text-on-surface dark:text-white">No Products Registered</h3>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {products.map((prod) => (
                  <div key={prod.id} className="p-6 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-sm space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-headline font-bold text-base text-on-surface dark:text-white">{prod.name}</h4>
                        <p className="text-[10px] text-neutral-600 dark:text-neutral-400 mt-0.5 capitalize">{prod.amortization_type === 'flat_rate' ? 'Straight (Flat Rate)' : 'Diminishing Balance'} Formula</p>
                      </div>
                      {isAdminOrManager ? (
                        <button
                          onClick={() => handleToggleProductStatus(prod.id, prod.is_active)}
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all active:scale-95 ${prod.is_active
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-100'
                            : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-300'
                            }`}
                          title="Click to toggle product status"
                        >
                          {prod.is_active ? 'Active' : 'Inactive'}
                        </button>
                      ) : (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${prod.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}>
                          {prod.is_active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4 border-t border-outline-variant/40 pt-4 text-xs font-body">
                      <div>
                        <span className="text-[10px] text-neutral-600 dark:text-neutral-400 uppercase font-bold">Interest Rate</span>
                        <p className="font-headline text-base font-extrabold text-primary dark:text-secondary mt-0.5">
                          {(parseFloat(prod.interest_rate) <= 1 ? parseFloat(prod.interest_rate) * 100 : parseFloat(prod.interest_rate)).toFixed(0)}% p.a.
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-neutral-600 dark:text-neutral-400 uppercase font-bold">Term Limit</span>
                        <p className="font-headline text-base font-extrabold text-on-surface dark:text-white mt-0.5">
                          {prod.term_months} Months
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-outline-variant/40 pt-4 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <span>Borrowing Range Limits:</span>
                      <p className="font-mono font-bold text-on-surface dark:text-white mt-0.5">
                        {formatCurrency(parseFloat(prod.min_amount))} - {formatCurrency(parseFloat(prod.max_amount))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL 1: CREATE LOAN PRODUCT */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-lg shadow-2xl p-6 relative animate-modal-pop max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsProductModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white mb-4">Configure Loan Product</h2>

            {productError && (
              <div className="p-3 mb-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2">
                <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                <span>{productError}</span>
              </div>
            )}

            <form onSubmit={handleCreateProductSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Product Template Name *</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="e.g. Regular Salary Loan"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Interest Rate (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={prodInterestRate}
                    onChange={(e) => setProdInterestRate(e.target.value)}
                    placeholder="e.g. 12"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Term Duration (Months) *</label>
                  <input
                    type="number"
                    required
                    value={prodTermMonths}
                    onChange={(e) => setProdTermMonths(e.target.value)}
                    placeholder="e.g. 12"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Loan Category *</label>
                <AnimatedSelect
                  value={prodCategory}
                  onChange={(val) => setProdCategory(val)}
                  className="w-full py-2.5"
                  options={[
                    { value: LOAN_CATEGORIES.REGULAR, label: 'Regular Loan' },
                    { value: LOAN_CATEGORIES.STL, label: 'Short Term Loan or STL' },
                    { value: LOAN_CATEGORIES.SPECIAL, label: 'Special Loan' },
                    { value: LOAN_CATEGORIES.PRODUCT, label: 'Product Loan' },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Amortization Computation Method *</label>
                <AnimatedSelect
                  value={prodAmortType}
                  onChange={(val) => setProdAmortType(val as 'flat_rate' | 'diminishing_balance')}
                  className="w-full py-2.5"
                  options={[
                    { value: 'flat_rate', label: 'Flat Amortization (Monthly Flat Rate)' },
                    { value: 'diminishing_balance', label: 'Diminishing Balance (Reducing Capital Interest)' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Minimum Amount (₱)</label>
                  <input
                    type="number"
                    value={prodMinAmount}
                    onChange={(e) => setProdMinAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Maximum Amount (₱) *</label>
                  <input
                    type="number"
                    required
                    value={prodMaxAmount}
                    onChange={(e) => setProdMaxAmount(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={productSubmitting}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 disabled:opacity-60"
                >
                  {productSubmitting ? 'Registering...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: APPLY FOR LOAN */}
      {isApplyModalOpen && isAdminOrManager && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className={`bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full ${wizardStep === 3 ? 'max-w-md' : (wizardStep === 1 ? 'max-w-3xl' : 'max-w-5xl')
            } shadow-2xl overflow-hidden flex flex-col max-h-[90vh] relative animate-modal-pop`}>
            {/* Header */}
            <div className="px-6 py-5 border-b border-outline-variant/40 flex justify-between items-center bg-surface-container-low dark:bg-surface-container-high/40">
              <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white capitalize">
                Apply for Loan (Admin Desk Entry)
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
              {applyError && (
                <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs font-semibold flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <span>{applyError}</span>
                </div>
              )}

              {/* Wizard Steps indicator */}
              {wizardStep !== 3 && (
                <div className="flex items-center justify-center gap-4 text-xs font-bold text-neutral-500">
                  <span className={`${wizardStep === 1 ? 'text-primary dark:text-secondary' : 'text-neutral-400'}`}>1. Select Borrower & Product</span>
                  <span className="text-neutral-300">&bull;&bull;&bull;</span>
                  <span className={`${wizardStep === 2 ? 'text-primary dark:text-secondary' : 'text-neutral-400'}`}>2. Amount & Term Settings</span>
                </div>
              )}

              {/* Step 1: Select Borrower & Product */}
              {wizardStep === 1 && (
                <div className="space-y-6 min-h-[380px]">
                  {/* Select Member Animated Dropdown */}
                  <div ref={memberDropdownRef} className="relative space-y-1.5 max-w-md z-30">
                    <div className="flex items-center justify-between px-1">
                      <label className="font-label text-neutral-600 dark:text-neutral-400 font-bold text-xs uppercase">
                        Select Member Borrower *
                      </label>
                      {selectedMemberObj && (
                        <span className="text-[10px] text-primary dark:text-secondary font-mono font-semibold">
                          ID: {selectedMemberObj.member_no || 'N/A'}
                        </span>
                      )}
                    </div>

                    {/* Trigger Button */}
                    <button
                      type="button"
                      onClick={() => setIsMemberDropdownOpen(prev => !prev)}
                      className={`w-full px-4 py-3 bg-white dark:bg-surface border rounded-2xl flex items-center justify-between text-sm transition-all duration-200 cursor-pointer shadow-xs hover:border-primary/50 text-left ${
                        isMemberDropdownOpen
                          ? 'border-primary ring-2 ring-primary/20 shadow-md'
                          : 'border-outline-variant/65'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          selectedMemberObj
                            ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary'
                            : 'bg-neutral/10 text-neutral-400 dark:bg-neutral/20'
                        }`}>
                          <User className="w-4 h-4" />
                        </div>
                        <span className={`truncate text-sm ${
                          selectedMemberObj
                            ? 'text-on-surface dark:text-white font-semibold'
                            : 'text-neutral-400 dark:text-neutral-500 font-normal'
                        }`}>
                          {selectedMemberObj
                            ? `${selectedMemberObj.last_name}, ${selectedMemberObj.first_name} ${selectedMemberObj.middle_name ? selectedMemberObj.middle_name[0] + '.' : ''}`
                            : '-- Choose Member Profile --'}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-400 transition-transform duration-300 shrink-0 ml-2 ${
                          isMemberDropdownOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
                        }`}
                      />
                    </button>

                    {/* Animated Dropdown Menu Popover */}
                    <div
                      className={`absolute left-0 right-0 top-[calc(100%+6px)] z-50 bg-white dark:bg-surface border border-outline-variant/60 rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 ease-out origin-top ${
                        isMemberDropdownOpen
                          ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                          : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                      }`}
                      style={{
                        boxShadow: '0 12px 36px -4px rgba(0, 0, 0, 0.25), 0 4px 16px -2px rgba(0, 0, 0, 0.15)'
                      }}
                    >
                      {/* Search Header */}
                      <div className="p-2.5 border-b border-outline-variant/30 bg-neutral-50/80 dark:bg-surface-container/50">
                        <div className="relative flex items-center">
                          <Search className="w-4 h-4 text-neutral-400 absolute left-3 pointer-events-none" />
                          <input
                            ref={memberSearchInputRef}
                            type="text"
                            placeholder="Type to search borrower name or ID..."
                            value={memberDropdownSearch}
                            onChange={(e) => setMemberDropdownSearch(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full pl-9 pr-8 py-2 text-xs bg-white dark:bg-surface-container-lowest border border-outline-variant/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-on-surface dark:text-white placeholder:text-neutral-400 font-medium transition-all"
                          />
                          {memberDropdownSearch && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMemberDropdownSearch('');
                                memberSearchInputRef.current?.focus();
                              }}
                              className="absolute right-2.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-white p-0.5 rounded-full"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Dropdown Options List */}
                      <div className="max-h-60 overflow-y-auto divide-y divide-outline-variant/15 p-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectMember('')}
                          className={`w-full px-3 py-2 text-left text-xs font-semibold rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                            !applyMemberId
                              ? 'bg-primary/10 text-primary dark:text-secondary'
                              : 'text-neutral-400 hover:bg-neutral/10 dark:hover:bg-neutral/20'
                          }`}
                        >
                          <span className="italic">-- Clear Selection --</span>
                          {!applyMemberId && <CheckCircle2 className="w-4 h-4 text-primary dark:text-secondary shrink-0" />}
                        </button>

                        {filteredBorrowerMembers.length === 0 ? (
                          <div className="px-4 py-8 text-center text-xs text-neutral-400">
                            No member profile found matching &quot;{memberDropdownSearch}&quot;
                          </div>
                        ) : (
                          filteredBorrowerMembers.map((m: any) => {
                            const isSelected = String(m.id) === String(applyMemberId);
                            const memberFullName = `${m.last_name}, ${m.first_name}${m.middle_name ? ' ' + m.middle_name : ''}`;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handleSelectMember(String(m.id))}
                                className={`w-full px-3 py-2.5 text-left text-xs rounded-xl flex items-center justify-between transition-all cursor-pointer group ${
                                  isSelected
                                    ? 'bg-primary/15 dark:bg-primary/25 text-primary dark:text-secondary font-bold'
                                    : 'text-on-surface dark:text-neutral-200 hover:bg-primary/5 dark:hover:bg-white/5 font-medium'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-[10px] font-bold ${
                                    isSelected
                                      ? 'bg-primary text-white dark:bg-secondary dark:text-neutral-900'
                                      : 'bg-neutral/10 text-neutral-500 dark:bg-neutral/20 group-hover:bg-primary/10 group-hover:text-primary transition-colors'
                                  }`}>
                                    {m.first_name ? m.first_name[0] : 'M'}
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span className="truncate group-hover:text-primary dark:group-hover:text-secondary transition-colors">
                                      {memberFullName}
                                    </span>
                                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-mono">
                                      ID: {m.member_no || 'N/A'}
                                    </span>
                                  </div>
                                </div>
                                {isSelected && (
                                  <CheckCircle2 className="w-4 h-4 text-primary dark:text-secondary shrink-0 ml-2" />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {applyMemberId && (() => {
                    const activeRegularCount = selectedMemberSummary?.loans?.active_regular_count || 0;
                    const activeStlCount = selectedMemberSummary?.loans?.active_stl_count || 0;
                    const activeSpecialCount = selectedMemberSummary?.loans?.active_special_count || 0;
                    const hasStl1MonthRepayment = selectedMemberSummary?.loans?.has_stl_with_1month_repayment || false;
                    const isRegularLocked = selectedLoanCategory === LOAN_CATEGORIES.REGULAR && activeRegularCount >= 1;
                    const isStlLocked = selectedLoanCategory === LOAN_CATEGORIES.STL && activeStlCount >= 3 && !hasStl1MonthRepayment;
                    const isSpecialLocked = selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && Boolean(selectedProduct?.name?.toLowerCase().includes('calamity')) && !isCalamityDeclared;

                    return (
                      <div className="space-y-4">
                        {/* Product Category pills */}
                        <div className="space-y-2">
                          <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400 uppercase font-label">Select Loan Category:</span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {Object.entries(LOAN_CATEGORIES).map(([key, label]) => {
                              const isActive = selectedLoanCategory === label;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => {
                                    setSelectedLoanCategory(label);
                                    let filtered = products.filter(p => getProductCategory(p.name, p.category) === label);
                                    if (label === LOAN_CATEGORIES.SPECIAL) {
                                      if (!isCalamityDeclared) {
                                        filtered = filtered.filter(p => !p.name.toLowerCase().includes('calamity'));
                                      } else if (!filtered.some(p => p.name.toLowerCase().includes('calamity'))) {
                                        filtered.push({
                                          id: 999999,
                                          name: 'Special Loan - Calamity Loan',
                                          interest_rate: '0.0800',
                                          term_months: 24,
                                          amortization_type: 'flat_rate',
                                          min_amount: '10000.00',
                                          max_amount: '50000.00',
                                          is_active: true
                                        });
                                      }
                                      if (!filtered.some(p => p.name.toLowerCase().includes('mortuary') || p.name.toLowerCase().includes('columbary'))) {
                                        filtered.unshift({
                                          id: '08f1bf53-d34a-4112-ab92-4ff6969d871d',
                                          name: 'Special Loan - Mortuary Loan (Columbary Loan)',
                                          interest_rate: '0.0200',
                                          term_months: 24,
                                          amortization_type: 'diminishing_balance',
                                          min_amount: '10000.00',
                                          max_amount: '100000.00',
                                          is_active: true
                                        });
                                      }
                                    }
                                    if (filtered.length > 0) {
                                      setSelectedProduct(filtered[0]);
                                      const defAmt = isAdminOrManager ? (parseFloat(filtered[0].min_amount) || 5000) : parseFloat(filtered[0].min_amount);
                                      setApplyAmount(defAmt);
                                      const defTerm = filtered[0].term_months >= 2 && label === LOAN_CATEGORIES.STL ? 2 : filtered[0].term_months;
                                      setApplyTermMonths(defTerm);
                                      const defRate = filtered[0].interest_rate ? (parseFloat(filtered[0].interest_rate) * 100).toString() : '2';
                                      setApplyInterestRate(defRate);
                                    } else {
                                      setSelectedProduct(null);
                                    }
                                  }}
                                  className={`p-3 rounded-2xl border text-center transition-all cursor-pointer text-xs font-bold ${isActive
                                    ? 'bg-primary/10 border-primary text-primary dark:bg-secondary/15 dark:border-secondary dark:text-secondary'
                                    : 'border-outline-variant/65 text-neutral-600 dark:text-neutral-400 hover:border-neutral/30'
                                    }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>

                          {!isAdminOrManager && (
                            <div className="text-[11px] font-bold text-neutral-500/90 flex items-center justify-between gap-2 mt-2.5 bg-neutral/5 dark:bg-neutral/10 p-2.5 px-3.5 rounded-2xl border border-outline-variant/30">
                              <div className="flex items-center gap-2">
                                <Info className="w-4 h-4 text-primary dark:text-secondary flex-shrink-0" />
                                {selectedLoanCategory === LOAN_CATEGORIES.REGULAR ? (
                                  <span>Policy Limit: <strong className="text-primary dark:text-secondary font-extrabold">1 active Regular Loan</strong> <span className="text-neutral-500 dark:text-neutral-400 font-medium">(Current: {activeRegularCount} / 1)</span></span>
                                ) : selectedLoanCategory === LOAN_CATEGORIES.STL ? (
                                  <span>Policy Limit: Up to <strong className="text-primary dark:text-secondary font-extrabold">3 active Short Term Loans (STLs)</strong> <span className="text-neutral-500 dark:text-neutral-400 font-medium">(Current: {activeStlCount} / 3)</span></span>
                                ) : selectedLoanCategory === LOAN_CATEGORIES.PRODUCT ? (
                                  <span><strong className="text-primary dark:text-secondary font-extrabold">Product Loan</strong> finances cooperative store merchandise and product purchases.</span>
                                ) : (
                                  <span>Special Loan includes <strong className="text-primary dark:text-secondary font-extrabold">Mortuary Loan (Columbary Loan)</strong> and Calamity Loan during declared calamity.</span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Lock / Re-borrowing Unlocked & Share Capital Banners (Only show restrictions for regular member self-service) */}
                        {!isAdminOrManager && selectedMemberSummary && parseFloat(selectedMemberSummary?.balances?.share_capital || 0) === 0 && (
                          <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 rounded-2xl text-xs flex items-start gap-2.5 font-semibold">
                            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                            <div className="space-y-1">
                              <p className="font-bold">No Share Capital Found (₱0.00)</p>
                              <p className="text-[11px] font-normal leading-relaxed text-on-surface/80 dark:text-neutral-300">
                                Borrowing capacity is based on Share Capital. Deposit into Share Capital to unlock loan applications.
                              </p>
                            </div>
                          </div>
                        )}
                        {!isAdminOrManager && isRegularLocked && (
                          <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2.5 font-semibold">
                            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                            <span>You cannot apply for a new Regular Loan because this member already has an active Regular Loan.</span>
                          </div>
                        )}
                        {!isAdminOrManager && hasStl1MonthRepayment && selectedLoanCategory === LOAN_CATEGORIES.STL && (
                          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 rounded-2xl text-xs flex gap-2.5 font-semibold">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span><strong>STL Re-borrowing Unlocked:</strong> You are eligible to apply because at least one active STL has 1+ month of recorded repayments.</span>
                          </div>
                        )}
                        {!isAdminOrManager && isStlLocked && (
                          <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2.5 font-semibold">
                            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                            <span>Application limit reached (3 active STLs with no qualifying repayment).</span>
                          </div>
                        )}
                        {!isAdminOrManager && selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && !isCalamityDeclared && (
                          <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 rounded-2xl text-xs flex gap-2.5 font-semibold">
                            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                            <span>Calamity Loan is currently unavailable because no active State of Calamity is declared.</span>
                          </div>
                        )}

                        {/* Available products under the category */}
                        {(() => {
                          let categoryProducts = products.filter(p => getProductCategory(p.name, p.category) === selectedLoanCategory);

                          // If State of Calamity is declared, guarantee Calamity Loan product exists under Special Loan category
                          if (selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && isCalamityDeclared && !categoryProducts.some(p => p.name.toLowerCase().includes('calamity'))) {
                            const calamityFallback: LoanProduct = {
                              id: 999999,
                              name: 'Special Loan - Calamity Loan',
                              interest_rate: '0.0800',
                              term_months: 24,
                              amortization_type: 'flat_rate',
                              min_amount: '10000.00',
                              max_amount: '50000.00',
                              is_active: true
                            };
                            categoryProducts = [...categoryProducts, calamityFallback];
                          }

                          // If State of Calamity is NOT declared, hide Calamity Loan products completely ("gone")
                          if (!isCalamityDeclared) {
                            categoryProducts = categoryProducts.filter(p => !p.name.toLowerCase().includes('calamity'));
                          }

                          // Always guarantee Mortuary Loan (Columbary Loan) exists under Special Loan category
                          if (selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && !categoryProducts.some(p => p.name.toLowerCase().includes('mortuary') || p.name.toLowerCase().includes('columbary'))) {
                            const mortuaryFallback: LoanProduct = {
                              id: '08f1bf53-d34a-4112-ab92-4ff6969d871d',
                              name: 'Special Loan - Mortuary Loan (Columbary Loan)',
                              interest_rate: '0.0200',
                              term_months: 24,
                              amortization_type: 'diminishing_balance',
                              min_amount: '10000.00',
                              max_amount: '100000.00',
                              is_active: true
                            };
                            categoryProducts = [mortuaryFallback, ...categoryProducts];
                          }

                          return (
                            <div className="space-y-3 pt-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400 uppercase font-label">Available Loan Products:</span>
                              </div>

                              {categoryProducts.length === 0 ? (
                                <div className="text-center py-8 text-xs text-neutral-500 italic bg-neutral-50 dark:bg-neutral-900/40 rounded-2xl border border-dashed border-outline-variant/60">
                                  No active loan products in this category.
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[350px] overflow-y-auto pr-1 pt-1">
                                  {categoryProducts.map((p) => {
                                    const details = LOAN_DESCRIPTIONS[p.name] || { desc: 'Standard cooperative credit option.' };
                                    const isSelected = selectedProduct?.id === p.id;
                                    const isCalamityProduct = p.name.toLowerCase().includes('calamity');
                                    const isMortuaryColumbary = p.name.toLowerCase().includes('mortuary') || p.name.toLowerCase().includes('columbary');

                                    const shareCap = selectedMemberSummary?.balances?.share_capital || 0;
                                    const histCount = selectedMemberSummary?.loans?.historical_count || 0;
                                    const actPrincipal = parseFloat(selectedMemberSummary?.loans?.active_principal || selectedMemberSummary?.loans?.outstanding_balance || 0);
                                    const multiplier = histCount === 0 ? 0.8 : histCount === 1 ? 2.0 : 3.0;
                                    const calculatedCap = multiplier * shareCap;
                                    const baseLimit = calculatedCap;
                                    const remCap = Math.max(0, baseLimit - actPrincipal);

                                    const isExceedingCap = Boolean(selectedMemberSummary) && parseFloat(p.min_amount) > remCap;
                                    const isDisabled = !isAdminOrManager && (isExceedingCap || isRegularLocked || isStlLocked || isSpecialLocked);

                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        disabled={isDisabled}
                                        onClick={() => {
                                          if (isDisabled) return;
                                          setSelectedProduct(p);
                                          const defAmount = isAdminOrManager ? (parseFloat(p.min_amount) || 5000) : parseFloat(p.min_amount);
                                          setApplyAmount(defAmount);
                                          const defTerm = p.term_months >= 2 && getProductCategory(p.name, p.category) === LOAN_CATEGORIES.STL ? 2 : p.term_months;
                                          setApplyTermMonths(defTerm);
                                          const defRate = p.interest_rate ? (parseFloat(p.interest_rate) * 100).toString() : '2';
                                          setApplyInterestRate(defRate);
                                        }}
                                        className={`w-full p-3.5 rounded-2xl border text-left transition-all ${isDisabled
                                          ? 'border-outline-variant/40 bg-neutral-100/60 dark:bg-neutral-900/40 opacity-60 cursor-not-allowed'
                                          : isSelected
                                            ? 'border-primary/60 bg-primary/5 dark:border-secondary/60 dark:bg-secondary/5 ring-2 ring-primary/20 dark:ring-secondary/20 cursor-pointer shadow-sm'
                                            : 'border-outline-variant/65 bg-transparent hover:border-primary/40 dark:hover:border-secondary/40 hover:bg-neutral/5 cursor-pointer'
                                          }`}
                                      >
                                        <div className="flex justify-between items-center mb-2.5">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="font-bold text-on-surface dark:text-white text-sm block tracking-tight">
                                              {isMortuaryColumbary ? (
                                                <span>
                                                  Mortuary Loan{' '}
                                                  <span className="text-xs font-semibold text-primary dark:text-secondary block sm:inline">
                                                    (Columbary Loan)
                                                  </span>
                                                </span>
                                              ) : (
                                                p.name
                                                  .replace(/Short Term Loan\s*\(STL\)\s*-\s*/gi, '')
                                                  .replace(/Short Term Loan\s*-\s*/gi, '')
                                                  .replace(/Regular(?:\s+Loan)?\s*-\s*/gi, '')
                                                  .replace(/Special Loan\s*-\s*/gi, '')
                                                  .replace(/Product Loan\s*-\s*/gi, '')
                                              )}
                                            </span>
                                            {isMortuaryColumbary && (
                                              <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary border border-primary/20 dark:border-secondary/20">
                                                Columbary Sub-Type
                                              </span>
                                            )}
                                            {isCalamityProduct && (
                                              <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${isCalamityDeclared
                                                ? 'bg-amber-500 text-white animate-pulse'
                                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                                }`}>
                                                {isCalamityDeclared ? 'Calamity Active' : 'Calamity Only'}
                                              </span>
                                            )}
                                            {isExceedingCap && !isAdminOrManager && (
                                              <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary border border-tertiary/30">
                                                Exceeds Limit
                                              </span>
                                            )}
                                          </div>
                                          <span className="text-[9px] font-black bg-neutral/10 dark:bg-neutral/20 text-neutral-600 dark:text-neutral-300 px-2.5 py-0.5 rounded-full uppercase whitespace-nowrap tracking-wider">
                                            {p.amortization_type === 'flat_rate' ? 'Straight' : 'Diminishing'}
                                          </span>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 text-center">
                                          <div className="bg-neutral/5 dark:bg-neutral/10 p-2 rounded-xl">
                                            <span className="text-[8px] text-neutral-500 uppercase font-black block tracking-wider mb-0.5">Amount</span>
                                            <strong className="text-on-surface dark:text-white font-bold block text-[11px] leading-tight">
                                              {p.min_amount === p.max_amount
                                                ? `₱${parseFloat(p.min_amount).toLocaleString()}`
                                                : `₱${parseFloat(p.min_amount).toLocaleString()} - ₱${parseFloat(p.max_amount).toLocaleString()}`}
                                            </strong>
                                          </div>
                                          <div className="bg-neutral/5 dark:bg-neutral/10 p-2 rounded-xl">
                                            <span className="text-[8px] text-neutral-500 uppercase font-black block tracking-wider mb-0.5">Interest</span>
                                            <strong className="text-on-surface dark:text-white font-bold block text-[11px] leading-tight">
                                              {p.term_months === 36 ? '2.0% - 15.0%' : `${(parseFloat(p.interest_rate) * 100).toFixed(1)}%`} p.a.
                                            </strong>
                                          </div>
                                          <div className="bg-neutral/5 dark:bg-neutral/10 p-2 rounded-xl">
                                            <span className="text-[8px] text-neutral-500 uppercase font-black block tracking-wider mb-0.5">Term</span>
                                            <strong className="text-on-surface dark:text-white font-bold block text-[11px] leading-tight">
                                              {p.term_months === 1 ? '1 Month' : `1 - ${p.term_months} Months`}
                                            </strong>
                                          </div>
                                        </div>

                                        {!isAdminOrManager && isExceedingCap ? (
                                          <p className="text-[9px] text-tertiary font-bold mt-2 flex items-center justify-center gap-1">
                                            <AlertTriangle className="w-3 h-3 inline" /> Min ₱{parseFloat(p.min_amount).toLocaleString()} exceeds remaining capacity (₱{remCap.toLocaleString()}).
                                          </p>
                                        ) : !isAdminOrManager && isRegularLocked ? (
                                          <p className="text-[9px] text-tertiary font-bold mt-2 flex items-center justify-center gap-1">
                                            <AlertTriangle className="w-3 h-3 inline" /> Regular Loan category locked (Max 1 active).
                                          </p>
                                        ) : !isAdminOrManager && isStlLocked ? (
                                          <p className="text-[9px] text-tertiary font-bold mt-2 flex items-center justify-center gap-1">
                                            <AlertTriangle className="w-3 h-3 inline" /> STL category locked (3 active without 1-month repayment).
                                          </p>
                                        ) : !isAdminOrManager && isSpecialLocked ? (
                                          <p className="text-[9px] text-amber-600 font-bold mt-2 flex items-center justify-center gap-1">
                                            <AlertTriangle className="w-3 h-3 inline" /> Requires active State of Calamity.
                                          </p>
                                        ) : null}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <div className="pt-2 flex justify-end">
                          <button
                            disabled={!applyMemberId || !selectedProduct || (!isAdminOrManager && (isRegularLocked || isStlLocked))}
                            onClick={() => {
                              if (selectedProduct) {
                                const defTerm = selectedProduct.term_months >= 2 && getProductCategory(selectedProduct.name, selectedProduct.category) === LOAN_CATEGORIES.STL ? 2 : selectedProduct.term_months;
                                setApplyTermMonths(defTerm);
                                const activePrincipal = parseFloat(selectedMemberSummary?.loans?.active_principal || selectedMemberSummary?.loans?.outstanding_balance || 0);
                                const shareCap = selectedMemberSummary?.balances?.share_capital || 0;
                                const histCount = selectedMemberSummary?.loans?.historical_count || 0;
                                const mult = histCount === 0 ? 0.8 : histCount === 1 ? 2.0 : 3.0;
                                const remainingCap = Math.max(0, (mult * shareCap) - activePrincipal);
                                const initAmt = isAdminOrManager
                                  ? (applyAmount > 0 ? applyAmount : (parseFloat(selectedProduct.min_amount) || 5000))
                                  : Math.min(parseFloat(selectedProduct.max_amount), remainingCap);
                                setApplyAmount(initAmt);
                              }
                              setWizardStep(2);
                            }}
                            className="px-8 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center text-sm animate-micro-elevate"
                          >
                            Continue to Amount
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Step 2: Amount & Term Details */}
              {wizardStep === 2 && selectedProduct && (() => {
                const shareCapital = parseFloat(String(applyInvestmentAmount)) || selectedMemberSummary?.balances?.share_capital || 0;
                const historicalCount = selectedMemberSummary?.loans?.historical_count || 0;

                let borrowLimit = 0;
                let multiplierText = '';
                let tierName = '';

                if (historicalCount === 0) {
                  borrowLimit = shareCapital > 0 ? Math.max(parseFloat(selectedProduct.max_amount), 0.8 * shareCapital) : parseFloat(selectedProduct.max_amount);
                  multiplierText = shareCapital > 0 ? '80% (0.8x)' : 'Initial Credit Allowance';
                  tierName = '1st Loan (First-Time Borrower)';
                } else if (historicalCount === 1) {
                  borrowLimit = Math.max(parseFloat(selectedProduct.max_amount), 2.0 * shareCapital);
                  multiplierText = '200% (2.0x)';
                  tierName = '2nd Loan (Established Track Record)';
                } else {
                  borrowLimit = Math.max(parseFloat(selectedProduct.max_amount), 3.0 * shareCapital);
                  multiplierText = '300% (3.0x)';
                  tierName = '3rd Loan & Onwards (Maximum Tier)';
                }

                const activePrincipal = parseFloat(selectedMemberSummary?.loans?.active_principal || selectedMemberSummary?.loans?.outstanding_balance || 0);
                const remainingCapacity = Math.max(0, borrowLimit - activePrincipal);

                // Slider cap for self-service regular member
                const maxProductCap = parseFloat(selectedProduct.max_amount) || remainingCapacity;
                const maxSliderCap = Math.min(maxProductCap, remainingCapacity);
                const rawMinProduct = parseFloat(selectedProduct.min_amount) || 1000;
                const minSliderCap = Math.min(rawMinProduct, maxSliderCap);

                const currentAmountValue = applyAmount || 0;
                const coMakerRequired = !isAdminOrManager && currentAmountValue > shareCapital;
                const submitDisabled = applySubmitting || (!isAdminOrManager && coMakerRequired && !coMakerName.trim()) || currentAmountValue <= 0;

                if (isAdminOrManager) {
                  return (
                    <div className="space-y-5 animate-micro-elevate">
                      {/* Physical Slip Title / Policy override banner */}
                      <div className="bg-primary/5 dark:bg-secondary/5 border border-primary/20 dark:border-secondary/20 rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-2xl bg-primary/10 dark:bg-secondary/15 flex items-center justify-center text-primary dark:text-secondary flex-shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-on-surface dark:text-white">Manual Application Slip Entry</h4>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              Selected Product: <strong className="text-primary dark:text-secondary">{selectedProduct.name}</strong> ({selectedProduct.amortization_type === 'flat_rate' ? 'Flat Rate' : 'Diminishing Balance'})
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                            Manual Override Active
                          </span>
                        </div>
                      </div>

                      {/* Section 1: Slip Header: Date & LAF No. */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface-container-low p-4 rounded-2xl border border-outline-variant/60">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-primary dark:text-secondary" />
                            <span>Application Date *</span>
                          </label>
                          <input
                            type="date"
                            value={applyDate}
                            onChange={(e) => setApplyDate(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-sm font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-primary dark:text-secondary" />
                              <span>LAF No. (Loan Application Form #)</span>
                            </label>
                            <span className="text-[9px] font-bold text-neutral-400">e.g. 26-407</span>
                          </div>
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              value={applyLafNo}
                              onChange={(e) => setApplyLafNo(e.target.value)}
                              placeholder="e.g. 26-407"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-sm font-mono font-bold text-primary dark:text-secondary focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                            <button
                              type="button"
                              onClick={fetchNextLafNo}
                              disabled={loadingLafNo}
                              className="absolute right-2 px-2.5 py-1 text-[11px] font-bold text-neutral-500 hover:text-primary dark:hover:text-secondary bg-neutral-100 dark:bg-neutral-800 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                              title="Refresh to next sequential LAF No."
                            >
                              {loadingLafNo ? '...' : 'Auto-Suggest'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Borrower's Part (Name, Age, Investment Amount) */}
                      <div className="p-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low space-y-3">
                        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-primary dark:text-secondary flex items-center gap-1.5">
                            <User className="w-4 h-4" /> Borrower&apos;s Part
                          </span>
                          <span className="text-[11px] text-neutral-500">
                            From Physical Application Sheet
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          {/* 1. Borrower Name Searchable Dropdown */}
                          <div className="space-y-1 relative" ref={section2MemberDropdownRef}>
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">Borrower Name *</label>
                              {selectedMemberObj?.member_no && (
                                <span className="text-[9px] font-mono font-bold text-primary dark:text-secondary">
                                  ID: {selectedMemberObj.member_no}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIsSection2MemberDropdownOpen(prev => !prev);
                                setIsApplyAccountDropdownOpen(false);
                                setIsApplyPurposeDropdownOpen(false);
                                setIsApplyModeDropdownOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-container-high/40 text-xs font-bold text-on-surface dark:text-white flex items-center justify-between transition-all duration-200 cursor-pointer shadow-xs hover:border-primary/50 text-left ${
                                isSection2MemberDropdownOpen
                                  ? 'border-primary ring-2 ring-primary/20 shadow-md'
                                  : 'border-outline-variant'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate min-w-0">
                                <User className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                <span className="truncate">
                                  {selectedMemberObj
                                    ? `${selectedMemberObj.last_name}, ${selectedMemberObj.first_name} ${selectedMemberObj.middle_name ? selectedMemberObj.middle_name[0] + '.' : ''}`.trim()
                                    : (applyBorrowerName || '-- Choose Borrower Profile --')}
                                </span>
                              </div>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-300 shrink-0 ml-1.5 ${
                                  isSection2MemberDropdownOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
                                }`}
                              />
                            </button>

                            {/* Searchable Dropdown Menu Popover */}
                            <div
                              className={`absolute left-0 right-0 sm:min-w-[300px] top-[calc(100%+4px)] z-50 bg-white dark:bg-surface-container-high border border-outline-variant/70 rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 ease-out origin-top ${
                                isSection2MemberDropdownOpen
                                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                                  : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                              }`}
                            >
                              {/* Search Box */}
                              <div className="p-2 border-b border-outline-variant/30 bg-neutral-50/80 dark:bg-surface-container/50">
                                <div className="relative flex items-center">
                                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 pointer-events-none" />
                                  <input
                                    ref={section2SearchInputRef}
                                    type="text"
                                    placeholder="Search borrower name or ID..."
                                    value={section2MemberSearch}
                                    onChange={(e) => setSection2MemberSearch(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-surface-container-lowest border border-outline-variant/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-on-surface dark:text-white placeholder:text-neutral-400 font-medium transition-all"
                                    autoFocus
                                  />
                                  {section2MemberSearch && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSection2MemberSearch('');
                                      }}
                                      className="absolute right-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-white p-0.5 rounded-full cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Options List */}
                              <div className="max-h-56 overflow-y-auto divide-y divide-outline-variant/15 p-1 custom-scrollbar">
                                {filteredSection2Members.length === 0 ? (
                                  <div className="px-3 py-6 text-center text-xs text-neutral-400">
                                    No borrower found matching &quot;{section2MemberSearch}&quot;
                                  </div>
                                ) : (
                                  filteredSection2Members.map((mem: any) => {
                                    const isSelected = String(mem.id) === String(applyMemberId);
                                    const fullName = `${mem.last_name}, ${mem.first_name} ${mem.middle_name || ''}`.trim();
                                    const memAge = resolveMemberAge(mem);
                                    return (
                                      <button
                                        key={mem.id}
                                        type="button"
                                        onClick={() => {
                                          handleSelectMember(String(mem.id));
                                          setIsSection2MemberDropdownOpen(false);
                                          setSection2MemberSearch('');
                                        }}
                                        className={`w-full px-3 py-2 text-left rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                                          isSelected
                                            ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                            : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                        }`}
                                      >
                                        <div className="min-w-0 pr-2">
                                          <div className="text-xs truncate font-semibold">{fullName}</div>
                                          <div className="text-[10px] text-neutral-400 font-mono">
                                            ID: {mem.member_no || 'N/A'} {memAge ? `• Age: ${memAge}` : ''}
                                          </div>
                                        </div>
                                        {isSelected && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary shrink-0" />}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          </div>

                          {/* 2. Age Input (Auto-calculated from Borrower) */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">Age</label>
                              {applyAge ? (
                                <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">Auto-filled</span>
                              ) : null}
                            </div>
                            <input
                              type="number"
                              value={applyAge}
                              onChange={(e) => setApplyAge(e.target.value)}
                              placeholder="e.g. 38"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-bold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">Investment Amount (CBU)</label>
                              {selectedMemberSummary?.balances?.share_capital !== undefined && (
                                <span className="text-[9px] text-neutral-400">DB: ₱{parseFloat(selectedMemberSummary.balances.share_capital).toLocaleString()}</span>
                              )}
                            </div>
                            <input
                              type="number"
                              step="any"
                              value={applyInvestmentAmount}
                              onChange={(e) => setApplyInvestmentAmount(e.target.value)}
                              placeholder="e.g. 22000"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-bold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>

                        </div>

                        {/* Row 2: Account Classification, Loan Purpose, and Payment Mode (With Smooth Animations) */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-outline-variant/30">
                          {/* 1. Account Classification Animated Dropdown */}
                          <div className="space-y-1 relative" ref={applyAccountDropdownRef}>
                            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
                              <span>Account Classification *</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setIsApplyAccountDropdownOpen(prev => !prev);
                                setIsApplyPurposeDropdownOpen(false);
                                setIsApplyModeDropdownOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-container-high/40 text-xs font-bold text-on-surface dark:text-white flex items-center justify-between transition-all duration-200 cursor-pointer shadow-xs hover:border-primary/50 text-left ${
                                isApplyAccountDropdownOpen
                                  ? 'border-primary ring-2 ring-primary/20 shadow-md'
                                  : 'border-outline-variant'
                              }`}
                            >
                              <span>{applyAccountClassification}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-300 shrink-0 ml-1.5 ${
                                  isApplyAccountDropdownOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
                                }`}
                              />
                            </button>

                            {/* Dropdown Menu Popover */}
                            <div
                              className={`absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-white dark:bg-surface-container-high border border-outline-variant/70 rounded-xl shadow-2xl p-1 transition-all duration-200 ease-out origin-top ${
                                isApplyAccountDropdownOpen
                                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                                  : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                              }`}
                            >
                              {ACCOUNT_CLASSIFICATIONS.map((acct) => {
                                const isSel = applyAccountClassification === acct;
                                return (
                                  <button
                                    key={acct}
                                    type="button"
                                    onClick={() => {
                                      setApplyAccountClassification(acct);
                                      setIsApplyAccountDropdownOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                      isSel
                                        ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                    }`}
                                  >
                                    <span>{acct}</span>
                                    {isSel && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* 2. Loan Purpose Animated Dropdown + Aligned Others Input */}
                          <div className="space-y-1 relative" ref={applyPurposeDropdownRef}>
                            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
                              <span>Loan Purpose *</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setIsApplyPurposeDropdownOpen(prev => !prev);
                                setIsApplyAccountDropdownOpen(false);
                                setIsApplyModeDropdownOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-container-high/40 text-xs font-bold text-on-surface dark:text-white flex items-center justify-between transition-all duration-200 cursor-pointer shadow-xs hover:border-primary/50 text-left ${
                                isApplyPurposeDropdownOpen
                                  ? 'border-primary ring-2 ring-primary/20 shadow-md'
                                  : 'border-outline-variant'
                              }`}
                            >
                              <span className="truncate">{applyPurpose}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-300 shrink-0 ml-1.5 ${
                                  isApplyPurposeDropdownOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
                                }`}
                              />
                            </button>

                            {/* Dropdown Menu Popover */}
                            <div
                              className={`absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-white dark:bg-surface-container-high border border-outline-variant/70 rounded-xl shadow-2xl p-1 max-h-56 overflow-y-auto custom-scrollbar transition-all duration-200 ease-out origin-top ${
                                isApplyPurposeDropdownOpen
                                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                                  : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                              }`}
                            >
                              {LOAN_PURPOSES.map((purp) => {
                                const isSel = applyPurpose === purp;
                                return (
                                  <button
                                    key={purp}
                                    type="button"
                                    onClick={() => {
                                      setApplyPurpose(purp);
                                      setIsApplyPurposeDropdownOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                      isSel
                                        ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                    }`}
                                  >
                                    <span>{purp}</span>
                                    {isSel && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary" />}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Aligned 'Please specify other purpose' directly underneath Loan Purpose dropdown */}
                            {applyPurpose === 'Others' && (
                              <div className="pt-2 animate-in fade-in slide-in-from-top-1 duration-200 space-y-1">
                                <label className="text-[10px] font-bold text-primary dark:text-secondary uppercase tracking-wider flex items-center justify-between">
                                  <span>Please specify other purpose *</span>
                                </label>
                                <input
                                  type="text"
                                  value={applyCustomPurpose}
                                  onChange={(e) => setApplyCustomPurpose(e.target.value)}
                                  placeholder="e.g. Travel, Equipment, Tuition..."
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-primary/40 focus:border-primary bg-white dark:bg-surface-container-high/40 text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-xs"
                                  autoFocus
                                />
                              </div>
                            )}
                          </div>

                          {/* 3. Payment Mode Animated Dropdown */}
                          <div className="space-y-1 relative" ref={applyModeDropdownRef}>
                            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
                              <span>Payment Mode *</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setIsApplyModeDropdownOpen(prev => !prev);
                                setIsApplyAccountDropdownOpen(false);
                                setIsApplyPurposeDropdownOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-container-high/40 text-xs font-bold text-on-surface dark:text-white flex items-center justify-between transition-all duration-200 cursor-pointer shadow-xs hover:border-primary/50 text-left ${
                                isApplyModeDropdownOpen
                                  ? 'border-primary ring-2 ring-primary/20 shadow-md'
                                  : 'border-outline-variant'
                              }`}
                            >
                              <span>{applyPaymentMode}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-300 shrink-0 ml-1.5 ${
                                  isApplyModeDropdownOpen ? 'rotate-180 text-primary dark:text-secondary' : ''
                                }`}
                              />
                            </button>

                            {/* Dropdown Menu Popover */}
                            <div
                              className={`absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-white dark:bg-surface-container-high border border-outline-variant/70 rounded-xl shadow-2xl p-1 transition-all duration-200 ease-out origin-top ${
                                isApplyModeDropdownOpen
                                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                                  : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                              }`}
                            >
                              {['SD 2', 'Hand -in', 'SD 30', 'SD 15'].map((mode) => {
                                const isSel = applyPaymentMode === mode;
                                return (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => {
                                      setApplyPaymentMode(mode);
                                      setIsApplyModeDropdownOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                      isSel
                                        ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-surface-container-highest'
                                    }`}
                                  >
                                    <span>{mode}</span>
                                    {isSel && <Check className="w-3.5 h-3.5 text-primary dark:text-secondary" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Row 3: Remarks Field */}
                        <div className="pt-2 border-t border-outline-variant/30 space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                              Remarks (Optional)
                            </label>
                            <span className="text-[9px] text-neutral-400 font-normal">Physical slip notes, promissory details, or collateral</span>
                          </div>
                          <input
                            type="text"
                            value={applyRemarks}
                            onChange={(e) => setApplyRemarks(e.target.value)}
                            placeholder="e.g. 06/29/2026, special promissory note, collateral on file..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-medium text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                          />
                        </div>
                      </div>

                      {/* Section 3: Loan Amount & Term Specification (ANY AMOUNT) */}
                      <div className="p-4 rounded-2xl border-2 border-primary/30 dark:border-secondary/30 bg-primary/5 dark:bg-secondary/5 space-y-4">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-black uppercase tracking-wider text-primary dark:text-secondary flex items-center gap-1.5">
                            <DollarSign className="w-4 h-4" /> Loan Amount & Term Selection
                          </label>
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary">
                            Any Amount Allowed
                          </span>
                        </div>

                        <div className="space-y-2">
                          <div className="relative flex items-center">
                            <span className="absolute left-4 font-headline text-2xl font-black text-primary dark:text-secondary">₱</span>
                            <input
                              type="number"
                              step="any"
                              min="1"
                              value={applyAmount || ''}
                              onChange={(e) => setApplyAmount(parseFloat(e.target.value) || 0)}
                              placeholder="0.00"
                              className="w-full pl-10 pr-4 py-3 text-2xl font-black font-headline text-primary dark:text-secondary bg-white dark:bg-surface-container-high/80 rounded-2xl border-2 border-primary/30 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                          </div>
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                            Enter any principal amount requested on the application sheet without software limit restrictions.
                          </p>
                        </div>

                        {/* Quick Presets for Short Term Loan Types (Utility, Emergency, Cash Express, Occasion) */}
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Quick Presets / STL Types:</span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { label: 'Utility', amount: 3000 },
                              { label: 'Emergency', amount: 5000 },
                              { label: 'Cash Express', amount: 7000 },
                              { label: 'Occasion', amount: 10000 },
                            ].map((preset) => {
                              const isSelected = applyAmount === preset.amount;
                              return (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() => setApplyAmount(preset.amount)}
                                  className={`py-2 px-3 rounded-xl border text-center transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-primary text-white dark:bg-secondary dark:text-neutral-950 border-primary dark:border-secondary font-bold shadow-xs'
                                      : 'bg-white dark:bg-surface-container-high/60 border-outline-variant hover:border-primary/40 text-neutral-700 dark:text-neutral-200'
                                  }`}
                                >
                                  <div className="text-[10px] uppercase font-bold tracking-tight">{preset.label}</div>
                                  <div className="text-xs font-extrabold">{formatCurrency(preset.amount)}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Term & Manual Interest Rate Inputs */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-primary/20 dark:border-secondary/20">
                          {/* Term Duration Input */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider flex items-center gap-1">
                                <span>Loan Term (Months)</span>
                                {(selectedProduct.name.toLowerCase().includes('mortuary') || selectedProduct.name.toLowerCase().includes('columbary')) && (
                                  <span className="text-primary dark:text-secondary font-black">• Manual Input</span>
                                )}
                              </label>
                              <span className="font-mono text-xs font-bold text-primary dark:text-secondary">
                                {applyTermMonths} {applyTermMonths === 1 ? 'Month' : 'Months'}
                              </span>
                            </div>
                            <div className="relative flex items-center">
                              <input
                                type="number"
                                min="1"
                                max="60"
                                value={applyTermMonths || ''}
                                onChange={(e) => setApplyTermMonths(parseInt(e.target.value, 10) || 1)}
                                placeholder="e.g. 12"
                                className="w-full pl-3.5 pr-12 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/80 text-sm font-bold font-mono text-primary dark:text-secondary focus:outline-none focus:ring-2 focus:ring-primary/20"
                              />
                              <span className="absolute right-3.5 text-xs font-bold text-neutral-400">Mos</span>
                            </div>
                            <div className="flex gap-1.5 pt-0.5">
                              {[1, 2, 3, 6, 12, 24].map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setApplyTermMonths(m)}
                                  className={`px-2 py-1 text-[10px] rounded-lg border font-bold cursor-pointer transition-all ${
                                    applyTermMonths === m
                                      ? 'bg-primary text-white dark:bg-secondary dark:text-neutral-950 border-primary dark:border-secondary shadow-xs'
                                      : 'bg-white dark:bg-surface-container-high/60 border-outline-variant text-neutral-600 dark:text-neutral-300 hover:border-primary/40'
                                  }`}
                                >
                                  {m}m
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Interest Rate Input */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider flex items-center gap-1">
                                <span>Interest Rate (% per month)</span>
                                {(selectedProduct.name.toLowerCase().includes('mortuary') || selectedProduct.name.toLowerCase().includes('columbary')) && (
                                  <span className="text-primary dark:text-secondary font-black">• Manual Input</span>
                                )}
                              </label>
                              <span className="font-mono text-xs font-bold text-primary dark:text-secondary">
                                {applyInterestRate || '0'}% / mo
                              </span>
                            </div>
                            <div className="relative flex items-center">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={applyInterestRate}
                                onChange={(e) => setApplyInterestRate(e.target.value)}
                                placeholder="e.g. 2.0"
                                className="w-full pl-3.5 pr-14 py-2.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/80 text-sm font-bold font-mono text-primary dark:text-secondary focus:outline-none focus:ring-2 focus:ring-primary/20"
                              />
                              <span className="absolute right-3.5 text-xs font-bold text-neutral-400">% / mo</span>
                            </div>
                            <div className="flex gap-1.5 pt-0.5">
                              {['0', '1', '1.5', '2', '2.5'].map((r) => (
                                <button
                                  key={r}
                                  type="button"
                                  onClick={() => setApplyInterestRate(r)}
                                  className={`px-2 py-1 text-[10px] rounded-lg border font-bold cursor-pointer transition-all ${
                                    applyInterestRate === r
                                      ? 'bg-primary text-white dark:bg-secondary dark:text-neutral-950 border-primary dark:border-secondary shadow-xs'
                                      : 'bg-white dark:bg-surface-container-high/60 border-outline-variant text-neutral-600 dark:text-neutral-300 hover:border-primary/40'
                                  }`}
                                >
                                  {r}%
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 4: For Staff Only - Less Charges (Deductions) & Net Proceeds */}
                      <div className="p-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low space-y-3.5">
                        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                            <ReceiptText className="w-4 h-4" /> For Staff Only: Less Charges (Deductions)
                          </span>
                          <span className="text-[10px] font-bold text-neutral-500">
                            Auto-Calculates Net Proceeds
                          </span>
                        </div>

                        {/* 1. Base Deductions: Service Fee, Insurance, Fixed Deposit */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400">Service Fee</label>
                            <input
                              type="number"
                              step="any"
                              value={applyServiceFee}
                              onChange={(e) => setApplyServiceFee(e.target.value)}
                              placeholder="100"
                              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400">Insurance</label>
                            <input
                              type="number"
                              step="any"
                              value={applyInsurance}
                              onChange={(e) => setApplyInsurance(e.target.value)}
                              placeholder="11"
                              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400">Fixed Deposit</label>
                            <input
                              type="number"
                              step="any"
                              value={applyFixedDeposit}
                              onChange={(e) => setApplyFixedDeposit(e.target.value)}
                              placeholder="0"
                              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/40 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                          </div>
                        </div>

                        {/* 2. Multi-row Fines and Interest Deductions (Side-by-side on wide screens) */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                          {/* Fines Deductions Card */}
                          <div className="p-3 bg-white dark:bg-surface-container-high/40 rounded-xl border border-outline-variant/60 space-y-3" ref={finesSectionRef}>
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5 uppercase tracking-wider">
                                <ReceiptText className="w-3.5 h-3.5 text-rose-500" />
                                Fines Deductions
                                {finesDeductions.filter((f) => parseFloat(f.amount) > 0 || f.loanId).length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[9px] font-bold">
                                    {finesDeductions.filter((f) => parseFloat(f.amount) > 0 || f.loanId).length}
                                  </span>
                                )}
                              </label>
                              {totalFinesCalc > 0 && (
                                <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold font-mono">
                                  Total: ₱{totalFinesCalc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              )}
                            </div>

                            <div className="space-y-2.5">
                              {finesDeductions.map((item, idx) => {
                                const selectedLoan = memberActiveLoans.find((l: any) => String(l.id) === String(item.loanId));
                                const isDropdownOpen = openFinesDropdownId === item.id;

                                return (
                                  <div
                                    key={item.id}
                                    className="p-2.5 rounded-xl border border-outline-variant/60 bg-neutral-50/70 dark:bg-surface-container-high/30 space-y-2 relative"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] font-mono font-bold text-neutral-700 dark:text-neutral-300">
                                          #{idx + 1}
                                        </span>
                                        {selectedLoan ? (
                                          <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                            Loan Fines: ₱{Number(selectedLoan.total_fines || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          </span>
                                        ) : (
                                          <span className="text-[10px] text-neutral-400 italic">
                                            Select loan or enter manually
                                          </span>
                                        )}
                                      </div>
                                      {finesDeductions.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveFinesDeduction(item.id)}
                                          className="text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                          title="Remove this fines row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <div className="sm:col-span-2 space-y-1 relative">
                                        <label className="text-[9px] font-bold text-neutral-500">Loan</label>
                                        {memberActiveLoans.length > 0 ? (
                                          <div className="relative">
                                            <button
                                              type="button"
                                              onClick={() => setOpenFinesDropdownId(isDropdownOpen ? null : item.id)}
                                              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/60 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary truncate"
                                            >
                                              <span className={item.loanId ? 'text-foreground truncate' : 'text-neutral-400 truncate'}>
                                                {selectedLoan
                                                  ? `${selectedLoan.laf_no || selectedLoan.product_name || 'Loan'} — Fines: ₱${Number(selectedLoan.total_fines || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                  : 'Select loan (optional)'}
                                              </span>
                                              <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                                            </button>

                                            {isDropdownOpen && (
                                              <div className="absolute z-50 left-0 right-0 top-[calc(100%+4px)] bg-white dark:bg-surface-container-high rounded-xl border border-outline-variant shadow-xl overflow-hidden max-h-56 overflow-y-auto p-1">
                                                <button
                                                  type="button"
                                                  onClick={() => handleFinesLoanSelect(item.id, '')}
                                                  className="w-full text-left px-3 py-2 text-xs text-neutral-400 hover:bg-neutral-50 dark:hover:bg-surface-container-highest rounded-lg"
                                                >
                                                  — None / Manual entry —
                                                </button>
                                                {memberActiveLoans.map((l: any) => {
                                                  const isCurrent = String(l.id) === item.loanId;
                                                  const isSelectedOther = finesDeductions.some((f) => f.id !== item.id && String(f.loanId) === String(l.id));

                                                  return (
                                                    <button
                                                      key={l.id}
                                                      type="button"
                                                      disabled={isSelectedOther}
                                                      onClick={() => handleFinesLoanSelect(item.id, String(l.id))}
                                                      className={`w-full text-left px-3 py-2 text-xs rounded-lg border-t border-outline-variant/30 flex items-center justify-between gap-2 ${
                                                        isSelectedOther
                                                          ? 'opacity-40 cursor-not-allowed bg-neutral-100/50 dark:bg-neutral-900/30'
                                                          : isCurrent
                                                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold'
                                                          : 'hover:bg-neutral-50 dark:hover:bg-surface-container-highest text-foreground cursor-pointer'
                                                      }`}
                                                    >
                                                      <div className="truncate">
                                                        <div className="font-semibold truncate">{l.laf_no || l.product_name || `Loan #${l.id}`}</div>
                                                        <div className="text-[10px] text-neutral-500">Fines: ₱{Number(l.total_fines || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                                      </div>
                                                      {isSelectedOther && (
                                                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 shrink-0">Added</span>
                                                      )}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="text-[11px] text-neutral-400 py-1.5 px-3 rounded-xl border border-outline-variant/40 bg-neutral-50 dark:bg-surface-container-high/30">
                                            No active loans
                                          </div>
                                        )}
                                      </div>

                                      <div className="space-y-1">
                                        <label className="text-[9px] font-bold text-neutral-500 flex items-center justify-between">
                                          <span>Fines (₱)</span>
                                          {selectedLoan && (
                                            <button
                                              type="button"
                                              onClick={() => handleFinesAmountChange(item.id, String(parseFloat(selectedLoan.total_fines || 0) || 0))}
                                              className="text-[9px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                              title="Reset to full fines"
                                            >
                                              Full
                                            </button>
                                          )}
                                        </label>
                                        <input
                                          type="number"
                                          step="any"
                                          value={item.amount}
                                          onChange={(e) => handleFinesAmountChange(item.id, e.target.value)}
                                          placeholder="0"
                                          className="w-full px-3 py-1.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/60 text-xs font-bold text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-1 focus:ring-primary"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {finesDeductions.length < 5 && (
                              <button
                                type="button"
                                onClick={handleAddFinesDeduction}
                                className="w-full py-1.5 px-3 rounded-xl border-2 border-dashed border-rose-400/40 hover:border-rose-400/70 bg-rose-50/50 hover:bg-rose-50 dark:bg-rose-950/20 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>+ Add Fines Row ({finesDeductions.length}/5)</span>
                              </button>
                            )}
                          </div>

                          {/* Interest Deductions Card */}
                          <div className="p-3 bg-white dark:bg-surface-container-high/40 rounded-xl border border-outline-variant/60 space-y-3" ref={interestSectionRef}>
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5 uppercase tracking-wider">
                                <ReceiptText className="w-3.5 h-3.5 text-amber-500" />
                                Interest Deductions
                                {interestDeductions.filter((i) => parseFloat(i.amount) > 0 || i.loanId).length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px] font-bold">
                                    {interestDeductions.filter((i) => parseFloat(i.amount) > 0 || i.loanId).length}
                                  </span>
                                )}
                              </label>
                              {totalInterestCalc > 0 && (
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold font-mono">
                                  Total: ₱{totalInterestCalc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              )}
                            </div>

                            <div className="space-y-2.5">
                              {interestDeductions.map((item, idx) => {
                                const selectedLoan = memberActiveLoans.find((l: any) => String(l.id) === String(item.loanId));
                                const isDropdownOpen = openInterestDropdownId === item.id;

                                return (
                                  <div
                                    key={item.id}
                                    className="p-2.5 rounded-xl border border-outline-variant/60 bg-neutral-50/70 dark:bg-surface-container-high/30 space-y-2 relative"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] font-mono font-bold text-neutral-700 dark:text-neutral-300">
                                          #{idx + 1}
                                        </span>
                                        {selectedLoan ? (
                                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                            Loan Int: ₱{Number(selectedLoan.remaining_interest || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          </span>
                                        ) : (
                                          <span className="text-[10px] text-neutral-400 italic">
                                            Select loan or enter manually
                                          </span>
                                        )}
                                      </div>
                                      {interestDeductions.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveInterestDeduction(item.id)}
                                          className="text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                          title="Remove this interest row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <div className="sm:col-span-2 space-y-1 relative">
                                        <label className="text-[9px] font-bold text-neutral-500">Loan</label>
                                        {memberActiveLoans.length > 0 ? (
                                          <div className="relative">
                                            <button
                                              type="button"
                                              onClick={() => setOpenInterestDropdownId(isDropdownOpen ? null : item.id)}
                                              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/60 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary truncate"
                                            >
                                              <span className={item.loanId ? 'text-foreground truncate' : 'text-neutral-400 truncate'}>
                                                {selectedLoan
                                                  ? `${selectedLoan.laf_no || selectedLoan.product_name || 'Loan'} — Int: ₱${Number(selectedLoan.remaining_interest || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                  : 'Select loan (optional)'}
                                              </span>
                                              <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                                            </button>

                                            {isDropdownOpen && (
                                              <div className="absolute z-50 left-0 right-0 top-[calc(100%+4px)] bg-white dark:bg-surface-container-high rounded-xl border border-outline-variant shadow-xl overflow-hidden max-h-56 overflow-y-auto p-1">
                                                <button
                                                  type="button"
                                                  onClick={() => handleInterestLoanSelect(item.id, '')}
                                                  className="w-full text-left px-3 py-2 text-xs text-neutral-400 hover:bg-neutral-50 dark:hover:bg-surface-container-highest rounded-lg"
                                                >
                                                  — None / Manual entry —
                                                </button>
                                                {memberActiveLoans.map((l: any) => {
                                                  const isCurrent = String(l.id) === item.loanId;
                                                  const isSelectedOther = interestDeductions.some((i) => i.id !== item.id && String(i.loanId) === String(l.id));

                                                  return (
                                                    <button
                                                      key={l.id}
                                                      type="button"
                                                      disabled={isSelectedOther}
                                                      onClick={() => handleInterestLoanSelect(item.id, String(l.id))}
                                                      className={`w-full text-left px-3 py-2 text-xs rounded-lg border-t border-outline-variant/30 flex items-center justify-between gap-2 ${
                                                        isSelectedOther
                                                          ? 'opacity-40 cursor-not-allowed bg-neutral-100/50 dark:bg-neutral-900/30'
                                                          : isCurrent
                                                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold'
                                                          : 'hover:bg-neutral-50 dark:hover:bg-surface-container-highest text-foreground cursor-pointer'
                                                      }`}
                                                    >
                                                      <div className="truncate">
                                                        <div className="font-semibold truncate">{l.laf_no || l.product_name || `Loan #${l.id}`}</div>
                                                        <div className="text-[10px] text-neutral-500">Remaining Interest: ₱{Number(l.remaining_interest || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                                      </div>
                                                      {isSelectedOther && (
                                                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 shrink-0">Added</span>
                                                      )}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="text-[11px] text-neutral-400 py-1.5 px-3 rounded-xl border border-outline-variant/40 bg-neutral-50 dark:bg-surface-container-high/30">
                                            No active loans
                                          </div>
                                        )}
                                      </div>

                                      <div className="space-y-1">
                                        <label className="text-[9px] font-bold text-neutral-500 flex items-center justify-between">
                                          <span>Interest (₱)</span>
                                          {selectedLoan && (
                                            <button
                                              type="button"
                                              onClick={() => handleInterestAmountChange(item.id, String(parseFloat(selectedLoan.remaining_interest || 0) || 0))}
                                              className="text-[9px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                              title="Reset to full interest"
                                            >
                                              Full
                                            </button>
                                          )}
                                        </label>
                                        <input
                                          type="number"
                                          step="any"
                                          value={item.amount}
                                          onChange={(e) => handleInterestAmountChange(item.id, e.target.value)}
                                          placeholder="0"
                                          className="w-full px-3 py-1.5 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/60 text-xs font-bold text-amber-600 dark:text-amber-400 focus:outline-none focus:ring-1 focus:ring-primary"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {interestDeductions.length < 5 && (
                              <button
                                type="button"
                                onClick={handleAddInterestDeduction}
                                className="w-full py-1.5 px-3 rounded-xl border-2 border-dashed border-amber-400/40 hover:border-amber-400/70 bg-amber-50/50 hover:bg-amber-50 dark:bg-amber-950/20 text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>+ Add Interest Row ({interestDeductions.length}/5)</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Previous Active Loan Balance Deduction */}
                        <div className="p-3 bg-white dark:bg-surface-container-high/40 rounded-xl border border-outline-variant/60 space-y-3" ref={prevLoanSectionRef}>
                          <div className="flex items-center justify-between">
                            <label className="text-[10px] font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5 uppercase tracking-wider">
                              <ReceiptText className="w-3.5 h-3.5 text-primary" />
                              Previous Loan Balance Deduction
                              {prevLoanDeductions.filter(p => p.loanId).length > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary dark:text-secondary text-[9px] font-bold">
                                  {prevLoanDeductions.filter(p => p.loanId).length}
                                </span>
                              )}
                            </label>
                            {totalPrevBalanceCalc > 0 && (
                              <span className="text-[10px] text-primary dark:text-secondary font-semibold font-mono">
                                Total Deducted: ₱{totalPrevBalanceCalc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            )}
                          </div>

                          {/* List of Previous Loan Deductions */}
                          <div className="space-y-2.5">
                            {prevLoanDeductions.map((item, idx) => {
                              const selectedLoan = memberActiveLoans.find((l: any) => String(l.id) === String(item.loanId));
                              const isDropdownOpen = openPrevLoanDropdownId === item.id;

                              return (
                                <div
                                  key={item.id}
                                  className="p-2.5 rounded-xl border border-outline-variant/60 bg-neutral-50/70 dark:bg-surface-container-high/30 space-y-2 relative"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="px-1.5 py-0.5 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] font-mono font-bold text-neutral-700 dark:text-neutral-300">
                                        #{idx + 1}
                                      </span>
                                      {selectedLoan ? (
                                        <span className="text-[10px] font-semibold text-primary dark:text-secondary">
                                          Current Bal: ₱{Number(selectedLoan.remaining_balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-neutral-400 italic">
                                          Select a loan to deduct
                                        </span>
                                      )}
                                    </div>
                                    {prevLoanDeductions.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemovePrevLoanDeduction(item.id)}
                                        className="text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                        title="Remove this deduction row"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    {/* Loan Selector Dropdown */}
                                    <div className="sm:col-span-2 space-y-1 relative">
                                      <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400">
                                        Select Active Loan to Deduct
                                      </label>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (applyMemberId && !loadingMemberActiveLoans && memberActiveLoans.length > 0) {
                                            setOpenPrevLoanDropdownId(isDropdownOpen ? null : item.id);
                                          }
                                        }}
                                        disabled={!applyMemberId || loadingMemberActiveLoans || memberActiveLoans.length === 0}
                                        className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer bg-white dark:bg-surface-container-high/60 ${
                                          isDropdownOpen
                                            ? 'border-primary ring-2 ring-primary/20 shadow-sm'
                                            : 'border-outline-variant hover:border-primary/40'
                                        } ${(!applyMemberId || loadingMemberActiveLoans || memberActiveLoans.length === 0) ? 'opacity-60 cursor-not-allowed' : ''}`}
                                      >
                                        <div className="flex items-center gap-2 truncate">
                                          <CreditCard className={`w-3.5 h-3.5 shrink-0 ${selectedLoan ? 'text-primary dark:text-secondary' : 'text-neutral-400'}`} />
                                          <span className={`truncate ${selectedLoan ? 'text-on-surface dark:text-white font-semibold' : 'text-neutral-500 font-normal'}`}>
                                            {!applyMemberId
                                              ? 'Select a member above first...'
                                              : loadingMemberActiveLoans
                                              ? "Loading member's active loans..."
                                              : memberActiveLoans.length === 0
                                              ? 'No active loans found for this member'
                                              : selectedLoan
                                              ? `${selectedLoan.laf_no ? `[${selectedLoan.laf_no}] ` : ''}${selectedLoan.product_name || 'Loan'} — Bal: ₱${Number(selectedLoan.remaining_balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                              : '-- None / No previous loan deduction --'}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {loadingMemberActiveLoans && <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-400" />}
                                          <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180 text-primary dark:text-secondary' : ''}`} />
                                        </div>
                                      </button>

                                      {/* Dropdown Popover */}
                                      {isDropdownOpen && (
                                        <div
                                          className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 bg-white dark:bg-surface-container-high border border-outline-variant/70 rounded-2xl shadow-2xl overflow-hidden p-1 max-h-56 overflow-y-auto"
                                          style={{
                                            boxShadow: '0 12px 36px -4px rgba(0, 0, 0, 0.3), 0 4px 16px -2px rgba(0, 0, 0, 0.2)'
                                          }}
                                        >
                                          {/* None option */}
                                          <button
                                            type="button"
                                            onClick={() => handlePrevLoanSelect(item.id, '')}
                                            className={`w-full px-3 py-2 text-left text-xs rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                                              !item.loanId
                                                ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold'
                                                : 'hover:bg-neutral-100 dark:hover:bg-surface-container-highest text-neutral-600 dark:text-neutral-300'
                                            }`}
                                          >
                                            <span className="italic">-- None / No previous loan deduction --</span>
                                            {!item.loanId && <CheckCircle2 className="w-4 h-4 text-primary dark:text-secondary shrink-0" />}
                                          </button>

                                          {/* Active Loans */}
                                          {memberActiveLoans.map((l: any) => {
                                            const isCurrentSelected = String(l.id) === String(item.loanId);
                                            const isSelectedInOtherRow = prevLoanDeductions.some(
                                              (p) => p.id !== item.id && String(p.loanId) === String(l.id)
                                            );

                                            return (
                                              <button
                                                key={l.id}
                                                type="button"
                                                disabled={isSelectedInOtherRow}
                                                onClick={() => handlePrevLoanSelect(item.id, String(l.id))}
                                                className={`w-full px-3 py-2 text-left rounded-xl flex items-center justify-between gap-3 transition-colors ${
                                                  isSelectedInOtherRow
                                                    ? 'opacity-40 cursor-not-allowed bg-neutral-100/50 dark:bg-neutral-900/30'
                                                    : isCurrentSelected
                                                    ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-bold cursor-pointer'
                                                    : 'hover:bg-neutral-100 dark:hover:bg-surface-container-highest text-neutral-800 dark:text-neutral-200 cursor-pointer'
                                                }`}
                                              >
                                                <div className="min-w-0">
                                                  <div className="flex items-center gap-1.5 flex-wrap">
                                                    {l.laf_no && (
                                                      <span className="px-1.5 py-0.5 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] font-mono font-bold text-neutral-700 dark:text-neutral-300">
                                                        {l.laf_no}
                                                      </span>
                                                    )}
                                                    <span className="text-xs font-semibold truncate">{l.product_name || 'Loan'}</span>
                                                    {isSelectedInOtherRow && (
                                                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-bold">
                                                        Already added
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                                    <span>Status: <span className="capitalize">{l.status}</span></span>
                                                    {parseFloat(l.remaining_interest || 0) > 0 && (
                                                      <span className="text-amber-600 dark:text-amber-400 font-semibold">• Int: ₱{Number(l.remaining_interest).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                    )}
                                                    {parseFloat(l.total_fines || 0) > 0 && (
                                                      <span className="text-rose-600 dark:text-rose-400 font-semibold">• Fines: ₱{Number(l.total_fines).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                    )}
                                                  </div>
                                                </div>
                                                <div className="text-right shrink-0 flex items-center gap-2">
                                                  <div>
                                                    <span className="text-[9px] block text-neutral-400 uppercase font-medium">Bal</span>
                                                    <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                                      ₱{Number(l.remaining_balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </span>
                                                  </div>
                                                  {isCurrentSelected && <CheckCircle2 className="w-4 h-4 text-primary dark:text-secondary shrink-0" />}
                                                </div>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>

                                    {/* Deduction Amount Input */}
                                    <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
                                        <span>Prev. Loan Balance (₱)</span>
                                        {selectedLoan && (
                                          <button
                                            type="button"
                                            onClick={() => handlePrevLoanAmountChange(item.id, String(selectedLoan.remaining_balance ?? selectedLoan.principal_amount ?? 0))}
                                            className="text-[9px] text-primary dark:text-secondary hover:underline cursor-pointer"
                                            title="Reset to full balance"
                                          >
                                            Full Bal
                                          </button>
                                        )}
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        value={item.amount}
                                        onChange={(e) => handlePrevLoanAmountChange(item.id, e.target.value)}
                                        placeholder="0"
                                        className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-white dark:bg-surface-container-high/60 text-xs font-bold text-primary dark:text-secondary focus:outline-none focus:ring-1 focus:ring-primary"
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Add Another Previous Loan Button */}
                          {applyMemberId && memberActiveLoans.length > 0 && (
                            <button
                              type="button"
                              onClick={handleAddPrevLoanDeduction}
                              disabled={prevLoanDeductions.length >= memberActiveLoans.length}
                              className={`w-full py-2 px-3 rounded-xl border-2 border-dashed text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                prevLoanDeductions.length >= memberActiveLoans.length
                                  ? 'border-neutral-200 dark:border-neutral-800 text-neutral-400 opacity-60 cursor-not-allowed'
                                  : 'border-primary/40 hover:border-primary/70 dark:border-primary/50 dark:hover:border-primary/90 bg-primary/5 hover:bg-primary/10 text-primary dark:text-emerald-300'
                              }`}
                              title={
                                prevLoanDeductions.length >= memberActiveLoans.length
                                  ? 'All active loans for this member have already been added'
                                  : 'Add another active loan to deduct'
                              }
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>
                                {prevLoanDeductions.length >= memberActiveLoans.length
                                  ? 'All Active Loans Added'
                                  : '+ Add Another Previous Loan Balance'}
                              </span>
                            </button>
                          )}
                        </div>

                        {/* Summary of Charges & Net Proceeds */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 flex justify-between items-center">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 block">Total Charges</span>
                              <span className="text-xs text-neutral-500">Less from principal</span>
                            </div>
                            <span className="text-base font-black font-headline text-amber-800 dark:text-amber-300">
                              {formatCurrency(totalDeductionsCalc)}
                            </span>
                          </div>

                          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 flex justify-between items-center">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">Net Loan Proceeds</span>
                              <span className="text-xs text-neutral-500">Actual amount to disburse</span>
                            </div>
                            <span className="text-xl font-black font-headline text-emerald-700 dark:text-emerald-300">
                              {formatCurrency(netProceedsCalc)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Section 5: Required Payment Schedule (Editable) */}
                      <div className="p-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low space-y-3">
                        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-primary dark:text-secondary flex items-center gap-1.5">
                              <Calendar className="w-4 h-4" /> Required Payment Schedule
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary">
                              Editable
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] font-bold text-neutral-500">
                              {selectedProduct.amortization_type === 'flat_rate'
                                ? `Flat Rate (${applyInterestRate || '2'}% / mo)`
                                : `Diminishing Balance (${applyInterestRate || '2'}% / mo)`}
                            </span>
                            {Object.keys(applyScheduleAmounts).length > 0 && (
                              <button
                                type="button"
                                onClick={() => setApplyScheduleAmounts({})}
                                className="text-[10px] font-bold text-primary dark:text-secondary hover:underline cursor-pointer"
                              >
                                Reset to Auto
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                          {monthlySchedulePreview.map((item: { monthLabel: string; payment: number }, idx: number) => {
                            const currentVal = applyScheduleAmounts[idx] !== undefined ? applyScheduleAmounts[idx] : item.payment;
                            return (
                              <div key={idx} className="bg-white dark:bg-surface-container-high/60 border border-outline-variant/50 rounded-xl p-2.5 space-y-1.5 shadow-2xs">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">{item.monthLabel}:</span>
                                  <span className="text-[9px] text-neutral-400 font-mono">
                                    Auto: ₱{item.payment.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                </div>
                                <div className="relative flex items-center">
                                  <span className="absolute left-3 text-xs font-bold text-neutral-400">₱</span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={currentVal}
                                    onChange={(e) => setApplyScheduleAmounts(prev => ({ ...prev, [idx]: e.target.value }))}
                                    placeholder="0.00"
                                    className="w-full pl-7 pr-3 py-1.5 rounded-lg border border-outline-variant bg-white dark:bg-surface-container-high/80 text-xs font-bold font-mono text-primary dark:text-secondary focus:outline-none focus:ring-2 focus:ring-primary/20"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Footer Navigation & Submit */}
                      <div className="flex gap-4 pt-3 border-t border-outline-variant/30">
                        <button
                          type="button"
                          onClick={() => setWizardStep(1)}
                          className="flex-1 py-3 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-on-surface dark:text-white rounded-2xl font-bold transition-colors cursor-pointer text-center text-sm"
                        >
                          Back to Products
                        </button>
                        <button
                          type="button"
                          disabled={submitDisabled}
                          onClick={() => handleApplyLoanSubmit()}
                          className="flex-1 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center text-sm shadow-md"
                        >
                          {applySubmitting ? 'Booking Application...' : 'Book Loan Application'}
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-6 animate-micro-elevate">
                    {/* Policy Banner */}
                    <div className="bg-primary/5 dark:bg-secondary/5 border border-primary/20 dark:border-secondary/20 rounded-3xl p-5 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-sm text-primary dark:text-secondary">
                        <Info className="w-5 h-5" /> Progressive Loan Limit
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        Borrower tier: <strong className="text-on-surface dark:text-white font-bold">{tierName}</strong>.
                        Based on <strong className="text-on-surface dark:text-white font-bold">{formatCurrency(shareCapital)}</strong> Share Capital,
                        maximum limit is <strong className="text-on-surface dark:text-white font-bold">{multiplierText} ({formatCurrency(borrowLimit)})</strong>.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Left: Slider & Repayment summary */}
                      <div className="space-y-5">
                        <div className="bg-neutral/5 dark:bg-neutral/10 p-4 rounded-2xl text-center space-y-1">
                          <span className="text-[10px] text-neutral-600 dark:text-neutral-400 uppercase font-bold tracking-wider">Loan Amount</span>
                          <div className="font-headline text-3xl font-extrabold text-primary dark:text-secondary">
                            {formatCurrency(currentAmountValue)}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-neutral-600 dark:text-neutral-400 flex justify-between">
                            <span>Adjust Amount:</span>
                            <span>Min: {formatCurrency(minSliderCap)}</span>
                          </label>
                          <input
                            type="range"
                            min={minSliderCap}
                            max={maxSliderCap}
                            step={maxSliderCap - minSliderCap > 10000 ? 1000 : 500}
                            value={currentAmountValue}
                            onChange={(e) => setApplyAmount(parseFloat(e.target.value))}
                            className="w-full h-3 bg-neutral-200 dark:bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-primary dark:accent-secondary"
                          />
                          <div className="text-right text-xs font-bold text-neutral-600 dark:text-neutral-400">
                            Max Allowed: {formatCurrency(maxSliderCap)}
                          </div>
                        </div>

                        {/* Term Selection Slider (Only if product allows multiple months) */}
                        {selectedProduct.term_months > 1 && (
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-neutral-600 dark:text-neutral-400 flex justify-between">
                              <span>Adjust Term:</span>
                              <span>{applyTermMonths} {applyTermMonths === 1 ? 'Month' : 'Months'}</span>
                            </label>
                            <input
                              type="range"
                              min="1"
                              max={selectedProduct.term_months}
                              step="1"
                              value={applyTermMonths}
                              onChange={(e) => setApplyTermMonths(parseInt(e.target.value, 10))}
                              className="w-full h-3 bg-neutral-200 dark:bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-primary dark:accent-secondary"
                            />
                            <div className="text-right text-xs font-bold text-neutral-600 dark:text-neutral-400">
                              Max Term: {selectedProduct.term_months} {selectedProduct.term_months === 1 ? 'Month' : 'Months'}
                            </div>
                          </div>
                        )}

                        {/* Amortization math preview */}
                        <div className="border border-outline-variant/65 rounded-2xl p-4 space-y-2 text-xs bg-surface-container-low">
                          <h5 className="font-bold text-on-surface dark:text-white border-b border-outline-variant/30 pb-1.5 mb-2">Estimated Monthly Repayments</h5>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-neutral-600 dark:text-neutral-400">Amortization Computation</span>
                            <span className="font-semibold uppercase">{selectedProduct.amortization_type.replace('_', ' ')}</span>
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-neutral-600 dark:text-neutral-400">Term Period</span>
                            <span className="font-semibold">{applyTermMonths} {applyTermMonths === 1 ? 'Month' : 'Months'}</span>
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-neutral-600 dark:text-neutral-400">Interest Rate</span>
                            <span className="font-semibold">
                              {applyTermMonths === 36 ? '15.0% monthly' : '2.0% monthly'}
                            </span>
                          </div>
                          <div className="flex justify-between pt-2 border-t border-outline-variant/20 font-bold text-sm text-primary dark:text-secondary">
                            <span>Est. Month 1 Due</span>
                            <span>
                              {formatCurrency(
                                (() => {
                                  const rate = selectedProduct?.interest_rate ? parseFloat(selectedProduct.interest_rate) : 0.02;
                                  if (selectedProduct.amortization_type === 'flat_rate') {
                                    return (currentAmountValue + (currentAmountValue * rate * applyTermMonths)) / applyTermMonths;
                                  } else {
                                    return (currentAmountValue / applyTermMonths) + (currentAmountValue * rate);
                                  }
                                })()
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Co-Maker fields */}
                      <div className="space-y-5">
                        {coMakerRequired ? (
                          <div className="p-5 border border-amber-500/20 dark:border-amber-400/20 bg-amber-500/5 dark:bg-amber-400/5 rounded-3xl space-y-4">
                            <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide">
                              <Users className="w-5 h-5" /> Co-Maker Requirement Triggered
                            </div>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                              Requested amount of <strong className="text-on-surface dark:text-white font-bold">{formatCurrency(currentAmountValue)}</strong> exceeds the member&apos;s Share Capital equity collateral (<strong className="text-on-surface dark:text-white font-bold">{formatCurrency(shareCapital)}</strong>).
                              A co-maker&apos;s signature is mandatory to book this contract.
                            </p>
                            <div className="space-y-3 pt-2">
                              <div className="space-y-1">
                                <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">Co-Maker Full Name *</label>
                                <input
                                  type="text"
                                  required
                                  value={coMakerName}
                                  onChange={(e) => setCoMakerName(e.target.value)}
                                  placeholder="Full name of guarantor member"
                                  className="w-full px-4 py-3 rounded-2xl border border-outline-variant/65 bg-white dark:bg-surface-container-high/40 text-xs text-on-surface dark:text-white font-semibold focus:outline-none"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">Co-Maker Phone/Contact</label>
                                <input
                                  type="tel"
                                  value={coMakerPhone}
                                  onChange={(e) => setCoMakerPhone(e.target.value)}
                                  placeholder="Guarantor mobile number"
                                  className="w-full px-4 py-3 rounded-2xl border border-outline-variant/65 bg-white dark:bg-surface-container-high/40 text-xs text-on-surface dark:text-white font-semibold focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="p-5 border border-green-500/20 dark:border-green-400/20 bg-green-500/5 dark:bg-green-400/5 rounded-3xl space-y-3 flex flex-col justify-center h-full">
                            <div className="flex items-center gap-2 text-xs font-bold text-green-600 dark:text-green-400 uppercase tracking-wide">
                              <ShieldCheck className="w-5 h-5" /> Fully Collateralized Loan
                            </div>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                              This request is completely covered by the member&apos;s paid-up Share Capital (<strong className="text-on-surface dark:text-white font-bold">{formatCurrency(shareCapital)}</strong>).
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-500 leading-relaxed italic">
                              No co-maker details are required for this borrowing tier.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex gap-4 pt-4 border-t border-outline-variant/30">
                      <button
                        type="button"
                        onClick={() => setWizardStep(1)}
                        className="flex-1 py-3 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-on-surface dark:text-white rounded-2xl font-bold transition-colors cursor-pointer text-center"
                      >
                        Back to Selection
                      </button>
                      <button
                        type="button"
                        disabled={submitDisabled}
                        onClick={() => handleApplyLoanSubmit()}
                        className="flex-1 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center"
                      >
                        {applySubmitting ? 'Booking Contract...' : 'Create Contract'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Step 3: Success screen */}
              {wizardStep === 3 && successData && (
                <div className="text-center space-y-4 py-4 max-w-md mx-auto">
                  <div className="w-16 h-16 bg-primary/20 dark:bg-secondary/20 text-primary dark:text-secondary rounded-full flex items-center justify-center mx-auto mb-2 text-2xl font-bold animate-micro-elevate">
                    ✓
                  </div>
                  <h4 className="font-headline font-bold text-xl text-on-surface dark:text-white">Credit Contract Booked!</h4>
                  {successData?.laf_no && (
                    <div className="py-1">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-mono text-base font-bold border border-primary/25 shadow-xs">
                        <FileText className="w-4 h-4" />
                        LAF #{successData.laf_no}
                      </span>
                    </div>
                  )}
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    A new loan application has been registered under ID <strong className="text-on-surface dark:text-white font-bold font-mono">#{String(successData?.id || 'N/A').slice(0, 8)}</strong> with status <strong className={`${successData?.status === 'approved' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'} font-bold`}>{successData?.status === 'approved' ? 'Approved' : 'Pending Approval'}</strong>.
                  </p>
                  <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openApplyModal()}
                      className="w-full sm:flex-1 py-3.5 px-4 bg-primary/10 dark:bg-secondary/15 hover:bg-primary/20 dark:hover:bg-secondary/25 text-primary dark:text-secondary border border-primary/25 dark:border-secondary/30 rounded-2xl font-bold transition-all active:scale-95 cursor-pointer text-sm flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Make another one?</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsApplyModalOpen(false);
                        fetchLoans();
                      }}
                      className="w-full sm:flex-1 py-3.5 px-4 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity cursor-pointer text-sm shadow active:scale-95"
                    >
                      Close Window & Refresh
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: RECORD REPAYMENT */}
      {isRepaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-lg shadow-2xl p-6 relative animate-modal-pop max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsRepaymentModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white mb-4">Book Loan Repayment</h2>

            {repayError && (
              <div className="p-3 mb-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2">
                <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                <span>{repayError}</span>
              </div>
            )}

            <form onSubmit={handleRepaymentSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Select Credit Contract *</label>
                <select
                  required
                  value={repayLoanId}
                  onChange={(e) => setRepayLoanId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white font-semibold"
                >
                  <option value="">-- Choose Loan (LAF No) --</option>
                  {loans
                    .filter((l) => l.status === 'disbursed' || l.status === 'defaulted')
                    .map((l: any) => (
                      <option key={l.id} value={l.id}>
                        {l.laf_no ? `LAF #${l.laf_no}` : `Contract #${l.id.slice(0, 8)}`} - {l.last_name}, {l.first_name} ({l.product_name} - Principal: ₱{parseFloat(l.principal_amount).toLocaleString()})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Repayment Payment Amount (₱) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(e.target.value)}
                  placeholder="e.g. 2500"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Payment Method *</label>
                  <select
                    value={repayMethod}
                    onChange={(e) => setRepayMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                  >
                    <option value="GCash">GCash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Salary Deduction">Salary Deduction</option>
                    <option value="Hand-in">Hand-in</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Reference No / Receipt No</label>
                  <input
                    type="text"
                    value={repayRefNo}
                    onChange={(e) => setRepayRefNo(e.target.value)}
                    placeholder="e.g. TXN-1082"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsRepaymentModalOpen(false)}
                  className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={repaySubmitting}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 disabled:opacity-60"
                >
                  {repaySubmitting ? 'Recording Repayment...' : 'Book Repayment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN / EDIT LAF NO. (Admin/Staff Only) */}
      {isAdminOrManager && lafModalLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop">
            <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30 mb-4">
              <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary dark:text-secondary" />
                <span>{lafModalLoan.laf_no ? 'Edit LAF Number' : 'Assign LAF Number'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setLafModalLoan(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {lafModalError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{lafModalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveLafNo} className="space-y-4">
              <div className="p-3 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-outline-variant/40 space-y-1 text-xs">
                <div className="text-neutral-500 font-semibold">Borrower:</div>
                <div className="font-bold text-on-surface dark:text-white text-sm">
                  {lafModalLoan.last_name}, {lafModalLoan.first_name}
                </div>
                <div className="text-[11px] text-neutral-400 font-mono">
                  {lafModalLoan.product_name} • Principal: {formatCurrency(parseFloat(lafModalLoan.principal_amount))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-on-surface dark:text-white">
                    Loan Application Form (LAF) No. *
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.get('/loans/next-laf-no');
                        if (res.data?.data?.next_laf_no) {
                          setLafInputVal(res.data.data.next_laf_no);
                        }
                      } catch (err) {
                        console.error('Failed to get next LAF:', err);
                      }
                    }}
                    className="text-[10px] font-bold text-primary dark:text-secondary hover:underline cursor-pointer"
                  >
                    Suggest Next LAF
                  </button>
                </div>
                <input
                  type="text"
                  value={lafInputVal}
                  onChange={(e) => setLafInputVal(e.target.value)}
                  placeholder="e.g. 26-388"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none font-mono font-bold text-primary dark:text-secondary"
                  autoFocus
                />
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  Assign the sequential physical form number to this loan contract.
                </p>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setLafModalLoan(null)}
                  className="px-5 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={lafModalSubmitting || !lafInputVal.trim()}
                  className="px-5 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  {lafModalSubmitting ? 'Saving...' : 'Save LAF No.'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3.5: LOAN APPROVAL & DEDUCTIONS ADJUSTMENT */}
      {isApprovalModalOpen && approvalModalLoan && (
        <LoanApprovalModal
          isOpen={isApprovalModalOpen}
          onClose={() => {
            setIsApprovalModalOpen(false);
            setApprovalModalLoan(null);
          }}
          loan={approvalModalLoan}
          onSuccess={handleApprovalSuccess}
        />
      )}

      {/* MODAL 4: PRINT CHECK VOUCHER PREVIEW */}
      {isPrintModalOpen && printMode === 'voucher' && printLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-4xl shadow-2xl p-6 relative animate-modal-pop max-h-[92vh] overflow-y-auto space-y-5">
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30">
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                  <Printer className="w-5 h-5 text-primary dark:text-secondary" />
                  <span>Generate Check Voucher</span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Official UC-METC check disbursement voucher format for loan releases.
                </p>
              </div>
              <button
                type="button"
                onClick={closePrintModal}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Configurable Form Controls */}
            <div className="p-4 bg-neutral-50/80 dark:bg-neutral-800/40 rounded-2xl border border-outline-variant/40 space-y-3.5 text-xs">
              <div className="flex items-center justify-between font-bold text-neutral-700 dark:text-neutral-300 text-[11px] uppercase tracking-wider">
                <span>Voucher Parameters</span>
                <span className="text-[10px] text-neutral-500 font-normal normal-case">Configure fields prior to printing</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Voucher No.</label>
                  <input
                    type="text"
                    value={voucherNo}
                    onChange={(e) => setVoucherNo(e.target.value)}
                    placeholder="e.g. 26-267"
                    className="w-full px-3 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl font-mono font-bold text-primary dark:text-secondary focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Voucher Date</label>
                  <input
                    type="date"
                    value={voucherDate}
                    onChange={(e) => setVoucherDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl font-semibold text-on-surface dark:text-white focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Check No.</label>
                  <input
                    type="text"
                    value={checkNo}
                    onChange={(e) => setCheckNo(e.target.value)}
                    placeholder="e.g. 12345"
                    className="w-full px-3 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl font-mono font-bold text-on-surface dark:text-white focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Bank</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. BDO"
                    className="w-full px-3 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl font-semibold uppercase text-on-surface dark:text-white focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Payee Name</label>
                <input
                  type="text"
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  placeholder="Full Member Name"
                  className="w-full px-3 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl font-bold uppercase text-on-surface dark:text-white focus:ring-1 focus:ring-primary outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Description</label>
                <input
                  type="text"
                  value={voucherDescription}
                  onChange={(e) => setVoucherDescription(e.target.value)}
                  placeholder="e.g. Balance Settlement for Financial Management System"
                  className="w-full px-3 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl font-semibold text-on-surface dark:text-white focus:ring-1 focus:ring-primary outline-none"
                />
              </div>

              {/* Transaction Breakdown Rows Editor */}
              <div className="space-y-2 pt-2 border-t border-outline-variant/30">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-neutral-700 dark:text-neutral-300 text-[11px] uppercase tracking-wider block">
                      Transaction Breakdown Rows
                    </span>
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      Add, edit, or remove debit/credit entries for this voucher
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoucherRows(prev => [...prev, { description: '', debit: '', credit: '' }])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary/10 dark:bg-secondary/15 hover:bg-primary/20 text-primary dark:text-secondary rounded-xl font-bold text-xs transition-all active:scale-95 cursor-pointer shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Row
                  </button>
                </div>

                <div className="border border-outline-variant/60 rounded-2xl overflow-hidden divide-y divide-outline-variant/40 bg-white dark:bg-surface-container-low shadow-2xs">
                  {/* Table Column Header */}
                  <div className="grid grid-cols-12 px-3 py-2 bg-neutral-100/70 dark:bg-neutral-800/60 text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                    <div className="col-span-1 text-center">#</div>
                    <div className="col-span-5">Book of Account / Item</div>
                    <div className="col-span-3 text-right">Debit (₱)</div>
                    <div className="col-span-2 text-right">Credit (₱)</div>
                    <div className="col-span-1 text-center">Action</div>
                  </div>

                  {voucherRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 px-3 py-2 items-center gap-2 text-xs">
                      <div className="col-span-1 text-center font-mono text-neutral-400 font-bold">{idx + 1}</div>
                      <div className="col-span-5">
                        <input
                          type="text"
                          value={row.description}
                          onChange={e => {
                            const val = e.target.value;
                            setVoucherRows(prev => prev.map((r, i) => (i === idx ? { ...r, description: val } : r)));
                          }}
                          placeholder="e.g. Accounts Payable / Deduction"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent text-xs text-on-surface dark:text-white font-medium focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="any"
                          value={row.debit}
                          onChange={e => {
                            const val = e.target.value;
                            setVoucherRows(prev => prev.map((r, i) => (i === idx ? { ...r, debit: val } : r)));
                          }}
                          placeholder="0.00"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-right text-xs text-on-surface dark:text-white focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          step="any"
                          value={row.credit}
                          onChange={e => {
                            const val = e.target.value;
                            setVoucherRows(prev => prev.map((r, i) => (i === idx ? { ...r, credit: val } : r)));
                          }}
                          placeholder="0.00"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant/60 bg-transparent font-mono text-right text-xs text-rose-600 dark:text-rose-400 focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                      <div className="col-span-1 text-center">
                        <button
                          type="button"
                          onClick={() => setVoucherRows(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-neutral-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                          title="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {voucherRows.length === 0 && (
                    <div className="py-4 text-center text-xs text-neutral-400 italic">
                      No rows added yet. Click &quot;Add Row&quot; above to insert a line item.
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-outline-variant/30">
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Prepared By</label>
                  <input
                    type="text"
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-surface border border-outline-variant rounded-xl text-xs font-bold uppercase text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Checked By</label>
                  <input
                    type="text"
                    value={checkedBy}
                    onChange={(e) => setCheckedBy(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-surface border border-outline-variant rounded-xl text-xs font-bold uppercase text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">Approved By</label>
                  <input
                    type="text"
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-surface border border-outline-variant rounded-xl text-xs font-bold uppercase text-on-surface dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Live WYSIWYG Check Voucher Sheet Preview */}
            <div className="border border-outline-variant rounded-2xl bg-white text-black p-6 shadow-sm overflow-hidden space-y-4 font-sans text-xs">
              {/* Brand Header */}
              <div className="flex justify-between items-center border-b-2 border-[#064e3b] pb-3">
                <div className="flex items-center gap-3">
                  <img src="/Coop.jpeg" alt="UC-METC Logo" className="w-12 h-12 rounded-full object-cover" />
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#064e3b] leading-tight m-0">University of Cebu METC-MPC</h2>
                    <p className="text-[10px] text-neutral-500 font-semibold mt-0.5">Loans, Savings, and Investment Portal</p>
                  </div>
                </div>
                <div className="text-right">
                  <h1 className="text-sm font-extrabold uppercase text-neutral-900 tracking-wide m-0">Check Voucher</h1>
                  <p className="text-base font-mono font-extrabold text-[#064e3b] mt-0.5">CV #{cleanCvNumber(voucherNo)}</p>
                </div>
              </div>

              {/* Info Grid Card */}
              <div className="grid grid-cols-4 gap-4 bg-[#ecfdf5] p-3.5 rounded-xl border border-[#d1fae5]">
                <div>
                  <span className="text-[10px] font-bold text-[#059669] uppercase tracking-wider block">Voucher Date</span>
                  <p className="text-sm font-bold text-neutral-900 mt-1">{formatVoucherDateDisplay(voucherDate)}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#059669] uppercase tracking-wider block">Name</span>
                  <p className="text-sm font-bold text-neutral-900 mt-1 uppercase">{payeeName || `${printLoan.first_name} ${printLoan.last_name}`}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#059669] uppercase tracking-wider block">Check No.</span>
                  <p className="text-sm font-mono font-bold text-[#064e3b] mt-1">{checkNo || 'PENDING'}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-[#059669] uppercase tracking-wider block">Bank</span>
                  <p className="text-sm font-bold text-neutral-900 mt-1 uppercase">{bankName || '—'}</p>
                </div>
              </div>

              {/* Description Box */}
              <div className="bg-[#f9fafb] p-2.5 px-4 rounded-lg border border-[#e5e7eb] text-[11px]">
                <strong className="text-neutral-700">DESCRIPTION:</strong>{' '}
                <span className="text-neutral-900 italic">{voucherDescription}</span>
              </div>

              {/* Transaction Details Table */}
              <div className="border border-[#064e3b]/20 rounded-xl overflow-hidden">
                <div className="bg-[#064e3b] text-white py-1 px-3 text-[10px] font-bold uppercase tracking-wider text-center">
                  Transaction Details
                </div>
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#ecfdf5] text-[#064e3b] font-bold text-[9.5px] uppercase tracking-wider border-b border-[#064e3b]/15">
                      <th className="py-2 px-3 w-9 text-center border-r border-[#064e3b]/10">#</th>
                      <th className="py-2 px-3 border-r border-[#064e3b]/10">Book of Accounts</th>
                      <th className="py-2 px-3 text-right w-32 border-r border-[#064e3b]/10">Debit (₱)</th>
                      <th className="py-2 px-3 text-right w-32">Credit (₱)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voucherRows.length > 0 ? (
                      voucherRows.map((r, idx) => (
                        <tr key={idx} className="border-b border-[#064e3b]/10 bg-white">
                          <td className="py-2 px-3 text-center font-mono text-neutral-500 border-r border-[#064e3b]/10">{idx + 1}</td>
                          <td className="py-2 px-3 font-bold text-neutral-800 border-r border-[#064e3b]/10">
                            {r.description || '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-neutral-900 border-r border-[#064e3b]/10">
                            {parseFloat(r.debit) > 0 ? parseFloat(r.debit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[#dc2626] font-semibold">
                            {parseFloat(r.credit) > 0 ? parseFloat(r.credit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-neutral-400 italic">No transaction details</td>
                      </tr>
                    )}
                    <tr className="bg-[#f9fafb] font-bold text-[10.5px]">
                      <td colSpan={2} className="py-2 px-3 text-right text-neutral-700 uppercase tracking-wider border-r border-[#064e3b]/10">
                        Total:
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-neutral-900 border-r border-[#064e3b]/10">
                        ₱{voucherDebitTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[#dc2626]">
                        ₱{voucherCreditTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Disbursed Amount Box */}
              <div className="flex justify-between items-center bg-[#ecfdf5] p-3 px-4 rounded-xl border border-[#d1fae5] gap-4">
                <div className="flex-1">
                  <span className="text-[9px] font-bold text-[#064e3b] uppercase tracking-wider block mb-1">
                    Disbursed Amount:
                  </span>
                  <p className="text-[11px] font-bold text-neutral-900 uppercase tracking-wide leading-snug m-0">
                    {formatDisbursedInWords(voucherDisbursedAmount)}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="text-base font-mono font-extrabold text-[#064e3b]">
                    ₱{voucherDisbursedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Signatures Block */}
              <div className="pt-3 space-y-4">
                <div className="grid grid-cols-3 gap-6">
                  <div>
                    <span className="text-[9px] font-bold text-neutral-600 uppercase tracking-wider block">PREPARED BY:</span>
                    <div className="h-4"></div>
                    <p className="text-[10.5px] font-bold text-neutral-900 uppercase tracking-wide m-0 mb-1">{formatSignatoryFullName(preparedBy, 'prepared')}</p>
                    <div className="border-b-[1.5px] border-neutral-900"></div>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-neutral-600 uppercase tracking-wider block">CHECKED BY:</span>
                    <div className="h-4"></div>
                    <p className="text-[10.5px] font-bold text-neutral-900 uppercase tracking-wide m-0 mb-1">{formatSignatoryFullName(checkedBy, 'checked')}</p>
                    <div className="border-b-[1.5px] border-neutral-900"></div>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-neutral-600 uppercase tracking-wider block">APPROVED BY:</span>
                    <div className="h-4"></div>
                    <p className="text-[10.5px] font-bold text-neutral-900 uppercase tracking-wide m-0 mb-1">{formatSignatoryFullName(approvedBy, 'approved')}</p>
                    <div className="border-b-[1.5px] border-neutral-900"></div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-6">
                  <div>
                    <span className="text-[9px] font-bold text-neutral-600 uppercase tracking-wider block">RECEIVED BY:</span>
                    <div className="h-6"></div>
                    <div className="border-b-[1.5px] border-neutral-900"></div>
                    <span className="text-[8px] text-neutral-500 block mt-1">Signature over Printed Name</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-neutral-600 uppercase tracking-wider block">DATE:</span>
                    <div className="h-6"></div>
                    <div className="border-b-[1.5px] border-neutral-900"></div>
                  </div>
                  <div></div>
                </div>
              </div>

              {/* Document Footer */}
              <div className="flex justify-between items-center border-t border-neutral-200 pt-2 text-[8.5px] text-neutral-400">
                <div>
                  <div>Generated via UC-METC MPC Portal</div>
                  <div>KADT Solutions</div>
                </div>
                <span>Printed on: {printedDate || new Date().toLocaleString()}</span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-outline-variant/30">
              <div className="w-full sm:w-auto">
                {voucherModalFeedback && (
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl ${
                    voucherModalFeedback.type === 'success'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  }`}>
                    {voucherModalFeedback.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {voucherModalFeedback.message}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={closePrintModal}
                  className="px-5 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveVoucherModal}
                  disabled={isSavingVoucherModal}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  title="Save check voucher edits to database"
                >
                  {isSavingVoucherModal ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Print Document
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: PRINT AMORTIZATION SCHEDULE PREVIEW WITH FULL SCHEDULE LEDGER */}
      {isPrintModalOpen && printMode === 'schedule' && printLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-4xl shadow-2xl p-6 relative animate-modal-pop max-h-[92vh] overflow-y-auto space-y-4">
            {/* Header */}
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant/30">
              <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                <Printer className="w-5 h-5 text-primary dark:text-secondary" />
                <span>Amortization Repayment Ledger Schedule</span>
              </h3>
              <button
                onClick={closePrintModal}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Schedule Statement Summary */}
            <div className="bg-neutral-50 dark:bg-surface-container rounded-2xl border border-outline-variant/60 p-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-neutral-500 uppercase block">Borrower</span>
                  <p className="font-bold text-on-surface dark:text-white text-sm">{formatBorrowerFullName(printLoan)}</p>
                  <p className="text-[11px] text-neutral-400 font-mono mt-0.5">{printLoan.laf_no ? `LAF #${printLoan.laf_no}` : `Contract #${String(printLoan.id).slice(0, 8)}`}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-neutral-500 uppercase block">Loan Product</span>
                  <p className="font-semibold text-on-surface dark:text-white">{(printLoan.product_name || 'Regular - Salary Loan').replace(/^Regular Loan\s*-\s*/i, 'Regular - ')}</p>
                  <p className="text-[11px] text-neutral-500 capitalize mt-0.5">{printLoan.amortization_type?.replace('_', ' ')}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-neutral-500 uppercase block">Principal & Terms</span>
                  <p className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">{formatCurrency(parseFloat(printLoan.principal_amount))}</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">{printLoan.term_months} Months Term</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-neutral-500 uppercase block">Disbursement Date</span>
                  <p className="font-semibold text-on-surface dark:text-white">{printLoan.disbursed_at ? formatSheetDate(printLoan.disbursed_at) : 'Un-disbursed'}</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Net: {formatCurrency(parseFloat(printLoan.net_proceeds || printLoan.principal_amount || 0))}</p>
                </div>
              </div>
            </div>

            {/* Full Amortization Repayment Ledger Schedule Table */}
            {printLoan.schedule && printLoan.schedule.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="font-headline text-xs font-bold text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
                    Amortization Repayment Ledger Schedule ({printLoan.schedule.length} Installments)
                  </h5>
                  <button
                    type="button"
                    onClick={() => exportSingleLoanScheduleToExcel(printLoan)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer"
                    title="Download schedule to Excel"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel</span>
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto border border-outline-variant/60 rounded-2xl shadow-inner bg-white dark:bg-surface-container">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-surface-container-low dark:bg-surface-container-high border-b border-outline-variant/60 shadow-xs">
                      <tr>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300 font-mono">#</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Principal Due</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Interest Due</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Total Due</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Loan Balance</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Paid Principal</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Paid Interest</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300">Due Date</th>
                        <th className="px-3.5 py-2.5 font-bold text-neutral-600 dark:text-neutral-300 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/35 font-mono">
                      {(() => {
                        let runningBalance = parseFloat(printLoan.principal_amount);
                        let totalPrincipalDue = 0;
                        let totalInterestDue = 0;
                        let totalDueSum = 0;
                        let totalPrincipalPaid = 0;
                        let totalInterestPaid = 0;
                        const rows = printLoan.schedule.map((sch: any) => {
                          const pDue = parseFloat(sch.principal_due) || 0;
                          const iDue = parseFloat(sch.interest_due) || 0;
                          const schTotalDue = pDue + iDue;
                          totalPrincipalDue += pDue;
                          totalInterestDue += iDue;
                          totalDueSum += schTotalDue;
                          totalPrincipalPaid += parseFloat(sch.principal_paid) || 0;
                          totalInterestPaid += parseFloat(sch.interest_paid) || 0;

                          runningBalance = Math.round((runningBalance - pDue) * 100) / 100;
                          const displayBalance = Math.max(0, runningBalance);

                          return (
                            <tr key={sch.id || sch.installment_number} className="hover:bg-neutral/5">
                              <td className="px-3.5 py-2 font-bold">{sch.installment_number}</td>
                              <td className="px-3.5 py-2">{formatCurrency(pDue)}</td>
                              <td className="px-3.5 py-2">{formatCurrency(iDue)}</td>
                              <td className="px-3.5 py-2 font-bold">{formatCurrency(schTotalDue)}</td>
                              <td className="px-3.5 py-2 text-tertiary font-bold">{formatCurrency(displayBalance)}</td>
                              <td className="px-3.5 py-2 text-primary">{formatCurrency(parseFloat(sch.principal_paid))}</td>
                              <td className="px-3.5 py-2 text-primary">{formatCurrency(parseFloat(sch.interest_paid))}</td>
                              <td className="px-3.5 py-2 font-sans">{sch.due_date ? formatSheetDate(sch.due_date) : '—'}</td>
                              <td className="px-3.5 py-2 font-sans text-center">
                                {sch.status === 'paid' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Paid</span>
                                ) : sch.status === 'partially_paid' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Partial</span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">Unpaid</span>
                                )}
                              </td>
                            </tr>
                          );
                        });

                        return (
                          <>
                            {rows}
                            <tr className="sticky bottom-0 z-10 font-bold border-t-2 border-primary/30 dark:border-secondary/30 bg-neutral-100 dark:bg-neutral-800 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                              <td className="px-3.5 py-2.5 font-sans bg-neutral-100 dark:bg-neutral-800">TOTAL</td>
                              <td className="px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-800">{formatCurrency(totalPrincipalDue)}</td>
                              <td className="px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-800">{formatCurrency(totalInterestDue)}</td>
                              <td className="px-3.5 py-2.5 text-primary dark:text-secondary bg-neutral-100 dark:bg-neutral-800">{formatCurrency(totalDueSum)}</td>
                              <td className="px-3.5 py-2.5 text-neutral-400 font-sans bg-neutral-100 dark:bg-neutral-800">—</td>
                              <td className="px-3.5 py-2.5 text-primary dark:text-secondary bg-neutral-100 dark:bg-neutral-800">{formatCurrency(totalPrincipalPaid)}</td>
                              <td className="px-3.5 py-2.5 text-primary dark:text-secondary bg-neutral-100 dark:bg-neutral-800">{formatCurrency(totalInterestPaid)}</td>
                              <td className="px-3.5 py-2.5 text-neutral-400 font-sans bg-neutral-100 dark:bg-neutral-800">—</td>
                              <td className="px-3.5 py-2.5 text-neutral-400 font-sans bg-neutral-100 dark:bg-neutral-800">—</td>
                            </tr>
                          </>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-900/40 text-center text-xs text-amber-800 dark:text-amber-300">
                Installment schedules will be generated upon loan disbursement.
              </div>
            )}

            {/* Co-Maker / Guarantor Option Box */}
            <div className="p-3 bg-neutral-50 dark:bg-surface-container rounded-2xl border border-outline-variant/60 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <label className="font-bold text-neutral-800 dark:text-neutral-200 block text-xs">
                    Guarantor / Co-Maker Signature Block
                  </label>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Toggle whether the co-maker signature line appears on the printed amortization schedule.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                  <input
                    type="checkbox"
                    checked={includeGuarantor}
                    onChange={(e) => setIncludeGuarantor(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-neutral-300 peer-focus:outline-none rounded-full peer dark:bg-neutral-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-neutral-600 peer-checked:bg-primary"></div>
                  <span className="ml-2 text-[11px] font-bold text-neutral-700 dark:text-neutral-300 w-14">
                    {includeGuarantor ? 'Visible' : 'Hidden'}
                  </span>
                </label>
              </div>

              {includeGuarantor && (
                <div className="space-y-1 pt-1 border-t border-outline-variant/30">
                  <label className="font-semibold text-neutral-600 dark:text-neutral-400 text-[11px]">
                    Guarantor / Co-Maker Name
                  </label>
                  <input
                    type="text"
                    value={coMakerName}
                    onChange={(e) => setCoMakerName(e.target.value)}
                    placeholder="e.g. Michelle Pable (or leave as Guarantor)"
                    className="w-full px-3.5 py-2 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary outline-none font-semibold text-on-surface dark:text-white"
                  />
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-outline-variant/30">
              <button
                type="button"
                onClick={closePrintModal}
                className="px-5 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => exportSingleLoanScheduleToExcel(printLoan)}
                className="px-5 py-2.5 border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 rounded-full text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Document</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: PRINT RECEIPT PREVIEW */}
      {isPrintModalOpen && printMode === 'receipt' && printLoan && printPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-lg shadow-2xl p-6 relative animate-modal-pop max-h-[90vh] overflow-y-auto font-sans">
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30 mb-4">
              <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
                <Printer className="w-5 h-5 text-primary" /> Official Payment Receipt
              </h3>
              <button
                onClick={closePrintModal}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Form */}
            <div className="space-y-4 text-xs">
              <div className="bg-neutral-50 dark:bg-neutral-900/40 p-4 rounded-2xl border border-outline-variant/60 space-y-3">
                <h5 className="font-bold text-on-surface dark:text-white text-xs">Receipt Statement Details</h5>
                <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-[10px]">
                  <p><strong>Receipt Number:</strong> OR-{new Date(printPayment.payment_date).getFullYear()}-{String(printPayment.id).padStart(6, '0')}</p>
                  <p><strong>Member Name:</strong> {formatBorrowerFullName(printLoan)}</p>
                  <p><strong>Loan Product:</strong> {printLoan.product_name}</p>
                  <p><strong>Booking Date:</strong> {new Date(printPayment.payment_date).toLocaleString()}</p>
                  <p><strong>Payment Method:</strong> {printPayment.payment_method}</p>
                  <p><strong>Ref / Trace ID:</strong> {printPayment.reference_no || 'N/A'}</p>
                  <p className="col-span-2 text-xs border-t border-outline-variant/20 pt-2 mt-1">
                    <strong className="text-primary dark:text-secondary">Total Amount Paid:</strong> <strong className="text-sm text-primary dark:text-secondary">{formatCurrency(parseFloat(printPayment.amount))}</strong>
                  </p>
                  <p className="col-span-2 text-[9px] text-neutral-500">
                    * Breakdown: Principal paid: {formatCurrency(parseFloat(printPayment.principal_paid || 0))} | Interest paid: {formatCurrency(parseFloat(printPayment.interest_paid || 0))}
                  </p>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-outline-variant/30">
                <button
                  type="button"
                  onClick={closePrintModal}
                  className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => downloadReceipt(printLoan, printPayment)}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> Download
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" /> Print Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PAYMENT TRANSACTION DETAILS */}
      {selectedPaymentForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-lg shadow-2xl p-6 relative animate-modal-pop max-h-[90vh] overflow-y-auto font-sans">
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-outline-variant/30 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-headline font-bold text-base sm:text-lg text-on-surface dark:text-white">
                    Payment Transaction
                  </h3>
                  <p className="text-xs text-neutral-500 font-mono">
                    {getCleanReceiptIdentifier(selectedPaymentForModal)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPaymentForModal(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Total Paid Hero Card */}
            <div className="bg-emerald-500/10 dark:bg-emerald-950/30 border border-emerald-500/20 rounded-2xl p-4 mb-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">Total Amount Remitted</span>
                <div className="font-mono text-2xl font-black text-emerald-800 dark:text-emerald-300 mt-0.5">
                  {formatCurrency(parseFloat(selectedPaymentForModal.amount || 0))}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-xs">
                POSTED
              </span>
            </div>

            {/* Details Grid */}
            <div className="space-y-3.5 text-xs">
              {/* Borrower & Loan Info Card */}
              <div className="bg-neutral-50 dark:bg-neutral-900/40 p-4 rounded-2xl border border-outline-variant/60 space-y-3">
                <h5 className="font-headline font-bold text-xs text-on-surface dark:text-white uppercase tracking-wider text-neutral-500">
                  Account & Contract
                </h5>
                <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Borrower Member</span>
                    <strong className="text-on-surface dark:text-white">
                      {selectedPaymentForModal.last_name}, {selectedPaymentForModal.first_name} {selectedPaymentForModal.middle_name || ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Member ID</span>
                    <span className="font-mono font-bold text-neutral-700 dark:text-neutral-300">
                      {selectedPaymentForModal.member_no || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">LAF Number</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {selectedPaymentForModal.laf_no || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Loan Product</span>
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                      {selectedPaymentForModal.product_name || 'Regular Loan'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Allocation Breakdown Card */}
              <div className="bg-neutral-50 dark:bg-neutral-900/40 p-4 rounded-2xl border border-outline-variant/60 space-y-2.5">
                <h5 className="font-headline font-bold text-xs text-on-surface dark:text-white uppercase tracking-wider text-neutral-500">
                  Payment Ledger Breakdown
                </h5>
                <div className="space-y-2 pt-1 font-mono">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-sans text-neutral-600 dark:text-neutral-400">Applied to Principal</span>
                    <strong className="text-neutral-800 dark:text-neutral-200">
                      {formatCurrency(parseFloat(selectedPaymentForModal.principal_paid || 0))}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-sans text-neutral-600 dark:text-neutral-400">Applied to Interest / Charges</span>
                    <strong className="text-neutral-800 dark:text-neutral-200">
                      {formatCurrency(parseFloat(selectedPaymentForModal.interest_paid || 0))}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center text-xs border-t border-outline-variant/30 pt-2 font-bold text-emerald-700 dark:text-emerald-400">
                    <span className="font-sans">Total Applied</span>
                    <span>{formatCurrency(parseFloat(selectedPaymentForModal.amount || 0))}</span>
                  </div>
                </div>
              </div>

              {/* Transaction Metadata Card */}
              <div className="bg-neutral-50 dark:bg-neutral-900/40 p-4 rounded-2xl border border-outline-variant/60 space-y-2.5">
                <h5 className="font-headline font-bold text-xs text-on-surface dark:text-white uppercase tracking-wider text-neutral-500">
                  Channel & Audit Information
                </h5>
                <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Payment Method</span>
                    <span className="font-semibold text-on-surface dark:text-white">
                      {formatDisplayPaymentMethod(selectedPaymentForModal.payment_method, selectedPaymentForModal.reference_no).label}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Reference No.</span>
                    <span className="font-mono text-neutral-700 dark:text-neutral-300">
                      {selectedPaymentForModal.reference_no || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Payment Date</span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {new Date(selectedPaymentForModal.payment_date).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-medium block">Timestamp</span>
                    <span className="font-mono text-[11px] text-neutral-500">
                      {new Date(selectedPaymentForModal.created_at || selectedPaymentForModal.payment_date).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="pt-5 flex items-center justify-between gap-3 border-t border-outline-variant/30 mt-5">
              <button
                type="button"
                onClick={() => setSelectedPaymentForModal(null)}
                className="px-5 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all cursor-pointer"
              >
                Close
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const pay = selectedPaymentForModal;
                    setSelectedPaymentForModal(null);
                    handleDownloadPaymentReceipt(pay);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral/5 text-on-surface dark:text-white transition-all cursor-pointer shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const pay = selectedPaymentForModal;
                    setSelectedPaymentForModal(null);
                    handleViewPaymentReceipt(pay);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>View Official Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: UNVERIFIED ACCOUNT NOTICE MODAL */}
      {isUnverifiedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto ring-8 ring-amber-500/5">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white">
                Account Profile Not Yet Verified
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-medium">
                Your account profile is currently unverified or pending review by Cooperative Management. You must complete your personal profile verification and receive Admin approval before applying for a credit line.
              </p>
            </div>

            <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 rounded-2xl text-xs text-left space-y-1.5 font-medium">
              <p className="font-bold flex items-center gap-1.5">
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                Required Actions:
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-neutral-700 dark:text-neutral-300 pl-1">
                <li>Complete all profile details (TIN, Member Title, Address, etc.)</li>
                <li>Submit your profile for verification on the Profile Page</li>
                <li>Wait for Cooperative Admin review (typically 24–48 hours)</li>
              </ul>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <Link
                href="/dashboard/profile"
                className="w-full sm:w-auto px-5 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold rounded-2xl text-xs shadow hover:opacity-90 transition-all text-center"
              >
                Go to Profile Verification
              </Link>
              <button
                type="button"
                onClick={() => setIsUnverifiedModalOpen(false)}
                className="w-full sm:w-auto px-5 py-2.5 border border-outline-variant/65 text-neutral-700 dark:text-neutral-300 font-bold rounded-2xl text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIDDEN PRINT-ONLY CONTAINER */}
      {printLoan && printMode && typeof document !== 'undefined' && createPortal(
        <div id="print-section" className="hidden print:block text-black bg-white font-sans" style={{ fontFamily: 'sans-serif', color: '#000000', backgroundColor: '#ffffff', boxSizing: 'border-box' }}>
          {printMode === 'voucher' ? (
            /* Print-only Check Voucher Sheet Matching UC-METC Standard Format */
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
                  <p style={{ fontSize: '18px', fontFamily: 'monospace', color: '#064e3b', fontWeight: '800', margin: '3px 0 0 0', letterSpacing: '0.03em' }}>CV #{cleanCvNumber(voucherNo)}</p>
                </div>
              </div>

              {/* Info Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2.2fr 1fr 0.8fr', gap: '16px', backgroundColor: '#ecfdf5', padding: '16px 22px', borderRadius: '14px', border: '1px solid #d1fae5' }}>
                <div>
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Voucher Date</span>
                  <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#1f2937', margin: '3px 0 0 0' }}>
                    {formatVoucherDateDisplay(voucherDate)}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Name</span>
                  <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#1f2937', margin: '3px 0 0 0', textTransform: 'uppercase' }}>
                    {payeeName || `${printLoan.first_name} ${printLoan.last_name}`}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Check No.</span>
                  <p style={{ fontSize: '16px', fontWeight: 'bold', color: '#064e3b', margin: '3px 0 0 0', fontFamily: 'monospace', letterSpacing: '0.02em' }}>
                    {checkNo || 'PENDING'}
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#059669', textTransform: 'uppercase', display: 'block', letterSpacing: '0.04em' }}>Bank</span>
                  <p style={{ fontSize: '16px', fontWeight: 'bold', color: '#1f2937', margin: '3px 0 0 0', textTransform: 'uppercase' }}>
                    {bankName || '—'}
                  </p>
                </div>
              </div>

              {/* Description */}
              <div style={{ backgroundColor: '#f9fafb', padding: '10px 16px', borderRadius: '10px', border: '1px solid #e5e7eb', fontSize: '11px' }}>
                <strong style={{ color: '#374151' }}>DESCRIPTION:</strong>{' '}
                <span style={{ color: '#1f2937', fontStyle: 'italic' }}>
                  {voucherDescription}
                </span>
              </div>

              {/* Transaction Details Table */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ border: '1px solid rgba(6, 78, 59, 0.2)', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#ffffff' }}>
                  <div style={{ backgroundColor: '#064e3b', color: '#ffffff', padding: '6px 14px', fontWeight: 'bold', fontSize: '10px', letterSpacing: '0.06em', textTransform: 'uppercase', textAlign: 'center' }}>
                    Transaction Details
                  </div>
                  <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '10px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#ecfdf5', color: '#064e3b', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid rgba(6, 78, 59, 0.15)' }}>
                        <th style={{ padding: '8px 12px', width: '36px', textAlign: 'center', borderRight: '1px solid rgba(6, 78, 59, 0.1)' }}>#</th>
                        <th style={{ padding: '8px 12px', borderRight: '1px solid rgba(6, 78, 59, 0.1)' }}>Book of Accounts</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right', width: '130px', borderRight: '1px solid rgba(6, 78, 59, 0.1)' }}>Debit (₱)</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right', width: '130px' }}>Credit (₱)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {voucherRows.length > 0 ? (
                        voucherRows.map((r, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid rgba(6, 78, 59, 0.08)', backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fcfdfd' }}>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'monospace', color: '#6b7280', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>
                              {idx + 1}
                            </td>
                            <td style={{ padding: '8px 12px', fontWeight: 'bold', color: '#1f2937', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>
                              {r.description || '—'}
                            </td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', color: '#111827', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>
                              {parseFloat(r.debit) > 0 ? parseFloat(r.debit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                            </td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#dc2626', fontWeight: 'bold' }}>
                              {parseFloat(r.credit) > 0 ? parseFloat(r.credit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr style={{ borderBottom: '1px solid rgba(6, 78, 59, 0.08)', backgroundColor: '#ffffff' }}>
                          <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'monospace', color: '#6b7280', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>1</td>
                          <td style={{ padding: '8px 12px', fontWeight: 'bold', color: '#1f2937', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>Accounts Payable</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', color: '#111827', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>—</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#9ca3af' }}>—</td>
                        </tr>
                      )}
                      {/* Total row */}
                      <tr style={{ backgroundColor: '#f9fafb', fontWeight: 'bold', fontSize: '10px', borderTop: '1px solid rgba(6, 78, 59, 0.15)' }}>
                        <td colSpan={2} style={{ padding: '8px 12px', textAlign: 'right', color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>
                          Total:
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#111827', borderRight: '1px solid rgba(6, 78, 59, 0.08)' }}>
                          ₱{voucherDebitTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#dc2626' }}>
                          ₱{voucherCreditTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                      {formatDisbursedInWords(voucherDisbursedAmount)}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span style={{ fontSize: '15px', fontFamily: 'monospace', fontWeight: '800', color: '#064e3b' }}>
                      ₱{voucherDisbursedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Signature Block matching physical document */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingTop: '20px', fontSize: '9px' }}>
                {/* Row 1: Prepared By, Checked By, Approved By */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '28px' }}>
                  <div>
                    <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                      PREPARED BY:
                    </span>
                    <div style={{ height: '22px' }}></div>
                    <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em' }}>
                      {formatSignatoryFullName(preparedBy, 'prepared')}
                    </p>
                    <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                  </div>

                  <div>
                    <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                      CHECKED BY:
                    </span>
                    <div style={{ height: '22px' }}></div>
                    <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em' }}>
                      {formatSignatoryFullName(checkedBy, 'checked')}
                    </p>
                    <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                  </div>

                  <div>
                    <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                      APPROVED BY:
                    </span>
                    <div style={{ height: '22px' }}></div>
                    <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '10.5px', letterSpacing: '0.02em' }}>
                      {formatSignatoryFullName(approvedBy, 'approved')}
                    </p>
                    <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                  </div>
                </div>

                {/* Row 2: Received By, Date */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '28px' }}>
                  <div>
                    <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                      RECEIVED BY:
                    </span>
                    <div style={{ height: '26px' }}></div>
                    <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                    <span style={{ fontSize: '7.5px', color: '#6b7280', display: 'block', marginTop: '3px' }}>
                      Signature over Printed Name
                    </span>
                  </div>

                  <div>
                    <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#4b5563', fontSize: '8.5px', display: 'block', letterSpacing: '0.04em' }}>
                      DATE:
                    </span>
                    <div style={{ height: '26px' }}></div>
                    <div style={{ borderBottom: '1.5px solid #111827' }}></div>
                  </div>

                  <div></div>
                </div>
              </div>

              {/* Print Footer */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderTop: '1px solid #e5e7eb', paddingTop: '10px', fontSize: '8px', color: '#9ca3af' }}>
                <div>
                  <div>Generated via UC-METC MPC Portal</div>
                  <div style={{ marginTop: '2px' }}>KADT Solutions</div>
                </div>
                <span>Printed on: {printedDate || new Date().toLocaleString()}</span>
              </div>
            </div>
          ) : printMode === 'schedule' ? (
            /* Print-only Amortization Table Sheet */
            <div className="w-full mx-auto" style={{ display: 'flex', flexDirection: 'column', gap: '24px', boxSizing: 'border-box', padding: '24px 32px' }}>
              {/* Brand Header */}
              <div className="border-b-2 border-emerald-800 pb-4" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #064e3b', paddingBottom: '16px', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                  <img src="/Coop.jpeg" alt="UC-METC Multipurpose Cooperative Logo" style={{ height: '42px', width: '42px', borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                  <div>
                    <h2 style={{ fontSize: '14px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#064e3b', margin: 0 }}>University of Cebu METC-MPC</h2>
                    <p style={{ fontSize: '9px', color: '#6b7280', fontWeight: '600', margin: '2px 0 0 0' }}>Loans, Savings, and Investment Portal</p>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <h1 style={{ fontSize: '13px', fontWeight: '800', color: '#064e3b', textTransform: 'uppercase', margin: 0, whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>Amortization Schedule</h1>
                </div>
              </div>

              {/* Modern Parameter Cards */}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', backgroundColor: '#ecfdf5', padding: '16px', borderRadius: '16px', border: '1px solid #d1fae5', fontSize: '10px' }}>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#6b7280', textTransform: 'uppercase', display: 'block' }}>Borrower Member</span>
                  <p style={{ fontWeight: 'bold', color: '#1f2937', margin: '2px 0 0 0' }}>{formatBorrowerFullName(printLoan)}</p>
                  <p style={{ fontSize: '9px', color: '#6b7280', fontFamily: 'monospace', margin: '2px 0 0 0' }}>Member ID: {printLoan.member_no || (printLoan.member_id ? `#${String(printLoan.member_id).slice(0, 8)}` : 'N/A')}</p>
                </div>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#6b7280', textTransform: 'uppercase', display: 'block' }}>Loan Product</span>
                  <p style={{ fontWeight: 'bold', color: '#064e3b', margin: '2px 0 0 0' }}>
                    {(printLoan.product_name || 'Regular - Salary Loan').replace(/^Regular Loan\s*-\s*/i, 'Regular - ')}
                  </p>
                  <p style={{ fontSize: '9px', color: '#6b7280', textTransform: 'capitalize', margin: '2px 0 0 0' }}>{printLoan.amortization_type === 'flat_rate' ? 'Straight' : 'Diminishing Balance'}</p>
                </div>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#6b7280', textTransform: 'uppercase', display: 'block' }}>Principal Amount</span>
                  <p style={{ fontWeight: 'bold', color: '#1f2937', margin: '2px 0 0 0' }}>{formatCurrency(parseFloat(printLoan.principal_amount))}</p>
                  <p style={{ fontSize: '9px', color: '#6b7280', margin: '2px 0 0 0' }}>Interest: {parseFloat(printLoan.interest_rate) <= 0.05 ? `${(parseFloat(printLoan.interest_rate) * 100).toFixed(1)}% / mo` : `${(parseFloat(printLoan.interest_rate) * 100).toFixed(1)}% p.a.`}</p>
                </div>
                <div style={{ textAlign: 'right', flex: 1.2 }}>
                  <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#6b7280', textTransform: 'uppercase', display: 'block' }}>Monthly Payment Due</span>
                  <p style={{ fontSize: '11px', fontWeight: '800', color: '#064e3b', margin: '2px 0 0 0', whiteSpace: 'nowrap' }}>
                    {(() => {
                      if (!printLoan.schedule || printLoan.schedule.length === 0) {
                        return formatCurrency(0);
                      }
                      const firstSch = printLoan.schedule[0];
                      const lastSch = printLoan.schedule[printLoan.schedule.length - 1];
                      const firstTotal = (parseFloat(firstSch.principal_due) || 0) + (parseFloat(firstSch.interest_due) || 0);
                      const lastTotal = (parseFloat(lastSch.principal_due) || 0) + (parseFloat(lastSch.interest_due) || 0);

                      if (Math.abs(firstTotal - lastTotal) < 0.01) {
                        return formatCurrency(firstTotal);
                      }
                      return `${formatCurrency(firstTotal)} - ${formatCurrency(lastTotal)}`;
                    })()}
                  </p>
                  <p style={{ fontSize: '9px', color: '#6b7280', margin: '2px 0 0 0' }}>Term: {printLoan.term_months} Months</p>
                </div>
              </div>

              {/* Installments Table */}
              <div style={{ border: '1px solid rgba(6, 78, 59, 0.1)', borderRadius: '16px', overflow: 'hidden', backgroundColor: '#ffffff' }}>
                <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '10px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#064e3b', color: '#ffffff', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      <th style={{ padding: '8px 12px', borderRight: '1px solid rgba(4, 120, 87, 0.2)' }}>Month</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid rgba(4, 120, 87, 0.2)' }}>Principal Due (₱)</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid rgba(4, 120, 87, 0.2)' }}>Interest Due (₱)</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid rgba(4, 120, 87, 0.2)' }}>Total Due (₱)</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid rgba(4, 120, 87, 0.2)' }}>Balance (₱)</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid rgba(4, 120, 87, 0.2)' }}>Repayment Date</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', width: '96px' }}>Initial</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontFamily: 'monospace', fontSize: '9px' }}>
                    {(() => {
                      let printBalance = parseFloat(printLoan.principal_amount);
                      let totalPrincipalDue = 0;
                      let totalInterestDue = 0;
                      let totalDueSum = 0;
                      const rows = printLoan.schedule?.map((sch: any) => {
                        const pDue = parseFloat(sch.principal_due) || 0;
                        const iDue = parseFloat(sch.interest_due) || 0;
                        const schTotal = pDue + iDue;
                        totalPrincipalDue += pDue;
                        totalInterestDue += iDue;
                        totalDueSum += schTotal;
                        printBalance = Math.max(0, Math.round((printBalance - pDue) * 100) / 100);
                        return (
                          <tr key={sch.id} style={{ borderBottom: '1px solid rgba(6, 78, 59, 0.05)' }}>
                            <td style={{ padding: '6px 12px', borderRight: '1px solid rgba(6, 78, 59, 0.05)', fontFamily: 'sans-serif', color: '#4b5563', fontWeight: 'bold' }}>{sch.installment_number}</td>
                            <td style={{ padding: '6px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.05)', color: '#1f2937' }}>
                              {pDue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '6px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.05)', color: '#1f2937' }}>
                              {iDue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 'bold', color: '#064e3b', borderRight: '1px solid rgba(6, 78, 59, 0.05)' }}>
                              {schTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '6px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.05)', color: '#1f2937', fontWeight: 'bold' }}>
                              {printBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '6px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.05)', fontFamily: 'sans-serif', color: '#4b5563' }}>
                              {new Date(sch.due_date).toLocaleDateString()}
                            </td>
                            <td style={{ padding: '6px 12px', textAlign: 'center', color: '#d1d5db', fontFamily: 'sans-serif' }}>______</td>
                          </tr>
                        );
                      });

                      return (
                        <>
                          {rows}
                          <tr key="amortization-total-row" style={{ backgroundColor: '#ecfdf5', borderTop: '2px solid #064e3b', fontWeight: 'bold', color: '#064e3b', fontSize: '9px' }}>
                            <td style={{ padding: '7px 12px', borderRight: '1px solid rgba(6, 78, 59, 0.1)', fontFamily: 'sans-serif', letterSpacing: '0.05em' }}>TOTAL</td>
                            <td style={{ padding: '7px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.1)' }}>
                              {totalPrincipalDue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '7px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.1)' }}>
                              {totalInterestDue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '7px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.1)', color: '#047857' }}>
                              {totalDueSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '7px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.1)', color: '#9ca3af', fontFamily: 'sans-serif' }}>—</td>
                            <td style={{ padding: '7px 12px', textAlign: 'right', borderRight: '1px solid rgba(6, 78, 59, 0.1)', color: '#9ca3af', fontFamily: 'sans-serif' }}>—</td>
                            <td style={{ padding: '7px 12px', textAlign: 'center', color: '#9ca3af', fontFamily: 'sans-serif' }}>—</td>
                          </tr>
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>

              {/* Declaration of Agreement */}
              <div style={{ backgroundColor: '#f9fafb', padding: '16px', borderRadius: '16px', border: '1px solid #f3f4f6', fontSize: '10px', lineHeight: '1.625', color: '#4b5563' }}>
                <p style={{ margin: 0 }}><strong>DECLARATION OF AGREEMENT:</strong> I hereby acknowledge receipt of the loan principal proceeds and certify that I have read, understood, and agreed to follow the amortization schedule outlined above. I promise to pay the installments on or before their respective due dates.</p>
              </div>

              {/* Signatures */}
              <div style={{ display: 'flex', justifyContent: includeGuarantor ? 'space-between' : 'flex-start', alignItems: 'flex-end', gap: '24px', paddingTop: '20px', fontSize: '9px', textAlign: 'center', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                <div style={{ flex: includeGuarantor ? 1 : '0 0 45%', maxWidth: includeGuarantor ? 'none' : '320px', backgroundColor: 'rgba(249, 250, 251, 0.4)', padding: '12px', borderRadius: '12px', border: '1px solid #f3f4f6' }}>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#1f2937', margin: 0 }}>{formatBorrowerFullName(printLoan)}</p>
                  <div style={{ height: '1px', backgroundColor: '#e5e7eb', margin: '8px 0' }}></div>
                  <p style={{ color: '#6b7280', fontWeight: '600', textTransform: 'uppercase', margin: 0 }}>Signature of Borrower</p>
                </div>
                <div style={{ width: includeGuarantor ? '160px' : '200px', flexShrink: 0, backgroundColor: 'rgba(249, 250, 251, 0.4)', padding: '12px', borderRadius: '12px', border: '1px solid #f3f4f6' }}>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#1f2937', margin: 0, minHeight: '14px' }}>&nbsp;</p>
                  <div style={{ height: '1px', backgroundColor: '#e5e7eb', margin: '8px 0' }}></div>
                  <p style={{ color: '#6b7280', fontWeight: '600', textTransform: 'uppercase', margin: 0 }}>Date Received</p>
                </div>
                {includeGuarantor && (
                  <div style={{ flex: 1, backgroundColor: 'rgba(249, 250, 251, 0.4)', padding: '12px', borderRadius: '12px', border: '1px solid #f3f4f6' }}>
                    <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#1f2937', margin: 0 }}>{coMakerName || 'N/A (Guarantor)'}</p>
                    <div style={{ height: '1px', backgroundColor: '#e5e7eb', margin: '8px 0' }}></div>
                    <p style={{ color: '#6b7280', fontWeight: '600', textTransform: 'uppercase', margin: 0 }}>Signature of Co-Maker</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Print-only Official Receipt Sheet */
            <div className="w-full mx-auto" style={{ display: 'flex', flexDirection: 'column', gap: '24px', boxSizing: 'border-box', padding: '24px 32px' }}>
              {/* Brand Header */}
              {/* Brand Header */}
              <div className="border-b-2 border-emerald-800 pb-3.5" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2.5px solid #064e3b', paddingBottom: '14px', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
                  <img src="/Coop.jpeg" alt="UC-METC Multipurpose Cooperative Logo" style={{ height: '48px', width: '48px', borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                  <div>
                    <h2 style={{ fontSize: '15px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.03em', color: '#064e3b', margin: 0 }}>University of Cebu - METC MPC</h2>
                    <p style={{ fontSize: '10px', color: '#374151', fontWeight: '600', margin: '2px 0 0 0' }}>Multipurpose Cooperative • Alumnos, Mambaling, Cebu City</p>
                    <p style={{ fontSize: '8.5px', color: '#6b7280', margin: '2px 0 0 0' }}>CDA Reg. No. 9520-07000123 | CIN: 0102070123</p>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <h1 style={{ fontSize: '13px', fontWeight: '800', color: '#064e3b', textTransform: 'uppercase', margin: 0, whiteSpace: 'nowrap', letterSpacing: '0.03em' }}>Official Payment Receipt</h1>
                  <p style={{ fontSize: '15px', fontFamily: 'monospace', color: '#111827', fontWeight: '800', margin: '2px 0 0 0' }}>
                    OR-{new Date(printPayment.payment_date).getFullYear()}-{String(printPayment.receipt_no || printPayment.reference_no || printPayment.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}
                  </p>
                  <p style={{ fontSize: '9px', color: '#6b7280', margin: '2px 0 0 0' }}>
                    {new Date(printPayment.payment_date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })} • {new Date(printPayment.payment_date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>

              {/* Modern Info Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1.1fr 1fr', gap: '14px', backgroundColor: '#ecfdf5', padding: '14px 18px', borderRadius: '12px', border: '1px solid #a7f3d0', fontSize: '10px' }}>
                <div>
                  <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#047857', textTransform: 'uppercase', display: 'block', letterSpacing: '0.03em' }}>Received From (Borrower)</span>
                  <p style={{ fontSize: '13px', fontWeight: 'bold', color: '#111827', margin: '2px 0 0 0' }}>{formatBorrowerFullName(printLoan)}</p>
                  <p style={{ fontSize: '9px', color: '#4b5563', fontFamily: 'monospace', margin: '2px 0 0 0' }}>Member ID: {printLoan.member_no || `#${printLoan.member_id || printLoan.borrower_id}`}</p>
                </div>
                <div>
                  <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#047857', textTransform: 'uppercase', display: 'block', letterSpacing: '0.03em' }}>Loan Reference</span>
                  <p style={{ fontSize: '12px', fontWeight: 'bold', color: '#111827', margin: '2px 0 0 0' }}>
                    {printLoan.laf_no ? `LAF #${printLoan.laf_no}` : (printLoan.product_name || 'Regular - Salary Loan').replace(/^Regular Loan\s*-\s*/i, 'Regular - ')}
                  </p>
                  <p style={{ fontSize: '9px', color: '#059669', fontWeight: 'bold', margin: '2px 0 0 0' }}>Status: Posted to Ledger</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#047857', textTransform: 'uppercase', display: 'block', letterSpacing: '0.03em' }}>Payment Channel</span>
                  <p style={{ fontSize: '12px', fontWeight: 'bold', color: '#111827', margin: '2px 0 0 0' }}>{printPayment.payment_method || 'Salary Deduction'}</p>
                  <p style={{ fontSize: '9px', color: '#6b7280', margin: '2px 0 0 0' }}>Ref: {printPayment.reference_no || 'SD'}</p>
                </div>
              </div>

              {/* Receipt Summary Table */}
              <div style={{ border: '1px solid rgba(6, 78, 59, 0.18)', borderRadius: '12px', overflow: 'hidden', backgroundColor: '#ffffff' }}>
                <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '10px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#064e3b', color: '#ffffff', fontWeight: 'bold', fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      <th style={{ padding: '9px 14px' }}>Payment Allocation Details</th>
                      <th style={{ padding: '9px 14px', textAlign: 'right', width: '192px', borderLeft: '1px solid rgba(4, 120, 87, 0.2)' }}>Amount Received (₱)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ fontWeight: 'bold', color: '#111827', display: 'block', fontSize: '11px' }}>Applied to Loan Principal</span>
                        <p style={{ fontSize: '9px', color: '#6b7280', margin: '2px 0 0 0' }}>Principal recovery allocated for Contract {printLoan.laf_no ? `LAF #${printLoan.laf_no}` : `#${printLoan.id}`} ({printLoan.product_name || 'Loan'})</p>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', color: '#111827', borderLeft: '1px solid #e5e7eb' }}>
                        {parseFloat(printPayment.principal_paid || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ fontWeight: 'bold', color: '#111827', display: 'block', fontSize: '11px' }}>Applied to Loan Interest</span>
                        <p style={{ fontSize: '9px', color: '#6b7280', margin: '2px 0 0 0' }}>Interest earned / collected on active balance</p>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', color: '#111827', borderLeft: '1px solid #e5e7eb' }}>
                        {parseFloat(printPayment.interest_paid || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                    <tr style={{ backgroundColor: '#ecfdf5', fontWeight: 'bold', fontSize: '10.5px', borderTop: '1.5px solid #064e3b' }}>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#064e3b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>TOTAL PAID AMOUNT</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', color: '#064e3b', borderLeft: '1px solid rgba(6, 78, 59, 0.1)', fontSize: '13px' }}>
                        ₱{parseFloat(printPayment.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Amount in Words Banner */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f0fdf4', padding: '12px 18px', borderRadius: '10px', border: '1px solid #bbf7d0', gap: '16px' }}>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '2px' }}>
                    Amount Received in Words:
                  </span>
                  <p style={{ fontSize: '11px', fontWeight: 'bold', color: '#111827', margin: 0, textTransform: 'uppercase', letterSpacing: '0.02em', lineHeight: 1.4 }}>
                    {formatDisbursedInWords(parseFloat(printPayment.amount || 0))}
                  </p>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <span style={{ fontSize: '17px', fontFamily: 'monospace', fontWeight: '800', color: '#064e3b' }}>
                    ₱{parseFloat(printPayment.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Declaration Note */}
              <div style={{ backgroundColor: '#f9fafb', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '9px', lineHeight: '1.5', color: '#4b5563' }}>
                <strong style={{ color: '#1f2937' }}>RECEIPT STATUS:</strong> This is an official system-generated billing receipt acknowledging the payment booking of the specified amount under credit contract {printLoan.laf_no ? `LAF #${printLoan.laf_no}` : `#${printLoan.id}`}. The borrower&apos;s outstanding amortization ledger has been credited accordingly.
              </div>

              {/* Signatures */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '24px', paddingTop: '16px', fontSize: '9.5px', textAlign: 'center' }}>
                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#374151', fontSize: '9px', display: 'block', letterSpacing: '0.04em' }}>
                    RECEIVED / POSTED BY:
                  </span>
                  <div style={{ height: '28px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '11.5px', letterSpacing: '0.02em' }}>
                    {releasedBy || 'Authorized Co-op Staff'}
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827', margin: '0 8px 4px 8px' }}></div>
                  <span style={{ fontSize: '8.5px', color: '#6b7280', textTransform: 'uppercase' }}>Cashier / Posting Clerk</span>
                </div>

                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#374151', fontSize: '9px', display: 'block', letterSpacing: '0.04em' }}>
                    VERIFIED & CHECKED BY:
                  </span>
                  <div style={{ height: '28px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#111827', margin: '0 0 4px 0', fontSize: '11.5px', letterSpacing: '0.02em' }}>
                    Accounting Officer
                  </p>
                  <div style={{ borderBottom: '1.5px solid #111827', margin: '0 8px 4px 8px' }}></div>
                  <span style={{ fontSize: '8.5px', color: '#6b7280', textTransform: 'uppercase' }}>Bookkeeper / Manager</span>
                </div>

                <div>
                  <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#374151', fontSize: '9px', display: 'block', letterSpacing: '0.04em' }}>
                    ACKNOWLEDGED BY:
                  </span>
                  <div style={{ height: '28px' }}></div>
                  <p style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#064e3b', margin: '0 0 4px 0', fontSize: '11.5px', letterSpacing: '0.02em' }}>
                    {formatBorrowerFullName(printLoan)}
                  </p>
                  <div style={{ borderBottom: '1.5px solid #064e3b', margin: '0 8px 4px 8px' }}></div>
                  <span style={{ fontSize: '8.5px', color: '#047857', textTransform: 'uppercase' }}>Borrower / Payor</span>
                </div>
              </div>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* DYNAMIC STYLE INJECTION FOR CLEAN PRINTING */}
      <style dangerouslySetInnerHTML={{
        __html: `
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
          /* Hide everything in body EXCEPT the print section portal */
          body > *:not(#print-section):not(#purchase-cv-print-section):not(#cv-breakdown-print-section):not(#loan-printable-cv-sheet):not(#coop-printable-lf-sheet):not(#stl-printable-lf-sheet):not(#unified-cv-lf-print-section) {
            display: none !important;
          }
          /* Show and size the print section */
          #print-section, #purchase-cv-print-section, #cv-breakdown-print-section, #loan-printable-cv-sheet {
            display: block !important;
            width: 100% !important;
            height: auto !important;
            background: white !important;
            color: black !important;
            margin: 0 !important;
            padding: 0 !important;
            box-sizing: border-box !important;
          }
          #coop-printable-lf-sheet, #stl-printable-lf-sheet, #unified-cv-lf-print-section {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            background: white !important;
            color: black !important;
            box-sizing: border-box !important;
            padding: 14mm 24mm 20mm 24mm !important;
            margin: 0 auto !important;
          }
        }
      `}} />
      {/* UNIFIED DIALOGUE / CONFIRM MODAL */}
      {dialogConfig.isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop"
          onClick={() => setDialogConfig((prev) => ({ ...prev, isOpen: false }))}
        >
          <div
            className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-sm shadow-2xl p-6 relative animate-modal-pop text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDialogConfig((prev) => ({ ...prev, isOpen: false }))}
              className="absolute right-4 top-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
            {/* Header Icon */}
            <div className="mx-auto w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold">
              {dialogConfig.type === 'success' && (
                <div className="bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 p-3 rounded-full">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
              )}
              {dialogConfig.type === 'error' && (
                <div className="bg-tertiary/10 text-tertiary p-3 rounded-full">
                  <AlertTriangle className="w-6 h-6" />
                </div>
              )}
              {dialogConfig.type === 'confirm' && (
                <div className="bg-primary/10 text-primary p-3 rounded-full">
                  <Info className="w-6 h-6" />
                </div>
              )}
              {dialogConfig.type === 'danger' && (
                <div className="bg-tertiary/10 text-tertiary p-3 rounded-full">
                  <AlertTriangle className="w-6 h-6" />
                </div>
              )}
            </div>

            {/* Title & Message */}
            <div className="space-y-1.5">
              <h3 className="font-headline font-bold text-base text-on-surface dark:text-white capitalize">
                {dialogConfig.title}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed px-2">
                {dialogConfig.message}
              </p>
            </div>

            {/* Actions Grid */}
            <div className="flex gap-3 pt-2">
              {dialogConfig.cancelText && (
                <button
                  type="button"
                  onClick={() => setDialogConfig((prev) => ({ ...prev, isOpen: false }))}
                  className="flex-1 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95 cursor-pointer"
                >
                  {dialogConfig.cancelText}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDialogConfig((prev) => ({ ...prev, isOpen: false }));
                  dialogConfig.onConfirm();
                }}
                className={`flex-1 py-2.5 text-white dark:text-neutral-950 font-bold rounded-full text-xs hover:shadow-lg transition-all active:scale-95 cursor-pointer ${dialogConfig.type === 'danger'
                  ? 'bg-tertiary'
                  : 'bg-primary dark:bg-secondary'
                  }`}
              >
                {dialogConfig.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function LoansPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={5} cols={6} />}>
      <LoansPageContent />
    </Suspense>
  );
}
