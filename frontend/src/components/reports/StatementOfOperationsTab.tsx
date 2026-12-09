'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  Scale,
  Eye,
  EyeOff,
  Search,
  X,
  ExternalLink,
  FileText,
  CreditCard
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types (shape returned by GET /reports/statement-of-operations)
// ---------------------------------------------------------------------------
export interface SooTransaction {
  date: string;
  month?: number | null;
  year?: number | null;
  payee: string;
  particulars?: string;
  voucher_no?: string | null;
  voucher_id?: string | null;
  or_no?: string | null;
  lf_no?: string | null;
  source?: 'check_voucher' | 'revolving_fund' | 'collection' | 'disbursement' | string;
  amount: number;
}

interface SooLine {
  code: string;
  title: string;
  description: string;
  always_show: boolean;
  current: number[];
  previous: number[];
  transactions?: SooTransaction[];
}

interface SooGroup {
  title: string;
  total_label: string | null;
  lines: SooLine[];
}

interface SooSection {
  key: string;
  title: string;
  plain_title: string;
  description: string;
  total_label: string;
  groups: SooGroup[];
}

interface SooResponse {
  year: number;
  previous_year: number;
  statement: {
    revenues: SooSection[];
    expenses: SooSection[];
    loan_repayments?: SooSection[];
  };
}

