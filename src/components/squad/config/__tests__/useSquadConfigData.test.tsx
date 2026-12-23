import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ squadId: 'NOVA', getSquad: vi.fn(), saveSquad: vi.fn(async () => ({})) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: h.squadId }) }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ isLeadership: true }) }));
vi.mock('@/hooks/useJiraSettings', () => ({ useJiraSettings: () => ({ settings: null }) }));
vi.mock('@/app/squad/api', async (orig) => {
  const real = await orig<typeof import('@/app/squad/api')>();
  return { ...real, squadApi: { ...real.squadApi, getSquad: h.getSquad, saveSquad: h.saveSquad, getRollup: async () => null, getIssues: async () => [], getMemberMetrics: async () => [] } };
});

import { useSquadStore } from '@/store/useSquadStore';
import type { SquadConfig } from '@/lib/types';
import { useSquadConfigData } from '../useSquadConfigData';

const velha = { squadId: 'VELHA', name: 'Squad Velha', jiraProjectKey: 'VELHA', phases: [] } as unknown as SquadConfig;

describe('Configurações logo depois de trocar de squad', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSquadStore.setState({ config: velha, configSquadId: 'VELHA' });
  });

  it('não entrega a configuração da squad anterior e avisa quando a nova não carrega', async () => {
    h.getSquad.mockRejectedValue(new Error('fora'));
    const { result } = renderHook(() => useSquadConfigData());
    expect(result.current.config).toBeNull();
    await waitFor(() => expect(result.current.loadFailed).toBe(true));
  });

  it('gravar na squad nova nunca leva o nome da anterior', async () => {
    await useSquadStore.getState().saveSquadConfig('NOVA', { phases: [] });
    const [id, payload] = h.saveSquad.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(id).toBe('NOVA');
    expect(payload).not.toHaveProperty('name');
    expect(useSquadStore.getState().configSquadId).toBe('NOVA');
    expect(useSquadStore.getState().config).not.toHaveProperty('name');
  });
});
