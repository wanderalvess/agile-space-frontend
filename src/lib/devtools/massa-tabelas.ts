/**
 * Massa de Dados › Tabelas: contrato com o servidor (que lê o DDL e gera os scripts) e o estado da tela. O motor
 * mora no backend para a tela, a API v1 e o MCP gerarem exatamente o mesmo script.
 */

export interface MassaAviso {
  tabela: string | null;
  coluna: string | null;
  texto: string;
}

export interface ColunaAnalise {
  nome: string;
  tipo: string;
  obrigatoria: boolean;
  chavePrimaria: boolean;
  /** "TABELA.COLUNA" de onde a coluna tira o valor (declarada ou deduzida pelo nome). */
  referencia: string | null;
  referenciaInferida: boolean;
  padrao: string | null;
  comentario: string | null;
  permitidos: string[];
  sugestao: string;
  sugestaoTexto: string;
  /** Entra no INSERT sem a pessoa mexer (no modo de colunas escolhido). */
  incluida: boolean;
}

export interface TabelaAnalise {
  nome: string;
  chavePrimaria: string[];
  colunas: ColunaAnalise[];
  obrigatorias: number;
}

export interface MassaAnalise {
  tabelas: TabelaAnalise[];
  avisos: MassaAviso[];
  tipos: string[];
}

export interface MassaRegra {
  tipo: string;
  valor?: string | null;
  valores?: string[] | null;
  inicio?: number | null;
  passo?: number | null;
  ref?: string | null;
}

export interface PedidoTabela {
  nome: string;
  quantidade: number;
  regras?: Record<string, MassaRegra> | null;
}

export type ModoColunas = 'OBRIGATORIAS' | 'RECONHECIDAS' | 'TODAS';

export interface MassaOpcoes {
  colunas: ModoColunas;
  esquema: string;
  maiusculas: boolean;
  semente?: number | null;
}

export interface MassaPedido {
  ddl: string;
  tabelas: PedidoTabela[];
  opcoes: MassaOpcoes;
}

export interface MassaResultado {
  sql: string;
  limpeza: string;
  ordem: { tabela: string; linhas: number; colunas: number }[];
  amostras: { tabela: string; colunas: string[]; linhas: string[][] }[];
  avisos: MassaAviso[];
  semente: number;
}

export interface ReceitaResumo {
  id: string;
  nome: string;
  descricao: string | null;
  tabelas: string[];
  autor: string | null;
  atualizadoEm: string;
  podeApagar: boolean;
}

export interface Receita {
  id: string;
  nome: string;
  descricao: string | null;
  ddl: string;
  tabelas: PedidoTabela[];
  opcoes: MassaOpcoes | null;
  autor: string | null;
  atualizadoEm: string;
  podeApagar: boolean;
}

export const MAX_LINHAS = 1000;

/** Rótulos das formas de preencher (o servidor manda os nomes; estes são os textos da tela). */
export const TIPO_LABEL: Record<string, string> = {
  SEQUENCIA: 'Sequência',
  REFERENCIA: 'Vem de outra tabela',
  PADRAO: 'Valor padrão do banco',
  PERMITIDOS: 'Um dos valores do CHECK',
  CPF: 'CPF válido',
  CNPJ: 'CNPJ válido',
  NOME_PESSOA: 'Nome de pessoa',
  RAZAO_SOCIAL: 'Razão social',
  FANTASIA: 'Nome fantasia',
  PRODUTO: 'Descrição de produto',
  EMAIL: 'E-mail',
  TELEFONE: 'Telefone',
  CEP: 'CEP',
  ENDERECO: 'Endereço',
  NUMERO_ENDERECO: 'Número do endereço',
  COMPLEMENTO: 'Complemento',
  BAIRRO: 'Bairro',
  CIDADE: 'Cidade',
  UF: 'UF',
  PAIS: 'País',
  IE: 'Inscrição estadual (ISENTO)',
  DATA: 'Data recente',
  DATA_CADASTRO: 'Data de cadastro',
  DATA_NASCIMENTO: 'Data de nascimento',
  VALOR: 'Valor em dinheiro',
  QUANTIDADE: 'Quantidade',
  PERCENTUAL: 'Percentual',
  EMBALAGEM: 'Embalagem (UN, CX 12...)',
  FLAG: 'S ou N (fica N)',
  CODIGO_SEM_ORIGEM: 'Código de outra tabela (fica 1)',
  OBSERVACAO: 'Observação',
  TEXTO: 'Texto de teste',
  NUMERO: 'Número',
  NULO: 'Nulo',
  OMITIR: 'Fora do INSERT',
  FIXO: 'Valor fixo',
  LISTA: 'Lista de valores',
};

