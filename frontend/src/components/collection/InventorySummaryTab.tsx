'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import api from '@/lib/api';
import { compareMerchandiseSizes } from '@/lib/utils';
import AnimatedSelect from '@/components/ui/AnimatedSelect';
import { Skeleton, SkeletonCard } from '@/components/ui/Skeleton';
import type { CollectionItem } from '@/types/collection';
import {
  Package,
  Search,
  RefreshCw,
  ExternalLink,
  Layers,
  X,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Boxes,
  Check,
  Edit3,
  Save,
  Lock,
  Unlock,
  Calendar,
  Plus,
  Trash2,
  History,
  AlertTriangle,
} from 'lucide-react';

interface InventoryTx {
  date: string;
  month?: number | null;
  year?: number;
  payee?: string;
  particulars?: string;
  voucher_no?: string | null;
  voucher_id?: string | number | null;
  or_no?: string | null;
  source?: string;
  amount: number;
}

interface InventoryLine {
  title: string;
  description: string;
  always_show?: boolean;
  is_deduction?: boolean;
  current: number[];
  previous: number[];
  transactions: InventoryTx[];
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const getPaginationNumbers = (current: number, total: number): (number | '...')[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, '...', total];
  if (current >= total - 3) return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  return [1, '...', current - 1, current, current + 1, '...', total];
};

