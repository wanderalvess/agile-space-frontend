'use client';

import { CapacitySection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadCapacidadePage() {
  return (
    <SquadShell area="pessoas">
      <CapacitySection />
    </SquadShell>
  );
}
