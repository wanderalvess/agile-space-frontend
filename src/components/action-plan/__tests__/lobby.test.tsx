import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionPlanBoard, ActionPlanTask } from '../../../lib/types';

const h = vi.hoisted(() => ({
  push: vi.fn(),
  api: { listBoardsBySquad: vi.fn(), listTasks: vi.fn(), createBoard: vi.fn() },
  user: { userProfile: { id: 'me', name: 'Ana Souza' } as { id: string; name: string } | null, requestIdentity: vi.fn() },
  squad: { squadId: 'PHOENIX', squadName: 'Phoenix' },
  memberships: { memberships: null as unknown },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('../../../context/UserContext', () => ({ useUserContext: () => h.user }));
vi.mock('../../../hooks/useActiveSquad', () => ({ useActiveSquad: () => h.squad }));
vi.mock('../../../hooks/useMyMemberships', () => ({ useMyMemberships: () => ({ memberships: h.memberships.memberships, settled: true, stale: null, refresh: vi.fn() }) }));
vi.mock('../../../app/action-plan/api', () => ({ actionPlanApi: h.api }));
vi.mock('../../page', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../page')>();
  return { ...real, PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock('../../rituals/RitualTabs', () => ({ RitualTabs: () => null }));
// O Select do Radix não abre no jsdom: um <select> nativo exercita a mesma lógica de opções.
vi.mock('../../room-kit/SelectField', () => ({
  SelectField: ({ value, onChange, options, ...rest }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; 'aria-label'?: string }) => (
    <select aria-label={rest['aria-label']} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}));

import ActionPlanHubPage from '../../../app/action-plan/page';

beforeAll(() => {
  window.matchMedia = window.matchMedia || ((q: string) => ({ matches: false, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) as unknown as MediaQueryList);
  (globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
});

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/action-plan');
  h.push.mockClear();
  h.user.requestIdentity.mockClear();
  Object.values(h.api).forEach((f) => f.mockReset());
  h.user.userProfile = { id: 'me', name: 'Ana Souza' };
  h.squad = { squadId: 'PHOENIX', squadName: 'Phoenix' };
  h.memberships.memberships = null;
  h.api.listTasks.mockResolvedValue([]);
});
afterEach(cleanup);

const plan = (over: Partial<ActionPlanBoard> = {}): ActionPlanBoard => ({
  id: '9b2e41d8-6c37-4f5a-8d10-2a7c5e93b0f4', creatorId: 'u1', title: 'Redesenho do onboarding', team: 'PHOENIX', squadId: 'PHOENIX', createdAt: '2026-10-16T10:00:00Z', isPublic: true, ...over,
});
const act = (id: string, status: ActionPlanTask['status']): ActionPlanTask => ({
  id, boardId: 'b', what: id, why: '', where: '', when: '', who: '', how: '', howMuch: '', status, createdAt: '', updatedAt: '', authorId: 'u', order: 0,
});

describe('hub do Plano de ação', () => {
  it('o Guia mostra as sete perguntas do 5W2H, inclusive Who, How e How Much', async () => {
    h.api.listBoardsBySquad.mockResolvedValue([]);
    render(<ActionPlanHubPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Guia' }));
    const section = screen.getByRole('region', { name: 'Como funciona' });
    for (const name of ['O quê (What)', 'Por quê (Why)', 'Onde (Where)', 'Quando (When)', 'Quem (Who)', 'Como (How)', 'Quanto (How Much)']) {
      expect(within(section).getByText(name)).toBeTruthy();
    }
    expect(within(section).getAllByRole('listitem')).toHaveLength(7);
    await waitFor(() => expect(h.api.listBoardsBySquad).toHaveBeenCalledWith('PHOENIX'));
  });

  it('lista os planos da squad, o último com a contagem de ações, e abre pelo botão', async () => {
    h.api.listBoardsBySquad.mockResolvedValue([
      plan({ id: 'old', title: 'Preparar a migração', createdAt: '2026-09-02T10:00:00Z', isPublic: false }),
      plan({ id: 'new', title: 'Redesenho do onboarding' }),
    ]);
    h.api.listTasks.mockResolvedValue([act('1', 'done'), act('2', 'todo'), act('3', 'blocked')]);
    render(<ActionPlanHubPage />);

    const table = await screen.findByRole('table', { name: 'Planos da squad' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    // o mais novo vem primeiro, mesmo que o servidor devolva em outra ordem
    expect(within(rows[0]).getByText('Redesenho do onboarding')).toBeTruthy();
    expect(within(rows[1]).getByText('Só convidados')).toBeTruthy();

    const latest = await screen.findByRole('region', { name: 'Andamento do último plano' });
    expect(within(latest).getByText('1 de 3')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Último plano' }).textContent).toContain('1 de 3 concluídas');
    expect(within(latest).getByRole('progressbar', { name: 'Ações concluídas' }).getAttribute('aria-valuenow')).toBe('33');
    expect(h.api.listTasks).toHaveBeenCalledWith('new');

    fireEvent.click(within(rows[1]).getByRole('button', { name: /Abrir Preparar a migração/ }));
    expect(h.push).toHaveBeenCalledWith('/action-plan/old');
  });

  it('busca por nome na lista', async () => {
    h.api.listBoardsBySquad.mockResolvedValue([plan({ id: 'a', title: 'Alpha' }), plan({ id: 'b', title: 'Beta migração', createdAt: '2026-09-02T10:00:00Z' })]);
    render(<ActionPlanHubPage />);
    await screen.findByRole('table', { name: 'Planos da squad' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nome' }), { target: { value: 'MIGRACAO' } });
    const table = screen.getByRole('table', { name: 'Planos da squad' });
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByText('Beta migração')).toBeTruthy();
  });

  it('entrar por link extrai o ID e avisa que reconheceu', async () => {
    h.api.listBoardsBySquad.mockResolvedValue([]);
    render(<ActionPlanHubPage />);
    const input = screen.getByRole('textbox', { name: 'Entrar com o código ou link' });
    expect((screen.getByRole('button', { name: 'Entrar' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: 'https://portal.espacoagil.com.br/action-plan/9B2E41D8-6C37-4F5A-8D10-2A7C5E93B0F4' } });
    expect(screen.getByText(/Código reconhecido no link/).textContent).toContain('9b2e41d8-6c37-4f5a-8d10-2a7c5e93b0f4');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(h.push).toHaveBeenCalledWith('/action-plan/9b2e41d8-6c37-4f5a-8d10-2a7c5e93b0f4');
  });

  it('erro da lista mostra "Tentar de novo" e o início continua disponível', async () => {
    h.api.listBoardsBySquad.mockRejectedValueOnce(new Error('queda'));
    render(<ActionPlanHubPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Não foi possível carregar os planos');
    expect(screen.getByRole('button', { name: /Novo plano/ })).toBeTruthy();

    h.api.listBoardsBySquad.mockResolvedValueOnce([plan()]);
    fireEvent.click(within(alert).getByRole('button', { name: /Tentar de novo/ }));
    await screen.findByRole('table', { name: 'Planos da squad' });
    expect(h.api.listBoardsBySquad).toHaveBeenCalledTimes(2);
  });

  it('o histórico deste navegador continua como atalho quando o servidor falha', async () => {
    window.localStorage.setItem('agileSpace_rooms_meta', JSON.stringify([{ roomId: 'local-1', type: 'action_plan', title: 'Plano aberto aqui', team: 'X', createdAt: '2026-10-01T10:00:00Z' }]));
    h.api.listBoardsBySquad.mockRejectedValue(new Error('queda'));
    render(<ActionPlanHubPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os planos');
    fireEvent.click(screen.getByRole('tab', { name: 'Abertos neste navegador 1' }));
    const table = screen.getByRole('table', { name: 'Planos da squad' });
    expect(within(table).getByText('Plano aberto aqui')).toBeTruthy();
    expect(within(table).getByText('Neste navegador')).toBeTruthy();
  });

  it('sem squad ativa não há lista, mas criar e entrar por ID seguem', async () => {
    h.squad = { squadId: '', squadName: '' };
    render(<ActionPlanHubPage />);
    expect(await screen.findByText('Escolha uma squad para ver os planos')).toBeTruthy();
    expect(h.api.listBoardsBySquad).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Novo plano/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver minhas squads' }).getAttribute('href')).toBe('/squad');
  });

  it('plano vazio explica o que vai aparecer', async () => {
    h.api.listBoardsBySquad.mockResolvedValue([]);
    render(<ActionPlanHubPage />);
    expect(await screen.findByText('Nenhum plano ainda')).toBeTruthy();
    expect(screen.getByText(/Os planos da squad aparecem aqui/)).toBeTruthy();
    expect(screen.getByText('Nada ao vivo agora')).toBeTruthy();
  });
});

describe('criar plano', () => {
  const open = async () => {
    h.api.listBoardsBySquad.mockResolvedValue([]);
    render(<ActionPlanHubPage />);
    await waitFor(() => expect(h.api.listBoardsBySquad).toHaveBeenCalled());
    fireEvent.click(screen.getAllByRole('button', { name: /Novo plano/ })[0]);
    return screen.findByRole('dialog');
  };

  it('sem perfil pede a identidade antes de abrir a janela', () => {
    h.user.userProfile = null;
    h.api.listBoardsBySquad.mockResolvedValue([]);
    render(<ActionPlanHubPage />);
    fireEvent.click(screen.getAllByRole('button', { name: /Novo plano/ })[0]);
    expect(h.user.requestIdentity).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('título vazio é erro no campo, não toast', async () => {
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));
    expect(within(dialog).getByText('Dê um título para o plano.')).toBeTruthy();
    expect(h.api.createBoard).not.toHaveBeenCalled();
  });

  it('cria ligado à squad pelo ID, público por padrão, e vai para o plano', async () => {
    h.api.createBoard.mockResolvedValue({ id: 'novo-id' });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Título do plano'), { target: { value: '  Execução do novo checkout ' } });
    expect((within(dialog).getByLabelText('Squad') as HTMLInputElement).value).toBe('Phoenix');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));

    await waitFor(() => expect(h.push).toHaveBeenCalledWith('/action-plan/novo-id'));
    expect(h.api.createBoard).toHaveBeenCalledWith({
      title: 'Execução do novo checkout',
      team: 'PHOENIX',
      squadId: 'PHOENIX',
      sprintId: undefined,
      isPublic: true,
      participantIds: ['me'],
    });
    // continua como atalho neste navegador
    const meta = JSON.parse(window.localStorage.getItem('agileSpace_rooms_meta') ?? '[]');
    expect(meta[0]).toMatchObject({ roomId: 'novo-id', type: 'action_plan', title: 'Execução do novo checkout', team: 'Phoenix' });
  });

  it('"Só quem eu convidar" cria um plano privado', async () => {
    h.api.createBoard.mockResolvedValue({ id: 'priv' });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Título do plano'), { target: { value: 'Privado' } });
    fireEvent.click(within(dialog).getByRole('switch'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));
    await waitFor(() => expect(h.api.createBoard).toHaveBeenCalled());
    expect(h.api.createBoard.mock.calls[0][0]).toMatchObject({ isPublic: false });
  });

  it('vindo do ciclo da sprint: avisa, liga a sprint e a squad da URL', async () => {
    window.history.replaceState({}, '', '/action-plan?sprintId=S42&squad=PHOENIX');
    h.api.createBoard.mockResolvedValue({ id: 'ciclo' });
    const dialog = await open();
    expect(within(dialog).getByText('Vindo do ciclo da sprint.')).toBeTruthy();
    expect((within(dialog).getByLabelText('Sprint') as HTMLInputElement).value).toBe('S42');
    fireEvent.change(within(dialog).getByLabelText('Título do plano'), { target: { value: 'Ações da Sprint 42' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));
    await waitFor(() => expect(h.api.createBoard).toHaveBeenCalled());
    expect(h.api.createBoard.mock.calls[0][0]).toMatchObject({ sprintId: 'S42', squadId: 'PHOENIX', team: 'PHOENIX' });
  });

  it('falha do servidor fica na própria janela, com o título mantido', async () => {
    h.api.createBoard.mockRejectedValue(new Error('queda'));
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Título do plano'), { target: { value: 'Meu plano' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Não foi possível criar o plano agora.');
    expect((within(dialog).getByLabelText('Título do plano') as HTMLInputElement).value).toBe('Meu plano');
    expect(h.push).not.toHaveBeenCalled();
  });

  it('perfil sem ID não cria', async () => {
    h.user.userProfile = { id: '', name: 'Sem ID' };
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Título do plano'), { target: { value: 'Plano' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Não foi possível identificar seu perfil.');
    expect(h.api.createBoard).not.toHaveBeenCalled();
  });

  it('com mais de uma squad no vínculo, a pessoa escolhe a squad', async () => {
    h.memberships.memberships = {
      memberships: [
        { projectId: 'PHOENIX', projectName: 'Phoenix' },
        { projectId: 'ATLAS', projectName: 'Atlas' },
      ],
    };
    h.api.createBoard.mockResolvedValue({ id: 'x' });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Squad'), { target: { value: 'ATLAS' } });
    fireEvent.change(within(dialog).getByLabelText('Título do plano'), { target: { value: 'Plano da Atlas' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar plano' }));
    await waitFor(() => expect(h.api.createBoard).toHaveBeenCalled());
    expect(h.api.createBoard.mock.calls[0][0]).toMatchObject({ squadId: 'ATLAS', team: 'ATLAS' });
  });
});

describe('hub: origem e contagens do servidor (V78)', () => {
  const novo = (over: Partial<ActionPlanBoard>) => plan({ sourceType: 'MANUAL', sourceId: null, sourceTitle: null, tasksTotal: 0, tasksDone: 0, ...over });
  const LIST = [
    novo({ id: 'radar', title: 'Plano do radar', createdAt: '2026-10-16T10:00:00Z', sourceType: 'HEALTH_CHECK', sourceId: 'hc1', sourceTitle: 'Sprint 42', tasksTotal: 5, tasksDone: 2 }),
    novo({ id: 'retro', title: 'Plano da retro', createdAt: '2026-10-10T10:00:00Z', sourceType: 'RETRO', sourceId: 'r1', sourceTitle: 'Retro de outubro', tasksTotal: 3, tasksDone: 3 }),
    novo({ id: 'mao', title: 'Plano à mão', createdAt: '2026-10-01T10:00:00Z', tasksTotal: 0, tasksDone: 0 }),
  ];
  const rowsOf = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);

  it('mostra a origem (com o título da sessão) e as ações concluídas com barra em cada plano', async () => {
    h.api.listBoardsBySquad.mockResolvedValue(LIST);
    render(<ActionPlanHubPage />);
    const table = await screen.findByRole('table', { name: 'Planos da squad' });
    expect(within(table).getByRole('columnheader', { name: 'Origem' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Ações concluídas' })).toBeTruthy();
    const [radar, retro, mao] = rowsOf(table);
    expect(radar.textContent).toContain('Radar de clima');
    expect(radar.textContent).toContain('Sprint 42');
    expect(radar.textContent).toContain('2 de 5');
    expect(within(radar).getByRole('progressbar', { name: /Ações concluídas de Plano do radar/ }).getAttribute('aria-valuenow')).toBe('40');
    expect(retro.textContent).toContain('Retro');
    expect(retro.textContent).toContain('3 de 3');
    expect(mao.textContent).toContain('Manual');
    expect(mao.textContent).toContain('0 de 0');
  });

  it('o último plano usa as contagens da lista e não lê as ações', async () => {
    h.api.listBoardsBySquad.mockResolvedValue(LIST);
    render(<ActionPlanHubPage />);
    const latest = await screen.findByRole('region', { name: 'Andamento do último plano' });
    expect(within(latest).getByText('2 de 5')).toBeTruthy();
    expect(within(latest).getByRole('progressbar', { name: 'Ações concluídas' }).getAttribute('aria-valuenow')).toBe('40');
    expect(within(latest).getByText('Abertas')).toBeTruthy();
    expect(h.api.listTasks).not.toHaveBeenCalled();
  });

  it('filtro por origem', async () => {
    h.api.listBoardsBySquad.mockResolvedValue(LIST);
    render(<ActionPlanHubPage />);
    const table = await screen.findByRole('table', { name: 'Planos da squad' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por origem' }), { target: { value: 'RETRO' } });
    expect(rowsOf(table)).toHaveLength(1);
    expect(rowsOf(table)[0].textContent).toContain('Plano da retro');
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por origem' }), { target: { value: 'MANUAL' } });
    expect(rowsOf(table)[0].textContent).toContain('Plano à mão');
  });

  it('filtros "Com ações abertas" e "Concluídos" saem das contagens', async () => {
    h.api.listBoardsBySquad.mockResolvedValue(LIST);
    render(<ActionPlanHubPage />);
    const table = await screen.findByRole('table', { name: 'Planos da squad' });
    fireEvent.click(screen.getByRole('button', { name: 'Com ações abertas 1' }));
    expect(rowsOf(table).map((r) => r.textContent)).toEqual([expect.stringContaining('Plano do radar')]);
    fireEvent.click(screen.getByRole('button', { name: 'Concluídos 1' }));
    expect(rowsOf(table).map((r) => r.textContent)).toEqual([expect.stringContaining('Plano da retro')]);
  });

  it('filtro sem resultado oferece limpar os filtros', async () => {
    h.api.listBoardsBySquad.mockResolvedValue(LIST);
    render(<ActionPlanHubPage />);
    await screen.findByRole('table', { name: 'Planos da squad' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por origem' }), { target: { value: 'BRAINSTORMING' } });
    expect(screen.getByText('Nenhum plano neste filtro')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(rowsOf(screen.getByRole('table', { name: 'Planos da squad' }))).toHaveLength(3);
  });

  it('backend antigo (sem origem nem contagens): sem as colunas nem os filtros, e o último plano lê as ações', async () => {
    h.api.listBoardsBySquad.mockResolvedValue([plan({ id: 'old', title: 'Plano antigo' })]);
    h.api.listTasks.mockResolvedValue([act('1', 'done'), act('2', 'todo')]);
    render(<ActionPlanHubPage />);
    const table = await screen.findByRole('table', { name: 'Planos da squad' });
    expect(within(table).queryByRole('columnheader', { name: 'Origem' })).toBeNull();
    expect(within(table).queryByRole('columnheader', { name: 'Ações concluídas' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Filtrar por origem' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Filtrar por andamento' })).toBeNull();
    const latest = await screen.findByRole('region', { name: 'Andamento do último plano' });
    expect(within(latest).getByText('1 de 2')).toBeTruthy();
    expect(h.api.listTasks).toHaveBeenCalledWith('old');
  });

  it('plano só deste navegador fica na aba dele, com "—" na origem e nas contagens', async () => {
    window.localStorage.setItem('agileSpace_rooms_meta', JSON.stringify([{ roomId: 'local-1', type: 'action_plan', title: 'Plano aberto aqui', team: 'X', createdAt: '2026-09-01T10:00:00Z' }]));
    h.api.listBoardsBySquad.mockResolvedValue(LIST);
    render(<ActionPlanHubPage />);
    expect(rowsOf(await screen.findByRole('table', { name: 'Planos da squad' }))).toHaveLength(3);
    fireEvent.click(screen.getByRole('tab', { name: 'Abertos neste navegador 1' }));
    const local = rowsOf(screen.getByRole('table', { name: 'Planos da squad' })).find((r) => r.textContent?.includes('Plano aberto aqui'))!;
    expect(within(local).getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });
});
