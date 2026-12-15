'use client';

import { CeremoniesSection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadCerimoniasPage() {
  return (
    <SquadShell area="configuracoes">
      <CeremoniesSection />
    </SquadShell>
  );
}
