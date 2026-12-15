'use client';

import { BoardConfigSection } from '@/components/squad/config/BoardConfigSection';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadConfigQuadroPage() {
  return (
    <SquadShell area="configuracoes">
      <BoardConfigSection />
    </SquadShell>
  );
}
