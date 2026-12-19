import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMeuAviso = vi.fn();
const saveMeuAviso = vi.fn();
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
const openProfile = vi.hoisted(() => vi.fn());
vi.mock('@/components/profile/open-profile', () => ({ useOpenProfile: () => openProfile }));
vi.mock('@/app/squad/discrepancias-api', () => ({
  LEADERSHIP_ONLY: 'Esta lista é só da liderança da squad.',
  discrepanciasApi: {
    getMeuAviso: (...a: unknown[]) => getMeuAviso(...a),
    saveMeuAviso: (...a: unknown[]) => saveMeuAviso(...a),
  },
}));

import { MyAlertSettings } from '../MyAlertSettings';
import { typesForScope, validatePessoal } from '@/lib/discrepancias-aviso';

const MEUS_TIPOS = ['SEM_ESTIMATIVA', 'PARADO_ALEM_DO_NORMAL', 'ATRASADO_PARA_INICIAR', 'HORAS_ACIMA_DO_ESTIMADO'];
const state = (extra: Record<string, unknown> = {}) => ({
  ativo: false, escopo: 'MEUS', frequencia: 'DIARIA', diasSemana: [1, 2, 3, 4, 5], hora: '08:00', tipos: MEUS_TIPOS,
  podeEscopoSquad: false, contaJiraCadastrada: true, ultimoEnvioEm: null, proximoEnvioEm: null, ...extra,
});

beforeEach(() => {
  getMeuAviso.mockReset(); saveMeuAviso.mockReset();
});

describe('aviso pessoal: helpers', () => {
  it('"sem responsável" não se aplica aos meus itens, mas vale no panorama', () => {
    const all = ['SEM_ESTIMATIVA', 'SEM_RESPONSAVEL'];
    expect(typesForScope(all, 'MEUS')).toEqual(['SEM_ESTIMATIVA']);
    expect(typesForScope(all, 'SQUAD')).toEqual(all);
  });

  it('valida o que o servidor também recusaria', () => {
    const ok = { ativo: true, escopo: 'MEUS' as const, frequencia: 'DIARIA' as const, diasSemana: [], hora: '08:00', tipos: ['SEM_ESTIMATIVA'] };
    expect(validatePessoal(ok, true)).toBeNull();
    expect(validatePessoal(ok, false)).toMatch(/Meu perfil › Jira/);
    expect(validatePessoal({ ...ok, ativo: false }, false)).toBeNull();
    expect(validatePessoal({ ...ok, escopo: 'SQUAD' }, false)).toBeNull();
    expect(validatePessoal({ ...ok, frequencia: 'SEMANAL' }, true)).toMatch(/dia da semana/);
    expect(validatePessoal({ ...ok, tipos: ['SEM_RESPONSAVEL'] }, true)).toMatch(/tipo/);
    expect(validatePessoal({ ...ok, hora: '05:00' }, true)).toMatch(/06:00/);
  });
});

describe('MyAlertSettings', () => {
  it('começa desligado e o dev não vê a escolha do panorama nem "sem responsável"', async () => {
    getMeuAviso.mockResolvedValue(state());
    render(<MyAlertSettings squadId="S1" />);
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
    expect((screen.getByRole('checkbox', { name: /Quero receber este aviso/ }) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByText(/panorama da squad \(todos/)).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Sem responsável' })).toBeNull();
    expect((screen.getByRole('checkbox', { name: 'Sem estimativa' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/se você ligou o Meu Google Chat, lá também. Nada vai para o Jira/)).toBeTruthy();
  });

  it('o dev liga o aviso e salva só o que escolheu', async () => {
    getMeuAviso.mockResolvedValue(state());
    saveMeuAviso.mockImplementation(async (_s: string, c: Record<string, unknown>) => state({ ...c, proximoEnvioEm: '2026-12-17T11:00:00Z' }));
    render(<MyAlertSettings squadId="S1" />);
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
    fireEvent.click(screen.getByRole('checkbox', { name: /Quero receber este aviso/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Atrasado para iniciar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(saveMeuAviso).toHaveBeenCalled());
    const [squad, body] = saveMeuAviso.mock.calls[0];
    expect(squad).toBe('S1');
    expect(body).toMatchObject({ ativo: true, escopo: 'MEUS', frequencia: 'DIARIA', hora: '08:00' });
    expect(body.tipos).toEqual(['SEM_ESTIMATIVA', 'PARADO_ALEM_DO_NORMAL', 'HORAS_ACIMA_DO_ESTIMADO']);
    expect((await screen.findByRole('status')).textContent).toMatch(/Você será avisado: Todo dia útil às 08:00/);
  });

  it('semanal sem dia escolhido: bloqueia o botão e diz o motivo', async () => {
    getMeuAviso.mockResolvedValue(state({ ativo: true }));
    render(<MyAlertSettings squadId="S1" />);
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
    fireEvent.click(screen.getByRole('radio', { name: /dias da semana escolhidos/ }));
    for (const d of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex']) fireEvent.click(screen.getByRole('checkbox', { name: d }));
    expect((screen.getByRole('alert')).textContent).toMatch(/ao menos um dia/);
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('sem conta do Jira: avisa e abre o perfil na linha do Jira, e não deixa ligar os meus itens', async () => {
    getMeuAviso.mockResolvedValue(state({ ativo: true, contaJiraCadastrada: false }));
    render(<MyAlertSettings squadId="S1" />);
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
    expect((screen.getAllByRole('alert')[0]).textContent).toMatch(/sua conta no Jira/);
    fireEvent.click(screen.getByRole('button', { name: 'Conectar o meu Jira' }));
    expect(openProfile).toHaveBeenCalledWith('jira');
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('a liderança escolhe o panorama e passa a ver "sem responsável"', async () => {
    getMeuAviso.mockResolvedValue(state({ podeEscopoSquad: true }));
    saveMeuAviso.mockImplementation(async (_s: string, c: Record<string, unknown>) => state({ ...c, podeEscopoSquad: true }));
    render(<MyAlertSettings squadId="S1" />);
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
    expect(screen.queryByRole('checkbox', { name: 'Sem responsável' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /panorama da squad/ }));
    expect(await screen.findByText(/deixa de receber também o aviso geral/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sem responsável' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Quero receber este aviso/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(saveMeuAviso).toHaveBeenCalled());
    expect(saveMeuAviso.mock.calls[0][1]).toMatchObject({ escopo: 'SQUAD', ativo: true });
    expect(saveMeuAviso.mock.calls[0][1].tipos).toContain('SEM_RESPONSAVEL');
  });

  it('erro do servidor ao salvar aparece e a tela continua usável', async () => {
    getMeuAviso.mockResolvedValue(state());
    saveMeuAviso.mockRejectedValue(new Error('Conecte o seu Jira em Meu perfil › Jira para receber o aviso dos seus itens.'));
    render(<MyAlertSettings squadId="S1" />);
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
    fireEvent.click(screen.getByRole('checkbox', { name: /Quero receber este aviso/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Meu perfil › Jira/);
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('falha ao carregar: mostra o erro e deixa tentar de novo', async () => {
    getMeuAviso.mockRejectedValueOnce(new Error('Falhou geral')).mockResolvedValueOnce(state());
    render(<MyAlertSettings squadId="S1" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Falhou geral');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByRole('form', { name: /Configurar os meus avisos/ });
  });
});
