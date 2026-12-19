import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
let pathname = '/squad';
let leadership = true;
let canApprove = false;

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/context/UserContext', () => ({
  useUserContext: () => ({ isLeadership: leadership, isInitializing: false, userProfile: { role: 'dev' } }),
}));
vi.mock('@/store/useSquadStore', () => ({
  useSquadStore: (sel: (s: unknown) => unknown) => sel({ config: null, rollup: null, isSyncing: false, fetchSquad: vi.fn() }),
}));
vi.mock('../useSquadSync', () => ({ useSquadSync: () => vi.fn() }));
let linkState: { status: string; squadId?: string; squadName?: string } = { status: 'idle' };
vi.mock('../useSquadFromLink', () => ({ useSquadFromLink: () => ({ state: linkState, dismiss: vi.fn() }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'DDW', squadName: 'DDW', roleName: '' }) }));
vi.mock('@/components/squad/shell/ImportOtherSquad', () => ({ useImportOtherSquad: () => ({ canImport: false, openDialog: () => {}, dialog: null }) }));
vi.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
vi.mock('@/components/layout/AppFooter', () => ({ AppFooter: () => null }));
vi.mock('@/components/approvals/useSquadLinkRequests', () => ({
  useApprovalAccess: () => ({ loaded: true, access: { canApprove } }),
  useSquadLinkRequests: () => ({ pendingCount: canApprove ? 3 : null }),
}));
vi.mock('@/app/room/jira-publish-api', () => ({
  jiraPublishApi: {
    squadQueue: vi.fn().mockResolvedValue({
      jobs: [
        { id: '1', status: 'ERROR', steps: [] },
        { id: '2', status: 'ERROR', steps: [] },
        { id: '3', status: 'DONE', steps: [] },
      ],
    }),
  },
}));

import { SquadShell } from '../SquadShell';

beforeEach(() => {
  push.mockReset();
  pathname = '/squad';
  leadership = true;
  canApprove = false;
  linkState = { status: 'idle' };
});
afterEach(cleanup);

const areaTabs = () => within(screen.getByRole('tablist', { name: 'Áreas da squad' })).getAllByRole('tab').map((t) => t.textContent);

