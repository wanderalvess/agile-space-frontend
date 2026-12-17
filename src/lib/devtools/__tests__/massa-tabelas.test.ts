import { describe, expect, it } from 'vitest';
import {
  AUTO,
  consultaDdl,
  consultaDicionario,
  erroDaRegra,
  estadoDaReceita,
  estadoPara,
  montarPedido,
  nomeDoArquivo,
  opcoesDeReferencia,
  opcoesDeTipo,
  quantidade,
  regraVazia,
  type ColunaAnalise,
  type MassaAnalise,
  type MassaOpcoes,
} from '../massa-tabelas';

const col = (nome: string, extra: Partial<ColunaAnalise> = {}): ColunaAnalise => ({
  nome, tipo: 'NUMBER(6)', obrigatoria: true, chavePrimaria: false, referencia: null, referenciaInferida: false, padrao: null,
  comentario: null, permitidos: [], sugestao: 'NUMERO', sugestaoTexto: 'Número', incluida: true, ...extra,
});

const ANALISE: MassaAnalise = {
  tabelas: [
    { nome: 'PCCLIENT', chavePrimaria: ['CODCLI'], obrigatorias: 2, colunas: [col('CODCLI', { chavePrimaria: true }), col('CLIENTE', { tipo: 'VARCHAR2(60)' })] },
    { nome: 'PCPEDC', chavePrimaria: ['NUMPED'], obrigatorias: 2, colunas: [col('NUMPED', { chavePrimaria: true }), col('CODCLI', { referencia: 'PCCLIENT.CODCLI', referenciaInferida: true })] },
  ],
  avisos: [],
  tipos: [],
};
const OP: MassaOpcoes = { colunas: 'RECONHECIDAS', esquema: '', maiusculas: true };

describe('massa por tabelas: estado da tela', () => {
  it('estado novo marca tudo com 10 linhas e mantém as escolhas de quem já estava', () => {
    const e = estadoPara(ANALISE);
    expect(e.PCCLIENT).toEqual({ incluir: true, quantidade: '10', regras: {} });
    const antes = { PCCLIENT: { incluir: false, quantidade: '3', regras: { CLIENTE: { ...regraVazia('FIXO'), valor: 'X' }, SUMIU: regraVazia('NULO') } } };
    const depois = estadoPara(ANALISE, antes);
    expect(depois.PCCLIENT.incluir).toBe(false);
    expect(depois.PCCLIENT.quantidade).toBe('3');
    expect(Object.keys(depois.PCCLIENT.regras)).toEqual(['CLIENTE']);
    expect(depois.PCPEDC.incluir).toBe(true);
  });

  it('receita: tabelas fora dela ficam desmarcadas e as regras voltam para a tela', () => {
    const e = estadoDaReceita(ANALISE, {
      tabelas: [{ nome: 'PCPEDC', quantidade: 4, regras: { CODCLI: { tipo: 'LISTA', valores: ['1', '2'] }, NUMPED: { tipo: 'SEQUENCIA', inicio: 100, passo: 5 } } }],
    });
    expect(e.PCCLIENT.incluir).toBe(false);
    expect(e.PCPEDC).toMatchObject({ incluir: true, quantidade: '4' });
    expect(e.PCPEDC.regras.CODCLI.valores).toBe('1, 2');
    expect(e.PCPEDC.regras.NUMPED).toMatchObject({ inicio: '100', passo: '5' });
  });

  it('quantidade aceita de 0 a 1.000', () => {
    expect(quantidade('10')).toBe(10);
    expect(quantidade(' 0 ')).toBe(0);
    expect(quantidade('1000')).toBe(1000);
    expect(quantidade('1001')).toBeNull();
    expect(quantidade('dez')).toBeNull();
    expect(quantidade('')).toBeNull();
  });

  it('cada regra diz o que falta', () => {
    expect(erroDaRegra({ ...regraVazia('FIXO') })).toMatch(/valor fixo/);
    expect(erroDaRegra({ ...regraVazia('LISTA'), valores: ' , ' })).toMatch(/ao menos um valor/);
    expect(erroDaRegra({ ...regraVazia('SEQUENCIA'), inicio: 'x' })).toMatch(/inteiro/);
    expect(erroDaRegra({ ...regraVazia('SEQUENCIA'), passo: '0' })).toMatch(/diferente de zero/);
    expect(erroDaRegra({ ...regraVazia('REFERENCIA'), ref: 'PCCLIENT' })).toMatch(/tabela e coluna/);
    expect(erroDaRegra({ ...regraVazia('REFERENCIA'), ref: 'PCCLIENT.CODCLI' })).toBeNull();
    expect(erroDaRegra(regraVazia('NULO'))).toBeNull();
  });
});