/** Escolhas que aparecem primeiro no menu (as mais usadas para ajustar uma coluna). */
const PRIMEIROS = ['FIXO', 'LISTA', 'SEQUENCIA', 'REFERENCIA', 'NULO', 'OMITIR'];
/** Só fazem sentido quando a coluna tem padrão / CHECK. */
const CONDICIONAIS = new Set(['PADRAO', 'PERMITIDOS']);

export const MODO_LABEL: Record<ModoColunas, string> = {
  OBRIGATORIAS: 'Só obrigatórias',
  RECONHECIDAS: 'Obrigatórias e cadastrais',
  TODAS: 'Todas',
};

// ------------------------------------------------------------------ estado da tela

export interface RegraUI {
  tipo: string;
  valor: string;
  valores: string;
  inicio: string;
  passo: string;
  ref: string;
}

export interface TabelaUI {
  incluir: boolean;
  quantidade: string;
  regras: Record<string, RegraUI>;
}

export type EstadoTabelas = Record<string, TabelaUI>;

export const AUTO = 'AUTO';
export const regraVazia = (tipo = AUTO): RegraUI => ({ tipo, valor: '', valores: '', inicio: '', passo: '', ref: '' });

/** Estado para uma análise nova, aproveitando o que a pessoa já tinha escolhido nas mesmas tabelas. */
export function estadoPara(analise: MassaAnalise, anterior: EstadoTabelas = {}): EstadoTabelas {
  const out: EstadoTabelas = {};
  for (const t of analise.tabelas) {
    const antes = anterior[t.nome];
    const regras: Record<string, RegraUI> = {};
    if (antes) {
      for (const c of t.colunas) if (antes.regras[c.nome]) regras[c.nome] = antes.regras[c.nome];
    }
    out[t.nome] = { incluir: antes?.incluir ?? true, quantidade: antes?.quantidade ?? '10', regras };
  }
  return out;
}

/** Estado a partir de uma receita salva: tabelas fora da receita ficam desmarcadas. */
export function estadoDaReceita(analise: MassaAnalise, receita: Pick<Receita, 'tabelas'>): EstadoTabelas {
  const porNome = new Map(receita.tabelas.map((t) => [t.nome.toUpperCase(), t]));
  const out: EstadoTabelas = {};
  for (const t of analise.tabelas) {
    const r = porNome.get(t.nome.toUpperCase());
    const regras: Record<string, RegraUI> = {};
    for (const [col, regra] of Object.entries(r?.regras ?? {})) {
      regras[col.toUpperCase()] = {
        tipo: regra.tipo,
        valor: regra.valor ?? '',
        valores: (regra.valores ?? []).join(', '),
        inicio: regra.inicio == null ? '' : String(regra.inicio),
        passo: regra.passo == null ? '' : String(regra.passo),
        ref: regra.ref ?? '',
      };
    }
    out[t.nome] = { incluir: !!r, quantidade: String(r?.quantidade ?? 10), regras };
  }
  return out;
}

/** "10" -> 10; vazio, texto ou fora de 0 a 1.000 -> null. */
export function quantidade(raw: string): number | null {
  if (!/^\s*\d+\s*$/.test(raw)) return null;
  const n = parseInt(raw, 10);
  return n >= 0 && n <= MAX_LINHAS ? n : null;
}

