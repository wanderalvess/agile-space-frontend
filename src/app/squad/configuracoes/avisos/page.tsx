'use client';

import { AvisosSection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadAvisosConfigPage() {
  return (
    <SquadShell area="configuracoes">
      <AvisosSection />
    </SquadShell>
  );
}
