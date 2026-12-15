'use client';

import { CapacidadeScreen } from '@/components/capacidade/CapacidadeScreen';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadCapacidadePage() {
  return (
    <SquadShell area="pessoas">
      <CapacidadeScreen />
    </SquadShell>
  );
}
