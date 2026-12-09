'use client';

import React, { useRef } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/components/room-kit/tokens';

/** Larguras relativas (fr) de Entrada, Spec e Saída. */
export const DEFAULT_COLS: readonly [number, number, number] = [1, 1.2, 1];
export const MIN_COL = 0.35;
export const COL_STORAGE_KEY = 'agileSpace_jolt_colunas';

/** Move a divisória `index` (entre o painel `index` e o seguinte) por `dxPx`, sem deixar nenhum painel menor que o mínimo. */
export function moveDivider(cols: readonly number[], index: 0 | 1, dxPx: number, containerPx: number): [number, number, number] {
  const total = cols[0] + cols[1] + cols[2];
  const next = [cols[0], cols[1], cols[2]];
  const d = (dxPx / Math.max(1, containerPx - 20)) * total;
  let left = next[index] + d;
  let right = next[index + 1] - d;
  if (left < MIN_COL) {
    right -= MIN_COL - left;
    left = MIN_COL;
  }
  if (right < MIN_COL) {
    left -= MIN_COL - right;
    right = MIN_COL;
  }
  next[index] = Math.max(MIN_COL, left);
  next[index + 1] = Math.max(MIN_COL, right);
  return [next[0], next[1], next[2]];
}

export function readStoredCols(): [number, number, number] | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(COL_STORAGE_KEY) ?? 'null');
    if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= MIN_COL && n <= 8)) {
      return [parsed[0], parsed[1], parsed[2]];
    }
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return null;
}

export function storeCols(cols: readonly number[]): void {
  try {
    window.localStorage.setItem(COL_STORAGE_KEY, JSON.stringify(cols));
  } catch {
    /* só uma conveniência: sem armazenamento, volta ao padrão na próxima visita */
  }
}

/**
 * Divisória arrastável entre dois painéis (só em telas largas, onde os três ficam lado a lado). Setas mexem de 24 em 24 px;
 * duplo clique volta às larguras padrão.
 */
export function ColumnDivider({
  index, hidden, onDrag, onReset,
}: { index: 0 | 1; hidden: boolean; onDrag: (index: 0 | 1, dxPx: number) => void; onReset: () => void }) {
  const lastX = useRef<number | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={index === 0 ? 'Ajustar largura entre Entrada e Spec' : 'Ajustar largura entre Spec e Saída'}
      tabIndex={0}
      onPointerDown={(e) => {
        lastX.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (lastX.current === null) return;
        const dx = e.clientX - lastX.current;
        lastX.current = e.clientX;
        if (dx !== 0) onDrag(index, dx);
      }}
      onPointerUp={() => {
        lastX.current = null;
      }}
      onPointerCancel={() => {
        lastX.current = null;
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onDrag(index, -24);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onDrag(index, 24);
        }
      }}
      title="Arraste para ajustar a largura. Duplo clique restaura."
      className={cn('group hidden w-2.5 cursor-col-resize touch-none items-center justify-center rounded-md xl:flex', hidden && 'xl:hidden', FOCUS_RING)}
    >
      <span aria-hidden="true" className="h-9 w-[3px] rounded-full bg-border transition-colors group-hover:bg-primary/60 group-focus-visible:bg-primary" />
    </div>
  );
}
