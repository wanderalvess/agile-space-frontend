import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const list = vi.fn();
const set = vi.fn();
const squads = vi.fn();
vi.mock('../meus-avisos-api', () => ({ meusAvisosApi: { squads: (...a: unknown[]) => squads(...a) } }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock('../notification-preferences-api', () => ({
  notificationPreferencesApi: { list: (...a: unknown[]) => list(...a), set: (...a: unknown[]) => set(...a) },
}));

import { NotificationSettings } from '../NotificationSettings';
import { groupItems, summarizeChoices, type NotificationPreferenceItem } from '@/lib/notification-preferences';
import { parseWorkspaceLocation, workspaceHref } from '../workspace-nav';

const item = (extra: Partial<NotificationPreferenceItem>): NotificationPreferenceItem => ({
  tipo: 'POKER', grupo: 'SALAS', titulo: 'Lembrete de votação no Poker', descricao: 'Quando uma sala espera o seu voto.',
  essencial: false, ativo: true, gerenciadoEm: null, ...extra,
});
const catalogo = (): NotificationPreferenceItem[] => [
  item({}),
  item({ tipo: 'ANUNCIO', grupo: 'PORTAL', titulo: 'Avisos do portal', ativo: false }),
  item({ tipo: 'HORAS', grupo: 'SQUAD', titulo: 'Horas no Jira', gerenciadoEm: 'minhas-squads' }),
  item({ tipo: 'CONVITE', grupo: 'CONTA', titulo: 'Convites para squads e salas', essencial: true }),
];

beforeEach(() => {
  list.mockReset(); set.mockReset(); squads.mockReset();
  squads.mockResolvedValue({ squads: [{ squadId: 'S1', name: 'S1', key: null, lidero: true, horasParaLideranca: true, chatDaSquad: false, contaJiraReconhecida: true }], horasEnvioAtivo: true, discrepanciasEnvioAtivo: false });
});

describe('notificações: só para a liderança', () => {
  it('quem não lidera nenhuma squad não vê "Horas no Jira"; o grupo se chama "Por squad"', async () => {
    squads.mockResolvedValue({ squads: [{ squadId: 'S1', name: 'S1', key: null, lidero: false, horasParaLideranca: true, chatDaSquad: false, contaJiraReconhecida: true }], horasEnvioAtivo: true, discrepanciasEnvioAtivo: false });
    list.mockResolvedValue([...catalogo(), item({ tipo: 'DISCREPANCIAS', grupo: 'SQUAD', titulo: 'Discrepâncias da sprint', gerenciadoEm: 'minhas-squads' })]);
    render(<NotificationSettings />);
    expect(await screen.findByText('Discrepâncias da sprint')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Horas no Jira')).toBeNull());
    expect(screen.getByText('Por squad')).toBeTruthy();
  });

  it('se a lista de squads falhar, mostra tudo', async () => {
    squads.mockRejectedValue(new Error('x'));
    list.mockResolvedValue(catalogo());
    render(<NotificationSettings />);
    expect(await screen.findByText('Horas no Jira')).toBeTruthy();
  });
});

describe('notificações: helpers', () => {
  it('agrupa na ordem do produto e ignora grupo vazio', () => {
    const g = groupItems(catalogo());
    expect(g.map((x) => x.grupo)).toEqual(['SALAS', 'PORTAL', 'SQUAD', 'CONTA']);
    expect(groupItems([item({ grupo: 'NOVO' })]).map((x) => x.grupo)).toEqual(['NOVO']);
  });
  it('o resumo só conta o que a pessoa escolhe aqui', () => {
    expect(summarizeChoices(catalogo())).toBe('1 de 2 ligados');
    expect(summarizeChoices([item({ essencial: true })])).toBe('');
    expect(summarizeChoices([item({}), item({ tipo: 'B' })])).toBe('Tudo ligado');
    expect(summarizeChoices([item({ ativo: false })])).toBe('Tudo desligado');
  });
});

describe('Meu espaço › Notificações', () => {
  it('a subaba existe e o endereço volta à mesma localização', () => {
    expect(workspaceHref({ aba: 'conta', sub: 'notificacoes' })).toBe('/workspace?aba=conta&sub=notificacoes');
    expect(parseWorkspaceLocation({ get: (n: string) => ({ aba: 'conta', sub: 'notificacoes' } as Record<string, string>)[n] ?? null }))
      .toEqual({ aba: 'conta', sub: 'notificacoes' });
  });

  it('mostra cada tipo no seu modo: chave, "Sempre ligado" e "Escolher por squad" (nesta tela)', async () => {
    list.mockResolvedValue(catalogo());
    render(<NotificationSettings />);
    await screen.findByText('Lembrete de votação no Poker');

    const poker = screen.getByRole('switch', { name: 'Lembrete de votação no Poker' }) as HTMLButtonElement;
    expect(poker.getAttribute('aria-checked')).toBe('true');
    expect((screen.getByRole('switch', { name: 'Avisos do portal' }) as HTMLButtonElement).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Sempre ligado')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Convites para squads e salas' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Horas no Jira' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Escolher por squad' }).getAttribute('href')).toBe('#minhas-squads');
  });

  it('servidor antigo (gerenciadoEm com caminho): continua levando à tela', async () => {
    list.mockResolvedValue(catalogo().map((i) => (i.tipo === 'HORAS' ? { ...i, gerenciadoEm: '/squad/pessoas/avisos' } : i)));
    render(<NotificationSettings />);
    expect((await screen.findByRole('link', { name: 'Escolher lá' })).getAttribute('href')).toBe('/squad/pessoas/avisos');
  });

  it('desligar grava na hora e passa a mostrar a lista que o servidor devolveu', async () => {
    list.mockResolvedValue(catalogo());
    set.mockResolvedValue(catalogo().map((i) => (i.tipo === 'POKER' ? { ...i, ativo: false } : i)));
    render(<NotificationSettings />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Lembrete de votação no Poker' }));
    await waitFor(() => expect(set).toHaveBeenCalledWith('POKER', false));
    await waitFor(() =>
      expect((screen.getByRole('switch', { name: 'Lembrete de votação no Poker' }) as HTMLButtonElement).getAttribute('aria-checked')).toBe('false'),
    );
  });

  it('erro ao salvar mostra o motivo e mantém a lista', async () => {
    list.mockResolvedValue(catalogo());
    set.mockRejectedValue(new Error('Este aviso é essencial e fica sempre ligado.'));
    render(<NotificationSettings />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Lembrete de votação no Poker' }));
    expect((await screen.findByRole('alert')).textContent).toContain('essencial');
    expect(screen.getByRole('switch', { name: 'Lembrete de votação no Poker' })).toBeTruthy();
  });

  it('falha ao carregar oferece tentar de novo', async () => {
    list.mockRejectedValueOnce(new Error('sem rede')).mockResolvedValueOnce(catalogo());
    render(<NotificationSettings />);
    expect((await screen.findByRole('alert')).textContent).toContain('sem rede');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByText('Lembrete de votação no Poker');
    expect(list).toHaveBeenCalledTimes(2);
  });
});
