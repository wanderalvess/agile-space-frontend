'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { buscarNumerosDoAno } from '@/components/epoca/retrospectiva-api';
import { PAGE_CARD } from '@/components/page/styles';
import { FOCUS_RING } from '@/components/room-kit';
import { destaquesDoPortal, type Destaque } from '@/lib/retrospectiva-ano';
import { cn } from '@/lib/utils';

/** "Seu ano no Portal": os números do ano corrente. Sem número (ou sem resposta) o bloco não aparece. */
export function SeuAno() {
  const year = new Date().getFullYear();
  const [stats, setStats] = useState<Destaque[]>([]);
  useEffect(() => {
    let alive = true;
    buscarNumerosDoAno(year).then((n) => alive && setStats(destaquesDoPortal(n)), () => {});
    return () => { alive = false; };
  }, [year]);
  if (stats.length === 0) return null;
  return (
    <section aria-label="Seu ano no Portal" className={cn(PAGE_CARD, 'flex flex-col gap-4 p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold text-foreground">Seu {year} no Portal</h3>
        <Link href={`/?retrospectiva=${year}`} className={cn('inline-flex h-10 items-center rounded-[10px] border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent max-sm:h-11', FOCUS_RING)}>
          Obrigado por {year}
        </Link>
      </div>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.rotulo} className="flex flex-col-reverse justify-end">
            {s.detalhe && <dd className="text-xs text-muted-foreground">{s.detalhe}</dd>}
            <dt className="text-[13px] text-foreground">{s.rotulo}</dt>
            <dd className="text-2xl font-bold tabular-nums text-foreground">{s.valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