// The 4 columns of the official statement
interface Figures {
  thisMonth: number;
  ytd: number;
  lastYtd: number;
  variance: number;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const emptyFigures = (): Figures => ({ thisMonth: 0, ytd: 0, lastYtd: 0, variance: 0 });

const addFigures = (a: Figures, b: Figures): Figures => ({
  thisMonth: a.thisMonth + b.thisMonth,
  ytd: a.ytd + b.ytd,
  lastYtd: a.lastYtd + b.lastYtd,
  variance: a.variance + b.variance
});

const subFigures = (a: Figures, b: Figures): Figures => ({
  thisMonth: a.thisMonth - b.thisMonth,
  ytd: a.ytd - b.ytd,
  lastYtd: a.lastYtd - b.lastYtd,
  variance: a.variance - b.variance
});

const peso = (n: number) =>
  `₱${(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const plain = (n: number) =>
  (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const HighlightText = ({ text, query }: { text?: string; query: string }) => {
  if (!text) return null;
  if (!query) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark
            key={i}
            className="bg-emerald-200 dark:bg-emerald-800 text-emerald-950 dark:text-emerald-100 rounded-xs px-0.5 font-bold"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

type SelectedPeriod = number | 'ytd';

interface Props {
  initialYear: number;
  initialMonth: number; // 1-12
}

export default function StatementOfOperationsTab({ initialYear, initialMonth }: Props) {
  const [year, setYear] = useState<number>(initialYear);
  const [selectedPeriod, setSelectedPeriod] = useState<SelectedPeriod>('ytd');
  const [data, setData] = useState<SooResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);
  const yearDropdownRef = useRef<HTMLDivElement>(null);

  // Active YTD end month follows the current calendar month for the current year, and December for completed past years.
  const ytdEndMonthIdx = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    if (year < curYear) return 11;
    if (year === curYear) return curMonth;
    return 0;
  }, [year]);

  // Disable upcoming months until that month actually arrives on the 1st
  const isMonthDisabled = useCallback((mIdx: number) => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth(); // 0 = Jan, 10 = Nov, 11 = Dec

    if (year > curYear) return true;
    if (year === curYear) return mIdx > curMonth;
    return false;
  }, [year]);

  // Safeguard: if a disabled month is selected, automatically switch back to YTD
  useEffect(() => {
    if (typeof selectedPeriod === 'number' && isMonthDisabled(selectedPeriod)) {
      setSelectedPeriod('ytd');
    }
  }, [selectedPeriod, isMonthDisabled]);

  const router = useRouter();
  const searchParams = useSearchParams();
  const consumedDeepLinkRef = useRef<string | null>(null);
  const [selectedLineModal, setSelectedLineModal] = useState<SooLine | null>(null);
  const [lineModalSearch, setLineModalSearch] = useState('');
  const [lineModalMonthFilter, setLineModalMonthFilter] = useState<number | 'all'>('all');

  // Re-open Account Ledger Breakdown modal when returning from Disbursement/Check Voucher
  useEffect(() => {
    if (!data || !searchParams) return;
    const tabParam = searchParams.get('tab');
    const accountParam = searchParams.get('account');
    const subViewParam = searchParams.get('subview');
    if (tabParam !== 'statement_of_operations' || !accountParam) return;

    const deepLinkKey = `${tabParam}::${accountParam}::${subViewParam || 'all'}::${data.year}`;
    if (consumedDeepLinkRef.current === deepLinkKey) return;

    const targetLower = accountParam.trim().toLowerCase();
    const allSections = [
      ...(data.statement.revenues || []),
      ...(data.statement.expenses || []),
      ...(data.statement.loan_repayments || []),
    ];
    let matchedLine: SooLine | null = null;
    for (const sec of allSections) {
      for (const grp of sec.groups || []) {
        const found = (grp.lines || []).find(
          (l) => l.title.trim().toLowerCase() === targetLower
        );
        if (found) {
          matchedLine = found;
          break;
        }
      }
      if (matchedLine) break;
    }

    if (matchedLine) {
      consumedDeepLinkRef.current = deepLinkKey;
      setSelectedLineModal(matchedLine);
      if (subViewParam && subViewParam !== 'all') {
        const parsedMonth = parseInt(subViewParam, 10);
        if (!isNaN(parsedMonth) && parsedMonth >= 0 && parsedMonth <= 11) {
          setLineModalMonthFilter(parsedMonth);
        } else {
          setLineModalMonthFilter('all');
        }
      } else {
        setLineModalMonthFilter('all');
      }
    }
  }, [data, searchParams]);

  const closeLineModal = useCallback(() => {
    setSelectedLineModal(null);
    setLineModalSearch('');
  }, []);

  // Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedLineModal) {
        closeLineModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLineModal, closeLineModal]);

  const lineModalTransactions = useMemo(() => {
    if (!selectedLineModal) return [];
    let list = selectedLineModal.transactions || [];

    // Filter by month
    if (lineModalMonthFilter !== 'all') {
      const targetMonthNum = lineModalMonthFilter + 1; // 1-12
      list = list.filter(t => {
        if (t.month) return t.month === targetMonthNum;
        if (t.date && t.date !== 'N/A') {
          return Number(t.date.slice(5, 7)) === targetMonthNum;
        }
        return false;
      });
    }

    // Filter by search query
    if (lineModalSearch.trim()) {
      const qModal = lineModalSearch.toLowerCase().trim();
      list = list.filter(t =>
        String(t.payee || '').toLowerCase().includes(qModal) ||
        String(t.particulars || '').toLowerCase().includes(qModal) ||
        String(t.voucher_no || '').toLowerCase().includes(qModal) ||
        String(t.or_no || '').toLowerCase().includes(qModal) ||
        String(t.lf_no || '').toLowerCase().includes(qModal) ||
        String(t.date || '').toLowerCase().includes(qModal) ||
        String(t.amount || '').includes(qModal)
      );
    }

    return list;
  }, [selectedLineModal, lineModalMonthFilter, lineModalSearch]);

  const modalPeriodTotal = useMemo(() => {
    if (!selectedLineModal) return 0;
    if (lineModalMonthFilter === 'all') {
      return (selectedLineModal.current || []).reduce((a, b) => a + (b || 0), 0);
    }
    return (selectedLineModal.current || [])[lineModalMonthFilter] || 0;
  }, [selectedLineModal, lineModalMonthFilter]);

  const modalFilteredTotal = useMemo(() => {
    return lineModalTransactions.reduce((acc, t) => acc + (parseFloat(String(t.amount)) || 0), 0);
  }, [lineModalTransactions]);

  const handleOpenTransaction = useCallback((t: SooTransaction) => {
    const isCheckVoucher = Boolean(
      (t.voucher_no && t.voucher_no !== '—' && !t.voucher_no.startsWith('LF') && !t.voucher_no.includes('Liquidation')) ||
      t.voucher_id
    );
    const isRevolvingFund = Boolean(
      !isCheckVoucher && (t.lf_no || (t.voucher_no && (t.voucher_no.startsWith('LF') || t.voucher_no.includes('Liquidation'))))
    );

    if (isCheckVoucher) {
      const params = new URLSearchParams();
      params.set('tab', 'summary');
      if (t.voucher_no && !t.voucher_no.startsWith('LF') && !t.voucher_no.includes('Liquidation')) {
        params.set('voucher', t.voucher_no);
      }
      if (t.voucher_id) params.set('id', t.voucher_id);
      params.set('fromReport', 'statement_of_operations');
      if (selectedLineModal?.title) params.set('returnAccount', selectedLineModal.title);
      params.set('returnSubView', String(lineModalMonthFilter));
      params.set('year', String(year));
      router.push(`/dashboard/disbursement?${params.toString()}`);
      return;
    }

    if (isRevolvingFund) {
      const params = new URLSearchParams();
      params.set('tab', 'revolving_fund_replenishment');
      if (t.lf_no) params.set('search', t.lf_no);
      params.set('fromReport', 'statement_of_operations');
      if (selectedLineModal?.title) params.set('returnAccount', selectedLineModal.title);
      params.set('returnSubView', String(lineModalMonthFilter));
      params.set('year', String(year));
      router.push(`/dashboard/disbursement?${params.toString()}`);
      return;
    }

    // Default: Cashier Collection OR Loan Repayment
    if (t.or_no || t.source === 'collection') {
      const searchVal = t.or_no || t.payee;
      const isUcBilling = /university\s+of\s+cebu|\bbilling\b/i.test(`${t.payee || ''} ${t.particulars || ''}`) || (t as any).source === 'billing';
      const isCredit = (selectedLineModal?.title || '').includes('Principal') || (selectedLineModal?.title || '').includes('Interest') || (selectedLineModal?.title || '').includes('Fines');
      const params = new URLSearchParams();
      params.set('tab', isUcBilling ? 'billing' : (isCredit ? 'credit' : 'all'));
      if (searchVal) params.set('search', searchVal);
      params.set('fromReport', 'statement_of_operations');
      if (selectedLineModal?.title) params.set('returnAccount', selectedLineModal.title);
      params.set('returnSubView', String(lineModalMonthFilter));
      params.set('year', String(year));
      router.push(`/dashboard/collection?${params.toString()}`);
      return;
    }

    // Fallback: loans tracker
    if (t.payee) {
      router.push(`/dashboard/loans?tab=loans&search=${encodeURIComponent(t.payee)}`);
    }
  }, [router, year, selectedLineModal, lineModalMonthFilter]);

  const handleOpenLoan = useCallback((t: SooTransaction) => {
    if (t.payee) {
      router.push(`/dashboard/loans?tab=loans&search=${encodeURIComponent(t.payee)}`);
    }
  }, [router]);

  const isYtd = selectedPeriod === 'ytd';
  const q = searchQuery.toLowerCase().trim();

  const doesLineMatch = useCallback((l: SooLine) => {
    if (!q) return true;
    return (
      l.title.toLowerCase().includes(q) ||
      (l.description && l.description.toLowerCase().includes(q))
    );
  }, [q]);

  const monthHasActivity = useCallback((mIdx: number) => {
    if (!data) return false;
    const inSections = (sections?: SooSection[]) =>
      (sections || []).some(s =>
        s.groups.some(g =>
          g.lines.some(l => Math.abs((l.current || [])[mIdx] || 0) > 0.004)
        )
      );
    return inSections(data.statement.revenues) || inSections(data.statement.expenses) || inSections(data.statement.loan_repayments);
  }, [data]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (yearDropdownRef.current && !yearDropdownRef.current.contains(e.target as Node)) {
        setIsYearDropdownOpen(false);
      }
    };
    if (isYearDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isYearDropdownOpen]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/reports/statement-of-operations', { params: { year, _t: Date.now() } });
      setData(res.data);
    } catch (err: any) {
      console.error('Failed to load Statement of Operations:', err);
      setError(err.response?.data?.message || 'Failed to load the Income Statement.');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ---- Figure calculators -------------------------------------------------
  const lineFigures = useCallback((line: SooLine): Figures => {
    const endIdx = isYtd ? ytdEndMonthIdx : (selectedPeriod as number);
    const sumTo = (arr: number[]) => (arr || []).slice(0, endIdx + 1).reduce((a, b) => a + (b || 0), 0);
    const ytd = sumTo(line.current || []);
    const lastYtd = sumTo(line.previous || []);
    const thisMonthVal = isYtd ? ytd : ((line.current || [])[selectedPeriod as number] || 0);
    return {
      thisMonth: thisMonthVal,
      ytd,
      lastYtd,
      variance: ytd - lastYtd
    };
  }, [isYtd, ytdEndMonthIdx, selectedPeriod]);

  const groupFigures = useCallback((g: SooGroup) =>
    g.lines.reduce((acc, l) => addFigures(acc, lineFigures(l)), emptyFigures()), [lineFigures]);

  const sectionFigures = useCallback((s: SooSection) =>
    s.groups.reduce((acc, g) => addFigures(acc, groupFigures(g)), emptyFigures()), [groupFigures]);

  const totals = useMemo(() => {
    if (!data) return null;
    const revenue = data.statement.revenues.reduce((acc, s) => addFigures(acc, sectionFigures(s)), emptyFigures());
    const expenses = data.statement.expenses.reduce((acc, s) => addFigures(acc, sectionFigures(s)), emptyFigures());
    return { revenue, expenses, net: subFigures(revenue, expenses) };
  }, [data, sectionFigures]);

  const repaymentTotals = useMemo(() => {
    if (!data || !data.statement.loan_repayments) return emptyFigures();
    return data.statement.loan_repayments.reduce((acc, s) => addFigures(acc, sectionFigures(s)), emptyFigures());
  }, [data, sectionFigures]);

  const isLineVisible = useCallback((l: SooLine, ignoreSearch = false) => {
    if (!ignoreSearch && q && !doesLineMatch(l)) return false;
    const f = lineFigures(l);
    const hasValue = Math.abs(f.thisMonth) > 0.004 || Math.abs(f.ytd) > 0.004 || Math.abs(f.lastYtd) > 0.004;
    if (hasValue) return true;
    if (hideEmpty) return false;
    if (!ignoreSearch && q) return true;
    return l.always_show;
  }, [q, doesLineMatch, lineFigures, hideEmpty]);

  const matchCount = useMemo(() => {
    if (!q || !data) return 0;
    let count = 0;
    const countInSections = (sections?: SooSection[]) => {
      (sections || []).forEach(s => {
        s.groups.forEach(g => {
          g.lines.forEach(l => {
            if (isLineVisible(l)) count++;
          });
        });
      });
    };
    countInSections(data.statement.revenues);
    countInSections(data.statement.expenses);
    countInSections(data.statement.loan_repayments);
    return count;
  }, [q, data, isLineVisible]);

  const hasRevenueMatches = useMemo(() => {
    if (!q || !data) return true;
    return data.statement.revenues.some(s => s.groups.some(g => g.lines.some(l => isLineVisible(l))));
  }, [q, data, isLineVisible]);

  const hasExpenseMatches = useMemo(() => {
    if (!q || !data) return true;
    return data.statement.expenses.some(s => s.groups.some(g => g.lines.some(l => isLineVisible(l))));
  }, [q, data, isLineVisible]);

  const hasRepaymentMatches = useMemo(() => {
    if (!data || !data.statement.loan_repayments) return false;
    if (!q) return true;
    return data.statement.loan_repayments.some(s => s.groups.some(g => g.lines.some(l => isLineVisible(l))));
  }, [q, data, isLineVisible]);

  const periodEndLabel = useMemo(() => {
    if (isYtd) {
      const now = new Date();
      if (year < now.getFullYear()) {
        return `Full Year ${year} (YTD)`;
      }
      const lastDay = new Date(year, ytdEndMonthIdx + 1, 0).getDate();
      return `January 1 – ${MONTHS[ytdEndMonthIdx]} ${lastDay}, ${year}`;
    }
    const mIdx = selectedPeriod as number;
    const lastDay = new Date(year, mIdx + 1, 0).getDate();
    return `${MONTHS[mIdx]} ${lastDay}, ${year}`;
  }, [isYtd, year, selectedPeriod, ytdEndMonthIdx]);

  const toggleSection = (key: string) => setExpanded(prev => ({ ...prev, [key]: !prev[key] }));

  // ---- Excel export -------------------------------------------------------
  const handleExport = async () => {
    if (!data || !totals) return;

    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'University of Cebu-METC Multipurpose Cooperative';
    wb.created = new Date();

    const ws = wb.addWorksheet('Income Statement', {
      views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
      pageSetup: {
        paperSize: 9, // A4
        orientation: 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        margins: { left: 0.45, right: 0.45, top: 0.55, bottom: 0.55, header: 0.25, footer: 0.25 }
      }
    });

    ws.columns = [
      { width: 52 },
      { width: 19 },
      { width: 19 },
      { width: 22 },
      { width: 19 }
    ];

    const FONT_NAME = 'Calibri';
    const NUM_FMT = '#,##0.00;(#,##0.00);"-"';
    const VAR_FMT = '+#,##0.00;(#,##0.00);"-"';
    const CURRENCY_FMT = '₱#,##0.00;(₱#,##0.00);"₱0.00"';

    const colHeaders = [
      'Account Title',
      isYtd ? 'Full Year Total' : 'This Month',
      isYtd ? `Full Year ${year}` : 'YTD This Month',
      isYtd ? `Full Year ${data.previous_year}` : 'YTD Same Month Last Year',
      'YTD Variance'
    ];

    // Title block
    const r1 = ws.addRow(['UNIVERSITY OF CEBU-METC MULTIPURPOSE COOPERATIVE']);
    ws.mergeCells('A1:E1');
    r1.height = 24;
    r1.getCell(1).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF064E3B' } };
    r1.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

    const r2 = ws.addRow(['INCOME STATEMENT']);
    ws.mergeCells('A2:E2');
    r2.height = 20;
    r2.getCell(1).font = { name: FONT_NAME, size: 12, bold: true, color: { argb: 'FF111827' } };
    r2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

    const r3 = ws.addRow([`For the period ended ${periodEndLabel}`]);
    ws.mergeCells('A3:E3');
    r3.height = 18;
    r3.getCell(1).font = { name: FONT_NAME, size: 10, italic: true, color: { argb: 'FF4B5563' } };
    r3.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = 1; c <= 5; c++) {
      r3.getCell(c).border = { bottom: { style: 'medium', color: { argb: 'FF064E3B' } } };
    }

    const r4 = ws.addRow([]);
    r4.height = 8;

    // Table header row (Row 5)
    const hdr = ws.addRow(colHeaders);
    hdr.height = 26;
    hdr.eachCell((cell, colNumber) => {
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
      cell.alignment = {
        horizontal: colNumber === 1 ? 'left' : 'right',
        vertical: 'middle',
        wrapText: true,
        indent: colNumber === 1 ? 1 : 0
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF064E3B' } },
        bottom: { style: 'medium', color: { argb: 'FF064E3B' } }
      };
    });

    const styleNumericCell = (
      cell: import('exceljs').Cell,
      val: number,
      opts: { bold?: boolean; currency?: boolean; isVariance?: boolean; isExpense?: boolean; color?: string } = {}
    ) => {
      let fgColor = opts.color || 'FF1F2937';
      if (opts.isVariance && Math.abs(val) >= 0.005) {
        const good = opts.isExpense ? val < 0 : val > 0;
        fgColor = good ? 'FF047857' : 'FFBE123C';
      } else if (opts.isVariance) {
        fgColor = 'FF9CA3AF';
      }
      cell.font = { name: FONT_NAME, size: opts.bold ? 10 : 9.5, bold: !!opts.bold, color: { argb: fgColor } };
      cell.numFmt = opts.currency ? CURRENCY_FMT : opts.isVariance ? VAR_FMT : NUM_FMT;
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    };

    const addPartBanner = (label: string, fillHex: string, textHex: string) => {
      const row = ws.addRow([label]);
      ws.mergeCells(row.number, 1, row.number, 5);
      row.height = 22;
      for (let c = 1; c <= 5; c++) {
        const cell = row.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillHex } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
          bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } }
        };
      }
      row.getCell(1).font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: textHex } };
      row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    };

    const addSectionHeader = (label: string, fillHex: string, textHex: string) => {
      const row = ws.addRow([label]);
      ws.mergeCells(row.number, 1, row.number, 5);
      row.height = 19;
      for (let c = 1; c <= 5; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillHex } };
      }
      row.getCell(1).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: textHex } };
      row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    };

    const addGroupHeader = (label: string) => {
      const row = ws.addRow([label]);
      ws.mergeCells(row.number, 1, row.number, 5);
      row.height = 17;
      row.getCell(1).font = { name: FONT_NAME, size: 9.5, bold: true, italic: true, color: { argb: 'FF374151' } };
      row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', indent: 2 };
    };

    const addDataRow = (
      title: string,
      f: Figures,
      opts: {
        indent?: number;
        bold?: boolean;
        fillHex?: string;
        topBorder?: 'thin';
        bottomBorder?: 'thin' | 'double' | 'hair';
        borderHex?: string;
        currency?: boolean;
        isExpense?: boolean;
        textHex?: string;
        height?: number;
      } = {}
    ) => {
      const row = ws.addRow([title, f.thisMonth, f.ytd, f.lastYtd, f.variance]);
      row.height = opts.height || 18;
      const bHex = opts.borderHex || 'FFE5E7EB';
      for (let c = 1; c <= 5; c++) {
        const cell = row.getCell(c);
        if (opts.fillHex) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.fillHex } };
        }
        cell.border = {
          ...(opts.topBorder ? { top: { style: opts.topBorder, color: { argb: bHex } } } : {}),
          ...(opts.bottomBorder ? { bottom: { style: opts.bottomBorder, color: { argb: bHex } } } : {})
        };
      }
      row.getCell(1).font = {
        name: FONT_NAME,
        size: opts.bold ? 10 : 9.5,
        bold: !!opts.bold,
        color: { argb: opts.textHex || 'FF1F2937' }
      };
      row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', indent: opts.indent ?? 2 };

      styleNumericCell(row.getCell(2), f.thisMonth, { bold: opts.bold, currency: opts.currency, color: opts.textHex });
      styleNumericCell(row.getCell(3), f.ytd, { bold: opts.bold, currency: opts.currency, color: opts.textHex });
      styleNumericCell(row.getCell(4), f.lastYtd, { bold: opts.bold, currency: opts.currency, color: opts.textHex });
      styleNumericCell(row.getCell(5), f.variance, { bold: opts.bold, currency: opts.currency, isVariance: true, isExpense: opts.isExpense });
    };

    const exportSections = (
      sections: SooSection[],
      theme: { secFill: string; secText: string; isExpense?: boolean }
    ) => {
      sections.forEach(s => {
        addSectionHeader(s.title.toUpperCase(), theme.secFill, theme.secText);
        s.groups.forEach(g => {
          const multiGroup = s.groups.length > 1;
          if (multiGroup) addGroupHeader(g.title);
          g.lines
            .filter(l => isLineVisible(l, true))
            .forEach(l =>
              addDataRow(l.title, lineFigures(l), {
                indent: multiGroup ? 3 : 2,
                bottomBorder: 'hair',
                borderHex: 'FFE5E7EB',
                isExpense: theme.isExpense
              })
            );
          if (g.total_label) {
            addDataRow(g.total_label, groupFigures(g), {
              indent: 2,
              bold: true,
              fillHex: 'FFF9FAFB',
              topBorder: 'thin',
              bottomBorder: 'thin',
              borderHex: 'FF9CA3AF',
              isExpense: theme.isExpense
            });
          }
        });
        addDataRow(s.total_label, sectionFigures(s), {
          indent: 1,
          bold: true,
          fillHex: 'FFF3F4F6',
          topBorder: 'thin',
          bottomBorder: 'thin',
          borderHex: 'FF6B7280',
          isExpense: theme.isExpense,
          height: 20
        });
        ws.addRow([]).height = 6;
      });
    };

    // Part A: Revenues
    addPartBanner('PART A — REVENUES', 'FFD1FAE5', 'FF064E3B');
    exportSections(data.statement.revenues, { secFill: 'FFECFDF5', secText: 'FF065F46', isExpense: false });
    addDataRow('TOTAL: REVENUES', totals.revenue, {
      indent: 1,
      bold: true,
      fillHex: 'FFECFDF5',
      topBorder: 'thin',
      bottomBorder: 'double',
      borderHex: 'FF064E3B',
      currency: true,
      textHex: 'FF064E3B',
      height: 22
    });
    ws.addRow([]).height = 10;

    // Part B: Expenses
    addPartBanner('PART B — EXPENSES', 'FFFEF3C7', 'FF92400E');
    exportSections(data.statement.expenses, { secFill: 'FFFFFBEB', secText: 'FF92400E', isExpense: true });
    addDataRow('TOTAL: EXPENSES', totals.expenses, {
      indent: 1,
      bold: true,
      fillHex: 'FFFEF3C7',
      topBorder: 'thin',
      bottomBorder: 'double',
      borderHex: 'FF92400E',
      currency: true,
      isExpense: true,
      textHex: 'FF92400E',
      height: 22
    });
    ws.addRow([]).height = 10;

    // Net Surplus
    addDataRow('NET SURPLUS BEFORE OTHER ITEMS', totals.net, {
      indent: 1,
      bold: true,
      fillHex: 'FFF9FAFB',
      topBorder: 'thin',
      bottomBorder: 'thin',
      borderHex: 'FF9CA3AF',
      currency: true,
      height: 20
    });
    addDataRow('TOTAL NET SURPLUS', totals.net, {
      indent: 1,
      bold: true,
      fillHex: 'FFD1FAE5',
      topBorder: 'thin',
      bottomBorder: 'double',
      borderHex: 'FF064E3B',
      currency: true,
      textHex: 'FF064E3B',
      height: 24
    });

    if (data.statement.loan_repayments && data.statement.loan_repayments.length > 0) {
      ws.addRow([]).height = 10;
      addPartBanner('LOAN PRINCIPAL REPAYMENTS (NON-REVENUE CASH INFLOWS)', 'FFE2E8F0', 'FF1E293B');
      exportSections(data.statement.loan_repayments, { secFill: 'FFF8FAFC', secText: 'FF334155', isExpense: false });
      addDataRow('TOTAL: LOAN PRINCIPAL REPAYMENTS', repaymentTotals, {
        indent: 1,
        bold: true,
        fillHex: 'FFF1F5F9',
        topBorder: 'thin',
        bottomBorder: 'double',
        borderHex: 'FF334155',
        currency: true,
        textHex: 'FF1E293B',
        height: 22
      });
    }

    // Footer
    ws.addRow([]).height = 10;
    const footer = ws.addRow([
      `Generated on ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}  •  University of Cebu-METC Multipurpose Cooperative`
    ]);
    ws.mergeCells(footer.number, 1, footer.number, 5);
    footer.getCell(1).font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: 'FF6B7280' } };
    footer.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isYtd
      ? `Income_Statement_Full_Year_${year}.xlsx`
      : `Income_Statement_${MONTHS[selectedPeriod as number]}_${year}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ---- Small render helpers ----------------------------------------------
  const VarianceCell = ({ value, isExpense, bold }: { value: number; isExpense?: boolean; bold?: boolean }) => {
    if (Math.abs(value) < 0.005) {
      return <span className="text-neutral-400">{plain(0)}</span>;
    }
    // For income, going up is good. For expenses, going up is a warning.
    const good = isExpense ? value < 0 : value > 0;
    const Icon = value > 0 ? TrendingUp : TrendingDown;
    return (
      <span className={`inline-flex items-center justify-end gap-1 ${bold ? 'font-black' : 'font-semibold'} ${good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
        <Icon className="w-3 h-3 shrink-0" />
        {value > 0 ? '+' : '−'}{plain(Math.abs(value))}
      </span>
    );
  };

  const FigureCells = ({ f, isExpense, bold }: { f: Figures; isExpense?: boolean; bold?: boolean }) => (
    <>
      <td className={`p-2.5 text-right font-mono ${bold ? 'font-black' : ''}`}>{plain(f.thisMonth)}</td>
      <td className={`p-2.5 text-right font-mono ${bold ? 'font-black' : 'font-semibold'}`}>{plain(f.ytd)}</td>
      <td className={`p-2.5 text-right font-mono text-neutral-500 dark:text-neutral-400 ${bold ? 'font-black' : ''}`}>{plain(f.lastYtd)}</td>
      <td className="p-2.5 text-right font-mono"><VarianceCell value={f.variance} isExpense={isExpense} bold={bold} /></td>
    </>
  );

  const TableHead = () => (
    <thead className="bg-neutral-50 dark:bg-neutral-800/60 text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-bold">
      <tr>
        <th className="p-2.5 text-left min-w-[280px]">Account Title</th>
        <th className="p-2.5 text-right w-32">{isYtd ? 'Full Year Total' : 'This Month'}</th>
        <th className="p-2.5 text-right w-36">{isYtd ? `Full Year ${year}` : 'YTD This Month'}</th>
        <th className="p-2.5 text-right w-40">{isYtd ? `Full Year ${data?.previous_year || year - 1}` : 'YTD Same Month Last Year'}</th>
        <th className="p-2.5 text-right w-36">YTD Variance</th>
      </tr>
    </thead>
  );

  const renderSection = (s: SooSection, isExpenseOrMode: boolean | 'revenue' | 'expense' | 'repayment', number: number) => {
    const isExpense = isExpenseOrMode === true || isExpenseOrMode === 'expense';
    const isRepayment = isExpenseOrMode === 'repayment';
    const isCollapsed = q ? false : !expanded[s.key];
    const sf = sectionFigures(s);

    const hasAnyMatchingLine = s.groups.some(g => g.lines.some(l => isLineVisible(l)));
    if (q && !hasAnyMatchingLine) return null;

    const accent = isExpense
      ? 'border-amber-300 dark:border-amber-800/70'
      : isRepayment
      ? 'border-blue-300 dark:border-blue-800/70'
      : 'border-emerald-300 dark:border-emerald-800/80';
    const badge = isExpense
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
      : isRepayment
      ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300';

    return (
      <div key={s.key} className={`rounded-2xl border ${accent} bg-white dark:bg-neutral-900 overflow-hidden shadow-2xs print:shadow-none print:break-inside-avoid`}>
        {/* Section header (click to open / close) */}
        <button
          type="button"
          onClick={() => toggleSection(s.key)}
          className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3">
            <span className={`w-8 h-8 shrink-0 rounded-xl flex items-center justify-center text-sm font-black ${badge}`}>
              {number}
            </span>
            <div>
              <div className="text-sm font-black uppercase tracking-wide text-neutral-900 dark:text-white">
                <HighlightText text={s.title} query={q} />
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 max-w-xl">{s.description}</div>
            </div>
          </div>
          <div className="flex items-center gap-4 self-end sm:self-auto">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider font-bold text-neutral-400">
                {isYtd ? 'Year to date' : 'This month'}
              </div>
              <div className={`text-lg font-black font-mono ${isExpense ? 'text-amber-700 dark:text-amber-400' : isRepayment ? 'text-blue-700 dark:text-blue-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                {peso(isYtd ? sf.ytd : sf.thisMonth)}
              </div>
              <div className="text-[10px] text-neutral-400 font-mono">
                {isYtd ? `Full Year: ${peso(sf.ytd)}` : `Year to date: ${peso(sf.ytd)}`}
              </div>
            </div>
            <ChevronDown className={`w-5 h-5 text-neutral-400 transition-transform duration-300 ease-in-out print:hidden ${isCollapsed ? '' : 'rotate-180'}`} />
          </div>
        </button>

        <div
          className={`grid transition-all duration-300 ease-in-out print:grid-rows-[1fr] print:opacity-100 ${
            isCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
          }`}
          aria-hidden={isCollapsed}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="overflow-x-auto border-t border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-xs border-collapse">
              <TableHead />
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {s.groups.map((g, gi) => {
                  const visible = g.lines.filter(l => isLineVisible(l));
                  if (visible.length === 0 && (hideEmpty || q)) return null;
                  return (
                    <React.Fragment key={`${s.key}-${gi}`}>
                      {s.groups.length > 1 && (
                        <tr className="bg-neutral-50/60 dark:bg-neutral-800/30">
                          <td colSpan={5} className="px-2.5 pt-3 pb-1.5 text-[11px] font-black uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                            <HighlightText text={g.title} query={q} />
                          </td>
                        </tr>
                      )}
                      {visible.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-3 text-center text-[11px] text-neutral-400 italic">
                            No amounts recorded yet.
                          </td>
                        </tr>
                      ) : visible.map((l, li) => (
                        <tr
                          key={`${s.key}-${gi}-${li}`}
                          onClick={() => {
                            setSelectedLineModal(l);
                            setLineModalSearch('');
                            setLineModalMonthFilter(isYtd ? 'all' : (selectedPeriod as number));
                          }}
                          className={`${
                            isRepayment
                              ? 'hover:bg-blue-50/80 dark:hover:bg-blue-950/40'
                              : isExpense
                              ? 'hover:bg-amber-50/80 dark:hover:bg-amber-950/40'
                              : 'hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40'
                          } text-neutral-800 dark:text-neutral-200 cursor-pointer group transition-colors`}
                          title={`Click to view itemized records and vouchers for ${l.title}`}
                        >
                          <td className="p-2.5">
                            <div className="flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-white">
                              <span className={`group-hover:${
                                isRepayment
                                  ? 'text-blue-700 dark:group-hover:text-blue-300'
                                  : isExpense
                                  ? 'text-amber-700 dark:group-hover:text-amber-300'
                                  : 'text-emerald-700 dark:group-hover:text-emerald-300'
                              } transition-colors`}>
                                <HighlightText text={l.title} query={q} />
                              </span>
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                                isRepayment
                                  ? 'text-blue-700 dark:text-blue-400'
                                  : isExpense
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              } opacity-0 group-hover:opacity-100 transition-opacity ml-1`}>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span className="hidden sm:inline">View Records</span>
                              </span>
                            </div>
                            <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400 print:hidden">
                              <HighlightText text={l.description} query={q} />
                            </div>
                          </td>
                          <FigureCells f={lineFigures(l)} isExpense={isExpense} />
                        </tr>
                      ))}
                      {g.total_label && visible.length > 0 && (
                        <tr className="bg-neutral-50 dark:bg-neutral-800/40 text-neutral-900 dark:text-white border-t border-neutral-300 dark:border-neutral-700">
                          <td className="p-2.5 text-[11px] font-bold uppercase tracking-wide">{g.total_label}</td>
                          <FigureCells f={groupFigures(g)} isExpense={isExpense} bold />
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className={`${isExpense ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500' : isRepayment ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500' : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600'} text-neutral-900 dark:text-white border-t-2`}>
                  <td className="p-2.5 text-[11px] font-black uppercase tracking-wide">{s.total_label}</td>
                  <FigureCells f={sf} isExpense={isExpense} bold />
                </tr>
              </tfoot>
            </table>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const TotalRow = ({ label, f, tone, isExpense }: { label: string; f: Figures; tone: 'green' | 'amber' | 'blue' | 'dark'; isExpense?: boolean }) => {
    const toneClass =
      tone === 'green'
        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
        : tone === 'amber'
        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
        : tone === 'blue'
        ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800'
        : 'bg-[#064e3b] text-white border-emerald-900';
    const isDark = tone === 'dark';
    return (
      <div className={`rounded-2xl border overflow-x-auto ${toneClass}`}>
        <table className="w-full text-xs">
          <tbody>
            <tr className={isDark ? 'text-white' : 'text-neutral-900 dark:text-white'}>
              <td className="p-3 min-w-[280px] text-xs font-black uppercase tracking-wider">{label}</td>
              <td className="p-3 w-32 text-right font-mono font-black">{plain(f.thisMonth)}</td>
              <td className="p-3 w-36 text-right font-mono font-black">{plain(f.ytd)}</td>
              <td className={`p-3 w-40 text-right font-mono font-bold ${isDark ? 'text-emerald-200' : 'text-neutral-500'}`}>{plain(f.lastYtd)}</td>
              <td className="p-3 w-36 text-right font-mono">
                {isDark ? (
                  <span className="font-black">{f.variance > 0 ? '+' : f.variance < 0 ? '−' : ''}{plain(Math.abs(f.variance))}</span>
                ) : (
                  <VarianceCell value={f.variance} isExpense={isExpense} bold />
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  // ---- Render -------------------------------------------------------------
  return (
    <div className="space-y-5 animate-micro-elevate">
      {/* ================= Header & period picker ================= */}
      <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-emerald-300 dark:border-emerald-800/80 shadow-2xs space-y-4 print:border-0 print:shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              University of Cebu-METC Multipurpose Cooperative
            </div>
            <h2 className="text-xl font-black text-neutral-900 dark:text-white">Income Statement</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              For the period ended <span className="font-bold text-neutral-800 dark:text-neutral-200">{periodEndLabel}</span>
              {' '}— shows how much the cooperative <b>earned</b>, how much it <b>spent</b>, and what was <b>left over</b>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {/* Year Selector matching Loan Products Tab format */}
            <div className="flex items-center gap-1 bg-emerald-50/90 dark:bg-emerald-950/60 p-1 rounded-xl border border-emerald-200 dark:border-emerald-800/80">
              <button
                type="button"
                disabled={year <= 2024}
                onClick={() => {
                  if (year > 2024) {
                    setYear(year - 1);
                    setIsYearDropdownOpen(false);
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1 ${
                  year <= 2024
                    ? 'text-neutral-300 dark:text-neutral-600 cursor-not-allowed'
                    : 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70 cursor-pointer active:scale-95'
                }`}
                title={year <= 2024 ? 'Starts at Year 2024' : `Switch to Previous Year (${year - 1})`}
              >
                <span>‹</span>
                <span className="hidden sm:inline">{Math.max(2024, year - 1)}</span>
              </button>

              <div className="relative" ref={yearDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsYearDropdownOpen(prev => !prev)}
                  className="px-3 py-1 rounded-lg text-xs font-extrabold bg-[#064e3b] hover:bg-emerald-800 text-white cursor-pointer shadow-2xs font-mono inline-flex items-center gap-1.5 transition-all duration-200 active:scale-95"
                >
                  <span>Year {year}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-emerald-300 transition-transform duration-200 ease-out ${
                      isYearDropdownOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>

                {/* Animated Dropdown Menu */}
                <div
                  className={`absolute left-1/2 -translate-x-1/2 mt-2 w-36 rounded-2xl bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-800/80 shadow-xl py-1.5 z-50 origin-top transition-all duration-200 ease-out ${
                    isYearDropdownOpen
                      ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                      : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                  }`}
                >
                  <div className="px-3 py-1 text-[9.5px] font-bold uppercase tracking-wider text-neutral-400 border-b border-neutral-100 dark:border-neutral-800 mb-1">
                    Select Fiscal Year
                  </div>
                  <div className="max-h-56 overflow-y-auto px-1.5 space-y-0.5">
                    {Array.from(new Set([2024, 2025, 2026, 2027, 2028, year, year - 1, year + 1]))
                      .filter(yr => yr >= 2024)
                      .sort((a, b) => a - b)
                      .map((yr: number) => {
                        const isSelectedYear = year === yr;
                        return (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => {
                              setYear(yr);
                              setIsYearDropdownOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold flex items-center justify-between transition-all duration-150 cursor-pointer ${
                              isSelectedYear
                                ? 'bg-[#064e3b] text-white shadow-2xs'
                                : 'text-neutral-700 dark:text-neutral-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-800 dark:hover:text-emerald-300 hover:translate-x-0.5'
                            }`}
                          >
                            <span>Year {yr}</span>
                            {isSelectedYear && <Check className="w-3.5 h-3.5 text-emerald-300" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setYear(year + 1);
                  setIsYearDropdownOpen(false);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-extrabold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70 transition-all cursor-pointer flex items-center gap-1 active:scale-95"
                title={`Switch to Next Year (${year + 1})`}
              >
                <span className="hidden sm:inline">{year + 1}</span>
                <span>›</span>
              </button>
            </div>

            <button
              type="button"
              onClick={fetchData}
              disabled={loading}
              className="p-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-bold text-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        {/* Step 1: choose a month or Full Year (YTD) */}
        <div className="print:hidden">
          <div className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
            Step 1 — Filter by month or Full Year (YTD):
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedPeriod('ytd')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                isYtd
                  ? 'bg-[#064e3b] text-white shadow-xs'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
              }`}
            >
              <span>Full Year (YTD)</span>
            </button>
            {MONTHS_SHORT.map((m, idx) => {
              const isSelected = selectedPeriod === idx;
              const hasActivity = monthHasActivity(idx);
              const disabled = isMonthDisabled(idx);
              return (
                <button
                  key={m}
                  type="button"
                  disabled={disabled}
                  onClick={() => !disabled && setSelectedPeriod(idx)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    disabled
                      ? 'opacity-30 bg-neutral-100 dark:bg-neutral-800/40 text-neutral-400 dark:text-neutral-600 cursor-not-allowed border border-transparent select-none'
                      : isSelected
                      ? 'bg-[#064e3b] text-white shadow-xs cursor-pointer'
                      : hasActivity
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 hover:bg-emerald-100/80 cursor-pointer'
                      : 'bg-neutral-100 dark:bg-neutral-800/60 text-neutral-400 dark:text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700 cursor-pointer'
                  }`}
                  title={disabled ? `${MONTHS[idx]} ${year} is disabled until ${MONTHS[idx]} 1, ${year}` : `View ${MONTHS[idx]} ${year}`}
                >
                  <span>{m}</span>
                  {!disabled && hasActivity && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-emerald-300' : 'bg-emerald-500'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Options */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 print:hidden">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search account or line item (e.g. Salary, CLIMBS, Fines, Taxes)..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700/60 focus:border-emerald-500 focus:bg-white dark:focus:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 transition-all outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {searchQuery.trim() && (
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1.5 rounded-xl">
                {matchCount} {matchCount === 1 ? 'account match' : 'account matches'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setHideEmpty(v => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
            >
              {hideEmpty ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {hideEmpty ? 'Show all accounts' : 'Hide accounts with no amount'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="p-12 text-center">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-neutral-500">Preparing the Statement of Operations… this may take a moment.</p>
        </div>
      ) : data && totals ? (
        <div className={`space-y-5 ${loading ? 'opacity-60 pointer-events-none' : ''}`}>
          {/* ================= Big summary cards ================= */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { label: 'Total Income (Revenues)', hint: 'All money earned', f: totals.revenue, icon: Wallet, color: 'text-emerald-700 dark:text-emerald-400', isExpense: false },
              { label: 'Total Expenses', hint: 'All money spent', f: totals.expenses, icon: Receipt, color: 'text-amber-700 dark:text-amber-400', isExpense: true },
              { label: 'Total Net Surplus', hint: 'Income minus expenses', f: totals.net, icon: Scale, color: (isYtd ? totals.net.ytd : totals.net.thisMonth) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400', isExpense: false }
            ].map(c => {
              const Icon = c.icon;
              return (
                <div key={c.label} className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-300">{c.label}</div>
                      <div className="text-[10.5px] text-neutral-400">{c.hint}</div>
                    </div>
                    <Icon className={`w-5 h-5 ${c.color}`} />
                  </div>
                  <div className={`text-2xl font-black font-mono mt-2 ${c.color}`}>
                    {peso(isYtd ? c.f.ytd : c.f.thisMonth)}
                  </div>
                  <div className="text-[10.5px] text-neutral-500">
                    {isYtd ? `Full Year ${year} (YTD)` : `${MONTHS[selectedPeriod as number]} ${year}`}
                  </div>
                  <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <div className="text-neutral-400">
                        {isYtd ? 'Annual' : `YTD (Jan – ${MONTHS_SHORT[selectedPeriod as number]})`}
                      </div>
                      <div className="font-mono font-bold text-neutral-800 dark:text-neutral-200">
                        {peso(isYtd ? c.f.thisMonth : c.f.ytd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-400">vs. last year</div>
                      <div className="font-mono"><VarianceCell value={c.f.variance} isExpense={c.isExpense} bold /></div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ================= REVENUES ================= */}
          {hasRevenueMatches && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider">Part A</span>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider">Revenues — Money Coming In</h3>
              </div>
              {data.statement.revenues.map((s, i) => renderSection(s, false, i + 1))}
              {!q && <TotalRow label="TOTAL: REVENUES" f={totals.revenue} tone="green" />}
            </div>
          )}

          {/* ================= EXPENSES ================= */}
          {hasExpenseMatches && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-black uppercase tracking-wider">Part B</span>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider">Expenses — Money Going Out</h3>
              </div>
              {data.statement.expenses.map((s, i) => renderSection(s, true, i + 1))}
              {!q && <TotalRow label="TOTAL: EXPENSES" f={totals.expenses} tone="amber" isExpense />}
            </div>
          )}

          {/* ================= NET SURPLUS ================= */}
          {!q && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#064e3b] text-white text-[11px] font-black uppercase tracking-wider">Part C</span>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider">Result — What Is Left Over</h3>
              </div>
              <TotalRow label="Net Surplus Before Other Items" f={totals.net} tone="green" />
              <TotalRow label="TOTAL NET SURPLUS" f={totals.net} tone="dark" />
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Net Surplus = Total Revenues − Total Expenses. A positive amount means the cooperative earned more than it spent.
              </p>
            </div>
          )}

          {/* ================= LOAN PRINCIPAL REPAYMENTS ================= */}
          {hasRepaymentMatches && data.statement.loan_repayments && data.statement.loan_repayments.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-black uppercase tracking-wider">Part D</span>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider">Loan Principal Repayments — Non-Revenue Cash Inflows</h3>
              </div>
              {data.statement.loan_repayments.map((s, i) => renderSection(s, 'repayment', i + 1))}
              {!q && (
                <>
                  <TotalRow label="TOTAL: LOAN PRINCIPAL REPAYMENTS" f={repaymentTotals} tone="blue" />
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    * Note: Principal collections recover lent cooperative funds and reduce Loans Receivable on the Balance Sheet. Under standard cooperative accounting, they are balance sheet asset transactions and are kept separate from operating revenue (Part A) and net surplus (Part C).
                  </p>
                </>
              )}
            </div>
          )}

          {/* ================= No matches state ================= */}
          {q && matchCount === 0 && (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <Search className="w-8 h-8 text-neutral-400 mx-auto mb-2" />
              <div className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                No accounts or line items match &ldquo;{searchQuery}&rdquo;
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                Try searching for a different loan product, expense, or income category.
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* ================= Transaction Breakdown Modal ================= */}
      {selectedLineModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-modal-backdrop">
          <div className="bg-white dark:bg-neutral-900 border border-emerald-400/90 dark:border-emerald-800 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-modal-pop">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3 bg-emerald-50/70 dark:bg-emerald-950/40 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800">
                      Account Ledger Breakdown
                    </span>
                    <span className="text-[10.5px] font-bold text-neutral-500 font-mono">
                      Fiscal Year {year}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white mt-1">
                    {selectedLineModal.title}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 max-w-xl">
                    {selectedLineModal.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeLineModal}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-white text-base font-bold transition-colors cursor-pointer shrink-0"
                title="Close (Esc)"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {/* Top Quick Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {/* 1. Origin / System Link */}
                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[10px] text-neutral-500 uppercase font-bold tracking-wider">Source Module</div>
                  <div className="font-bold text-neutral-900 dark:text-white mt-1 flex items-center gap-1.5">
                    {selectedLineModal.title.includes('Interest') || selectedLineModal.title.includes('Fines') || selectedLineModal.title.includes('Principal') ? (
                      <>
                        <CreditCard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>Loan Credit Operations</span>
                      </>
                    ) : selectedLineModal.transactions?.some(t => t.source === 'check_voucher' || t.voucher_no) ? (
                      <>
                        <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Disbursements & Check Vouchers</span>
                      </>
                    ) : (
                      <>
                        <Receipt className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Cashier Collections</span>
                      </>
                    )}
                  </div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">
                    Click any transaction row below to navigate directly to its voucher or collection record.
                  </div>
                </div>

                {/* 2. Amount in Period */}
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60">
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300 uppercase font-bold tracking-wider">
                    {lineModalMonthFilter === 'all' ? `Full Year ${year} (YTD)` : `${MONTHS_SHORT[lineModalMonthFilter]} ${year} Amount`}
                  </div>
                  <div className="font-mono font-black text-lg text-emerald-900 dark:text-emerald-200 mt-0.5">
                    {peso(modalPeriodTotal)}
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
                    {modalFilteredTotal !== modalPeriodTotal ? (
                      <span>Filtered sum: {peso(modalFilteredTotal)}</span>
                    ) : (
                      <span>Official Statement figure</span>
                    )}
                  </div>
                </div>

                {/* 3. Record Count */}
                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[10px] text-neutral-500 uppercase font-bold tracking-wider">Transaction Count</div>
                  <div className="font-mono font-black text-lg text-neutral-900 dark:text-white mt-0.5">
                    {lineModalTransactions.length} {lineModalTransactions.length === 1 ? 'record' : 'records'}
                  </div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">
                    {selectedLineModal.transactions?.length || 0} total recorded in {year}
                  </div>
                </div>
              </div>

              {/* Month Filter Selector & Search Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-neutral-400" />
                  <input
                    type="text"
                    placeholder="Search payee, particulars, voucher #, or OR #..."
                    value={lineModalSearch}
                    onChange={(e) => setLineModalSearch(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                  />
                  {lineModalSearch && (
                    <button
                      type="button"
                      onClick={() => setLineModalSearch('')}
                      className="absolute right-2.5 top-2.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Month Toggle Pills */}
                <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800/80 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700 overflow-x-auto text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setLineModalMonthFilter('all')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      lineModalMonthFilter === 'all'
                        ? 'bg-[#064e3b] text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300 hover:text-emerald-700'
                    }`}
                  >
                    All Year
                  </button>
                  {MONTHS_SHORT.map((m, idx) => {
                    const disabled = isMonthDisabled(idx);
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={disabled}
                        onClick={() => !disabled && setLineModalMonthFilter(idx)}
                        className={`px-2 py-1 rounded-lg transition-all whitespace-nowrap ${
                          disabled
                            ? 'opacity-30 cursor-not-allowed text-neutral-400 select-none'
                            : lineModalMonthFilter === idx
                            ? 'bg-[#064e3b] text-white shadow-xs cursor-pointer'
                            : 'text-neutral-600 dark:text-neutral-300 hover:text-emerald-700 cursor-pointer'
                        }`}
                        title={disabled ? `Disabled until ${MONTHS[idx]} 1, ${year}` : undefined}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Itemized Table */}
              <div className="flex-1 flex flex-col border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden min-h-[200px] max-h-[380px]">
                <div className="px-3 py-2 bg-emerald-50/70 dark:bg-emerald-950/40 border-b border-emerald-200/80 dark:border-emerald-900/60 flex items-center justify-between text-[11px] text-neutral-500 shrink-0">
                  <span className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                    <span>Underlying Transactions ({lineModalTransactions.length})</span>
                  </span>
                  <span className="text-[10px] text-neutral-400 hidden sm:inline">
                    Click any row or &quot;Open Voucher&quot; to inspect in Disbursement / Collection
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#064e3b] text-white font-bold uppercase text-[9px] sticky top-0 z-10 shadow-xs">
                      <tr>
                        <th className="p-2 w-10 text-center border-r border-emerald-700/60">#</th>
                        <th className="p-2 w-24 border-r border-emerald-700/60">Date</th>
                        <th className="p-2 w-32 border-r border-emerald-700/60">Voucher / Ref #</th>
                        <th className="p-2 min-w-[170px] border-r border-emerald-700/60">Payee / Member</th>
                        <th className="p-2 min-w-[200px] border-r border-emerald-700/60">Particulars / Details</th>
                        <th className="p-2 w-28 text-right border-r border-emerald-700/60">Amount (₱)</th>
                        <th className="p-2 w-32 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {lineModalTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-neutral-400 italic">
                            No transactions recorded for this period.
                          </td>
                        </tr>
                      ) : (
                        lineModalTransactions.map((t, idx) => {
                          const hasVoucher = Boolean(
                            (t.voucher_no && t.voucher_no !== '—' && !t.voucher_no.startsWith('LF') && !t.voucher_no.includes('Liquidation')) ||
                            t.voucher_id
                          );
                          const isLf = Boolean(t.lf_no || (t.voucher_no && (t.voucher_no.startsWith('LF') || t.voucher_no.includes('Liquidation'))));
                          const hasOr = Boolean(t.or_no && t.or_no !== '—');

                          const displayRef = t.voucher_no
                            ? (t.voucher_no.startsWith('CV') || t.voucher_no.startsWith('LF') ? t.voucher_no : `CV ${t.voucher_no}`)
                            : t.lf_no
                            ? `LF #${t.lf_no}`
                            : hasOr
                            ? `OR #${t.or_no}`
                            : '—';

                          return (
                            <tr
                              key={idx}
                              onClick={() => handleOpenTransaction(t)}
                              className="hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer group"
                              title={
                                hasVoucher
                                  ? `Click to open Check Voucher #${t.voucher_no} in Disbursement`
                                  : isLf
                                  ? `Click to view Revolving Fund Liquidation in Disbursement`
                                  : hasOr
                                  ? `Click to view Receipt #${t.or_no} in Collections`
                                  : 'Click to open details'
                              }
                            >
                              <td className="p-2 text-center font-mono text-neutral-400 border-r border-neutral-200 dark:border-neutral-800">
                                {idx + 1}
                              </td>
                              <td className="p-2 font-mono text-[11px] text-neutral-600 dark:text-neutral-400 border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                                {t.date}
                              </td>
                              <td className="p-2 font-mono font-bold text-neutral-800 dark:text-neutral-200 border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenTransaction(t);
                                  }}
                                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer hover:underline transition-all ${
                                    hasVoucher
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                      : isLf
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                      : hasOr
                                      ? 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                                      : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
                                  }`}
                                  title={`Click to open ${displayRef} in ${hasVoucher || isLf ? 'Disbursement' : 'Collections'}`}
                                >
                                  {displayRef}
                                </button>
                              </td>
                              <td className="p-2 font-semibold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenLoan(t);
                                  }}
                                  className="text-left font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer transition-colors"
                                  title={`Click to view ${t.payee}'s loans in Loan Monitoring`}
                                >
                                  {t.payee || '—'}
                                </button>
                              </td>
                              <td className="p-2 text-neutral-700 dark:text-neutral-300 border-r border-neutral-200 dark:border-neutral-800">
                                {t.particulars || '—'}
                              </td>
                              <td className="p-2 text-right font-mono font-bold text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                                {peso(t.amount)}
                              </td>
                              <td className="p-2 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenTransaction(t);
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/80 dark:text-emerald-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                    title={hasVoucher ? 'Open Check Voucher in Disbursement' : isLf ? 'Open RF in Disbursement' : 'Open Collection Receipt in Cashier Collection'}
                                  >
                                    <span>{hasVoucher ? 'Open Voucher' : isLf ? 'Open RF' : hasOr ? 'Open Receipt' : 'Open'}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </button>

                                  {(selectedLineModal?.title || '').includes('Principal') && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenLoan(t);
                                      }}
                                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-100 hover:bg-blue-200 text-blue-800 dark:bg-blue-950/60 dark:hover:bg-blue-900/80 dark:text-blue-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                      title={`View ${t.payee}'s Loan Ledger in Loan Monitoring`}
                                    >
                                      <CreditCard className="w-3 h-3" />
                                      <span>View Loan</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {lineModalTransactions.length > 0 && (
                      <tfoot className="bg-neutral-100 dark:bg-neutral-800 font-bold border-t border-neutral-300 dark:border-neutral-700 sticky bottom-0 z-10 shadow-xs">
                        <tr>
                          <td colSpan={5} className="p-2 text-right uppercase text-[10px] text-neutral-600 dark:text-neutral-400">
                            Total Filtered Amount:
                          </td>
                          <td className="p-2 text-right font-mono text-emerald-800 dark:text-emerald-400 font-black">
                            {peso(modalFilteredTotal)}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60 shrink-0">
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Showing <b>{lineModalTransactions.length}</b> of <b>{selectedLineModal.transactions?.length || 0}</b> transactions
              </span>
              <button
                type="button"
                onClick={closeLineModal}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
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

