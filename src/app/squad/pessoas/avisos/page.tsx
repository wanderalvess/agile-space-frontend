'use client';

import { AvisosScreen } from '@/app/acompanhamento/AvisosScreen';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadAvisosPage() {
  return (
    <SquadShell area="pessoas">
      <AvisosScreen />
    </SquadShell>
  );
}
