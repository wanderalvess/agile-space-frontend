import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { list, save, test } = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), test: vi.fn() }));
const openProfile = vi.hoisted(() => vi.fn());
vi.mock('@/components/profile/open-profile', () => ({ useOpenProfile: () => openProfile }));
vi.mock('../notification-preferences-api', () => ({
  personalAlertsApi: { list: (...a: unknown[]) => list(...a), save: (...a: unknown[]) => save(...a), test: (...a: unknown[]) => test(...a) },
}));

import { PersonalAlerts } from '../PersonalAlerts';
import { nextText, summaryOf, type PersonalAlert } from '@/lib/personal-alerts';

const base = { ativo: false, contaJiraCadastrada: true, ultimoEnvioEm: null, ultimoResultado: null, proximoEnvioEm: null };
const horas: PersonalAlert = { ...base, tipo: 'LEMBRETE_HORAS', titulo: 'Lembrete de horas', descricao: 'Avisa se não registrou horas.', hora: '09:30', diaSemana: null, limiteDias: null };
const parados: PersonalAlert = { ...base, tipo: 'MEUS_PARADOS', titulo: 'Meus itens parados', descricao: 'Itens parados.', hora: '09:30', diaSemana: null, limiteDias: 3 };
const resumo: PersonalAlert = { ...base, tipo: 'RESUMO_SEMANAL', titulo: 'Resumo semanal da sprint', descricao: 'Resumo.', hora: '16:00', diaSemana: 5, limiteDias: null };

beforeEach(() => { list.mockReset(); save.mockReset(); test.mockReset(); });

describe('lembretes pessoais', () => {
  it('lista os três avisos desligados e sem configuração aberta', async () => {
    list.mockResolvedValue([horas, parados, resumo]);
    render(<PersonalAlerts />);
    expect(await screen.findByText('Lembrete de horas')).toBeTruthy();
    expect(screen.getByText('Meus itens parados')).toBeTruthy();
    expect(screen.getByText('Resumo semanal da sprint')).toBeTruthy();
    expect(screen.queryByText('Horário')).toBeNull();
    expect((screen.getByRole('switch', { name: 'Lembrete de horas' }) as HTMLButtonElement).getAttribute('aria-checked')).toBe('false');
  });

  it('ligar grava na hora e abre horário, dia e limite do tipo', async () => {
    list.mockResolvedValue([horas, parados, resumo]);
    save.mockResolvedValue({ ...resumo, ativo: true, proximoEnvioEm: '2026-12-25T19:00:00Z' });
    render(<PersonalAlerts />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Resumo semanal da sprint' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('RESUMO_SEMANAL', { ativo: true, hora: '16:00', diaSemana: 5 }));
    expect(await screen.findByLabelText('Dia')).toBeTruthy();
    expect(screen.getByText(/Toda sexta às 16:00\. Próximo: 25\/12 às 16:00\./)).toBeTruthy();
  });

  it('sem conta do Jira o aviso não liga e diz o que fazer', async () => {
    list.mockResolvedValue([{ ...horas, contaJiraCadastrada: false }]);
    render(<PersonalAlerts />);
    expect(await screen.findByText(/precisa saber qual é a sua conta no Jira/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Conectar o meu Jira' }));
    expect(openProfile).toHaveBeenCalledWith('jira');
    expect((screen.getByRole('switch', { name: 'Lembrete de horas' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('limite inválido desliga o Salvar; válido salva o número', async () => {
    list.mockResolvedValue([{ ...parados, ativo: true }]);
    save.mockResolvedValue({ ...parados, ativo: true, limiteDias: 5 });
    render(<PersonalAlerts />);
    const campo = await screen.findByLabelText('Parado há quantos dias');
    fireEvent.change(campo, { target: { value: '0' } });
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('MEUS_PARADOS', { hora: '09:30', limiteDias: 5 }));
  });

  it('o teste mostra o texto enviado e os canais; sem nada a avisar mostra o motivo', async () => {
    list.mockResolvedValue([{ ...horas, ativo: true }]);
    test.mockResolvedValueOnce({ enviado: true, texto: 'Você não registrou horas em 16/12 no Jira.', canais: 'Sino: 1 pessoa(s); Meu Chat: enviado' });
    render(<PersonalAlerts />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar um teste agora' }));
    expect((await screen.findByRole('status')).textContent).toContain('Meu Chat: enviado');
    expect(screen.getByText(/Você não registrou horas em 16\/12/)).toBeTruthy();
    test.mockResolvedValueOnce({ enviado: false, texto: 'Nada a avisar agora: nenhum item seu está parado acima do limite.', canais: '' });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar um teste agora' }));
    expect(await screen.findByText(/Nada a avisar agora/)).toBeTruthy();
  });

  it('erro do servidor aparece junto do aviso', async () => {
    list.mockResolvedValue([{ ...horas, ativo: true }]);
    test.mockRejectedValue(new Error('Aguarde alguns segundos antes de testar de novo.'));
    render(<PersonalAlerts />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar um teste agora' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Aguarde alguns segundos');
  });

  it('falha ao carregar oferece tentar de novo', async () => {
    list.mockRejectedValueOnce(new Error('Falhou.')).mockResolvedValueOnce([horas]);
    render(<PersonalAlerts />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Lembrete de horas')).toBeTruthy();
  });
});

describe('textos dos lembretes', () => {
  it('resume o que está valendo e formata o próximo envio no fuso de São Paulo', () => {
    expect(summaryOf({ ...parados, ativo: true })).toBe('Em dia útil às 09:30, a partir de 3 dias parado.');
    expect(summaryOf({ ...horas, ativo: true })).toBe('Em dia útil às 09:30.');
    expect(nextText('2026-12-21T12:30:00Z')).toBe('21/12 às 09:30');
    expect(nextText(null)).toBe('');
    expect(nextText('xx')).toBe('');
  });
});
