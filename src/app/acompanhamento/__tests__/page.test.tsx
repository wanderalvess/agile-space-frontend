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
  it('mostra as pessoas na ordem recebida, o 0h escrito e o selo de quem ficou sem lançamento', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6]), person('Beto Souza', [4, 0, 0], { zeroStreak: 2, capacityHoursPerDay: 6 })]),
    ]));
    render(<AcompanhamentoPage />);

    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('rowheader').textContent)).toEqual(['Ana Lima', 'Beto Souza']);
    expect(within(rows[1]).getByLabelText('qua 09/12: sem lançamento').textContent).toBe('0h');
    expect(within(rows[1]).getByText('2 dias úteis sem lançamento')).toBeTruthy();
    expect(within(rows[1]).getByText('6h/dia')).toBeTruthy();
    expect(screen.getByText('1 pessoa com 0h em qua 09/12')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith(5, false);
  });

  it('horas não lidas aparecem como traço e nunca como 0h', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [null, null, null], { habit: 'UNKNOWN' })], {
        status: 'NO_TOKEN', asOf: null, message: 'Ninguém da liderança desta squad tem o token do Jira cadastrado em Configurações.',
      }),
    ]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/token do Jira cadastrado/)).toBeTruthy();
    expect(screen.queryByText('0h')).toBeNull();
    expect(screen.queryByText(/com 0h em/)).toBeNull();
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
    expect(await screen.findByText('Esta tela é para quem lidera squads')).toBeTruthy();
  });

  it('erro de carga mostra o erro e tenta de novo', async () => {
    api.get.mockRejectedValueOnce(new Error('Sua sessão expirou. Entre de novo.')).mockResolvedValueOnce(payload([]));
    render(<AcompanhamentoPage />);

    expect(await screen.findByText('Sua sessão expirou. Entre de novo.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByText('Esta tela é para quem lidera squads')).toBeTruthy();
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
    expect(await screen.findByText(/Fulano de Fora \(4h\)/)).toBeTruthy();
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

    expect(await screen.findByText(/Subtarefa 12h · Bug 6h/)).toBeTruthy();
    expect(screen.getByText(/Entregas da sprint que dependem de uma pessoa só \(Sprint 9\)/)).toBeTruthy();
    expect(screen.getByText('ENT-1 Cadastro: 16h restantes, 100% com Ana Lima')).toBeTruthy();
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

    expect(within(dialog).getByText('2 tarefas entregues: estimadas em 8h, 11h lançadas; 1 passou do estimado')).toBeTruthy();
    expect(within(dialog).getByText('1 tarefa em aberto, 5h restantes')).toBeTruthy();
    const text = within(dialog).getByText(/Resumo para 1:1 — Beto Souza/).textContent ?? '';
    expect(text).toContain('Horas lançadas: 4h em 1 de 3 dias');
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

  it('feriado e ausência aparecem escritos, sem o laranja de 0h, e saem do selo de quem ficou sem lançamento', async () => {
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
    // Ana está ausente no último dia; Beto ficou com 0h: só ele entra no selo
    expect(screen.getByText('1 pessoa com 0h em qua 09/12')).toBeTruthy();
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
    expect(within(trendBlock).getByText('A squad lançou 120h, mais do que nos 5 dias úteis anteriores (90h).')).toBeTruthy();
    const progressBlock = screen.getByTestId('sprint-progress');
    expect(within(progressBlock).getByText('Andamento da sprint (Sprint 5)')).toBeTruthy();
    expect(within(progressBlock).getByText('8 de 10 dias úteis já passaram; faltam 2, contando hoje.')).toBeTruthy();
    expect(within(progressBlock).getByText(/O tempo passou mais do que o trabalho estimado entregue/)).toBeTruthy();
    // a squad sem esses dados não ganha bloco
    expect(screen.getAllByTestId('squad-trend')).toHaveLength(1);
    expect(screen.getAllByTestId('sprint-progress')).toHaveLength(1);
  });
  it('o painel do Google Chat aparece só para a squad que a pessoa lidera, desligado, e liga o webhook sem mostrar a URL', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    chatApiMock.save.mockResolvedValue({ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null });
    render(<AcompanhamentoPage />);

    const toggle = await screen.findByRole('button', { name: /Avisos no Google Chat/ });
    expect(within(toggle).getByText('Desligado')).toBeTruthy();
    fireEvent.click(toggle);
    expect(screen.getByText(/Use um espaço só da liderança/)).toBeTruthy();

    const field = screen.getByLabelText('URL do webhook do Google Chat') as HTMLInputElement;
    expect(field.type).toBe('password'); // a URL é segredo: não fica legível na tela
    fireEvent.change(field, { target: { value: '  https://chat.googleapis.com/v1/spaces/AAAAxyz1234/messages?key=k&token=t  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));

    await waitFor(() => expect(chatApiMock.save).toHaveBeenCalledWith('DDWMISSI', 'https://chat.googleapis.com/v1/spaces/AAAAxyz1234/messages?key=k&token=t'));
    expect(await screen.findByText(/Webhook ligado/)).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Avisos no Google Chat/ })).getByText('Ligado · espaço …1234')).toBeTruthy();
    expect((screen.getByLabelText('Trocar o webhook') as HTMLInputElement).value).toBe(''); // o campo limpa depois de salvar
    expect(document.body.textContent).not.toContain('token=t');
  });

  it('URL recusada pelo servidor mostra o motivo e não liga nada', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    chatApiMock.save.mockRejectedValue(new Error('Use a URL copiada do webhook do Google Chat (começa com https://chat.googleapis.com/).'));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Avisos no Google Chat/ }));
    fireEvent.change(screen.getByLabelText('URL do webhook do Google Chat'), { target: { value: 'https://outro.com/x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Use a URL copiada do webhook');
    expect(within(screen.getByRole('button', { name: /Avisos no Google Chat/ })).getByText('Desligado')).toBeTruthy();
  });

  it('campo vazio não chama o servidor', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Avisos no Google Chat/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Cole a URL');
    expect(chatApiMock.save).not.toHaveBeenCalled();
  });

  it('com webhook ligado: mostra o último aviso, o erro do último envio e deixa testar e remover (com confirmação)', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: '2026-12-09', lastError: 'O Google Chat não encontrou o espaço (código 404).', lastErrorAt: '2026-12-10T07:31:00' }]);
    chatApiMock.test.mockResolvedValue({ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: '2026-12-09', lastError: null, lastErrorAt: null });
    chatApiMock.remove.mockResolvedValue(undefined);
    render(<AcompanhamentoPage />);

    const toggle = await screen.findByRole('button', { name: /Avisos no Google Chat/ });
    expect(within(toggle).getByText('último envio falhou')).toBeTruthy();
    fireEvent.click(toggle);
    expect(screen.getByText(/Último aviso de horas enviado: qua 09\/12/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('código 404');

    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste' }));
    await waitFor(() => expect(chatApiMock.test).toHaveBeenCalledWith('DDWMISSI'));
    expect(await screen.findByText('Mensagem de teste enviada ao espaço.')).toBeTruthy();
    expect(screen.queryByText(/código 404/)).toBeNull(); // o erro antigo some quando o teste dá certo

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(chatApiMock.remove).not.toHaveBeenCalled(); // pede confirmação antes
    fireEvent.click(screen.getByRole('button', { name: 'Sim, remover' }));
    await waitFor(() => expect(chatApiMock.remove).toHaveBeenCalledWith('DDWMISSI'));
    expect(await screen.findByText(/Webhook removido/)).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Avisos no Google Chat/ })).getByText('Desligado')).toBeTruthy();
  });

  it('teste recusado pelo Chat mostra o motivo', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    chatApiMock.test.mockRejectedValue(new Error('O Google Chat não aceitou o webhook (código 403). Ele pode ter sido removido ou desativado.'));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Avisos no Google Chat/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste' }));

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((a) => a.textContent?.includes('código 403'))).toBe(true);
  });

  it('se o painel do Chat não carrega, a tabela de horas continua inteira e sem o painel', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    chatApiMock.list.mockRejectedValue(new Error('fora do ar'));
    render(<AcompanhamentoPage />);

    expect(await screen.findByText('Ana Lima')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Avisos no Google Chat/ })).toBeNull();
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
    expect(screen.queryByText('Esta tela é para quem lidera squads')).toBeNull();
  });

  // ---------- avisos do gestor e "Enviar status agora" ----------

  const avisosOf = (squads: Array<{ squadId: string; key: string; hoursDigest?: boolean; riskAlert?: boolean }>, consolidate = false) => ({
    consolidate,
    squads: squads.map((q) => ({ squadId: q.squadId, key: q.key, name: q.squadId, hoursDigest: q.hoursDigest ?? true, riskAlert: q.riskAlert ?? true })),
  });

  it('o painel "Meus avisos" mostra o que está ligado por squad e grava a escolha na hora', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    avisosApiMock.save.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI', hoursDigest: false }]));
    render(<AcompanhamentoPage />);

    const toggle = await screen.findByRole('button', { name: /Meus avisos no sino/ });
    expect(within(toggle).getByText('Tudo ligado')).toBeTruthy();
    fireEvent.click(toggle);
    const sw = screen.getByRole('switch', { name: 'Horas do dia anterior, DDWMISSI' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);

    await waitFor(() => expect(avisosApiMock.save).toHaveBeenCalledWith({ squads: [{ squadId: 'DDWMISSI', hoursDigest: false }] }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Horas do dia anterior, DDWMISSI' }).getAttribute('aria-checked')).toBe('false'));
    expect(within(screen.getByRole('button', { name: /Meus avisos no sino/ })).getByText('1 de 2 ligados')).toBeTruthy();
    // quem lidera uma squad só não vê a opção de juntar squads
    expect(screen.queryByRole('switch', { name: /Juntar as squads/ })).toBeNull();
  });

  it('com duas squads aparece "Juntar as squads num aviso só por dia"; se o servidor recusar, volta ao que estava e diz por quê', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])]), squad('DDWPRIME', [person('Caio Rocha', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }, { squadId: 'DDWPRIME', key: 'DDWPRIME' }]));
    avisosApiMock.save.mockRejectedValue(new Error('Não foi possível salvar agora.'));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Meus avisos no sino/ }));
    const join = screen.getByRole('switch', { name: /Juntar as squads num aviso só por dia/ });
    fireEvent.click(join);

    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível salvar agora.');
    expect(screen.getByRole('switch', { name: /Juntar as squads/ }).getAttribute('aria-checked')).toBe('false');
  });

  it('sem avisos carregados (ou sem squad liderada) o painel e o botão não aparecem', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    avisosApiMock.get.mockRejectedValue(new Error('falhou'));
    render(<AcompanhamentoPage />);

    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: /Meus avisos no sino/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Enviar status agora/ })).toBeNull();
  });

  it('"Enviar status agora" pede confirmação, avisa para onde vai, envia e mostra o resultado', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    avisosApiMock.sendNow.mockResolvedValue({ day: '2026-12-09', people: 7, chat: 'SENT', at: '10:42' });
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar status agora' }));
    expect(avisosApiMock.sendNow).not.toHaveBeenCalled(); // só depois do "Enviar agora"
    const confirm = screen.getByRole('group', { name: /Confirmar o envio do status de DDWMISSI/ });
    expect(confirm.textContent).toContain('Vai para o seu sino e para o Google Chat da squad');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Enviar agora' }));

    await waitFor(() => expect(avisosApiMock.sendNow).toHaveBeenCalledWith('DDWMISSI'));
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('enviado às 10:42, com 7 pessoas');
    expect(status.textContent).toContain('Enviado também ao Google Chat da squad.');
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2)); // relê as horas depois do envio
    expect(api.get).toHaveBeenLastCalledWith(5, true);
  });

  it('"Enviar status agora": sem Chat ligado a confirmação só fala do sino, e o motivo de um erro aparece', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    avisosApiMock.sendNow.mockRejectedValue(new Error('O status desta squad acabou de ser enviado. Espere 40 s para enviar de novo.'));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar status agora' }));
    const confirm = screen.getByRole('group', { name: /Confirmar o envio/ });
    expect(confirm.textContent).not.toContain('Google Chat');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Enviar agora' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Espere 40 s');
    expect(screen.getByRole('button', { name: 'Enviar status agora' })).toBeTruthy(); // volta a poder tentar
  });

  it('"Enviar status agora": cancelar não envia nada', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar status agora' }));
    fireEvent.click(within(screen.getByRole('group', { name: /Confirmar o envio/ })).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('group', { name: /Confirmar o envio/ })).toBeNull();
    expect(avisosApiMock.sendNow).not.toHaveBeenCalled();
  });

  it('o botão só aparece nas squads que a pessoa lidera (administrador vê as outras sem ele)', async () => {
    profile.role = 'ADMIN';
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])]), squad('DDWPRIME', [person('Caio Rocha', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    render(<AcompanhamentoPage />);

    await screen.findAllByRole('table');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Enviar status agora' }).length).toBe(1));
  });

  // ---------- designados: a liderança libera a tela a outras pessoas, só para ver ----------

  const designeesOf = (designees: Array<{ userId: string; name: string }> = [], candidates: Array<{ userId: string; name: string }> = []) => [{
    squadId: 'DDWMISSI',
    key: 'DDWMISSI',
    name: 'DDWMISSI',
    designees: designees.map((d) => ({ ...d, email: `${d.userId}@x.com`, grantedByName: 'Lia Líder', grantedAt: '2026-12-14T09:00:00' })),
    candidates: candidates.map((c) => ({ ...c, email: `${c.userId}@x.com` })),
  }];

  async function openDesignees() {
    fireEvent.click(await screen.findByRole('button', { name: /Quem mais vê esta tela/ }));
  }

  it('a liderança vê "Quem mais vê esta tela" e libera uma pessoa da squad', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    avisosApiMock.get.mockResolvedValue({ consolidate: false, squads: [{ squadId: 'DDWMISSI', key: 'DDWMISSI', name: 'DDWMISSI', hoursDigest: true, riskAlert: true }] });
    designadosApiMock.list.mockResolvedValue(designeesOf([], [{ userId: 'caio', name: 'Caio Rocha' }]));
    designadosApiMock.add.mockResolvedValue(designeesOf([{ userId: 'caio', name: 'Caio Rocha' }]) [0]);
    render(<AcompanhamentoPage />);

    expect(within(await screen.findByRole('button', { name: /Quem mais vê esta tela/ })).getByText('Só a liderança')).toBeTruthy();
    await openDesignees();
    fireEvent.change(screen.getByLabelText('Liberar para'), { target: { value: 'caio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Liberar' }));

    await waitFor(() => expect(designadosApiMock.add).toHaveBeenCalledWith('DDWMISSI', { userId: 'caio' }));
    expect(await screen.findByText(/caio@x.com · liberado por Lia Líder/)).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Quem mais vê esta tela/ })).getByText('1 pessoa')).toBeTruthy();
  });

  it('libera alguém de fora da squad pelo e-mail e mostra o motivo se o servidor recusar', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    designadosApiMock.list.mockResolvedValue(designeesOf());
    designadosApiMock.add.mockRejectedValue(new Error('Não encontrei essa pessoa no portal. Ela precisa já ter entrado uma vez.'));
    render(<AcompanhamentoPage />);

    await openDesignees();
    const liberar = screen.getByRole('button', { name: 'Liberar' }) as HTMLButtonElement;
    expect(liberar.disabled).toBe(true); // nada escolhido
    fireEvent.change(screen.getByLabelText('Liberar para'), { target: { value: '__email__' } });
    fireEvent.change(screen.getByLabelText('E-mail da conta no portal'), { target: { value: ' dir@x.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Liberar' }));

    await waitFor(() => expect(designadosApiMock.add).toHaveBeenCalledWith('DDWMISSI', { email: 'dir@x.com' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Ela precisa já ter entrado uma vez');
  });

  it('tirar o acesso pede confirmação antes de chamar o servidor', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    designadosApiMock.list.mockResolvedValue(designeesOf([{ userId: 'caio', name: 'Caio Rocha' }]));
    designadosApiMock.remove.mockResolvedValue(designeesOf()[0]);
    render(<AcompanhamentoPage />);

    await openDesignees();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar o acesso de Caio Rocha' }));
    expect(designadosApiMock.remove).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('group', { name: /Confirmar a retirada do acesso de Caio Rocha/ })).getByRole('button', { name: 'Sim, tirar' }));

    await waitFor(() => expect(designadosApiMock.remove).toHaveBeenCalledWith('DDWMISSI', 'caio'));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Pessoas liberadas' })).toBeNull());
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
