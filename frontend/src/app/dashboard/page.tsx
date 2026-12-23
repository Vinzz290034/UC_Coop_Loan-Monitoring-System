'use client';

import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import axios from 'axios';
import { Skeleton, SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';
import KpiCard from '@/components/charts/KpiCard';
import ChartContainer from '@/components/charts/ChartContainer';
import LoanStatusChart from '@/components/charts/LoanStatusChart';
import MonthlyTrendsChart from '@/components/charts/MonthlyTrendsChart';
import MemberGrowthChart from '@/components/charts/MemberGrowthChart';
import RepaymentChart from '@/components/charts/RepaymentChart';
import FinancialSummaryChart from '@/components/charts/FinancialSummaryChart';
import SearchInput from '@/components/SearchInput';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  AlertTriangle,
  Coins,
  ShieldCheck,
  Building,
  PiggyBank,
  CheckCircle2,
  Percent,
  Users,
  UserCheck,
  UserX,
  Banknote,
  FileCheck,
  PlusCircle,
  CalendarCheck,
  User as UserIcon,
  RefreshCw,
  WalletCards,
  Lock,
  Info,
  Target,
  Award,
  Sparkles,
  PhoneCall,
  Mail,
  CalendarDays,
  ChevronDown,
  Check,
  X,
  ArrowRight,
  Pencil,
  Eye,
  Loader2,
  FileSpreadsheet,
  FileUp,
  LogOut,
  Maximize2,
  Download,
  ArrowUpDown,
  FileText,
  Megaphone,
  Search,
  ShoppingBag,
  Inbox,
  Filter,
  ChevronRight,
  Calculator,
} from 'lucide-react';
import ProfileCompletionModal from '@/components/onboarding/ProfileCompletionModal';
import IncompleteProfileBanner from '@/components/onboarding/IncompleteProfileBanner';
import PendingPlacementsSection from '@/components/accounting/PendingPlacementsSection';
import { useRouter } from 'next/navigation';

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          Pending Review
        </span>
      );
    case 'approved':
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {status === 'approved' ? 'Approved' : 'Active'}
        </span>
      );
    case 'disapproved':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
          <X className="w-3.5 h-3.5" />
          Disapproved
        </span>
      );
    case 'withdrawn':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Withdrawn
        </span>
      );
    case 'dormant':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/25 whitespace-nowrap">
          <Clock className="w-3 h-3" />
          Dormant
        </span>
      );
    case 'suspended':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-tertiary/10 text-tertiary whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Suspended
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-neutral/15 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
          <X className="w-3 h-3" />
          Inactive
        </span>
      );
  }
};

function AnimatedSortDropdown({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const currentLabel = options.find((o) => o.value === value)?.label || 'Default View';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 text-xs font-bold text-on-surface dark:text-white cursor-pointer focus:outline-none"
      >
        <span>{currentLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-primary dark:text-secondary transition-transform duration-200 ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      <div
        className={`absolute left-0 mt-2.5 w-56 z-40 rounded-2xl border border-outline-variant/60 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden origin-top transition-all duration-200 ease-out max-h-72 overflow-y-auto ${
          open
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 scale-95 -translate-y-1.5 pointer-events-none'
        }`}
      >
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                selected
                  ? 'bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary'
                  : 'text-on-surface dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <span>{opt.label}</span>
              {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const getLoanStatusBadge = (status: string) => {
  switch (status) {
    case 'disbursed':
    case 'active':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3 h-3" />
          Active / Disbursed
        </span>
      );
    case 'pending_approval':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          <Clock className="w-3 h-3" />
          Pending Approval
        </span>
      );
    case 'fully_paid':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-primary/10 text-primary dark:text-secondary border border-primary/20">
          <CheckCircle2 className="w-3 h-3" />
          Fully Paid
        </span>
      );
    case 'defaulted':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
          <AlertTriangle className="w-3 h-3" />
          Defaulted
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400">
          No Active Loan
        </span>
      );
  }
};

const LOAN_CATEGORIES = {
  REGULAR: 'Regular Loan',
  STL: 'Short Term Loan or STL',
  SPECIAL: 'Special Loan',
  PRODUCT: 'Product Loan',
};

