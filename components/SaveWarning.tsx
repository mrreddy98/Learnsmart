'use client';

import { useCanSave } from '@/lib/progress';

export function SaveWarning() {
  if (useCanSave()) return null;
  return (
    <p className="warning" role="alert">
      Your browser is not letting LearnSmart save. Progress will be lost when you close this tab.
    </p>
  );
}
