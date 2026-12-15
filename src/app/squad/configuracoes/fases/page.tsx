'use client';

import { PhasesConfigSection } from '@/components/squad/config/PhasesConfigSection';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadFasesPage() {
  return (
    <SquadShell area="configuracoes">
      <PhasesConfigSection />
    </SquadShell>
  );
}
