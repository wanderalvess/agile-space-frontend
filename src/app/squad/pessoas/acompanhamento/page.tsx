'use client';

import AcompanhamentoPage from '@/app/acompanhamento/page';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadAcompanhamentoPage() {
  return (
    <SquadShell area="pessoas">
      <AcompanhamentoPage />
    </SquadShell>
  );
}
