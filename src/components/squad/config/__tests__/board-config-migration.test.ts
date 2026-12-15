import { describe, expect, it } from 'vitest';
import { describeParts, legacyOnlyParts } from '../board-config-migration';

describe('migração do quadro do navegador para a squad', () => {
  it('só leva o que o navegador tem e a squad não tem', () => {
    const shared = { quickFilters: [{ id: 1, name: 'A', query: 'x' }], swimlanes: null, swimlaneStrategy: null, columns: null };
    const legacy = {
      quickFilters: [{ id: 2, name: 'B', query: 'y' }],
      swimlanes: [{ id: 9, name: 'R', query: 'z' }],
      swimlaneStrategy: 'epics' as const,
      columns: null,
    };
    const patch = legacyOnlyParts(shared as never, legacy as never);
    expect(Object.keys(patch).sort()).toEqual(['swimlaneStrategy', 'swimlanes']);
    expect(describeParts(patch)).toBe('raias, estratégia de raias');
  });

  it('servidor sem recurso (null) leva tudo o que existe no navegador; nada guardado = nada a migrar', () => {
    expect(legacyOnlyParts(null, {})).toEqual({});
    expect(Object.keys(legacyOnlyParts(null, { swimlaneStrategy: 'none' }))).toEqual(['swimlaneStrategy']);
  });
});
