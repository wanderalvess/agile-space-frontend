'use client';

import { Copy, UserCheck, Users } from 'lucide-react';
import { KpiCard, KpiRow } from '@/components/page';
import { plural } from '@/lib/roster/numbers';

/** Os números do topo do Time: pessoas, quem ainda está sem papel no time e linhas duplicadas (horas ficam em Capacidade). */
export function RosterKpis({ count, withoutRole, duplicates }: { count: number; withoutRole: number; duplicates: number }) {
  return (
    <KpiRow>
      <KpiCard label="Total de integrantes" value={plural(count, 'pessoa', 'pessoas')} hint="Membros ativos na squad" icon={Users} />
      <KpiCard label="Sem papel no time" value={plural(withoutRole, 'pessoa', 'pessoas')} hint="Vieram do Jira e ainda sem papel" icon={UserCheck} />
      <KpiCard label="Duplicadas no time" value={plural(duplicates, 'pessoa', 'pessoas')} hint="Mesma conta do Jira ou mesmo e-mail" icon={Copy} />
    </KpiRow>
  );
}
