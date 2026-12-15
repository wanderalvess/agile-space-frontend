'use client';

import { DatesSettings } from '@/components/squad/config/DatesSettings';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadDatasPage() {
  return (
    <SquadShell area="configuracoes">
      <DatesSettings />
    </SquadShell>
  );
}
