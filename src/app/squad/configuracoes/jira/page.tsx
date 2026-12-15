'use client';

import { JiraConfigSection } from '@/components/squad/config/JiraConfigSection';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadConfigJiraPage() {
  return (
    <SquadShell area="configuracoes">
      <JiraConfigSection />
    </SquadShell>
  );
}
