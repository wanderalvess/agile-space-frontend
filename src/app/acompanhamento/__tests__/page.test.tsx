import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Acompanhamento, PersonHours, SquadHours } from '../api';

const api = vi.hoisted(() => ({ get: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), switchProject: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());

vi.mock('../api', async (orig) => ({ ...(await orig<typeof import('../api')>()), acompanhamentoApi: api }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: nav.push }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ switchProject: nav.switchProject }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'DDWMISSI', squadName: 'DDWMISSI' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/page/PageShell', () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/page/PageHeader', () => ({
  PageHeader: ({ title, actions }: { title: string; actions?: React.ReactNode }) => <header><h1>{title}</h1>{actions}</header>,
}));

import AcompanhamentoPage from '../page';

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09'];

const person = (name: string, hours: Array<number | null>, extra: Partial<PersonHours> = {}): PersonHours => ({
  accountId: name.toLowerCase(),
  name,
  capacityHoursPerDay: null,
  hours,
  total: hours.reduce<number>((a, h) => a + (h ?? 0), 0),
  habit: 'DAILY',
  zeroStreak: 0,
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
  ...extra,
});

const payload = (squads: SquadHours[]): Acompanhamento => ({ generatedAt: '2026-12-10T09:00:00-03:00', zone: 'America/Sao_Paulo', days: DAYS, squads });

beforeEach(() => {
  api.get.mockReset();
  nav.push.mockReset();
  nav.switchProject.mockReset();
  toast.mockReset();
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
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/squad?tab=resumo'));
  });

  it('abrir o painel da squad já ativa só navega', async () => {
    api.get.mockResolvedValue(payload([squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])])]));
    render(<AcompanhamentoPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Abrir painel da squad/ }));

    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/squad?tab=resumo'));
    expect(nav.switchProject).not.toHaveBeenCalled();
  });

  it('mostra quem lançou nas tarefas da squad sem estar no cadastro', async () => {
    api.get.mockResolvedValue(payload([
      squad('DDWMISSI', [person('Ana Lima', [6, 6, 6])], { outsiders: { totalHours: 4, people: [{ name: 'Fulano de Fora', hours: 4 }] } }),
    ]));
    render(<AcompanhamentoPage />);
    expect(await screen.findByText(/Fulano de Fora \(4h\)/)).toBeTruthy();
  });
});