const getProductCategory = (productName: string, explicitCategory?: string) => {
  if (explicitCategory && Object.values(LOAN_CATEGORIES).includes(explicitCategory)) {
    return explicitCategory;
  }
  if (!productName) return LOAN_CATEGORIES.REGULAR;
  const name = productName.toLowerCase();
  if (name.includes('calamity') || name.includes('special loan') || name.includes('mortuary') || name.includes('columbary')) {
    return LOAN_CATEGORIES.SPECIAL;
  }
  if (
    name.includes('short term') ||
    name.includes('stl') ||
    name.includes('utility') ||
    name.includes('emergency') ||
    name.includes('express') ||
    name.includes('special occasion')
  ) {
    return LOAN_CATEGORIES.STL;
  }
  if (name.includes('product loan')) {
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

interface DropdownOption {
  value: string;
  label: string;
}

function AnimatedSelect({
  value,
  onChange,
  options,
  placeholder = 'Select option'
}: {
  value: string;
  onChange: (val: string) => void;
  options: DropdownOption[];
  placeholder?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 rounded-2xl border border-outline-variant/65 bg-white dark:bg-surface-container-high text-on-surface dark:text-white font-bold text-sm flex items-center justify-between shadow-xs hover:border-primary/60 dark:hover:border-secondary/60 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
      >
        <span>{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown className={`w-4 h-4 text-neutral-500 transition-transform duration-250 ${isOpen ? 'rotate-180 text-primary dark:text-secondary' : ''}`} />
      </button>

      {isOpen && (
        <>
          {/* Backdrop blur/overlay to dismiss on outside click */}
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />

          {/* Animated Options Menu */}
          <div className="absolute top-full left-0 right-0 mt-1.5 z-50 p-1.5 bg-white dark:bg-surface-container-high border border-outline-variant/60 rounded-2xl shadow-xl space-y-1 animate-dropdown-pop max-h-56 overflow-y-auto">
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold text-left flex items-center justify-between transition-all cursor-pointer ${isSelected
                    ? 'bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary font-extrabold'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                >
                  <span>{option.label}</span>
                  {isSelected && <Check className="w-4 h-4 text-primary dark:text-secondary" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function OverviewPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const isVerified = user?.role === 'admin' || user?.role === 'staff' || user?.profile?.status === 'approved' || user?.profile?.status === 'active' || user?.profile?.is_verified === true;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [isCalamityDeclared, setIsCalamityDeclared] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [tomorrowStr, setTomorrowStr] = useState('');
  useEffect(() => {
    setTomorrowStr(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  }, []);

  // Member-specific data
  const [memberMetrics, setMemberMetrics] = useState<any>(null);
  const [isReturning, setIsReturning] = useState<boolean>(true);

  useEffect(() => {
    const userId = user?.id || user?.profile?.id;
    const loginCount = memberMetrics?.login_count ?? user?.login_count;

    if (typeof loginCount === 'number') {
      if (loginCount > 1) {
        setIsReturning(true);
        if (userId) localStorage.setItem(`coop_visited_${userId}`, 'true');
        return;
      } else if (loginCount === 1) {
        if (userId && localStorage.getItem(`coop_visited_${userId}`) === 'true') {
          setIsReturning(true);
        } else {
          setIsReturning(false);
          if (userId) {
            setTimeout(() => {
              localStorage.setItem(`coop_visited_${userId}`, 'true');
            }, 2000);
          }
        }
        return;
      }
    }

    if (userId && localStorage.getItem(`coop_visited_${userId}`) === 'true') {
      setIsReturning(true);
    }
  }, [user?.id, user?.profile?.id, user?.login_count, memberMetrics?.login_count]);

  // Admin/Manager analytics data
  const [dashboardSummary, setDashboardSummary] = useState<any>(null);
  const [loanTrends, setLoanTrends] = useState<any[]>([]);
  const [repaymentTrends, setRepaymentTrends] = useState<any[]>([]);
  const [memberGrowth, setMemberGrowth] = useState<any[]>([]);
  const [loanDistribution, setLoanDistribution] = useState<any[]>([]);
  const [financialSummary, setFinancialSummary] = useState<any[]>([]);
  const [adminMembersList, setAdminMembersList] = useState<any[]>([]);

  // Inline financial overview editing state
  const [editingCell, setEditingCell] = useState<{ memberId: number; field: string } | null>(null);
  const [inlineData, setInlineData] = useState<any>({});
  const [inlineSaving, setInlineSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSaveInlineFinancial = async (memberId: number, field: string) => {
    try {
      setInlineSaving(true);
      setInlineError(null);

      if (field === 'status') {
        await api.patch(`/members/${memberId}/status`, {
          status: inlineData.status,
          remarks: 'Updated status via financial overview table',
        });
        setAdminMembersList((prev) =>
          prev.map((m) => (m.id === memberId ? { ...m, status: inlineData.status } : m))
        );
      } else if (field === 'share_capital_balance') {
        const numAmount = parseFloat(inlineData.share_capital_balance);
        if (isNaN(numAmount) || numAmount < 0) {
          setInlineError('Please enter a valid balance amount.');
          setInlineSaving(false);
          return;
        }

        const targetMember = adminMembersList.find((m) => m.id === memberId);
        const currentBal = parseFloat(targetMember?.share_capital_balance || 0);
        const diff = numAmount - currentBal;

        if (Math.abs(diff) > 0.01) {
          await api.post('/accounts/share-capital', {
            member_id: memberId,
            transaction_type: diff >= 0 ? 'credit' : 'debit',
            amount: Math.abs(diff),
            remarks: 'Adjusted balance via Financial Overview table inline edit',
          });
        }

        setAdminMembersList((prev) =>
          prev.map((m) => (m.id === memberId ? { ...m, share_capital_balance: numAmount } : m))
        );
      }

      setEditingCell(null);
      setToastMessage('Member financial overview updated successfully!');
      setTimeout(() => setToastMessage(null), 3500);
      fetchDashboardData(true);
    } catch (err: any) {
      console.error('Inline save financial error:', err);
      setInlineError(
        err.response?.data?.error?.message || err.response?.data?.message || 'Failed to update financial detail.'
      );
    } finally {
      setInlineSaving(false);
    }
  };

  // Member Financial Overview sorting, search & expanded modal state
  const [memberSortBy, setMemberSortBy] = useState<string>('default');
  const [memberOverviewPage, setMemberOverviewPage] = useState<number>(1);
  const [modalMembersSearch, setModalMembersSearch] = useState<string>('');
  const [isExpandedMembersModalOpen, setIsExpandedMembersModalOpen] = useState<boolean>(false);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);

  // Sorting helper for Member Financial Overview
  const sortMembersList = (members: any[], sortKey: string) => {
    if (sortKey === 'default' || !sortKey) {
      return members;
    }
    return [...members].sort((a, b) => {
      switch (sortKey) {
        case 'member_id_asc': {
          const idA = String(a.member_no || a.id || '');
          const idB = String(b.member_no || b.id || '');
          return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'member_id_desc': {
          const idA = String(a.member_no || a.id || '');
          const idB = String(b.member_no || b.id || '');
          return idB.localeCompare(idA, undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'name_asc': {
          const lastA = (a.last_name || '').trim();
          const lastB = (b.last_name || '').trim();
          const res = lastA.localeCompare(lastB, undefined, { sensitivity: 'base' });
          if (res !== 0) return res;
          return (a.first_name || '').localeCompare(b.first_name || '', undefined, { sensitivity: 'base' });
        }
        case 'name_desc': {
          const lastA = (a.last_name || '').trim();
          const lastB = (b.last_name || '').trim();
          const res = lastB.localeCompare(lastA, undefined, { sensitivity: 'base' });
          if (res !== 0) return res;
          return (b.first_name || '').localeCompare(a.first_name || '', undefined, { sensitivity: 'base' });
        }
        case 'loan_amount_desc': {
          const amountA = parseFloat(a.total_loans_taken || 0);
          const amountB = parseFloat(b.total_loans_taken || 0);
          return amountB - amountA;
        }
        case 'loan_amount_asc': {
          const amountA = parseFloat(a.total_loans_taken || 0);
          const amountB = parseFloat(b.total_loans_taken || 0);
          return amountA - amountB;
        }
        case 'balance_desc': {
          const balA = parseFloat(a.share_capital_balance || 0);
          const balB = parseFloat(b.share_capital_balance || 0);
          return balB - balA;
        }
        case 'balance_asc': {
          const balA = parseFloat(a.share_capital_balance || 0);
          const balB = parseFloat(b.share_capital_balance || 0);
          return balA - balB;
        }
        case 'status_pending': {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (a.last_name || '').localeCompare(b.last_name || '');
        }
        case 'status_active': {
          if (a.status === 'active' && b.status !== 'active') return -1;
          if (a.status !== 'active' && b.status === 'active') return 1;
          return (a.last_name || '').localeCompare(b.last_name || '');
        }
        default:
          return 0;
      }
    });
  };

  const getSortLabel = (key: string) => {
    switch (key) {
      case 'default': return 'Default View';
      case 'member_id_asc': return 'Member ID (Low to High)';
      case 'member_id_desc': return 'Member ID (High to Low)';
      case 'name_asc': return 'Last Name (A–Z)';
      case 'name_desc': return 'Last Name (Z–A)';
      case 'loan_amount_desc': return 'Loan Amount (High to Low)';
      case 'loan_amount_asc': return 'Loan Amount (Low to High)';
      case 'balance_desc': return 'Balance (High to Low)';
      case 'balance_asc': return 'Balance (Low to High)';
      case 'status_pending': return 'Status (Pending First)';
      case 'status_active': return 'Status (Active First)';
      default: return 'Default View';
    }
  };

  // Base sorted list for the main dashboard table
  const sortedAdminMembers = sortMembersList(adminMembersList, memberSortBy);

  // Filtered & sorted members list exclusively for the expanded modal
  const modalDisplayMembers = useMemo(() => {
    const q = modalMembersSearch.toLowerCase().trim();
    let list = adminMembersList;
    if (q) {
      list = list.filter((m: any) => {
        const fullName = `${m.first_name || ''} ${m.middle_name || ''} ${m.last_name || ''}`.toLowerCase();
        const reversedName = `${m.last_name || ''}, ${m.first_name || ''}`.toLowerCase();
        const memberNo = String(m.member_no || m.id || '').toLowerCase();
        const status = String(m.status || '').toLowerCase();
        const loanProducts = (m.member_loans || []).map((l: any) => String(l.product_name || '').toLowerCase()).join(' ');
        const loanStatuses = (m.member_loans || []).map((l: any) => String(l.status || '').toLowerCase()).join(' ');

        return (
          fullName.includes(q) ||
          reversedName.includes(q) ||
          memberNo.includes(q) ||
          status.includes(q) ||
          loanProducts.includes(q) ||
          loanStatuses.includes(q)
        );
      });
    }
    return sortMembersList(list, memberSortBy);
  }, [adminMembersList, modalMembersSearch, memberSortBy]);

  // Landscape PDF Export for Member Financial Overview
  const handleDownloadMemberFinancialPDF = async () => {
    try {
      setIsExportingPDF(true);
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4',
      });

      // Top brand accent line
      doc.setFillColor(4, 120, 87);
      doc.rect(0, 0, doc.internal.pageSize.width, 6, 'F');

      // Header Title
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(4, 120, 87);
      doc.text('Member Financial Overview Report', 40, 36);

      // Subtitle & Metadata
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      const now = new Date();
      const dateFormatted = now.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const exportList = isExpandedMembersModalOpen ? modalDisplayMembers : sortedAdminMembers;
      doc.text(`Generated: ${dateFormatted} | Total Records: ${exportList.length} | Order: ${getSortLabel(memberSortBy)}`, 40, 50);

      // ASCII-safe currency formatter for PDF export
      const formatPDFCurrency = (val: number | string) => {
        const num = typeof val === 'string' ? parseFloat(val) : val;
        if (isNaN(num)) return 'PHP 0.00';
        return `PHP ${(num || 0).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;
      };

      const tableRows = exportList.map((m: any) => {
        const memberId = m.member_no || `MEM-${m.id}`;
        const fullName = `${m.last_name || ''}, ${m.first_name || ''} ${m.middle_name ? m.middle_name[0] + '.' : ''}`.trim();
        const balance = formatPDFCurrency(m.share_capital_balance || 0);
        const status = (m.status || 'Active').toUpperCase();
        const loanAmount = formatPDFCurrency(m.total_loans_taken || 0);

        const loanProducts = m.member_loans && m.member_loans.length > 0
          ? m.member_loans.map((l: any) => l.product_name || 'N/A').join('\n')
          : 'N/A';

        const loanStatuses = m.member_loans && m.member_loans.length > 0
          ? m.member_loans.map((l: any) => (l.status || 'Active').toUpperCase()).join('\n')
          : 'NO ACTIVE LOAN';

        return [memberId, fullName, balance, status, loanAmount, loanProducts, loanStatuses];
      });

      autoTable(doc, {
        startY: 62,
        margin: { left: 41, right: 41 },
        head: [['Member ID', 'Member Profile', 'Account Balance (PHP)', 'Status', 'Loan Amount (PHP)', 'Loan Product', 'Loan Status']],
        body: tableRows,
        theme: 'grid',
        headStyles: {
          fillColor: [4, 120, 87],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 9,
          halign: 'center',
          cellPadding: 6,
        },
        styles: {
          fontSize: 8,
          cellPadding: { top: 5, right: 6, bottom: 5, left: 6 },
          valign: 'middle',
          overflow: 'linebreak',
        },
        alternateRowStyles: {
          fillColor: [248, 250, 248],
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 65, fontStyle: 'bold' },
          1: { halign: 'left', fontStyle: 'bold', cellWidth: 135 },
          2: { halign: 'right', fontStyle: 'bold', cellWidth: 100 },
          3: { halign: 'center', cellWidth: 65 },
          4: { halign: 'right', fontStyle: 'bold', cellWidth: 100 },
          5: { halign: 'left', cellWidth: 215 },
          6: { halign: 'center', cellWidth: 80 },
        },
        didDrawPage: (data) => {
          const pageCount = (doc as any).internal.getNumberOfPages();
          doc.setFontSize(8);
          doc.setTextColor(140);
          doc.text(
            `Page ${data.pageNumber} of ${pageCount}  •  Cooperative Loan Management System`,
            data.settings.margin.left,
            doc.internal.pageSize.height - 18
          );
        },
      });

      doc.save(`Member_Financial_Overview_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('PDF export error:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  // Shared row renderer for both regular and expanded Member Financial Overview tables
  const renderMemberFinancialTableRows = (membersList: any[], emptySearchQuery?: string) => {
    if (membersList.length === 0) {
      return (
        <tr>
          <td colSpan={7} className="px-6 py-8 text-center text-neutral-500 italic">
            {emptySearchQuery ? `No members found matching "${emptySearchQuery}".` : 'No members recorded in directory.'}
          </td>
        </tr>
      );
    }

    return membersList.map((m: any) => (
      <tr key={m.id} className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors">
        {/* Member Profile */}
        <td className="px-3 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary font-bold flex items-center justify-center text-[11px] flex-shrink-0">
              {m.first_name?.[0] || 'M'}{m.last_name?.[0] || ''}
            </div>
            <div className="min-w-0">
              <Link
                href={`/dashboard/members/${m.id}`}
                className="font-bold text-on-surface dark:text-white hover:text-primary dark:hover:text-secondary block truncate max-w-[135px]"
                title={`${m.last_name}, ${m.first_name} ${m.middle_name || ''}`}
              >
                {m.last_name}, {m.first_name} {m.middle_name ? `${m.middle_name[0]}.` : ''}
              </Link>
              <span className="text-[10px] text-primary dark:text-secondary font-mono font-bold block truncate max-w-[135px]" title={`Member ID: ${m.member_no || 'N/A'}`}>
                {m.member_no || 'N/A'}
              </span>
            </div>
          </div>
        </td>

        {/* Account Balance (Share Capital - Editable) */}
        <td className="px-2.5 py-3 text-right font-extrabold text-primary dark:text-secondary font-mono group/edit whitespace-nowrap">
          {editingCell?.memberId === m.id && editingCell?.field === 'share_capital_balance' ? (
            <div className="flex flex-col items-end gap-1" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-end gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  value={inlineData.share_capital_balance ?? m.share_capital_balance ?? 0}
                  onChange={(e) => setInlineData({ ...inlineData, share_capital_balance: e.target.value })}
                  className="w-28 px-2 py-1 text-xs font-mono font-bold bg-white dark:bg-neutral-900 border border-primary/40 rounded-lg text-right focus:outline-none focus:ring-1 focus:ring-primary text-on-surface dark:text-white"
                  placeholder="0.00"
                  disabled={inlineSaving}
                  autoFocus
                />
                <button
                  onClick={() => handleSaveInlineFinancial(m.id, 'share_capital_balance')}
                  disabled={inlineSaving}
                  className="p-1 rounded bg-emerald-500 text-white hover:bg-emerald-600 transition-colors cursor-pointer"
                  title="Save Balance"
                >
                  {inlineSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => { setEditingCell(null); setInlineError(null); }}
                  disabled={inlineSaving}
                  className="p-1 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-300 transition-colors cursor-pointer"
                  title="Cancel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {inlineError && (
                <span className="text-[10px] text-red-500 font-sans">{inlineError}</span>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1.5">
              <span>{formatCurrency(parseFloat(m.share_capital_balance || 0))}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setInlineError(null);
                  setEditingCell({ memberId: m.id, field: 'share_capital_balance' });
                  setInlineData({ share_capital_balance: m.share_capital_balance || 0 });
                }}
                className="opacity-0 group-hover/edit:opacity-100 transition-opacity text-neutral-400 hover:text-primary dark:hover:text-secondary p-0.5 rounded cursor-pointer"
                title="Edit Account Balance"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          )}
        </td>

        {/* Member Status (Editable) */}
        <td className="px-2.5 py-3 text-center whitespace-nowrap group/edit">
          {editingCell?.memberId === m.id && editingCell?.field === 'status' ? (
            <div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-center gap-1.5">
                <select
                  value={inlineData.status || m.status}
                  onChange={(e) => setInlineData({ ...inlineData, status: e.target.value })}
                  className="px-2 py-1 text-xs font-bold bg-white dark:bg-neutral-900 border border-primary/40 rounded-lg text-on-surface dark:text-white focus:outline-none focus:ring-1 focus:ring-primary"
                  disabled={inlineSaving}
                  autoFocus
                >
                  <option value="pending">Pending Review</option>
                  <option value="disapproved">Disapproved</option>
                  <option value="active">Active</option>
                  <option value="dormant">Dormant</option>
                  <option value="withdrawn">Withdrawn</option>
                </select>
                <button
                  onClick={() => handleSaveInlineFinancial(m.id, 'status')}
                  disabled={inlineSaving}
                  className="p-1 rounded bg-emerald-500 text-white hover:bg-emerald-600 transition-colors cursor-pointer"
                  title="Save Status"
                >
                  {inlineSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => { setEditingCell(null); setInlineError(null); }}
                  disabled={inlineSaving}
                  className="p-1 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-300 transition-colors cursor-pointer"
                  title="Cancel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {inlineError && (
                <span className="text-[10px] text-red-500 font-sans">{inlineError}</span>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-1.5">
              {getStatusBadge(m.status)}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setInlineError(null);
                  setEditingCell({ memberId: m.id, field: 'status' });
                  setInlineData({ status: m.status });
                }}
                className="opacity-0 group-hover/edit:opacity-100 transition-opacity text-neutral-400 hover:text-primary dark:hover:text-secondary p-0.5 rounded cursor-pointer"
                title="Edit Member Status"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          )}
        </td>

        {/* Loan Amount */}
        <td className="px-2.5 py-3 text-right font-extrabold text-on-surface dark:text-white font-mono whitespace-nowrap">
          {formatCurrency(parseFloat(m.total_loans_taken || 0))}
        </td>

        {/* Loan Product (Supports Multiple Loans) */}
        <td className="px-2.5 py-3 text-center">
          {m.member_loans && m.member_loans.length > 0 ? (
            <div className="flex flex-col gap-1 items-center">
              {m.member_loans.map((loan: any, idx: number) => (
                <span
                  key={loan.loan_id || idx}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-neutral-100 dark:bg-neutral-800 text-on-surface dark:text-white border border-outline-variant/40 max-w-[125px] truncate"
                  title={loan.product_name}
                >
                  <FileSpreadsheet className="w-3 h-3 text-primary dark:text-secondary flex-shrink-0" />
                  <span className="truncate">{loan.product_name}</span>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-neutral-400 text-[11px] italic">N/A</span>
          )}
        </td>

        {/* Loan Status (Supports Multiple Loan Statuses) */}
        <td className="px-2 py-3 text-center whitespace-nowrap">
          {m.member_loans && m.member_loans.length > 0 ? (
            <div className="flex flex-col gap-1 items-center justify-center">
              {m.member_loans.map((loan: any, idx: number) => (
                <React.Fragment key={loan.loan_id || idx}>
                  {getLoanStatusBadge(loan.status)}
                </React.Fragment>
              ))}
            </div>
          ) : (
            getLoanStatusBadge('none')
          )}
        </td>

        {/* Actions */}
        <td className="px-2.5 py-3 text-right whitespace-nowrap">
          <div className="flex flex-col gap-1 items-end justify-center w-[88px] ml-auto">
            {m.status === 'pending' && (
              <div className="flex items-center gap-1 w-full">
                {/* Accept/Approve Action Button */}
                <button
                  onClick={async () => {
                    try {
                      await api.patch(`/members/${m.id}/approval`, { status: 'approved' });
                      fetchDashboardData(true);
                    } catch (err: any) {
                      alert(err.response?.data?.error?.message || 'Failed to approve profile.');
                    }
                  }}
                  className="inline-flex items-center justify-center flex-1 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold transition-all border border-emerald-500/20 cursor-pointer shadow-2xs"
                  title="Approve Member Profile"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>

                {/* Reject Action Button */}
                <button
                  onClick={async () => {
                    try {
                      await api.patch(`/members/${m.id}/approval`, { status: 'disapproved' });
                      fetchDashboardData(true);
                    } catch (err: any) {
                      alert(err.response?.data?.error?.message || 'Failed to disapprove profile.');
                    }
                  }}
                  className="inline-flex items-center justify-center flex-1 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-[11px] font-bold transition-all border border-red-500/20 cursor-pointer shadow-2xs"
                  title="Disapprove Member Profile"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* View Profile Action Link */}
            <Link
              href={`/dashboard/members/${m.id}`}
              className="inline-flex items-center justify-center gap-1 w-full px-2 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 dark:bg-secondary/10 dark:hover:bg-secondary/20 text-primary dark:text-secondary text-[11px] font-bold transition-all active:scale-95 shadow-2xs text-center"
            >
              <Eye className="w-3 h-3" />
              <span>View</span>
            </Link>
          </div>
        </td>
      </tr>
    ));
  };

  // --- MEMBER WIZARD FORM STATES ---
  // (Must be declared at the top level alongside other hooks, never after
  //  conditional returns, to satisfy React's Rules of Hooks.)
  const [activeModal, setActiveModal] = useState<'loan' | 'unverified_loan' | 'investment' | 'appointment' | 'welcome' | null>(null);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);
  const [modalError, setModalError] = useState<string | null>(null);



  // Loan Form States
  const [products, setProducts] = useState<any[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [selectedLoanCategory, setSelectedLoanCategory] = useState<string>(LOAN_CATEGORIES.REGULAR);
  const [loanAmount, setLoanAmount] = useState<number>(0);
  const [coMakerName, setCoMakerName] = useState<string>('');
  const [coMakerPhone, setCoMakerPhone] = useState<string>('');
  const [loanTerm, setLoanTerm] = useState<number>(1);

  // Investment Form States
  const [investmentType, setInvestmentType] = useState<'share_capital' | 'fixed_deposit' | 'payday'>('share_capital');
  const [paydayCycle, setPaydayCycle] = useState<'15' | '30'>('15');
  const [investmentAmount, setInvestmentAmount] = useState<string>('');
  const [fdDuration, setFdDuration] = useState<string>('12'); // months
  const [paymentMethod, setPaymentMethod] = useState<'gcash' | 'bank_transfer' | 'payroll' | 'otc'>('otc');
  const [salaryDeductionMode, setSalaryDeductionMode] = useState<'SD' | 'SD30' | 'SD2'>('SD');
  const [paymentRefNo, setPaymentRefNo] = useState<string>('');

  // Milestone goal editing states
  const [newGoalAmount, setNewGoalAmount] = useState<string>('');
  const [isEditGoalModalOpen, setIsEditGoalModalOpen] = useState(false);
  const [goalSubmitting, setGoalSubmitting] = useState(false);

  const handleUpdateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const memberId = user?.profile?.id;
    if (!memberId || !newGoalAmount) return;
    try {
      setGoalSubmitting(true);
      await api.patch(`/members/${memberId}/milestone-goal`, {
        target_amount: parseFloat(newGoalAmount)
      });
      setIsEditGoalModalOpen(false);
      fetchDashboardData();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to update milestone goal.');
    } finally {
      setGoalSubmitting(false);
    }
  };

  // Appointment Form States (still declared for state compatibility; modal moved to Calendar page)
  const [appointmentPurpose, setAppointmentPurpose] = useState<string>('Discuss a Loan Application');
  const [appointmentReason, setAppointmentReason] = useState<string>('');
  const [appointmentDate, setAppointmentDate] = useState<string>('');
  const [appointmentSlot, setAppointmentSlot] = useState<'morning' | 'afternoon'>('morning');

  // --- OVERVIEW PAGE: Updates & Merchandise Tabs ---
  const [overviewTab, setOverviewTab] = useState<'updates' | 'merchandise'>('updates');

  // Announcements data for "Updates" tab (embedded from Announcements page)
  interface OverviewAnnouncement {
    id: string;
    title: string;
    content: string;
    image_url?: string;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    is_active: boolean;
    created_by?: string;
    author_username?: string;
    related_loan_product_name?: string;
    calendar_event_title?: string;
    created_at: string;
    updated_at: string;
  }

  const [overviewAnnouncements, setOverviewAnnouncements] = useState<OverviewAnnouncement[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);
  const [announcementsPriorityFilter, setAnnouncementsPriorityFilter] = useState<string>('all');
  const [announcementsSearch, setAnnouncementsSearch] = useState('');
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  // Helper to convert relative upload paths to full backend URLs (for announcement images)
  const getAnnouncementImageUrl = (url?: string) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) return url;
    const baseUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || '';
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  // Fetch announcements for the "Updates" tab
  const fetchOverviewAnnouncements = useCallback(async () => {
    try {
      setAnnouncementsLoading(true);
      const res = await api.get('/announcements');
      if (res.data && res.data.success) {
        setOverviewAnnouncements(res.data.data || []);
      }
    } catch (err: unknown) {
      console.error('Error fetching announcements for overview:', err);
    } finally {
      setAnnouncementsLoading(false);
    }
  }, []);

  // Priority badge helper for announcements
  const getAnnouncementPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-700';
      case 'high': return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700';
      case 'normal': return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700';
      case 'low': return 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-600';
      default: return 'bg-neutral-100 text-neutral-600 border-neutral-200';
    }
  };

  // Filtered announcements for display
  const filteredOverviewAnnouncements = useMemo(() => {
    return overviewAnnouncements
      .filter(a => a.is_active)
      .filter(a => announcementsPriorityFilter === 'all' || a.priority === announcementsPriorityFilter)
      .filter(a => {
        if (!announcementsSearch.trim()) return true;
        const q = announcementsSearch.toLowerCase();
        return a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q);
      });
  }, [overviewAnnouncements, announcementsPriorityFilter, announcementsSearch]);

  // Default cooperative loan products fallback catalog (7 standard products from seeds.sql)
  const DEFAULT_LOAN_PRODUCTS = useMemo(() => [
    {
      id: 1,
      name: 'Regular - Salary Loan',
      interest_rate: '0.1200',
      term_months: 12,
      amortization_type: 'diminishing_balance',
      min_amount: '10000.00',
      max_amount: '75000.00',
      is_active: true,
    },
    {
      id: 2,
      name: 'Regular - Project Loan',
      interest_rate: '0.0700',
      term_months: 24,
      amortization_type: 'diminishing_balance',
      min_amount: '76000.00',
      max_amount: '300000.00',
      is_active: true,
    },
    {
      id: 3,
      name: 'Special Loan - Calamity Loan',
      interest_rate: '0.0800',
      term_months: 24,
      amortization_type: 'flat_rate',
      min_amount: '10000.00',
      max_amount: '50000.00',
      is_active: true,
    },
    {
      id: '08f1bf53-d34a-4112-ab92-4ff6969d871d',
      name: 'Special Loan - Mortuary Loan (Columbary Loan)',
      interest_rate: '0.0200',
      term_months: 24,
      amortization_type: 'diminishing_balance',
      min_amount: '10000.00',
      max_amount: '100000.00',
      is_active: true,
    },
    {
      id: 4,
      name: 'Short Term Loan (STL) - Utility Loan',
      interest_rate: '0.0300',
      term_months: 1,
      amortization_type: 'diminishing_balance',
      min_amount: '3000.00',
      max_amount: '3000.00',
      is_active: true,
    },
    {
      id: 5,
      name: 'Short Term Loan (STL) - Emergency Loan',
      interest_rate: '0.0400',
      term_months: 2,
      amortization_type: 'diminishing_balance',
      min_amount: '5000.00',
      max_amount: '5000.00',
      is_active: true,
    },
    {
      id: 6,
      name: 'Short Term Loan (STL) - Cash Express',
      interest_rate: '0.0800',
      term_months: 2,
      amortization_type: 'diminishing_balance',
      min_amount: '7000.00',
      max_amount: '7000.00',
      is_active: true,
    },
    {
      id: 7,
      name: 'Short Term Loan (STL) - Special Occasion',
      interest_rate: '0.0500',
      term_months: 3,
      amortization_type: 'diminishing_balance',
      min_amount: '10000.00',
      max_amount: '10000.00',
      is_active: true,
    },
  ], []);

  // Loan Products data for right sidebar
  const [overviewLoanProducts, setOverviewLoanProducts] = useState<any[]>([]);
  const [loanProductsLoading, setLoanProductsLoading] = useState(false);
  const [sidebarLoanCategory, setSidebarLoanCategory] = useState<'all' | 'regular' | 'stl'>('all');

  const fetchOverviewLoanProducts = useCallback(async () => {
    try {
      setLoanProductsLoading(true);
      // Fetch available credit products from official /loans/products endpoint
      const res = await api.get('/loans/products');
      if (res.data && res.data.success && Array.isArray(res.data.data) && res.data.data.length > 0) {
        setOverviewLoanProducts(res.data.data);
        setProducts(res.data.data.filter((p: any) => p.is_active));
      } else {
        setOverviewLoanProducts(DEFAULT_LOAN_PRODUCTS);
        setProducts(DEFAULT_LOAN_PRODUCTS);
      }
    } catch (err: unknown) {
      console.warn('Notice: Utilizing default cooperative loan catalog fallback for overview:', err);
      setOverviewLoanProducts(DEFAULT_LOAN_PRODUCTS);
      setProducts(DEFAULT_LOAN_PRODUCTS);
    } finally {
      setLoanProductsLoading(false);
    }
  }, [DEFAULT_LOAN_PRODUCTS]);

  // Filtered loan products for right sidebar
  const filteredSidebarLoanProducts = useMemo(() => {
    let activeList = (overviewLoanProducts.length > 0 ? overviewLoanProducts : DEFAULT_LOAN_PRODUCTS)
      .filter((p: any) => p.is_active !== false && p.is_active !== 'false');

    // If State of Calamity is NOT declared, hide calamity loans
    if (!isCalamityDeclared) {
      activeList = activeList.filter((p: any) => !p.name.toLowerCase().includes('calamity'));
    }

    if (sidebarLoanCategory === 'regular') {
      return activeList.filter((p: any) => {
        const cat = getProductCategory(p.name);
        return cat === LOAN_CATEGORIES.REGULAR && !p.name.toLowerCase().includes('calamity');
      });
    }
    if (sidebarLoanCategory === 'stl') {
      return activeList.filter((p: any) => {
        const cat = getProductCategory(p.name);
        return cat === LOAN_CATEGORIES.STL;
      });
    }
    return activeList;
  }, [overviewLoanProducts, sidebarLoanCategory, DEFAULT_LOAN_PRODUCTS, isCalamityDeclared]);

  // State for View All Loan Products Pop-up Catalog Modal
  const [isProductsCatalogModalOpen, setIsProductsCatalogModalOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<'all' | 'regular' | 'stl'>('all');

  // Filtered loan products for the full catalog pop-up modal
  const filteredCatalogProducts = useMemo(() => {
    let activeList = (overviewLoanProducts.length > 0 ? overviewLoanProducts : DEFAULT_LOAN_PRODUCTS)
      .filter((p: any) => p.is_active !== false && p.is_active !== 'false');

    // If State of Calamity is NOT declared, hide calamity loans
    if (!isCalamityDeclared) {
      activeList = activeList.filter((p: any) => !p.name.toLowerCase().includes('calamity'));
    }

    return activeList.filter((p: any) => {
      const cat = getProductCategory(p.name);
      // Category filter
      if (catalogCategory === 'regular' && (cat !== LOAN_CATEGORIES.REGULAR || p.name.toLowerCase().includes('calamity'))) {
        return false;
      }
      if (catalogCategory === 'stl' && cat !== LOAN_CATEGORIES.STL) {
        return false;
      }
      // Search filter
      if (catalogSearch.trim()) {
        const q = catalogSearch.toLowerCase();
        return (p.name || '').toLowerCase().includes(q) || (p.amortization_type || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [overviewLoanProducts, catalogCategory, catalogSearch, DEFAULT_LOAN_PRODUCTS, isCalamityDeclared]);


  const fetchDashboardData = async (isRefresh = false) => {
    if (!user) return;
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      if (user.role === 'admin' || user.role === 'staff') {
        // Fetch all analytics endpoints in parallel
        const [summaryRes, trendsRes, repaymentRes, growthRes, distRes, finRes, membersRes] = await Promise.all([
          api.get('/analytics/dashboard-summary'),
          api.get('/analytics/loan-trends'),
          api.get('/analytics/repayment-trends'),
          api.get('/analytics/member-growth'),
          api.get('/analytics/loan-status-distribution'),
          api.get('/analytics/financial-summary'),
          api.get('/members'),
        ]);

        setDashboardSummary(summaryRes.data.data);
        setLoanTrends(trendsRes.data.data);
        setRepaymentTrends(repaymentRes.data.data);
        setMemberGrowth(growthRes.data.data);
        setLoanDistribution(distRes.data.data);
        setFinancialSummary(finRes.data.data);
        setAdminMembersList(membersRes.data.data || []);
      } else if (user.role === 'member') {
        const memberId = user.profile?.id;
        if (memberId) {
          const response = await api.get(`/members/${memberId}/dashboard-summary`);
          const metricsData = response.data.data;
          setMemberMetrics(metricsData);
          if (metricsData && Number(metricsData.investment_goal) === 0) {
            const isSkipped = typeof window !== 'undefined' && (
              sessionStorage.getItem(`skip_goal_${memberId}`) === 'true' ||
              localStorage.getItem(`skip_goal_${memberId}`) === 'true'
            );
            if (!isSkipped) {
              setActiveModal('welcome');
              setWizardStep(1);
            }
          }
        } else {
          setError('Could not associate authenticated session with member profile.');
        }
      }

      // Fetch Calamity & Maintenance Status
      try {
        const calamityRes = await api.get('/loans/calamity-status');
        setIsCalamityDeclared(calamityRes.data.is_calamity_declared || false);
      } catch (calamityErr) {
        console.error('Error fetching calamity status:', calamityErr);
      }
    } catch (err: any) {
      console.error('Error fetching dashboard data:', err);
      setError(err.response?.data?.error?.message || 'Error loading dashboard metrics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Initial load of loan products catalog on mount
  useEffect(() => {
    fetchOverviewLoanProducts();
  }, [fetchOverviewLoanProducts]);

  useEffect(() => {
    fetchDashboardData();
    // Fetch announcements + loan products for overview page tabs and sidebar
    fetchOverviewAnnouncements();
    fetchOverviewLoanProducts();
  }, [user, fetchOverviewLoanProducts]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(val || 0);
  };

  if (loading) {
    // Role-aware skeleton: mirrors the actual layout each role sees,
    // preventing cumulative layout shift (CLS) during data hydration
    const isMemberRole = user?.role === 'member';

    if (isMemberRole) {
      // Member Overview Skeleton — matches the 2-column layout with
      // greeting, quick transactions, tabs, milestone card, and loan products sidebar
      return (
        <div className="space-y-8 animate-in fade-in duration-300">
          {/* Two-Column Layout Skeleton */}
          <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
            {/* Left Column (~65-70%) */}
            <div className="flex-1 min-w-0 space-y-8 w-full">
              {/* Header Greeting Shimmer */}
              <div className="space-y-2">
                <Skeleton className="h-6 w-36 rounded-full" />
                <Skeleton className="h-9 sm:h-10 w-72 sm:w-96 rounded-2xl" />
              </div>

              {/* Quick Transactions Skeleton */}
              <div className="space-y-4">
                <Skeleton className="h-5 w-40 rounded-xl" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-6 bg-white dark:bg-surface-container-low border-2 border-outline-variant/40 rounded-3xl space-y-3">
                    <Skeleton className="h-5 w-32 rounded-lg" />
                    <Skeleton className="h-3 w-48 rounded-full opacity-70" />
                    <Skeleton className="h-3 w-20 rounded-full" />
                  </div>
                  <div className="p-6 bg-white dark:bg-surface-container-low border-2 border-outline-variant/40 rounded-3xl space-y-3">
                    <Skeleton className="h-5 w-32 rounded-lg" />
                    <Skeleton className="h-3 w-48 rounded-full opacity-70" />
                    <Skeleton className="h-3 w-20 rounded-full" />
                  </div>
                </div>
              </div>

              {/* Underline Tabs Skeleton */}
              <div className="space-y-4">
                <div className="flex gap-6 border-b border-outline-variant/50 pb-0">
                  <Skeleton className="h-8 w-24 rounded-lg" />
                  <Skeleton className="h-8 w-28 rounded-lg" />
                  <Skeleton className="h-8 w-32 rounded-lg" />
                </div>
                {/* Tab content placeholder */}
                <div className="space-y-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="p-5 bg-white dark:bg-surface-container-low border border-outline-variant/50 rounded-3xl space-y-3">
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-8 h-8 rounded-xl flex-shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-4 w-3/4 rounded-md" />
                          <Skeleton className="h-3 w-1/2 rounded-full opacity-60" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Milestone Tracker Skeleton */}
              <div className="p-6 bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl shadow-sm space-y-4">
                <Skeleton className="h-6 w-28 rounded-full" />
                <Skeleton className="h-6 w-64 rounded-xl" />
                <Skeleton className="h-3 w-80 rounded-full opacity-70" />
                <Skeleton className="h-3 w-full rounded-full" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="p-3.5 rounded-2xl border border-outline-variant/40 space-y-2">
                      <Skeleton className="h-2.5 w-20 rounded-md" />
                      <Skeleton className="h-4 w-24 rounded-md" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column — Loan Products Sidebar (~30-35%) */}
            <div className="w-full lg:w-80 xl:w-96 shrink-0 lg:sticky lg:top-6 lg:self-start">
              <div className="p-5 sm:p-6 bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl shadow-sm flex flex-col lg:max-h-[calc(100vh-6rem)] overflow-hidden">
                <div className="flex items-center justify-between flex-shrink-0 mb-4">
                  <Skeleton className="h-5 w-40 rounded-xl" />
                  <Skeleton className="h-4 w-16 rounded-md" />
                </div>
                <div className="flex gap-1 flex-shrink-0 mb-4">
                  <Skeleton className="h-8 flex-1 rounded-xl" />
                  <Skeleton className="h-8 flex-1 rounded-xl" />
                  <Skeleton className="h-8 flex-1 rounded-xl" />
                </div>
                <div className="space-y-3 flex-1 min-h-0 overflow-hidden">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="p-4 rounded-2xl border border-outline-variant/40 space-y-3">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-3 w-16 rounded-full" />
                          <Skeleton className="h-4 w-36 rounded-md" />
                        </div>
                        <Skeleton className="h-6 w-12 rounded-xl" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Skeleton className="h-12 rounded-xl" />
                        <Skeleton className="h-12 rounded-xl" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Admin/Staff Overview Skeleton — matches 4 KPI cards + charts layout
    return (
      <div className="space-y-8 animate-in fade-in duration-300">
        {/* Header Greeting Shimmer */}
        <div className="space-y-2">
          <Skeleton className="h-6 w-44 rounded-full" />
          <Skeleton className="h-9 sm:h-10 w-72 sm:w-96 rounded-2xl" />
          <Skeleton className="h-4 w-60 rounded-full opacity-70" />
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>

        {/* Charts & Financial Summary Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 p-6 bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/40">
              <Skeleton className="h-6 w-48 rounded-xl" />
              <Skeleton className="h-8 w-28 rounded-full" />
            </div>
            <Skeleton className="h-64 sm:h-72 w-full rounded-2xl" />
          </div>

          <div className="lg:col-span-4 p-6 bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl shadow-sm space-y-4">
            <Skeleton className="h-6 w-36 rounded-xl" />
            <div className="space-y-3 pt-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-3.5 rounded-2xl border border-outline-variant/40 space-y-2">
                  <div className="flex justify-between items-center">
                    <Skeleton className="h-3.5 w-24 rounded-md" />
                    <Skeleton className="h-3.5 w-16 rounded-md" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full opacity-60" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Activity Table */}
        <div className="p-6 bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-44 rounded-xl" />
            <Skeleton className="h-8 w-24 rounded-full" />
          </div>
          <div className="divide-y divide-outline-variant/30">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-10 h-10 rounded-xl flex-shrink-0" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-32 rounded-md" />
                    <Skeleton className="h-2.5 w-24 rounded-full opacity-60" />
                  </div>
                </div>
                <Skeleton className="h-4 w-20 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-3xl">
        <h4 className="font-bold flex items-center gap-2">
          <AlertTriangle className="w-5 h-5" /> Data Fetch Error
        </h4>
        <p className="text-sm mt-1">{error}</p>
      </div>
    );
  }

  // --- MEMBER VIEW & WIZARD FLOWS ---

  // Fetch products when opening loan modal
  const openLoanModal = async () => {
    if (!isVerified) {
      setActiveModal('unverified_loan');
      return;
    }
    try {
      setModalError(null);
      setSubmitting(true);
      setActiveModal('loan');
      setWizardStep(1);
      setSuccessData(null);
      setCoMakerName('');
      setCoMakerPhone('');
      const res = await api.get('/loans/products');
      const activeProducts = res.data.data.filter((p: any) => p.is_active);
      setProducts(activeProducts);
      if (activeProducts.length > 0) {
        // Find the first genuine Regular Loan product (avoiding calamity/special loans)
        const regularProduct = activeProducts.find((p: any) => {
          const cat = getProductCategory(p.name);
          return cat === LOAN_CATEGORIES.REGULAR && !p.name.toLowerCase().includes('calamity');
        }) || activeProducts[0];

        setSelectedProduct(regularProduct);
        setLoanAmount(parseFloat(regularProduct.min_amount) || 10000);
        setLoanTerm(regularProduct.term_months || 12);
        setSelectedLoanCategory(LOAN_CATEGORIES.REGULAR);
      }
    } catch (err: any) {
      setModalError('Failed to fetch available loan products. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const openLoanModalWithProduct = async (prod: any) => {
    if (!isVerified) {
      setActiveModal('unverified_loan');
      return;
    }
    try {
      setModalError(null);
      setSubmitting(true);
      setActiveModal('loan');
      setWizardStep(1);
      setSuccessData(null);
      setCoMakerName('');
      setCoMakerPhone('');
      setSelectedProduct(prod);
      setLoanAmount(parseFloat(prod.min_amount) || 5000);
      setLoanTerm(prod.term_months || 12);

      const prodName = (prod.name || '').toLowerCase();
      // Ensure regular facility products strictly map to Regular Loan category
      if (prodName.includes('regular') && !prodName.includes('calamity')) {
        setSelectedLoanCategory(LOAN_CATEGORIES.REGULAR);
      } else {
        setSelectedLoanCategory(getProductCategory(prod.name));
      }

      if (products.length === 0) {
        const res = await api.get('/loans/products');
        const activeProducts = res.data.data.filter((p: any) => p.is_active);
        setProducts(activeProducts);
      }
    } catch (err: any) {
      setModalError('Failed to fetch available loan products. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyLoan = async () => {
    if (!selectedProduct || loanAmount <= 0) return;
    try {
      setSubmitting(true);
      setModalError(null);
      const res = await api.post('/loans', {
        loan_product_id: selectedProduct.id,
        principal_amount: loanAmount,
        term_months: loanTerm,
        co_maker_name: coMakerName || undefined,
        co_maker_phone: coMakerPhone || undefined
      });
      setSuccessData(res.data.data);
      setWizardStep(3); // Go to success step
      fetchDashboardData();
    } catch (err: any) {
      setModalError(err.response?.data?.error?.message || 'Failed to submit loan application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitiateInvestment = async () => {
    const amount = parseFloat(investmentAmount);
    if (isNaN(amount) || amount <= 0) {
      setModalError('Please enter a valid amount.');
      return;
    }

    if ((paymentMethod === 'gcash' || paymentMethod === 'bank_transfer') && !paymentRefNo.trim()) {
      setModalError('Please enter the transaction reference number.');
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);

      const methodLabel = paymentMethod === 'gcash'
        ? 'GCash'
        : paymentMethod === 'bank_transfer'
          ? 'Bank Transfer'
          : paymentMethod === 'payroll'
            ? `Salary Deduction (${salaryDeductionMode})`
            : 'Hand-in';
      const remarksString = `Capital build-up deposit via ${methodLabel}${paymentRefNo ? ' (Ref: ' + paymentRefNo + ')' : ''}`;

      const res = await api.post('/accounts/share-capital', {
        transaction_type: 'credit',
        amount: amount,
        remarks: remarksString
      });

      setSuccessData({
        ...(res?.data?.data || {}),
        type: 'share_capital',
        amount: amount,
        reference_code: `TXN-${Math.floor(100000 + Math.random() * 900000)}`
      });
      setWizardStep(2);
      fetchDashboardData();
    } catch (err: any) {
      setModalError(err.response?.data?.error?.message || 'Failed to initiate investment.');
    } finally {
      setSubmitting(false);
    }
  };



  const handleBookAppointment = async () => {
    if (!appointmentDate || !appointmentPurpose) {
      setModalError('Please select a date and purpose.');
      return;
    }

    let finalPurpose = appointmentPurpose;
    if (appointmentPurpose === 'Other / Specify Reason') {
      if (!appointmentReason.trim()) {
        setModalError('Please specify your specific reason for the appointment.');
        return;
      }
      finalPurpose = `Other: ${appointmentReason.trim()}`;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      const res = await api.post('/appointments', {
        purpose: finalPurpose,
        appointment_date: appointmentDate,
        time_slot: appointmentSlot
      });
      setSuccessData(res.data.data);
      setWizardStep(3);
    } catch (err: any) {
      setModalError(err.response?.data?.error?.message || 'Failed to book appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const closeModal = () => {
    setActiveModal(null);
    setWizardStep(1);
    setSuccessData(null);
    setModalError(null);
    setInvestmentAmount('');
    setAppointmentDate('');
    setAppointmentReason('');
    setPaymentRefNo('');
    setPaymentMethod('otc');
    setSalaryDeductionMode('SD');
    setInvestmentType('share_capital');
    setCoMakerName('');
    setCoMakerPhone('');
  };

  if (user?.role === 'member') {
    const balances = memberMetrics?.balances || { share_capital: 0, fixed_deposits: 0, investments: 0, total_assets: 0 };
    const loans = memberMetrics?.loans || { active_count: 0, original_principal: 0, outstanding_balance: 0 };

    const isProfileCompleted = user?.profile?.profile_completed;
    const memberStatus = user?.profile?.status;
    const isProfileApproved = user?.profile?.status === 'approved' || user?.profile?.status === 'active' || user?.profile?.is_verified === true;

    return (
      <div className="space-y-8">
        <ProfileCompletionModal
          isOpen={isOnboardingModalOpen}
          onClose={() => setIsOnboardingModalOpen(false)}
        />

        {/* ======== TWO-COLUMN LAYOUT: Main Content + Loan Products Sidebar ======== */}
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
          {/* ---- LEFT COLUMN (Main Content ~65-70%) ---- */}
          <div className="flex-1 min-w-0 space-y-8">
            {!isProfileApproved && (
              <IncompleteProfileBanner
                onActionClick={() => setIsOnboardingModalOpen(true)}
                status={memberStatus}
                isCompleted={isProfileCompleted}
              />
            )}

            {/* Header Greeting */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 dark:bg-secondary/15 border border-primary/20 dark:border-secondary/20 text-xs font-bold text-primary dark:text-secondary mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Member</span>
              </div>
              <h1 className="font-headline text-3xl md:text-4xl font-extrabold text-on-surface dark:text-white tracking-tight">
                {isReturning ? 'Welcome back' : 'Welcome'}, {user?.profile?.first_name || memberMetrics?.first_name || (memberMetrics?.full_name || user?.username || '').trim().split(' ')[0]}!
              </h1>
            </div>

            {/* Quick Transactions Section */}
            <div className="space-y-4">
              <h3 className="font-headline text-lg font-bold text-on-surface dark:text-white">Quick Transactions</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* Apply for Loan */}
                <button
                  onClick={openLoanModal}
                  className="flex items-center justify-between p-6 bg-white dark:bg-surface-container-low border-2 border-primary/80 dark:border-secondary/80 ring-4 ring-primary/20 dark:ring-secondary/15 rounded-3xl hover:bg-primary/5 dark:hover:bg-secondary/5 hover:scale-[1.01] active:scale-95 transition-all text-left group shadow-lg cursor-pointer focus:outline-none focus:ring-secondary/40 relative overflow-hidden"
                >
                  <div className="space-y-2">
                    <h4 className="font-headline font-black text-base text-primary dark:text-secondary transition-colors flex items-center gap-1.5">
                      Apply for a Loan
                      {!isVerified && <Lock className="w-4 h-4 text-amber-500 flex-shrink-0" />}
                    </h4>
                    <div className="pt-1">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-xl text-xs font-bold shadow-xs group-hover:shadow-md group-hover:scale-105 active:scale-95 transition-all">
                          <span>Proceed</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold">
                          <Lock className="w-3 h-3" />
                          <span>Verification Required</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3.5 bg-primary text-white dark:bg-secondary dark:text-neutral-950 rounded-2xl shadow-md flex-shrink-0 ml-4 group-hover:scale-105 transition-transform">
                    <PlusCircle className="w-6 h-6" />
                  </div>
                </button>

                {/* Add Share Capital */}
                <button
                  onClick={() => {
                    if (!isVerified) {
                      setActiveModal('unverified_loan');
                      return;
                    }
                    setActiveModal('investment');
                    setWizardStep(1);
                    setSuccessData(null);
                    setModalError(null);
                  }}
                  className="flex items-center justify-between p-6 bg-white dark:bg-surface-container-low border-2 border-primary/80 dark:border-secondary/80 ring-4 ring-primary/20 dark:ring-secondary/15 rounded-3xl hover:bg-primary/5 dark:hover:bg-secondary/5 hover:scale-[1.01] active:scale-95 transition-all text-left group shadow-lg cursor-pointer focus:outline-none focus:ring-secondary/40"
                >
                  <div className="space-y-2">
                    <h4 className="font-headline font-black text-base text-primary dark:text-secondary transition-colors flex items-center gap-1.5">
                      Add Share Capital
                      {!isVerified && <Lock className="w-4 h-4 text-amber-500 flex-shrink-0" />}
                    </h4>
                    <div className="pt-1">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-xl text-xs font-bold shadow-xs group-hover:shadow-md group-hover:scale-105 active:scale-95 transition-all">
                          <span>Proceed</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold">
                          <Lock className="w-3 h-3" />
                          <span>Verification Required</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3.5 bg-primary text-white dark:bg-secondary dark:text-neutral-950 rounded-2xl shadow-md flex-shrink-0 ml-4 group-hover:scale-105 transition-transform">
                    <Coins className="w-6 h-6" />
                  </div>
                </button>
              </div>
            </div>

            {/* Updates & Merchandise Tabs */}
            <div className="space-y-4">
              {/* Tab Switcher - Standardized underline tab design matching Loans page */}
              <div className="flex border-b border-outline-variant/50 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setOverviewTab('updates')}
                  className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${overviewTab === 'updates'
                    ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                    : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                    }`}
                >
                  <Megaphone className="w-4 h-4" />
                  <span>Updates</span>
                  {overviewAnnouncements.length > 0 && (
                    <span className={`ml-1 px-2 py-0.5 text-[10px] rounded-full font-extrabold ${overviewTab === 'updates'
                      ? 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                      }`}>
                      {overviewAnnouncements.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOverviewTab('merchandise')}
                  className={`px-6 py-3 font-headline text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${overviewTab === 'merchandise'
                    ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                    : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-on-surface'
                    }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Merchandise Products</span>
                </button>
              </div>

              {/* Tab Content */}
              {overviewTab === 'updates' && (
                <div className="space-y-4">
                  {/* Priority Filter & Search */}
                  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {['all', 'urgent', 'high', 'normal', 'low'].map((level) => (
                        <button
                          key={level}
                          onClick={() => setAnnouncementsPriorityFilter(level)}
                          className={`px-3 py-1.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer capitalize ${announcementsPriorityFilter === level
                            ? 'bg-primary/10 border-primary text-primary dark:bg-secondary/15 dark:border-secondary dark:text-secondary'
                            : 'border-outline-variant/50 text-neutral-500 hover:border-neutral-400'
                            }`}
                        >
                          {level}
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full sm:w-56">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
                      <input
                        type="text"
                        value={announcementsSearch}
                        onChange={(e) => setAnnouncementsSearch(e.target.value)}
                        placeholder="Search updates..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-outline-variant/60 rounded-xl bg-transparent focus:outline-none focus:border-primary dark:focus:border-secondary text-on-surface dark:text-white placeholder-neutral-400"
                      />
                    </div>
                  </div>

                  {/* Announcements Feed */}
                  {announcementsLoading ? (
                    <SkeletonTable rows={3} cols={2} />
                  ) : filteredOverviewAnnouncements.length === 0 ? (
                    <div className="text-center py-12 bg-white dark:bg-surface-container-low rounded-3xl border border-outline-variant/60">
                      <Inbox className="w-10 h-10 text-neutral-300 dark:text-neutral-600 mx-auto mb-2" />
                      <h3 className="font-headline font-bold text-on-surface dark:text-white text-sm">
                        No updates found.
                      </h3>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredOverviewAnnouncements.map((ann) => (
                        <div
                          key={ann.id}
                          className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all space-y-3"
                        >
                          {/* Priority + Date */}
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getAnnouncementPriorityBadge(ann.priority)}`}>
                              {ann.priority}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(ann.created_at).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                          </div>

                          {/* Title & Content */}
                          <div className="space-y-1.5">
                            <h4 className="font-headline text-sm sm:text-base font-bold text-on-surface dark:text-white">
                              {ann.title}
                            </h4>
                            <p className="font-body text-xs text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap leading-relaxed line-clamp-4">
                              {ann.content}
                            </p>
                          </div>

                          {/* Attached Image */}
                          {ann.image_url && (
                            <div className="pt-1">
                              <div
                                onClick={() => setLightboxImage({ url: getAnnouncementImageUrl(ann.image_url), title: ann.title })}
                                className="relative group rounded-2xl overflow-hidden border border-outline-variant/40 bg-neutral-900/5 dark:bg-neutral-950/40 p-1 flex items-center justify-center cursor-pointer transition-all hover:border-primary/50"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={getAnnouncementImageUrl(ann.image_url)}
                                  alt={ann.title}
                                  className="w-full h-auto max-h-60 object-contain rounded-xl transition-transform duration-300 group-hover:scale-[1.01]"
                                />
                                <div className="absolute inset-0 bg-neutral-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-xl">
                                  <span className="bg-neutral-900/80 text-white text-[11px] font-semibold px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-md backdrop-blur-xs">
                                    <Maximize2 className="w-3.5 h-3.5" />
                                    View Full Screen
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {overviewTab === 'merchandise' && (
                <div className="text-center py-16 bg-white dark:bg-surface-container-low rounded-3xl border border-outline-variant/60">
                  <ShoppingBag className="w-12 h-12 text-neutral-300 dark:text-neutral-600 mx-auto mb-3" />
                  <h3 className="font-headline font-bold text-on-surface dark:text-white text-base">
                    Merchandise Products
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 font-medium">
                    Coming soon
                  </p>
                </div>
              )}
            </div>

            {/* Member Equity & Investment Goal Milestone Card (existing) */}
            <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-6 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 dark:bg-secondary/15 border border-primary/20 dark:border-secondary/20 text-xs font-bold text-primary dark:text-secondary">
                    <Award className="w-3.5 h-3.5" />
                    <span>Equity Milestone</span>
                  </div>
                  <h3 className="font-headline text-xl font-bold text-on-surface dark:text-white pt-1">
                    Member Investment Goal & Dividend Tracker
                  </h3>
                </div>

                {balances.total_assets > 0 && (
                  <button
                    onClick={() => {
                      setActiveModal('investment');
                      setWizardStep(1);
                      setSuccessData(null);
                      setModalError(null);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold text-xs hover:opacity-95 transition-all shadow-md active:scale-95 cursor-pointer self-start sm:self-auto"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Add Capital Placement +</span>
                  </button>
                )}
              </div>

              {/* Progress Bar & Target Math */}
              {(() => {
                const currentEquity = balances.share_capital || 0;
                const milestoneTarget = memberMetrics?.investment_goal ?? 0;
                const progressPercent = milestoneTarget > 0 ? Math.min(100, Math.round((currentEquity / milestoneTarget) * 100)) : 0;
                const estAnnualDividend = currentEquity * 0.065;
                const isGoalReached = milestoneTarget > 0 && progressPercent >= 100;

                return (
                  <div className="space-y-5">
                    {/* Progress labels */}
                    <div className="flex justify-between items-end text-xs font-bold">
                      <div className="space-y-0.5">
                        <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Accumulated Equity Capital</span>
                        <div className="font-headline text-lg font-extrabold text-primary dark:text-secondary">
                          {formatCurrency(currentEquity)}
                        </div>
                      </div>
                      <div className="text-right space-y-0.5">
                        <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Target Milestone Goal</span>
                        <div className="flex items-center justify-end gap-1.5 min-h-[28px]">
                          <div className="font-headline text-base font-bold text-on-surface dark:text-white">
                            {formatCurrency(milestoneTarget)}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setNewGoalAmount(milestoneTarget ? milestoneTarget.toString() : '5000');
                              setIsEditGoalModalOpen(true);
                            }}
                            className="p-1 text-primary dark:text-secondary hover:bg-primary/10 rounded-lg transition-all cursor-pointer active:scale-95"
                            title="Update Milestone Target Goal"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="relative w-full h-3.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden p-0.5 border border-outline-variant/30">
                      <div
                        className="h-full bg-gradient-to-r from-primary to-secondary rounded-full transition-all duration-1000 ease-out shadow-xs"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>

                    {/* Call/Email Notification Banner when goal is reached or in progress */}
                    {isGoalReached ? (
                      <div className="p-4 bg-primary/10 border border-primary/30 rounded-2xl flex items-start gap-3 text-xs text-primary dark:text-secondary font-semibold">
                        <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5 text-primary dark:text-secondary" />
                        <div>
                          <strong className="block text-sm font-bold">🎉 Milestone Goal Reached!</strong>
                          Our Cooperative Officers have been notified. A staff member will reach out via <span className="underline font-extrabold font-mono">Phone Call</span> or <span className="underline font-extrabold font-mono">Email</span> regarding your total investment payout or rollover options.
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 pt-0.5">
                        <p className="flex items-center gap-1.5 italic">
                          <Info className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 flex-shrink-0" />
                          <span>Note: When you reach 100%, an officer will contact you regarding payout or rollover options.</span>
                        </p>
                        <span className="font-mono text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
                          {100 - progressPercent}% remaining to goal
                        </span>
                      </div>
                    )}

                    {/* Dynamic Milestone & Annual General Assembly Dividend Highlights */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                      <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40 flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary">
                          <Target className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 block">Milestone Status</span>
                          <span className="text-xs font-extrabold text-on-surface dark:text-white">{progressPercent}% Completed</span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40 flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 block">Est. Annual Dividend</span>
                          <span className="text-xs font-extrabold text-primary dark:text-secondary">{formatCurrency(estAnnualDividend)} / yr</span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-outline-variant/40 flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary">
                          <CalendarDays className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 block">Dividend Payout</span>
                          <span className="text-xs font-extrabold text-on-surface dark:text-white">Annual General Assembly</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* ---- RIGHT COLUMN (Loan Products Sidebar) ---- */}
          <div className="w-full lg:w-80 xl:w-96 shrink-0 lg:sticky lg:top-6 lg:self-start">
            <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col lg:max-h-[calc(100vh-6rem)] overflow-hidden">
              <div className="flex items-center justify-between flex-shrink-0 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary">
                    <Banknote className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-headline font-bold text-base text-on-surface dark:text-white">
                      Loan Products
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogCategory(sidebarLoanCategory);
                    setCatalogSearch('');
                    setIsProductsCatalogModalOpen(true);
                  }}
                  className="text-xs font-bold text-primary dark:text-secondary hover:underline flex items-center gap-0.5 cursor-pointer focus:outline-none"
                  aria-label="View all loan products in catalog modal"
                >
                  View All <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-1 p-1 bg-neutral-100/80 dark:bg-neutral-900/60 rounded-xl border border-outline-variant/40 text-[11px] font-bold flex-shrink-0 mb-4">
                <button
                  type="button"
                  onClick={() => setSidebarLoanCategory('all')}
                  className={`flex-1 py-1.5 px-2 rounded-lg transition-all text-center cursor-pointer ${sidebarLoanCategory === 'all'
                    ? 'bg-white dark:bg-surface-container-low text-primary dark:text-secondary shadow-xs font-black'
                    : 'text-neutral-500 hover:text-on-surface dark:hover:text-white'
                    }`}
                >
                  All ({overviewLoanProducts.length > 0 ? overviewLoanProducts.filter((p: any) => p.is_active !== false && p.is_active !== 'false').length : DEFAULT_LOAN_PRODUCTS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarLoanCategory('regular')}
                  className={`flex-1 py-1.5 px-2 rounded-lg transition-all text-center cursor-pointer ${sidebarLoanCategory === 'regular'
                    ? 'bg-white dark:bg-surface-container-low text-primary dark:text-secondary shadow-xs font-black'
                    : 'text-neutral-500 hover:text-on-surface dark:hover:text-white'
                    }`}
                >
                  Regular
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarLoanCategory('stl')}
                  className={`flex-1 py-1.5 px-2 rounded-lg transition-all text-center cursor-pointer ${sidebarLoanCategory === 'stl'
                    ? 'bg-white dark:bg-surface-container-low text-primary dark:text-secondary shadow-xs font-black'
                    : 'text-neutral-500 hover:text-on-surface dark:hover:text-white'
                    }`}
                >
                  STL
                </button>
              </div>

              {/* Loan Products List — Scrollable only within its own section */}
              {loanProductsLoading && filteredSidebarLoanProducts.length === 0 ? (
                <div className="space-y-3 flex-1 min-h-0 overflow-y-auto pr-1">
                  <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded-2xl animate-pulse" />
                  <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded-2xl animate-pulse" />
                  <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded-2xl animate-pulse" />
                </div>
              ) : filteredSidebarLoanProducts.length === 0 ? (
                <div className="text-center py-8 text-neutral-400 text-xs bg-neutral-50/50 dark:bg-neutral-900/30 rounded-2xl border border-outline-variant/30 p-4">
                  No products found for this category.
                </div>
              ) : (
                <div className="space-y-3 flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 custom-scrollbar">
                  {filteredSidebarLoanProducts.map((prod: any) => {
                    const parsedRate = parseFloat(prod.interest_rate) || 0;
                    const displayRate = (parsedRate <= 1 ? parsedRate * 100 : parsedRate).toFixed(0);
                    const minNum = parseFloat(prod.min_amount) || 0;
                    const maxNum = parseFloat(prod.max_amount) || 0;
                    const amountLabel = minNum === maxNum
                      ? `₱${minNum.toLocaleString()} (Fixed)`
                      : `₱${minNum.toLocaleString()} - ₱${maxNum.toLocaleString()}`;
                    const prodCategory = getProductCategory(prod.name, prod.category);
                    const isSTL = prodCategory === LOAN_CATEGORIES.STL;
                    const isSpecial = prodCategory === LOAN_CATEGORIES.SPECIAL;
                    const isProduct = prodCategory === LOAN_CATEGORIES.PRODUCT;

                    return (
                      <div
                        key={prod.id}
                        className="p-4 rounded-2xl bg-neutral-50/80 dark:bg-neutral-900/60 border border-outline-variant/40 hover:border-primary/50 dark:hover:border-secondary/50 hover:shadow-md transition-all space-y-2.5 group"
                      >
                        {/* Header: Title + Rate */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 flex-1">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider ${isSTL
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                              : isSpecial
                                ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20'
                                : isProduct
                                  ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20'
                                  : 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary border border-primary/20 dark:border-secondary/20'
                              }`}>
                              {isSTL ? 'Short Term Loan' : isSpecial ? 'Special Loan' : isProduct ? 'Product Loan' : 'Regular Facility'}
                            </span>
                            <h4 className="font-headline font-bold text-xs sm:text-sm text-on-surface dark:text-white group-hover:text-primary dark:group-hover:text-secondary transition-colors leading-snug">
                              {prod.name}
                            </h4>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-mono flex items-center gap-0.5 shrink-0 shadow-2xs">
                            <Percent className="w-3 h-3" />
                            {displayRate}%
                          </span>
                        </div>

                        {/* Specs grid */}
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-600 dark:text-neutral-400 font-body pt-1">
                          <div className="bg-white/60 dark:bg-surface-container-high/40 p-2 rounded-xl border border-outline-variant/30">
                            <span className="text-[9px] uppercase tracking-wider font-bold text-neutral-400 block">Max Term</span>
                            <span className="font-semibold text-on-surface dark:text-white">
                              {prod.term_months} {prod.term_months === 1 ? 'Month' : 'Months'}
                            </span>
                          </div>
                          <div className="bg-white/60 dark:bg-surface-container-high/40 p-2 rounded-xl border border-outline-variant/30 text-right">
                            <span className="text-[9px] uppercase tracking-wider font-bold text-neutral-400 block">Borrow Limit</span>
                            <span className="font-semibold font-mono text-on-surface dark:text-white text-[11px]">
                              {amountLabel}
                            </span>
                          </div>
                        </div>

                        {/* Footer: Prominent Full-Width Apply CTA */}
                        <div className="pt-1 border-t border-outline-variant/30">
                          <button
                            type="button"
                            onClick={() => openLoanModalWithProduct(prod)}
                            className="w-full py-2.5 px-4 rounded-2xl bg-primary text-white hover:bg-primary/90 dark:bg-secondary dark:text-neutral-950 dark:hover:bg-secondary/90 font-extrabold text-sm transition-all active:scale-[0.98] cursor-pointer shadow-sm flex items-center justify-center gap-2 group-hover:shadow-md"
                          >
                            <span>Apply Loan</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Loan Calculator Link / Promo */}
              {/* <div className="p-4 rounded-2xl bg-gradient-to-br from-primary/5 to-secondary/10 dark:from-primary/10 dark:to-secondary/5 border border-primary/20 dark:border-secondary/20 space-y-2">
                <div className="flex items-center gap-2 text-primary dark:text-secondary">
                  <Calculator className="w-4 h-4" />
                  <span className="text-xs font-bold font-headline">Need an Estimate?</span>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Calculate monthly amortizations and compare loan options anytime.
                </p>
                <Link
                  href="/dashboard/loans"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary dark:text-secondary hover:underline pt-1"
                >
                  Go to Loan Calculator <ArrowRight className="w-3 h-3" />
                </Link>
              </div> */}
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* TRANSACTIONS MODAL OVERLAYS (ELDERLY ACCESSIBLE DESIGN) */}
        {/* ======================================================== */}
        {activeModal && mounted && createPortal(
          <div key={activeModal} className="fixed inset-0 bg-neutral-950/60 backdrop-blur-md flex items-center justify-center p-4 z-[100] animate-modal-backdrop">
            <div key={`${activeModal}-${wizardStep}`} className={`bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[95vh] animate-modal-pop ${activeModal === 'loan'
              ? (wizardStep === 3 ? 'max-w-md' : (wizardStep === 1 ? 'max-w-3xl' : 'max-w-5xl'))
              : 'max-w-xl'
              }`}>
              {/* Header */}
              <div className="px-6 py-5 border-b border-outline-variant/40 flex justify-between items-center bg-surface-container-low dark:bg-surface-container-high/40">
                <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white capitalize">
                  {activeModal === 'loan' && 'Apply for a Loan'}
                  {activeModal === 'unverified_loan' && 'Account Verification Required'}
                  {activeModal === 'investment' && 'Add Share Capital'}
                  {activeModal === 'appointment' && 'Book Office Appointment'}
                  {activeModal === 'welcome' && (wizardStep === 1 ? 'Welcome to Coop Sync!' : wizardStep === 2 ? 'Set Your Investment Goal' : 'Account Verification Required')}
                </h3>
                {!(activeModal === 'welcome' && wizardStep === 1) && (
                  <button
                    onClick={() => {
                      if (activeModal === 'welcome' && user?.profile?.id) {
                        sessionStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                        localStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                      }
                      closeModal();
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto flex-1 space-y-6">
                {modalError && (
                  <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-sm font-semibold flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* ----------------- UNVERIFIED LOAN WARNING MODAL ----------------- */}
                {activeModal === 'unverified_loan' && (
                  <div className="space-y-6 text-center py-2">
                    <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto ring-8 ring-amber-500/5">
                      <Lock className="w-8 h-8" />
                    </div>
                    <div className="space-y-2">
                      <h4 className="font-headline font-extrabold text-xl text-on-surface dark:text-white">
                        Profile Verification Required
                      </h4>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto leading-relaxed font-medium">
                        Your profile is pending review. Please complete and submit your profile details on your Profile page for administrator approval to unlock loan applications.
                      </p>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                      <button
                        onClick={() => {
                          closeModal();
                          router.push('/dashboard/profile');
                        }}
                        className="w-full sm:w-auto px-6 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold rounded-2xl text-xs shadow-md hover:opacity-90 transition-all cursor-pointer"
                      >
                        Go to Profile Verification
                      </button>
                      <button
                        onClick={closeModal}
                        className="w-full sm:w-auto px-6 py-3 border border-outline-variant/65 text-neutral-700 dark:text-neutral-300 font-bold rounded-2xl text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}

                {/* ----------------- LOAN WIZARD ----------------- */}
                {activeModal === 'loan' && (
                  <div className="space-y-6">
                    {/* Step Indicators */}
                    <div className="flex items-center justify-center gap-4 text-xs font-bold text-neutral-500">
                      <span className={`${wizardStep === 1 ? 'text-primary dark:text-secondary' : 'text-neutral-400'}`}>1. Choose Product</span>
                      <span className="text-neutral-300">&bull;&bull;&bull;</span>
                      <span className={`${wizardStep === 2 ? 'text-primary dark:text-secondary' : 'text-neutral-400'}`}>2. Amount & Term</span>
                      <span className="text-neutral-300">&bull;&bull;&bull;</span>
                      <span className={`${wizardStep === 3 ? 'text-primary dark:text-secondary' : 'text-neutral-400'}`}>3. Confirmation</span>
                    </div>

                    {/* Step 1: Choose Product */}
                    {wizardStep === 1 && (() => {
                      const activeRegularCount = memberMetrics?.loans?.active_regular_count || 0;
                      const activeStlCount = memberMetrics?.loans?.active_stl_count || 0;
                      const activeSpecialCount = memberMetrics?.loans?.active_special_count || 0;
                      const hasStl1MonthRepayment = memberMetrics?.loans?.has_stl_with_1month_repayment || false;
                      const isRegularLocked = selectedLoanCategory === LOAN_CATEGORIES.REGULAR && activeRegularCount >= 1;
                      const isStlLocked = selectedLoanCategory === LOAN_CATEGORIES.STL && activeStlCount >= 3 && !hasStl1MonthRepayment;
                      const isSpecialLocked = selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && !isCalamityDeclared;

                      let categoryProducts = products.filter(p => getProductCategory(p.name, p.category) === selectedLoanCategory);

                      // If State of Calamity is declared, guarantee Calamity Loan product exists under Special Loan category
                      if (selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && isCalamityDeclared && !categoryProducts.some(p => p.name.toLowerCase().includes('calamity'))) {
                        const calamityFallback: any = {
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

                      return (
                        <div className="space-y-4">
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
                                      if (label === LOAN_CATEGORIES.SPECIAL && isCalamityDeclared && !filtered.some(p => p.name.toLowerCase().includes('calamity'))) {
                                        filtered = [{
                                          id: 999999,
                                          name: 'Special Loan - Calamity Loan',
                                          interest_rate: '0.0800',
                                          term_months: 24,
                                          amortization_type: 'flat_rate',
                                          min_amount: '10000.00',
                                          max_amount: '50000.00',
                                          is_active: true
                                        }];
                                      }
                                      if (filtered.length > 0) {
                                        setSelectedProduct(filtered[0]);
                                        setLoanAmount(parseFloat(filtered[0].min_amount));
                                        setLoanTerm(filtered[0].term_months);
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

                            <div className="text-[11px] font-bold text-neutral-500/90 flex items-center gap-2 mt-2.5 bg-neutral/5 dark:bg-neutral/10 p-2 px-3.5 rounded-2xl border border-outline-variant/30">
                              <Info className="w-4 h-4 text-primary dark:text-secondary flex-shrink-0" />
                              {selectedLoanCategory === LOAN_CATEGORIES.REGULAR ? (
                                <span>Policy Limit: <strong className="text-primary dark:text-secondary font-extrabold">1 active Regular Loan</strong> <span className="text-neutral-500 dark:text-neutral-400 font-medium">(Current: {activeRegularCount} / 1)</span></span>
                              ) : selectedLoanCategory === LOAN_CATEGORIES.STL ? (
                                <span>Policy Limit: Up to <strong className="text-primary dark:text-secondary font-extrabold">3 active Short Term Loans (STLs)</strong> <span className="text-neutral-500 dark:text-neutral-400 font-medium">(Current: {activeStlCount} / 3)</span></span>
                              ) : selectedLoanCategory === LOAN_CATEGORIES.PRODUCT ? (
                                <span><strong className="text-primary dark:text-secondary font-extrabold">Product Loan</strong> finances cooperative store merchandise and product purchases.</span>
                              ) : (
                                <span><strong className="text-primary dark:text-secondary font-extrabold">Special Loan (Calamity Loan)</strong> is available during a declared State of Calamity.</span>
                              )}
                            </div>
                          </div>

                          <div className="space-y-3 pt-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400 uppercase font-label">Available Loan Products:</span>
                            </div>

                            {memberMetrics && parseFloat(memberMetrics?.balances?.share_capital || 0) === 0 && (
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
                            {isRegularLocked && (
                              <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2.5 font-semibold">
                                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                                <span>You cannot apply for a new Regular Loan because you already have an active Regular Loan.</span>
                              </div>
                            )}
                            {hasStl1MonthRepayment && selectedLoanCategory === LOAN_CATEGORIES.STL && (
                              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 rounded-2xl text-xs flex gap-2.5 font-semibold">
                                <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span><strong>STL Re-borrowing Unlocked:</strong> You are eligible to apply because at least one active STL has 1+ month of recorded repayments.</span>
                              </div>
                            )}
                            {isStlLocked && (
                              <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2.5 font-semibold">
                                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                                <span>Application limit reached (3 active STLs with no qualifying repayment).</span>
                              </div>
                            )}
                            {selectedLoanCategory === LOAN_CATEGORIES.SPECIAL && !isCalamityDeclared && (
                              <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 rounded-2xl text-xs flex gap-2.5 font-semibold">
                                <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                                <span>Calamity Loan is currently unavailable because no active State of Calamity is declared.</span>
                              </div>
                            )}

                            {categoryProducts.length === 0 ? (
                              <div className="text-center py-8 text-xs text-neutral-500 italic bg-neutral-50 dark:bg-neutral-900/40 rounded-2xl border border-dashed border-outline-variant/60">
                                No active loan products in this category.
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[460px] overflow-y-auto pr-1 pt-1">
                                {categoryProducts.map((p) => {
                                  const details = LOAN_DESCRIPTIONS[p.name] || { desc: 'Standard cooperative credit option.' };
                                  const isSelected = selectedProduct?.id === p.id;
                                  const isCalamityProduct = p.name.toLowerCase().includes('calamity');

                                  const shareCap = memberMetrics?.balances?.share_capital || 0;
                                  const histCount = memberMetrics?.loans?.historical_count || 0;
                                  const actPrincipal = parseFloat(memberMetrics?.loans?.active_principal || memberMetrics?.loans?.outstanding_balance || 0);
                                  const multiplier = histCount === 0 ? 0.8 : histCount === 1 ? 2.0 : 3.0;
                                  const calculatedCap = multiplier * shareCap;
                                  const baseLimit = calculatedCap;
                                  const remCap = Math.max(0, baseLimit - actPrincipal);

                                  const isExceedingCap = Boolean(memberMetrics) && parseFloat(p.min_amount) > remCap;
                                  const isDisabled = isRegularLocked || isStlLocked || isSpecialLocked || isExceedingCap;

                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      disabled={isDisabled}
                                      onClick={() => {
                                        if (isDisabled) return;
                                        setSelectedProduct(p);
                                        setLoanAmount(parseFloat(p.min_amount));
                                        setLoanTerm(p.term_months);
                                      }}
                                      className={`w-full p-3.5 rounded-2xl border text-left transition-all ${isDisabled
                                        ? 'border-outline-variant/40 bg-neutral-100/60 dark:bg-neutral-900/40 opacity-60 cursor-not-allowed'
                                        : isSelected
                                          ? 'border-primary bg-primary/5 dark:border-secondary dark:bg-secondary/5 ring-2 ring-primary/20 dark:ring-secondary/20 shadow-sm cursor-pointer'
                                          : 'border-outline-variant/65 bg-transparent hover:border-primary/45 dark:hover:border-secondary/45 hover:bg-neutral/5 cursor-pointer'
                                        }`}
                                    >
                                      <div className="flex justify-between items-center mb-2.5">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-bold text-on-surface dark:text-white text-sm block tracking-tight">
                                            {p.name
                                              .replace(/Short Term Loan\s*\(STL\)\s*-\s*/gi, '')
                                              .replace(/Short Term Loan\s*-\s*/gi, '')
                                              .replace(/Regular(?:\s+Loan)?\s*-\s*/gi, '')
                                              .replace(/Special Loan\s*-\s*/gi, '')
                                              .replace(/Product Loan\s*-\s*/gi, '')}
                                          </span>
                                          {isCalamityProduct && (
                                            <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${isCalamityDeclared
                                              ? 'bg-amber-500 text-white animate-pulse'
                                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                              }`}>
                                              {isCalamityDeclared ? 'Calamity Active' : 'Calamity Only'}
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

                                      {isExceedingCap ? (
                                        <p className="text-[9px] text-tertiary font-bold mt-2 flex items-center justify-center gap-1">
                                          <AlertTriangle className="w-3 h-3 inline" /> Min ₱{parseFloat(p.min_amount).toLocaleString()} exceeds remaining capacity (₱{remCap.toLocaleString()}).
                                        </p>
                                      ) : isSpecialLocked ? (
                                        <p className="text-[9px] text-amber-600 dark:text-amber-400 font-bold mt-2 flex items-center justify-center gap-1">
                                          <AlertTriangle className="w-3 h-3 inline" /> Requires active State of Calamity.
                                        </p>
                                      ) : null}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <button
                            disabled={!selectedProduct || isRegularLocked || isStlLocked || isSpecialLocked}
                            onClick={() => {
                              if (selectedProduct) {
                                const shareCapital = memberMetrics?.balances?.share_capital || 0;
                                const historicalCount = memberMetrics?.loans?.historical_count || 0;
                                const activePrincipal = parseFloat(memberMetrics?.loans?.active_principal || memberMetrics?.loans?.outstanding_balance || 0);
                                let borrowLimit = 0;
                                if (historicalCount === 0) {
                                  borrowLimit = shareCapital > 0 ? Math.max(parseFloat(selectedProduct.max_amount), 0.8 * shareCapital) : parseFloat(selectedProduct.max_amount);
                                } else if (historicalCount === 1) {
                                  borrowLimit = Math.max(parseFloat(selectedProduct.max_amount), 2.0 * shareCapital);
                                } else {
                                  borrowLimit = Math.max(parseFloat(selectedProduct.max_amount), 3.0 * shareCapital);
                                }
                                const remainingCapacity = Math.max(0, borrowLimit - activePrincipal);
                                const maxSliderCap = Math.min(parseFloat(selectedProduct.max_amount), remainingCapacity);
                                setLoanAmount(maxSliderCap);
                                setLoanTerm(selectedProduct.term_months);
                              }
                              setWizardStep(2);
                            }}
                            className="w-full mt-2 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center text-base"
                          >
                            Continue to Amount
                          </button>
                        </div>
                      );
                    })()}

                    {/* Step 2: Amount & Term Slider */}
                    {wizardStep === 2 && selectedProduct && (() => {
                      const shareCapital = memberMetrics?.balances?.share_capital || 0;
                      const historicalCount = memberMetrics?.loans?.historical_count || 0;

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

                      const activePrincipal = parseFloat(memberMetrics?.loans?.active_principal || memberMetrics?.loans?.outstanding_balance || 0);
                      const remainingCapacity = Math.max(0, borrowLimit - activePrincipal);

                      // Adjust range max and loan amount if they exceed remainingCapacity
                      const maxProductCap = parseFloat(selectedProduct.max_amount);
                      const maxSliderCap = Math.min(maxProductCap, remainingCapacity);

                      // Safeguard current slider value
                      const currentLoanAmount = Math.min(loanAmount, maxSliderCap);

                      // Co-maker is required if amount > shareCapital
                      const coMakerRequired = currentLoanAmount > shareCapital;

                      // Submit button validation: if coMakerRequired is true, name is required
                      const submitDisabled = submitting || (coMakerRequired && !coMakerName.trim());

                      return (
                        <div className="space-y-6">
                          {/* Progressive Policy Info banner */}
                          <div className="bg-primary/5 dark:bg-secondary/5 border border-primary/20 dark:border-secondary/20 rounded-3xl p-5 space-y-2">
                            <div className="flex items-center gap-2 font-bold text-sm text-primary dark:text-secondary">
                              <Info className="w-5 h-5" /> Progressive Loan Limit
                            </div>
                            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                              Borrowing tier: <strong className="text-on-surface dark:text-white font-bold">{tierName}</strong>.
                              Based on <strong className="text-on-surface dark:text-white font-bold">{formatCurrency(shareCapital)}</strong> Share Capital,
                              your borrowing limit is capped at <strong className="text-on-surface dark:text-white font-bold">{multiplierText} ({formatCurrency(borrowLimit)})</strong>.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Left column: Slider and Repayments */}
                            <div className="space-y-5">
                              <div className="bg-neutral/5 dark:bg-neutral/10 p-4 rounded-2xl text-center space-y-1">
                                <span className="text-xs text-neutral-600 dark:text-neutral-400 uppercase font-bold tracking-wider">Requested Loan Amount</span>
                                <div className="font-headline text-3xl font-extrabold text-primary dark:text-secondary">
                                  {formatCurrency(currentLoanAmount)}
                                </div>
                              </div>

                              {/* Large Accessible Slider */}
                              <div className="space-y-2">
                                <label className="text-xs font-bold text-neutral-600 dark:text-neutral-400 flex justify-between">
                                  <span>Adjust Amount:</span>
                                  <span>Min: {formatCurrency(Math.min(parseFloat(selectedProduct.min_amount), maxSliderCap))}</span>
                                </label>
                                <input
                                  type="range"
                                  min={Math.min(parseFloat(selectedProduct.min_amount), maxSliderCap)}
                                  max={maxSliderCap}
                                  step="1000"
                                  value={currentLoanAmount}
                                  onChange={(e) => setLoanAmount(parseFloat(e.target.value))}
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
                                    <span>{loanTerm} {loanTerm === 1 ? 'Month' : 'Months'}</span>
                                  </label>
                                  <input
                                    type="range"
                                    min="1"
                                    max={selectedProduct.term_months}
                                    step="1"
                                    value={loanTerm}
                                    onChange={(e) => setLoanTerm(parseInt(e.target.value, 10))}
                                    className="w-full h-3 bg-neutral-200 dark:bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-primary dark:accent-secondary"
                                  />
                                  <div className="text-right text-xs font-bold text-neutral-600 dark:text-neutral-400">
                                    Max Term: {selectedProduct.term_months} {selectedProduct.term_months === 1 ? 'Month' : 'Months'}
                                  </div>
                                </div>
                              )}

                              {/* Estimated Repayment Math block */}
                              <div className="border border-outline-variant/65 rounded-2xl p-4 space-y-2 text-sm bg-surface-container-low">
                                <h5 className="font-bold text-on-surface dark:text-white border-b border-outline-variant/30 pb-1.5 mb-2">Estimated Monthly Repayments</h5>
                                <div className="flex justify-between text-xs">
                                  <span className="text-neutral-600 dark:text-neutral-400">Loan Product</span>
                                  <span className="font-semibold">{selectedProduct.name}</span>
                                </div>
                                <div className="flex justify-between text-xs">
                                  <span className="text-neutral-600 dark:text-neutral-400">Amortization Method</span>
                                  <span className="font-semibold uppercase">{selectedProduct.amortization_type.replace('_', ' ')}</span>
                                </div>
                                <div className="flex justify-between text-xs">
                                  <span className="text-neutral-600 dark:text-neutral-400">Duration Term</span>
                                  <span className="font-semibold">{loanTerm} {loanTerm === 1 ? 'Month' : 'Months'}</span>
                                </div>
                                <div className="flex justify-between text-xs">
                                  <span className="text-neutral-600 dark:text-neutral-400">Interest Rate</span>
                                  <span className="font-semibold">
                                    {selectedProduct?.interest_rate ? `${(parseFloat(selectedProduct.interest_rate) * 100).toFixed(1)}% monthly` : '2.0% monthly'}
                                  </span>
                                </div>
                                <div className="flex justify-between pt-2 border-t border-outline-variant/20 font-bold text-base text-primary dark:text-secondary">
                                  <span>Est. Month 1 Due</span>
                                  <span>
                                    {formatCurrency(
                                      (() => {
                                        const rate = selectedProduct?.interest_rate ? parseFloat(selectedProduct.interest_rate) : 0.02;
                                        if (selectedProduct.amortization_type === 'flat_rate') {
                                          return (currentLoanAmount + (currentLoanAmount * rate * loanTerm)) / loanTerm;
                                        } else {
                                          // Diminishing straight-line principal Month 1 payment
                                          return (currentLoanAmount / loanTerm) + (currentLoanAmount * rate);
                                        }
                                      })()
                                    )}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Right column: Co-Maker & Requirements info */}
                            <div className="space-y-5">
                              {coMakerRequired ? (
                                <div className="p-5 border border-amber-500/20 dark:border-amber-400/20 bg-amber-500/5 dark:bg-amber-400/5 rounded-3xl space-y-4">
                                  <div className="flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide">
                                    <Users className="w-5 h-5" /> Co-Maker Required
                                  </div>
                                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                                    Your requested loan of <strong className="text-on-surface dark:text-white font-bold">{formatCurrency(currentLoanAmount)}</strong> exceeds your Share Capital collateral (<strong className="text-on-surface dark:text-white font-bold">{formatCurrency(shareCapital)}</strong>).
                                    Please supply a co-maker to guarantee the outstanding amount.
                                  </p>
                                  <div className="space-y-3 pt-2">
                                    <div className="space-y-1">
                                      <label className="text-xs font-bold text-neutral-600 dark:text-neutral-400">Co-Maker Full Name *</label>
                                      <input
                                        type="text"
                                        required
                                        value={coMakerName}
                                        onChange={(e) => setCoMakerName(e.target.value)}
                                        placeholder="Full name of cooperative member"
                                        className="w-full px-4 py-3 rounded-2xl border border-outline-variant/65 bg-white dark:bg-surface-container-high/40 text-sm text-on-surface dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-xs font-bold text-neutral-600 dark:text-neutral-400">Co-Maker Phone/Contact</label>
                                      <input
                                        type="tel"
                                        value={coMakerPhone}
                                        onChange={(e) => setCoMakerPhone(e.target.value)}
                                        placeholder="Mobile phone number"
                                        className="w-full px-4 py-3 rounded-2xl border border-outline-variant/65 bg-white dark:bg-surface-container-high/40 text-sm text-on-surface dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                                      />
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="p-5 border border-green-500/20 dark:border-green-400/20 bg-green-500/5 dark:bg-green-400/5 rounded-3xl space-y-3 flex flex-col justify-center h-full">
                                  <div className="flex items-center gap-2 text-sm font-bold text-green-600 dark:text-green-400 uppercase tracking-wide">
                                    <ShieldCheck className="w-5 h-5" /> Fully Collateralized
                                  </div>
                                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                                    Your requested loan is fully covered by your current Share Capital of <strong className="text-on-surface dark:text-white font-bold">{formatCurrency(shareCapital)}</strong>.
                                  </p>
                                  <p className="text-xs text-neutral-500 dark:text-neutral-500 leading-relaxed italic">
                                    No co-maker guarantee or additional assets are required for this application.
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex gap-4 pt-2 border-t border-outline-variant/30">
                            <button
                              type="button"
                              onClick={() => setWizardStep(1)}
                              className="flex-1 py-3.5 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-on-surface dark:text-white rounded-2xl font-bold transition-colors cursor-pointer text-center"
                            >
                              Back to Categories
                            </button>
                            <button
                              type="button"
                              disabled={submitDisabled}
                              onClick={() => {
                                handleApplyLoan();
                              }}
                              className="flex-1 py-3.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center shadow-md"
                            >
                              {submitting ? 'Submitting...' : 'Submit Application'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Step 3: Success Screen */}
                    {wizardStep === 3 && successData && (
                      <div className="text-center space-y-4 py-4">
                        <div className="w-16 h-16 bg-primary/20 dark:bg-secondary/20 text-primary dark:text-secondary rounded-full flex items-center justify-center mx-auto mb-2 text-2xl font-bold">
                          ✓
                        </div>
                        <h4 className="font-headline font-bold text-xl text-on-surface dark:text-white">Loan Application Submitted!</h4>
                        {successData?.laf_no && (
                          <div className="py-1">
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-mono text-base font-bold border border-primary/25 shadow-xs">
                              <FileText className="w-4 h-4" />
                              LAF #{successData.laf_no}
                            </span>
                          </div>
                        )}
                        <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-sm mx-auto">
                          Your application has been received with status <strong className="text-primary font-bold">Pending Review</strong>. Please visit the UC-Coop Office to complete physical requirements.
                        </p>
                        <div className="pt-4">
                          <button
                            onClick={closeModal}
                            className="px-8 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity cursor-pointer shadow"
                          >
                            Back to Overview
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ----------------- INVESTMENT WIZARD ----------------- */}
                {activeModal === 'investment' && (
                  <div className="space-y-6">
                    {/* Step 1: Placement Details & Payment Channel */}
                    {wizardStep === 1 && (
                      <div className="space-y-6">
                        {/* Selected Type summary banner */}
                        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-outline-variant/50 rounded-2xl text-xs">
                          <div>
                            <span className="text-neutral-500 block">Deposit Type</span>
                            <span className="font-bold font-headline text-on-surface dark:text-white capitalize">
                              Share Capital Deposit
                            </span>
                          </div>
                        </div>

                        {/* Amount Input */}
                        <div className="space-y-2">
                          <label className="text-sm font-bold text-neutral-600 dark:text-neutral-400">
                            Deposit Amount (₱):
                          </label>
                          <input
                            type="number"
                            placeholder="e.g. 5000"
                            value={investmentAmount}
                            onChange={(e) => setInvestmentAmount(e.target.value)}
                            className="w-full px-4 py-3 border border-outline-variant/65 rounded-2xl bg-transparent font-bold text-lg focus:outline-none focus:border-primary"
                          />
                        </div>

                        {/* Payment Channel Options */}
                        <div className="space-y-3">
                          <label className="text-sm font-bold text-neutral-600 dark:text-neutral-400">Select Deposit Channel:</label>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod('gcash');
                                setPaymentRefNo('');
                              }}
                              className={`p-3.5 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${paymentMethod === 'gcash'
                                ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                                : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                                }`}
                            >
                              <WalletCards className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                              <div>
                                <span className="font-bold text-xs block">GCash</span>
                                <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">GCash mobile wallet</span>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod('bank_transfer');
                                setPaymentRefNo('');
                              }}
                              className={`p-3.5 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${paymentMethod === 'bank_transfer'
                                ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                                : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                                }`}
                            >
                              <Building className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                              <div>
                                <span className="font-bold text-xs block">Bank Transfer</span>
                                <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">BDO bank deposit</span>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod('payroll');
                                setPaymentRefNo('');
                              }}
                              className={`p-3.5 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${paymentMethod === 'payroll'
                                ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                                : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                                }`}
                            >
                              <Lock className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                              <div>
                                <span className="font-bold text-xs block">Salary Deduction</span>
                                <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">Upcoming payroll deduction</span>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod('otc');
                                setPaymentRefNo('');
                              }}
                              className={`p-3.5 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${paymentMethod === 'otc'
                                ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                                : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                                }`}
                            >
                              <Users className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                              <div>
                                <span className="font-bold text-xs block">Hand-in</span>
                                <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">Cash payment at office</span>
                              </div>
                            </button>
                          </div>
                        </div>

                        {/* Salary Deduction Cutoff Schedule Options */}
                        {paymentMethod === 'payroll' && (
                          <div className="p-3.5 border border-outline-variant/65 rounded-xl bg-neutral/5 space-y-2.5 text-xs animate-in fade-in duration-200">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-neutral-700 dark:text-neutral-300">
                                Select Payroll Cutoff:
                              </span>
                              <span className="text-[10px] font-mono uppercase bg-primary/10 dark:bg-secondary/10 text-primary dark:text-secondary px-2 py-0.5 rounded-full font-extrabold">
                                {salaryDeductionMode === 'SD' ? '15th Cutoff' : salaryDeductionMode === 'SD30' ? '30th Cutoff' : '15th & 30th Cutoffs'}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              {/* SD Card */}
                              <button
                                type="button"
                                onClick={() => setSalaryDeductionMode('SD')}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${salaryDeductionMode === 'SD'
                                  ? 'bg-primary/10 dark:bg-secondary/10 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20 shadow-sm'
                                  : 'border-outline-variant/65 bg-white dark:bg-surface-container-high hover:border-neutral/40'
                                  }`}
                              >
                                <div className="flex items-center justify-between w-full">
                                  <span className="font-extrabold text-xs text-on-surface dark:text-white">SD</span>
                                  <span className="text-[9px] font-bold text-primary dark:text-secondary bg-primary/10 dark:bg-secondary/10 px-1.5 py-0.5 rounded">15th</span>
                                </div>
                                <span className="text-[9px] text-neutral-500 dark:text-neutral-400 block leading-tight mt-1">
                                  Deducted every 15th of the month
                                </span>
                              </button>

                              {/* SD30 Card */}
                              <button
                                type="button"
                                onClick={() => setSalaryDeductionMode('SD30')}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${salaryDeductionMode === 'SD30'
                                  ? 'bg-primary/10 dark:bg-secondary/10 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20 shadow-sm'
                                  : 'border-outline-variant/65 bg-white dark:bg-surface-container-high hover:border-neutral/40'
                                  }`}
                              >
                                <div className="flex items-center justify-between w-full">
                                  <span className="font-extrabold text-xs text-on-surface dark:text-white">SD30</span>
                                  <span className="text-[9px] font-bold text-primary dark:text-secondary bg-primary/10 dark:bg-secondary/10 px-1.5 py-0.5 rounded">30th</span>
                                </div>
                                <span className="text-[9px] text-neutral-500 dark:text-neutral-400 block leading-tight mt-1">
                                  Deducted every 30th of the month
                                </span>
                              </button>

                              {/* SD2 Card */}
                              <button
                                type="button"
                                onClick={() => setSalaryDeductionMode('SD2')}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${salaryDeductionMode === 'SD2'
                                  ? 'bg-primary/10 dark:bg-secondary/10 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20 shadow-sm'
                                  : 'border-outline-variant/65 bg-white dark:bg-surface-container-high hover:border-neutral/40'
                                  }`}
                              >
                                <div className="flex items-center justify-between w-full">
                                  <span className="font-extrabold text-xs text-on-surface dark:text-white">SD2</span>
                                  <span className="text-[9px] font-bold text-primary dark:text-secondary bg-primary/10 dark:bg-secondary/10 px-1.5 py-0.5 rounded">15 & 30</span>
                                </div>
                                <span className="text-[9px] text-neutral-500 dark:text-neutral-400 block leading-tight mt-1">
                                  Deducted every 15th and 30th
                                </span>
                              </button>
                            </div>

                            <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                              {salaryDeductionMode === 'SD' && 'ℹ️ Deduction will be scheduled on the 15th-day payroll cutoff.'}
                              {salaryDeductionMode === 'SD30' && 'ℹ️ Deduction will be scheduled on the 30th-day / end-of-month payroll cutoff.'}
                              {salaryDeductionMode === 'SD2' && 'ℹ️ Deduction will be split and scheduled across both 15th & 30th payroll cutoffs.'}
                            </p>
                          </div>
                        )}

                        {/* GCash Details */}
                        {paymentMethod === 'gcash' && (
                          <div className="p-3.5 border border-outline-variant/65 rounded-xl bg-neutral/5 space-y-2 text-xs">
                            <div className="flex justify-between items-center font-bold">
                              <span>GCash Account Name:</span>
                              <span className="text-on-surface dark:text-white font-extrabold">Michelle Pable</span>
                            </div>
                            <div className="flex justify-between items-center font-bold">
                              <span>Co-op GCash Number:</span>
                              <span className="font-mono text-primary dark:text-secondary font-extrabold">09498664041</span>
                            </div>
                            <input
                              type="text"
                              placeholder="Enter GCash Reference No. (e.g. 10029384)"
                              value={paymentRefNo}
                              onChange={(e) => setPaymentRefNo(e.target.value)}
                              className="w-full px-3 py-2 border border-outline-variant/65 rounded-lg bg-white dark:bg-surface-container-high text-xs font-mono font-bold focus:outline-none focus:border-primary"
                            />
                          </div>
                        )}

                        {/* Bank Transfer Details */}
                        {paymentMethod === 'bank_transfer' && (
                          <div className="p-3.5 border border-outline-variant/65 rounded-xl bg-neutral/5 dark:bg-surface-container space-y-2.5 text-xs">
                            <div className="space-y-1 pb-1 border-b border-outline-variant/30">
                              <div className="text-[10px] uppercase font-bold tracking-wider text-neutral-500 dark:text-neutral-400">
                                Account Name:
                              </div>
                              <div className="font-semibold text-on-surface dark:text-white text-xs leading-snug">
                                UNIVERSITY OF CEBU - METC MULTIPURPOSE COOPERATIVE (UC-METC MPC)
                              </div>
                            </div>
                            <div className="flex justify-between items-center font-bold pt-0.5">
                              <span className="text-neutral-600 dark:text-neutral-400">BDO Account No:</span>
                              <span className="font-mono text-primary dark:text-secondary font-extrabold tracking-wider text-sm">007050082810</span>
                            </div>
                            <input
                              type="text"
                              placeholder="Enter Bank Deposit/Ref No. (e.g. BDO-98213)"
                              value={paymentRefNo}
                              onChange={(e) => setPaymentRefNo(e.target.value)}
                              className="w-full px-3 py-2 border border-outline-variant/65 rounded-lg bg-white dark:bg-surface-container-high text-xs font-mono font-bold focus:outline-none focus:border-primary text-on-surface dark:text-white"
                            />
                          </div>
                        )}

                        {/* Buttons */}
                        <div className="flex gap-3 pt-2">
                          <button
                            type="button"
                            onClick={closeModal}
                            className="flex-1 py-3 bg-neutral/10 hover:bg-neutral/15 dark:bg-neutral/20 dark:hover:bg-neutral/25 text-on-surface dark:text-white rounded-2xl font-bold transition-colors cursor-pointer text-center text-sm"
                          >
                            Cancel
                          </button>

                          <button
                            disabled={submitting || !investmentAmount}
                            onClick={handleInitiateInvestment}
                            className="flex-1 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center text-sm shadow-md"
                          >
                            {submitting ? 'Processing...' : 'Confirm Capital Placement'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Step 2: Success Screen */}
                    {wizardStep === 2 && successData && (
                      <div className="space-y-5 text-center py-2">
                        <div className="w-16 h-16 bg-primary/20 dark:bg-secondary/20 text-primary dark:text-secondary rounded-full flex items-center justify-center mx-auto mb-2 text-2xl font-bold">
                          ✓
                        </div>
                        <h4 className="font-headline font-bold text-xl text-on-surface dark:text-white">Capital Placement Submitted!</h4>

                        {/* Reference Ticket info */}
                        <div className="p-5 border border-dashed border-outline-variant rounded-2xl bg-neutral/5 text-left space-y-2.5 max-w-sm mx-auto">
                          <div className="flex justify-between text-xs">
                            <span className="text-neutral-500 font-bold uppercase">Placement Type:</span>
                            <span className="font-bold uppercase text-primary dark:text-secondary">
                              Share Capital (CBU)
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-neutral-500 font-bold uppercase">Payment Channel:</span>
                            <span className="font-bold uppercase text-on-surface dark:text-white">
                              {paymentMethod === 'gcash'
                                ? 'GCash'
                                : paymentMethod === 'bank_transfer'
                                  ? 'Bank Transfer'
                                  : paymentMethod === 'payroll'
                                    ? `Salary Deduction (${salaryDeductionMode})`
                                    : 'Hand-in'}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-neutral-500 font-bold uppercase">Reference Code:</span>
                            <span className="font-mono font-bold text-sm tracking-wider text-on-surface dark:text-white">{successData.reference_code}</span>
                          </div>
                          {paymentRefNo && (
                            <div className="flex justify-between text-xs">
                              <span className="text-neutral-500 font-bold uppercase">Payment Ref No:</span>
                              <span className="font-mono font-bold text-xs text-on-surface dark:text-white">{paymentRefNo}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-xs pt-1 border-t border-outline-variant/30">
                            <span className="text-neutral-500 font-bold uppercase">Amount Credited:</span>
                            <span className="font-extrabold text-base text-primary dark:text-secondary">{formatCurrency(successData.amount)}</span>
                          </div>
                        </div>

                        <div className="text-xs text-neutral-600 dark:text-neutral-400 space-y-1.5 max-w-md mx-auto pt-2">
                          <p className="font-semibold text-on-surface dark:text-white">What happens next?</p>
                          {paymentMethod === 'payroll' ? (
                            <p>
                              Our payroll administrator will reflect this deduction under{' '}
                              <strong className="text-primary dark:text-secondary font-bold">{salaryDeductionMode}</strong> (
                              {salaryDeductionMode === 'SD'
                                ? '15th Cutoff'
                                : salaryDeductionMode === 'SD30'
                                  ? '30th Cutoff'
                                  : '15th & 30th Cutoffs'}
                              ) on your upcoming payroll slip. Once validated, your ledger balance will be credited.
                            </p>
                          ) : paymentMethod === 'otc' ? (
                            <p>Hand-in your cash payment and present the Reference Code <strong>{successData.reference_code}</strong> to the cooperative cashier to settle your payment.</p>
                          ) : (
                            <p>Our cooperative admin will verify your reference code <strong>{paymentRefNo}</strong>. Your Share Capital & Dividend tracker will update once confirmed.</p>
                          )}
                        </div>

                        <div className="pt-4">
                          <button
                            onClick={closeModal}
                            className="px-8 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity cursor-pointer text-sm"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ----------------- APPOINTMENT WIZARD ----------------- */}
                {activeModal === 'appointment' && (
                  <div className="space-y-6">
                    {wizardStep === 1 && (
                      <div className="space-y-5">
                        {/* Purpose Selection */}
                        <div className="space-y-2">
                          <label className="text-sm font-bold text-neutral-600 dark:text-neutral-400">Purpose of Consultation:</label>
                          <AnimatedSelect
                            value={appointmentPurpose}
                            onChange={(val) => {
                              setAppointmentPurpose(val);
                              if (val !== 'Other / Specify Reason') {
                                setAppointmentReason('');
                              }
                            }}
                            options={[
                              { value: 'Discuss a Loan Application', label: 'Discuss a Loan Application' },
                              { value: 'System Inquiries', label: 'System Inquiries' },
                              { value: 'General Cooperative Inquiry', label: 'General Cooperative Inquiry' },
                              { value: 'Other / Specify Reason', label: 'Other / Specify Reason' }
                            ]}
                          />
                        </div>

                        {/* Specific Reason for Appointment (Only shown when "Other / Specify Reason" is selected) */}
                        {appointmentPurpose === 'Other / Specify Reason' && (
                          <div className="space-y-2 animate-fade-in">
                            <label className="text-sm font-bold text-neutral-600 dark:text-neutral-400">
                              Specific Reason for Appointment *
                            </label>
                            <textarea
                              required
                              rows={3}
                              value={appointmentReason}
                              onChange={(e) => setAppointmentReason(e.target.value)}
                              placeholder="Please specify your detailed reason for booking an appointment..."
                              className="w-full px-4 py-3 border border-outline-variant/65 rounded-2xl bg-transparent focus:outline-none focus:border-primary dark:focus:border-secondary text-sm font-medium text-on-surface dark:text-white placeholder-neutral-400"
                            />
                          </div>
                        )}

                        {/* Date Selection */}
                        <div className="space-y-2">
                          <label className="text-sm font-bold text-neutral-600 dark:text-neutral-400">Select Date:</label>
                          <input
                            type="date"
                            min={tomorrowStr} // Min is tomorrow
                            value={appointmentDate}
                            onChange={(e) => setAppointmentDate(e.target.value)}
                            className="w-full px-4 py-3 border border-outline-variant/65 rounded-2xl bg-transparent focus:outline-none focus:border-primary text-base font-medium"
                          />
                        </div>

                        {/* Time Slot Toggle */}
                        <div className="space-y-2">
                          <label className="text-sm font-bold text-neutral-600 dark:text-neutral-400 font-label">Select Preferred Schedule Time:</label>
                          <div className="grid grid-cols-2 gap-4">
                            <button
                              type="button"
                              onClick={() => setAppointmentSlot('morning')}
                              className={`py-3 rounded-2xl border font-bold text-sm text-center transition-all ${appointmentSlot === 'morning'
                                ? 'border-primary bg-primary/5 dark:border-secondary dark:bg-secondary/5 ring-2 ring-primary/25 dark:ring-secondary/25'
                                : 'border-outline-variant/65'
                                }`}
                            >
                              Morning (8:00 AM - 12:00 PM)
                            </button>

                            <button
                              type="button"
                              onClick={() => setAppointmentSlot('afternoon')}
                              className={`py-3 rounded-2xl border font-bold text-sm text-center transition-all ${appointmentSlot === 'afternoon'
                                ? 'border-primary bg-primary/5 dark:border-secondary dark:bg-secondary/5 ring-2 ring-primary/25 dark:ring-secondary/25'
                                : 'border-outline-variant/65'
                                }`}
                            >
                              Afternoon (1:00 PM - 5:00 PM)
                            </button>
                          </div>
                        </div>

                        <button
                          disabled={submitting || !appointmentDate || (appointmentPurpose === 'Other / Specify Reason' && !appointmentReason.trim())}
                          onClick={handleBookAppointment}
                          className="w-full mt-4 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer text-center text-base"
                        >
                          {submitting ? 'Booking...' : 'Confirm Appointment Booking'}
                        </button>
                      </div>
                    )}

                    {/* Step 3: Success Screen */}
                    {wizardStep === 3 && successData && (
                      <div className="text-center space-y-4 py-4">
                        <div className="w-16 h-16 bg-primary/20 dark:bg-secondary/20 text-primary dark:text-secondary rounded-full flex items-center justify-center mx-auto mb-2 text-2xl font-bold">
                          ✓
                        </div>
                        <h4 className="font-headline font-bold text-xl text-on-surface dark:text-white">Appointment Scheduled!</h4>
                        <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-sm mx-auto">
                          Your appointment for <strong className="text-on-surface dark:text-white font-semibold">{successData.purpose}</strong> has been successfully booked on <strong className="text-on-surface dark:text-white font-semibold">{successData.appointment_date}</strong> ({successData.time_slot}).
                        </p>
                        <div className="pt-4">
                          <button
                            onClick={closeModal}
                            className="px-8 py-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-2xl font-bold hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            Finish
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ----------------- WELCOME & GOAL SETTING WIZARD ----------------- */}
                {activeModal === 'welcome' && (
                  <div className="space-y-6">
                    {wizardStep === 1 && (
                      <div className="space-y-4 text-center py-4">
                        <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary flex items-center justify-center mb-2">
                          <Sparkles className="w-8 h-8" />
                        </div>
                        <h4 className="font-headline font-extrabold text-xl text-primary dark:text-secondary">
                          Hello, {user?.profile?.first_name || 'Member'}!
                        </h4>
                        <p className="text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed max-w-md mx-auto">
                          Welcome to the UC-METC Cooperative Loan Monitoring System.
                          We are excited to help you track your share capital, loan balance, and loan applications in one unified, secure platform.
                        </p>
                        <div className="pt-4">
                          <button
                            onClick={() => setWizardStep(2)}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold text-sm hover:opacity-95 transition-all shadow-md active:scale-95 cursor-pointer"
                          >
                            <span>Get Started</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {wizardStep === 2 && (
                      <div className="space-y-5">
                        <p className="text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed">
                          Setting an investment milestone goal helps you visualize and track your accumulated share capital. Once your investment hits 100% of your milestone goal, our Coop Office will be automatically notified to coordinate payout or rollover options.
                        </p>

                        <div className="space-y-2">
                          <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                            Your Target Investment Goal (PHP)
                          </label>
                          <div className="relative rounded-2xl border border-outline-variant/60 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 overflow-hidden bg-neutral-50 dark:bg-neutral-900 transition-all">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 font-bold">₱</span>
                            <input
                              type="number"
                              min={5000}
                              max={150000}
                              value={newGoalAmount}
                              onChange={(e) => setNewGoalAmount(e.target.value)}
                              placeholder="e.g. 5000"
                              className="w-full bg-transparent pl-8 pr-4 py-3 text-sm font-bold text-on-surface dark:text-white focus:outline-none placeholder-neutral-400"
                            />
                          </div>
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-bold px-1">
                            Min: ₱5,000 | Max: ₱150,000
                          </p>
                        </div>

                        <div className="pt-3 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              if (user?.profile?.id) {
                                sessionStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                                localStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                              }
                              setModalError(null);
                              setWizardStep(3);
                            }}
                            className="flex-1 py-3 px-4 rounded-2xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-bold text-sm transition-all active:scale-95 cursor-pointer text-center"
                          >
                            Skip for Now
                          </button>
                          <button
                            onClick={async () => {
                              const goalVal = parseFloat(newGoalAmount);
                              if (isNaN(goalVal) || goalVal < 5000 || goalVal > 150000) {
                                setModalError('Milestone target goal must be between ₱5,000 and ₱150,000.');
                                return;
                              }
                              setSubmitting(true);
                              setModalError(null);
                              try {
                                const memberId = user?.profile?.id;
                                const response = await api.patch(`/members/${memberId}/milestone-goal`, {
                                  investment_goal: goalVal
                                });
                                setMemberMetrics((prev: any) => prev ? {
                                  ...prev,
                                  investment_goal: response.data.data.investment_goal
                                } : null);
                                setWizardStep(3);
                              } catch (err: any) {
                                setModalError(err.response?.data?.error?.message || 'Failed to save milestone goal.');
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            disabled={submitting}
                            className="flex-1 py-3 px-4 rounded-2xl bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold text-sm hover:opacity-95 transition-all active:scale-95 shadow-md disabled:opacity-50 cursor-pointer text-center"
                          >
                            {submitting ? 'Saving...' : 'Save & Continue'}
                          </button>
                        </div>
                      </div>
                    )}

                    {wizardStep === 3 && (
                      <div className="space-y-5 text-center py-4">
                        <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2">
                          <ShieldCheck className="w-8 h-8" />
                        </div>
                        <h4 className="font-headline font-extrabold text-xl text-amber-600 dark:text-amber-400">
                          Complete Your Profile Verification
                        </h4>

                        <div className="text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed space-y-3 text-left">
                          <p>
                            To unlock loan privileges, you must fill out your <strong>full credentials</strong>. You will only be allowed to apply for loans and invest once your account has been fully verified.
                          </p>
                          <p>
                            Please note that verification may take up to <strong>24 hours</strong> as our administrators must manually review your submitted credentials.
                          </p>
                          <p>
                            Once fully verified, you can apply for loans and invest. Your maximum loanable amount will be calculated based on your total <strong>Share Capital</strong> balance.
                          </p>
                        </div>

                        <div className="pt-4 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              if (user?.profile?.id) {
                                sessionStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                                localStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                              }
                              closeModal();
                            }}
                            className="flex-1 py-3 px-4 rounded-2xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-bold text-sm transition-all active:scale-95 cursor-pointer text-center"
                          >
                            Go to Dashboard
                          </button>
                          <button
                            onClick={() => {
                              if (user?.profile?.id) {
                                sessionStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                                localStorage.setItem(`skip_goal_${user.profile.id}`, 'true');
                              }
                              closeModal();
                              router.push('/dashboard/profile');
                            }}
                            className="flex-1 py-3 px-4 rounded-2xl bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold text-sm hover:opacity-95 transition-all active:scale-95 shadow-md cursor-pointer text-center"
                          >
                            Verify Profile Now
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* ======================================================== */}
        {/* VIEW ALL LOAN PRODUCTS DIRECTORY MODAL                   */}
        {/* ======================================================== */}
        {isProductsCatalogModalOpen && (mounted || typeof window !== 'undefined') && createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="loan-catalog-modal-title"
            onClick={() => setIsProductsCatalogModalOpen(false)}
            className="fixed inset-0 bg-neutral-950/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 z-[110] animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-modal-pop"
            >
              {/* Header */}
              <div className="px-6 py-5 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container-low dark:bg-surface-container-high/40">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary shadow-xs">
                    <Banknote className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 id="loan-catalog-modal-title" className="font-headline font-bold text-lg text-on-surface dark:text-white">
                      Loan Products Directory
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Comprehensive catalog of credit facilities, interest rates, and borrowing terms
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsProductsCatalogModalOpen(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-neutral-200/60 dark:hover:bg-neutral-800 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none"
                  aria-label="Close loan products catalog modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Filter & Search Bar */}
              <div className="p-4 sm:px-6 border-b border-outline-variant/30 bg-neutral-50/50 dark:bg-neutral-900/30 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search products by title, type, or term..."
                    className="w-full pl-10 pr-9 py-2 text-xs rounded-xl bg-white dark:bg-surface-container-high border border-outline-variant/60 focus:border-primary dark:focus:border-secondary focus:ring-1 focus:ring-primary dark:focus:ring-secondary text-on-surface dark:text-white outline-none transition-all placeholder:text-neutral-400"
                  />
                  {catalogSearch && (
                    <button
                      type="button"
                      onClick={() => setCatalogSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Category Segmented Tabs */}
                <div className="flex items-center gap-1 p-1 bg-neutral-200/60 dark:bg-neutral-800/80 rounded-xl border border-outline-variant/40 text-xs font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setCatalogCategory('all')}
                    className={`py-1.5 px-3 rounded-lg transition-all text-center cursor-pointer ${catalogCategory === 'all'
                      ? 'bg-white dark:bg-surface-container-low text-primary dark:text-secondary shadow-xs font-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-on-surface dark:hover:text-white'
                      }`}
                  >
                    All ({overviewLoanProducts.length > 0 ? overviewLoanProducts.filter((p: any) => p.is_active !== false && p.is_active !== 'false').length : DEFAULT_LOAN_PRODUCTS.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogCategory('regular')}
                    className={`py-1.5 px-3 rounded-lg transition-all text-center cursor-pointer ${catalogCategory === 'regular'
                      ? 'bg-white dark:bg-surface-container-low text-primary dark:text-secondary shadow-xs font-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-on-surface dark:hover:text-white'
                      }`}
                  >
                    Regular
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogCategory('stl')}
                    className={`py-1.5 px-3 rounded-lg transition-all text-center cursor-pointer ${catalogCategory === 'stl'
                      ? 'bg-white dark:bg-surface-container-low text-primary dark:text-secondary shadow-xs font-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-on-surface dark:hover:text-white'
                      }`}
                  >
                    STL
                  </button>
                </div>
              </div>

              {/* Catalog Body (Grid of Cards) */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 custom-scrollbar">
                {filteredCatalogProducts.length === 0 ? (
                  <div className="py-12 text-center space-y-3 bg-neutral-50/50 dark:bg-neutral-900/20 rounded-2xl border border-dashed border-outline-variant/50 p-6">
                    <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-400 flex items-center justify-center mx-auto">
                      <Search className="w-6 h-6" />
                    </div>
                    <h4 className="font-headline font-bold text-sm text-on-surface dark:text-white">
                      No loan products found
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto">
                      No loan products match the selected criteria.
                    </p>
                    {(catalogSearch || catalogCategory !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogSearch('');
                          setCatalogCategory('all');
                        }}
                        className="px-4 py-1.5 rounded-xl bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary text-xs font-bold hover:bg-primary/20 transition-colors cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredCatalogProducts.map((prod: any) => {
                      const parsedRate = parseFloat(prod.interest_rate) || 0;
                      const displayRate = (parsedRate <= 1 ? parsedRate * 100 : parsedRate).toFixed(0);
                      const minNum = parseFloat(prod.min_amount) || 0;
                      const maxNum = parseFloat(prod.max_amount) || 0;
                      const amountLabel = minNum === maxNum
                        ? `₱${minNum.toLocaleString()} (Fixed)`
                        : `₱${minNum.toLocaleString()} - ₱${maxNum.toLocaleString()}`;
                      const prodCategory = getProductCategory(prod.name, prod.category);
                      const isSTL = prodCategory === LOAN_CATEGORIES.STL;
                      const isSpecial = prodCategory === LOAN_CATEGORIES.SPECIAL;
                      const isProduct = prodCategory === LOAN_CATEGORIES.PRODUCT;

                      return (
                        <div
                          key={prod.id}
                          className="p-5 rounded-2xl bg-neutral-50/80 dark:bg-neutral-900/60 border border-outline-variant/50 hover:border-primary/50 dark:hover:border-secondary/50 hover:shadow-md transition-all flex flex-col justify-between space-y-4 group"
                        >
                          {/* Top: Badges & Name */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${isSTL
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                : isSpecial
                                  ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20'
                                  : isProduct
                                    ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20'
                                    : 'bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary border border-primary/20 dark:border-secondary/20'
                                }`}>
                                {isSTL ? 'Short Term Loan' : isSpecial ? 'Special Loan' : isProduct ? 'Product Loan' : 'Regular Facility'}
                              </span>
                              <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-primary/10 text-primary dark:bg-secondary/15 dark:text-secondary font-mono flex items-center gap-0.5 shadow-2xs">
                                <Percent className="w-3.5 h-3.5" />
                                {displayRate}% Interest
                              </span>
                            </div>

                            <h4 className="font-headline font-bold text-sm sm:text-base text-on-surface dark:text-white group-hover:text-primary dark:group-hover:text-secondary transition-colors leading-snug">
                              {prod.name}
                            </h4>
                          </div>

                          {/* Specs Grid */}
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-white/80 dark:bg-surface-container-high/50 p-2.5 rounded-xl border border-outline-variant/30">
                              <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">Loan Term</span>
                              <span className="font-semibold text-on-surface dark:text-white">
                                {prod.term_months} {prod.term_months === 1 ? 'Month' : 'Months'}
                              </span>
                            </div>
                            <div className="bg-white/80 dark:bg-surface-container-high/50 p-2.5 rounded-xl border border-outline-variant/30">
                              <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">Borrow Limit</span>
                              <span className="font-semibold font-mono text-on-surface dark:text-white text-xs truncate block" title={amountLabel}>
                                {amountLabel}
                              </span>
                            </div>
                          </div>

                          {/* Bottom: Formula info & Apply button */}
                          <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between gap-3">
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium">
                              Formula: <strong className="text-neutral-700 dark:text-neutral-200">{prod.amortization_type === 'flat_rate' ? 'Flat Rate' : 'Diminishing'}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsProductsCatalogModalOpen(false);
                                openLoanModalWithProduct(prod);
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white hover:bg-primary/90 dark:bg-secondary dark:text-neutral-950 dark:hover:bg-secondary/90 font-bold text-xs shadow-sm hover:shadow transition-all active:scale-95 cursor-pointer"
                            >
                              <span>Apply for this Loan</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-outline-variant/40 bg-surface-container-low dark:bg-surface-container-high/30 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                <span>
                  Showing {filteredCatalogProducts.length} of {overviewLoanProducts.length > 0 ? overviewLoanProducts.filter((p: any) => p.is_active !== false && p.is_active !== 'false').length : DEFAULT_LOAN_PRODUCTS.length} credit facilities
                </span>
                <button
                  type="button"
                  onClick={() => setIsProductsCatalogModalOpen(false)}
                  className="px-5 py-2 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }

  // --- ADMIN / MANAGER VIEW ---
  const ds = dashboardSummary || {};
  const recoveryRate = ds.total_capital_ever_deployed > 0
    ? ((ds.total_repayments_collected / ds.total_capital_ever_deployed) * 100)
    : 0;

  return (
    <div className="space-y-8">
      {/* Top Header & Actions */}
      <div className="flex items-center justify-end">
        <button
          onClick={() => fetchDashboardData(true)}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface dark:bg-surface-container-high border border-outline-variant/50 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/10 transition-colors active:scale-95 disabled:opacity-50 cursor-pointer shadow-xs"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Grid Layout: Main Content (Cols 1-8) + Right Sidebar (Cols 9-12) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* MAIN DASHBOARD CONTENT COLUMN */}
        <div className="lg:col-span-8 xl:col-span-8 space-y-8">
          {/* Administrative Actions Quick-Desk */}
          <div className="p-6 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-sm space-y-4">
            <h2 className="font-headline text-base font-bold text-on-surface dark:text-white flex items-center gap-2">
              <span className="text-lg"></span> Administrative Actions Quick-Desk
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <button
                onClick={() => router.push('/dashboard/members')}
                className="flex flex-col items-center gap-2 p-4 border border-outline-variant/50 hover:border-primary/50 dark:hover:border-secondary/50 rounded-2xl text-center hover:bg-neutral/5 transition-all group active:scale-95 cursor-pointer"
              >
                <UserIcon className="w-6 h-6 text-primary dark:text-secondary group-hover:scale-115 transition-transform" />
                <span className="font-body text-xs font-bold text-on-surface dark:text-white">Register Member</span>
              </button>

              <button
                onClick={() => router.push('/dashboard/import')}
                className="flex flex-col items-center gap-2 p-4 border border-outline-variant/50 hover:border-primary/50 dark:hover:border-secondary/50 rounded-2xl text-center hover:bg-neutral/5 transition-all group active:scale-95 cursor-pointer"
              >
                <FileUp className="w-6 h-6 text-primary dark:text-secondary group-hover:scale-115 transition-transform" />
                <span className="font-body text-xs font-bold text-on-surface dark:text-white">Import Excel Data</span>
              </button>

              <button
                onClick={() => router.push('/dashboard/general-journal?tab=revolving_vouchers&action=new')}
                className="flex flex-col items-center gap-2 p-4 border border-outline-variant/50 hover:border-primary/50 dark:hover:border-secondary/50 rounded-2xl text-center hover:bg-neutral/5 transition-all group active:scale-95 cursor-pointer"
              >
                <WalletCards className="w-6 h-6 text-primary dark:text-secondary group-hover:scale-115 transition-transform" />
                <span className="font-body text-xs font-bold text-on-surface dark:text-white">Revolving Fund Vouchers</span>
              </button>

              <button
                onClick={() => router.push('/dashboard/reports')}
                className="flex flex-col items-center gap-2 p-4 border border-outline-variant/50 hover:border-primary/50 dark:hover:border-secondary/50 rounded-2xl text-center hover:bg-neutral/5 transition-all group active:scale-95 cursor-pointer"
              >
                <FileCheck className="w-6 h-6 text-primary dark:text-secondary group-hover:scale-115 transition-transform" />
                <span className="font-body text-xs font-bold text-on-surface dark:text-white">Export Reports</span>
              </button>
            </div>
          </div>

          {/* Financial Health */}
          <div className="space-y-4">
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white">Financial Health</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
              <KpiCard
                label="Total Capital Deployed"
                value={formatCurrency(ds.total_capital_ever_deployed)}
                icon={TrendingUp}
                description="Cumulative disbursed principal volume"
              />
              <KpiCard
                label="Outstanding Balance"
                value={formatCurrency(ds.total_outstanding_balance)}
                icon={TrendingDown}
                variant="danger"
                description="Remaining active credit exposure"
              />
              <KpiCard
                label="Interest Earned"
                value={formatCurrency(ds.total_interest_earned)}
                icon={Percent}
                variant="warning"
                description="Cumulative interest collected"
              />
              <KpiCard
                label="Recovery Rate"
                value={`${recoveryRate.toFixed(1)}%`}
                icon={ShieldCheck}
                variant="primary"
                description={`Recovered ${formatCurrency(ds.total_repayments_collected)}`}
              />
            </div>
          </div>

          {/* Operational Status */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white">Operational Status</h2>
              <span className="text-xs text-neutral-500 font-semibold hidden sm:inline">Click any card to filter view</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
              {/* Total Members */}
              <button
                type="button"
                onClick={() => router.push('/dashboard/members')}
                className="p-4 sm:p-5 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-xs hover:shadow-md hover:border-primary/50 dark:hover:border-secondary/50 transition-all cursor-pointer text-left w-full h-full min-h-[128px] flex flex-col justify-between group active:scale-98 focus:outline-none focus:ring-2 focus:ring-primary/20"
                title="Click to view Members Directory"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary dark:text-secondary group-hover:scale-110 transition-transform flex-shrink-0" />
                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider font-label">Total Members</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                </div>
                <div className="font-headline text-xl font-extrabold text-on-surface dark:text-white">{ds.total_member_profiles || 0}</div>
                <div className="flex items-center gap-2 mt-1.5 text-[10px]">
                  <span className="flex items-center gap-0.5 text-blue-600 dark:text-blue-400 font-semibold">{ds.regular_members || 0} Regular</span>
                  <span className="text-neutral-300 dark:text-neutral-700">•</span>
                  <span className="flex items-center gap-0.5 text-purple-600 dark:text-purple-400 font-semibold">{ds.associate_members || 0} Associate</span>
                </div>
              </button>

              {/* Active Loans */}
              <button
                type="button"
                onClick={() => router.push('/dashboard/loans?status=disbursed')}
                className="p-4 sm:p-5 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-xs hover:shadow-md hover:border-primary/50 dark:hover:border-secondary/50 transition-all cursor-pointer text-left w-full h-full min-h-[128px] flex flex-col justify-between group active:scale-98 focus:outline-none focus:ring-2 focus:ring-primary/20"
                title="Click to view Active/Disbursed Loans"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-primary dark:text-secondary group-hover:scale-110 transition-transform flex-shrink-0" />
                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider font-label">Active Loans</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                </div>
                <div className="my-auto py-1">
                  <div className="font-headline text-xl sm:text-2xl font-extrabold tabular-nums text-on-surface dark:text-white">{ds.disbursed_loans || 0}</div>
                </div>
                <div className="flex items-center gap-1.5 mt-auto pt-1.5 text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                  <span>Disbursed & performing</span>
                </div>
              </button>

              {/* Fully Paid Loans */}
              <button
                type="button"
                onClick={() => router.push('/dashboard/loans?status=fully_paid')}
                className="p-4 sm:p-5 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-xs hover:shadow-md hover:border-emerald-500/50 transition-all cursor-pointer text-left w-full h-full min-h-[128px] flex flex-col justify-between group active:scale-98 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                title="Click to view Fully Paid Loans"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-transform flex-shrink-0" />
                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider font-label">Fully Paid Loans</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                </div>
                <div className="my-auto py-1">
                  <div className="font-headline text-xl sm:text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {ds.fully_paid_loans || 0}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-auto pt-1.5 text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                  <span>Settled &amp; completed contracts</span>
                </div>
              </button>

              {/* Total Loan Contracts */}
              <button
                type="button"
                onClick={() => router.push('/dashboard/loans')}
                className="p-4 sm:p-5 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-xs hover:shadow-md hover:border-blue-500/50 transition-all cursor-pointer text-left w-full h-full min-h-[128px] flex flex-col justify-between group active:scale-98 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                title="Click to view All Loan Contracts"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-blue-500 group-hover:scale-110 transition-transform flex-shrink-0" />
                    <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider font-label">Total Loan Contracts</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                </div>
                <div className="my-auto py-1">
                  <div className="font-headline text-xl sm:text-2xl font-extrabold tabular-nums text-on-surface dark:text-white">
                    {ds.total_loans || 0}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-auto pt-1.5 text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                  <span>All recorded loan agreements</span>
                </div>
              </button>
            </div>
          </div>

          {/* Member Financial Overview Table */}
          <div className="space-y-4">
            <div className="space-y-3">
              <div>
                <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary dark:text-secondary" />
                  Member Financial Overview
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Roster overview of member share capital equity balances and active loan amounts
                </p>
              </div>

              {/* Table Toolbar: Sort on Far Left, View Full Table on Far Right */}
              <div className="flex items-center justify-between flex-wrap gap-2.5 w-full">
                {/* Sorting Controls (Far Left) */}
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-outline-variant/50 text-xs font-semibold text-neutral-700 dark:text-neutral-300 shadow-2xs">
                  <ArrowUpDown className="w-3.5 h-3.5 text-primary dark:text-secondary flex-shrink-0" />
                  <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">Sort:</span>
                  <AnimatedSortDropdown
                    value={memberSortBy}
                    onChange={(val) => {
                      setMemberSortBy(val);
                      setMemberOverviewPage(1);
                    }}
                    options={[
                      { value: 'default', label: 'Default View' },
                      { value: 'member_id_asc', label: 'Member ID (Low to High)' },
                      { value: 'member_id_desc', label: 'Member ID (High to Low)' },
                      { value: 'name_asc', label: 'Last Name (A–Z)' },
                      { value: 'name_desc', label: 'Last Name (Z–A)' },
                      { value: 'loan_amount_desc', label: 'Loan Amount (High to Low)' },
                      { value: 'loan_amount_asc', label: 'Loan Amount (Low to High)' },
                      { value: 'balance_desc', label: 'Balance (High to Low)' },
                      { value: 'balance_asc', label: 'Balance (Low to High)' },
                      { value: 'status_pending', label: 'Status (Pending First)' },
                      { value: 'status_active', label: 'Status (Active First)' },
                    ]}
                  />
                </div>

                {/* View Full Table Link (Far Right) */}
                <Link
                  href="/dashboard/members"
                  className="text-xs font-bold text-primary dark:text-secondary hover:underline flex items-center gap-1 flex-shrink-0 px-2 py-1 ml-auto"
                >
                  <span>View Members Table</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Member Financial Overview Table Card */}
            {toastMessage && (
              <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-between animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>{toastMessage}</span>
                </div>
                <button onClick={() => setToastMessage(null)} className="text-emerald-500 hover:text-emerald-700 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {(() => {
              const OVERVIEW_PAGE_SIZE = 6;
              const totalMembersCount = sortedAdminMembers.length;
              const totalOverviewPages = Math.max(1, Math.ceil(totalMembersCount / OVERVIEW_PAGE_SIZE));
              const safePage = Math.min(memberOverviewPage, totalOverviewPages);
              const startIdx = (safePage - 1) * OVERVIEW_PAGE_SIZE;
              const paginatedMembers = sortedAdminMembers.slice(startIdx, startIdx + OVERVIEW_PAGE_SIZE);

              return (
                <div className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl overflow-hidden shadow-sm flex flex-col">
                  <div className="w-full overflow-visible">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-neutral-50/95 dark:bg-neutral-800/95 border-b border-outline-variant/50">
                        <tr className="text-[10px] font-headline font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                          <th className="px-4 py-3.5">Member Profile</th>
                          <th className="px-2.5 py-3.5 text-right">Balance</th>
                          <th className="px-2.5 py-3.5 text-center">Member Status</th>
                          <th className="px-2.5 py-3.5 text-right">Loan Amt</th>
                          <th className="px-2.5 py-3.5 text-center">Loan Product</th>
                          <th className="px-2.5 py-3.5 text-center">Loan Status</th>
                          <th className="px-4 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 font-body text-xs text-on-surface dark:text-white/90">
                        {renderMemberFinancialTableRows(paginatedMembers)}
                      </tbody>
                    </table>
                  </div>

                  {/* Table Footer with Pagination & Expand All List Action */}
                  {totalMembersCount > 0 && (
                    <div className="px-4 py-2.5 bg-neutral-50/90 dark:bg-neutral-800/90 border-t border-outline-variant/40 text-[11px] font-bold text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Showing {startIdx + 1}–{Math.min(startIdx + OVERVIEW_PAGE_SIZE, totalMembersCount)} of {totalMembersCount} members
                      </span>
                      <div className="flex items-center gap-2">
                        {totalOverviewPages > 1 && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={safePage === 1}
                              onClick={() => setMemberOverviewPage((p) => Math.max(1, p - 1))}
                              className="px-2.5 py-1 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-900 text-[11px] font-bold disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                            >
                              Prev
                            </button>
                            <span className="px-2 font-mono text-[11px] text-on-surface dark:text-white">
                              {safePage} / {totalOverviewPages}
                            </span>
                            <button
                              type="button"
                              disabled={safePage === totalOverviewPages}
                              onClick={() => setMemberOverviewPage((p) => Math.min(totalOverviewPages, p + 1))}
                              className="px-2.5 py-1 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-900 text-[11px] font-bold disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                            >
                              Next
                            </button>
                          </div>
                        )}
                        <button
                          onClick={() => setIsExpandedMembersModalOpen(true)}
                          className="text-primary dark:text-secondary flex items-center gap-1 text-[11px] uppercase tracking-wider font-extrabold hover:underline cursor-pointer transition-colors ml-1"
                          title="Open Expanded Roster Modal"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Expand All</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Financial Assets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <KpiCard
              label="Shared Capital (Regular)"
              value={formatCurrency(ds.regular_share_capital ?? ds.total_share_capital)}
              icon={Building}
              description="Common share equity of Regular members"
              href="/dashboard/members?membership=Regular"
            />
            <KpiCard
              label="Preferred Share (Associate)"
              value={formatCurrency(ds.associate_preferred_share ?? 0)}
              icon={WalletCards}
              description="Preferred share equity of Associate members"
              href="/dashboard/members?membership=Associate"
            />
          </div>

          {/* Financial Flow Analysis */}
          <div className="space-y-4">
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white">Financial Flow Analysis</h2>
            <ChartContainer title="Capital Flow" subtitle="Share capital contributions vs loan disbursements over time">
              <FinancialSummaryChart data={financialSummary} />
            </ChartContainer>
          </div>
        </div>

        {/* RIGHT SIDEBAR COLUMN (Pending Placements + Analytics Performance) */}
        <div className="lg:col-span-4 xl:col-span-4 space-y-6 lg:sticky lg:top-6">
          <PendingPlacementsSection />

          {/* Analytics Performance */}
          <div className="space-y-6 pt-2 border-t border-outline-variant/40">
            <div>
              <h2 className="font-headline text-base font-bold text-on-surface dark:text-white">Analytics Performance</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Cooperative portfolio metrics & trends</p>
            </div>

            <div className="grid grid-cols-1 gap-6">
              <ChartContainer
                title="Monthly Loan Activity"
                subtitle="Applications, disbursements & completions over 12 months"
              >
                <MonthlyTrendsChart data={loanTrends} />
              </ChartContainer>

              <ChartContainer title="Loan Status Distribution" subtitle="Current loan portfolio by status">
                <LoanStatusChart data={loanDistribution} />
              </ChartContainer>

              <ChartContainer title="Monthly Repayments" subtitle="Payment collection amounts over 12 months">
                <RepaymentChart data={repaymentTrends} />
              </ChartContainer>

              <ChartContainer title="Member Growth" subtitle="New registrations & cumulative membership">
                <MemberGrowthChart data={memberGrowth} />
              </ChartContainer>
            </div>
          </div>
        </div>
      </div>

      {/* EDIT MILESTONE GOAL MODAL */}
      {isEditGoalModalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop">
            <button
              onClick={() => setIsEditGoalModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white mb-2">Update Investment Goal</h2>
            <p className="text-xs text-neutral-500 mb-4">Set your personal target equity accumulation goal.</p>

            <form onSubmit={handleUpdateGoal} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-label text-neutral-600 dark:text-neutral-400 px-1">Target Milestone Amount (₱) *</label>
                <input
                  type="number"
                  step="5000"
                  min="1000"
                  required
                  value={newGoalAmount}
                  onChange={(e) => setNewGoalAmount(e.target.value)}
                  placeholder="e.g. 100000"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary outline-none text-on-surface dark:text-white"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditGoalModalOpen(false)}
                  className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={goalSubmitting}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  {goalSubmitting ? 'Saving...' : 'Save Target Goal'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* EXPANDED MEMBER FINANCIAL OVERVIEW MODAL */}
      {isExpandedMembersModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => {
            setIsExpandedMembersModalOpen(false);
            setModalMembersSearch('');
          }}
        >
          <div
            className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-neutral-50/80 dark:bg-neutral-800/60">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary flex items-center justify-center flex-shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-headline text-base font-bold text-on-surface dark:text-white flex items-center gap-2">
                    Member Financial Overview
                    <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary dark:text-secondary font-mono font-bold">
                      {modalMembersSearch ? `${modalDisplayMembers.length} of ${adminMembersList.length} Members` : `${modalDisplayMembers.length} Members`}
                    </span>
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Expanded roster overview of member share capital equity balances and active loan amounts
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setIsExpandedMembersModalOpen(false);
                  setModalMembersSearch('');
                }}
                className="p-2 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                title="Close Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Control Bar (Search + Sort + Download PDF) */}
            <div className="px-6 py-3 border-b border-outline-variant/30 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-surface-container-low">
              {/* Left Group: Search Bar & Sorting */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 min-w-0">
                {/* Search Bar (Scoped exclusively within modal) */}
                <div className="w-full sm:w-auto flex-1 max-w-sm">
                  <SearchInput
                    placeholder="Search name, ID, loan product..."
                    onSearch={(val) => setModalMembersSearch(val)}
                  />
                </div>

                {/* Sorting selector inside modal */}
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-outline-variant/50 text-xs font-semibold text-neutral-700 dark:text-neutral-300 shadow-2xs flex-shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5 text-primary dark:text-secondary flex-shrink-0" />
                  <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">Sort:</span>
                  <select
                    value={memberSortBy}
                    onChange={(e) => setMemberSortBy(e.target.value)}
                    className="bg-transparent border-none outline-none text-xs font-bold text-on-surface dark:text-white cursor-pointer pr-1"
                    title="Sort Member Financial Overview"
                  >
                    <option value="default">Default View</option>
                    <option value="member_id_asc">Member ID (Low to High)</option>
                    <option value="member_id_desc">Member ID (High to Low)</option>
                    <option value="name_asc">Last Name (A–Z)</option>
                    <option value="name_desc">Last Name (Z–A)</option>
                    <option value="loan_amount_desc">Loan Amount (High to Low)</option>
                    <option value="loan_amount_asc">Loan Amount (Low to High)</option>
                    <option value="balance_desc">Balance (High to Low)</option>
                    <option value="balance_asc">Balance (Low to High)</option>
                    <option value="status_pending">Status (Pending First)</option>
                    <option value="status_active">Status (Active First)</option>
                  </select>
                </div>
              </div>

              {/* Download PDF Button */}
              <button
                onClick={handleDownloadMemberFinancialPDF}
                disabled={isExportingPDF || modalDisplayMembers.length === 0}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-primary text-white hover:bg-primary/90 text-xs font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer flex-shrink-0"
                title="Download Table as Landscape PDF"
              >
                {isExportingPDF ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Landscape PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download PDF</span>
                  </>
                )}
              </button>
            </div>

            {/* Modal Table Container with Full Scrollability */}
            <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[60vh] custom-scrollbar">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead className="sticky top-0 z-10 bg-neutral-50/95 dark:bg-neutral-800/95 backdrop-blur-xs border-b border-outline-variant/50">
                  <tr className="text-[11px] font-headline font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                    <th className="px-5 py-3.5">Member Profile</th>
                    <th className="px-4 py-3.5 text-center">Account Balance</th>
                    <th className="px-4 py-3.5 text-center">Member Status</th>
                    <th className="px-4 py-3.5 text-center">Loan Amount</th>
                    <th className="px-4 py-3.5 text-center">Loan Product</th>
                    <th className="px-4 py-3.5 text-center">Loan Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30 font-body text-xs text-on-surface dark:text-white/90">
                  {renderMemberFinancialTableRows(modalDisplayMembers, modalMembersSearch)}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-outline-variant/40 bg-neutral-50/80 dark:bg-neutral-800/60 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span>
                {modalMembersSearch
                  ? `Showing ${modalDisplayMembers.length} matching of ${adminMembersList.length} total members`
                  : `Showing all ${modalDisplayMembers.length} member records`}
              </span>
              <button
                onClick={() => {
                  setIsExpandedMembersModalOpen(false);
                  setModalMembersSearch('');
                }}
                className="px-4 py-1.5 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
