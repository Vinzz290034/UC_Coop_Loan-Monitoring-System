'use client';

import React, { useEffect, useRef, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import BackButton from '@/components/BackButton';
import { useAuth } from '@/context/AuthContext';
import { useBreadcrumb } from '@/context/BreadcrumbContext';
import { SkeletonCard } from '@/components/ui/Skeleton';
import LoanBillingLedgerModal from '@/components/billing/LoanBillingLedgerModal';
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Shield,
  AlertTriangle,
  Edit2,
  Lock,
  History,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  Check,
  X,
  UserCheck,
  Building,
  PiggyBank,
  Coins,
  TrendingDown,
  ShieldCheck,
  Clock,
  Trash2,
  FileText,
  Layers,
  Eye,
  Receipt,
  Wallet,
  WalletCards,
  Banknote,
  AlertCircle,
  CircleDollarSign,
  Plus,
  Users
} from 'lucide-react';

interface MemberProfileProps {
  params: Promise<{ id: string }>;
}

function AnimatedSelect({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  className = '',
  openUpward = false,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  openUpward?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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

  const activeLabel = options.find((o) => o.value === value)?.label || placeholder;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white flex items-center justify-between gap-2 cursor-pointer ${className}`}
      >
        <span className="truncate">{activeLabel}</span>
        <ChevronDown
          className={`w-4 h-4 text-primary dark:text-secondary shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      <div
        className={`absolute left-0 right-0 z-30 rounded-xl border border-outline-variant bg-white dark:bg-neutral-900 shadow-lg overflow-hidden transition-all duration-200 ease-out max-h-56 overflow-y-auto ${
          openUpward ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top'
        } ${
          open
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : `opacity-0 scale-95 ${openUpward ? 'translate-y-1.5' : '-translate-y-1.5'} pointer-events-none`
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
              <span className="truncate">{opt.label}</span>
              {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function MemberProfilePage({ params }: MemberProfileProps) {
  const router = useRouter();
  const { user } = useAuth();
  const resolvedParams = use(params);
  const memberId = resolvedParams.id;
  const { setBreadcrumbLabel } = useBreadcrumb();

  const [member, setMember] = useState<any>(null);
  const [balances, setBalances] = useState<any>(null);
  const [savingsAccount, setSavingsAccount] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit profile state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [memberNo, setMemberNo] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [civilStatus, setCivilStatus] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [dob, setDob] = useState('');
  const [title, setTitle] = useState('');
  const [tin, setTin] = useState('');
  const [membershipType, setMembershipType] = useState<'Regular' | 'Associate'>('Regular');
  const [isVerified, setIsVerified] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [updatingProfile, setUpdatingProfile] = useState(false);

  // Update status state
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<'active' | 'dormant' | 'withdrawn' | 'pending' | 'approved' | 'disapproved'>('active');
  const [newMembershipType, setNewMembershipType] = useState<'Regular' | 'Associate'>('Regular');
  const [newRegularizationDate, setNewRegularizationDate] = useState('');
  const [isStatusSelectOpen, setIsStatusSelectOpen] = useState(false);
  const statusSelectRef = useRef<HTMLDivElement>(null);
  const [isMembershipSelectOpen, setIsMembershipSelectOpen] = useState(false);
  const membershipSelectRef = useRef<HTMLDivElement>(null);
  const [statusRemarks, setStatusRemarks] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (statusSelectRef.current && !statusSelectRef.current.contains(e.target as Node)) {
        setIsStatusSelectOpen(false);
      }
      if (membershipSelectRef.current && !membershipSelectRef.current.contains(e.target as Node)) {
        setIsMembershipSelectOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsStatusSelectOpen(false);
        setIsMembershipSelectOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  // Delete member state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Tab & Portfolio states
  const [activeTab, setActiveTab] = useState<'loans' | 'share_capital' | 'logs'>('loans');
  const [loanFilter, setLoanFilter] = useState<'all' | 'active' | 'fully_paid'>('all');
  const [loans, setLoans] = useState<any[]>([]);
  const [loanProducts, setLoanProducts] = useState<any[]>([]);
  const [shareCapital, setShareCapital] = useState<any>(null);
  const [selectedLoanIdForLedger, setSelectedLoanIdForLedger] = useState<string | null>(null);

  const canManageLoans =
    user?.role === 'admin' || user?.role === 'staff' || (user?.role as string) === 'manager';

  // Add / Edit / Delete Member Loan Modal state
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [editingMemberLoan, setEditingMemberLoan] = useState<any | null>(null);
  const [deletingMemberLoan, setDeletingMemberLoan] = useState<any | null>(null);
  const [loanProductId, setLoanProductId] = useState('');
  const [loanLafNo, setLoanLafNo] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState('');
  const [loanTerms, setLoanTerms] = useState('');
  const [loanInterestRate, setLoanInterestRate] = useState('2');
  const [loanAmortType, setLoanAmortType] = useState('diminishing_balance');
  const [loanPaymentMode, setLoanPaymentMode] = useState('Hand-in');
  const [loanPurpose, setLoanPurpose] = useState('Medical/Emergency');
  const [loanAccountClass, setLoanAccountClass] = useState('Non DOSRI');
  const [loanCoMakerName, setLoanCoMakerName] = useState('');
  const [loanAppliedAt, setLoanAppliedAt] = useState('');
  const [loanDisbursedAt, setLoanDisbursedAt] = useState('');
  const [loanStatus, setLoanStatus] = useState('disbursed');
  const [loanRemarks, setLoanRemarks] = useState('');
  const [loanRecalcSchedules, setLoanRecalcSchedules] = useState(true);
  const [loanSubmitting, setLoanSubmitting] = useState(false);
  const [loanModalError, setLoanModalError] = useState<string | null>(null);

  // Add / Edit / Delete Share Capital Entry Modal state
  const [isAddScModalOpen, setIsAddScModalOpen] = useState(false);
  const [editingScTx, setEditingScTx] = useState<any | null>(null);
  const [deletingScTx, setDeletingScTx] = useState<any | null>(null);
  const [scDate, setScDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [scAmount, setScAmount] = useState('');
  const [scPaymentMethod, setScPaymentMethod] = useState<'otc' | 'gcash' | 'bank_transfer' | 'payroll'>('otc');
  const [scPaymentRefNo, setScPaymentRefNo] = useState('');
  const [scSalaryDeductionMode, setScSalaryDeductionMode] = useState<'SD' | 'SD30' | 'SD2'>('SD');
  const [scSubmitting, setScSubmitting] = useState(false);
  const [scError, setScError] = useState<string | null>(null);

  const getAvatarUrl = (path?: string | null) => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:')) return path;
    const baseUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || '';
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${cleanPath}`;
  };

  const fetchProfileAndBalances = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch profile
      const profileRes = await api.get(`/members/${memberId}`);
      const mData = profileRes.data.data;
      setMember(mData);
      if (mData?.first_name) {
        setBreadcrumbLabel(memberId, `${mData.first_name} ${mData.last_name}`);
      }
      
      // Initialize edit fields
      setMemberNo(mData.member_no || '');
      setTitle(mData.title || '');
      setTin(mData.tin || '');
      setFirstName(mData.first_name || '');
      setLastName(mData.last_name || '');
      setMiddleName(mData.middle_name || '');
      setAge(mData.age != null ? String(mData.age) : '');
      setGender(mData.gender || '');
      setCivilStatus(mData.civil_status || '');
      setEmail(mData.email || '');
      setPhone(mData.phone || '');
      setAddress(mData.address || '');
      setMembershipType(mData.membership_type || 'Regular');
      setIsVerified(!!mData.is_verified);
      if (mData.date_of_birth) {
        setDob(new Date(mData.date_of_birth).toISOString().split('T')[0]);
      }

      // Parallel fetch for financial portfolios
      const [balancesRes, loansRes, scRes, savingsRes, productsRes] = await Promise.allSettled([
        api.get(`/members/${memberId}/dashboard-summary`),
        api.get(`/loans?member_id=${memberId}`),
        api.get(`/accounts/share-capital/${memberId}`),
        api.get(`/accounts/savings/${memberId}`),
        api.get('/loans/products')
      ]);

      if (balancesRes.status === 'fulfilled') {
        setBalances(balancesRes.value.data.data);
      }
      if (loansRes.status === 'fulfilled') {
        setLoans(loansRes.value.data.data || []);
      }
      if (scRes.status === 'fulfilled') {
        setShareCapital(scRes.value.data || null);
      }
      if (savingsRes.status === 'fulfilled') {
        setSavingsAccount(savingsRes.value.data?.data || null);
      }
      if (productsRes.status === 'fulfilled') {
        setLoanProducts(productsRes.value.data?.data || []);
      }
    } catch (err: any) {
      console.error('Error fetching member profile:', err);
      setError(err.response?.data?.message || 'Failed to retrieve member profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfileAndBalances();
  }, [memberId]);

  const openAddMemberLoanModal = () => {
    setEditingMemberLoan(null);
    const defaultProd = loanProducts[0];
    setLoanProductId(defaultProd ? String(defaultProd.id) : '');
    setLoanLafNo('');
    setLoanPrincipal('');
    setLoanTerms(defaultProd?.term_months ? String(defaultProd.term_months) : '12');
    const prodRate = defaultProd?.interest_rate != null ? parseFloat(defaultProd.interest_rate) : 0.02;
    setLoanInterestRate(String(prodRate <= 1 ? +(prodRate * 100).toFixed(4) : prodRate));
    setLoanAmortType(defaultProd?.amortization_type || 'diminishing_balance');
    setLoanPaymentMode('Hand-in');
    setLoanPurpose('Medical/Emergency');
    setLoanAccountClass('Non DOSRI');
    setLoanCoMakerName('');
    setLoanAppliedAt(new Date().toISOString().split('T')[0]);
    setLoanDisbursedAt('');
    setLoanStatus('disbursed');
    setLoanRemarks('');
    setLoanRecalcSchedules(true);
    setLoanModalError(null);
    setIsLoanModalOpen(true);
  };

  const openEditMemberLoanModal = (loan: any) => {
    setEditingMemberLoan(loan);
    setLoanProductId(String(loan.loan_product_id || ''));
    setLoanLafNo(loan.laf_no || '');
    setLoanPrincipal(loan.principal_amount != null ? String(loan.principal_amount) : '');
    setLoanTerms(loan.term_months != null ? String(loan.term_months) : '12');
    const rawRate = loan.interest_rate != null ? parseFloat(loan.interest_rate) : 0.02;
    setLoanInterestRate(String(rawRate <= 1 ? +(rawRate * 100).toFixed(4) : rawRate));
    setLoanAmortType(loan.amortization_type || 'diminishing_balance');
    setLoanPaymentMode(loan.payment_mode || 'Hand-in');
    setLoanPurpose(loan.purpose || 'Medical/Emergency');
    setLoanAccountClass(loan.account_classification || 'Non DOSRI');
    setLoanCoMakerName(loan.co_maker_name || '');
    const rawApp = loan.created_at || '';
    const appDatePart = rawApp ? String(rawApp).slice(0, 10) : '';
    setLoanAppliedAt(/^\d{4}-\d{2}-\d{2}$/.test(appDatePart) ? appDatePart : '');
    const rawDisb = loan.disbursed_at || '';
    const datePart = rawDisb ? String(rawDisb).slice(0, 10) : '';
    setLoanDisbursedAt(/^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : '');
    setLoanStatus(loan.status || 'disbursed');
    setLoanRemarks(loan.remarks || '');
    setLoanRecalcSchedules(true);
    setLoanModalError(null);
    setIsLoanModalOpen(true);
  };

  const handleSaveMemberLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrincipal = parseFloat(loanPrincipal);
    const numericTerms = parseInt(loanTerms, 10);
    const numericRatePct = parseFloat(loanInterestRate);
    const decimalRate = !isNaN(numericRatePct) && numericRatePct >= 0 ? numericRatePct / 100 : undefined;
    if (!numericPrincipal || numericPrincipal <= 0) {
      setLoanModalError('Please enter a valid principal amount greater than zero.');
      return;
    }
    if (!numericTerms || numericTerms <= 0) {
      setLoanModalError('Please enter a valid term in months.');
      return;
    }
    if (!editingMemberLoan && !loanProductId) {
      setLoanModalError('Please select a loan product.');
      return;
    }
    setLoanModalError(null);
    setLoanSubmitting(true);
    try {
      if (editingMemberLoan) {
        const payload: any = {
          laf_no: loanLafNo.trim() || null,
          principal_amount: numericPrincipal,
          term_months: numericTerms,
          interest_rate: decimalRate,
          amortization_type: loanAmortType,
          payment_mode: loanPaymentMode,
          purpose: loanPurpose,
          account_classification: loanAccountClass,
          co_maker_name: loanCoMakerName.trim() || null,
          application_date: loanAppliedAt || undefined,
          disbursed_at: loanDisbursedAt || null,
          status: loanStatus,
          mark_fully_paid: loanStatus === 'fully_paid',
          remarks: loanRemarks.trim() || null,
          recalculate_schedules: loanRecalcSchedules,
        };
        if (loanRecalcSchedules) {
          payload.maturity_date = null;
        }
        await api.put(`/loans/${editingMemberLoan.id}`, payload);
      } else {
        const createRes = await api.post('/loans', {
          member_id: memberId,
          loan_product_id: loanProductId,
          principal_amount: numericPrincipal,
          term_months: numericTerms,
          interest_rate: decimalRate,
          payment_mode: loanPaymentMode,
          purpose: loanPurpose,
          account_classification: loanAccountClass,
          co_maker_name: loanCoMakerName.trim() || undefined,
          application_date: loanAppliedAt || undefined,
          laf_no: loanLafNo.trim() || undefined,
          remarks: loanRemarks.trim() || undefined,
        });
        const createdLoan = createRes.data?.data;
        if (createdLoan?.id && (loanDisbursedAt || loanStatus !== 'pending_approval' || loanAmortType !== 'diminishing_balance')) {
          await api.put(`/loans/${createdLoan.id}`, {
            disbursed_at: loanDisbursedAt || null,
            amortization_type: loanAmortType,
            status: loanStatus,
            mark_fully_paid: loanStatus === 'fully_paid',
            recalculate_schedules: true,
            maturity_date: null,
          });
        }
      }
      setIsLoanModalOpen(false);
      setEditingMemberLoan(null);
      await fetchProfileAndBalances();
    } catch (err: any) {
      console.error('Error saving member loan:', err);
      setLoanModalError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to save loan.');
    } finally {
      setLoanSubmitting(false);
    }
  };

  const handleDeleteMemberLoanConfirm = async () => {
    if (!deletingMemberLoan) return;
    setLoanModalError(null);
    setLoanSubmitting(true);
    try {
      await api.delete(`/loans/${deletingMemberLoan.id}`);
      setDeletingMemberLoan(null);
      await fetchProfileAndBalances();
    } catch (err: any) {
      console.error('Error deleting member loan:', err);
      setLoanModalError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to delete loan.');
    } finally {
      setLoanSubmitting(false);
    }
  };

  const handleAddShareCapitalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = parseFloat(scAmount);
    if (!numericAmt || numericAmt <= 0) {
      setScError('Please enter a valid amount greater than zero.');
      return;
    }
    setScError(null);
    setScSubmitting(true);
    try {
      if (editingScTx) {
        await api.put(`/accounts/share-capital/tx/${editingScTx.id}`, {
          amount: numericAmt,
          transaction_date: scDate || undefined
        });
      } else {
        if ((scPaymentMethod === 'gcash' || scPaymentMethod === 'bank_transfer') && !scPaymentRefNo.trim()) {
          setScError('Please enter the payment reference number.');
          setScSubmitting(false);
          return;
        }
        const channelLabel = scPaymentMethod === 'gcash'
          ? 'GCash'
          : scPaymentMethod === 'bank_transfer'
            ? 'Bank Transfer'
            : scPaymentMethod === 'payroll'
              ? `Salary Deduction (${scSalaryDeductionMode})`
              : 'Hand-in';
        const collectionPaymentMethod = scPaymentMethod === 'gcash'
          ? 'Gcash'
          : scPaymentMethod === 'bank_transfer'
            ? 'Bank transfer'
            : scPaymentMethod === 'payroll'
              ? 'salary deduction'
              : 'Hand in';
        const refPart = scPaymentRefNo.trim() ? ` • Ref: ${scPaymentRefNo.trim()}` : '';
        await api.post('/accounts/share-capital', {
          member_id: memberId,
          transaction_type: 'credit',
          amount: numericAmt,
          transaction_date: scDate || undefined,
          payment_method: collectionPaymentMethod,
          reference_no: scPaymentRefNo.trim() || undefined,
          remarks: `Manual Entry (${channelLabel}${refPart})`
        });
      }
      setIsAddScModalOpen(false);
      setEditingScTx(null);
      setScAmount('');
      setScPaymentRefNo('');
      setScPaymentMethod('otc');
      await fetchProfileAndBalances();
    } catch (err: any) {
      setScError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to save share capital entry.');
    } finally {
      setScSubmitting(false);
    }
  };

  const handleDeleteShareCapitalConfirm = async () => {
    if (!deletingScTx) return;
    setScError(null);
    setScSubmitting(true);
    try {
      await api.delete(`/accounts/share-capital/tx/${deletingScTx.id}`);
      setDeletingScTx(null);
      await fetchProfileAndBalances();
    } catch (err: any) {
      setScError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to delete share capital entry.');
    } finally {
      setScSubmitting(false);
    }
  };

  const handleEditProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName || !lastName) {
      setEditError('First and Last names are required.');
      return;
    }

    setEditError(null);
    setUpdatingProfile(true);

    try {
      await api.put(`/members/${memberId}`, {
        member_no: memberNo?.trim() || undefined,
        title: title || undefined,
        tin: tin || undefined,
        first_name: firstName,
        last_name: lastName,
        middle_name: middleName || undefined,
        age: age ? parseInt(age, 10) : undefined,
        gender: gender || undefined,
        civil_status: civilStatus || undefined,
        email: email || undefined,
        phone: phone || undefined,
        address: address || undefined,
        date_of_birth: dob || undefined,
        membership_type: membershipType,
        is_verified: isVerified,
      });
      setIsEditModalOpen(false);
      fetchProfileAndBalances();
    } catch (err: any) {
      setEditError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handleStatusChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      ['withdrawn', 'dormant'].includes(newStatus) &&
      newMembershipType === 'Regular' &&
      member?.membership_type !== 'Regular'
    ) {
      setStatusError('Withdrawn or Dormant members cannot become Regular Members. Change status to Active or Pending Review first.');
      return;
    }
    setStatusError(null);
    setUpdatingStatus(true);

    try {
      const existingRegDate = member?.regularization_date
        ? String(member.regularization_date).slice(0, 10)
        : '';
      const shouldSendRegDate =
        newRegularizationDate &&
        newRegularizationDate !== existingRegDate &&
        (newMembershipType === 'Regular' || member?.membership_type === 'Regular');

      await api.patch(`/members/${memberId}/status`, {
        status: newStatus,
        membership_type: newMembershipType,
        regularization_date: shouldSendRegDate ? newRegularizationDate : undefined,
      });
      setIsStatusModalOpen(false);
      fetchProfileAndBalances();
    } catch (err: any) {
      setStatusError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDeleteMember = async () => {
    try {
      setIsDeleting(true);
      setDeleteError(null);
      const res = await api.delete(`/members/${memberId}`);
      if (res.data && res.data.success) {
        router.push('/dashboard/members');
      }
    } catch (err: any) {
      console.error('Error deleting member profile:', err);
      setDeleteError(err.response?.data?.error?.message || err.response?.data?.message || 'Failed to remove member and associated data.');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(val || 0);
  };

  const getStatusBadge = (status: string, isVerified?: boolean) => {
    if (isVerified || status === 'pending' || status === 'approved') {
      return null;
    }
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle className="w-3.5 h-3.5" />
            Active
          </span>
        );
      case 'withdrawn':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <AlertTriangle className="w-3.5 h-3.5" />
            Withdrawn
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-tertiary/10 text-tertiary">
            <AlertTriangle className="w-3.5 h-3.5" />
            Suspended
          </span>
        );
      case 'inactive':
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (error || !member) {
    return (
      <div className="space-y-4">
        <BackButton href="/dashboard/members">Back to members</BackButton>
        <div className="p-6 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-3xl">
          <h4 className="font-bold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> Retrieval Failed
          </h4>
          <p className="text-sm mt-1">{error || 'Member not found.'}</p>
        </div>
      </div>
    );
  }

  const isAdminOrManager = user?.role === 'admin' || user?.role === 'staff';

  return (
    <div className="space-y-6">
      {/* Navigation */}
        <BackButton href="/dashboard/members">Back to Members Ledger</BackButton>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Profile Card */}
        <div className="lg:col-span-1 bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-20 h-20 rounded-full overflow-hidden bg-primary/10 dark:bg-secondary/10 flex items-center justify-center text-primary dark:text-secondary text-2xl font-bold font-headline border border-outline-variant/30">
              {member.profile_picture_url ? (
                <img
                  src={getAvatarUrl(member.profile_picture_url) || ''}
                  alt={`${member.first_name} ${member.last_name}`}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    if (e.currentTarget.parentElement && !e.currentTarget.parentElement.querySelector('span')) {
                      const span = document.createElement('span');
                      span.innerText = `${member.first_name?.charAt(0) || ''}${member.last_name?.charAt(0) || ''}`;
                      e.currentTarget.parentElement.appendChild(span);
                    }
                  }}
                />
              ) : (
                <span>{member.first_name.charAt(0)}{member.last_name.charAt(0)}</span>
              )}
            </div>
            <div>
              <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white">
                {member.first_name} {member.middle_name ? `${member.middle_name} ` : ''}{member.last_name}
              </h2>
              <div className="flex items-center justify-center gap-2 mt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-primary/10 text-primary dark:bg-secondary/10 dark:text-secondary border border-primary/20 dark:border-secondary/20">
                  Member ID: {member.member_no || 'N/A'}
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">Joined {new Date(member.created_at).toLocaleDateString()}</p>
            </div>
            <div className="flex flex-col items-center gap-1.5 w-full">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                member.membership_type === 'Associate'
                  ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200 dark:border-purple-800/50'
                  : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
              }`}>
                {member.membership_type === 'Associate' ? 'Associate Member' : 'Regular Member'}
              </span>
              {getStatusBadge(member.status, member.is_verified || member.status === 'approved' || member.status === 'active') ? <div>{getStatusBadge(member.status, member.is_verified || member.status === 'approved' || member.status === 'active')}</div> : null}
              {(member.is_verified || member.status === 'approved' || member.status === 'active') ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary dark:bg-secondary/10 dark:text-secondary border border-primary/20 dark:border-secondary/20">
                  <ShieldCheck className="w-3 h-3" /> Fully Verified
                </span>
              ) : (
                <div className="flex flex-col items-center gap-2 w-full px-4">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/30 dark:text-amber-400 border border-amber-200 dark:border-amber-900/30">
                    <Clock className="w-3 h-3 animate-pulse" /> Pending Verification
                  </span>
                  {isAdminOrManager && (
                    <button
                      onClick={async () => {
                        try {
                          await api.put(`/members/${memberId}`, {
                            first_name: member.first_name,
                            last_name: member.last_name,
                            middle_name: member.middle_name,
                            title: member.title || undefined,
                            tin: member.tin || undefined,
                            age: member.age,
                            gender: member.gender,
                            civil_status: member.civil_status,
                            email: member.email,
                            phone: member.phone,
                            address: member.address,
                            date_of_birth: member.date_of_birth ? new Date(member.date_of_birth).toISOString().split('T')[0] : null,
                            membership_type: member.membership_type || 'Regular',
                            is_verified: true,
                            status: 'approved',
                          });
                          fetchProfileAndBalances();
                        } catch (err: any) {
                          alert(err.response?.data?.error?.message || 'Failed to verify member.');
                        }
                      }}
                      className="w-full py-1.5 px-3 bg-primary dark:bg-secondary text-white dark:text-neutral-950 font-bold text-[10px] rounded-lg shadow-sm hover:opacity-95 active:scale-95 transition-all cursor-pointer text-center"
                    >
                      Approve Verification
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-outline-variant/40 pt-6 space-y-4 text-xs font-body">
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">Member ID:</span>
              <span className="text-on-surface dark:text-white font-mono font-bold text-primary dark:text-secondary">
                {member.member_no || 'N/A'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">Membership:</span>
              <span className={`font-semibold ${member.membership_type === 'Associate' ? 'text-purple-600 dark:text-purple-400' : 'text-blue-600 dark:text-blue-400'}`}>
                {member.membership_type === 'Associate' ? 'Associate Member' : 'Regular Member'}
              </span>
            </div>
            {member.regularization_date && (
              <div className="flex items-center gap-3">
                <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">
                  {member.membership_type === 'Regular' ? 'Regularized:' : 'Effective Date:'}
                </span>
                <span className="text-on-surface dark:text-white font-semibold">
                  {new Date(`${String(member.regularization_date).slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </div>
            )}
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">Title:</span>
              <span className="text-on-surface dark:text-white font-semibold">{member.title || <span className="italic text-neutral-600 dark:text-neutral-400/50">Not set</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">TIN:</span>
              <span className="text-on-surface dark:text-white font-semibold">{member.tin || <span className="italic text-neutral-600 dark:text-neutral-400/50">Not set</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">Age:</span>
              <span className="text-on-surface dark:text-white font-semibold">{member.age != null ? `${member.age} years old` : <span className="italic text-neutral-600 dark:text-neutral-400/50">Not set</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">Sex / Gender:</span>
              <span className="text-on-surface dark:text-white font-semibold">{member.gender || <span className="italic text-neutral-600 dark:text-neutral-400/50">Not set</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-600 dark:text-neutral-400 w-24">Civil Status:</span>
              <span className="text-on-surface dark:text-white font-semibold">{member.civil_status || <span className="italic text-neutral-600 dark:text-neutral-400/50">Not set</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-neutral-600 dark:text-neutral-400 flex-shrink-0" />
              <span className="text-on-surface dark:text-white truncate">{member.email || <span className="italic text-neutral-600 dark:text-neutral-400/50">No email registered</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-neutral-600 dark:text-neutral-400 flex-shrink-0" />
              <span className="text-on-surface dark:text-white">{member.phone || <span className="italic text-neutral-600 dark:text-neutral-400/50">No phone registered</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-neutral-600 dark:text-neutral-400 flex-shrink-0" />
              <span className="text-on-surface dark:text-white">{member.address || <span className="italic text-neutral-600 dark:text-neutral-400/50">No address registered</span>}</span>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-neutral-600 dark:text-neutral-400 flex-shrink-0" />
              <span className="text-on-surface dark:text-white">
                DOB: {member.date_of_birth ? new Date(member.date_of_birth).toLocaleDateString() : <span className="italic text-neutral-600 dark:text-neutral-400/50">Not set</span>}
              </span>
            </div>
          </div>

          {isAdminOrManager && (
            <div className="flex flex-col gap-2 pt-4 border-t border-outline-variant/40">
              <button
                onClick={() => setIsEditModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-surface border border-outline-variant rounded-full text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral/5 transition-all active:scale-95 cursor-pointer"
              >
                <Edit2 className="w-4 h-4" />
                Edit Profile Details
              </button>
              <button
                onClick={() => {
                  setNewStatus(member.status);
                  setNewMembershipType(member.membership_type === 'Associate' ? 'Associate' : 'Regular');
                  setNewRegularizationDate(
                    member.regularization_date
                      ? String(member.regularization_date).slice(0, 10)
                      : ''
                  );
                  setStatusError(null);
                  setIsStatusModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                Update Account Status
              </button>
              <button
                onClick={() => {
                  setDeleteError(null);
                  setIsDeleteModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Remove Member Account
              </button>
            </div>
          )}
        </div>

        {/* Financial Assets & Status Logs */}
        <div className="lg:col-span-2 space-y-6">
          {/* Member Balance breakdown (only if loaded) */}
          {balances && (
            <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl p-6 shadow-sm space-y-4">
              <h3 className="font-headline text-sm font-bold text-on-surface dark:text-white">Financial Position Ledger</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 font-label flex items-center gap-1">
                    <WalletCards className="w-3.5 h-3.5" /> Savings Passbook
                  </span>
                  <div className="font-headline text-base font-extrabold text-emerald-800 dark:text-emerald-300 mt-1 font-mono">
                    {formatCurrency(parseFloat(savingsAccount?.account?.balance || 0))}
                  </div>
                  <div className="text-[9px] text-emerald-600/80 dark:text-emerald-400/80 font-mono mt-0.5">
                    {savingsAccount?.account?.account_number || 'SAV-NEW'}
                  </div>
                </div>

                <div className="p-4 bg-neutral/5 rounded-2xl">
                  <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 font-label">Share Capital</span>
                  <div className="font-headline text-base font-extrabold text-on-surface dark:text-white mt-1">
                    {formatCurrency(balances.balances?.share_capital)}
                  </div>
                </div>

                <div className="p-4 bg-neutral/5 rounded-2xl">
                  <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 font-label">Active Loans</span>
                  <div className="font-headline text-base font-extrabold text-on-surface dark:text-white mt-1">
                    {balances.loans?.active_count ?? 0}
                  </div>
                </div>

                <div className="p-4 bg-neutral/5 rounded-2xl">
                  <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 font-label">Total Disbursed Principal</span>
                  <div className="font-headline text-base font-extrabold text-on-surface dark:text-white mt-1">
                    {formatCurrency(balances.loans?.original_principal)}
                  </div>
                </div>

                <div className="p-4 bg-tertiary/10 border border-tertiary/20 rounded-2xl">
                  <span className="text-[10px] uppercase font-bold text-tertiary font-label flex items-center gap-1">
                    <TrendingDown className="w-3.5 h-3.5" /> Credit Debt
                  </span>
                  <div className="font-headline text-base font-extrabold text-tertiary mt-1">
                    {formatCurrency(balances.loans?.outstanding_balance)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tabbed Portfolio Workspace */}
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/65 rounded-3xl shadow-sm overflow-hidden">
            {/* Tab Header Navigation */}
            <div className="flex items-center gap-1 px-4 pt-3 border-b border-outline-variant/40 overflow-x-auto scrollbar-none bg-surface-container-low/40 dark:bg-surface-container-high/20">
              <button
                type="button"
                onClick={() => setActiveTab('loans')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 font-headline text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'loans'
                    ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                    : 'border-transparent text-neutral-500 hover:text-on-surface dark:hover:text-white'
                }`}
              >
                <Receipt className="w-4 h-4" />
                <span>Loans Portfolio</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                  activeTab === 'loans'
                    ? 'bg-primary/10 text-primary dark:bg-secondary/10 dark:text-secondary font-bold'
                    : 'bg-neutral/10 text-neutral-500'
                }`}>
                  {loans.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('share_capital')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 font-headline text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'share_capital'
                    ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                    : 'border-transparent text-neutral-500 hover:text-on-surface dark:hover:text-white'
                }`}
              >
                <PiggyBank className="w-4 h-4" />
                <span>Share Capital Ledger</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                  activeTab === 'share_capital'
                    ? 'bg-primary/10 text-primary dark:bg-secondary/10 dark:text-secondary font-bold'
                    : 'bg-neutral/10 text-neutral-500'
                }`}>
                  {formatCurrency(shareCapital?.balance ?? shareCapital?.current_balance ?? balances?.balances?.share_capital ?? 0)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('logs')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 font-headline text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'logs'
                    ? 'border-primary dark:border-secondary text-primary dark:text-secondary'
                    : 'border-transparent text-neutral-500 hover:text-on-surface dark:hover:text-white'
                }`}
              >
                <History className="w-4 h-4" />
                <span>Status Audit Logs</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-neutral/10 text-neutral-500">
                  {member.status_history?.length || 0}
                </span>
              </button>
            </div>

            {/* Tab 1: Loans Portfolio */}
            {activeTab === 'loans' && (
              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 p-1 bg-surface-container-low dark:bg-surface-container-high/30 rounded-xl border border-outline-variant/40">
                    <button
                      type="button"
                      onClick={() => setLoanFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        loanFilter === 'all'
                          ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 shadow-sm'
                          : 'text-neutral-500 hover:text-on-surface dark:hover:text-white'
                      }`}
                    >
                      All Loans ({loans.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoanFilter('active')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        loanFilter === 'active'
                          ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 shadow-sm'
                          : 'text-neutral-500 hover:text-on-surface dark:hover:text-white'
                      }`}
                    >
                      Active ({loans.filter(l => ['disbursed', 'active', 'approved', 'defaulted'].includes(l.status)).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoanFilter('fully_paid')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        loanFilter === 'fully_paid'
                          ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 shadow-sm'
                          : 'text-neutral-500 hover:text-on-surface dark:hover:text-white'
                      }`}
                    >
                      Fully Paid ({loans.filter(l => l.status === 'fully_paid').length})
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      Showing {loans.filter(l => {
                        if (loanFilter === 'active') return ['disbursed', 'active', 'approved', 'defaulted'].includes(l.status);
                        if (loanFilter === 'fully_paid') return l.status === 'fully_paid';
                        return true;
                      }).length} loan contracts
                    </span>
                    {canManageLoans && (
                      <button
                        type="button"
                        onClick={openAddMemberLoanModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary dark:bg-secondary text-white dark:text-neutral-950 text-xs font-bold shadow-xs hover:opacity-90 transition-all active:scale-95 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Loan</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Loans Table */}
                <div className="border border-outline-variant/50 rounded-2xl overflow-hidden bg-white dark:bg-surface-container-low shadow-sm">
                  <div className="overflow-x-auto max-h-[500px] overflow-y-auto scrollbar-thin">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-10 bg-surface-container-low dark:bg-surface-container-high/80 backdrop-blur-md border-b border-outline-variant/60">
                        <tr>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">#</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">LAF No</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Loan Product</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Disbursed</th>
                          <th className="px-2 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap text-center">Terms</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Amount</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Paid</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Balance</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-center">Status</th>
                          <th className="px-2.5 py-2.5 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 font-body text-[11px] text-on-surface dark:text-white/90">
                        {loans
                          .filter(l => {
                            if (loanFilter === 'active') return ['disbursed', 'active', 'approved', 'defaulted'].includes(l.status);
                            if (loanFilter === 'fully_paid') return l.status === 'fully_paid';
                            return true;
                          })
                          .sort((a, b) => {
                            const lafA = String(a.laf_no || '').trim();
                            const lafB = String(b.laf_no || '').trim();
                            if (lafA && lafB) {
                              const cmp = lafB.localeCompare(lafA, undefined, {
                                numeric: true,
                                sensitivity: 'base',
                              });
                              if (cmp !== 0) return cmp;
                            } else if (lafA !== lafB) {
                              return lafB ? 1 : -1;
                            }
                            const tA = new Date(a.disbursed_at || a.created_at || 0).getTime();
                            const tB = new Date(b.disbursed_at || b.created_at || 0).getTime();
                            return tB - tA;
                          })
                          .map((loan, idx, arr) => {
                            const isPaid = loan.status === 'fully_paid' || parseFloat(loan.remaining_balance) <= 0;
                            const isDelinquent = ['defaulted'].includes(loan.status) || (!isPaid && parseFloat(loan.remaining_balance) > 0);

                            return (
                              <tr
                                key={loan.id}
                                className={`hover:bg-neutral/5 dark:hover:bg-white/5 transition-colors ${
                                  !isPaid ? 'bg-amber-50/20 dark:bg-amber-950/10' : ''
                                }`}
                              >
                                <td className="px-2.5 py-2.5 font-mono text-[11px] text-neutral-400">{arr.length - idx}</td>
                                <td className="px-2.5 py-2.5 whitespace-nowrap font-mono">
                                  {loan.status === 'pending_approval' ? (
                                    <span className="text-neutral-400 font-sans">—</span>
                                  ) : loan.laf_no ? (
                                    <span className="font-mono text-[10.5px] font-bold text-primary dark:text-secondary px-1.5 py-0.5 rounded-md bg-primary/10 dark:bg-secondary/10 border border-primary/20 dark:border-secondary/20">
                                      #{loan.laf_no}
                                    </span>
                                  ) : (
                                    <span className="text-neutral-400 font-sans">—</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 font-medium text-on-surface dark:text-white max-w-[175px] leading-snug">
                                  {loan.product_name || 'Loan Contract'}
                                </td>
                                <td className="px-2.5 py-2.5 font-mono text-[10.5px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                                  {loan.status !== 'pending_approval' && loan.disbursed_at ? (
                                    new Date(loan.disbursed_at).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric'
                                    })
                                  ) : (
                                    <span className="text-neutral-400">—</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 font-mono text-[10.5px] text-center whitespace-nowrap">
                                  {loan.term_months ? `${loan.term_months}m` : '—'}
                                </td>
                                <td className="px-2.5 py-2.5 font-mono font-bold whitespace-nowrap">
                                  {formatCurrency(loan.principal_amount)}
                                </td>
                                <td className="px-2.5 py-2.5 font-mono font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                  {formatCurrency(loan.total_paid || 0)}
                                </td>
                                <td className="px-2.5 py-2.5 font-mono font-bold whitespace-nowrap">
                                  {isPaid ? (
                                    <span className="text-neutral-400 font-normal">₱0.00</span>
                                  ) : (
                                    <span className="text-tertiary font-bold">{formatCurrency(loan.remaining_balance || 0)}</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                                  {loan.status === 'pending_approval' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                      <Clock className="w-3 h-3" /> Pending
                                    </span>
                                  ) : isPaid ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                      <CheckCircle2 className="w-3 h-3" /> Fully Paid
                                    </span>
                                  ) : loan.status === 'defaulted' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                                      <AlertCircle className="w-3 h-3" /> Defaulted
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                      <Clock className="w-3 h-3" /> Active
                                    </span>
                                  )}
                                </td>
                                <td className="px-3.5 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {loan.status === 'pending_approval' ? (
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 text-[10px] font-semibold cursor-not-allowed select-none">
                                        Unavailable
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedLoanIdForLedger(loan.id)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-surface border border-outline-variant rounded-lg text-[11px] font-bold text-primary dark:text-secondary hover:bg-primary/10 dark:hover:bg-secondary/10 transition-all active:scale-95 cursor-pointer shadow-2xs"
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>Ledger</span>
                                      </button>
                                    )}
                                    {canManageLoans && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditMemberLoanModal(loan)}
                                          className="p-1.5 rounded-lg border border-outline-variant/60 text-neutral-500 hover:text-primary dark:hover:text-secondary hover:bg-primary/10 dark:hover:bg-secondary/10 transition-colors cursor-pointer"
                                          title="Edit Loan"
                                        >
                                          <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setLoanModalError(null);
                                            setDeletingMemberLoan(loan);
                                          }}
                                          className="p-1.5 rounded-lg border border-outline-variant/60 text-neutral-500 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                          title="Delete Loan"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Share Capital Ledger */}
            {activeTab === 'share_capital' && (
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/40 rounded-2xl">
                    <span className="text-[10px] uppercase font-bold text-neutral-400 font-label">Current Share Capital</span>
                    <div className="font-headline text-lg font-extrabold text-primary dark:text-secondary mt-1">
                      {formatCurrency(shareCapital?.balance ?? shareCapital?.current_balance ?? balances?.balances?.share_capital ?? 0)}
                    </div>
                  </div>
                  <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/40 rounded-2xl">
                    <span className="text-[10px] uppercase font-bold text-neutral-400 font-label">Total Deposits / Credits</span>
                    <div className="font-headline text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatCurrency(
                        shareCapital?.transactions
                          ?.filter((t: any) => t.transaction_type === 'credit')
                          ?.reduce((sum: number, t: any) => sum + parseFloat(t.amount || 0), 0) ?? balances?.balances?.share_capital ?? 0
                      )}
                    </div>
                  </div>
                  <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/40 rounded-2xl">
                    <span className="text-[10px] uppercase font-bold text-neutral-400 font-label">Total Withdrawals</span>
                    <div className="font-headline text-lg font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                      {formatCurrency(
                        shareCapital?.transactions
                          ?.filter((t: any) => t.transaction_type === 'debit' && (!t.status || t.status === 'completed'))
                          ?.reduce((sum: number, t: any) => sum + parseFloat(t.amount || 0), 0) ?? 0
                      )}
                    </div>
                  </div>
                </div>

                {(user?.role === 'admin' || user?.role === 'staff') && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingScTx(null);
                        setScDate(new Date().toISOString().split('T')[0]);
                        setScAmount('');
                        setScPaymentMethod('otc');
                        setScPaymentRefNo('');
                        setScError(null);
                        setIsAddScModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Entry</span>
                    </button>
                  </div>
                )}

                {/* Share Capital Transactions Table */}
                <div className="border border-outline-variant/50 rounded-2xl overflow-hidden bg-white dark:bg-surface-container-low shadow-sm">
                  <div className="overflow-x-auto max-h-[450px] overflow-y-auto scrollbar-thin">
                    <table className="w-full text-left border-collapse min-w-[650px]">
                      <thead className="sticky top-0 z-10 bg-surface-container-low dark:bg-surface-container-high/80 backdrop-blur-md border-b border-outline-variant/60">
                        <tr>
                          <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">#</th>
                          <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Transaction Date</th>
                          <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Invoice / Mode</th>
                          <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Amount</th>
                          <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">Running Balance</th>
                          <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Remarks / Source</th>
                          {(user?.role === 'admin' || user?.role === 'staff') && (
                            <th className="px-3.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-center whitespace-nowrap">Actions</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 font-body text-xs text-on-surface dark:text-white/90">
                        {(() => {
                          const postedTxs = (shareCapital?.transactions || []).filter(
                            (tx: any) => !tx.status || tx.status === 'completed'
                          );

                          if (postedTxs.length === 0) {
                            return (
                              <tr>
                                <td colSpan={(user?.role === 'admin' || user?.role === 'staff') ? 7 : 6} className="px-4 py-8 text-center text-neutral-400 text-xs italic">
                                  No share capital transactions recorded.
                                </td>
                              </tr>
                            );
                          }

                          return postedTxs.map((tx: any, idx: number) => (
                            <tr key={tx.id || idx} className="hover:bg-neutral/5 dark:hover:bg-white/5 transition-colors">
                              <td className="px-3.5 py-3 font-mono text-[11px] text-neutral-400">{idx + 1}</td>
                              <td className="px-3.5 py-3 font-mono text-[11px] whitespace-nowrap text-neutral-600 dark:text-neutral-300">
                                {new Date(tx.transaction_date).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </td>
                              <td className="px-3.5 py-3 whitespace-nowrap">
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-neutral/10 text-neutral-600 dark:text-neutral-300">
                                  {tx.invoice_no || tx.mode || 'SD'}
                                </span>
                              </td>
                              <td className={`px-3.5 py-3 font-mono font-bold whitespace-nowrap ${
                                tx.transaction_type === 'debit'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}>
                                {tx.transaction_type === 'debit' ? '-' : '+'}{formatCurrency(tx.amount)}
                              </td>
                              <td className="px-3.5 py-3 font-mono font-extrabold text-on-surface dark:text-white whitespace-nowrap">
                                {formatCurrency(tx.balance_after)}
                              </td>
                              <td className="px-3.5 py-3 text-neutral-500 text-xs truncate max-w-xs">
                                {tx.remarks || 'Share capital placement'}
                              </td>
                              {(user?.role === 'admin' || user?.role === 'staff') && (
                                <td className="px-3.5 py-3 text-center whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingScTx(tx);
                                        const d = tx.transaction_date ? new Date(tx.transaction_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
                                        setScDate(d);
                                        setScAmount(String(tx.amount ?? ''));
                                        setScError(null);
                                        setIsAddScModalOpen(true);
                                      }}
                                      title="Edit entry"
                                      className="p-1.5 rounded-lg border border-outline-variant/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-neutral-600 dark:text-neutral-300 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setScError(null);
                                        setDeletingScTx(tx);
                                      }}
                                      title="Delete entry"
                                      className="p-1.5 rounded-lg border border-outline-variant/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-neutral-600 dark:text-neutral-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Audit Logs */}
            {activeTab === 'logs' && (
              <div className="p-6 space-y-4">
                {member.status_history && member.status_history.length === 0 ? (
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 italic text-center py-6">
                    No historical status modifications logged.
                  </p>
                ) : (
                  <div className="relative border-l border-outline-variant/60 ml-3 pl-5 space-y-6">
                    {member.status_history?.map((log: any) => (
                      <div key={log.id} className="relative">
                        <div className="absolute -left-[26px] top-1.5 w-3 h-3 rounded-full bg-outline-variant border-2 border-white dark:border-surface"></div>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold font-label px-2 py-0.5 bg-neutral/10 rounded-full text-neutral-600 dark:text-neutral-400 font-mono">
                              {log.previous_status || 'initial'}
                            </span>
                            <span className="text-xs text-neutral-600 dark:text-neutral-400">➔</span>
                            <span className={`text-xs font-bold font-label px-2 py-0.5 rounded-full ${
                              log.new_status === 'active' ? 'bg-primary/10 text-primary' : 'bg-tertiary/10 text-tertiary'
                            }`}>
                              {log.new_status}
                            </span>
                            <span className="text-[10px] text-neutral-600 dark:text-neutral-400 ml-auto font-mono">
                              {new Date(log.changed_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface dark:text-white/80">{log.remarks}</p>
                          <p className="text-[10px] text-neutral-600 dark:text-neutral-400 font-semibold">
                            Logged by: @{log.changed_by_username || 'system'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-lg shadow-2xl p-6 relative animate-modal-pop overflow-visible">
            <button
              onClick={() => setIsEditModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white mb-4">Edit Profile Details</h2>

            {editError && (
              <div className="p-3 mb-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2">
                <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditProfileSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="font-label text-xs font-bold text-primary dark:text-secondary px-1">Member ID / System Code</label>
                <input
                  type="text"
                  value={memberNo}
                  onChange={(e) => setMemberNo(e.target.value)}
                  placeholder="e.g. 2026-41"
                  className="w-full px-3.5 py-2.5 text-xs font-mono font-bold bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Mr., Ms., Engr., Dr."
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">TIN (Taxpayer ID)</label>
                  <input
                    type="text"
                    value={tin}
                    onChange={(e) => setTin(e.target.value)}
                    placeholder="000-000-000-000"
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5 col-span-1">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Middle Name</label>
                  <input
                    type="text"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5 col-span-1">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Age</label>
                  <input
                    type="number"
                    min={18}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 28"
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5 col-span-1">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Date of Birth</label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Sex / Gender</label>
                  <AnimatedSelect
                    value={gender}
                    onChange={(val) => setGender(val)}
                    placeholder="Select Gender"
                    options={[
                      { value: '', label: 'Select Gender' },
                      { value: 'Male', label: 'Male' },
                      { value: 'Female', label: 'Female' },
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Civil Status</label>
                  <AnimatedSelect
                    value={civilStatus}
                    onChange={(val) => setCivilStatus(val)}
                    placeholder="Select Civil Status"
                    options={[
                      { value: '', label: 'Select Civil Status' },
                      { value: 'Single', label: 'Single' },
                      { value: 'Married', label: 'Married' },
                      { value: 'Widowed', label: 'Widowed' },
                      { value: 'Separated', label: 'Separated' },
                      { value: 'Divorced', label: 'Divorced' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Phone Number</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Membership Type *</label>
                  <AnimatedSelect
                    value={membershipType}
                    onChange={(val) => setMembershipType(val as 'Regular' | 'Associate')}
                    className="font-semibold"
                    options={[
                      { value: 'Regular', label: 'Regular Member (Full Rights & Loans)' },
                      { value: 'Associate', label: 'Associate Member (Non-Voting / Restricted)' },
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Home Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street details, City"
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2 px-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isVerified}
                  id="isVerifiedCheckbox"
                  onClick={() => setIsVerified((prev) => !prev)}
                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                    isVerified
                      ? 'bg-primary dark:bg-secondary border-primary dark:border-secondary text-white dark:text-neutral-950 shadow-xs'
                      : 'bg-white dark:bg-surface border-outline-variant hover:border-primary/60'
                  }`}
                >
                  <Check
                    className={`w-3.5 h-3.5 stroke-[3] transition-all duration-200 ${
                      isVerified ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                    }`}
                  />
                </button>
                <label
                  htmlFor="isVerifiedCheckbox"
                  onClick={() => setIsVerified((prev) => !prev)}
                  className="font-label text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer select-none"
                >
                  Fully Verified (Unlocks Loan Privileges)
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingProfile}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 disabled:opacity-60"
                >
                  {updatingProfile ? 'Saving Details...' : 'Save Details'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Status Modal */}
      {isStatusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop">
            <button
              onClick={() => setIsStatusModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="font-headline text-lg font-bold text-on-surface dark:text-white mb-4">Modify Account Status</h2>

            {statusError && (
              <div className="p-3 mb-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2">
                <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                <span>{statusError}</span>
              </div>
            )}

            <form onSubmit={handleStatusChangeSubmit} className="space-y-4">
              <div className="space-y-1.5" ref={statusSelectRef}>
                <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Select Status</label>
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={isStatusSelectOpen}
                    onClick={() => {
                      setIsMembershipSelectOpen(false);
                      setIsStatusSelectOpen((prev) => !prev);
                    }}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white font-semibold flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>
                      {({
                        pending: 'Pending Review',
                        approved: 'Approved',
                        disapproved: 'Disapproved',
                        active: 'Active',
                        dormant: 'Dormant',
                        withdrawn: 'Withdrawn',
                      } as Record<string, string>)[newStatus] || 'Active'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-primary dark:text-secondary transition-transform duration-200 ${
                        isStatusSelectOpen ? 'rotate-180' : 'rotate-0'
                      }`}
                    />
                  </button>

                  <div
                    className={`absolute left-0 right-0 mt-1.5 z-50 rounded-xl border border-outline-variant bg-white dark:bg-neutral-900 shadow-lg overflow-hidden origin-top transition-all duration-200 ease-out ${
                      isStatusSelectOpen
                        ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                        : 'opacity-0 scale-95 -translate-y-1.5 pointer-events-none'
                    }`}
                  >
                    {[
                      { value: 'pending' as const, label: 'Pending Review' },
                      { value: 'approved' as const, label: 'Approved' },
                      { value: 'disapproved' as const, label: 'Disapproved' },
                      { value: 'active' as const, label: 'Active' },
                      { value: 'dormant' as const, label: 'Dormant' },
                      { value: 'withdrawn' as const, label: 'Withdrawn' },
                    ].map((opt) => {
                      const selected = newStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setNewStatus(opt.value);
                            if (['withdrawn', 'dormant'].includes(opt.value) && member?.membership_type === 'Associate') {
                              setNewMembershipType('Associate');
                            }
                            setIsStatusSelectOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5" ref={membershipSelectRef}>
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">Membership Type</label>
                  <div className="relative">
                    <button
                      type="button"
                      aria-expanded={isMembershipSelectOpen}
                      onClick={() => {
                        setIsStatusSelectOpen(false);
                        setIsMembershipSelectOpen((prev) => !prev);
                      }}
                      className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white font-semibold flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>{newMembershipType === 'Associate' ? 'Associate Member' : 'Regular Member'}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-primary dark:text-secondary transition-transform duration-200 ${
                          isMembershipSelectOpen ? 'rotate-180' : 'rotate-0'
                        }`}
                      />
                    </button>

                    <div
                      className={`absolute left-0 right-0 mt-1.5 z-30 rounded-xl border border-outline-variant bg-white dark:bg-neutral-900 shadow-lg overflow-hidden origin-top transition-all duration-200 ease-out ${
                        isMembershipSelectOpen
                          ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                          : 'opacity-0 scale-95 -translate-y-1.5 pointer-events-none'
                      }`}
                    >
                      {[
                        { value: 'Regular' as const, label: 'Regular Member' },
                        { value: 'Associate' as const, label: 'Associate Member' },
                      ].map((opt) => {
                        const selected = newMembershipType === opt.value;
                        const isRegularBlocked =
                          opt.value === 'Regular' &&
                          ['withdrawn', 'dormant'].includes(newStatus) &&
                          member?.membership_type !== 'Regular';
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={isRegularBlocked}
                            onClick={() => {
                              if (isRegularBlocked) return;
                              setNewMembershipType(opt.value);
                              setIsMembershipSelectOpen(false);
                            }}
                            title={
                              isRegularBlocked
                                ? 'Change status to Active or Pending Review first to become a Regular Member'
                                : undefined
                            }
                            className={`w-full px-3.5 py-2.5 text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                              isRegularBlocked
                                ? 'opacity-40 cursor-not-allowed text-neutral-400'
                                : selected
                                ? 'bg-primary/10 dark:bg-secondary/15 text-primary dark:text-secondary cursor-pointer'
                                : 'text-on-surface dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {['withdrawn', 'dormant'].includes(newStatus) && member?.membership_type !== 'Regular' && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 px-1">
                      Change status to Active or Pending Review first to promote to Regular Member.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="font-label text-xs text-neutral-600 dark:text-neutral-400 px-1">
                    Effective / Regularization Date
                  </label>
                  <input
                    type="date"
                    disabled={newMembershipType !== 'Regular' && member?.membership_type !== 'Regular'}
                    value={newRegularizationDate}
                    onChange={(e) => setNewRegularizationDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-surface border border-outline-variant rounded-xl focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-on-surface dark:text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(false)}
                  className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 disabled:opacity-60"
                >
                  {updatingStatus ? 'Updating Status...' : 'Apply Status Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Member Confirmation Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-md shadow-2xl p-6 relative animate-modal-pop">
            <button
              onClick={() => setIsDeleteModalOpen(false)}
              disabled={isDeleting}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
            
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-600 dark:text-red-400 flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-headline text-base font-bold text-on-surface dark:text-white">Remove Member Account</h2>
                <p className="text-xs text-neutral-500">Permanent ledger & data removal</p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 mb-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl text-xs flex gap-2">
                <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 rounded-2xl text-red-800 dark:text-red-300 text-xs font-medium space-y-1.5 mb-5">
              <p>Are you sure you want to permanently delete <strong>{member.first_name} {member.last_name}</strong>?</p>
              <p className="text-[11px] text-red-700 dark:text-red-400">
                This will permanently delete this member along with all associated loan contracts, repayment schedules, payment history, share capital transactions, and ledger logs. <strong>This action cannot be undone.</strong>
              </p>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={isDeleting}
                className="px-6 py-2.5 border border-outline-variant rounded-full text-xs font-bold hover:bg-neutral/5 text-neutral-600 dark:text-neutral-400 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteMember}
                disabled={isDeleting}
                className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 disabled:opacity-60 cursor-pointer flex items-center gap-2"
              >
                {isDeleting ? 'Deleting Member...' : 'Delete Member & Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loan Billing Ledger Modal */}
      {selectedLoanIdForLedger && (
        <LoanBillingLedgerModal
          loanId={selectedLoanIdForLedger}
          onClose={() => setSelectedLoanIdForLedger(null)}
        />
      )}

      {/* Add Share Capital Entry Modal */}
      {isAddScModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl p-6 animate-modal-pop">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <PiggyBank className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="font-headline text-base font-bold text-on-surface dark:text-white">
                    {editingScTx ? 'Edit Share Capital Entry' : 'Add Share Capital Entry'}
                  </h2>
                  <p className="text-[11px] text-neutral-500">{member.first_name} {member.last_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setIsAddScModalOpen(false); setEditingScTx(null); }}
                className="p-1.5 rounded-full hover:bg-neutral/10 text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {scError && (
              <div className="p-3 mb-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-2xl text-xs flex gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{scError}</span>
              </div>
            )}

            <form onSubmit={handleAddShareCapitalSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Transaction Date</label>
                  <input
                    type="date"
                    value={scDate}
                    onChange={(e) => setScDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container text-on-surface dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Amount (₱) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={scAmount}
                    onChange={(e) => setScAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container font-mono font-bold text-on-surface dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {!editingScTx && (
                <>
                  <div className="space-y-2 pt-1">
                    <label className="block text-[10px] font-bold uppercase text-neutral-500">Select Deposit Channel:</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => { setScPaymentMethod('gcash'); setScPaymentRefNo(''); }}
                        className={`p-3 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${
                          scPaymentMethod === 'gcash'
                            ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                            : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                        }`}
                      >
                        <WalletCards className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                        <div>
                          <span className="font-bold text-xs block text-on-surface dark:text-white">GCash</span>
                          <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">Instant online GCash mobile wallet transfer</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setScPaymentMethod('bank_transfer'); setScPaymentRefNo(''); }}
                        className={`p-3 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${
                          scPaymentMethod === 'bank_transfer'
                            ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                            : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                        }`}
                      >
                        <Building className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                        <div>
                          <span className="font-bold text-xs block text-on-surface dark:text-white">Bank Transfer</span>
                          <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">Direct deposit to BDO Account</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setScPaymentMethod('payroll'); setScPaymentRefNo(''); }}
                        className={`p-3 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${
                          scPaymentMethod === 'payroll'
                            ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                            : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                        }`}
                      >
                        <Lock className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                        <div>
                          <span className="font-bold text-xs block text-on-surface dark:text-white">Salary Deduction</span>
                          <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">Deduct from upcoming payslip</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setScPaymentMethod('otc'); setScPaymentRefNo(''); }}
                        className={`p-3 rounded-xl border transition-all text-left flex items-start gap-2 cursor-pointer ${
                          scPaymentMethod === 'otc'
                            ? 'bg-primary/5 dark:bg-secondary/5 border-primary dark:border-secondary ring-2 ring-primary/20 dark:ring-secondary/20'
                            : 'border-outline-variant/65 bg-transparent hover:border-neutral/30'
                        }`}
                      >
                        <Users className="w-4 h-4 mt-0.5 text-primary dark:text-secondary flex-shrink-0" />
                        <div>
                          <span className="font-bold text-xs block text-on-surface dark:text-white">Hand-in</span>
                          <span className="text-[9px] text-neutral-500 block leading-tight mt-0.5">Hand-in cash to the co-op cashier</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {scPaymentMethod === 'payroll' && (
                    <div className="p-3 border border-outline-variant/65 rounded-xl bg-neutral/5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-neutral-700 dark:text-neutral-300">Select Payroll Cutoff:</span>
                        <span className="text-[10px] font-mono uppercase bg-primary/10 dark:bg-secondary/10 text-primary dark:text-secondary px-2 py-0.5 rounded-full font-extrabold">
                          {scSalaryDeductionMode === 'SD' ? '15th Cutoff' : scSalaryDeductionMode === 'SD30' ? '30th Cutoff' : '15th & 30th Cutoffs'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['SD', 'SD30', 'SD2'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setScSalaryDeductionMode(mode)}
                            className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                              scSalaryDeductionMode === mode
                                ? 'bg-primary/10 dark:bg-secondary/10 border-primary dark:border-secondary ring-2 ring-primary/20'
                                : 'border-outline-variant/65 bg-white dark:bg-surface-container-high hover:border-neutral/40'
                            }`}
                          >
                            <span className="font-extrabold text-xs block text-on-surface dark:text-white">{mode}</span>
                            <span className="text-[9px] text-neutral-500">
                              {mode === 'SD' ? '15th' : mode === 'SD30' ? '30th' : '15th & 30th'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {scPaymentMethod === 'gcash' && (
                    <div className="p-3 border border-outline-variant/65 rounded-xl bg-neutral/5 space-y-2 text-xs">
                      <div className="flex justify-between items-center font-bold">
                        <span className="text-neutral-600 dark:text-neutral-400">GCash Account Name:</span>
                        <span className="text-on-surface dark:text-white font-extrabold">Michelle Pable</span>
                      </div>
                      <div className="flex justify-between items-center font-bold">
                        <span className="text-neutral-600 dark:text-neutral-400">Co-op GCash Number:</span>
                        <span className="font-mono text-primary dark:text-secondary font-extrabold">09498664041</span>
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="Enter GCash Reference No. (e.g. 10029384)"
                        value={scPaymentRefNo}
                        onChange={(e) => setScPaymentRefNo(e.target.value)}
                        className="w-full px-3 py-2 border border-outline-variant/65 rounded-lg bg-white dark:bg-surface-container-high text-xs font-mono font-bold focus:outline-none focus:border-primary text-on-surface dark:text-white"
                      />
                    </div>
                  )}

                  {scPaymentMethod === 'bank_transfer' && (
                    <div className="p-3 border border-outline-variant/65 rounded-xl bg-neutral/5 dark:bg-surface-container space-y-2 text-xs">
                      <div className="space-y-0.5 pb-1 border-b border-outline-variant/30">
                        <div className="text-[10px] uppercase font-bold tracking-wider text-neutral-500 dark:text-neutral-400">Account Name:</div>
                        <div className="font-semibold text-on-surface dark:text-white text-xs">
                          UNIVERSITY OF CEBU - METC MULTIPURPOSE COOPERATIVE (UC-METC MPC)
                        </div>
                      </div>
                      <div className="flex justify-between items-center font-bold">
                        <span className="text-neutral-600 dark:text-neutral-400">BDO Account No:</span>
                        <span className="font-mono text-primary dark:text-secondary font-extrabold tracking-wider">007050082810</span>
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="Enter Bank Deposit/Ref No. (e.g. BDO-98213)"
                        value={scPaymentRefNo}
                        onChange={(e) => setScPaymentRefNo(e.target.value)}
                        className="w-full px-3 py-2 border border-outline-variant/65 rounded-lg bg-white dark:bg-surface-container-high text-xs font-mono font-bold focus:outline-none focus:border-primary text-on-surface dark:text-white"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => { setIsAddScModalOpen(false); setEditingScTx(null); }}
                  disabled={scSubmitting}
                  className="px-5 py-2 rounded-full border border-outline-variant text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/5 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scSubmitting}
                  className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {scSubmitting ? 'Saving...' : editingScTx ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Share Capital Entry Confirmation Modal */}
      {deletingScTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4 animate-modal-backdrop">
          <div className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-sm shadow-2xl p-6 animate-modal-pop">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Trash2 className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="font-headline text-base font-bold text-on-surface dark:text-white">Delete Share Capital Entry</h2>
                <p className="text-[11px] text-neutral-500">{member.first_name} {member.last_name}</p>
              </div>
            </div>

            {scError && (
              <div className="p-3 mb-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-2xl text-xs flex gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{scError}</span>
              </div>
            )}

            <p className="text-xs text-neutral-600 dark:text-neutral-300 mb-5">
              Remove entry of <strong>{formatCurrency(deletingScTx.amount)}</strong> dated{' '}
              <strong>
                {deletingScTx.transaction_date
                  ? new Date(deletingScTx.transaction_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                  : 'N/A'}
              </strong>
              ? Running balances will recalculate automatically.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingScTx(null)}
                disabled={scSubmitting}
                className="px-5 py-2 rounded-full border border-outline-variant text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/5 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteShareCapitalConfirm}
                disabled={scSubmitting}
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {scSubmitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Member Loan Modal */}
      {isLoanModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-sm animate-modal-backdrop"
          onClick={() => !loanSubmitting && setIsLoanModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden bg-white dark:bg-surface-container-low border border-outline-variant rounded-3xl shadow-2xl animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-outline-variant/30 shrink-0">
              <h3 className="font-headline text-base font-bold text-on-surface dark:text-white flex items-center gap-2">
                <Banknote className="w-5 h-5 text-primary dark:text-secondary" />
                <span>{editingMemberLoan ? 'Edit Member Loan' : 'Add Member Loan'}</span>
              </h3>
              <button
                type="button"
                onClick={() => !loanSubmitting && setIsLoanModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral/10 text-neutral-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMemberLoan} className="flex-1 overflow-y-auto px-6 py-4 space-y-4 scrollbar-thin">
              {loanModalError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-2xl text-xs flex gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{loanModalError}</span>
                </div>
              )}
              {!editingMemberLoan && (
                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Loan Product *
                  </label>
                  <AnimatedSelect
                    value={loanProductId}
                    onChange={(val) => {
                      setLoanProductId(val);
                      const prod = loanProducts.find((p) => String(p.id) === val);
                      if (prod?.term_months) setLoanTerms(String(prod.term_months));
                      if (prod?.interest_rate != null) {
                        const r = parseFloat(prod.interest_rate);
                        setLoanInterestRate(String(r <= 1 ? +(r * 100).toFixed(4) : r));
                      }
                      if (prod?.amortization_type) setLoanAmortType(prod.amortization_type);
                    }}
                    placeholder="Select loan product..."
                    options={loanProducts.map((p) => ({
                      value: String(p.id),
                      label: `${p.name} (${p.term_months} mos)`,
                    }))}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    LAF No.
                  </label>
                  <input
                    type="text"
                    value={loanLafNo}
                    onChange={(e) => setLoanLafNo(e.target.value)}
                    placeholder="e.g. 25-565 or 26-483"
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Status *
                  </label>
                  <AnimatedSelect
                    value={loanStatus}
                    onChange={(val) => setLoanStatus(val)}
                    options={[
                      { value: 'disbursed', label: 'Active / Disbursed' },
                      { value: 'fully_paid', label: 'Fully Paid' },
                      { value: 'approved', label: 'Approved (Un-disbursed)' },
                      { value: 'pending_approval', label: 'Pending Approval' },
                      ...(editingMemberLoan
                        ? [
                            { value: 'defaulted', label: 'Defaulted' },
                            { value: 'cancelled', label: 'Cancelled' },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Principal Amount (₱) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={loanPrincipal}
                    onChange={(e) => setLoanPrincipal(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-mono font-bold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Term (Months) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={loanTerms}
                    onChange={(e) => setLoanTerms(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-mono font-bold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Interest Rate (% / mo)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={loanInterestRate}
                    onChange={(e) => setLoanInterestRate(e.target.value)}
                    placeholder="2"
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-mono font-bold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Application Date
                  </label>
                  <input
                    type="date"
                    value={loanAppliedAt}
                    onChange={(e) => setLoanAppliedAt(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Release / Disbursed Date
                  </label>
                  <input
                    type="date"
                    value={loanDisbursedAt}
                    onChange={(e) => setLoanDisbursedAt(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Account
                  </label>
                  <AnimatedSelect
                    value={loanAccountClass}
                    onChange={(val) => setLoanAccountClass(val)}
                    options={[
                      { value: 'Non DOSRI', label: 'Non DOSRI' },
                      { value: 'DOSRI', label: 'DOSRI' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Payment Mode
                  </label>
                  <AnimatedSelect
                    value={loanPaymentMode}
                    onChange={(val) => setLoanPaymentMode(val)}
                    options={[
                      { value: 'Hand-in', label: 'Hand-in' },
                      { value: 'SD 2', label: 'SD 2' },
                      { value: 'SD 15', label: 'SD 15' },
                      { value: 'SD 30', label: 'SD 30' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Amortization Type
                  </label>
                  <AnimatedSelect
                    value={loanAmortType}
                    onChange={(val) => setLoanAmortType(val)}
                    options={[
                      { value: 'diminishing_balance', label: 'Diminishing Balance' },
                      { value: 'add_on_flat', label: 'Add-On / Flat' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Purpose
                  </label>
                  <AnimatedSelect
                    value={loanPurpose}
                    onChange={(val) => setLoanPurpose(val)}
                    options={[
                      { value: 'Medical/Emergency', label: 'Medical/Emergency' },
                      { value: 'Special Events', label: 'Special Events' },
                      { value: 'Education', label: 'Education' },
                      { value: 'Home Improvement', label: 'Home Improvement' },
                      { value: 'Personal/Family', label: 'Personal/Family' },
                      { value: 'Business/Livelihood', label: 'Business/Livelihood' },
                      { value: 'Other', label: 'Other' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                    Co-Maker Name
                  </label>
                  <input
                    type="text"
                    value={loanCoMakerName}
                    onChange={(e) => setLoanCoMakerName(e.target.value)}
                    placeholder="Optional co-maker full name"
                    className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-xs font-bold text-on-surface dark:text-neutral-300 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={loanRemarks}
                  onChange={(e) => setLoanRemarks(e.target.value)}
                  placeholder="Optional notes (e.g. 2025 balance forward)"
                  className="w-full px-3.5 py-2.5 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant rounded-xl text-xs font-semibold text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              {editingMemberLoan && loanStatus !== 'fully_paid' && (
                <label className="group flex items-start gap-3 p-2.5 -mx-2.5 rounded-2xl hover:bg-neutral-100/70 dark:hover:bg-neutral-800/40 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer select-none transition-colors duration-200">
                  <input
                    type="checkbox"
                    checked={loanRecalcSchedules}
                    onChange={(e) => setLoanRecalcSchedules(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-all duration-200 group-active:scale-90 ${
                      loanRecalcSchedules
                        ? 'bg-primary dark:bg-secondary border-primary dark:border-secondary text-white dark:text-neutral-950 shadow-xs'
                        : 'bg-white dark:bg-surface-container-high border-outline-variant group-hover:border-primary/60 dark:group-hover:border-secondary/60'
                    }`}
                  >
                    <Check className={`w-3 h-3 stroke-[3] transition-all duration-200 ${loanRecalcSchedules ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} />
                  </span>
                  <span>
                    <strong className="font-semibold text-on-surface dark:text-white">Recalculate Amortization Schedule & Maturity Date</strong>
                    <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                      Updates due dates and remaining balance if no payments have been recorded yet.
                    </span>
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLoanModalOpen(false)}
                  disabled={loanSubmitting}
                  className="px-5 py-2 rounded-full border border-outline-variant text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/5 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loanSubmitting}
                  className="px-5 py-2 rounded-full bg-primary dark:bg-secondary text-white dark:text-neutral-950 text-xs font-bold shadow-xs hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  {loanSubmitting ? 'Saving...' : editingMemberLoan ? 'Save Changes' : 'Create Loan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Member Loan Confirmation Modal */}
      {deletingMemberLoan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-sm animate-modal-backdrop"
          onClick={() => !loanSubmitting && setDeletingMemberLoan(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-surface-container-low border border-outline-variant rounded-3xl p-6 shadow-2xl animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-headline text-base font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>Delete Loan Contract</span>
              </h3>
              <button
                type="button"
                onClick={() => !loanSubmitting && setDeletingMemberLoan(null)}
                className="p-1.5 rounded-full hover:bg-neutral/10 text-neutral-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loanModalError && (
              <div className="p-3 mb-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-2xl text-xs flex gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{loanModalError}</span>
              </div>
            )}

            <p className="text-xs text-neutral-600 dark:text-neutral-300 mb-5">
              Permanently delete{' '}
              <strong>
                {deletingMemberLoan.laf_no ? `LAF #${deletingMemberLoan.laf_no}` : deletingMemberLoan.product_name || 'this loan'}
              </strong>{' '}
              ({formatCurrency(deletingMemberLoan.principal_amount)})? Loans with recorded payments cannot be deleted.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingMemberLoan(null)}
                disabled={loanSubmitting}
                className="px-5 py-2 rounded-full border border-outline-variant text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral/5 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteMemberLoanConfirm}
                disabled={loanSubmitting}
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {loanSubmitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
