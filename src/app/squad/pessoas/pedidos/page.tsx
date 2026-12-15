'use client';

import { Suspense } from 'react';
import { RosterScreen } from '@/components/roster/RosterScreen';
import { RosterSkeleton } from '@/components/roster/RosterStates';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadPedidosPage() {
  return (
    <SquadShell area="pessoas">
      <Suspense fallback={<RosterSkeleton />}>
        <RosterScreen section="pedidos" />
      </Suspense>
    </SquadShell>
  );
}
