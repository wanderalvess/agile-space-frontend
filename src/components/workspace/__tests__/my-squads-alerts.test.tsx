import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const squadsMock = vi.fn();
const save = vi.fn();
let led: { squadId: string; key: string; name: string; hoursDigest: boolean; riskAlert: boolean }[] = [];

vi.mock('../meus-avisos-api', () => ({ meusAvisosApi: { squads: () => squadsMock() } }));
vi.mock('@/app/acompanhamento/useAvisos', () => ({
  useAvisos: () => ({
    avisos: { consolidate: false, squads: led },
    byId: Object.fromEntries(led.map((s) => [s.squadId, s])),
    save,
    sendNow: vi.fn(),
  }),
}));
vi.mock('@/components/squad/hub/MyAlertSettings', () => ({
  MyAlertSettings: ({ squadId, variant }: { squadId: string; variant: string }) => <p>form-discrepancias-{squadId}-{variant}</p>,
}));

import { MySquadsAlerts } from '../MySquadsAlerts';

const squad = (over: Record<string, unknown>) => ({
  squadId: 'ALFA', name: 'Squad ALFA', key: 'ALFA', lidero: false, horasParaLideranca: true, chatDaSquad: false, contaJiraReconhecida: true, ...over,
});

beforeEach(() => {
  save.mockReset().mockResolvedValue(undefined);
  led = [];
});
afterEach(cleanup);

describe('Meu espaço › Minhas squads: um bloco por squad, com o papel da pessoa em cada uma', () => {
  it('pessoa que lidera ALFA e é membro da BETA vê opções diferentes em cada bloco', async () => {
    led = [{ squadId: 'ALFA', key: 'ALFA', name: 'Squad ALFA', hoursDigest: true, riskAlert: false }];
    squadsMock.mockResolvedValue({
      squads: [squad({ lidero: true }), squad({ squadId: 'BETA', name: 'Squad BETA', key: 'BETA', chatDaSquad: true })],
      horasEnvioAtivo: true,
      discrepanciasEnvioAtivo: false,
    });
    render(<MySquadsAlerts />);
    const alfa = await screen.findByRole('region', { name: /Squad ALFA/ });
    expect(within(alfa).getByText('Você lidera')).toBeTruthy();
    expect(within(alfa).getByRole('switch', { name: 'Horas no Jira, Squad ALFA' }).getAttribute('aria-checked')).toBe('true');
    expect(within(alfa).getByRole('link', { name: 'Avisos da Squad ALFA' }).getAttribute('href')).toBe('/squad/configuracoes/avisos?squadId=ALFA');

    const beta = screen.getByRole('region', { name: /Squad BETA/ });
    expect(within(beta).getByText('Membro')).toBeTruthy();
    expect(within(beta).queryByRole('switch')).toBeNull();
    expect(within(beta).queryByRole('link', { name: /Avisos da squad/ })).toBeNull();
    // Decisão D: o liderado sabe que a liderança recebe as horas, e onde.
    expect(within(beta).getByText(/A liderança desta squad recebe todo dia útil um resumo das horas.*Google Chat da squad/)).toBeTruthy();
    // Decisão A: envio de discrepâncias pausado, dito com clareza.
    expect(screen.getByRole('note').textContent).toContain('pausado no portal');
  });

  it('liga e desliga as horas da squad certa', async () => {
    led = [{ squadId: 'ALFA', key: 'ALFA', name: 'Squad ALFA', hoursDigest: true, riskAlert: false }];
    squadsMock.mockResolvedValue({ squads: [squad({ lidero: true })], horasEnvioAtivo: true, discrepanciasEnvioAtivo: true });
    render(<MySquadsAlerts />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Horas no Jira, Squad ALFA' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ squads: [{ squadId: 'ALFA', hoursDigest: false }] }));
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('discrepâncias abrem o formulário da própria squad, e avisa quando a conta do Jira não é reconhecida', async () => {
    squadsMock.mockResolvedValue({ squads: [squad({ contaJiraReconhecida: false })], horasEnvioAtivo: true, discrepanciasEnvioAtivo: true });
    render(<MySquadsAlerts />);
    fireEvent.click(await screen.findByRole('button', { name: /Discrepâncias da sprint/ }));
    expect(screen.getByText('form-discrepancias-ALFA-inline')).toBeTruthy();
    expect(screen.getByText(/não reconhece a sua conta do Jira nesta squad/)).toBeTruthy();
  });

  it('quem lidera duas squads pode juntar as horas', async () => {
    led = [
      { squadId: 'ALFA', key: 'ALFA', name: 'Squad ALFA', hoursDigest: true, riskAlert: true },
      { squadId: 'BETA', key: 'BETA', name: 'Squad BETA', hoursDigest: true, riskAlert: true },
    ];
    squadsMock.mockResolvedValue({ squads: [squad({ lidero: true }), squad({ squadId: 'BETA', name: 'Squad BETA', lidero: true })], horasEnvioAtivo: true, discrepanciasEnvioAtivo: true });
    render(<MySquadsAlerts />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Juntar as horas de todas as squads' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ consolidate: true }));
  });

  it('sem squad (como o admin sem vínculo): diz isso, sem blocos', async () => {
    squadsMock.mockResolvedValue({ squads: [], horasEnvioAtivo: true, discrepanciasEnvioAtivo: false });
    render(<MySquadsAlerts />);
    expect(await screen.findByText(/ainda não está em nenhuma squad/)).toBeTruthy();
  });

  it('falha ao carregar: mensagem e tentar de novo', async () => {
    squadsMock.mockRejectedValueOnce(new Error('Fora do ar.')).mockResolvedValue({ squads: [], horasEnvioAtivo: false, discrepanciasEnvioAtivo: false });
    render(<MySquadsAlerts />);
    expect((await screen.findByRole('alert')).textContent).toBe('Fora do ar.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(/ainda não está em nenhuma squad/)).toBeTruthy();
  });
});
