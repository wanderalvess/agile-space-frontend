'use client';

import { JiraSection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadConfiguracoesPage() {
  return (
    <SquadShell area="configuracoes">
      <JiraSection />
    </SquadShell>
  );
}
