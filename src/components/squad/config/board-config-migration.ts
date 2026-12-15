/**
 * Migração da personalização do quadro que ficou no navegador (localStorage) para o servidor, que vale para a squad.
 * Pura: decide o que o navegador tem e a squad ainda não tem.
 */
import type { BoardConfig, BoardConfigPatch } from '@/lib/squad-board-config';

const PARTS: (keyof BoardConfig)[] = ['quickFilters', 'swimlanes', 'swimlaneStrategy', 'columns'];

/** Partes que existem só neste navegador. Vazio = nada a migrar. */
export function legacyOnlyParts(shared: BoardConfig | null, legacy: BoardConfig): BoardConfigPatch {
  const patch: Record<string, unknown> = {};
  for (const part of PARTS) {
    const local = legacy[part];
    const remote = shared?.[part];
    if (local != null && remote == null) patch[part] = local;
  }
  return patch as BoardConfigPatch;
}

const PART_LABEL: Record<keyof BoardConfig, string> = {
  quickFilters: 'filtros rápidos',
  swimlanes: 'raias',
  swimlaneStrategy: 'estratégia de raias',
  columns: 'limites de WIP',
};

export function describeParts(patch: BoardConfigPatch): string {
  return (Object.keys(patch) as (keyof BoardConfig)[]).map((p) => PART_LABEL[p]).join(', ');
}
