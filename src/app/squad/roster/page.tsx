'use client';

import { Suspense } from 'react';
import { PageShell } from '@/components/page';
import { RosterScreen } from '@/components/roster/RosterScreen';
import { RosterSkeleton } from '@/components/roster/RosterStates';

/**
 * Tela antiga do Time (`/squad/roster`). O next.config manda a rota para `/squad/pessoas`; a tela em si mora em
 * `RosterScreen` e roda lá dentro, na casca da Squad.
 */
export default function RosterPage() {
  return (
    <Suspense fallback={<PageShell documentTitle="Time da squad"><RosterSkeleton /></PageShell>}>
      <RosterScreen />
    </Suspense>
  );
}
