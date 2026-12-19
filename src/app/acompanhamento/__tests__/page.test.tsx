import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Acompanhamento, PersonHours, SquadHours } from '../api';

const api = vi.hoisted(() => ({ get: vi.fn() }));
const chatApiMock = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), remove: vi.fn(), test: vi.fn() }));
const avisosApiMock = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), sendNow: vi.fn() }));
const designadosApiMock = vi.hoisted(() => ({ list: vi.fn(), add: vi.fn(), remove: vi.fn(), acesso: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), switchProject: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
const copy = vi.hoisted(() => vi.fn());
const profile = vi.hoisted(() => ({ role: 'MEMBER' }));

vi.mock('../api', async (orig) => ({ ...(await orig<typeof import('../api')>()), acompanhamentoApi: api, chatApi: chatApiMock, avisosApi: avisosApiMock, designadosApi: designadosApiMock }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: nav.push }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ switchProject: nav.switchProject }) }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ userProfile: { role: profile.role } }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'DDWMISSI', squadName: 'DDWMISSI' }) }));
vi.mock('@/lib/copy-to-clipboard', () => ({ copyToClipboard: copy }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/page/PageShell', () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/page/PageHeader', () => ({
  PageHeader: ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) => <header><h1>{title}</h1><p>{subtitle}</p>{actions}</header>,
}));

import AcompanhamentoPage from '../page';
import { resetDesignatedAccess } from '@/hooks/useDesignatedAccess';

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09'];

const person = (name: string, hours: Array<number | null>, extra: Partial<PersonHours> = {}): PersonHours => ({
  accountId: name.toLowerCase(),
  name,
  capacityHoursPerDay: null,
  hours,
  total: hours.reduce<number>((a, h) => a + (h ?? 0), 0),
  habit: 'DAILY',
  zeroStreak: 0,
  byType: [],
  sprint: null,
  soleOwnerOf: [],
  marks: [],
  ...extra,
});

const squad = (id: string, people: PersonHours[], extra: Partial<SquadHours> = {}): SquadHours => ({
  squadId: id,
  name: id,
  jiraProjectKey: id,
  status: 'OK',
  asOf: '2026-12-10T08:12:00-03:00',
  message: null,
  people,
  outsiders: null,
  byType: [],
  sprint: null,
  risks: [],
  trend: null,
  progress: null,
  holidays: [],
  ...extra,
});

const payload = (squads: SquadHours[]): Acompanhamento => ({ generatedAt: '2026-12-10T09:00:00-03:00', zone: 'America/Sao_Paulo', days: DAYS, squads });

beforeEach(() => {
  api.get.mockReset();
  profile.role = 'MEMBER';
  chatApiMock.list.mockReset().mockResolvedValue([]);
  chatApiMock.save.mockReset();
  chatApiMock.remove.mockReset();
  chatApiMock.test.mockReset();
  avisosApiMock.get.mockReset().mockResolvedValue({ consolidate: false, squads: [] });
  avisosApiMock.save.mockReset();
  avisosApiMock.sendNow.mockReset();
  designadosApiMock.list.mockReset().mockResolvedValue([]);
  designadosApiMock.add.mockReset();
  designadosApiMock.remove.mockReset();
  designadosApiMock.acesso.mockReset().mockResolvedValue([]);
  resetDesignatedAccess();
  localStorage.setItem('agileSpace_auth_token', 'test-token');
  nav.push.mockReset();
  nav.switchProject.mockReset();
  toast.mockReset();
  copy.mockReset();
});

