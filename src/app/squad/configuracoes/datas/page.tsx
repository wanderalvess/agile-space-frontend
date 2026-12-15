'use client';

import { DatesSection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadDatasPage() {
  return (
    <SquadShell area="configuracoes">
      <DatesSection />
    </SquadShell>
  );
}
