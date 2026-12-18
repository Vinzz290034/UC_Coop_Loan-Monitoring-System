'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '@/lib/api';
import {
  X,
  Loader2,
  AlertTriangle,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  Banknote,
  Calendar,
  Layers,
  ArrowDownRight,
  TrendingDown,
  Pencil,
  Trash2,
  Check,
  ChevronDown,
  Plus,
  GripVertical,
} from 'lucide-react';

interface LoanBillingLedgerModalProps {
  loanId: string | number;
  borrowerName?: string;
  productName?: string;
  onClose: () => void;
  onUpdated?: () => void;
}

interface ScheduleRow {
  schedule_id: string | number;
  raw_schedule_id?: string | number;
  installment_number: number;
  is_sub_row?: boolean;
  due_date: string | null;
  date_paid?: string | null;
  principal_due: string;
  interest_due: string;
  total_due: string;
  principal_paid: string;
  interest_paid: string;
  amount_paid?: string;
  installment_status: string;
  outstanding_remaining: string;
  days_overdue: number;
}

const STATUS_OPTIONS: Array<{ value: 'unpaid' | 'partially_paid' | 'paid'; label: string }> = [
  { value: 'unpaid', label: 'Unpaid / Pending' },
  { value: 'partially_paid', label: 'Partial' },
  { value: 'paid', label: 'Paid' },
];

type PaidPresetValue = 'custom' | 'match_due' | 'principal_only' | 'interest_only' | 'zero';

const PAID_PRESET_OPTIONS: Array<{ value: PaidPresetValue; label: string }> = [
  { value: 'match_due', label: 'Same as Due (P + I)' },
  { value: 'principal_only', label: 'Principal Due Only' },
  { value: 'interest_only', label: 'Interest Due Only' },
  { value: 'zero', label: 'Zero (₱0.00)' },
  { value: 'custom', label: 'Custom Input' },
];