const INTEIRO = /^\s*-?\d+\s*$/;

/** O que falta para a regra valer; null = ok. */
export function erroDaRegra(r: RegraUI): string | null {
  switch (r.tipo) {
    case 'FIXO':
      return r.valor.trim() ? null : 'Informe o valor fixo.';
    case 'LISTA':
      return listaDe(r.valores).length ? null : 'Informe ao menos um valor (separe por vírgula).';
    case 'SEQUENCIA':
      if (r.inicio.trim() && !INTEIRO.test(r.inicio)) return 'O início precisa ser um número inteiro.';
      if (r.passo.trim() && (!INTEIRO.test(r.passo) || parseInt(r.passo, 10) === 0)) return 'O passo precisa ser um inteiro diferente de zero.';
      return null;
    case 'REFERENCIA':
      return /^[^.\s]+\.[^.\s]+$/.test(r.ref.trim()) ? null : 'Escolha de qual tabela e coluna vem o valor.';
    default:
      return null;
  }
}

export function listaDe(texto: string): string[] {
  return texto.split(/[,;\n]/).map((v) => v.trim()).filter(Boolean);
}

function regraParaServidor(r: RegraUI): MassaRegra {
  const out: MassaRegra = { tipo: r.tipo };
  if (r.tipo === 'FIXO') out.valor = r.valor.trim();
  if (r.tipo === 'LISTA') out.valores = listaDe(r.valores);
  if (r.tipo === 'SEQUENCIA') {
    if (r.inicio.trim()) out.inicio = parseInt(r.inicio, 10);
    if (r.passo.trim()) out.passo = parseInt(r.passo, 10);
  }
  if (r.tipo === 'REFERENCIA') out.ref = r.ref.trim().toUpperCase();
  return out;
}

export interface Montagem {
  pedido: MassaPedido | null;
  erros: { tabela: string; coluna?: string; texto: string }[];
}

/** Pedido ao servidor a partir da tela; junta o que impede gerar. */
export function montarPedido(ddl: string, analise: MassaAnalise, estado: EstadoTabelas, opcoes: MassaOpcoes): Montagem {
  const erros: Montagem['erros'] = [];
  const tabelas: PedidoTabela[] = [];
  for (const t of analise.tabelas) {
    const ui = estado[t.nome];
    if (!ui?.incluir) continue;
    const q = quantidade(ui.quantidade);
    if (q === null) erros.push({ tabela: t.nome, texto: `Quantidade de ${t.nome}: de 0 a ${MAX_LINHAS.toLocaleString('pt-BR')}.` });
    const regras: Record<string, MassaRegra> = {};
    for (const [col, r] of Object.entries(ui.regras)) {
      if (r.tipo === AUTO) continue;
      const e = erroDaRegra(r);
      if (e) erros.push({ tabela: t.nome, coluna: col, texto: `${t.nome}.${col}: ${e}` });
      else regras[col] = regraParaServidor(r);
    }
    tabelas.push({ nome: t.nome, quantidade: q ?? 0, regras });
  }
  if (tabelas.length === 0) erros.push({ tabela: '', texto: 'Marque ao menos uma tabela.' });
  const esquema = opcoes.esquema.trim();
  if (esquema && !/^[A-Za-z][\w$#]{0,127}$/.test(esquema)) {
    erros.push({ tabela: '', texto: 'Esquema: use só o nome do dono das tabelas (ex.: WINTHOR).' });
  }
  if (erros.length) return { pedido: null, erros };
  return { pedido: { ddl, tabelas, opcoes: { ...opcoes, esquema } }, erros };
}

/** Opções do menu "Como preencher" para uma coluna. */
export function opcoesDeTipo(c: ColunaAnalise): { value: string; label: string }[] {
  const out = [{ value: AUTO, label: `Automático: ${c.sugestaoTexto}` }];
  const visto = new Set<string>([AUTO]);
  const add = (v: string) => {
    if (visto.has(v)) return;
    if (CONDICIONAIS.has(v) && !(v === 'PADRAO' ? !!c.padrao : c.permitidos.length > 0)) return;
    visto.add(v);
    out.push({ value: v, label: TIPO_LABEL[v] ?? v });
  };
  PRIMEIROS.forEach(add);
  Object.keys(TIPO_LABEL).forEach(add);
  return out;
}

/** "TABELA.COLUNA" das tabelas marcadas, chaves primárias primeiro (para "Vem de outra tabela"). */
export function opcoesDeReferencia(analise: MassaAnalise, estado: EstadoTabelas, propria: string): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  for (const t of analise.tabelas) {
    if (!estado[t.nome]?.incluir) continue;
    const cols = [...t.colunas].sort((a, b) => Number(b.chavePrimaria) - Number(a.chavePrimaria));
    for (const c of cols) {
      if (t.nome === propria && !c.chavePrimaria) continue;
      out.push({ value: `${t.nome}.${c.nome}`, label: `${t.nome}.${c.nome}${c.chavePrimaria ? ' (chave)' : ''}` });
    }
  }
  return out;
}

