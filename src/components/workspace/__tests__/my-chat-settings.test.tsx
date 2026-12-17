import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const status = vi.fn();
const save = vi.fn();
const remove = vi.fn();
const test = vi.fn();
vi.mock('../notification-preferences-api', () => ({
  myChatApi: { status: (...a: unknown[]) => status(...a), save: (...a: unknown[]) => save(...a), remove: (...a: unknown[]) => remove(...a), test: (...a: unknown[]) => test(...a) },
}));

import { MyChatSettings } from '../MyChatSettings';

const OFF = { configured: false, spaceHint: null, lastError: null, lastErrorAt: null };
const ON = { configured: true, spaceHint: '1234', lastError: null, lastErrorAt: null };
const URL_SECRETA = 'https://chat.googleapis.com/v1/spaces/AAAAxyz1234/messages?key=KEYKEY123&token=SECRETTOKEN';

beforeEach(() => { status.mockReset(); save.mockReset(); remove.mockReset(); test.mockReset(); });

describe('Meu Google Chat', () => {
  it('desligado: pede a URL, avisa para usar um espaço só seu e não mostra teste nem remover', async () => {
    status.mockResolvedValue(OFF);
    render(<MyChatSettings />);
    expect(await screen.findByText('Desligado')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toContain('espaço só seu');
    expect(screen.queryByRole('button', { name: 'Enviar teste' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remover' })).toBeNull();
  });

  it('ligar: manda a URL, limpa o campo e passa a mostrar só o final do espaço', async () => {
    status.mockResolvedValue(OFF);
    save.mockResolvedValue(ON);
    render(<MyChatSettings />);
    const campo = (await screen.findByLabelText('URL do webhook do Google Chat')) as HTMLInputElement;
    expect(campo.type).toBe('password');
    fireEvent.change(campo, { target: { value: `  ${URL_SECRETA}  ` } });
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(URL_SECRETA));
    expect(await screen.findByText('Ligado · espaço …1234')).toBeTruthy();
    expect(campo.value).toBe('');
    expect(document.body.textContent).not.toContain('SECRETTOKEN');
  });

  it('campo vazio não chama o servidor', async () => {
    status.mockResolvedValue(OFF);
    render(<MyChatSettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ligar' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Cole a URL');
    expect(save).not.toHaveBeenCalled();
  });

  it('URL recusada mostra o motivo e mantém desligado', async () => {
    status.mockResolvedValue(OFF);
    save.mockRejectedValue(new Error('Esta não parece uma URL de webhook do Google Chat.'));
    render(<MyChatSettings />);
    fireEvent.change(await screen.findByLabelText('URL do webhook do Google Chat'), { target: { value: 'lixo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));
    expect((await screen.findByRole('alert')).textContent).toContain('não parece');
    expect(screen.getByText('Desligado')).toBeTruthy();
  });

  it('ligado: envia teste e remove só depois de confirmar', async () => {
    status.mockResolvedValue(ON);
    test.mockResolvedValue(ON);
    remove.mockResolvedValue(undefined);
    render(<MyChatSettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar teste' }));
    expect((await screen.findByRole('status')).textContent).toContain('teste enviada');

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sim, remover' }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Desligado')).toBeTruthy();
  });

  it('último envio falhou aparece uma vez só, sem repetir o texto do erro do teste', async () => {
    status.mockResolvedValue({ ...ON, lastError: 'Espaço não encontrado.' });
    test.mockRejectedValue(new Error('Espaço não encontrado.'));
    render(<MyChatSettings />);
    expect(await screen.findByText('último envio falhou')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste' }));
    await waitFor(() => expect(test).toHaveBeenCalled());
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
  });

  it('falha ao carregar oferece tentar de novo', async () => {
    status.mockRejectedValueOnce(new Error('sem rede')).mockResolvedValueOnce(OFF);
    render(<MyChatSettings />);
    expect((await screen.findByRole('alert')).textContent).toContain('sem rede');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Desligado')).toBeTruthy();
  });
});