const fmt = (n: number) =>
  `₱${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function InventorySummaryTab({
  collections = [],
  parseDate,
  onInspectReceipt,
  restoreContext,
  onRestored,
}: {
  collections?: CollectionItem[];
  parseDate?: (raw: string) => { year: string | null; month: number | null; dateKey: string | null };
  onInspectReceipt?: (
    collection: CollectionItem,
    context: { month: number; year: number; item_name: string; size: string }
  ) => void;
  restoreContext?: { month: number; year: number; item_name: string; size: string } | null;
  onRestored?: () => void;
}) {
  const [year, setYear] = useState<number>(restoreContext?.year ?? 2026);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<InventoryLine[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLine, setSelectedLine] = useState<InventoryLine | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedMonthItem, setSelectedMonthItem] = useState<InventoryLine | null>(null);
  const [isFadingMonths, setIsFadingMonths] = useState(false);
  const [modalAllMonths, setModalAllMonths] = useState(false);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState<number>(10);
  const [isLedgerExpandedAll, setIsLedgerExpandedAll] = useState(false);
  const [viewMode, setViewMode] = useState<'physical' | 'monthly'>('physical');
  const [physicalPeriodMode, setPhysicalPeriodMode] = useState<'year' | 'month' | 'day'>('month');
  const [monthlyPeriodMode, setMonthlyPeriodMode] = useState<'year' | 'month' | 'day'>('year');
  const [selectedDay, setSelectedDay] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedPhysicalMonth, setSelectedPhysicalMonth] = useState<number>(() =>
    restoreContext?.month !== undefined ? restoreContext.month : new Date().getMonth()
  );
  const [monthlyCounts, setMonthlyCounts] = useState<
    Record<
      string,
      {
        stock_in: number;
        stock_in_date?: string | null;
        ending_override: number | null;
        end_count_date?: string | null;
        end_count_by?: string | null;
        end_count_by_role?: string | null;
        is_closed?: boolean;
      }
    >
  >({});
  const [draftCounts, setDraftCounts] = useState<
    Record<string, { stock_in?: number; ending?: number; end_count_date?: string }>
  >({});
  const [stockIns, setStockIns] = useState<
    Array<{
      id: number;
      catalog_id: string;
      stock_date: string;
      quantity: number;
      remarks?: string | null;
      created_by?: string | null;
      created_by_role?: string | null;
      item_name?: string;
      description?: string;
      size?: string;
    }>
  >([]);
  const [isStockInModalOpen, setIsStockInModalOpen] = useState(false);
  const [isStockInHistoryOpen, setIsStockInHistoryOpen] = useState(false);
  const [stockInHistorySearch, setStockInHistorySearch] = useState('');
  const [pendingDeleteStockIn, setPendingDeleteStockIn] = useState<{
    id: number;
    catalog_id: string;
    stock_date: string;
    quantity: number;
    remarks?: string | null;
    created_by?: string | null;
    created_by_role?: string | null;
    item_name?: string;
    size?: string;
  } | null>(null);
  const [deletingStockIn, setDeletingStockIn] = useState(false);
  const [stockInForm, setStockInForm] = useState({
    catalog_id: '',
    stock_date: new Date().toISOString().slice(0, 10),
    quantity: '',
    remarks: '',
  });
  const [savingStockIn, setSavingStockIn] = useState(false);
  const [stockInError, setStockInError] = useState<string | null>(null);
  const [stockInSuccess, setStockInSuccess] = useState<string | null>(null);
  const [savingMonth, setSavingMonth] = useState(false);
  const [physicalPage, setPhysicalPage] = useState(1);
  const [physicalPageSize, setPhysicalPageSize] = useState<number>(15);
  const [isPhysicalExpandedAll, setIsPhysicalExpandedAll] = useState(false);
  const [soldDetailRow, setSoldDetailRow] = useState<{
    item_name: string;
    size: string;
    soldQty: number;
    entries: {
      date: string;
      or_no: string;
      payor_name: string;
      item: string;
      qty: number;
      unitSelling: number;
      totalSelling: number;
      collection: CollectionItem;
    }[];
  } | null>(null);

  const handleSelectMonth = (monthIdx: number | null) => {
    setIsFadingMonths(true);
    setTimeout(() => {
      setSelectedMonth(monthIdx);
      setSelectedMonthItem(null);
      if (monthIdx === null) {
        if (monthlyPeriodMode === 'month') setMonthlyPeriodMode('year');
      } else {
        setMonthlyPeriodMode('month');
      }
      setLedgerPage(1);
      setIsLedgerExpandedAll(false);
      setIsFadingMonths(false);
    }, 220);
  };

  const handleSelectMonthItem = (line: InventoryLine | null) => {
    setIsFadingMonths(true);
    setTimeout(() => {
      setSelectedMonthItem(line);
      setLedgerPage(1);
      setIsLedgerExpandedAll(false);
      setIsFadingMonths(false);
    }, 180);
  };

  const loadInventorySummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [fsRes, catRes, mcRes, siRes] = await Promise.all([
        api.get('/reports/financial-statement', { params: { year } }),
        api.get('/collections/catalog').catch(() => ({ data: { data: [] } })),
        api.get('/collections/catalog/monthly-counts', { params: { year } }).catch(() => ({ data: { data: [] } })),
        api.get('/collections/catalog/stock-ins', { params: { year } }).catch(() => ({ data: { data: [] } })),
      ]);
      const assetSections = fsRes.data?.statement?.assets || [];
      let invLines: InventoryLine[] = [];
      for (const sec of assetSections) {
        const invGroup = (sec.groups || []).find((g: any) => String(g.title || '').toLowerCase() === 'inventories');
        if (invGroup && Array.isArray(invGroup.lines)) {
          invLines = invGroup.lines;
          break;
        }
      }
      setLines(invLines);
      setCatalogItems(catRes.data?.data || catRes.data?.items || []);
      const mcMap: Record<
        string,
        {
          stock_in: number;
          stock_in_date?: string | null;
          ending_override: number | null;
          end_count_date?: string | null;
          end_count_by?: string | null;
          end_count_by_role?: string | null;
          is_closed?: boolean;
        }
      > = {};
      for (const row of mcRes.data?.data || []) {
        mcMap[`${row.catalog_id}::${row.year}::${row.month}`] = {
          stock_in: Number(row.stock_in) || 0,
          stock_in_date: row.stock_in_date ? String(row.stock_in_date).slice(0, 10) : null,
          ending_override: row.ending_override !== null && row.ending_override !== undefined ? Number(row.ending_override) : null,
          end_count_date: row.end_count_date ? String(row.end_count_date).slice(0, 10) : null,
          end_count_by: row.end_count_by || null,
          end_count_by_role: row.end_count_by_role || null,
          is_closed: Boolean(row.is_closed),
        };
      }
      setMonthlyCounts(mcMap);
      setStockIns(Array.isArray(siRes.data?.data) ? siRes.data.data : []);
      setDraftCounts({});
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Failed to load merchandise inventory summary.');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    loadInventorySummary();
  }, [loadInventorySummary]);

  const filteredLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        (l.description || '').toLowerCase().includes(q)
    );
  }, [lines, search]);

  const totalsByMonth = useMemo(() => {
    const cur = Array(12).fill(0);
    const prev = Array(12).fill(0);
    for (const l of filteredLines) {
      for (let m = 0; m < 12; m++) {
        cur[m] += Number(l.current?.[m]) || 0;
        prev[m] += Number(l.previous?.[m]) || 0;
      }
    }
    return { cur, prev };
  }, [filteredLines]);

  const totalEnding = totalsByMonth.cur[11] || 0;
  const totalPrevEnding = totalsByMonth.prev[11] || 0;
  const totalTxCount = useMemo(
    () => filteredLines.reduce((sum, l) => sum + (l.transactions?.length || 0), 0),
    [filteredLines]
  );

  // Lookup unit cost from Sales Registry catalog for a Merchandise Inventory line
  const getUnitCostForLine = useCallback(
    (title: string): number => {
      const clean = title.replace(/^Merchandise Inventory\s*-\s*/i, '').trim().toLowerCase();
      if (!clean || clean.includes('inventory purchases less')) return 0;
      const matches = catalogItems.filter((c: any) => {
        const itemN = String(c.item_name || '').trim().toLowerCase();
        const catN = String(c.category || '').trim().toLowerCase();
        return itemN === clean || itemN.includes(clean) || clean.includes(itemN) || catN === clean;
      });
      const validCosts = matches.map((m: any) => parseFloat(String(m.cost_price)) || 0).filter((v: number) => v > 0);
      if (validCosts.length === 0) return 0;
      return validCosts.reduce((a: number, b: number) => a + b, 0) / validCosts.length;
    },
    [catalogItems]
  );

  // Match a Collection merchandise item (from Sales & Services) to a Merchandise Inventory line
  const doesCollectionItemMatchLine = useCallback((lineTitle: string, colItemName: string, colDesc = '') => {
    const cleanLine = lineTitle.replace(/^Merchandise Inventory\s*-\s*/i, '').trim().toLowerCase();
    if (!cleanLine || cleanLine.includes('inventory purchases less')) return false;
    const itemLower = String(colItemName || '').trim().toLowerCase();
    const descLower = String(colDesc || '').trim().toLowerCase();
    const combined = `${itemLower} ${descLower}`.trim();
    if (!combined) return false;
    if (itemLower === cleanLine || combined.includes(cleanLine) || (itemLower.length >= 3 && cleanLine.includes(itemLower))) {
      return true;
    }
    if (cleanLine === 'accessories' && /accessor|belt|buckle|insignia/.test(combined)) return true;
    if (cleanLine === 'type a&b' && /type\s*a|type\s*b/.test(combined)) return true;
    if (cleanLine === 'pe uniform' && /\bpe\b/.test(combined)) return true;
    if (cleanLine === 'laundry soap' && /soap|detergent/.test(combined)) return true;
    if (cleanLine === 'big buttons' && /button/.test(combined)) return true;
    return false;
  }, []);

  // Collect exact Collection merchandise line items for a given month & year
  const getCollectionEntriesForLineInMonth = useCallback(
    (lineTitle: string, monthIdx: number) => {
      const entries: {
        date: string;
        or_no: string;
        payee: string;
        item: string;
        size: string;
        qty: number;
        unitCost: number;
        totalCost: number;
        unitSelling: number;
        totalSelling: number;
        diff: number;
      }[] = [];

      for (const col of collections) {
        if ((col.status || '').toLowerCase() === 'cancelled') continue;
        if (col.tab !== 'sales_services' && col.tab !== 'sales') continue;
        const parsed = parseDate
          ? parseDate(col.date)
          : (() => {
              const d = new Date(col.date);
              return isNaN(d.getTime())
                ? { year: null, month: null, dateKey: null }
                : { year: String(d.getFullYear()), month: d.getMonth(), dateKey: d.toISOString().slice(0, 10) };
            })();
        if (parsed.year && Number(parsed.year) !== year) continue;
        if (parsed.month !== monthIdx) continue;

        const items = Array.isArray(col.items) ? col.items : [];
        for (const it of items) {
          if (it.item_type === 'service') continue;
          if (!doesCollectionItemMatchLine(lineTitle, it.item, it.description)) continue;
          const qty = parseFloat(String(it.quantity)) || 0;
          const unitCost = parseFloat(String(it.cost_price)) || 0;
          const unitSelling = parseFloat(String(it.selling_price)) || 0;
          const totalCost = Math.round(qty * unitCost * 100) / 100;
          const totalSelling = Math.round(qty * unitSelling * 100) / 100;
          entries.push({
            date: parsed.dateKey || col.date || 'N/A',
            or_no: col.or_no ? `OR #${col.or_no}` : 'OR',
            payee: col.payor_name || 'Customer',
            item: it.item + (it.size ? ` (${it.size})` : ''),
            size: it.size || '',
            qty,
            unitCost,
            totalCost,
            unitSelling,
            totalSelling,
            diff: Math.round((totalSelling - totalCost) * 100) / 100,
          });
        }
      }

      return entries.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
    },
    [collections, parseDate, year, doesCollectionItemMatchLine]
  );

  // Per-month summary rows for all merchandise when a month is selected (Level 2)
  const monthDetailRows = useMemo(() => {
    if (selectedMonth === null) return [];
    const targetMonthNum = selectedMonth + 1;
    return filteredLines.map((line) => {
      const begCost = selectedMonth === 0 ? 0 : Number(line.current?.[selectedMonth - 1]) || 0;
      const endCost = Number(line.current?.[selectedMonth]) || 0;
      const monthTxs = (line.transactions || []).filter((tx) => {
        const txM = tx.month || (tx.date && tx.date !== 'N/A' ? Number(tx.date.slice(5, 7)) : null);
        return txM === targetMonthNum;
      });
      const colEntries = getCollectionEntriesForLineInMonth(line.title, selectedMonth);
      const soldQty = colEntries.reduce((s, e) => s + e.qty, 0);
      const totalItemCost = colEntries.reduce((s, e) => s + e.totalCost, 0);
      const totalSelling = colEntries.reduce((s, e) => s + e.totalSelling, 0);
      const cvPurchasesCost = monthTxs
        .filter((tx) => tx.source !== 'opening_inventory')
        .reduce((s, tx) => s + (Number(tx.amount) || 0), 0);
      const unitCost = getUnitCostForLine(line.title);
      return {
        line,
        unitCost,
        begCost,
        soldQty,
        totalItemCost,
        totalSelling,
        cvPurchasesCost,
        endCost,
        monthTxs,
        colEntries,
        recordCount: colEntries.length + monthTxs.length,
      };
    });
  }, [selectedMonth, filteredLines, getUnitCostForLine, getCollectionEntriesForLineInMonth]);

  // Level 3: Individual ledger rows for the selected merchandise in the selected month
  const selectedItemLedger = useMemo(() => {
    if (selectedMonth === null || !selectedMonthItem) return null;
    const targetMonthNum = selectedMonth + 1;
    const begCost = selectedMonth === 0 ? 0 : Number(selectedMonthItem.current?.[selectedMonth - 1]) || 0;
    const endCost = Number(selectedMonthItem.current?.[selectedMonth]) || 0;
    const colEntries = getCollectionEntriesForLineInMonth(selectedMonthItem.title, selectedMonth);
    const monthTxs = [...(selectedMonthItem.transactions || [])]
      .filter((tx) => {
        const txM = tx.month || (tx.date && tx.date !== 'N/A' ? Number(tx.date.slice(5, 7)) : null);
        return txM === targetMonthNum;
      })
      .sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

    type LedgerRow = {
      date: string;
      ref: string;
      particulars: string;
      qty: number | null;
      unitCost: number;
      totalCost: number;
      unitSelling: number;
      totalSelling: number;
      diff: number;
    };

    const rows: LedgerRow[] = [
      ...colEntries.map((e) => ({
        date: e.date,
        ref: e.or_no,
        particulars: `${e.payee} — ${e.item}`,
        qty: e.qty,
        unitCost: e.unitCost,
        totalCost: e.totalCost,
        unitSelling: e.unitSelling,
        totalSelling: e.totalSelling,
        diff: e.diff,
      })),
      ...monthTxs.map((tx) => {
        const isOpening = tx.source === 'opening_inventory';
        const amt = Number(tx.amount) || 0;
        return {
          date: tx.date,
          ref: tx.voucher_no || tx.or_no || (isOpening ? 'OPENING' : 'CV'),
          particulars: tx.particulars || tx.payee || 'Stock / Check Voucher',
          qty: null,
          unitCost: 0,
          totalCost: amt,
          unitSelling: 0,
          totalSelling: 0,
          diff: 0,
        };
      }),
    ].sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

    const totalQty = colEntries.reduce((s, e) => s + e.qty, 0);
    const totalCost = rows.reduce((s, r) => s + r.totalCost, 0);
    const totalSelling = rows.reduce((s, r) => s + r.totalSelling, 0);
    const totalDiff = Math.round((totalSelling - colEntries.reduce((s, e) => s + e.totalCost, 0)) * 100) / 100;

    return {
      begCost,
      endCost,
      totalQty,
      totalCost,
      totalSelling,
      totalDiff,
      rows,
    };
  }, [selectedMonth, selectedMonthItem, getCollectionEntriesForLineInMonth]);

  const ledgerRows = selectedItemLedger?.rows || [];
  const ledgerTotalRows = ledgerRows.length;
  const ledgerTotalPages = Math.max(1, Math.ceil(ledgerTotalRows / ledgerPageSize));
  const safeLedgerPage = Math.min(ledgerPage, ledgerTotalPages);
  const ledgerStartIdx = (safeLedgerPage - 1) * ledgerPageSize;
  const ledgerEndIdx = ledgerStartIdx + ledgerPageSize;
  const paginatedLedgerRows = isLedgerExpandedAll
    ? ledgerRows
    : ledgerRows.slice(ledgerStartIdx, ledgerEndIdx);

  const soldQtyByCatalogMonth = useMemo(() => {
    type SoldDetailEntry = {
      date: string;
      or_no: string;
      payor_name: string;
      item: string;
      qty: number;
      unitSelling: number;
      totalSelling: number;
      collection: CollectionItem;
    };
    const exactMap = new Map<string, number>();
    const itemOnlyMap = new Map<string, number>();
    const exactEntriesMap = new Map<string, SoldDetailEntry[]>();
    const itemOnlyEntriesMap = new Map<string, SoldDetailEntry[]>();
    const exactDayMap = new Map<string, number>();
    const itemOnlyDayMap = new Map<string, number>();
    const exactDayEntriesMap = new Map<string, SoldDetailEntry[]>();
    const itemOnlyDayEntriesMap = new Map<string, SoldDetailEntry[]>();
    const exactAfterDayInMonthMap = new Map<string, number>();
    const itemOnlyAfterDayInMonthMap = new Map<string, number>();

    const selDayObj = selectedDay ? new Date(`${selectedDay}T00:00:00`) : null;
    const selDayYear = selDayObj && !isNaN(selDayObj.getTime()) ? selDayObj.getFullYear() : year;
    const selDayMonth = selDayObj && !isNaN(selDayObj.getTime()) ? selDayObj.getMonth() : new Date().getMonth();

    for (const col of collections) {
      if ((col.status || '').toLowerCase() === 'cancelled') continue;
      if (col.tab !== 'sales_services' && col.tab !== 'sales') continue;
      const parsed = parseDate
        ? parseDate(col.date)
        : (() => {
            const d = new Date(col.date);
            return isNaN(d.getTime())
              ? { year: null, month: null, dateKey: null }
              : { year: String(d.getFullYear()), month: d.getMonth(), dateKey: d.toISOString().slice(0, 10) };
          })();
      const colYear = parsed.year ? Number(parsed.year) : null;
      const colMonth = parsed.month;
      const colDateKey = parsed.dateKey || (col.date ? String(col.date).slice(0, 10) : '');
      if (colYear === null || colMonth === null || colMonth === undefined) continue;
      if (colYear !== year && colYear !== year - 1) continue;

      const items = Array.isArray(col.items) ? col.items : [];
      for (const it of items) {
        if (it.item_type === 'service') continue;
        const qty = parseFloat(String(it.quantity)) || 0;
        if (qty <= 0) continue;
        const itemKey = String(it.item || '').trim().toLowerCase();
        const sizeKey = String(it.size || '').trim().toLowerCase();
        if (!itemKey) continue;
        const unitSelling = parseFloat(String(it.selling_price ?? (it as any).unit_price ?? 0)) || 0;
        const entry: SoldDetailEntry = {
          date: colDateKey || 'N/A',
          or_no: col.or_no ? `OR #${String(col.or_no).replace(/^INV#\s*/i, '')}` : 'OR',
          payor_name: col.payor_name || 'Customer',
          item: `${it.item || ''}${it.size ? ` (${it.size})` : ''}`.trim(),
          qty,
          unitSelling,
          totalSelling: Math.round(qty * unitSelling * 100) / 100,
          collection: col,
        };
        const exactKey = `${itemKey}::${sizeKey}::${colYear}::${colMonth}`;
        const itemOnlyKey = `${itemKey}::${colYear}::${colMonth}`;
        exactMap.set(exactKey, (exactMap.get(exactKey) || 0) + qty);
        itemOnlyMap.set(itemOnlyKey, (itemOnlyMap.get(itemOnlyKey) || 0) + qty);
        exactEntriesMap.set(exactKey, [...(exactEntriesMap.get(exactKey) || []), entry]);
        itemOnlyEntriesMap.set(itemOnlyKey, [...(itemOnlyEntriesMap.get(itemOnlyKey) || []), entry]);

        if (selectedDay && colDateKey === selectedDay) {
          const dExactKey = `${itemKey}::${sizeKey}`;
          exactDayMap.set(dExactKey, (exactDayMap.get(dExactKey) || 0) + qty);
          itemOnlyDayMap.set(itemKey, (itemOnlyDayMap.get(itemKey) || 0) + qty);
          exactDayEntriesMap.set(dExactKey, [...(exactDayEntriesMap.get(dExactKey) || []), entry]);
          itemOnlyDayEntriesMap.set(itemKey, [...(itemOnlyDayEntriesMap.get(itemKey) || []), entry]);
        }

        if (selectedDay && colYear === selDayYear && colMonth === selDayMonth && colDateKey > selectedDay) {
          const aExactKey = `${itemKey}::${sizeKey}`;
          exactAfterDayInMonthMap.set(aExactKey, (exactAfterDayInMonthMap.get(aExactKey) || 0) + qty);
          itemOnlyAfterDayInMonthMap.set(itemKey, (itemOnlyAfterDayInMonthMap.get(itemKey) || 0) + qty);
        }
      }
    }
    return {
      exactMap,
      itemOnlyMap,
      exactEntriesMap,
      itemOnlyEntriesMap,
      exactDayMap,
      itemOnlyDayMap,
      exactDayEntriesMap,
      itemOnlyDayEntriesMap,
      exactAfterDayInMonthMap,
      itemOnlyAfterDayInMonthMap,
      selDayYear,
      selDayMonth,
    };
  }, [collections, parseDate, year, selectedDay]);

  const allPhysicalRows = useMemo(() => {
    const getSold = (itemKey: string, sizeKey: string, y: number, m: number) =>
      sizeKey
        ? soldQtyByCatalogMonth.exactMap.get(`${itemKey}::${sizeKey}::${y}::${m}`) || 0
        : soldQtyByCatalogMonth.exactMap.get(`${itemKey}::::${y}::${m}`) ||
          soldQtyByCatalogMonth.itemOnlyMap.get(`${itemKey}::${y}::${m}`) ||
          0;
    const getSoldEntries = (itemKey: string, sizeKey: string, y: number, m: number) => {
      const list = sizeKey
        ? soldQtyByCatalogMonth.exactEntriesMap.get(`${itemKey}::${sizeKey}::${y}::${m}`) || []
        : soldQtyByCatalogMonth.exactEntriesMap.get(`${itemKey}::::${y}::${m}`) ||
          soldQtyByCatalogMonth.itemOnlyEntriesMap.get(`${itemKey}::${y}::${m}`) ||
          [];
      return [...list].sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
    };

    return catalogItems
      .filter((c: any) => !String(c.category || '').toLowerCase().includes('service'))
      .map((c: any, idx: number) => {
        const id = c.id != null ? String(c.id) : `${String(c.item_name || '')}-${String(c.size || '')}-${idx}`;
        const itemName = String(c.item_name || '').trim();
        const size = String(c.size || '').trim();
        const itemKey = itemName.toLowerCase();
        const sizeKey = size.toLowerCase();

        const isZeroStockPeriod = (y: number, m: number) => y < 2026 || (y === 2026 && m <= 9);

        // Roll forward prior year (Jan..Dec) to get starting balance for Jan of target year
        let runningEnd = 0;
        for (let m = 0; m < 12; m++) {
          if (isZeroStockPeriod(year - 1, m)) {
            runningEnd = 0;
            continue;
          }
          const rec = monthlyCounts[`${id}::${year - 1}::${m}`];
          const stockIn = rec?.stock_in ?? 0;
          const sold = getSold(itemKey, sizeKey, year - 1, m);
          const computed = runningEnd + stockIn - sold;
          runningEnd = rec?.ending_override !== null && rec?.ending_override !== undefined ? rec.ending_override : computed;
        }

        // Roll forward current year (Jan..Dec) and pick selectedPhysicalMonth, Full Year, and Selected Day
        let begCount = 0;
        let stockIn = 0;
        let soldQty = 0;
        let endingCount = 0;
        let isManualEnding = false;
        const yearBegCount = runningEnd;
        let yearStockIn = 0;
        let yearSoldQty = 0;
        const yearSoldEntries: any[] = [];
        const monthEndByM: number[] = Array(12).fill(0);

        for (let m = 0; m < 12; m++) {
          if (isZeroStockPeriod(year, m)) {
            if (m === selectedPhysicalMonth) {
              begCount = 0;
              stockIn = 0;
              soldQty = 0;
              endingCount = 0;
              isManualEnding = false;
            }
            monthEndByM[m] = 0;
            runningEnd = 0;
            continue;
          }
          const mBeg = runningEnd;
          const key = `${id}::${year}::${m}`;
          const rec = monthlyCounts[key];
          const draft = draftCounts[key];
          const mIn = draft?.stock_in !== undefined ? draft.stock_in : (rec?.stock_in ?? 0);
          const mSold = getSold(itemKey, sizeKey, year, m);
          const computed = mBeg + mIn - mSold;
          const hasDraftEnd = draft?.ending !== undefined;
          const hasStoredEnd = rec?.ending_override !== null && rec?.ending_override !== undefined;
          const mManual = hasDraftEnd || hasStoredEnd;
          const mEnd = hasDraftEnd ? draft!.ending! : hasStoredEnd ? rec!.ending_override! : computed;
          yearStockIn += mIn;
          yearSoldQty += mSold;
          yearSoldEntries.push(...getSoldEntries(itemKey, sizeKey, year, m));
          monthEndByM[m] = mEnd;
          if (m === selectedPhysicalMonth) {
            begCount = mBeg;
            stockIn = mIn;
            soldQty = mSold;
            endingCount = mEnd;
            isManualEnding = mManual;
          }
          runningEnd = mEnd;
        }
        const yearEndingCount = runningEnd;

        const daySoldQty = sizeKey
          ? soldQtyByCatalogMonth.exactDayMap.get(`${itemKey}::${sizeKey}`) || 0
          : soldQtyByCatalogMonth.exactDayMap.get(`${itemKey}::`) ||
            soldQtyByCatalogMonth.itemOnlyDayMap.get(itemKey) ||
            0;
        const daySoldEntries = sizeKey
          ? soldQtyByCatalogMonth.exactDayEntriesMap.get(`${itemKey}::${sizeKey}`) || []
          : soldQtyByCatalogMonth.exactDayEntriesMap.get(`${itemKey}::`) ||
            soldQtyByCatalogMonth.itemOnlyDayEntriesMap.get(itemKey) ||
            [];
        const afterDaySold = sizeKey
          ? soldQtyByCatalogMonth.exactAfterDayInMonthMap.get(`${itemKey}::${sizeKey}`) || 0
          : soldQtyByCatalogMonth.exactAfterDayInMonthMap.get(`${itemKey}::`) ||
            soldQtyByCatalogMonth.itemOnlyAfterDayInMonthMap.get(itemKey) ||
            0;
        const dayMonthEnd =
          soldQtyByCatalogMonth.selDayYear === year &&
          soldQtyByCatalogMonth.selDayMonth >= 0 &&
          soldQtyByCatalogMonth.selDayMonth <= 11
            ? monthEndByM[soldQtyByCatalogMonth.selDayMonth] ?? yearEndingCount
            : yearEndingCount;
        const dayEndingCount = dayMonthEnd + afterDaySold;
        const dayBegCount = dayEndingCount + daySoldQty;
        const dayStockIn = stockIns
          .filter((si) => String(si.catalog_id) === id && String(si.stock_date || '').slice(0, 10) === selectedDay)
          .reduce((sum, si) => sum + (Number(si.quantity) || 0), 0);

        const activeRec = monthlyCounts[`${id}::${year}::${selectedPhysicalMonth}`];
        const activeDraft = draftCounts[`${id}::${year}::${selectedPhysicalMonth}`];
        const stockInDate =
          physicalPeriodMode === 'day'
            ? dayStockIn > 0
              ? selectedDay
              : null
            : activeRec?.stock_in_date || null;
        const endCountDate =
          physicalPeriodMode === 'month'
            ? activeDraft?.end_count_date || activeRec?.end_count_date || null
            : null;
        const endCountBy =
          physicalPeriodMode === 'month' ? activeRec?.end_count_by || null : null;
        const endCountByRole =
          physicalPeriodMode === 'month' ? activeRec?.end_count_by_role || null : null;

        const activeBegCount =
          physicalPeriodMode === 'year'
            ? yearBegCount
            : physicalPeriodMode === 'day'
            ? dayBegCount
            : begCount;
        const activeStockIn =
          physicalPeriodMode === 'year'
            ? yearStockIn
            : physicalPeriodMode === 'day'
            ? dayStockIn
            : stockIn;
        const activeSoldQty =
          physicalPeriodMode === 'year'
            ? yearSoldQty
            : physicalPeriodMode === 'day'
            ? daySoldQty
            : isZeroStockPeriod(year, selectedPhysicalMonth)
            ? 0
            : soldQty;
        const activeSoldEntries =
          physicalPeriodMode === 'year'
            ? yearSoldEntries
            : physicalPeriodMode === 'day'
            ? daySoldEntries
            : isZeroStockPeriod(year, selectedPhysicalMonth)
            ? []
            : getSoldEntries(itemKey, sizeKey, year, selectedPhysicalMonth);
        const activeEndingCount =
          physicalPeriodMode === 'year'
            ? yearEndingCount
            : physicalPeriodMode === 'day'
            ? dayEndingCount
            : endingCount;

        const unitCost =
          year === 2025 && Number(c.cost_price_2025) > 0
            ? Number(c.cost_price_2025)
            : Number(c.cost_price) || 0;
        const unitSelling =
          year === 2025 && Number(c.selling_price_2025) > 0
            ? Number(c.selling_price_2025)
            : Number(c.selling_price) || 0;
        return {
          id,
          item_name: itemName,
          description: String(c.description || '').trim(),
          size,
          category: String(c.category || 'Merchandise').trim(),
          begCount: activeBegCount,
          stockIn: activeStockIn,
          stockInDate,
          soldQty: activeSoldQty,
          soldEntries: activeSoldEntries,
          endingCount: activeEndingCount,
          endCountDate,
          endCountBy,
          endCountByRole,
          isManualEnding: physicalPeriodMode === 'month' ? isManualEnding : false,
          unitCost,
          unitSelling,
          totalCostValue: Math.round(activeEndingCount * unitCost * 100) / 100,
          totalRetailValue: Math.round(activeEndingCount * unitSelling * 100) / 100,
        };
      })
      .sort((a, b) => {
        const nameCmp = a.item_name.localeCompare(b.item_name, undefined, { sensitivity: 'base' });
        if (nameCmp !== 0) return nameCmp;
        const descCmp = a.description.localeCompare(b.description, undefined, { sensitivity: 'base' });
        if (descCmp !== 0) return descCmp;
        return compareMerchandiseSizes(a.size, b.size);
      });
  }, [catalogItems, soldQtyByCatalogMonth, monthlyCounts, draftCounts, stockIns, year, selectedPhysicalMonth, physicalPeriodMode, selectedDay]);

  const physicalRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allPhysicalRows;
    return allPhysicalRows.filter(
      (row) =>
        row.item_name.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.size.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
    );
  }, [allPhysicalRows, search]);

  const savedMonthsSet = useMemo(() => {
    const set = new Set<number>();
    for (const [k, v] of Object.entries(monthlyCounts)) {
      if (!v.is_closed) continue;
      const parts = k.split('::');
      if (Number(parts[1]) === year) {
        set.add(Number(parts[2]));
      }
    }
    return set;
  }, [monthlyCounts, year]);

  // Unit quantities (Sold by Day / Month / Year + Units Left) per Balance Sheet Merchandise Inventory line
  const monthlyUnitMetrics = useMemo(() => {
    const soldByLineMonth: Record<string, number[]> = {};
    const soldByLineYear: Record<string, number> = {};
    const leftByLine: Record<string, number> = {};
    const leftByLineMonth: Record<string, number[]> = {};
    const leftByLineDay: Record<string, number> = {};
    const salesByDayMap = new Map<string, number>();
    const soldAfterDayInMonthMap: Record<string, number> = {};
    const daySalesByLine: Record<
      string,
      {
        soldQty: number;
        totalSelling: number;
        entries: {
          date: string;
          or_no: string;
          payor_name: string;
          item: string;
          qty: number;
          unitSelling: number;
          totalSelling: number;
          collection: CollectionItem;
        }[];
      }
    > = {};

    for (const line of lines) {
      soldByLineMonth[line.title] = Array(12).fill(0);
      soldByLineYear[line.title] = 0;
      leftByLine[line.title] = 0;
      leftByLineMonth[line.title] = Array(12).fill(0);
      leftByLineDay[line.title] = 0;
      soldAfterDayInMonthMap[line.title] = 0;
      daySalesByLine[line.title] = { soldQty: 0, totalSelling: 0, entries: [] };
    }

    // Roll forward monthly physical counts (Beg + StockIn - Sold / ending_override) per InventoryLine
    const isZeroStockPeriod = (y: number, m: number) => y < 2026 || (y === 2026 && m <= 9);
    const getCatalogItemSold = (itemKey: string, sizeKey: string, y: number, m: number) =>
      sizeKey
        ? soldQtyByCatalogMonth.exactMap.get(`${itemKey}::${sizeKey}::${y}::${m}`) || 0
        : soldQtyByCatalogMonth.exactMap.get(`${itemKey}::::${y}::${m}`) ||
          soldQtyByCatalogMonth.itemOnlyMap.get(`${itemKey}::${y}::${m}`) ||
          0;

    for (const c of catalogItems) {
      if (String((c as any).category || '').toLowerCase().includes('service')) continue;
      const itemName = String((c as any).item_name || '').trim();
      const description = String((c as any).description || '').trim();
      const size = String((c as any).size || '').trim();
      const id = (c as any).id != null ? String((c as any).id) : `${itemName}-${size}`;
      const matchedLine = lines.find((line) => doesCollectionItemMatchLine(line.title, itemName, description));
      if (!matchedLine) continue;

      const itemKey = itemName.toLowerCase();
      const sizeKey = size.toLowerCase();
      let runningEnd = 0;
      for (let m = 0; m < 12; m++) {
        if (isZeroStockPeriod(year - 1, m)) {
          runningEnd = 0;
          continue;
        }
        const rec = monthlyCounts[`${id}::${year - 1}::${m}`];
        const stockIn = rec?.stock_in ?? 0;
        const sold = getCatalogItemSold(itemKey, sizeKey, year - 1, m);
        const computed = runningEnd + stockIn - sold;
        runningEnd = rec?.ending_override !== null && rec?.ending_override !== undefined ? rec.ending_override : computed;
      }

      for (let m = 0; m < 12; m++) {
        if (isZeroStockPeriod(year, m)) {
          runningEnd = 0;
          continue;
        }
        const key = `${id}::${year}::${m}`;
        const rec = monthlyCounts[key];
        const draft = draftCounts[key];
        const mIn = draft?.stock_in !== undefined ? draft.stock_in : (rec?.stock_in ?? 0);
        const mSold = getCatalogItemSold(itemKey, sizeKey, year, m);
        const computed = runningEnd + mIn - mSold;
        const hasDraftEnd = draft?.ending !== undefined;
        const hasStoredEnd = rec?.ending_override !== null && rec?.ending_override !== undefined;
        const mEnd = hasDraftEnd ? draft!.ending! : hasStoredEnd ? rec!.ending_override! : computed;
        leftByLineMonth[matchedLine.title][m] += mEnd;
        runningEnd = mEnd;
      }
    }

    for (const pRow of allPhysicalRows) {
      for (const line of lines) {
        if (doesCollectionItemMatchLine(line.title, pRow.item_name, pRow.description)) {
          leftByLine[line.title] = (leftByLine[line.title] || 0) + (Number(pRow.endingCount) || 0);
          break;
        }
      }
    }

    const selDayObj = selectedDay ? new Date(`${selectedDay}T00:00:00`) : null;
    const selDayYear = selDayObj && !isNaN(selDayObj.getTime()) ? selDayObj.getFullYear() : year;
    const selDayMonth = selDayObj && !isNaN(selDayObj.getTime()) ? selDayObj.getMonth() : new Date().getMonth();

    for (const col of collections) {
      if ((col.status || '').toLowerCase() === 'cancelled') continue;
      if (col.tab !== 'sales_services' && col.tab !== 'sales') continue;
      const parsed = parseDate
        ? parseDate(col.date)
        : (() => {
            const d = new Date(col.date);
            return isNaN(d.getTime())
              ? { year: null, month: null, dateKey: null }
              : { year: String(d.getFullYear()), month: d.getMonth(), dateKey: d.toISOString().slice(0, 10) };
          })();
      const colYear = parsed.year ? Number(parsed.year) : null;
      const colMonth = parsed.month;
      const colDateKey = parsed.dateKey || (col.date ? String(col.date).slice(0, 10) : '');
      const items = Array.isArray(col.items) ? col.items : [];

      for (const it of items) {
        if (it.item_type === 'service') continue;
        const qty = parseFloat(String(it.quantity)) || 0;
        if (qty <= 0) continue;

        const matchedLine = lines.find((line) =>
          doesCollectionItemMatchLine(line.title, it.item, it.description)
        );
        if (!matchedLine) continue;

        if (colYear === year && colMonth !== null && colMonth !== undefined && colMonth >= 0 && colMonth <= 11) {
          soldByLineMonth[matchedLine.title][colMonth] += qty;
          soldByLineYear[matchedLine.title] += qty;
          if (colDateKey) {
            salesByDayMap.set(colDateKey, (salesByDayMap.get(colDateKey) || 0) + qty);
          }
        }

        if (selectedDay && colYear === selDayYear && colMonth === selDayMonth && colDateKey > selectedDay) {
          soldAfterDayInMonthMap[matchedLine.title] = (soldAfterDayInMonthMap[matchedLine.title] || 0) + qty;
        }

        if (selectedDay && colDateKey === selectedDay) {
          const unitSelling = parseFloat(String(it.selling_price ?? (it as any).unit_price ?? 0)) || 0;
          const totalSelling = Math.round(qty * unitSelling * 100) / 100;
          daySalesByLine[matchedLine.title].soldQty += qty;
          daySalesByLine[matchedLine.title].totalSelling += totalSelling;
          daySalesByLine[matchedLine.title].entries.push({
            date: colDateKey,
            or_no: col.or_no ? `OR #${String(col.or_no).replace(/^INV#\s*/i, '')}` : 'OR',
            payor_name: col.payor_name || 'Customer',
            item: `${it.item || ''}${it.size ? ` (${it.size})` : ''}`.trim(),
            qty,
            unitSelling,
            totalSelling,
            collection: col,
          });
        }
      }
    }

    for (const line of lines) {
      const monthEndForDay =
        selDayYear === year && selDayMonth >= 0 && selDayMonth <= 11
          ? leftByLineMonth[line.title]?.[selDayMonth] ?? leftByLine[line.title]
          : leftByLine[line.title];
      leftByLineDay[line.title] = monthEndForDay + (soldAfterDayInMonthMap[line.title] || 0);
    }

    const recordedSalesDays = Array.from(salesByDayMap.entries())
      .map(([dateKey, qty]) => ({ dateKey, qty }))
      .sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.dateKey > b.dateKey ? -1 : 0));

    return {
      soldByLineMonth,
      soldByLineYear,
      leftByLine,
      leftByLineMonth,
      leftByLineDay,
      daySalesByLine,
      recordedSalesDays,
    };
  }, [
    lines,
    catalogItems,
    monthlyCounts,
    draftCounts,
    soldQtyByCatalogMonth,
    allPhysicalRows,
    collections,
    parseDate,
    year,
    selectedDay,
    doesCollectionItemMatchLine,
  ]);

  const shiftSelectedDay = (deltaDays: number) => {
    const base = selectedDay ? new Date(`${selectedDay}T00:00:00`) : new Date();
    if (isNaN(base.getTime())) return;
    base.setDate(base.getDate() + deltaDays);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, '0');
    const d = String(base.getDate()).padStart(2, '0');
    setSelectedDay(`${y}-${m}-${d}`);
  };

  const isPreStartMonth = year < 2026 || (year === 2026 && selectedPhysicalMonth <= 9);

  useEffect(() => {
    if (!restoreContext || loading || allPhysicalRows.length === 0) return;
    setViewMode('physical');
    if (restoreContext.year !== year) setYear(restoreContext.year);
    if (restoreContext.month !== selectedPhysicalMonth) setSelectedPhysicalMonth(restoreContext.month);
    const match = allPhysicalRows.find(
      (r) =>
        r.item_name.toLowerCase() === restoreContext.item_name.toLowerCase() &&
        r.size.toLowerCase() === restoreContext.size.toLowerCase()
    );
    if (match) {
      setSoldDetailRow({
        item_name: match.item_name,
        size: match.size,
        soldQty: match.soldQty,
        entries: match.soldEntries,
      });
    }
    onRestored?.();
  }, [restoreContext, loading, allPhysicalRows, year, selectedPhysicalMonth, onRestored]);
  const isMonthSaved = savedMonthsSet.has(selectedPhysicalMonth);
  const hasUnsavedPhysicalEdits = useMemo(
    () => Object.keys(draftCounts).some((k) => k.endsWith(`::${year}::${selectedPhysicalMonth}`)),
    [draftCounts, year, selectedPhysicalMonth]
  );

  const handleDraftChange = (id: string, field: 'stock_in' | 'ending', rawVal: string) => {
    const key = `${id}::${year}::${selectedPhysicalMonth}`;
    const todayStr = new Date().toISOString().slice(0, 10);
    if (rawVal === '') {
      setDraftCounts((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          [field]: 0,
          ...(field === 'ending' ? { end_count_date: todayStr } : {}),
        },
      }));
      return;
    }
    const parsed = Math.max(0, parseInt(rawVal, 10) || 0);
    setDraftCounts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: parsed,
        ...(field === 'ending' ? { end_count_date: todayStr } : {}),
      },
    }));
  };

  const handleSaveMonthSnapshot = useCallback(async () => {
    try {
      setSavingMonth(true);
      setError(null);
      const todayStr = new Date().toISOString().slice(0, 10);
      const items = allPhysicalRows.map((r) => {
        const draft = draftCounts[`${r.id}::${year}::${selectedPhysicalMonth}`];
        const endCountEdited = Boolean(draft?.end_count_date);
        return {
          catalog_id: r.id,
          stock_in: r.stockIn,
          stock_in_date: r.stockInDate || null,
          ending_count: r.endingCount,
          end_count_date: endCountEdited ? draft?.end_count_date || todayStr : r.endCountDate || null,
          end_count_edited: endCountEdited,
        };
      });
      const res = await api.post('/collections/catalog/monthly-counts/save', {
        year,
        month: selectedPhysicalMonth,
        items,
      });
      const savedList = res.data?.data || [];
      setMonthlyCounts((prev) => {
        const next = { ...prev };
        for (const row of savedList) {
          next[`${row.catalog_id}::${row.year}::${row.month}`] = {
            stock_in: Number(row.stock_in) || 0,
            stock_in_date: row.stock_in_date ? String(row.stock_in_date).slice(0, 10) : null,
            ending_override: Number(row.ending_override) || 0,
            end_count_date: row.end_count_date ? String(row.end_count_date).slice(0, 10) : null,
            end_count_by: row.end_count_by || null,
            end_count_by_role: row.end_count_by_role || null,
            is_closed: true,
          };
        }
        return next;
      });
      setDraftCounts((prev) => {
        const next = { ...prev };
        const suffix = `::${year}::${selectedPhysicalMonth}`;
        for (const k of Object.keys(next)) {
          if (k.endsWith(suffix)) delete next[k];
        }
        return next;
      });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Failed to save month physical count.');
    } finally {
      setSavingMonth(false);
    }
  }, [allPhysicalRows, year, selectedPhysicalMonth]);

  const handleUnlockMonthSnapshot = useCallback(async () => {
    try {
      setSavingMonth(true);
      setError(null);
      await api.post('/collections/catalog/monthly-counts/save', {
        year,
        month: selectedPhysicalMonth,
        unlock: true,
      });
      setMonthlyCounts((prev) => {
        const next = { ...prev };
        const suffix = `::${year}::${selectedPhysicalMonth}`;
        for (const k of Object.keys(next)) {
          if (k.endsWith(suffix)) {
            next[k] = { ...next[k], is_closed: false };
          }
        }
        return next;
      });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Failed to unlock month.');
    } finally {
      setSavingMonth(false);
    }
  }, [year, selectedPhysicalMonth]);

  const physicalTotals = useMemo(() => {
    return physicalRows.reduce(
      (acc, r) => {
        acc.beg += r.begCount;
        acc.stockIn += r.stockIn;
        acc.sold += r.soldQty;
        acc.ending += r.endingCount;
        acc.costValue += r.totalCostValue;
        acc.retailValue += r.totalRetailValue;
        return acc;
      },
      { beg: 0, stockIn: 0, sold: 0, ending: 0, costValue: 0, retailValue: 0 }
    );
  }, [physicalRows]);

  const physicalTotalPages = Math.max(1, Math.ceil(physicalRows.length / physicalPageSize));
  const safePhysicalPage = Math.min(physicalPage, physicalTotalPages);
  const physicalStartIdx = (safePhysicalPage - 1) * physicalPageSize;
  const physicalEndIdx = physicalStartIdx + physicalPageSize;
  const paginatedPhysicalRows = isPhysicalExpandedAll
    ? physicalRows
    : physicalRows.slice(physicalStartIdx, physicalEndIdx);

  return (
    <div className="space-y-4">
      {/* KPI Overview Cards */}
      {viewMode === 'physical' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Ending Physical Count (
                {physicalPeriodMode === 'year'
                  ? `Full Year ${year}`
                  : physicalPeriodMode === 'day'
                  ? selectedDay
                  : `${MONTHS_SHORT[selectedPhysicalMonth]} ${year}`}
                )
              </span>
              <div className="text-xl sm:text-2xl font-headline font-black text-emerald-700 dark:text-emerald-400 font-mono">
                {physicalTotals.ending.toLocaleString()} units
              </div>
              <p className="text-[10px] text-neutral-500">
                Beg: {physicalTotals.beg.toLocaleString()} • +In: {physicalTotals.stockIn.toLocaleString()} • -Sold: {physicalTotals.sold.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-2xl">
              <Boxes className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Total Inventory Value (Cost)
              </span>
              <div className="text-xl sm:text-2xl font-headline font-black text-neutral-900 dark:text-white font-mono">
                {fmt(physicalTotals.costValue)}
              </div>
              <p className="text-[10px] text-neutral-500">
                Across {physicalRows.length} catalog merchandise items
              </p>
            </div>
            <div className="p-3 bg-primary/10 text-primary dark:text-secondary rounded-2xl">
              <Package className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Total Retail Value
              </span>
              <div className="text-xl sm:text-2xl font-headline font-black text-sky-700 dark:text-sky-400 font-mono">
                {fmt(physicalTotals.retailValue)}
              </div>
              <p className="text-[10px] text-neutral-500">
                Est. Margin: {physicalTotals.retailValue - physicalTotals.costValue >= 0 ? '+' : ''}
                {fmt(physicalTotals.retailValue - physicalTotals.costValue)}
              </p>
            </div>
            <div className="p-3 bg-sky-500/10 text-sky-700 dark:text-sky-400 rounded-2xl">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Total Ending Inventory ({year})
              </span>
              <div className="text-xl sm:text-2xl font-headline font-black text-emerald-700 dark:text-emerald-400 font-mono">
                {fmt(totalEnding)}
              </div>
              <p className="text-[10px] text-neutral-500 font-mono">
                Units Left:{' '}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {filteredLines
                    .reduce((s, l) => {
                      const u =
                        monthlyPeriodMode === 'day'
                          ? monthlyUnitMetrics.leftByLineDay[l.title] || 0
                          : monthlyPeriodMode === 'month' && selectedMonth !== null
                          ? monthlyUnitMetrics.leftByLineMonth[l.title]?.[selectedMonth] || 0
                          : monthlyUnitMetrics.leftByLine[l.title] || 0;
                      return s + u;
                    }, 0)
                    .toLocaleString()}{' '}
                  pcs
                </strong>
              </p>
            </div>
            <div className="p-3 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-2xl">
              <Package className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                {monthlyPeriodMode === 'day'
                  ? `Units Sold (${selectedDay})`
                  : monthlyPeriodMode === 'month' && selectedMonth !== null
                  ? `Units Sold (${MONTHS_SHORT[selectedMonth]} ${year})`
                  : `Units Sold (Full Year ${year})`}
              </span>
              <div className="text-xl sm:text-2xl font-headline font-black text-sky-700 dark:text-sky-400 font-mono">
                {(monthlyPeriodMode === 'day'
                  ? filteredLines.reduce((s, l) => s + (monthlyUnitMetrics.daySalesByLine[l.title]?.soldQty || 0), 0)
                  : monthlyPeriodMode === 'month' && selectedMonth !== null
                  ? filteredLines.reduce(
                      (s, l) => s + (monthlyUnitMetrics.soldByLineMonth[l.title]?.[selectedMonth] || 0),
                      0
                    )
                  : filteredLines.reduce((s, l) => s + (monthlyUnitMetrics.soldByLineYear[l.title] || 0), 0)
                ).toLocaleString()}{' '}
                pcs
              </div>
              <p className="text-[10px] text-neutral-500">
                {filteredLines.length} lines • {totalTxCount} linked records
              </p>
            </div>
            <div className="p-3 bg-sky-500/10 text-sky-700 dark:text-sky-400 rounded-2xl">
              <Layers className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Prior Year Inventory ({year - 1})
              </span>
              <div className="text-xl sm:text-2xl font-headline font-black text-sky-700 dark:text-sky-400 font-mono">
                {fmt(totalPrevEnding)}
              </div>
              <p className="text-[10px] text-neutral-500">
                YoY Change: {totalEnding - totalPrevEnding >= 0 ? '+' : ''}{fmt(totalEnding - totalPrevEnding)}
              </p>
            </div>
            <div className="p-3 bg-sky-500/10 text-sky-700 dark:text-sky-400 rounded-2xl">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="p-4 rounded-3xl bg-surface-container-lowest dark:bg-surface-container-low border border-outline-variant/60 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="inline-flex items-center p-1 rounded-2xl bg-neutral-100 dark:bg-neutral-800/70 border border-outline-variant/50 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('physical')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'physical'
                  ? 'bg-[#064e3b] text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-on-surface dark:hover:text-white'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Physical Count &amp; Value</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'monthly'
                  ? 'bg-[#064e3b] text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-on-surface dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Balance Sheet Monthly</span>
            </button>
          </div>

          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPhysicalPage(1);
              }}
              placeholder="Search merchandise inventory item..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low dark:bg-surface-container text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
          <AnimatedSelect
            value={String(year)}
            onChange={(val) => setYear(Number(val))}
            className="min-w-[115px]"
            options={[2025, 2026, 2027].map((y) => ({ value: String(y), label: `Year ${y}` }))}
          />
          <button
            type="button"
            onClick={loadInventorySummary}
            className="p-2 rounded-xl border border-outline-variant/60 hover:bg-neutral/5 text-neutral-600 dark:text-neutral-300 cursor-pointer"
            title="Refresh inventory summary"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link
            href={`/dashboard/reports?tab=financial_statement&year=${year}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Balance Sheet (Inventories)</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Monthly Cost Breakdown Table / Physical Count Table */}
      {loading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      ) : viewMode === 'physical' ? (
        <div className="rounded-3xl border border-outline-variant/60 bg-white dark:bg-surface-container-low shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-outline-variant/50 bg-neutral-50/70 dark:bg-surface-container space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-headline text-xs font-black uppercase tracking-wider text-on-surface dark:text-white">
                    {physicalPeriodMode === 'year'
                      ? `Full Year Physical Count & Valuation — ${year}`
                      : physicalPeriodMode === 'day'
                      ? `Daily Physical Count & Valuation — ${selectedDay}`
                      : `Monthly Physical Count & Valuation — ${MONTHS_FULL[selectedPhysicalMonth]} ${year}`}
                  </h4>
                  {physicalPeriodMode === 'month' && isMonthSaved ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                      <Lock className="w-3 h-3" />
                      <span>Saved</span>
                    </span>
                  ) : physicalPeriodMode === 'month' && hasUnsavedPhysicalEdits ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Unsaved edits
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-neutral-500">
                  {physicalPeriodMode === 'year'
                    ? `Full year summary of Beginning, + Stock In, - Sold, and Ending units for ${year}.`
                    : physicalPeriodMode === 'day'
                    ? `Daily snapshot showing units sold on ${selectedDay} and remaining End Count.`
                    : `Edit + Stock In or End Count directly, then click Save ${MONTHS_SHORT[selectedPhysicalMonth]} ${year} to lock that month's total and carry it forward.`}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-bold">
                  {physicalRows.length} {physicalRows.length === 1 ? 'item' : 'items'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStockInError(null);
                    setStockInSuccess(null);
                    setStockInForm({
                      catalog_id: allPhysicalRows[0]?.id || '',
                      stock_date: new Date().toISOString().slice(0, 10),
                      quantity: '',
                      remarks: '',
                    });
                    setIsStockInModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Stock In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStockInHistorySearch('');
                    setIsStockInHistoryOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-xs font-bold text-on-surface dark:text-white transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Stock-In History</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-700 text-[10px] font-mono font-bold text-neutral-600 dark:text-neutral-200">
                    {stockIns.length}
                  </span>
                </button>
                {physicalPeriodMode !== 'month' ? null : isPreStartMonth ? (
                  <span className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-[11px] font-bold text-neutral-500">
                    Starts Nov 2026
                  </span>
                ) : isMonthSaved ? (
                  <button
                    type="button"
                    disabled={savingMonth}
                    onClick={handleUnlockMonthSnapshot}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-xs font-bold text-on-surface dark:text-white cursor-pointer disabled:opacity-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Edit {MONTHS_SHORT[selectedPhysicalMonth]}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingMonth || allPhysicalRows.length === 0}
                    onClick={handleSaveMonthSnapshot}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingMonth ? 'Saving...' : `Save ${MONTHS_SHORT[selectedPhysicalMonth]} ${year}`}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Period Mode Selector: Full Year | By Month | By Day */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mr-1">
                Period:
              </span>
              <button
                type="button"
                onClick={() => setPhysicalPeriodMode('year')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  physicalPeriodMode === 'year'
                    ? 'bg-[#064e3b] text-white shadow-xs'
                    : 'bg-white dark:bg-neutral-800/70 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                Full Year ({year})
              </button>
              <button
                type="button"
                onClick={() => setPhysicalPeriodMode('month')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  physicalPeriodMode === 'month'
                    ? 'bg-[#064e3b] text-white shadow-xs'
                    : 'bg-white dark:bg-neutral-800/70 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                By Month
              </button>
              <button
                type="button"
                onClick={() => setPhysicalPeriodMode('day')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  physicalPeriodMode === 'day'
                    ? 'bg-[#064e3b] text-white shadow-xs'
                    : 'bg-white dark:bg-neutral-800/70 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                <Calendar className="w-3 h-3" />
                <span>By Day</span>
              </button>

              {physicalPeriodMode === 'day' && (
                <div className="flex flex-wrap items-center gap-1.5 ml-1 pl-2 border-l border-outline-variant/50">
                  <button
                    type="button"
                    onClick={() => shiftSelectedDay(-1)}
                    className="p-1 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    title="Previous day"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="date"
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(e.target.value)}
                    className="px-2 py-0.5 rounded-xl border border-emerald-500/50 bg-white dark:bg-neutral-900 text-[11px] font-mono font-bold text-on-surface dark:text-white outline-none focus:border-emerald-500"
                    title="Click to pick a day"
                  />
                  <button
                    type="button"
                    onClick={() => shiftSelectedDay(1)}
                    className="p-1 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    title="Next day"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDay(new Date().toISOString().slice(0, 10))}
                    className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-bold hover:bg-emerald-500/20 cursor-pointer"
                  >
                    Today
                  </button>
                </div>
              )}
            </div>

            {physicalPeriodMode === 'month' && (
              <div className="flex flex-wrap items-center gap-1">
                {MONTHS_SHORT.map((m, mIdx) => {
                  const isActive = selectedPhysicalMonth === mIdx;
                  const isSavedPill = savedMonthsSet.has(mIdx);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedPhysicalMonth(mIdx)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#064e3b] text-white shadow-xs'
                          : isSavedPill
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-800/60 hover:bg-emerald-100/70'
                          : 'bg-white dark:bg-neutral-800/70 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                      }`}
                    >
                      <span>{m}</span>
                      {isSavedPill && (
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-300' : 'bg-emerald-500'}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {physicalPeriodMode === 'day' && monthlyUnitMetrics.recordedSalesDays.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pt-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 shrink-0 mr-1">
                  Sales Days ({year}):
                </span>
                {monthlyUnitMetrics.recordedSalesDays.slice(0, 20).map((dItem) => {
                  const isActive = selectedDay === dItem.dateKey;
                  const dObj = new Date(`${dItem.dateKey}T00:00:00`);
                  const label = isNaN(dObj.getTime())
                    ? dItem.dateKey
                    : dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                  return (
                    <button
                      key={dItem.dateKey}
                      type="button"
                      onClick={() => setSelectedDay(dItem.dateKey)}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#064e3b] text-white shadow-xs'
                          : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-outline-variant/50'
                      }`}
                    >
                      <span>{label}</span>
                      <span className={`text-[10px] font-mono ${isActive ? 'text-emerald-200' : 'text-sky-600 dark:text-sky-400'}`}>
                        ({dItem.qty})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                <tr>
                  <th className="p-3 min-w-[210px] border-r border-outline-variant/40">Merchandise Item</th>
                  <th className="p-3 text-center whitespace-nowrap border-r border-outline-variant/40">Size</th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Beg Count</th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">+ Stock In</th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">
                    - Sold (
                    {physicalPeriodMode === 'year'
                      ? `${year}`
                      : physicalPeriodMode === 'day'
                      ? selectedDay
                      : MONTHS_SHORT[selectedPhysicalMonth]}
                    )
                  </th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300">
                    End Count
                  </th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Unit Cost (₱)</th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300">
                    End Cost Value (₱)
                  </th>
                  <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Unit Selling (₱)</th>
                  <th className="p-3 text-right whitespace-nowrap">End Retail Value (₱)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/35">
                {physicalRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-neutral-500 italic">
                      No merchandise catalog items found matching &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  paginatedPhysicalRows.map((row) => (
                      <tr key={row.id} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/15 transition-colors">
                        <td className="p-3 border-r border-outline-variant/40">
                          <div className="font-bold text-on-surface dark:text-white">{row.item_name}</div>
                          {row.description && (
                            <div className="text-[10px] text-neutral-500 truncate max-w-[240px]">{row.description}</div>
                          )}
                        </td>
                        <td className="p-3 text-center whitespace-nowrap border-r border-outline-variant/40">
                          {row.size ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                              {row.size}
                            </span>
                          ) : (
                            <span className="text-neutral-400">—</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-neutral-600 dark:text-neutral-300">
                          {row.begCount.toLocaleString()}
                        </td>
                        <td className="p-2.5 text-right font-mono whitespace-nowrap border-r border-outline-variant/40">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setStockInError(null);
                                setStockInForm({
                                  catalog_id: row.id,
                                  stock_date:
                                    physicalPeriodMode === 'day'
                                      ? selectedDay
                                      : new Date().toISOString().slice(0, 10),
                                  quantity: '',
                                  remarks: '',
                                });
                                setIsStockInModalOpen(true);
                              }}
                              title="Record Stock In for this item"
                              className="p-1 rounded-md text-neutral-400 hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <div className="text-right">
                              <div className="text-neutral-700 dark:text-neutral-200 font-semibold">
                                {row.stockIn === 0 ? '0' : `+${row.stockIn.toLocaleString()}`}
                              </div>
                              {row.stockInDate && (
                                <div className="text-[9.5px] text-neutral-400 leading-tight">
                                  {row.stockInDate}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-400 font-semibold">
                          {row.soldQty === 0 ? (
                            '—'
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setSoldDetailRow({
                                  item_name: row.item_name,
                                  size: row.size,
                                  soldQty: row.soldQty,
                                  entries: row.soldEntries,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-bold underline decoration-sky-400/60 underline-offset-2 cursor-pointer transition-colors"
                              title={`Click to view ${MONTHS_FULL[selectedPhysicalMonth]} ${year} collection receipts for this item`}
                            >
                              {row.soldQty.toLocaleString()}
                            </button>
                          )}
                        </td>
                        <td
                          className={`p-2 text-right font-mono font-black whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/35 dark:bg-emerald-950/15 ${
                            row.endingCount > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : row.endingCount < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-neutral-400'
                          }`}
                        >
                          {physicalPeriodMode !== 'month' || isMonthSaved || isPreStartMonth ? (
                            <div className="px-2">
                              <div>{row.endingCount.toLocaleString()}</div>
                              {(row.endCountDate || row.endCountBy) && (
                                <div className="text-[9.5px] font-normal text-neutral-400 leading-tight mt-0.5">
                                  {row.endCountDate || ''}
                                  {row.endCountBy && (
                                    <span className="ml-1 font-semibold text-neutral-500 dark:text-neutral-300">
                                      · {row.endCountBy}
                                      {row.endCountByRole ? ` (${row.endCountByRole})` : ''}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div>
                              <input
                                type="number"
                                min={0}
                                value={row.endingCount}
                                onChange={(e) => handleDraftChange(row.id, 'ending', e.target.value)}
                                className="w-20 px-2 py-1 text-right text-xs font-mono font-black rounded-lg border border-emerald-500/40 bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 focus:border-emerald-500 outline-none"
                              />
                              {(row.endCountDate || row.endCountBy) && (
                                <div className="text-[9.5px] font-normal text-neutral-400 leading-tight mt-0.5">
                                  {row.endCountDate || ''}
                                  {row.endCountBy && (
                                    <span className="ml-1 font-semibold text-neutral-500 dark:text-neutral-300">
                                      · {row.endCountBy}
                                      {row.endCountByRole ? ` (${row.endCountByRole})` : ''}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-neutral-600 dark:text-neutral-300">
                          {row.unitCost === 0 ? '—' : fmt(row.unitCost)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/35 dark:bg-emerald-950/15 text-emerald-700 dark:text-emerald-400">
                          {fmt(row.totalCostValue)}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-neutral-600 dark:text-neutral-300">
                          {row.unitSelling === 0 ? '—' : fmt(row.unitSelling)}
                        </td>
                        <td className="p-3 text-right font-mono font-semibold whitespace-nowrap text-sky-700 dark:text-sky-400">
                          {fmt(row.totalRetailValue)}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
              {physicalRows.length > 0 && (
                <tfoot className="bg-[#064e3b] text-white font-mono font-black text-xs border-t-2 border-emerald-800">
                  <tr>
                    <td colSpan={2} className="p-3 border-r border-emerald-700/60 font-headline uppercase tracking-wider">
                      Total ({MONTHS_SHORT[selectedPhysicalMonth]} {year})
                    </td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                      {physicalTotals.beg.toLocaleString()}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                      {physicalTotals.stockIn.toLocaleString()}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                      {physicalTotals.sold.toLocaleString()}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60 text-emerald-200">
                      {physicalTotals.ending.toLocaleString()}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">—</td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60 text-emerald-200">
                      {fmt(physicalTotals.costValue)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">—</td>
                    <td className="p-3 text-right whitespace-nowrap text-sky-200">
                      {fmt(physicalTotals.retailValue)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {physicalRows.length > 0 && (
            <div className="border-t border-outline-variant/60 px-4 py-3 bg-neutral-50/50 dark:bg-surface-container-low/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-neutral-600 dark:text-neutral-400">
                <span>
                  {isPhysicalExpandedAll ? (
                    <>
                      Displaying all{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {physicalRows.length}
                      </strong>{' '}
                      items
                    </>
                  ) : (
                    <>
                      Displaying{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {physicalStartIdx + 1}
                      </strong>{' '}
                      -{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {Math.min(physicalEndIdx, physicalRows.length)}
                      </strong>{' '}
                      of{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {physicalRows.length}
                      </strong>{' '}
                      items
                    </>
                  )}
                </span>

                {!isPhysicalExpandedAll && (
                  <div className="flex items-center gap-1.5 ml-0 sm:ml-2 pl-0 sm:pl-2 border-l-0 sm:border-l border-outline-variant/60">
                    <span className="text-neutral-500 text-[11px]">Rows:</span>
                    <AnimatedSelect
                      value={String(physicalPageSize)}
                      onChange={(val) => {
                        setPhysicalPageSize(Number(val));
                        setPhysicalPage(1);
                      }}
                      openUpwards
                      className="min-w-[82px]"
                      options={[15, 25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 justify-center">
                {isPhysicalExpandedAll ? (
                  <button
                    type="button"
                    onClick={() => setIsPhysicalExpandedAll(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    <Minimize2 className="w-3.5 h-3.5 text-primary dark:text-secondary" />
                    <span>Minimize Table</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={safePhysicalPage === 1}
                      onClick={() => setPhysicalPage((prev) => Math.max(1, prev - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-neutral-700 dark:text-neutral-300"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>

                    {getPaginationNumbers(safePhysicalPage, physicalTotalPages).map((p, idx) =>
                      p === '...' ? (
                        <span
                          key={`phys-ellipsis-${idx}`}
                          className="w-7 h-7 flex items-center justify-center text-xs text-neutral-400 font-bold select-none"
                        >
                          ...
                        </span>
                      ) : (
                        <button
                          key={`phys-page-${p}`}
                          type="button"
                          onClick={() => setPhysicalPage(Number(p))}
                          className={`w-7 h-7 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            safePhysicalPage === Number(p)
                              ? 'bg-primary dark:bg-secondary text-white dark:text-neutral-950 border-primary dark:border-secondary shadow-xs'
                              : 'border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      disabled={safePhysicalPage === physicalTotalPages}
                      onClick={() => setPhysicalPage((prev) => Math.min(physicalTotalPages, prev + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-neutral-700 dark:text-neutral-300"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {physicalRows.length > physicalPageSize && (
                      <button
                        type="button"
                        onClick={() => setIsPhysicalExpandedAll(true)}
                        className="ml-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/5 hover:bg-primary/10 dark:bg-secondary/10 dark:hover:bg-secondary/20 text-primary dark:text-secondary text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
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
      ) : (
        <div className="rounded-3xl border border-outline-variant/60 bg-white dark:bg-surface-container-low shadow-xs overflow-hidden">
          {/* Period Filter Bar: Full Year (YTD) | By Month | By Day */}
          <div className="px-4 py-3 border-b border-outline-variant/50 bg-neutral-50/70 dark:bg-surface-container flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mr-1">
                Period:
              </span>
              <button
                type="button"
                onClick={() => {
                  setMonthlyPeriodMode('year');
                  handleSelectMonth(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  monthlyPeriodMode === 'year' && selectedMonth === null
                    ? 'bg-[#064e3b] text-white shadow-xs'
                    : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                Full Year ({year})
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetM = selectedMonth !== null ? selectedMonth : new Date().getMonth();
                  setMonthlyPeriodMode('month');
                  handleSelectMonth(targetM);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  monthlyPeriodMode === 'month' && selectedMonth !== null
                    ? 'bg-[#064e3b] text-white shadow-xs'
                    : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                By Month
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(null);
                  setSelectedMonthItem(null);
                  setMonthlyPeriodMode('day');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  monthlyPeriodMode === 'day'
                    ? 'bg-[#064e3b] text-white shadow-xs'
                    : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border border-outline-variant/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>By Day</span>
              </button>

              {monthlyPeriodMode === 'day' && (
                <div className="flex flex-wrap items-center gap-1.5 ml-1 pl-2 border-l border-outline-variant/50">
                  <button
                    type="button"
                    onClick={() => shiftSelectedDay(-1)}
                    className="p-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    title="Previous day"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="date"
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(e.target.value)}
                    className="px-2.5 py-1 rounded-xl border border-emerald-500/50 bg-white dark:bg-neutral-900 text-xs font-mono font-bold text-on-surface dark:text-white outline-none focus:border-emerald-500"
                    title="Click to pick a day"
                  />
                  <button
                    type="button"
                    onClick={() => shiftSelectedDay(1)}
                    className="p-1.5 rounded-lg border border-outline-variant/60 bg-white dark:bg-neutral-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    title="Next day"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDay(new Date().toISOString().slice(0, 10))}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-bold hover:bg-emerald-500/20 cursor-pointer"
                  >
                    Today
                  </button>
                </div>
              )}
            </div>

            {monthlyPeriodMode === 'year' && selectedMonth === null && (
              <span className="text-[11px] text-neutral-500">
                Click any month header to inspect monthly units sold &amp; left, or switch to <strong>By Day</strong>
              </span>
            )}
          </div>

          {monthlyPeriodMode === 'day' && monthlyUnitMetrics.recordedSalesDays.length > 0 && (
            <div className="px-4 py-2 border-b border-outline-variant/40 bg-white/60 dark:bg-surface-container-low/60 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 shrink-0 mr-1">
                Sales Days ({year}):
              </span>
              {monthlyUnitMetrics.recordedSalesDays.slice(0, 20).map((dItem) => {
                const isActive = selectedDay === dItem.dateKey;
                const dObj = new Date(`${dItem.dateKey}T00:00:00`);
                const label = isNaN(dObj.getTime())
                  ? dItem.dateKey
                  : dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                return (
                  <button
                    key={dItem.dateKey}
                    type="button"
                    onClick={() => setSelectedDay(dItem.dateKey)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#064e3b] text-white shadow-xs'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-outline-variant/40'
                    }`}
                  >
                    <span>{label}</span>
                    <span className={`text-[10px] font-mono ${isActive ? 'text-emerald-200' : 'text-sky-600 dark:text-sky-400'}`}>
                      ({dItem.qty})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className={`overflow-x-auto custom-scrollbar transition-all duration-300 ease-in-out ${isFadingMonths ? 'opacity-25 scale-[0.995]' : 'opacity-100 scale-100'}`}>
            {monthlyPeriodMode === 'day' ? (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                  <tr>
                    <th className="p-3 min-w-[230px] border-r border-outline-variant/40">Merchandise Inventory</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-300">
                      Sold ({selectedDay})
                    </th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">
                      Sales Value (₱)
                    </th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                      Units Left
                    </th>
                    <th className="p-3 text-right whitespace-nowrap">Records</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/35">
                  {filteredLines.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-neutral-500 italic">
                        No merchandise inventory accounts found.
                      </td>
                    </tr>
                  ) : (
                    filteredLines.map((line) => {
                      const dayData = monthlyUnitMetrics.daySalesByLine[line.title] || {
                        soldQty: 0,
                        totalSelling: 0,
                        entries: [],
                      };
                      const leftUnits = monthlyUnitMetrics.leftByLineDay[line.title] || 0;
                      const cleanLabel = line.title.replace(/^Merchandise Inventory\s*-\s*/i, '');
                      return (
                        <tr
                          key={line.title}
                          onClick={() => {
                            if (dayData.entries.length > 0) {
                              setSoldDetailRow({
                                item_name: line.title,
                                size: selectedDay,
                                soldQty: dayData.soldQty,
                                entries: dayData.entries,
                              });
                            }
                          }}
                          className={`transition-colors ${
                            dayData.entries.length > 0
                              ? 'hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 cursor-pointer'
                              : 'hover:bg-neutral/5'
                          }`}
                        >
                          <td className="p-3 border-r border-outline-variant/40 font-bold text-on-surface dark:text-white">
                            {line.title}
                          </td>
                          <td className="p-3 text-right font-mono font-bold whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-400">
                            {dayData.soldQty > 0 ? `${dayData.soldQty.toLocaleString()} pcs` : '—'}
                          </td>
                          <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-neutral-700 dark:text-neutral-300">
                            {dayData.totalSelling > 0 ? fmt(dayData.totalSelling) : '—'}
                          </td>
                          <td className="p-3 text-right font-mono font-black whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400">
                            {leftUnits.toLocaleString()} pcs
                          </td>
                          <td className="p-3 text-right whitespace-nowrap">
                            {dayData.entries.length > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                                {dayData.entries.length} {dayData.entries.length === 1 ? 'sale' : 'sales'} ({cleanLabel}) →
                              </span>
                            ) : (
                              <span className="text-neutral-400 italic text-[11px]">No sales</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredLines.length > 0 && (
                  <tfoot className="bg-[#064e3b] text-white font-mono font-black text-xs border-t-2 border-emerald-800">
                    <tr>
                      <td className="p-3 border-r border-emerald-700/60 font-headline uppercase tracking-wider">
                        Total ({selectedDay})
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60 text-sky-200">
                        {filteredLines
                          .reduce((s, l) => s + (monthlyUnitMetrics.daySalesByLine[l.title]?.soldQty || 0), 0)
                          .toLocaleString()}{' '}
                        pcs
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {fmt(
                          filteredLines.reduce(
                            (s, l) => s + (monthlyUnitMetrics.daySalesByLine[l.title]?.totalSelling || 0),
                            0
                          )
                        )}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60 text-emerald-200">
                        {filteredLines
                          .reduce((s, l) => s + (monthlyUnitMetrics.leftByLineDay[l.title] || 0), 0)
                          .toLocaleString()}{' '}
                        pcs
                      </td>
                      <td className="p-3 text-right whitespace-nowrap text-emerald-200">
                        {filteredLines.reduce(
                          (s, l) => s + (monthlyUnitMetrics.daySalesByLine[l.title]?.entries.length || 0),
                          0
                        )}{' '}
                        sales
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : selectedMonth === null ? (
              <table className="w-full text-[10.5px] text-left border-collapse">
                <thead className="bg-neutral-50 dark:bg-surface-container text-[9.5px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                  <tr>
                    <th className="sticky left-0 z-20 bg-neutral-50 dark:bg-surface-container px-2.5 py-2.5 min-w-[165px] max-w-[210px] border-r border-outline-variant/40 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                      Merchandise Inventory
                    </th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap bg-sky-50/70 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 border-r border-outline-variant/40">
                      Sold (YTD)
                    </th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-r border-outline-variant/40">
                      Units Left
                    </th>
                    {MONTHS_SHORT.map((m, idx) => (
                      <th key={m} className="px-1 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSelectMonth(idx)}
                          className="px-1.5 py-1 rounded-lg hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer font-bold uppercase"
                          title={`Inspect ${MONTHS_FULL[idx]} ${year} breakdown`}
                        >
                          {m}
                        </button>
                      </th>
                    ))}
                    <th className="px-2 py-2.5 text-right whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-l border-outline-variant/40">
                      Ending
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/35">
                  {filteredLines.length === 0 ? (
                    <tr>
                      <td colSpan={16} className="p-8 text-center text-neutral-500 italic">
                        No merchandise inventory accounts found.
                      </td>
                    </tr>
                  ) : (
                    filteredLines.map((line) => {
                      const ending = Number(line.current?.[11]) || 0;
                      const txCount = line.transactions?.length || 0;
                      const soldYtd = monthlyUnitMetrics.soldByLineYear[line.title] || 0;
                      const leftUnits = monthlyUnitMetrics.leftByLineDay[line.title] || 0;
                      return (
                        <tr key={line.title} className="hover:bg-neutral/5 transition-colors group">
                          <td className="sticky left-0 z-10 bg-white dark:bg-surface-container-low group-hover:bg-neutral-50 dark:group-hover:bg-neutral-800/80 px-2.5 py-2 border-r border-outline-variant/40 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-bold text-[11px] text-on-surface dark:text-white leading-tight">
                                {line.title}
                              </span>
                              {txCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedLine(line)}
                                  className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20 cursor-pointer shrink-0"
                                  title="View opening balance & Check Voucher entries"
                                >
                                  {txCount}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-bold whitespace-nowrap bg-sky-50/40 dark:bg-sky-950/20 border-r border-outline-variant/40 text-sky-700 dark:text-sky-400">
                            {soldYtd > 0 ? `${soldYtd.toLocaleString()} pcs` : '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-black whitespace-nowrap bg-emerald-50/40 dark:bg-emerald-950/20 border-r border-outline-variant/40 text-emerald-700 dark:text-emerald-400">
                            {leftUnits.toLocaleString()} pcs
                          </td>
                          {MONTHS_SHORT.map((m, idx) => {
                            const val = Number(line.current?.[idx]) || 0;
                            const mSold = monthlyUnitMetrics.soldByLineMonth[line.title]?.[idx] || 0;
                            return (
                              <td
                                key={m}
                                onClick={() => handleSelectMonth(idx)}
                                className={`px-1.5 py-2 text-right font-mono whitespace-nowrap cursor-pointer transition-colors hover:bg-emerald-500/5 ${
                                  val < 0
                                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                    : val > 0
                                    ? 'text-neutral-800 dark:text-neutral-200 font-medium'
                                    : 'text-neutral-400'
                                }`}
                                title={`Click to open ${MONTHS_FULL[idx]} ${year} (${mSold} sold)`}
                              >
                                <div>{val === 0 ? '—' : fmt(val)}</div>
                                {mSold > 0 && (
                                  <div className="text-[9px] text-sky-600 dark:text-sky-400 font-semibold leading-tight">
                                    -{mSold} sold
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          <td
                            className={`px-2 py-2 text-right font-mono font-black whitespace-nowrap bg-emerald-50/40 dark:bg-emerald-950/20 border-l border-outline-variant/40 ${
                              ending < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {fmt(ending)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredLines.length > 0 && (
                  <tfoot className="bg-[#064e3b] text-white font-mono font-black text-[10.5px] border-t-2 border-emerald-800">
                    <tr>
                      <td className="sticky left-0 z-20 bg-[#064e3b] px-2.5 py-2.5 border-r border-emerald-700/60 font-headline uppercase tracking-wider shadow-[2px_0_4px_-2px_rgba(0,0,0,0.2)]">
                        Total: Inventories
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap border-r border-emerald-700/60 text-sky-200">
                        {filteredLines
                          .reduce((s, l) => s + (monthlyUnitMetrics.soldByLineYear[l.title] || 0), 0)
                          .toLocaleString()}{' '}
                        pcs
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap border-r border-emerald-700/60 text-emerald-200">
                        {filteredLines
                          .reduce((s, l) => s + (monthlyUnitMetrics.leftByLine[l.title] || 0), 0)
                          .toLocaleString()}{' '}
                        pcs
                      </td>
                      {totalsByMonth.cur.map((val, idx) => (
                        <td key={idx} className="px-1.5 py-2.5 text-right whitespace-nowrap">
                          {val === 0 ? '—' : fmt(val)}
                        </td>
                      ))}
                      <td className="px-2 py-2.5 text-right whitespace-nowrap border-l border-emerald-700/60 text-emerald-200">
                        {fmt(totalEnding)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : selectedMonthItem === null ? (
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  {/* Merged Month Header Row (Level 2: All Merchandise in Selected Month) */}
                  <tr className="bg-[#064e3b] text-white border-b border-emerald-800">
                    <th colSpan={7} className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handleSelectMonth(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>All Months</span>
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={selectedMonth <= 0}
                            onClick={() => handleSelectMonth(selectedMonth - 1)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                            title="Previous month"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="font-headline text-sm font-black uppercase tracking-wider px-2">
                            {MONTHS_FULL[selectedMonth]} {year} — All Merchandise
                          </span>
                          <button
                            type="button"
                            disabled={selectedMonth >= 11}
                            onClick={() => handleSelectMonth(selectedMonth + 1)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                            title="Next month"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                        <span className="text-[11px] font-mono text-emerald-200">
                          Click any merchandise row to inspect its {MONTHS_SHORT[selectedMonth]} ledger
                        </span>
                      </div>
                    </th>
                  </tr>
                  <tr className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                    <th className="p-3 min-w-[240px] border-r border-outline-variant/40">Merchandise Inventory</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-300">
                      Sold ({MONTHS_SHORT[selectedMonth]})
                    </th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                      Units Left
                    </th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Costs (₱)</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Purchases / Selling (₱)</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">{MONTHS_SHORT[selectedMonth]} Balance (₱)</th>
                    <th className="p-3 text-right whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                      Records
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/35">
                  {monthDetailRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-neutral-500 italic">
                        No merchandise inventory accounts found.
                      </td>
                    </tr>
                  ) : (
                    monthDetailRows.map((row) => (
                      <tr
                        key={row.line.title}
                        onClick={() => handleSelectMonthItem(row.line)}
                        className="hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 transition-colors cursor-pointer"
                        title={`Click to view ${row.line.title} breakdown for ${MONTHS_FULL[selectedMonth]} ${year}`}
                      >
                        <td className="p-3 border-r border-outline-variant/40 font-bold text-on-surface dark:text-white">
                          {row.line.title}
                        </td>
                        <td className="p-3 text-right font-mono font-bold whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-400">
                          {row.soldQty === 0 ? '—' : `${row.soldQty.toLocaleString()} pcs`}
                        </td>
                        <td className="p-3 text-right font-mono font-black whitespace-nowrap border-r border-outline-variant/40 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400">
                          {(monthlyUnitMetrics.leftByLineMonth[row.line.title]?.[selectedMonth] || 0).toLocaleString()} pcs
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-neutral-600 dark:text-neutral-300">
                          {row.totalItemCost === 0 ? '—' : fmt(row.totalItemCost)}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-400 font-semibold">
                          {row.totalSelling === 0 ? '—' : fmt(row.totalSelling)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold whitespace-nowrap border-r border-outline-variant/40">
                          {row.endCost === 0 ? '—' : fmt(row.endCost)}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap bg-emerald-50/30 dark:bg-emerald-950/15">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                            {row.recordCount} {row.recordCount === 1 ? 'entry' : 'entries'} →
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {monthDetailRows.length > 0 && (
                  <tfoot className="bg-[#064e3b] text-white font-mono font-black text-xs border-t-2 border-emerald-800">
                    <tr>
                      <td className="p-3 border-r border-emerald-700/60 font-headline uppercase tracking-wider">
                        Total ({MONTHS_FULL[selectedMonth]} {year})
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60 text-sky-200">
                        {monthDetailRows.reduce((s, r) => s + r.soldQty, 0).toLocaleString()} pcs
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60 text-emerald-200">
                        {monthDetailRows
                          .reduce((s, r) => s + (monthlyUnitMetrics.leftByLineMonth[r.line.title]?.[selectedMonth] || 0), 0)
                          .toLocaleString()}{' '}
                        pcs
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {fmt(monthDetailRows.reduce((s, r) => s + r.totalItemCost, 0))}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {fmt(monthDetailRows.reduce((s, r) => s + r.totalSelling, 0))}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {fmt(monthDetailRows.reduce((s, r) => s + r.endCost, 0))}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap text-emerald-200">
                        {monthDetailRows.reduce((s, r) => s + r.recordCount, 0)} entries
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  {/* Level 3: Individual Merchandise Breakdown for Selected Month */}
                  <tr className="bg-[#064e3b] text-white border-b border-emerald-800">
                    <th colSpan={7} className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectMonthItem(null)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to {MONTHS_SHORT[selectedMonth]}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectMonth(null)}
                            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            All Months
                          </button>
                        </div>
                        <div className="text-center">
                          <span className="font-headline text-sm font-black uppercase tracking-wider block">
                            {selectedMonthItem.title}
                          </span>
                          <span className="text-[11px] font-mono text-emerald-200">
                            {MONTHS_FULL[selectedMonth]} {year} — Individual Records (Collections & Stock)
                          </span>
                        </div>
                        <div className="text-right text-[11px] font-mono text-emerald-200">
                          Beg: {fmt(selectedItemLedger?.begCost || 0)} • End: {fmt(selectedItemLedger?.endCost || 0)}
                        </div>
                      </div>
                    </th>
                  </tr>
                  <tr className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                    <th className="p-3 whitespace-nowrap border-r border-outline-variant/40">Date</th>
                    <th className="p-3 min-w-[220px] border-r border-outline-variant/40">Ref / Particulars</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Qty</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Unit Cost (₱)</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Total Cost (₱)</th>
                    <th className="p-3 text-right whitespace-nowrap border-r border-outline-variant/40">Purchases / Selling (₱)</th>
                    <th className="p-3 text-right whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                      Difference (₱)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/35">
                  {ledgerTotalRows === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-neutral-500 italic">
                        No collection sales or stock entries recorded for {selectedMonthItem.title} in {MONTHS_FULL[selectedMonth]} {year}.
                      </td>
                    </tr>
                  ) : (
                    paginatedLedgerRows.map((r, idx) => (
                      <tr key={idx} className="hover:bg-neutral/5 transition-colors">
                        <td className="p-3 font-mono text-[11px] whitespace-nowrap border-r border-outline-variant/40">
                          {r.date}
                        </td>
                        <td className="p-3 border-r border-outline-variant/40">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral/10 mr-2">
                            {r.ref}
                          </span>
                          <span className="text-neutral-700 dark:text-neutral-200 font-medium">{r.particulars}</span>
                        </td>
                        <td className="p-3 text-right font-mono font-bold whitespace-nowrap border-r border-outline-variant/40">
                          {r.qty !== null ? r.qty : '—'}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40">
                          {r.unitCost === 0 ? '—' : fmt(r.unitCost)}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 font-semibold">
                          {r.totalCost === 0 ? '—' : fmt(r.totalCost)}
                        </td>
                        <td className="p-3 text-right font-mono whitespace-nowrap border-r border-outline-variant/40 text-sky-700 dark:text-sky-400 font-semibold">
                          <div>{r.totalSelling === 0 ? '—' : fmt(r.totalSelling)}</div>
                          {r.unitSelling > 0 && (
                            <div className="text-[10px] text-neutral-400">@ {fmt(r.unitSelling)}</div>
                          )}
                        </td>
                        <td
                          className={`p-3 text-right font-mono font-black whitespace-nowrap bg-emerald-50/40 dark:bg-emerald-950/20 ${
                            r.diff > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : r.diff < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-neutral-400'
                          }`}
                        >
                          {r.diff === 0 ? '—' : `${r.diff > 0 ? '+' : ''}${fmt(r.diff)}`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {selectedItemLedger && (selectedItemLedger.rows || []).length > 0 && (
                  <tfoot className="bg-[#064e3b] text-white font-mono font-black text-xs border-t-2 border-emerald-800">
                    <tr>
                      <td colSpan={2} className="p-3 border-r border-emerald-700/60 font-headline uppercase tracking-wider">
                        Month Total ({MONTHS_FULL[selectedMonth]} {year})
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {selectedItemLedger.totalQty || '—'}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">—</td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {fmt(selectedItemLedger.totalCost)}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap border-r border-emerald-700/60">
                        {fmt(selectedItemLedger.totalSelling)}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap text-emerald-200">
                        {selectedItemLedger.totalDiff > 0 ? '+' : ''}
                        {fmt(selectedItemLedger.totalDiff)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            )}
          </div>
          {selectedMonth !== null && selectedMonthItem !== null && ledgerTotalRows > 0 && (
            <div className="border-t border-outline-variant/60 px-4 py-3 bg-neutral-50/50 dark:bg-surface-container-low/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-neutral-600 dark:text-neutral-400">
                <span>
                  {isLedgerExpandedAll ? (
                    <>
                      Displaying all{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {ledgerTotalRows}
                      </strong>{' '}
                      records
                    </>
                  ) : (
                    <>
                      Displaying{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {ledgerStartIdx + 1}
                      </strong>{' '}
                      -{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {Math.min(ledgerEndIdx, ledgerTotalRows)}
                      </strong>{' '}
                      of{' '}
                      <strong className="font-bold text-neutral-900 dark:text-white font-mono">
                        {ledgerTotalRows}
                      </strong>{' '}
                      records
                    </>
                  )}
                </span>

                {!isLedgerExpandedAll && (
                  <div className="flex items-center gap-1.5 ml-0 sm:ml-2 pl-0 sm:pl-2 border-l-0 sm:border-l border-outline-variant/60">
                    <span className="text-neutral-500 text-[11px]">Rows:</span>
                    <AnimatedSelect
                      value={String(ledgerPageSize)}
                      onChange={(val) => {
                        setLedgerPageSize(Number(val));
                        setLedgerPage(1);
                      }}
                      openUpwards
                      className="min-w-[82px]"
                      options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 justify-center">
                {isLedgerExpandedAll ? (
                  <button
                    type="button"
                    onClick={() => setIsLedgerExpandedAll(false)}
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
                      disabled={safeLedgerPage === 1}
                      onClick={() => setLedgerPage((prev) => Math.max(1, prev - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-neutral-700 dark:text-neutral-300"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>

                    {getPaginationNumbers(safeLedgerPage, ledgerTotalPages).map((p, idx) => {
                      if (p === '...') {
                        return (
                          <span
                            key={`ledger-ellipsis-${idx}`}
                            className="w-7 h-7 flex items-center justify-center text-xs text-neutral-400 font-bold select-none"
                          >
                            ...
                          </span>
                        );
                      }
                      const pageNum = Number(p);
                      return (
                        <button
                          key={`ledger-page-${pageNum}`}
                          type="button"
                          onClick={() => setLedgerPage(pageNum)}
                          className={`w-7 h-7 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            safeLedgerPage === pageNum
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
                      disabled={safeLedgerPage === ledgerTotalPages}
                      onClick={() => setLedgerPage((prev) => Math.min(ledgerTotalPages, prev + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-outline-variant/60 rounded-full text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-neutral-700 dark:text-neutral-300"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {ledgerTotalRows > ledgerPageSize && (
                      <button
                        type="button"
                        onClick={() => setIsLedgerExpandedAll(true)}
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
      )}

      {/* Drilldown Modal for Item Transactions */}
      {selectedLine && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setSelectedLine(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop"
          >
            <div className="px-6 py-4 border-b border-outline-variant/60 bg-neutral-50 dark:bg-surface-container flex items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                  Merchandise Inventory Breakdown ({selectedMonth !== null && !modalAllMonths ? `${MONTHS_FULL[selectedMonth]} ${year}` : year})
                </span>
                <h3 className="text-base font-black text-on-surface dark:text-white">{selectedLine.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                {selectedMonth !== null && (
                  <button
                    type="button"
                    onClick={() => setModalAllMonths((v) => !v)}
                    className="px-3 py-1.5 rounded-xl border border-outline-variant/60 text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral/5 cursor-pointer"
                  >
                    {modalAllMonths ? `Only ${MONTHS_SHORT[selectedMonth]}` : 'Show Full Year'}
                  </button>
                )}
                <Link
                  href={`/dashboard/reports?tab=financial_statement&year=${year}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Balance Sheet</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedLine(null)}
                  className="p-2 rounded-full hover:bg-neutral/10 text-neutral-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Payee / Source</th>
                    <th className="p-2.5">Particulars</th>
                    <th className="p-2.5">Ref #</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/35">
                  {(() => {
                    const modalTxs = (selectedLine.transactions || []).filter((tx) => {
                      if (selectedMonth === null || modalAllMonths) return true;
                      const txM = tx.month || (tx.date && tx.date !== 'N/A' ? Number(tx.date.slice(5, 7)) : null);
                      return txM === selectedMonth + 1;
                    });
                    if (modalTxs.length === 0) {
                      return (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-neutral-500 italic">
                            No individual records in this month.
                          </td>
                        </tr>
                      );
                    }
                    return modalTxs.map((tx, idx) => (
                      <tr key={idx} className="hover:bg-neutral/5">
                        <td className="p-2.5 font-mono whitespace-nowrap">{tx.date}</td>
                        <td className="p-2.5 font-semibold">{tx.payee || '—'}</td>
                        <td className="p-2.5 text-neutral-500">{tx.particulars || '—'}</td>
                        <td className="p-2.5 font-mono text-[11px]">{tx.voucher_no || tx.or_no || '—'}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {fmt(tx.amount)}
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Sold Quantity Breakdown Modal (Collection Receipts) */}
      {soldDetailRow && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setSoldDetailRow(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-surface-container-high border border-outline-variant/80 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-modal-pop"
          >
            <div className="px-6 py-4 border-b border-outline-variant/60 bg-neutral-50 dark:bg-surface-container flex items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 block">
                  Sold Quantity Breakdown ({MONTHS_FULL[selectedPhysicalMonth]} {year})
                </span>
                <h3 className="font-headline text-base font-black text-on-surface dark:text-white">
                  {soldDetailRow.item_name}
                  {soldDetailRow.size ? ` (${soldDetailRow.size})` : ''}
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                  {soldDetailRow.soldQty.toLocaleString()} {soldDetailRow.soldQty === 1 ? 'unit' : 'units'} sold
                </span>
                <button
                  type="button"
                  onClick={() => setSoldDetailRow(null)}
                  className="p-2 rounded-full hover:bg-neutral/10 text-neutral-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-outline-variant/60">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Receipt #</th>
                    <th className="p-2.5">Payor / Customer</th>
                    <th className="p-2.5">Item</th>
                    <th className="p-2.5 text-right">Qty</th>
                    <th className="p-2.5 text-right">Unit Price</th>
                    <th className="p-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/35">
                  {soldDetailRow.entries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-neutral-500 italic">
                        No matching collection receipts found for this month.
                      </td>
                    </tr>
                  ) : (
                    soldDetailRow.entries.map((entry, idx) => (
                      <tr
                        key={`${entry.or_no}-${idx}`}
                        onClick={() => {
                          if (!onInspectReceipt || !entry.collection) return;
                          const ctx = {
                            month: selectedPhysicalMonth,
                            year,
                            item_name: soldDetailRow.item_name,
                            size: soldDetailRow.size,
                          };
                          setSoldDetailRow(null);
                          onInspectReceipt(entry.collection, ctx);
                        }}
                        className={`transition-colors ${
                          onInspectReceipt
                            ? 'hover:bg-emerald-500/10 cursor-pointer group'
                            : 'hover:bg-neutral/5'
                        }`}
                        title={onInspectReceipt ? `Click to trace ${entry.or_no} in Collection` : undefined}
                      >
                        <td className="p-2.5 font-mono whitespace-nowrap">{entry.date}</td>
                        <td className="p-2.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap group-hover:underline">
                          {entry.or_no}
                        </td>
                        <td className="p-2.5 font-semibold text-on-surface dark:text-white">{entry.payor_name}</td>
                        <td className="p-2.5 text-neutral-600 dark:text-neutral-300">{entry.item}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-sky-700 dark:text-sky-400 whitespace-nowrap">
                          {entry.qty.toLocaleString()}
                        </td>
                        <td className="p-2.5 text-right font-mono text-neutral-500 whitespace-nowrap">
                          {fmt(entry.unitSelling)}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {fmt(entry.totalSelling)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {soldDetailRow.entries.length > 0 && (
                  <tfoot className="bg-[#064e3b] text-white font-mono font-black text-xs">
                    <tr>
                      <td colSpan={4} className="p-2.5 font-headline uppercase tracking-wider">
                        Total ({soldDetailRow.entries.length} {soldDetailRow.entries.length === 1 ? 'receipt' : 'receipts'})
                      </td>
                      <td className="p-2.5 text-right whitespace-nowrap">
                        {soldDetailRow.soldQty.toLocaleString()}
                      </td>
                      <td className="p-2.5 text-right whitespace-nowrap">—</td>
                      <td className="p-2.5 text-right whitespace-nowrap text-emerald-200">
                        {fmt(soldDetailRow.entries.reduce((s, e) => s + e.totalSelling, 0))}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Record Stock In Modal */}
      {isStockInModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => !savingStockIn && setIsStockInModalOpen(false)}
            className="fixed inset-0 z-[150] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden animate-modal-pop flex flex-col max-h-[88vh]"
            >
              <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container-low dark:bg-surface-container-high/40">
                <div>
                  <h3 className="font-headline text-base font-bold text-on-surface dark:text-white">
                    Record Merchandise Stock In
                  </h3>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Log when merchandise was stocked up — automatically updates the + Stock In column.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsStockInModalOpen(false)}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {stockInError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                    {stockInError}
                  </div>
                )}
                {stockInSuccess && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center justify-between gap-2">
                    <span>{stockInSuccess}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsStockInModalOpen(false);
                        setStockInHistorySearch('');
                        setIsStockInHistoryOpen(true);
                      }}
                      className="underline font-bold cursor-pointer shrink-0"
                    >
                      View History
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                      Stock-In Date *
                    </label>
                    <input
                      type="date"
                      value={stockInForm.stock_date}
                      onChange={(e) => setStockInForm({ ...stockInForm, stock_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-xs font-mono font-bold text-on-surface dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                      Quantity (+ pcs) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={stockInForm.quantity}
                      onChange={(e) => setStockInForm({ ...stockInForm, quantity: e.target.value })}
                      placeholder="e.g. 25"
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-xs font-mono font-bold text-on-surface dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                    Merchandise Item *
                  </label>
                  <AnimatedSelect
                    value={String(stockInForm.catalog_id || '')}
                    onChange={(val) => setStockInForm({ ...stockInForm, catalog_id: val })}
                    placeholder="Select merchandise item..."
                    searchable
                    searchPlaceholder="Search merchandise item, description, or size..."
                    className="!py-2 !rounded-xl !bg-white dark:!bg-neutral-900 !font-semibold"
                    menuClassName="z-50"
                    options={[
                      { value: '', label: 'Select merchandise item...' },
                      ...allPhysicalRows.map((item) => ({
                        value: String(item.id),
                        label: `${item.item_name}${item.description ? ` — ${item.description}` : ''}${item.size ? ` (${item.size})` : ''}`,
                      })),
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                    Remarks / Supplier / CV # (optional)
                  </label>
                  <input
                    type="text"
                    value={stockInForm.remarks}
                    onChange={(e) => setStockInForm({ ...stockInForm, remarks: e.target.value })}
                    placeholder="e.g. Restocked from supplier / CV #26-380"
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsStockInModalOpen(false);
                      setStockInHistorySearch('');
                      setIsStockInHistoryOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>View Stock-In History ({stockIns.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingStockIn}
                    onClick={async () => {
                      try {
                        setSavingStockIn(true);
                        setStockInError(null);
                        setStockInSuccess(null);
                        await api.post('/collections/catalog/stock-ins', {
                          catalog_id: stockInForm.catalog_id,
                          stock_date: stockInForm.stock_date,
                          quantity: parseInt(stockInForm.quantity, 10),
                          remarks: stockInForm.remarks,
                        });
                        setStockInForm((prev) => ({ ...prev, quantity: '', remarks: '' }));
                        setStockInSuccess('Stock-in entry recorded and added to + Stock In.');
                        await loadInventorySummary();
                      } catch (err: any) {
                        setStockInError(err?.response?.data?.error?.message || 'Failed to record stock-in.');
                      } finally {
                        setSavingStockIn(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{savingStockIn ? 'Saving...' : 'Save Stock In'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Separated Recorded Stock-In History Modal */}
      {isStockInHistoryOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsStockInHistoryOpen(false)}
            className="fixed inset-0 z-[150] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden animate-modal-pop flex flex-col max-h-[88vh]"
            >
              <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between gap-4 bg-surface-container-low dark:bg-surface-container-high/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                    <History className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-headline text-base font-bold text-on-surface dark:text-white">
                      Recorded Stock-In History ({year})
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Audit log of all merchandise restocks with staff/admin name and role.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsStockInHistoryOpen(false);
                      setStockInError(null);
                      setStockInSuccess(null);
                      setStockInForm({
                        catalog_id: allPhysicalRows[0]?.id || '',
                        stock_date: new Date().toISOString().slice(0, 10),
                        quantity: '',
                        remarks: '',
                      });
                      setIsStockInModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#064e3b] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Stock In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsStockInHistoryOpen(false)}
                    className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="px-6 pt-4 pb-2 flex items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={stockInHistorySearch}
                    onChange={(e) => setStockInHistorySearch(e.target.value)}
                    placeholder="Search item, staff/admin name, date, or remarks..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-outline-variant/60 bg-white dark:bg-neutral-900 text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <span className="text-[11px] font-mono font-bold text-neutral-500">
                  {stockIns.length} {stockIns.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              <div className="p-6 pt-2 overflow-y-auto flex-1">
                {(() => {
                  const q = stockInHistorySearch.trim().toLowerCase();
                  const filtered = q
                    ? stockIns.filter((si) =>
                        [
                          si.stock_date,
                          si.item_name,
                          si.description,
                          si.size,
                          si.created_by,
                          si.created_by_role,
                          si.remarks,
                        ]
                          .filter(Boolean)
                          .join(' ')
                          .toLowerCase()
                          .includes(q)
                      )
                    : stockIns;

                  if (filtered.length === 0) {
                    return (
                      <div className="border border-dashed border-outline-variant/50 rounded-2xl py-10 text-center text-xs text-neutral-400 italic">
                        {q
                          ? `No stock-in entries matching "${stockInHistorySearch}".`
                          : `No stock-in entries recorded yet for ${year}.`}
                      </div>
                    );
                  }

                  return (
                    <div className="border border-outline-variant/40 rounded-2xl overflow-hidden">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-neutral-50 dark:bg-surface-container text-[10px] font-bold uppercase text-neutral-500 border-b border-outline-variant/40">
                          <tr>
                            <th className="p-3">Date</th>
                            <th className="p-3">Item</th>
                            <th className="p-3 text-right">Qty</th>
                            <th className="p-3">Recorded By</th>
                            <th className="p-3">Remarks</th>
                            <th className="p-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/30">
                          {filtered.map((si) => {
                            const roleLower = String(si.created_by_role || '').toLowerCase();
                            const roleLabel =
                              roleLower === 'admin'
                                ? 'Admin'
                                : roleLower === 'staff'
                                ? 'Staff'
                                : si.created_by_role || 'Staff';
                            return (
                              <tr key={si.id} className="hover:bg-neutral/5">
                                <td className="p-3 font-mono text-[11px] whitespace-nowrap">
                                  {String(si.stock_date || '').slice(0, 10)}
                                </td>
                                <td className="p-3 font-semibold">
                                  <div>
                                    {si.item_name || `Item #${si.catalog_id}`}
                                    {si.size ? ` (${si.size})` : ''}
                                  </div>
                                  {si.description && (
                                    <div className="text-[10px] font-normal text-neutral-400">
                                      {si.description}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                  +{si.quantity}
                                </td>
                                <td className="p-3 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-on-surface dark:text-white">
                                      {si.created_by || 'Unknown'}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide ${
                                        roleLower === 'admin'
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                      }`}
                                    >
                                      {roleLabel}
                                    </span>
                                  </div>
                                </td>
                                <td className="p-3 text-neutral-500 max-w-[200px] truncate">
                                  {si.remarks || '—'}
                                </td>
                                <td className="p-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteStockIn(si)}
                                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                    title="Delete stock-in entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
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
            </div>
          </div>,
          document.body
        )}

      {/* Delete Stock-In Confirmation Modal */}
      {pendingDeleteStockIn &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => !deletingStockIn && setPendingDeleteStockIn(null)}
            className="fixed inset-0 z-[170] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-4 animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-container-low border border-outline-variant/60 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-modal-pop"
            >
              <div className="p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-headline text-base font-bold text-on-surface dark:text-white">
                      Delete Stock-In Entry?
                    </h3>
                    <p className="text-xs text-neutral-500 mt-1">
                      This will remove the stock-in record and automatically recalculate the{' '}
                      <span className="font-semibold text-on-surface dark:text-white">+ Stock In</span>{' '}
                      total for that month.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-900/70 border border-outline-variant/40 p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Item</span>
                    <span className="font-bold text-on-surface dark:text-white">
                      {pendingDeleteStockIn.item_name || `Item #${pendingDeleteStockIn.catalog_id}`}
                      {pendingDeleteStockIn.size ? ` (${pendingDeleteStockIn.size})` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Date &amp; Qty</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {String(pendingDeleteStockIn.stock_date || '').slice(0, 10)} · +{pendingDeleteStockIn.quantity} pcs
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Recorded By</span>
                    <span className="font-semibold text-on-surface dark:text-white">
                      {pendingDeleteStockIn.created_by || 'Unknown'} ({pendingDeleteStockIn.created_by_role || 'staff'})
                    </span>
                  </div>
                  {pendingDeleteStockIn.remarks && (
                    <div className="flex justify-between gap-4">
                      <span className="text-neutral-500 shrink-0">Remarks</span>
                      <span className="text-neutral-600 dark:text-neutral-300 truncate">
                        {pendingDeleteStockIn.remarks}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={deletingStockIn}
                    onClick={() => setPendingDeleteStockIn(null)}
                    className="px-4 py-2 rounded-xl border border-outline-variant/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-on-surface dark:text-white cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingStockIn}
                    onClick={async () => {
                      try {
                        setDeletingStockIn(true);
                        await api.delete(`/collections/catalog/stock-ins/${pendingDeleteStockIn.id}`);
                        setPendingDeleteStockIn(null);
                        await loadInventorySummary();
                      } catch (err: any) {
                        setStockInError(err?.response?.data?.error?.message || 'Failed to delete stock-in.');
                        setPendingDeleteStockIn(null);
                      } finally {
                        setDeletingStockIn(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{deletingStockIn ? 'Deleting...' : 'Delete Entry'}</span>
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