/** Quantas colunas da tabela a pessoa ajustou à mão. */
export function ajustes(ui: TabelaUI | undefined): number {
  return ui ? Object.values(ui.regras).filter((r) => r.tipo !== AUTO).length : 0;
}

export function nomeDoArquivo(resultado: MassaResultado | null, tipo: 'insert' | 'limpeza'): string {
  const tabelas = (resultado?.ordem ?? []).map((o) => o.tabela.toLowerCase()).slice(0, 4).join('-');
  const base = tipo === 'insert' ? 'massa' : 'limpeza';
  return tabelas ? `${base}-${tabelas}.sql` : `${base}.sql`;
}

// ------------------------------------------------------------------ ajuda

/** DDL de exemplo no estilo do WinThor. As colunas são ilustrativas: não é o esquema real. */
export const DDL_EXEMPLO = `-- Exemplo com colunas ilustrativas (não é o esquema real). Troque pelo DDL das suas tabelas.
CREATE TABLE PCFORNEC (
  CODFORNEC  NUMBER(6)     NOT NULL,
  FORNECEDOR VARCHAR2(60)  NOT NULL,
  FANTASIA   VARCHAR2(40),
  CGC        VARCHAR2(18),
  EMAIL      VARCHAR2(100),
  CONSTRAINT PK_PCFORNEC PRIMARY KEY (CODFORNEC)
);

CREATE TABLE PCCLIENT (
  CODCLI     NUMBER(6)     NOT NULL,
  CLIENTE    VARCHAR2(60)  NOT NULL,
  CGCENT     VARCHAR2(18),
  TIPOFJ     VARCHAR2(1)   NOT NULL,
  ENDERENT   VARCHAR2(40),
  BAIRROENT  VARCHAR2(20),
  MUNICENT   VARCHAR2(15),
  ESTENT     VARCHAR2(2),
  CEPENT     VARCHAR2(9),
  TELENT     VARCHAR2(13),
  EMAIL      VARCHAR2(100),
  DTCADASTRO DATE DEFAULT SYSDATE,
  CODPRACA   NUMBER(4)     NOT NULL,
  CONSTRAINT PK_PCCLIENT PRIMARY KEY (CODCLI),
  CONSTRAINT CK_PCCLIENT_TIPOFJ CHECK (TIPOFJ IN ('F', 'J'))
);

CREATE TABLE PCPRODUT (
  CODPROD    NUMBER(6)     NOT NULL,
  DESCRICAO  VARCHAR2(40)  NOT NULL,
  EMBALAGEM  VARCHAR2(12)  NOT NULL,
  CODFORNEC  NUMBER(6),
  CONSTRAINT PK_PCPRODUT PRIMARY KEY (CODPROD)
);

CREATE TABLE PCPEDC (
  NUMPED     NUMBER(10)    NOT NULL,
  DATA       DATE          NOT NULL,
  CODCLI     NUMBER(6)     NOT NULL,
  CODFILIAL  VARCHAR2(2)   NOT NULL,
  VLTOTAL    NUMBER(12,2),
  CONSTRAINT PK_PCPEDC PRIMARY KEY (NUMPED)
);

CREATE TABLE PCPEDI (
  NUMPED     NUMBER(10)    NOT NULL,
  CODPROD    NUMBER(6)     NOT NULL,
  NUMSEQ     NUMBER(4)     NOT NULL,
  QT         NUMBER(10,3)  NOT NULL,
  PVENDA     NUMBER(12,4)  NOT NULL,
  CONSTRAINT PK_PCPEDI PRIMARY KEY (NUMPED, CODPROD, NUMSEQ)
);
ALTER TABLE PCPEDI ADD CONSTRAINT FK_PCPEDI_PCPEDC FOREIGN KEY (NUMPED) REFERENCES PCPEDC (NUMPED);
`;

