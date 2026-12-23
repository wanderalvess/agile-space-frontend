import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ memberships: [] as unknown[], refresh: vi.fn(), refreshSession: vi.fn(async () => {}), toast: vi.fn(), authFetch: vi.fn() }));
vi.mock('@/hooks/useMyMemberships', () => ({ useMyMemberships: () => ({ memberships: { memberships: h.memberships }, refresh: h.refresh }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ refreshSession: h.refreshSession }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock('@/lib/auth-client', () => ({ authFetch: h.authFetch }));

import { RowCargo } from '../RowCargo';

const link = (id: string, roleName: string, over: Record<string, unknown> = {}) => ({
  projectId: id, projectName: `Squad ${id}`, roleName, roleKey: '', leadership: false, direct: true, scope: 'SQUAD', source: 'JIRA',
  roles: [{ roleName, roleKey: '', leadership: false, source: 'JIRA', primary: true }], ...over,
});
const renderRow = () => render(<RowCargo open onToggle={() => {}} cargo="Analista de QA" leadership={false} onNavigate={() => {}} />);

describe('Cargo: trocar entre DEV e QA', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.memberships = [];
    h.authFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
  });

  it('quem é QA vira DEV na hora, sem chamado', async () => {
    h.memberships = [link('p1', 'QA')];
    renderRow();
    expect(screen.queryByRole('form', { name: 'Pedir ajuste do cargo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Desenvolvedor(a)' }));
    await waitFor(() => expect(h.refreshSession).toHaveBeenCalled());
    const [url, init] = h.authFetch.mock.calls[0];
    expect(url).toMatch(/\/squads\/p1\/team\/meu-papel$/);
    expect(init).toMatchObject({ method: 'PATCH', body: JSON.stringify({ roleName: 'Developer' }) });
    expect(h.refresh).toHaveBeenCalled();
  });

  it('recusa do servidor aparece e nada é dado como trocado', async () => {
    h.memberships = [link('p1', 'QA')];
    h.authFetch.mockResolvedValue({ ok: false, status: 409, json: async () => ({ message: 'Você tem papel de liderança nesta squad' }) });
    renderRow();
    fireEvent.click(screen.getByRole('button', { name: 'Desenvolvedor(a)' }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive', description: 'Você tem papel de liderança nesta squad' })));
    expect(h.refreshSession).not.toHaveBeenCalled();
  });

  it('liderança, outro papel ou acesso derivado: só o pedido ao Suporte', () => {
    h.memberships = [
      link('p1', 'QA', { leadership: true }),
      link('p2', 'Product Owner'),
      link('p3', 'QA', { direct: false, scope: 'TRIBE' }),
      link('p4', 'QA', { roles: [{ roleName: 'QA', leadership: false }, { roleName: 'Tech Lead', leadership: false }] }),
    ];
    renderRow();
    expect(screen.queryByRole('button', { name: 'Desenvolvedor(a)' })).toBeNull();
    expect(screen.getByRole('form', { name: 'Pedir ajuste do cargo' })).toBeTruthy();
  });
});
