import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getSquad: vi.fn(), getRollup: vi.fn(), getIssues: vi.fn(), getMemberMetrics: vi.fn() }));
vi.mock('../../app/squad/api', () => ({ squadApi: mocks }));

import { useSquadStore } from '../useSquadStore';

const deA = {
  activeSquadId: 'A', configSquadId: 'A', membersSquadId: 'A', config: { squadId: 'A', rapidViewId: '1' }, rollup: { sprintId: '10' },
  issuesSnapshot: [{ key: 'A-1' }], viewingSprintId: '9', viewedRollup: { sprintId: '9' }, viewedIssuesSnapshot: [{ key: 'A-0' }],
};

beforeEach(() => {
  useSquadStore.getState().reset();
  useSquadStore.setState(deA as never);
  mocks.getSquad.mockReset().mockResolvedValue({ squadId: 'B' });
  mocks.getRollup.mockReset().mockResolvedValue({ sprintId: '20' });
  mocks.getIssues.mockReset().mockResolvedValue([{ key: 'B-1' }]);
  mocks.getMemberMetrics.mockReset().mockResolvedValue([]);
});

describe('useSquadStore: troca de squad fora do hub', () => {
  it('não leva a sprint escolhida, as issues nem o placar da squad anterior', async () => {
    const lendo = useSquadStore.getState().fetchSquad('B');
    const s = useSquadStore.getState();
    expect([s.viewingSprintId, s.viewedRollup, s.config, s.rollup]).toEqual([null, null, null, null]);
    expect(s.issuesSnapshot).toEqual([]);
    expect(s.viewedIssuesSnapshot).toEqual([]);
    await lendo;
    expect(useSquadStore.getState().rollup).toEqual({ sprintId: '20' });
  });

  it('se a leitura da squad nova falhar, a anterior também não volta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getSquad.mockRejectedValue(new Error('fora'));
    expect(await useSquadStore.getState().fetchSquad('B')).toBe(false);
    expect(useSquadStore.getState().config).toBeNull();
  });

  it('reler a mesma squad não esvazia a tela', () => {
    void useSquadStore.getState().fetchSquadDetail('A');
    expect(useSquadStore.getState().issuesSnapshot).toHaveLength(1);
    expect(useSquadStore.getState().viewingSprintId).toBe('9');
  });
});
