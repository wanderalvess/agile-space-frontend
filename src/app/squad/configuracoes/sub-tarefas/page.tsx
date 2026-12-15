'use client';

import SubtarefasPage from '@/app/subtarefas/page';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadSubtarefasPage() {
  return (
    <SquadShell area="configuracoes">
      <SubtarefasPage />
    </SquadShell>
  );
}