describe('casca da Squad: abas de área por papel', () => {
  it('liderança vê as seis áreas', () => {
    render(<SquadShell area="resumo"><p>conteudo</p></SquadShell>);
    expect(areaTabs()).toEqual(['Resumo', 'Quadro', 'Cronograma', 'Métricas', 'Pessoas', 'Configurações']);
    expect(screen.getByRole('tab', { name: 'Resumo' }).getAttribute('aria-selected')).toBe('true');
  });

  it('quem não lidera não vê Configurações', () => {
    leadership = false;
    render(<SquadShell area="quadro"><p>conteudo</p></SquadShell>);
    expect(areaTabs()).toEqual(['Resumo', 'Quadro', 'Cronograma', 'Métricas', 'Pessoas']);
  });

  it('clicar numa área navega para a rota dela', () => {
    render(<SquadShell area="resumo"><p>conteudo</p></SquadShell>);
    const tab = screen.getByRole('tab', { name: 'Métricas' });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    expect(push).toHaveBeenCalledWith('/squad/metricas', { scroll: false });
  });

  it('hideTabs esconde as abas (pessoa sem squad)', () => {
    render(<SquadShell area="resumo" hideTabs><p>conteudo</p></SquadShell>);
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});

describe('casca da Squad: cabeçalho', () => {
  it('Pessoas e Configurações têm a mesma identidade e o mesmo Sincronizar, sem seletor de sprint', () => {
    pathname = '/squad/pessoas';
    render(<SquadShell area="pessoas"><p>conteudo</p></SquadShell>);
    expect(screen.getByRole('heading', { level: 1, name: 'DDW' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sincronizar com o Jira' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mais ações' })).toBeTruthy();
    expect(screen.queryByLabelText('Escolher a sprint')).toBeNull();
  });
});

describe('casca da Squad: menu de seção', () => {
  it('Pessoas (liderança): quatro seções (Avisos foi para Configurações), a ativa marcada e o contador de Pedidos', () => {
    pathname = '/squad/pessoas/pedidos';
    canApprove = true;
    render(<SquadShell area="pessoas"><p>conteudo</p></SquadShell>);
    const nav = screen.getByRole('navigation', { name: 'Seções de Pessoas' });
    expect(within(nav).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/squad/pessoas',
      '/squad/pessoas/capacidade',
      '/squad/pessoas/acompanhamento',
      '/squad/pessoas/pedidos',
    ]);
    expect(within(nav).getByRole('link', { name: /Pedidos/ }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByLabelText('3 pedidos pendentes')).toBeTruthy();
  });

  it('Pessoas (sem liderança): só o Time', () => {
    leadership = false;
    pathname = '/squad/pessoas';
    render(<SquadShell area="pessoas"><p>conteudo</p></SquadShell>);
    const nav = screen.getByRole('navigation', { name: 'Seções de Pessoas' });
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Time']);
  });

  it('Configurações: sete seções e o contador de envios com erro no Jira', async () => {
    pathname = '/squad/configuracoes';
    render(<SquadShell area="configuracoes"><p>conteudo</p></SquadShell>);
    const nav = screen.getByRole('navigation', { name: 'Seções de Configurações' });
    expect(within(nav).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/squad/configuracoes/jira',
      '/squad/configuracoes/sub-tarefas',
      '/squad/configuracoes/fases',
      '/squad/configuracoes/cerimonias',
      '/squad/configuracoes/quadro',
      '/squad/configuracoes/datas',
      '/squad/configuracoes/avisos',
    ]);
    expect(await within(nav).findByLabelText('2 envios com erro')).toBeTruthy();
  });

  it('Configurações para quem não lidera: aviso no lugar do conteúdo', () => {
    leadership = false;
    pathname = '/squad/configuracoes';
    render(<SquadShell area="configuracoes"><p>conteudo</p></SquadShell>);
    expect(screen.getByText(/Só a liderança da squad altera as configurações da squad DDW/)).toBeTruthy();
    expect(screen.queryByText('conteudo')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Seções de Configurações' })).toBeNull();
  });

  it('áreas sem seções não têm menu lateral', () => {
    render(<SquadShell area="quadro"><p>conteudo</p></SquadShell>);
    expect(screen.queryByRole('navigation', { name: /Seções/ })).toBeNull();
    expect(screen.getByText('conteudo')).toBeTruthy();
  });
});

describe('casca da Squad: squad do link', () => {
  it('trocou para a squad do link: avisa e mostra o conteúdo', () => {
    linkState = { status: 'switched', squadId: 'ALFA', squadName: 'Squad ALFA' };
    render(<SquadShell area="configuracoes"><p>conteudo</p></SquadShell>);
    expect(screen.getByText(/Abrimos a squad do link que você seguiu/).textContent).toContain('Você está na squad Squad ALFA');
    expect(screen.getByText('conteudo')).toBeTruthy();
  });

  it('link de squad que não é da pessoa: não mostra o conteúdo da squad ativa', () => {
    linkState = { status: 'not-member', squadId: 'GAMA' };
    render(<SquadShell area="configuracoes"><p>conteudo</p></SquadShell>);
    expect(screen.getByRole('alert').textContent).toContain('Você não faz parte da squad GAMA');
    expect(screen.queryByText('conteudo')).toBeNull();
  });

  it('trocando de squad: segura o conteúdo e não mostra o bloqueio de liderança', () => {
    leadership = false;
    linkState = { status: 'switching', squadId: 'ALFA' };
    render(<SquadShell area="configuracoes"><p>conteudo</p></SquadShell>);
    expect(screen.queryByText('conteudo')).toBeNull();
    expect(screen.queryByText(/Só a liderança da squad altera/)).toBeNull();
  });

  it('quem não lidera vê de qual squad são as configurações e onde ficam os seus avisos', () => {
    leadership = false;
    render(<SquadShell area="configuracoes"><p>conteudo</p></SquadShell>);
    expect(screen.getByText(/Só a liderança da squad altera as configurações da squad DDW/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Meu espaço › Notificações' }).getAttribute('href')).toBe('/workspace?aba=conta&sub=notificacoes');
  });
});