/** DDL pronto do Oracle (precisa de permissão no DBMS_METADATA). */
export function consultaDdl(dono: string, tabelas: string[]): string {
  const o = (dono || 'WINTHOR').toUpperCase();
  const ts = tabelas.length ? tabelas : ['PCCLIENT', 'PCPRODUT', 'PCFORNEC', 'PCPEDC', 'PCPEDI'];
  return [
    `-- Uma linha por tabela. No SQL Developer, rode com F5 (como script) e copie a saída.`,
    `SET LONG 200000 PAGESIZE 0 LINESIZE 32767`,
    ...ts.map((t) => `SELECT DBMS_METADATA.GET_DDL('TABLE', '${t.toUpperCase()}', '${o}') FROM DUAL;`),
    `-- Chaves estrangeiras (se existirem):`,
    ...ts.map((t) => `SELECT DBMS_METADATA.GET_DEPENDENT_DDL('REF_CONSTRAINT', '${t.toUpperCase()}', '${o}') FROM DUAL;`),
  ].join('\n');
}

/** Consulta ao dicionário (não precisa de DBMS_METADATA). Copie o resultado COM os cabeçalhos. */
export function consultaDicionario(dono: string, tabelas: string[]): string {
  const o = (dono || 'WINTHOR').toUpperCase();
  const ts = (tabelas.length ? tabelas : ['PCCLIENT', 'PCPRODUT', 'PCFORNEC', 'PCPEDC', 'PCPEDI']).map((t) => `'${t.toUpperCase()}'`).join(', ');
  return `SELECT c.table_name, c.column_name, c.data_type, c.char_length, c.data_length,
       c.data_precision, c.data_scale, c.nullable,
       (SELECT 'S' FROM all_cons_columns cc
          JOIN all_constraints k ON k.owner = cc.owner AND k.constraint_name = cc.constraint_name
         WHERE k.constraint_type = 'P' AND cc.owner = c.owner
           AND cc.table_name = c.table_name AND cc.column_name = c.column_name
           AND ROWNUM = 1) AS pk,
       (SELECT r.table_name || '.' || rc.column_name
          FROM all_cons_columns fc
          JOIN all_constraints f ON f.owner = fc.owner AND f.constraint_name = fc.constraint_name
                                AND f.constraint_type = 'R'
          JOIN all_cons_columns rc ON rc.owner = f.r_owner AND rc.constraint_name = f.r_constraint_name
                                  AND rc.position = fc.position
          JOIN all_constraints r ON r.owner = rc.owner AND r.constraint_name = rc.constraint_name
         WHERE fc.owner = c.owner AND fc.table_name = c.table_name AND fc.column_name = c.column_name
           AND ROWNUM = 1) AS fk
  FROM all_tab_columns c
 WHERE c.owner = '${o}'
   AND c.table_name IN (${ts})
 ORDER BY c.table_name, c.column_id;`;
}
