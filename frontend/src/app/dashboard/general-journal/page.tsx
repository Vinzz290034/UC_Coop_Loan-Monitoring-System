'use client';

import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import BackButton from '@/components/BackButton';
import GeneralJournalTab from '@/components/reports/GeneralJournalTab';
import { DisbursementContent } from '@/components/disbursement/DisbursementContent';
import RevolvingFundsTab from '@/components/loans/RevolvingFundsTab';
import { BookOpen, ReceiptText, Plus, ArrowLeft, Layers } from 'lucide-react';

function GeneralJournalPageContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams?.get('tab');
  const actionParam = searchParams?.get('action');
  const voucherIdParam = searchParams?.get('voucherId');
  const fromReportParam = searchParams?.get('fromReport');
  const returnAccountParam = searchParams?.get('returnAccount') || '';
  const searchParam = searchParams?.get('search') || '';
  const shouldOpenCheckVouchers =
    tabParam !== 'journal' &&
    (tabParam === 'check_vouchers' ||
      tabParam === 'disbursements' ||
      Boolean(voucherIdParam) ||
      Boolean(fromReportParam) ||
      Boolean(tabParam && ['summary', 'stl_replenishment', 'revolving_fund_replenishment', 'petty_cash_replenishment', 'merchandise_payment', 'operation_expense', 'services_expense'].includes(tabParam)));

  const [activeMainTab, setActiveMainTab] = useState<'journal' | 'check_vouchers' | 'revolving_vouchers'>(
    tabParam === 'revolving_vouchers' || tabParam === 'revolving_funds'
      ? 'revolving_vouchers'
      : shouldOpenCheckVouchers
      ? 'check_vouchers'
      : 'journal'
  );
  const [cvCreateSignal, setCvCreateSignal] = useState(0);
  const [jevCreateSignal, setJevCreateSignal] = useState(0);
  const [journalRefreshTrigger, setJournalRefreshTrigger] = useState(0);

  useEffect(() => {
    if (tabParam === 'revolving_vouchers' || tabParam === 'revolving_funds') {
      setActiveMainTab('revolving_vouchers');
    } else if (tabParam === 'journal') {
      setActiveMainTab('journal');
    } else if (shouldOpenCheckVouchers) {
      setActiveMainTab('check_vouchers');
    }
  }, [tabParam, shouldOpenCheckVouchers]);

  useEffect(() => {
    if (user && user.role !== 'admin' && user.role !== 'staff') {
      router.push('/dashboard');
    }
  }, [user, router]);

  const handleVoucherChanged = useCallback(() => {
    setJournalRefreshTrigger((n) => n + 1);
  }, []);

  if (user && user.role !== 'admin' && user.role !== 'staff') {
    return null;
  }

  const yearParam = searchParams?.get('year');
  const monthParam = searchParams?.get('month');
  const initialYear = yearParam && !isNaN(Number(yearParam)) ? Number(yearParam) : 2026;

  return (
    <div className="space-y-6 animate-micro-elevate print:p-0">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <BackButton href="/dashboard">Back to Overview</BackButton>
            {fromReportParam === 'general_ledger' && activeMainTab === 'journal' && (
              <button
                type="button"
                onClick={() => {
                  const p = new URLSearchParams();
                  p.set('tab', 'general_ledger');
                  if (yearParam) p.set('year', yearParam);
                  if (monthParam) p.set('month', monthParam);
                  if (returnAccountParam) p.set('tAccount', returnAccountParam);
                  router.push(`/dashboard/bank-recon?${p.toString()}`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-700 shadow-2xs transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to General Ledger{returnAccountParam ? ` (${returnAccountParam})` : ''}</span>
              </button>
            )}
          </div>
          <div className="mt-2">
            <h1 className="text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
              Journal Entry &amp; Check Vouchers
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Encode Check Vouchers and Adjusting JEVs in the daily journal, or browse the complete Check Vouchers registry by category.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-end">
          <button
            type="button"
            onClick={() => setCvCreateSignal((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary dark:bg-secondary text-white dark:text-neutral-950 text-xs font-bold shadow-xs hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Check Voucher</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMainTab('journal');
              setJevCreateSignal((n) => n + 1);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Adjusting Entry (JEV)</span>
          </button>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <div className="flex items-center gap-2 flex-wrap border-b border-outline-variant/60 pb-3 print:hidden">
        {[
          { key: 'journal' as const, label: 'Journal Entries', icon: BookOpen },
          { key: 'check_vouchers' as const, label: 'Check Vouchers', icon: ReceiptText },
          { key: 'revolving_vouchers' as const, label: 'Revolving Fund Vouchers', icon: Layers },
        ].map(({ key, label, icon: Icon }) => {
          const isActive = activeMainTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveMainTab(key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#064e3b] text-white shadow-xs'
                  : 'bg-white dark:bg-surface-container-low border border-outline-variant/60 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-surface-container'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className={activeMainTab === 'journal' ? 'block' : 'hidden'}>
        <GeneralJournalTab
          initialYear={initialYear}
          initialSearch={searchParam}
          refreshTrigger={journalRefreshTrigger}
          jevCreateSignal={jevCreateSignal}
        />
      </div>

      <div className={activeMainTab === 'check_vouchers' ? 'block' : 'hidden'}>
        <DisbursementContent
          embedded={true}
          createSignal={cvCreateSignal}
          onVoucherChanged={handleVoucherChanged}
        />
      </div>

      {activeMainTab === 'revolving_vouchers' && (
        <RevolvingFundsTab
          isAdminOrManager={user?.role === 'admin' || user?.role === 'staff'}
          autoOpenCreate={actionParam === 'new'}
          onViewCheckVoucher={(voucherIdOrNo) => {
            setActiveMainTab('check_vouchers');
            const p = new URLSearchParams(searchParams?.toString() || '');
            p.set('tab', 'check_vouchers');
            if (voucherIdOrNo) p.set('voucherId', voucherIdOrNo);
            router.replace(`/dashboard/general-journal?${p.toString()}`);
          }}
        />
      )}
    </div>
  );
}

export default function GeneralJournalPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-neutral-500 animate-pulse">
          Loading Journal Entry...
        </div>
      }
    >
      <GeneralJournalPageContent />
    </Suspense>
  );
}
