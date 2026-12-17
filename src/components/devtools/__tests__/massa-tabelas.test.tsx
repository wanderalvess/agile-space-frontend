import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api, toast } = vi.hoisted(() => ({
  api: {
    analisar: vi.fn(),
    gerar: vi.fn(),
    receitas: vi.fn(),
    receita: vi.fn(),
    criar: vi.fn(),
    atualizar: vi.fn(),
    apagar: vi.fn(),
  },
  toast: vi.fn(),
}));
vi.mock('@/lib/devtools/massa-tabelas-api', () => ({ massaTabelasApi: api }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'SQ1', squadName: 'Squad Teste' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

import { MassaTabelas } from '../tools/MassaTabelas';
import type { ColunaAnalise, MassaAnalise, MassaResultado } from '@/lib/devtools/massa-tabelas';

const col = (nome: string, extra: Partial<ColunaAnalise> = {}): ColunaAnalise => ({
  nome, tipo: 'NUMBER(6)', obrigatoria: true, chavePrimaria: false, referencia: null, referenciaInferida: false, padrao: null,
  comentario: null, permitidos: [], sugestao: 'NUMERO', sugestaoTexto: 'Número', incluida: true, ...extra,
});

const ANALISE: MassaAnalise = {
  tabelas: [
    { nome: 'PCCLIENT', chavePrimaria: ['CODCLI'], obrigatorias: 2, colunas: [
      col('CODCLI', { chavePrimaria: true, sugestao: 'SEQUENCIA', sugestaoTexto: 'Sequência' }),
      col('CLIENTE', { tipo: 'VARCHAR2(60)', sugestao: 'NOME_PESSOA', sugestaoTexto: 'Nome de pessoa' }),
      col('DTEXCLUSAO', { tipo: 'DATE', obrigatoria: false, incluida: false, sugestao: 'DATA', sugestaoTexto: 'Data recente' }),
    ] },
    { nome: 'PCPEDC', chavePrimaria: ['NUMPED'], obrigatorias: 2, colunas: [
      col('NUMPED', { chavePrimaria: true, sugestao: 'SEQUENCIA', sugestaoTexto: 'Sequência' }),
      col('CODCLI', { referencia: 'PCCLIENT.CODCLI', referenciaInferida: true, sugestao: 'REFERENCIA', sugestaoTexto: 'Vem de outra tabela' }),
    ] },
  ],
  avisos: [],
  tipos: [],
};

const RESULTADO: MassaResultado = {
  sql: "SET DEFINE OFF;\nINSERT INTO PCCLIENT (CODCLI, CLIENTE) VALUES (900001, 'ANA');\nCOMMIT;\n",
  limpeza: 'DELETE FROM PCCLIENT WHERE CODCLI IN (900001);\nCOMMIT;\n',
  ordem: [{ tabela: 'PCCLIENT', linhas: 10, colunas: 2 }, { tabela: 'PCPEDC', linhas: 10, colunas: 2 }],
  amostras: [{ tabela: 'PCCLIENT', colunas: ['CODCLI', 'CLIENTE'], linhas: [['900001', 'ANA']] }],
  avisos: [{ tabela: 'PCPEDC', coluna: 'CODFILIAL', texto: 'CODFILIAL é obrigatória e parece código de outra tabela: ficou 1.' }],
  semente: 42,
};

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  toast.mockReset();
  api.receitas.mockResolvedValue([]);
  api.analisar.mockResolvedValue(ANALISE);
  api.gerar.mockResolvedValue(RESULTADO);
});

