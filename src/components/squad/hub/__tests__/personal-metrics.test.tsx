import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const meuTrabalho = vi.fn();
const estimativas = vi.fn();
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
const openProfile = vi.hoisted(() => vi.fn());
vi.mock('@/components/profile/open-profile', () => ({ useOpenProfile: () => openProfile }));
vi.mock('@/app/squad/metricas-pessoais-api', () => ({
  metricasPessoaisApi: { meuTrabalho: (...a: unknown[]) => meuTrabalho(...a), estimativas: (...a: unknown[]) => estimativas(...a) },
}));

import { MyWork } from '../MyWork';
import { EstimateAccuracy } from '../EstimateAccuracy';
import { fmtHoras, fmtPct } from '@/lib/metricas-pessoais';

const trabalho = (extra: Record<string, unknown> = {}) => ({
  sprintId: '1', sprintNome: 'Sprint 7', contaJiraCadastrada: true, temHoras: true, aFazer: 1, emAndamento: 1, concluidos: 1,
  horasLancadas: 8, horasRestantes: 10, horasLivres: 30, cargaPercentual: 33.3, sinal: 'folga', diasUteisRestantes: 5,
  leitura: '2 itens seus em aberto, 10 h restantes para 30 h livres: há folga.',
  itens: [
    { chave: 'ABC-3', titulo: 'Em curso', tipo: 'Bug', status: 'In Progress', categoria: 'indeterminate', estimativaHoras: 8, restanteHoras: 4, lancadoHoras: 2, foraDoNormal: ['Sem estimativa', 'Parado além do normal'] },
    { chave: 'ABC-1', titulo: 'Feito', tipo: 'Task', status: 'Done', categoria: 'done', estimativaHoras: 4, restanteHoras: null, lancadoHoras: 5, foraDoNormal: [] },
  ], ...extra,
});

const precisao = (extra: Record<string, unknown> = {}) => ({
  sprintId: '1', sprintNome: 'Sprint 7', geradoEm: '2026-12-11T10:00:00Z', concluidos: 7, considerados: 5, semHorasLancadas: 1, semEstimativa: 1,
  estimadoHoras: 50, lancadoHoras: 50, razaoPercentual: 100, noAlvo: 3, acima: 1, abaixo: 1, amostraSuficiente: true,
  porTipo: [{ tipo: 'Story', itens: 2, estimadoHoras: 20, lancadoHoras: 25, razaoPercentual: 125 }],
  maioresDesvios: [{ chave: 'D-2', titulo: 'Estourou', tipo: 'Story', estimadoHoras: 10, lancadoHoras: 15, razaoPercentual: 150 }],
  leitura: 'Nos itens concluídos, o lançado foi 100% do estimado: a estimativa está perto do real.', ...extra,
});

beforeEach(() => { meuTrabalho.mockReset(); estimativas.mockReset(); });

describe('formatação', () => {
  it('nulo vira travessão, nunca falso zero; vírgula decimal', () => {
    expect(fmtHoras(null)).toBe('—');
    expect(fmtHoras(0)).toBe('0 h');
    expect(fmtHoras(5.5)).toBe('5,5 h');
    expect(fmtPct(undefined)).toBe('—');
    expect(fmtPct(33.3)).toBe('33,3%');
  });
});

