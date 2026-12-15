'use client';

import { BoardSection } from '@/components/squad/shell/ConfigSections';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadConfigQuadroPage() {
  return (
    <SquadShell area="configuracoes">
      <BoardSection />
    </SquadShell>
  );
}