async function lerExemplo() {
  render(<MassaTabelas />);
  fireEvent.click(screen.getByRole('button', { name: 'Usar exemplo' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ler estrutura' }));
  await screen.findByText(/INSERT INTO PCCLIENT/);
}

describe('Massa de Dados › Tabelas', () => {
  it('diz que usa o servidor do portal e que nada conecta no banco', () => {
    render(<MassaTabelas />);
    expect(screen.getByText(/usa o servidor do portal só para ler o DDL/).textContent).toContain('Nada conecta no banco');
  });

  it('DDL vazio não chama o servidor', () => {
    render(<MassaTabelas />);
    fireEvent.click(screen.getByRole('button', { name: 'Ler estrutura' }));
    expect(screen.getByRole('alert').textContent).toContain('Cole o DDL');
    expect(api.analisar).not.toHaveBeenCalled();
  });

  it('ler a estrutura já gera o script com todas as tabelas marcadas', async () => {
    await lerExemplo();
    expect(api.analisar).toHaveBeenCalledWith(expect.stringContaining('CREATE TABLE PCCLIENT'), expect.objectContaining({ colunas: 'RECONHECIDAS' }));
    const pedido = api.gerar.mock.calls[0][0];
    expect(pedido.tabelas.map((t: { nome: string; quantidade: number }) => [t.nome, t.quantidade])).toEqual([['PCCLIENT', 10], ['PCPEDC', 10]]);
    expect(pedido.opcoes.semente).toBeNull();
    expect(screen.getByText(/Ordem: PCCLIENT \(10\) → PCPEDC \(10\)/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar DDL' })).toBeTruthy();
  });

  it('limpeza, prévia e avisos aparecem nas vistas; "Ajustar" abre a tabela do aviso', async () => {
    await lerExemplo();
    fireEvent.click(screen.getByRole('button', { name: 'Limpeza' }));
    expect(screen.getByText(/DELETE FROM PCCLIENT/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Prévia' }));
    const previa = screen.getByRole('region', { name: 'Prévia de PCCLIENT' });
    expect(within(previa).getByText('ANA')).toBeTruthy();
    expect(within(previa).getByText('1 de 10 linhas')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Avisos (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar PCPEDC.CODFILIAL' }));
    expect(screen.getByRole('button', { name: /Colunas/, expanded: true })).toBeTruthy();
  });

  it('desmarcar tabela e mudar quantidade marca o script como desatualizado e vai no próximo pedido', async () => {
    await lerExemplo();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Incluir PCCLIENT no lote' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Linhas de PCPEDC' }), { target: { value: '25' } });
    expect(screen.getByText('Mudou: gere de novo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Gerar de novo' }));
    await waitFor(() => expect(api.gerar).toHaveBeenCalledTimes(2));
    expect(api.gerar.mock.calls[1][0].tabelas).toEqual([{ nome: 'PCPEDC', quantidade: 25, regras: {} }]);
  });

  it('quantidade inválida impede gerar e explica', async () => {
    await lerExemplo();
    fireEvent.change(screen.getByRole('textbox', { name: 'Linhas de PCPEDC' }), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar de novo' }));
    expect((await screen.findAllByText(/Quantidade de PCPEDC: de 0 a 1.000/)).length).toBeGreaterThan(0);
    expect(api.gerar).toHaveBeenCalledTimes(1);
  });

  it('o editor de colunas mostra chave, ligação deduzida e o que fica fora do INSERT', async () => {
    await lerExemplo();
    fireEvent.click(screen.getAllByRole('button', { name: /Colunas/ })[1]);
    expect(screen.getByText(/PCCLIENT\.CODCLI \(pelo nome\)/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Colunas/ })[0]);
    expect(screen.getByText('Fica fora do INSERT neste modo.')).toBeTruthy();
    expect(screen.getAllByText('Chave').length).toBeGreaterThan(0);
  });

  it('semente fixa repete os valores no próximo pedido', async () => {
    await lerExemplo();
    fireEvent.click(screen.getByRole('button', { name: /Repetir valores · semente 42/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Gerar de novo' }));
    await waitFor(() => expect(api.gerar).toHaveBeenCalledTimes(2));
    expect(api.gerar.mock.calls[1][0].opcoes.semente).toBe(42);
  });

  it('erro do servidor aparece sem quebrar a tela', async () => {
    api.analisar.mockRejectedValue(new Error('O DDL passou de 1 MB.'));
    render(<MassaTabelas />);
    fireEvent.click(screen.getByRole('button', { name: 'Usar exemplo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ler estrutura' }));
    expect((await screen.findByRole('alert')).textContent).toContain('1 MB');
  });

  it('salvar como receita manda DDL, tabelas e opções para a squad', async () => {
    api.criar.mockResolvedValue({ id: 'r1', nome: 'Pedidos' });
    await lerExemplo();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar como receita' }));
    fireEvent.change(screen.getByPlaceholderText(/Pedido com clientes/), { target: { value: 'Pedidos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.criar).toHaveBeenCalled());
    const [squad, body] = api.criar.mock.calls[0];
    expect(squad).toBe('SQ1');
    expect(body.nome).toBe('Pedidos');
    expect(body.ddl).toContain('CREATE TABLE PCCLIENT');
    expect(body.tabelas).toHaveLength(2);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Receita salva' }));
  });

  it('salvar sem nome não chama o servidor', async () => {
    await lerExemplo();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar como receita' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect((await screen.findAllByRole('alert')).some((a) => a.textContent?.includes('Dê um nome'))).toBe(true);
    expect(api.criar).not.toHaveBeenCalled();
  });

  it('a ajuda traz as duas consultas para pegar o DDL', async () => {
    render(<MassaTabelas />);
    fireEvent.click(screen.getByRole('button', { name: 'Como pegar o DDL' }));
    expect(await screen.findByText(/Opção 1: DDL pronto/)).toBeTruthy();
    expect(screen.getByText(/Opção 2: consulta ao dicionário/)).toBeTruthy();
    expect(document.body.textContent).toContain('DBMS_METADATA.GET_DDL');
    expect(document.body.textContent).toContain('all_tab_columns');
  });
});
