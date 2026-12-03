'use client';

import React, { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function DisbursementRedirectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const params = new URLSearchParams(searchParams?.toString() || '');
    if (!params.has('tab')) {
      params.set('tab', 'check_vouchers');
    }
    router.replace(`/dashboard/general-journal?${params.toString()}`);
  }, [router, searchParams]);

  return (
    <div className="p-8 text-xs text-neutral-500 animate-pulse">
      Redirecting to Journal Entry &amp; Check Vouchers...
    </div>
  );
}

export default function DisbursementRedirectPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-neutral-500">Redirecting...</div>}>
      <DisbursementRedirectContent />
    </Suspense>
  );
}