describe('MyWork — O que está comigo?', () => {
  it('mostra a leitura, os números, os itens e o que está fora do normal; chave vira link do Jira', async () => {
    meuTrabalho.mockResolvedValue(trabalho());
    render(<MyWork squadId="S1" jiraDomain="empresa.atlassian.net" />);
    await screen.findByText(/2 itens seus em aberto/);
    expect(meuTrabalho).toHaveBeenCalledWith('S1');
    expect(screen.getByText('Horas livres até o fim')).toBeTruthy();
    expect(screen.getByText('5 dias úteis depois de hoje')).toBeTruthy();
    expect(screen.getByText('33,3%')).toBeTruthy();
    expect(screen.getByText(/Fora do normal: Sem estimativa, Parado além do normal/)).toBeTruthy();
    const link = screen.getByRole('link', { name: /ABC-3/ });
    expect(link.getAttribute('href')).toBe('https://empresa.atlassian.net/browse/ABC-3');
    expect(screen.getAllByText('—').length).toBeGreaterThan(0); // restante do concluído
  });

  it('quem não lança horas vê os itens, sem carga nem horas lançadas', async () => {
    meuTrabalho.mockResolvedValue(trabalho({ temHoras: false, horasLancadas: null, horasLivres: null, cargaPercentual: null, sinal: null }));
    render(<MyWork squadId="S1" />);
    await screen.findByText(/2 itens seus em aberto/);
    expect(screen.queryByText('Carga do que resta')).toBeNull();
    expect(screen.queryByText('Horas lançadas')).toBeNull();
    expect(screen.getByText('Horas restantes')).toBeTruthy();
  });

  it('sem conta do Jira: só o aviso e o botão que abre o perfil no Jira, sem números', async () => {
    meuTrabalho.mockResolvedValue(trabalho({ contaJiraCadastrada: false, itens: [], leitura: 'Conecte o seu Jira em Meu perfil › Jira para ver os seus itens.' }));
    render(<MyWork squadId="S1" />);
    await screen.findByText(/Conecte o seu Jira/);
    fireEvent.click(screen.getByRole('button', { name: 'Conectar o meu Jira' }));
    expect(openProfile).toHaveBeenCalledWith('jira');
    expect(screen.queryByText('A fazer')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('erro: mostra a mensagem e deixa tentar de novo', async () => {
    meuTrabalho.mockRejectedValueOnce(new Error('Falhou geral')).mockResolvedValueOnce(trabalho());
    render(<MyWork squadId="S1" />);
    expect((await screen.findByRole('alert')).textContent).toBe('Falhou geral');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByText(/2 itens seus em aberto/);
  });
});

describe('EstimateAccuracy — Estamos estimando bem?', () => {
  it('mostra a razão, os contadores, o quadro por tipo e os maiores desvios, sem nomes de pessoas', async () => {
    estimativas.mockResolvedValue(precisao());
    render(<EstimateAccuracy squadId="S1" jiraDomain="empresa.atlassian.net" />);
    await screen.findByText(/a estimativa está perto do real/);
    expect(screen.getAllByText('Lançado ÷ estimado').length).toBe(2); // cartão e coluna da tabela
    expect(screen.getAllByText('100%').length).toBeGreaterThan(0);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('1 acima · 1 abaixo')).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Story' })).toBeTruthy();
    expect(screen.getByText('Onde a estimativa mais errou')).toBeTruthy();
    expect(screen.getByRole('link', { name: /D-2/ }).getAttribute('href')).toBe('https://empresa.atlassian.net/browse/D-2');
    expect(screen.getByText(/estimado 10 h · lançado 15 h \(150%\)/)).toBeTruthy();
    expect(screen.getByText(/Não mostra nomes de pessoas/)).toBeTruthy();
  });

  it('amostra pequena é dita na tela', async () => {
    estimativas.mockResolvedValue(precisao({ considerados: 2, amostraSuficiente: false, leitura: 'Só 2 itens concluídos têm estimativa e horas lançadas (menos de 5): ainda não dá para concluir.' }));
    render(<EstimateAccuracy squadId="S1" />);
    await screen.findByText(/ainda não dá para concluir/);
    expect(screen.getByText('amostra pequena')).toBeTruthy();
  });

  it('sem base: só a leitura honesta, sem cartões nem tabela', async () => {
    estimativas.mockResolvedValue(precisao({ concluidos: 0, considerados: 0, estimadoHoras: null, lancadoHoras: null, razaoPercentual: null, porTipo: [], maioresDesvios: [],
      leitura: 'Nenhum item da sprint ativa foi concluído ainda. Volte depois das primeiras entregas.' }));
    render(<EstimateAccuracy squadId="S1" />);
    await screen.findByText(/Nenhum item da sprint ativa foi concluído/);
    expect(screen.queryAllByText('Lançado ÷ estimado').length).toBe(0);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('erro: mostra a mensagem e deixa tentar de novo', async () => {
    estimativas.mockRejectedValueOnce(new Error('Falhou geral')).mockResolvedValueOnce(precisao());
    render(<EstimateAccuracy squadId="S1" />);
    expect((await screen.findByRole('alert')).textContent).toBe('Falhou geral');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByText(/a estimativa está perto do real/);
  });
});
