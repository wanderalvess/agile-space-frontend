'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { FOCUS_RING } from '@/components/room-kit/tokens';
import { anoDoNosso, fogo } from '@/lib/nosso-ano';
import { cn } from '@/lib/utils';
import { linkNossoAno } from './useNossoAno';

const nunca = () => () => {};

/** Entrada na saudação da Home, de 15/12 a 15/1. */
export function ChipNossoAno() {
  const ano = useSyncExternalStore(nunca, () => anoDoNosso(new Date()), () => null);
  if (!ano) return null;
  return (
    <li>
      <Link href={linkNossoAno('', ano)} className={cn('inline-flex h-7 items-center gap-1.5 rounded-full border border-primary/40 bg-card px-3 font-semibold text-foreground transition-colors hover:bg-muted/60', FOCUS_RING)}>
        <svg aria-hidden="true" viewBox="0 0 28 28" className="h-3.5 w-3.5 text-primary"><path d={fogo(14, 14, 13, 10)} stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" /></svg>
        Nosso {ano}
      </Link>
    </li>
  );
}