describe('página Acompanhamento', () => {
  it('mostra as pessoas na ordem recebida, o 0 h escrito e o selo de quem ficou sem lançamento', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6]), person('Beto Souza', [4, 0, 0], { zeroStreak: 2, capacityHoursPerDay: 6 })]),
    ]));
    render(<AcompanhamentoPage />);

    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('rowheader').textContent)).toEqual(['Ana Lima', 'Beto Souza']);
    expect(within(rows[1]).getByLabelText('qua 09/12: sem lançamento').textContent).toBe('0 h');
    expect(within(rows[1]).getByText('2 dias úteis sem lançamento')).toBeTruthy();
    expect(within(rows[1]).getByText('6 h/dia')).toBeTruthy();
    expect(screen.getByText('1 pessoa com 0 h em qua 09/12')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith(5, false);
  });

  it('horas não lidas aparecem como traço e nunca como 0 h', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [null, null, null], { habit: 'UNKNOWN' })], {
        status: 'NO_TOKEN', asOf: null, message: 'Ninguém da liderança desta squad tem o token do Jira cadastrado em Configurações.',
      }),
    ]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/token do Jira cadastrado/)).toBeTruthy();
    expect(screen.queryByText('0 h')).toBeNull();
    expect(screen.queryByText(/com 0 h em/)).toBeNull();
  });

  it('dado velho mostra o aviso com a hora e deixa tentar de novo', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])], { status: 'STALE', message: 'Não consegui ler o Jira agora.' }),
    ]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByText(/Mostrando o último dado/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(api.get).toHaveBeenLastCalledWith(5, true); // nova tentativa pede leitura nova do Jira
  });

  it('"Atualizar" pede ao servidor uma leitura nova do Jira', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    render(<AcompanhamentoPage />);
    await screen.findByText('Ana Lima');
    fireEvent.click(screen.getByRole('button', { name: /Atualizar/ }));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(5, true));
  });

  it('quem não lidera nenhuma squad vê o estado vazio com a explicação', async () => {
    api.get.mockResolvedValue(payload([]));
    render(<AcompanhamentoPage />);
    expect(await screen.findByText('Nenhuma squad para acompanhar ainda')).toBeTruthy();
  });

  it('erro de carga mostra o erro e tenta de novo', async () => {
    api.get.mockRejectedValueOnce(new Error('Sua sessão expirou. Entre de novo.')).mockResolvedValueOnce(payload([]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByText('Sua sessão expirou. Entre de novo.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByText('Nenhuma squad para acompanhar ainda')).toBeTruthy();
  });

  it('trocar para 2 semanas pede 10 dias; o filtro por squad esconde as outras', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])]),
      squad('DDWPRIME', [person('Caio Rocha', [6, 6, 6])]),
    ]));
    render(<AcompanhamentoPage />);
    await screen.findAllByRole('table');
    expect(screen.getAllByRole('table')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'DDWPRIME' }));
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByText('Caio Rocha')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2 semanas' }));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(10, false));
  });

  it('quem lidera a squad ativa abre nela, e "Todas que lidero" mostra as outras', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])]),
      squad('DDWPRIME', [person('Caio Rocha', [6, 6, 6])]),
    ]));
    avisosApiMock.get.mockResolvedValue({ consolidate: false, squads: [
      { squadId: 'DDWMISSI', key: 'DDWMISSI', name: 'DDWMISSI', hoursDigest: true, riskAlert: true },
      { squadId: 'DDWPRIME', key: 'DDWPRIME', name: 'DDWPRIME', hoursDigest: true, riskAlert: true },
    ] });
    render(<AcompanhamentoPage />);

    await waitFor(() => expect(screen.getAllByRole('table')).toHaveLength(1));
    expect(screen.getByText('Ana Lima')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Todas que lidero/ }));
    expect(screen.getAllByRole('table')).toHaveLength(2);
  });

  it('abrir o painel de outra squad troca a squad ativa e navega', async () => {
    api.get.mockResolvedValue(payload([squad('DDWPRIME', [person('Caio Rocha', [6, 6, 6])])]));
    nav.switchProject.mockResolvedValue(undefined);
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Abrir painel da squad/ }));

    await waitFor(() => expect(nav.switchProject).toHaveBeenCalledWith('DDWPRIME'));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/squad'));
  });

  it('abrir o painel da squad já ativa só navega', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Abrir painel da squad/ }));

    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/squad'));
    expect(nav.switchProject).not.toHaveBeenCalled();
  });

  it('mostra quem lançou nas tarefas da squad sem estar no cadastro', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])], { outsiders: { totalHours: 4, people: [{ name: 'Fulano de Fora', hours: 4 }] } }),
    ]));
    render(<AcompanhamentoPage />);
    expect(await screen.findByText(/Fulano de Fora \(4 h\)/)).toBeTruthy();
  });

  it('filtra as pessoas por papel; sem mais de um papel não mostra o filtro', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [
        person('Ana Lima', [6, 6, 6], { role: 'Developer' }),
        person('Beto Souza', [4, 4, 4], { role: 'QA' }),
      ]),
    ]));
    render(<AcompanhamentoPage />);

    const group = await screen.findByRole('group', { name: 'Filtrar por papel' });
    expect(screen.getByText('Ana Lima')).toBeTruthy();
    expect(screen.getByText('Beto Souza')).toBeTruthy();

    fireEvent.click(within(group).getByRole('button', { name: 'QA' }));
    expect(screen.queryByText('Ana Lima')).toBeNull();
    expect(screen.getByText('Beto Souza')).toBeTruthy();

    fireEvent.click(within(group).getByRole('button', { name: 'Todos' }));
    expect(screen.getByText('Ana Lima')).toBeTruthy();
  });

  it('com um papel só (ou sem papel na resposta) não mostra o filtro', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6], { role: 'Developer' })])]));
    render(<AcompanhamentoPage />);
    expect(await screen.findByText('Ana Lima')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Filtrar por papel' })).toBeNull();
  });

  it('mostra a mistura de tipos da squad e as entregas que dependem de uma pessoa só, com aviso de que não é avaliação', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])], {
        byType: [{ type: 'Subtarefa', hours: 12 }, { type: 'Bug', hours: 6 }],
        sprint: { name: 'Sprint 9', syncedAt: null },
        risks: [{ parentKey: 'ENT-1', parentTitle: 'Cadastro', ownerAccountId: 'ana', ownerName: 'Ana Lima', remainingHours: 16, openIssues: 2, ownerSharePercent: 100 }],
      }),
    ]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByText(/Subtarefa 12 h · Bug 6 h/)).toBeTruthy();
    expect(screen.getByText(/Entregas da sprint que dependem de uma pessoa só \(Sprint 9\)/)).toBeTruthy();
    expect(screen.getByText('ENT-1 Cadastro: 16 h restantes, 100% com Ana Lima')).toBeTruthy();
    expect(screen.getByText(/não uma avaliação/)).toBeTruthy();
  });

  it('"Detalhes" abre a pessoa com tipos, sprint e o resumo para o 1:1, e copia o texto', async () => {
    copy.mockResolvedValue(true);
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [
        person('Beto Souza', [4, 0, 0], {
          zeroStreak: 2,
          byType: [{ type: 'Bug', hours: 4 }],
          soleOwnerOf: ['ENT-1'],
          sprint: { doneIssues: 2, doneEstimateHours: 8, doneLoggedHours: 11, doneOverEstimate: 1, doneWithoutEstimate: 0, openIssues: 1, openRemainingHours: 5, openWithoutEstimate: 0 },
        }),
      ], {
        sprint: { name: 'Sprint 9', syncedAt: null },
        risks: [{ parentKey: 'ENT-1', parentTitle: 'Cadastro', ownerAccountId: 'beto', ownerName: 'Beto Souza', remainingHours: 10, openIssues: 2, ownerSharePercent: 90 }],
      }),
    ]));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Detalhes e resumo para 1:1 de Beto Souza' }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('2 tarefas entregues: estimadas em 8 h, 11 h lançadas; 1 passou do estimado')).toBeTruthy();
    expect(within(dialog).getByText('1 tarefa em aberto, 5 h restantes')).toBeTruthy();
    const text = within(dialog).getByText(/Resumo para 1:1 — Beto Souza/).textContent ?? '';
    expect(text).toContain('Horas lançadas: 4 h em 1 de 3 dias');
    expect(text).toContain('Para conversar:');
    expect(text).toContain('não produtividade');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Copiar resumo' }));
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1));
    expect(copy.mock.calls[0][0]).toContain('Resumo para 1:1 — Beto Souza');
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Resumo copiado' }));
  });

  it('sem sprint lida o detalhe diz isso, em vez de mostrar números zerados', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Detalhes e resumo para 1:1 de Ana Lima' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('A sprint desta squad ainda não foi lida.')).toBeTruthy();
  });

  it('feriado e ausência aparecem escritos, sem o laranja de 0 h, e saem do selo de quem ficou sem lançamento', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [
        person('Ana Lima', [6, 6, 0], { marks: [null, null, { kind: 'ABSENCE', label: 'Férias', day: '2026-12-09' }] }),
        person('Beto Souza', [6, 0, 0], { marks: [null, { kind: 'HOLIDAY', label: 'Padroeira', day: '2026-12-08' }, null] }),
      ], { holidays: [{ kind: 'HOLIDAY', label: 'Padroeira', day: '2026-12-08' }] }),
    ]));
    render(<AcompanhamentoPage />);

    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(within(rows[0]).getByLabelText('qua 09/12: ausente: férias, sem expectativa de lançamento').textContent).toBe('Ausente');
    expect(within(rows[1]).getByLabelText('ter 08/12: feriado: padroeira, sem expectativa de lançamento').textContent).toBe('Feriado');
    expect(within(table).getByText('feriado')).toBeTruthy(); // marca no cabeçalho do dia
    // Ana está ausente no último dia; Beto ficou com 0 h: só ele entra no selo
    expect(screen.getByText('1 pessoa com 0 h em qua 09/12')).toBeTruthy();
  });

  it('mostra a tendência e o andamento da sprint, e esconde os blocos quando não há dado', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])], {
        sprint: { name: 'Sprint 5', syncedAt: null },
        trend: {
          currentFrom: '2026-12-03', currentTo: '2026-12-09', previousFrom: '2026-11-26', previousTo: '2026-12-02',
          currentHours: 120, previousHours: 90, currentLoggedDaysPercent: 80, previousLoggedDaysPercent: 70,
        },
        progress: {
          startDate: '2026-11-30', endDate: '2026-12-11', businessDaysTotal: 10, businessDaysElapsed: 8, businessDaysRemaining: 2,
          timeElapsedPercent: 80, workDonePercent: 25, remainingCapacityHours: 28,
          work: { doneIssues: 2, doneEstimateHours: 10, doneLoggedHours: 12, doneOverEstimate: 0, doneWithoutEstimate: 0, openIssues: 3, openRemainingHours: 30, openWithoutEstimate: 0 },
        },
      }),
      squad('OUTRA', [person('Caio', [6, 6, 6])]),
    ]));
    render(<AcompanhamentoPage />);

    const trendBlock = await screen.findByTestId('squad-trend');
    expect(within(trendBlock).getByText('A squad lançou 120 h, mais do que nos 5 dias úteis anteriores (90 h).')).toBeTruthy();
    const progressBlock = screen.getByTestId('sprint-progress');
    expect(within(progressBlock).getByText('Andamento da sprint (Sprint 5)')).toBeTruthy();
    expect(within(progressBlock).getByText('8 de 10 dias úteis já passaram; faltam 2, contando hoje.')).toBeTruthy();
    expect(within(progressBlock).getByText(/O tempo passou mais do que o trabalho estimado entregue/)).toBeTruthy();
    // a squad sem esses dados não ganha bloco
    expect(screen.getAllByTestId('squad-trend')).toHaveLength(1);
    expect(screen.getAllByTestId('sprint-progress')).toHaveLength(1);
  });
  it('administrador vê todas as squads que o servidor devolve e o subtítulo diz isso', async () => {
    profile.role = 'ADMIN';
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])]),
      squad('DDWPRIME', [person('Caio Rocha', [6, 6, 6])]),
    ]));
    render(<AcompanhamentoPage />);

    expect((await screen.findAllByRole('table')).length).toBe(2);
    expect(screen.getByText('Horas lançadas no Jira por pessoa e por dia útil, em todas as squads com projeto do Jira.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Avisos no Google Chat/ })).toBeNull(); // o Chat continua sendo da liderança da squad
  });

  it('administrador sem nenhuma squad com Jira vê a explicação própria, não a de liderança', async () => {
    profile.role = 'ADMIN';
    api.get.mockResolvedValue(payload([]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByText('Nenhuma squad com projeto do Jira')).toBeTruthy();
    expect(screen.queryByText('Nenhuma squad para acompanhar ainda')).toBeNull();
  });

  it('quem só foi designado vê a squad, com o aviso de só leitura, sem o painel da liderança nem o botão de abrir a squad', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    designadosApiMock.acesso.mockResolvedValue([{ squadId: 'DDWMISSI', key: 'DDWMISSI', name: 'DDWMISSI', grantedByName: 'Lia Líder' }]);
    render(<AcompanhamentoPage />);

    expect((await screen.findByRole('note')).textContent).toContain('Lia Líder, da liderança, liberou o acesso. É só para ver as horas.');
    expect(screen.queryByRole('button', { name: /Abrir painel da squad/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Quem mais vê esta tela/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Enviar status agora/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Meus avisos no sino/ })).toBeNull();
    // O subtítulo não diz "você é liderança" para quem só foi liberado.
    expect(screen.getByText(/nas squads que a liderança liberou para você/)).toBeTruthy();
    expect(screen.queryByText(/em que você é liderança/)).toBeNull();
  });
});
