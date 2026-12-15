'use client';

import { PhasesSection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadFasesPage() {
  return (
    <SquadShell area="configuracoes">
      <PhasesSection />
    </SquadShell>
  );
}
