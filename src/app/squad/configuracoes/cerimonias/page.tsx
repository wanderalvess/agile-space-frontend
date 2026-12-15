'use client';

import { CeremoniesConfigSection } from '@/components/squad/config/CeremoniesConfigSection';
import { SquadShell } from '@/components/squad/shell/SquadShell';

export default function SquadCerimoniasPage() {
  return (
    <SquadShell area="configuracoes">
      <CeremoniesConfigSection />
    </SquadShell>
  );
}
