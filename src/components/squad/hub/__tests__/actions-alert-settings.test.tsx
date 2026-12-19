import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), test: vi.fn() }));
vi.mock('@/app/squad/acoes-aviso-api', () => ({ acoesAvisoApi: api }));

import { ActionsAlertSettings } from '../ActionsAlertSettings';
import { LEADERSHIP_ONLY } from '@/app/squad/discrepancias-api';

const state = (over = {}) => ({
  ativo: false, hora: '09:00', canalChat: true, canalSino: true, chatConfigurado: true, ultimoEnvioEm: null, proximoEnvioEm: null, ...over,
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Aviso das ações da sprint', () => {
  it('liga, escolhe a hora e salva; o Salvar só acende com mudança', async () => {
    api.get.mockResolvedValue(state());
    api.save.mockImplementation(async (_s: string, c: object) => state({ ...c, proximoEnvioEm: '2026-12-21T12:00:00Z' }));
    render(<ActionsAlertSettings squadId="SQ1" />);
    const salvar = (await screen.findByRole('button', { name: 'Salvar' })) as HTMLButtonElement;
    expect(salvar.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Avisar quando aparecer ação nova/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '08:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('SQ1', { ativo: true, hora: '08:30', canalChat: true, canalSino: true }));
    expect(await screen.findByText(/Aviso ligado: todo dia útil às 08:30/)).toBeTruthy();
    expect(screen.getByText('Próxima leitura:')).toBeTruthy();
  });

  it('sem Google Chat na squad: o canal fica travado, o teste também, e o sino segue', async () => {
    api.get.mockResolvedValue(state({ chatConfigurado: false }));
    render(<ActionsAlertSettings squadId="SQ1" />);
    const chat = (await screen.findByRole('checkbox', { name: 'Google Chat da squad' })) as HTMLInputElement;
    expect(chat.disabled).toBe(true);
    expect(chat.checked).toBe(false);
    expect((screen.getByRole('button', { name: 'Enviar um teste ao Google Chat' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('ligado sem nenhum canal avisa e não salva', async () => {
    api.get.mockResolvedValue(state({ canalChat: false, canalSino: false }));
    render(<ActionsAlertSettings squadId="SQ1" />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Avisar quando aparecer ação nova/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/Ligue ao menos um canal/);
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('o teste só sai no clique e mostra o resultado', async () => {
    api.get.mockResolvedValue(state());
    api.test.mockResolvedValue({ resultado: 'ENVIADO', mensagem: 'Mensagem de teste enviada ao Google Chat da squad.' });
    render(<ActionsAlertSettings squadId="SQ1" />);
    await screen.findByRole('button', { name: 'Salvar' });
    expect(api.test).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar um teste ao Google Chat' }));
    expect(await screen.findByText('Mensagem de teste enviada ao Google Chat da squad.')).toBeTruthy();
  });

  it('quem não lidera vê a frase de só liderança', async () => {
    api.get.mockRejectedValue(new Error(LEADERSHIP_ONLY));
    render(<ActionsAlertSettings squadId="SQ1" />);
    expect(await screen.findByText(LEADERSHIP_ONLY)).toBeTruthy();
  });
});
