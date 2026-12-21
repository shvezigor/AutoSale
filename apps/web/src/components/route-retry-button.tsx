'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { LoadingButton } from './loading-button';

export function RouteRetryButton({ reset, label }: { reset: () => void; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function retry() {
    // Resetting alone replays the failed server response from the router cache.
    startTransition(() => {
      router.refresh();
      reset();
    });
  }
  return <LoadingButton className="primary-button" onClick={retry} type="button" pending={pending}>{label}</LoadingButton>;
}
