'use client';

import type { ReactNode } from 'react';
import { useEpoca } from '@/hooks/useEpoca';
import type { Epoca } from '@/lib/temporadas';
import { cn } from '@/lib/utils';

/**
 * Desenhos próprios, num quadro de 24 x 24 e pendurados pelo topo (12, 0). São decoração: cor fixa, sem tocar nos
 * tokens do tema nem nas cores de estado, e o nome "Portal Tech V&D" fica como está (guia de marca).
 */
const DESENHOS: Record<Epoca, { cores: readonly string[]; desenho: (cor: string) => ReactNode }> = {
  natal: {
    cores: ['#dc2626', '#16a34a', '#d99a1c'],
    desenho: (c) => (<><path d="M12 0v5" stroke="#94a3b8" /><rect x="10" y="4.5" width="4" height="3" rx="1" fill="#b98a2f" /><circle cx="12" cy="14.5" r="7" fill={c} /><path d="M8.2 12.4a4.4 4.4 0 0 1 2.6-2.4" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" strokeLinecap="round" /></>),
  },
  'ano-novo': {
    cores: ['#d99a1c', '#7c5cf0', '#0e9fb5'],
    desenho: (c) => (<><path d="M12 0v4" stroke="#94a3b8" /><path d="m12 3.5 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill={c} /></>),
  },
  carnaval: {
    cores: ['#7c3aed', '#e11d74', '#d99a1c', '#0d9f6e'],
    desenho: (c) => (<><path d="M12 0v5" stroke="#94a3b8" /><path d="M2.5 7.5C6 5 9.5 6 12 7.5 14.5 6 18 5 21.5 7.5c.4 6-2.5 10-6 10-1.8 0-2.7-1.7-3.5-1.7s-1.7 1.7-3.5 1.7c-3.5 0-6.4-4-6-10Z" fill={c} /><ellipse cx="7.8" cy="11.3" rx="2.2" ry="1.5" fill="#fff" fillOpacity=".9" /><ellipse cx="16.2" cy="11.3" rx="2.2" ry="1.5" fill="#fff" fillOpacity=".9" /></>),
  },
  pascoa: {
    cores: ['#e0679a', '#4f94d4', '#d99a1c', '#5aa56b'],
    desenho: (c) => (<><path d="M12 0v4" stroke="#94a3b8" /><path d="M12 3.5c3.8 0 6.5 5.6 6.5 10.2A6.5 6.5 0 0 1 12 20.5a6.5 6.5 0 0 1-6.5-6.8C5.5 9.1 8.2 3.5 12 3.5Z" fill={c} /><path d="m6 12 2.4 2 2.4-2 2.4 2 2.4-2 2.2 1.8" stroke="#fff" strokeOpacity=".85" strokeWidth="1.5" fill="none" /></>),
  },
  junina: {
    cores: ['#dc2626', '#2563eb', '#d99a1c', '#16a34a'],
    desenho: (c) => <path d="M4 0h16v20l-8-6-8 6z" fill={c} />,
  },
  criancas: {
    cores: ['#e11d48', '#2563eb', '#d99a1c', '#0d9f6e'],
    desenho: (c) => (<><circle cx="12" cy="11" r="10" fill={c} /><path d="M12 1c-4 3-4 17 0 20M12 1c4 3 4 17 0 20M2 11h20" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" fill="none" /></>),
  },
  'black-friday': {
    cores: ['#334155', '#d99a1c'],
    desenho: (c) => (<><path d="M12 0v5" stroke="#94a3b8" /><path d="M12 3.5 19 9v11.5H5V9z" fill={c} /><circle cx="12" cy="8.5" r="1.4" fill="#fff" /><path d="m9 17.5 6-6" stroke="#fff" strokeWidth="1.5" /><circle cx="9.5" cy="12.5" r="1.1" fill="#fff" /><circle cx="14.5" cy="16.5" r="1.1" fill="#fff" /></>),
  },
};

/** Símbolo da época, para ficar ao lado da marca ou da frase. */
export function SimboloDaEpoca({ className }: { className?: string }) {
  const epoca = useEpoca();
  if (!epoca) return null;
  const { cores, desenho } = DESENHOS[epoca.id];
  return (
    <svg aria-hidden="true" data-epoca={epoca.id} viewBox="0 0 24 24" fill="none" className={cn('h-5 w-5 shrink-0', className)}>
      {desenho(cores[0])}
    </svg>
  );
}

const LARGURA_DO_ARCO = 240;
/** Pontos onde cada enfeite pende, seguindo a curva do fio (parábola com 9 px de barriga). */
const PENDURADOS = [30, 90, 150, 210].map((x) => ({ x, y: 1 + 9 * (1 - ((x - 120) / 120) ** 2) }));

/** Varal logo abaixo do cabeçalho da Home, de ponta a ponta, no espaço que já existia: não empurra nada, não recebe clique e some fora das épocas. */
export function VaralDaEpoca() {
  const epoca = useEpoca();
  if (!epoca) return null;
  const { cores, desenho } = DESENHOS[epoca.id];
  return (
    <svg aria-hidden="true" data-testid="varal-da-epoca" className="pointer-events-none absolute left-1/2 top-0 h-7 w-screen -translate-x-1/2">
      <defs>
        <pattern id="varal-da-epoca" width={LARGURA_DO_ARCO} height="28" patternUnits="userSpaceOnUse">
          <path d="M0 1Q120 19 240 1" fill="none" className="stroke-muted-foreground/50" />
          {PENDURADOS.map(({ x, y }, i) => (
            <g key={x} transform={`translate(${x - 8.4} ${y}) scale(.7)`}>{desenho(cores[i % cores.length])}</g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="28" fill="url(#varal-da-epoca)" />
    </svg>
  );
}

/** Etiqueta com a frase da época, junto dos avisos da saudação. */
export function FraseDaEpoca() {
  const epoca = useEpoca();
  if (!epoca) return null;
  return (
    <li className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-card px-3 font-semibold text-foreground">
      <SimboloDaEpoca className="h-4 w-4" />
      {epoca.frase}
    </li>
  );
}