function AnimatedCompactDropdown<T extends string>({
  value,
  options,
  onChange,
  minWidth = 136,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (nextValue: T) => void;
  minWidth?: number;
}) {
  const [open, setOpen] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: minWidth,
  });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setCoords({
      top: rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, minWidth + 12),
    });
  };

  useEffect(() => {
    if (open) {
      updatePosition();
      const raf = requestAnimationFrame(() => setMenuVisible(true));
      const handleResize = () => updatePosition();
      const handleScroll = (e: Event) => {
        if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
        setMenuVisible(false);
        setOpen(false);
      };
      const handleClickOutside = (e: MouseEvent) => {
        const target = e.target as Node;
        if (
          buttonRef.current &&
          !buttonRef.current.contains(target) &&
          menuRef.current &&
          !menuRef.current.contains(target)
        ) {
          setMenuVisible(false);
          setTimeout(() => setOpen(false), 150);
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
    } else {
      setMenuVisible(false);
    }
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setMenuVisible(false);
      setTimeout(() => setOpen(false), 150);
    } else {
      updatePosition();
      setOpen(true);
    }
  };

  const selectedLabel = options.find((opt) => opt.value === value)?.label || options[0]?.label || '';

  return (
    <div className="relative inline-block text-left">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        style={{ minWidth }}
        className="inline-flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-full border border-outline-variant/70 bg-surface text-[11px] font-semibold text-on-surface dark:text-white hover:border-primary/60 dark:hover:border-secondary/60 focus:outline-none focus:ring-2 focus:ring-primary/25 dark:focus:ring-secondary/25 transition-all cursor-pointer"
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-primary dark:text-secondary flex-shrink-0 transition-transform duration-200 ${
            open && menuVisible ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
            }}
            className={`z-[10000] origin-top rounded-xl border border-outline-variant/60 bg-surface shadow-xl py-1 transition-all duration-150 ease-out ${
              menuVisible
                ? 'opacity-100 scale-100 translate-y-0'
                : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
            }`}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setMenuVisible(false);
                    setTimeout(() => setOpen(false), 150);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[11px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-primary/15 dark:bg-secondary/20 text-primary dark:text-secondary font-semibold'
                      : 'text-on-surface dark:text-white/90 hover:bg-neutral/10 dark:hover:bg-white/10'
                  }`}
                >
                  <span>{opt.label}</span>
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

export default function LoanBillingLedgerModal({
  loanId,
  borrowerName,
  productName,
  onClose,
  onUpdated,
}: LoanBillingLedgerModalProps) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [loanData, setLoanData] = useState<any>(null);
  const [editingRowKey, setEditingRowKey] = useState<string | number | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | number | null>(null);
  const [savingId, setSavingId] = useState<string | number | null>(null);
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const [isAddingRow, setIsAddingRow] = useState(false);
  const [savingNewRow, setSavingNewRow] = useState(false);
  const [newRowInsertIndex, setNewRowInsertIndex] = useState(0);
  const [draggingKey, setDraggingKey] = useState<string | number | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | number | null>(null);
  const [reordering, setReordering] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const [newRowForm, setNewRowForm] = useState({
    installment_number: '',
    due_date: '',
    date_paid: '',
    principal_due: '',
    interest_due: '',
    principal_paid: '',
    interest_paid: '',
    status: 'paid' as 'unpaid' | 'partially_paid' | 'paid',
  });
  const [editForm, setEditForm] = useState({
    installment_number: '',
    due_date: '',
    date_paid: '',
    principal_due: '',
    interest_due: '',
    principal_paid: '',
    interest_paid: '',
    status: 'unpaid' as 'unpaid' | 'partially_paid' | 'paid',
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchLedger = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/billing/loan/${loanId}`);
      if (res.data && res.data.success) {
        setSchedules(res.data.data || []);
        setLoanData(res.data.loan || null);
      }
    } catch (err: any) {
      console.error('Error fetching loan billing ledger:', err);
      setError(err.response?.data?.error?.message || 'Failed to load billing ledger for this loan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
  }, [loanId]);

  const getRawScheduleId = (row: ScheduleRow) => {
    if (row.raw_schedule_id !== undefined && row.raw_schedule_id !== null) {
      return String(row.raw_schedule_id);
    }
    const s = String(row.schedule_id || '');
    const uuidMatch = s.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-|$)/i);
    if (uuidMatch) return uuidMatch[1];
    return s.split('-')[0];
  };

  const startAddRow = () => {
    setActionError(null);
    setEditingRowKey(null);
    setConfirmDeleteKey(null);
    const todayStr = new Date().toISOString().slice(0, 10);
    setNewRowInsertIndex(0);
    setNewRowForm({
      installment_number: '1',
      due_date: todayStr,
      date_paid: todayStr,
      principal_due: '0',
      interest_due: '0',
      principal_paid: '0',
      interest_paid: '0',
      status: 'paid',
    });
    setIsAddingRow(true);
    requestAnimationFrame(() => {
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const handleCreateRow = async () => {
    try {
      setSavingNewRow(true);
      setActionError(null);
      await api.post(`/billing/loan/${loanId}/schedules`, {
        installment_number: parseInt(newRowForm.installment_number, 10),
        shift_existing: true,
        due_date: newRowForm.due_date || null,
        date_paid:
          newRowForm.status === 'paid' || newRowForm.status === 'partially_paid'
            ? (newRowForm.date_paid || null)
            : null,
        principal_due: parseFloat(newRowForm.principal_due) || 0,
        interest_due: parseFloat(newRowForm.interest_due) || 0,
        principal_paid: parseFloat(newRowForm.principal_paid) || 0,
        interest_paid: parseFloat(newRowForm.interest_paid) || 0,
        status: newRowForm.status,
      });
      setIsAddingRow(false);
      await fetchLedger();
      onUpdated?.();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to add installment entry.');
    } finally {
      setSavingNewRow(false);
    }
  };

  const handleDropOnIndex = async (targetIdx: number) => {
    if (draggingKey === null) return;
    setDragOverKey(null);

    if (draggingKey === '__new_row__') {
      const clampedIdx = Math.max(0, Math.min(targetIdx, schedules.length));
      setNewRowInsertIndex(clampedIdx);
      setNewRowForm((prev) => ({
        ...prev,
        installment_number: String(clampedIdx + 1),
      }));
      setDraggingKey(null);
      return;
    }

    const fromIdx = schedules.findIndex((r) => r.schedule_id === draggingKey);
    setDraggingKey(null);
    if (fromIdx === -1 || fromIdx === targetIdx) return;

    const nextSchedules = [...schedules];
    const [moved] = nextSchedules.splice(fromIdx, 1);
    nextSchedules.splice(targetIdx, 0, moved);
    const renumbered = nextSchedules.map((r, i) => ({
      ...r,
      installment_number: i + 1,
    }));
    setSchedules(renumbered);

    try {
      setReordering(true);
      setActionError(null);
      await api.put(`/billing/loan/${loanId}/schedules/reorder`, {
        ordered_schedule_ids: renumbered.map((r) => getRawScheduleId(r)),
      });
      await fetchLedger();
      onUpdated?.();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to reorder installment rows.');
      await fetchLedger();
    } finally {
      setReordering(false);
    }
  };

  const renderInlineFormRow = (
    rowKey: string | number,
    formState: typeof editForm,
    setFormState: React.Dispatch<React.SetStateAction<typeof editForm>>,
    onSave: () => void,
    onCancel: () => void,
    isSaving: boolean
  ) => {
    const pDueNum = parseFloat(formState.principal_due) || 0;
    const iDueNum = parseFloat(formState.interest_due) || 0;
    const pPaidNum = parseFloat(formState.principal_paid) || 0;
    const iPaidNum = parseFloat(formState.interest_paid) || 0;
    const rowTotalDue = pDueNum + iDueNum;
    const rowTotalPaid = pPaidNum + iPaidNum;
    const rowRemaining = Math.max(0, rowTotalDue - rowTotalPaid);
    const currentPaidPreset: PaidPresetValue =
      pPaidNum === pDueNum && iPaidNum === iDueNum && (pDueNum > 0 || iDueNum > 0)
        ? 'match_due'
        : pPaidNum === pDueNum && iPaidNum === 0 && pDueNum > 0
        ? 'principal_only'
        : pPaidNum === 0 && iPaidNum === iDueNum && iDueNum > 0
        ? 'interest_only'
        : pPaidNum === 0 && iPaidNum === 0
        ? 'zero'
        : 'custom';

    const isNewRow = rowKey === '__new_row__';

    return (
      <tr
        key={rowKey}
        draggable={isNewRow}
        onDragStart={(e) => {
          if (!isNewRow) return;
          setDraggingKey('__new_row__');
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDraggingKey(null);
          setDragOverKey(null);
        }}
        className={`bg-primary/5 dark:bg-secondary/10 ${
          draggingKey === rowKey ? 'opacity-60' : ''
        }`}
      >
        <td className="px-2 py-2.5">
          <div className="flex items-center gap-1">
            {isNewRow && (
              <span
                title="Drag to move this new entry to another row"
                className="text-primary dark:text-secondary cursor-grab active:cursor-grabbing flex-shrink-0"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </span>
            )}
            <input
              type="number"
              min={1}
              value={formState.installment_number}
              onChange={(e) => setFormState({ ...formState, installment_number: e.target.value })}
              className="w-11 px-1.5 py-1 rounded-lg border border-outline-variant/60 bg-surface text-xs font-mono text-on-surface dark:text-white"
            />
          </div>
        </td>
        <td className="px-2 py-2.5">
          <input
            type="date"
            value={formState.due_date}
            onChange={(e) => setFormState({ ...formState, due_date: e.target.value })}
            className="w-[122px] px-1.5 py-1 rounded-lg border border-outline-variant/60 bg-surface text-[11px] font-mono text-on-surface dark:text-white"
          />
        </td>
        <td className="px-2 py-2.5">
          <input
            type="number"
            step="0.01"
            min="0"
            value={formState.principal_due}
            onChange={(e) => setFormState({ ...formState, principal_due: e.target.value })}
            className="w-20 px-1.5 py-1 rounded-lg border border-outline-variant/60 bg-surface text-xs font-mono text-on-surface dark:text-white"
          />
        </td>
        <td className="px-2 py-2.5">
          <input
            type="number"
            step="0.01"
            min="0"
            value={formState.interest_due}
            onChange={(e) => setFormState({ ...formState, interest_due: e.target.value })}
            className="w-[72px] px-1.5 py-1 rounded-lg border border-outline-variant/60 bg-surface text-xs font-mono text-on-surface dark:text-white"
          />
        </td>
        <td className="px-2 py-2.5 font-mono font-bold whitespace-nowrap">
          {formatCurrency(rowTotalDue)}
        </td>
        <td className="px-2 py-2.5">
          <div className="flex flex-col gap-1.5">
            <AnimatedCompactDropdown
              value={currentPaidPreset}
              options={PAID_PRESET_OPTIONS}
              minWidth={128}
              onChange={(preset) => {
                if (preset === 'match_due') {
                  setFormState({
                    ...formState,
                    principal_paid: formState.principal_due || '0',
                    interest_paid: formState.interest_due || '0',
                  });
                } else if (preset === 'principal_only') {
                  setFormState({
                    ...formState,
                    principal_paid: formState.principal_due || '0',
                    interest_paid: '0',
                  });
                } else if (preset === 'interest_only') {
                  setFormState({
                    ...formState,
                    principal_paid: '0',
                    interest_paid: formState.interest_due || '0',
                  });
                } else if (preset === 'zero') {
                  setFormState({
                    ...formState,
                    principal_paid: '0',
                    interest_paid: '0',
                  });
                }
              }}
            />
            <div className="flex items-center gap-1">
              <label className="flex items-center gap-0.5 text-[10px] text-neutral-500">
                <span>P:</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formState.principal_paid}
                  onChange={(e) => setFormState({ ...formState, principal_paid: e.target.value })}
                  className="w-[68px] px-1 py-0.5 rounded border border-outline-variant/60 bg-surface text-[11px] font-mono text-on-surface dark:text-white"
                />
              </label>
              <label className="flex items-center gap-0.5 text-[10px] text-neutral-500">
                <span>I:</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formState.interest_paid}
                  onChange={(e) => setFormState({ ...formState, interest_paid: e.target.value })}
                  className="w-[62px] px-1 py-0.5 rounded border border-outline-variant/60 bg-surface text-[11px] font-mono text-on-surface dark:text-white"
                />
              </label>
            </div>
          </div>
        </td>
        <td className="px-2 py-2.5 font-mono font-semibold whitespace-nowrap">
          {formatCurrency(rowRemaining)}
        </td>
        <td className="px-2 py-2.5 text-center">
          <AnimatedCompactDropdown
            value={formState.status}
            options={STATUS_OPTIONS}
            minWidth={124}
            onChange={(nextStatus) => {
              const defaultDatePaid =
                formState.date_paid ||
                formState.due_date ||
                new Date().toISOString().slice(0, 10);
              if (nextStatus === 'paid') {
                setFormState({
                  ...formState,
                  status: nextStatus,
                  date_paid: defaultDatePaid,
                  ...(rowTotalPaid === 0
                    ? {
                        principal_paid: formState.principal_due || '0',
                        interest_paid: formState.interest_due || '0',
                      }
                    : {}),
                });
              } else if (nextStatus === 'unpaid') {
                setFormState({
                  ...formState,
                  status: nextStatus,
                  date_paid: '',
                  principal_paid: '0',
                  interest_paid: '0',
                });
              } else {
                setFormState({
                  ...formState,
                  status: nextStatus,
                  date_paid: defaultDatePaid,
                });
              }
            }}
          />
        </td>
        <td className="px-2 py-2.5 whitespace-nowrap">
          {formState.status === 'paid' || formState.status === 'partially_paid' ? (
            <input
              type="date"
              value={formState.date_paid}
              onChange={(e) => setFormState({ ...formState, date_paid: e.target.value })}
              className="w-[122px] px-1.5 py-1 rounded-lg border border-outline-variant/60 bg-surface text-[11px] font-mono text-on-surface dark:text-white"
            />
          ) : (
            <span className="font-mono text-[11px] text-neutral-400 italic">—</span>
          )}
        </td>
        <td className="px-2 py-2.5 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1">
            <button
              onClick={onSave}
              disabled={isSaving}
              title="Save entry"
              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              onClick={onCancel}
              disabled={isSaving}
              title="Cancel"
              className="p-1.5 rounded-lg bg-neutral/10 text-neutral-500 hover:bg-neutral/20 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  const startEditRow = (row: ScheduleRow) => {
    setActionError(null);
    setIsAddingRow(false);
    setConfirmDeleteKey(null);
    setEditingRowKey(row.schedule_id);
    setEditForm({
      installment_number: String(row.installment_number ?? ''),
      due_date: row.due_date ? String(row.due_date).slice(0, 10) : '',
      date_paid: row.date_paid ? String(row.date_paid).slice(0, 10) : '',
      principal_due: String(parseFloat(row.principal_due || '0')),
      interest_due: String(parseFloat(row.interest_due || '0')),
      principal_paid: String(parseFloat(row.principal_paid || '0')),
      interest_paid: String(parseFloat(row.interest_paid || '0')),
      status:
        row.installment_status === 'paid'
          ? 'paid'
          : row.installment_status === 'partially_paid'
          ? 'partially_paid'
          : 'unpaid',
    });
  };

  const handleSaveRow = async (row: ScheduleRow) => {
    const rawId = getRawScheduleId(row);
    try {
      setSavingId(row.schedule_id);
      setActionError(null);
      await api.put(`/billing/schedules/${rawId}`, {
        installment_number: parseInt(editForm.installment_number, 10),
        due_date: editForm.due_date || null,
        date_paid:
          editForm.status === 'paid' || editForm.status === 'partially_paid'
            ? (editForm.date_paid || null)
            : null,
        principal_due: parseFloat(editForm.principal_due) || 0,
        interest_due: parseFloat(editForm.interest_due) || 0,
        principal_paid: parseFloat(editForm.principal_paid) || 0,
        interest_paid: parseFloat(editForm.interest_paid) || 0,
        status: editForm.status,
      });
      setEditingRowKey(null);
      await fetchLedger();
      onUpdated?.();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to update installment row.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteRow = async (row: ScheduleRow) => {
    const rawId = getRawScheduleId(row);
    try {
      setDeletingId(row.schedule_id);
      setActionError(null);
      await api.delete(`/billing/schedules/${rawId}`);
      setConfirmDeleteKey(null);
      if (editingRowKey === row.schedule_id) setEditingRowKey(null);
      await fetchLedger();
      onUpdated?.();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to delete installment row.');
    } finally {
      setDeletingId(null);
    }
  };

  // Close on Escape key
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const formatCurrency = (val: string | number) => {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(typeof val === 'string' ? parseFloat(val) : val || 0);
  };

  // Compute summary totals
  const amountLoaned = loanData?.principal_amount
    ? parseFloat(loanData.principal_amount)
    : schedules.reduce((s, r) => s + parseFloat(r.principal_due || '0'), 0);
  const totalPaid = schedules.reduce(
    (s, r) => s + parseFloat(r.amount_paid || String(parseFloat(r.principal_paid || '0') + parseFloat(r.interest_paid || '0')) || '0'),
    0
  );
  const totalOutstanding = schedules.reduce((s, r) => s + parseFloat(r.outstanding_remaining || '0'), 0);
  const overdueCount = schedules.filter(
    (r) => r.days_overdue > 0 && ['unpaid', 'partially_paid'].includes(r.installment_status)
  ).length;

  const getInstallmentStatusBadge = (status: string, daysOverdue: number) => {
    if (status === 'paid') {
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-500/20';
    }
    if (daysOverdue > 0) {
      return 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300 border border-red-500/20';
    }
    if (status === 'partially_paid') {
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-500/20';
    }
    return 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-500/20';
  };

  const getInstallmentLabel = (status: string, daysOverdue: number) => {
    if (status === 'paid') return 'Paid';
    if (daysOverdue > 0) return `${daysOverdue}d Overdue`;
    if (status === 'partially_paid') return 'Partial';
    return 'Pending';
  };

  const displayedBorrower = loanData?.borrower_name || borrowerName;
  const displayedProduct = loanData?.product_name || productName;
  const displayedLaf = loanData?.laf_no ? `LAF #${loanData.laf_no}` : `Contract #${loanId}`;

  if (!mounted) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-neutral-950/70 backdrop-blur-md p-4 md:p-6 animate-modal-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-surface-container-low border border-outline-variant/70 rounded-3xl w-full max-w-7xl shadow-2xl overflow-hidden animate-modal-pop flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-outline-variant/40 flex justify-between items-center bg-surface-container-low dark:bg-surface-container-high/40 flex-shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 dark:bg-secondary/10 flex items-center justify-center text-primary dark:text-secondary flex-shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline font-bold text-lg md:text-xl text-on-surface dark:text-white flex items-center gap-2">
                Loan Billing Ledger
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                {displayedBorrower && (
                  <span className="font-semibold text-on-surface dark:text-white">{displayedBorrower}</span>
                )}
                {displayedBorrower && displayedProduct && <span>•</span>}
                {displayedProduct && (
                  <span className="text-primary dark:text-secondary font-semibold">{displayedProduct}</span>
                )}
                <span className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-mono text-[11px]">
                  {displayedLaf}
                </span>
                {loanData?.payment_mode && (
                  <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary dark:text-secondary font-mono text-[11px]">
                    {loanData.payment_mode}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-neutral/10 dark:hover:bg-neutral/20 text-neutral-500 hover:text-on-surface dark:text-neutral-400 dark:hover:text-white transition-all active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div ref={bodyScrollRef} className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 space-y-3">
              <Loader2 className="w-10 h-10 text-primary dark:text-secondary animate-spin" />
              <p className="text-xs font-bold text-neutral-600 dark:text-neutral-400">
                Loading complete billing ledger...
              </p>
            </div>
          ) : error ? (
            <div className="p-4 bg-tertiary/10 border border-tertiary/20 text-tertiary rounded-2xl flex items-center gap-3 text-xs font-semibold">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <>
              {/* Summary Stats Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/50 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-neutral-400 mb-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider">Amount Loaned</span>
                    <Banknote className="w-4 h-4 text-primary dark:text-secondary" />
                  </div>
                  <span className="font-headline text-lg md:text-xl font-extrabold text-on-surface dark:text-white">
                    {formatCurrency(amountLoaned)}
                  </span>
                </div>

                <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/50 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-neutral-400 mb-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider">Total Paid</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <span className="font-headline text-lg md:text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(totalPaid)}
                  </span>
                </div>

                <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/50 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-neutral-400 mb-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider">Outstanding Balance</span>
                    <TrendingDown className="w-4 h-4 text-tertiary" />
                  </div>
                  <span
                    className={`font-headline text-lg md:text-xl font-extrabold ${
                      totalOutstanding > 0 ? 'text-tertiary' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(totalOutstanding)}
                  </span>
                </div>

                <div className="p-4 bg-surface-container-low dark:bg-surface-container-high/40 border border-outline-variant/50 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-neutral-400 mb-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider">Overdue Items</span>
                    <AlertCircle
                      className={`w-4 h-4 ${
                        overdueCount > 0 ? 'text-tertiary' : 'text-emerald-500'
                      }`}
                    />
                  </div>
                  <span
                    className={`font-headline text-lg md:text-xl font-extrabold ${
                      overdueCount > 0 ? 'text-tertiary' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {overdueCount} {overdueCount === 1 ? 'Installment' : 'Installments'}
                  </span>
                </div>
              </div>

              {/* Action Error Banner */}
              {actionError && (
                <div className="mb-3 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium flex items-center justify-between gap-2">
                  <span>{actionError}</span>
                  <button
                    onClick={() => setActionError(null)}
                    className="p-0.5 rounded hover:bg-red-500/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Installment Schedule Table */}
              <div className="border border-outline-variant/50 rounded-2xl overflow-hidden shadow-sm bg-surface-container-low/20">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-container-low dark:bg-surface-container-high/60 border-b border-outline-variant/45">
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                          #
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Due Date
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Principal
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Interest
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Total Due
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Paid
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Remaining
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-center">
                          Status
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap">
                          Date Paid
                        </th>
                        <th className="px-2.5 py-3 font-headline text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-right whitespace-nowrap">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/30 font-body text-xs text-on-surface dark:text-white/95">
                      {schedules.length === 0 && !isAddingRow ? (
                        <tr>
                          <td colSpan={10} className="px-4 py-8 text-center text-neutral-500 text-xs italic">
                            No installment records found for this contract.
                          </td>
                        </tr>
                      ) : schedules.length === 0 && isAddingRow ? (
                        renderInlineFormRow(
                          '__new_row__',
                          newRowForm,
                          setNewRowForm,
                          handleCreateRow,
                          () => setIsAddingRow(false),
                          savingNewRow
                        )
                      ) : (
                        <>
                          {schedules.map((row, idx) => {
                            const prevRow = idx > 0 ? schedules[idx - 1] : null;
                            const isSameMonthAsPrev =
                              Boolean(
                                prevRow?.due_date &&
                                row?.due_date &&
                                new Date(row.due_date).getMonth() === new Date(prevRow.due_date).getMonth() &&
                                new Date(row.due_date).getFullYear() === new Date(prevRow.due_date).getFullYear()
                              );
                            const isAdvanceCutoff = isSameMonthAsPrev && (parseFloat(row.interest_due) === 0 || !!row.date_paid);
                            const isEditing = editingRowKey === row.schedule_id;
                            const isConfirmingDelete = confirmDeleteKey === row.schedule_id;
                            const isDropTarget = dragOverKey === row.schedule_id && draggingKey !== row.schedule_id;

                            const rowNode = isEditing ? (
                              renderInlineFormRow(
                                row.schedule_id,
                                editForm,
                                setEditForm,
                                () => handleSaveRow(row),
                                () => setEditingRowKey(null),
                                savingId === row.schedule_id
                              )
                            ) : (
                              <tr
                                key={row.schedule_id}
                                draggable={!reordering}
                                onDragStart={(e) => {
                                  setDraggingKey(row.schedule_id);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = 'move';
                                  if (dragOverKey !== row.schedule_id) {
                                    setDragOverKey(row.schedule_id);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverKey === row.schedule_id) {
                                    setDragOverKey(null);
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  handleDropOnIndex(idx);
                                }}
                                onDragEnd={() => {
                                  setDraggingKey(null);
                                  setDragOverKey(null);
                                }}
                                className={`hover:bg-neutral/5 dark:hover:bg-white/5 transition-colors ${
                                  draggingKey === row.schedule_id ? 'opacity-50' : ''
                                } ${
                                  isDropTarget ? 'ring-2 ring-inset ring-primary dark:ring-secondary bg-primary/5 dark:bg-secondary/10' : ''
                                } ${
                                  row.days_overdue > 0 && row.installment_status !== 'paid'
                                    ? 'bg-red-50/60 dark:bg-red-950/20'
                                    : row.is_sub_row
                                    ? 'bg-neutral/5 dark:bg-white/2'
                                    : ''
                                }`}
                              >
                                <td className="px-2.5 py-3 font-mono font-bold text-neutral-500">
                                  <div className="flex items-center gap-1">
                                    <span
                                      title="Drag to reorder"
                                      className="text-neutral-400 hover:text-primary dark:hover:text-secondary cursor-grab active:cursor-grabbing flex-shrink-0"
                                    >
                                      <GripVertical className="w-3.5 h-3.5" />
                                    </span>
                                    <span>{row.installment_number}</span>
                                  </div>
                                </td>
                              <td className="px-2.5 py-3 font-mono text-[11px] whitespace-nowrap text-neutral-600 dark:text-neutral-300">
                                {row.is_sub_row || !row.due_date ? (
                                  <span className="text-neutral-400 dark:text-neutral-500 italic">—</span>
                                ) : (
                                  new Date(row.due_date).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                  })
                                )}
                              </td>
                              <td className="px-2.5 py-3 font-mono whitespace-nowrap">
                                {row.is_sub_row || parseFloat(row.principal_due) === 0 ? (
                                  <span className="text-neutral-400 dark:text-neutral-500 italic">—</span>
                                ) : (
                                  formatCurrency(row.principal_due)
                                )}
                              </td>
                              <td className="px-2.5 py-3 font-mono whitespace-nowrap text-neutral-500 dark:text-neutral-400">
                                {row.is_sub_row || parseFloat(row.interest_due) === 0 ? (
                                  <span className="text-neutral-400 dark:text-neutral-500 italic">—</span>
                                ) : (
                                  formatCurrency(row.interest_due)
                                )}
                              </td>
                              <td className="px-2.5 py-3 font-mono font-bold whitespace-nowrap">
                                {row.is_sub_row || parseFloat(row.total_due) === 0 ? (
                                  <span className="text-neutral-400 dark:text-neutral-500 italic font-normal">—</span>
                                ) : (
                                  formatCurrency(row.total_due)
                                )}
                              </td>
                              <td className="px-2.5 py-3 font-mono whitespace-nowrap font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(
                                  row.amount_paid || String(parseFloat(row.principal_paid) + parseFloat(row.interest_paid))
                                )}
                              </td>
                              <td className="px-2.5 py-3 font-mono whitespace-nowrap font-semibold">
                                {parseFloat(row.outstanding_remaining || '0') > 0 ? (
                                  <span className="text-tertiary dark:text-rose-400 font-bold">
                                    {formatCurrency(row.outstanding_remaining)}
                                  </span>
                                ) : (
                                  <span className="text-neutral-400 dark:text-neutral-500 font-normal">₱0.00</span>
                                )}
                              </td>
                              <td className="px-2.5 py-3 text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getInstallmentStatusBadge(
                                    row.installment_status,
                                    row.days_overdue
                                  )}`}
                                >
                                  {row.installment_status === 'paid' && (
                                    <CheckCircle2 className="w-3 h-3" />
                                  )}
                                  {row.days_overdue > 0 && row.installment_status !== 'paid' && (
                                    <AlertCircle className="w-3 h-3" />
                                  )}
                                  {row.installment_status === 'partially_paid' && (
                                    <Clock className="w-3 h-3" />
                                  )}
                                  {getInstallmentLabel(row.installment_status, row.days_overdue)}
                                </span>
                              </td>
                              <td className="px-2.5 py-3 font-mono text-[11px] whitespace-nowrap">
                                {(row.installment_status === 'paid' || row.installment_status === 'partially_paid') && row.date_paid ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    {new Date(row.date_paid).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })}
                                  </span>
                                ) : (
                                  <span className="text-neutral-400 dark:text-neutral-500 italic">—</span>
                                )}
                              </td>
                            <td className="px-2.5 py-3 text-right whitespace-nowrap">
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => handleDeleteRow(row)}
                                    disabled={deletingId === row.schedule_id}
                                    title="Confirm delete"
                                    className="px-2 py-1 rounded-lg bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingId === row.schedule_id ? 'Deleting...' : 'Delete'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteKey(null)}
                                    disabled={deletingId === row.schedule_id}
                                    title="Cancel"
                                    className="p-1 rounded-lg text-neutral-500 hover:bg-neutral/15 transition-colors cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => startEditRow(row)}
                                    title="Edit installment"
                                    className="p-1.5 rounded-lg text-neutral-500 hover:text-primary dark:hover:text-secondary hover:bg-primary/10 dark:hover:bg-secondary/10 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingRowKey(null);
                                      setConfirmDeleteKey(row.schedule_id);
                                    }}
                                    title="Delete installment"
                                    className="p-1.5 rounded-lg text-neutral-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                            );

                            return (
                              <React.Fragment key={row.schedule_id}>
                                {isAddingRow &&
                                  newRowInsertIndex === idx &&
                                  renderInlineFormRow(
                                    '__new_row__',
                                    newRowForm,
                                    setNewRowForm,
                                    handleCreateRow,
                                    () => setIsAddingRow(false),
                                    savingNewRow
                                  )}
                                {rowNode}
                              </React.Fragment>
                            );
                          })}
                          {isAddingRow &&
                            newRowInsertIndex >= schedules.length &&
                            renderInlineFormRow(
                              '__new_row__',
                              newRowForm,
                              setNewRowForm,
                              handleCreateRow,
                              () => setIsAddingRow(false),
                              savingNewRow
                            )}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-outline-variant/40 flex items-center justify-between bg-surface-container-low/50 dark:bg-surface-container-high/20 flex-shrink-0">
          <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
            {schedules.length > 0
              ? `${schedules.length} installment ${schedules.length === 1 ? 'record' : 'records'}`
              : 'Billing ledger overview'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={startAddRow}
              disabled={loading || savingNewRow}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-primary/40 dark:border-secondary/40 text-primary dark:text-secondary hover:bg-primary/10 dark:hover:bg-secondary/10 text-xs font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Entry</span>
            </button>
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-primary dark:bg-secondary text-white dark:text-neutral-950 rounded-full text-xs font-bold hover:shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              Close Ledger
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
