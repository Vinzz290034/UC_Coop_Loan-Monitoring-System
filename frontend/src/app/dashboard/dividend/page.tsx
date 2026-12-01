'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DividendRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/accounting?tab=dividend');
  }, [router]);

  return null;
}