describe('massa por tabelas: pedido ao servidor', () => {
  it('só tabelas marcadas, regras automáticas ficam de fora, lista e sequência convertidas', () => {
    const e = estadoPara(ANALISE);
    e.PCCLIENT.incluir = false;
    e.PCPEDC.quantidade = '5';
    e.PCPEDC.regras = {
      CODCLI: { ...regraVazia('LISTA'), valores: '1; 2,3' },
      NUMPED: { ...regraVazia('SEQUENCIA'), inicio: '500', passo: '' },
      OUTRA: regraVazia(AUTO),
    };
    const { pedido, erros } = montarPedido('DDL', ANALISE, e, { ...OP, esquema: ' winthor ' });
    expect(erros).toEqual([]);
    expect(pedido).toEqual({
      ddl: 'DDL',
      tabelas: [{ nome: 'PCPEDC', quantidade: 5, regras: { CODCLI: { tipo: 'LISTA', valores: ['1', '2', '3'] }, NUMPED: { tipo: 'SEQUENCIA', inicio: 500 } } }],
      opcoes: { ...OP, esquema: 'winthor' },
    });
  });

  it('junta os erros e não monta o pedido', () => {
    const e = estadoPara(ANALISE);
    e.PCCLIENT.quantidade = '5000';
    e.PCPEDC.regras = { CODCLI: regraVazia('FIXO') };
    const r = montarPedido('DDL', ANALISE, e, { ...OP, esquema: 'X; DROP' });
    expect(r.pedido).toBeNull();
    expect(r.erros.map((x) => x.texto).join(' | ')).toMatch(/Quantidade de PCCLIENT.*PCPEDC\.CODCLI: Informe o valor fixo.*Esquema/);
    expect(r.erros.find((x) => x.coluna === 'CODCLI')?.tabela).toBe('PCPEDC');
  });

  it('nenhuma tabela marcada é erro', () => {
    const e = estadoPara(ANALISE);
    e.PCCLIENT.incluir = false;
    e.PCPEDC.incluir = false;
    expect(montarPedido('DDL', ANALISE, e, OP).erros[0].texto).toBe('Marque ao menos uma tabela.');
  });
});

describe('massa por tabelas: menus e ajuda', () => {
  it('o menu começa pelo automático com a sugestão e só mostra padrão/CHECK quando a coluna tem', () => {
    const simples = opcoesDeTipo(col('X', { sugestaoTexto: 'CPF válido' }));
    expect(simples[0]).toEqual({ value: 'AUTO', label: 'Automático: CPF válido' });
    expect(simples.slice(1, 7).map((o) => o.value)).toEqual(['FIXO', 'LISTA', 'SEQUENCIA', 'REFERENCIA', 'NULO', 'OMITIR']);
    expect(simples.some((o) => o.value === 'PADRAO' || o.value === 'PERMITIDOS')).toBe(false);
    const rica = opcoesDeTipo(col('X', { padrao: "'N'", permitidos: ['S', 'N'] }));
    expect(rica.some((o) => o.value === 'PADRAO')).toBe(true);
    expect(rica.some((o) => o.value === 'PERMITIDOS')).toBe(true);
    expect(new Set(rica.map((o) => o.value)).size).toBe(rica.length);
  });

  it('referências: só tabelas marcadas, chaves primeiro, sem colunas comuns da própria tabela', () => {
    const e = estadoPara(ANALISE);
    expect(opcoesDeReferencia(ANALISE, e, 'PCPEDC').map((o) => o.value)).toEqual(['PCCLIENT.CODCLI', 'PCCLIENT.CLIENTE', 'PCPEDC.NUMPED']);
    e.PCCLIENT.incluir = false;
    expect(opcoesDeReferencia(ANALISE, e, 'PCPEDC').map((o) => o.value)).toEqual(['PCPEDC.NUMPED']);
  });

  it('consultas para pegar o DDL usam o dono e as tabelas informadas', () => {
    expect(consultaDdl('', [])).toContain("DBMS_METADATA.GET_DDL('TABLE', 'PCCLIENT', 'WINTHOR')");
    expect(consultaDdl('vendas', ['pcfilial'])).toContain("GET_DDL('TABLE', 'PCFILIAL', 'VENDAS')");
    const dic = consultaDicionario('winthor', ['pcclient', 'PCPEDC']);
    expect(dic).toContain("c.owner = 'WINTHOR'");
    expect(dic).toContain("c.table_name IN ('PCCLIENT', 'PCPEDC')");
    expect(dic).toMatch(/AS pk,[\s\S]*AS fk/);
  });

  it('nome do arquivo segue as tabelas do lote', () => {
    const r = { ordem: [{ tabela: 'PCCLIENT', linhas: 1, colunas: 1 }, { tabela: 'PCPEDC', linhas: 1, colunas: 1 }] } as never;
    expect(nomeDoArquivo(r, 'insert')).toBe('massa-pcclient-pcpedc.sql');
    expect(nomeDoArquivo(r, 'limpeza')).toBe('limpeza-pcclient-pcpedc.sql');
    expect(nomeDoArquivo(null, 'insert')).toBe('massa.sql');
  });
});
