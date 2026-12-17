'use client';

/**
 * Massa de Dados › Tabelas: cola o DDL (ou o resultado da consulta ao dicionário), ajusta como cada coluna é preenchida
 * e sai com o script de INSERT na ordem certa (pai antes do filho) e o de limpeza. O servidor do portal só lê o texto
 * e monta o script: nada conecta no banco. As escolhas podem virar uma receita da squad (usada também pela API e MCP).
 */

import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen, ChevronDown, CircleAlert, Copy, Database, Download, FileCode2, KeyRound, Link2, Loader2, Pencil, RefreshCw, Save,
  Search, Table2, Trash2, Wand2,
} from 'lucide-react';
import { FIELD_LABEL, OptionGroup, Segmented, ToggleChip, ToolButton } from '@/components/devtools/tool-kit';
import { ConfirmDialog, Modal, SelectField } from '@/components/room-kit';
import { FIELD, TONES } from '@/components/room-kit/tokens';
import { Checkbox } from '@/components/ui/checkbox';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useToast } from '@/hooks/use-toast';
import { massaTabelasApi } from '@/lib/devtools/massa-tabelas-api';
import {
  AUTO,
  DDL_EXEMPLO,
  MODO_LABEL,
  ajustes,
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
  type EstadoTabelas,
  type MassaAnalise,
  type MassaOpcoes,
  type MassaResultado,
  type ModoColunas,
  type ReceitaResumo,
  type RegraUI,
  type TabelaAnalise,
} from '@/lib/devtools/massa-tabelas';
import { cn } from '@/lib/utils';

type Vista = 'insert' | 'limpeza' | 'previa' | 'avisos';
const MODOS = (Object.keys(MODO_LABEL) as ModoColunas[]).map((m) => ({ value: m, label: MODO_LABEL[m] }));
const MUITAS_COLUNAS = 40;
const SEM_RECEITA = '__nenhuma__';

function baixar(nome: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

const CHIP = 'inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold';

export function MassaTabelas() {
  const { toast } = useToast();
  const { squadId, squadName } = useActiveSquad();

  const [ddl, setDdl] = useState('');
  const [editandoDdl, setEditandoDdl] = useState(true);
  const [opcoes, setOpcoes] = useState<MassaOpcoes>({ colunas: 'RECONHECIDAS', esquema: '', maiusculas: true });
  const [analise, setAnalise] = useState<MassaAnalise | null>(null);
  const [ddlLido, setDdlLido] = useState('');
  const [estado, setEstado] = useState<EstadoTabelas>({});
  const [aberta, setAberta] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [errosForm, setErrosForm] = useState<{ tabela: string; coluna?: string; texto: string }[]>([]);
  const [resultado, setResultado] = useState<MassaResultado | null>(null);
  const [desatualizado, setDesatualizado] = useState(false);
  const [vista, setVista] = useState<Vista>('insert');
  const [fixarSemente, setFixarSemente] = useState(false);

  const [receitas, setReceitas] = useState<ReceitaResumo[] | null>(null);
  const [receitaId, setReceitaId] = useState('');
  const [salvarAberto, setSalvarAberto] = useState(false);
  const [apagarAberto, setApagarAberto] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState(false);

  useEffect(() => {
    if (!squadId) return;
    let vivo = true;
    massaTabelasApi.receitas(squadId).then(
      (r) => { if (vivo) setReceitas(r); },
      () => { if (vivo) setReceitas([]); },
    );
    return () => { vivo = false; };
  }, [squadId]);

  const receitaAtual = receitas?.find((r) => r.id === receitaId) ?? null;

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast({ title: 'Copiado para a área de transferência' });
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'O navegador bloqueou o acesso à área de transferência.', variant: 'destructive' });
    }
  };

  // ------------------------------------------------------------------ ler e gerar

  async function gerar(a: MassaAnalise | null = analise, est: EstadoTabelas = estado, texto = ddlLido, op: MassaOpcoes = opcoes) {
    if (!a) return;
    const { pedido, erros } = montarPedido(texto, a, est, {
      ...op,
      semente: fixarSemente && resultado ? resultado.semente : null,
    });
    setErrosForm(erros);
    if (!pedido) return;
    setGerando(true);
    setErro(null);
    try {
      setResultado(await massaTabelasApi.gerar(pedido));
      setDesatualizado(false);
    } catch (e) {
      setErro((e as Error)?.message || 'Não foi possível gerar o script.');
    } finally {
      setGerando(false);
    }
  }

  async function ler(texto = ddl, base?: (a: MassaAnalise) => EstadoTabelas, op: MassaOpcoes = opcoes) {
    if (!texto.trim()) {
      setErro('Cole o DDL das tabelas (ou use o exemplo).');
      return;
    }
    setLendo(true);
    setErro(null);
    try {
      const a = await massaTabelasApi.analisar(texto, op);
      const est = base ? base(a) : estadoPara(a, estado);
      setAnalise(a);
      setDdlLido(texto);
      setEstado(est);
      if (a.tabelas.length) {
        setEditandoDdl(false);
        await gerar(a, est, texto, op);
      } else {
        setResultado(null);
      }
    } catch (e) {
      setErro((e as Error)?.message || 'Não foi possível ler o DDL.');
    } finally {
      setLendo(false);
    }
  }

  const mudar = (fn: (e: EstadoTabelas) => EstadoTabelas) => {
    setEstado((e) => fn(e));
    if (resultado) setDesatualizado(true);
  };
  const mudarTabela = (nome: string, patch: Partial<EstadoTabelas[string]>) =>
    mudar((e) => ({ ...e, [nome]: { ...e[nome], ...patch } }));
  const mudarRegra = (tabela: string, coluna: string, patch: Partial<RegraUI>) =>
    mudar((e) => {
      const t = e[tabela];
      const atual = t.regras[coluna] ?? regraVazia();
      return { ...e, [tabela]: { ...t, regras: { ...t.regras, [coluna]: { ...atual, ...patch } } } };
    });
  const mudarOpcoes = (patch: Partial<MassaOpcoes>) => {
    const op = { ...opcoes, ...patch };
    setOpcoes(op);
    // O modo de colunas muda o que entra no INSERT: relê para a lista mostrar certo.
    if (patch.colunas && analise) void ler(ddlLido, (a) => estadoPara(a, estado), op);
    else if (resultado) setDesatualizado(true);
  };

  // ------------------------------------------------------------------ receitas

  async function abrirReceita(id: string) {
    if (id === SEM_RECEITA) {
      setReceitaId('');
      return;
    }
    if (!squadId) return;
    setReceitaId(id);
    setLendo(true);
    setErro(null);
    try {
      const r = await massaTabelasApi.receita(squadId, id);
      const op: MassaOpcoes = {
        colunas: r.opcoes?.colunas ?? 'RECONHECIDAS',
        esquema: r.opcoes?.esquema ?? '',
        maiusculas: r.opcoes?.maiusculas ?? true,
      };
      setOpcoes(op);
      setDdl(r.ddl);
      setLendo(false);
      await ler(r.ddl, (a) => estadoDaReceita(a, r), op);
    } catch (e) {
      setErro((e as Error)?.message || 'Não foi possível abrir a receita.');
      setLendo(false);
    }
  }

  async function salvarReceita(nome: string, descricao: string, comoNova: boolean) {
    if (!squadId || !analise) return;
    const { pedido, erros } = montarPedido(ddlLido, analise, estado, opcoes);
    if (!pedido) {
      setErrosForm(erros);
      throw new Error('Corrija os pontos marcados antes de salvar.');
    }
    const body = { nome, descricao, ddl: ddlLido, tabelas: pedido.tabelas, opcoes: pedido.opcoes };
    const salva = receitaId && !comoNova
      ? await massaTabelasApi.atualizar(squadId, receitaId, body)
      : await massaTabelasApi.criar(squadId, body);
    setReceitas(await massaTabelasApi.receitas(squadId));
    setReceitaId(salva.id);
    toast({ title: 'Receita salva', description: `"${salva.nome}" fica disponível para a squad ${squadName}, na API e no MCP.` });
  }

  async function apagarReceita() {
    if (!squadId || !receitaId) return;
    try {
      await massaTabelasApi.apagar(squadId, receitaId);
      setReceitas(await massaTabelasApi.receitas(squadId));
      setReceitaId('');
      toast({ title: 'Receita apagada' });
    } catch (e) {
      toast({ title: 'Não foi possível apagar', description: (e as Error)?.message, variant: 'destructive' });
    }
  }

  // ------------------------------------------------------------------ derivados

  const marcadas = analise?.tabelas.filter((t) => estado[t.nome]?.incluir) ?? [];
  const totalLinhas = marcadas.reduce((n, t) => n + (quantidade(estado[t.nome].quantidade) ?? 0), 0);
  const avisos = resultado?.avisos ?? [];
  const textoVista = vista === 'limpeza' ? resultado?.limpeza ?? '' : resultado?.sql ?? '';
  const ordemTexto = resultado?.ordem.map((o) => `${o.tabela} (${o.linhas})`).join(' → ');

  return (
    <>
      {/* ------------------------------------------------------------ estrutura */}
      <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label="Tabelas e colunas">
        <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <h2 className="text-[15px] font-bold text-foreground">Tabelas e colunas</h2>
          <span className="flex-1" />
          <ToolButton onClick={() => setAjudaAberta(true)} className="h-8 text-[13px]">
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Como pegar o DDL
          </ToolButton>
          {!analise || editandoDdl ? (
            <ToolButton primary onClick={() => void ler()} disabled={lendo} className="h-8 text-[13px]">
              {lendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Wand2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              Ler estrutura
            </ToolButton>
          ) : (
            <ToolButton onClick={() => setEditandoDdl(true)} className="h-8 text-[13px]">
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Editar DDL
            </ToolButton>
          )}
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <p className="rounded-[10px] border border-border bg-muted/40 px-3 py-2 text-[13px] leading-relaxed text-muted-foreground">
            Esta aba usa o servidor do portal só para ler o DDL e montar o texto do script. Nada conecta no banco e nada é executado:
            você confere e roda num banco de teste.
          </p>

          {squadId && (
            <OptionGroup label={`Receitas da squad ${squadName}`}>
              <SelectField
                value={receitaId || SEM_RECEITA}
                onChange={(v) => void abrirReceita(v)}
                options={[
                  { value: SEM_RECEITA, label: receitas === null ? 'Carregando…' : receitas.length ? 'Escolha uma receita' : 'Nenhuma receita salva ainda' },
                  ...(receitas ?? []).map((r) => ({ value: r.id, label: `${r.nome} · ${r.tabelas.length} ${r.tabelas.length === 1 ? 'tabela' : 'tabelas'}` })),
                ]}
                aria-label="Receita da squad"
                className="w-[260px] max-w-full"
              />
              <ToolButton onClick={() => setSalvarAberto(true)} disabled={!analise || lendo} className="h-9 text-[13px]">
                <Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />{receitaId ? 'Salvar receita' : 'Salvar como receita'}
              </ToolButton>
              {receitaAtual?.podeApagar && (
                <ToolButton onClick={() => setApagarAberto(true)} className={cn('h-9 text-[13px]', TONES.danger.text)} aria-label={`Apagar a receita ${receitaAtual.nome}`}>
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Apagar
                </ToolButton>
              )}
              {receitaAtual?.descricao && <span className="basis-full text-[13px] text-muted-foreground">{receitaAtual.descricao}</span>}
            </OptionGroup>
          )}

          {(!analise || editandoDdl) && (
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="massa-ddl" className={FIELD_LABEL}>DDL das tabelas (CREATE TABLE ou resultado da consulta ao dicionário)</label>
                <button type="button" onClick={() => setDdl(DDL_EXEMPLO)} className="text-[13px] font-semibold text-primary underline-offset-2 hover:underline">
                  Usar exemplo
                </button>
              </div>
              <textarea
                id="massa-ddl"
                value={ddl}
                onChange={(e) => setDdl(e.target.value)}
                spellCheck={false}
                rows={12}
                placeholder={'CREATE TABLE PCCLIENT (\n  CODCLI NUMBER(6) NOT NULL,\n  ...\n);'}
                className={cn(FIELD, 'min-h-[220px] resize-y py-2 font-code text-[13px] leading-relaxed')}
              />
              {analise && (
                <span className="text-[13px] text-muted-foreground">Ao ler de novo, as escolhas das tabelas que continuarem no DDL são mantidas.</span>
              )}
            </div>
          )}

          {erro && (
            <p role="alert" className={cn('flex items-start gap-2 rounded-[10px] px-3 py-2 text-[13px]', TONES.danger.chip)}>
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />{erro}
            </p>
          )}

          {analise && analise.tabelas.length === 0 && !erro && (
            <p role="status" className="text-sm text-muted-foreground">{analise.avisos[0]?.texto ?? 'Nenhuma tabela encontrada no DDL.'}</p>
          )}

          {analise && analise.tabelas.length > 0 && (
            <>
              <div className="flex flex-col gap-3">
                <OptionGroup label="Colunas no INSERT">
                  <Segmented label="Colunas no INSERT" options={MODOS} value={opcoes.colunas} onChange={(colunas) => mudarOpcoes({ colunas })} />
                </OptionGroup>
                <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                  <OptionGroup label="Dono das tabelas (opcional)">
                    <input
                      value={opcoes.esquema}
                      onChange={(e) => mudarOpcoes({ esquema: e.target.value })}
                      placeholder="WINTHOR"
                      aria-label="Dono das tabelas"
                      className={cn(FIELD, 'h-9 w-40 font-code')}
                    />
                  </OptionGroup>
                  <OptionGroup label="Texto">
                    <ToggleChip on={opcoes.maiusculas} onChange={(maiusculas) => mudarOpcoes({ maiusculas })} title="Nomes e endereços em maiúsculas e sem acento, como em muitos sistemas legados">
                      Maiúsculas sem acento
                    </ToggleChip>
                  </OptionGroup>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className={FIELD_LABEL}>
                  {analise.tabelas.length} {analise.tabelas.length === 1 ? 'tabela' : 'tabelas'} no DDL · {marcadas.length} no lote · {totalLinhas.toLocaleString('pt-BR')} linhas
                </span>
                <ul className="flex flex-col gap-2">
                  {analise.tabelas.map((t) => (
                    <TabelaItem
                      key={t.nome}
                      tabela={t}
                      analise={analise}
                      estado={estado}
                      aberta={aberta === t.nome}
                      onAbrir={() => setAberta((a) => (a === t.nome ? null : t.nome))}
                      onTabela={(patch) => mudarTabela(t.nome, patch)}
                      onRegra={(col, patch) => mudarRegra(t.nome, col, patch)}
                      erros={errosForm.filter((e) => e.tabela === t.nome)}
                    />
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------ script */}
      <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label="Script gerado">
        <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <h2 className="text-[15px] font-bold text-foreground">Script</h2>
          {desatualizado && <span className={cn(CHIP, TONES.warn.chip)}>Mudou: gere de novo</span>}
          <span className="flex-1" />
          <ToolButton primary onClick={() => void gerar()} disabled={!analise || gerando || lendo || !analise.tabelas.length} className="h-8 text-[13px]">
            {gerando ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            {resultado ? 'Gerar de novo' : 'Gerar'}
          </ToolButton>
          <ToolButton onClick={() => void copiar(textoVista)} disabled={!textoVista || vista === 'previa' || vista === 'avisos'} className="h-8 text-[13px]">
            <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Copiar
          </ToolButton>
          <ToolButton
            onClick={() => baixar(nomeDoArquivo(resultado, vista === 'limpeza' ? 'limpeza' : 'insert'), textoVista)}
            disabled={!textoVista || vista === 'previa' || vista === 'avisos'}
            className="h-8 text-[13px]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Baixar .sql
          </ToolButton>
        </header>

        {resultado && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2">
            <Segmented
              label="O que ver"
              value={vista}
              onChange={setVista}
              options={[
                { value: 'insert', label: 'INSERT' },
                { value: 'limpeza', label: 'Limpeza' },
                { value: 'previa', label: 'Prévia' },
                { value: 'avisos', label: avisos.length ? `Avisos (${avisos.length})` : 'Avisos' },
              ]}
            />
            {ordemTexto && <span className="min-w-0 truncate text-[13px] text-muted-foreground" title={ordemTexto}>Ordem: {ordemTexto}</span>}
          </div>
        )}

        {errosForm.length > 0 && (
          <div role="alert" className={cn('mx-4 mt-3 flex flex-col gap-1 rounded-[10px] px-3 py-2 text-[13px]', TONES.danger.chip)}>
            <strong className="font-semibold">Antes de gerar, ajuste:</strong>
            {errosForm.map((e, i) => <span key={i}>{e.texto}</span>)}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto">
          {!resultado ? (
            <div className="flex h-full flex-col items-center justify-center gap-2.5 bg-background p-8 text-center">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                {gerando || lendo ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" /> : <Database className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />}
              </span>
              <h3 className="text-[17px] font-bold text-foreground">{gerando || lendo ? 'Montando o script…' : 'Cole o DDL e leia a estrutura'}</h3>
              <p className="max-w-[420px] text-sm leading-relaxed text-muted-foreground">
                As tabelas saem na ordem das chaves (pai antes do filho), os filhos usam as chaves geradas dos pais, CPF e CNPJ
                são válidos e os valores cabem nas colunas. Junto vem o script de limpeza.
              </p>
              {!ddl && (
                <ToolButton onClick={() => { setDdl(DDL_EXEMPLO); void ler(DDL_EXEMPLO); }} className="mt-1 h-9 text-[13px]">
                  <FileCode2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Experimentar com o exemplo
                </ToolButton>
              )}
            </div>
          ) : vista === 'previa' ? (
            <Previa resultado={resultado} />
          ) : vista === 'avisos' ? (
            <ListaAvisos avisos={avisos} onAjustar={(t) => { setAberta(t); }} />
          ) : textoVista ? (
            <pre className={cn('min-w-max p-4 font-code text-[13px] leading-relaxed text-foreground', desatualizado && 'opacity-60')}>{textoVista}</pre>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">Sem script de limpeza: nenhuma tabela do lote tem chave primária com valor conhecido.</p>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-4 py-2 text-[13px] text-muted-foreground">
          {resultado ? (
            <>
              <span>
                {resultado.ordem.reduce((n, o) => n + o.linhas, 0).toLocaleString('pt-BR')} linhas em {resultado.ordem.length}{' '}
                {resultado.ordem.length === 1 ? 'tabela' : 'tabelas'} · dados fictícios, só para banco de teste
              </span>
              <span className="flex-1" />
              <ToggleChip on={fixarSemente} onChange={setFixarSemente} title="Com a semente fixa, Gerar de novo repete os mesmos valores (útil para comparar ajustes)">
                Repetir valores · semente {resultado.semente}
              </ToggleChip>
            </>
          ) : (
            <span>Aguardando o DDL.</span>
          )}
        </footer>
      </section>

      <AjudaDdl
        open={ajudaAberta}
        onOpenChange={setAjudaAberta}
        tabelas={analise?.tabelas.map((t) => t.nome) ?? []}
        dono={opcoes.esquema}
        onCopiar={copiar}
      />
      <SalvarReceita
        open={salvarAberto}
        onOpenChange={setSalvarAberto}
        atual={receitaAtual}
        onSalvar={salvarReceita}
      />
      <ConfirmDialog
        open={apagarAberto}
        onOpenChange={setApagarAberto}
        tone="danger"
        title={`Apagar a receita "${receitaAtual?.nome ?? ''}"?`}
        description="Ela some para toda a squad, inclusive na API e no MCP. Não dá para desfazer."
        confirmLabel="Apagar"
        onConfirm={() => void apagarReceita()}
      />
    </>
  );
}

// ------------------------------------------------------------------ tabela e colunas

function TabelaItem({
  tabela, analise, estado, aberta, onAbrir, onTabela, onRegra, erros,
}: {
  tabela: TabelaAnalise;
  analise: MassaAnalise;
  estado: EstadoTabelas;
  aberta: boolean;
  onAbrir: () => void;
  onTabela: (patch: Partial<EstadoTabelas[string]>) => void;
  onRegra: (coluna: string, patch: Partial<RegraUI>) => void;
  erros: { coluna?: string; texto: string }[];
}) {
  const ui = estado[tabela.nome];
  const q = ui ? quantidade(ui.quantidade) : 10;
  const n = ajustes(ui);
  const idCols = `massa-cols-${tabela.nome}`;
  if (!ui) return null;
  return (
    <li className={cn('rounded-xl border bg-background', ui.incluir ? 'border-border' : 'border-dashed border-border opacity-70', erros.length && 'border-red-500/60')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <Checkbox
          checked={ui.incluir}
          onCheckedChange={(v) => onTabela({ incluir: v === true })}
          aria-label={`Incluir ${tabela.nome} no lote`}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 font-code text-sm font-semibold text-foreground">
            <Table2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />{tabela.nome}
          </span>
          <span className="text-xs text-muted-foreground">
            {tabela.colunas.length} colunas · {tabela.obrigatorias} obrigatórias
            {tabela.chavePrimaria.length ? ` · chave ${tabela.chavePrimaria.join(' + ')}` : ' · sem chave primária'}
            {n ? ` · ${n} ${n === 1 ? 'ajuste' : 'ajustes'}` : ''}
          </span>
        </span>
        <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
          Linhas
          <input
            value={ui.quantidade}
            onChange={(e) => onTabela({ quantidade: e.target.value })}
            inputMode="numeric"
            disabled={!ui.incluir}
            aria-label={`Linhas de ${tabela.nome}`}
            aria-invalid={q === null}
            className={cn(FIELD, 'h-9 w-20 font-code', q === null && 'border-red-500')}
          />
        </label>
        <ToolButton onClick={onAbrir} aria-expanded={aberta} aria-controls={idCols} disabled={!ui.incluir} className="h-9 text-[13px]">
          Colunas
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform motion-reduce:transition-none', aberta && 'rotate-180')} strokeWidth={1.5} aria-hidden="true" />
        </ToolButton>
      </div>
      {erros.length > 0 && (
        <p className={cn('px-3 pb-2 text-[13px]', TONES.danger.text)}>{erros.map((e) => e.texto).join(' ')}</p>
      )}
      {aberta && ui.incluir && <ColunasEditor id={idCols} tabela={tabela} analise={analise} estado={estado} onRegra={onRegra} />}
    </li>
  );
}

function entra(c: ColunaAnalise, r: RegraUI | undefined): boolean {
  if (r && r.tipo !== AUTO) return r.tipo !== 'OMITIR' && r.tipo !== 'PADRAO';
  return c.incluida || (c.obrigatoria && c.sugestao === 'REFERENCIA');
}

function ColunasEditor({
  id, tabela, analise, estado, onRegra,
}: {
  id: string;
  tabela: TabelaAnalise;
  analise: MassaAnalise;
  estado: EstadoTabelas;
  onRegra: (coluna: string, patch: Partial<RegraUI>) => void;
}) {
  const ui = estado[tabela.nome];
  const [busca, setBusca] = useState('');
  const [soAsQueEntram, setSoAsQueEntram] = useState(tabela.colunas.length > MUITAS_COLUNAS);
  const refs = useMemo(() => opcoesDeReferencia(analise, estado, tabela.nome), [analise, estado, tabela.nome]);
  const termo = busca.trim().toUpperCase();
  const visiveis = tabela.colunas.filter((c) => {
    if (termo && !c.nome.includes(termo) && !(c.comentario ?? '').toUpperCase().includes(termo)) return false;
    if (soAsQueEntram && !entra(c, ui.regras[c.nome]) && !(ui.regras[c.nome] && ui.regras[c.nome].tipo !== AUTO)) return false;
    return true;
  });

  return (
    <div id={id} className="flex flex-col gap-2 border-t border-border px-3 pb-3 pt-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar colunas"
            aria-label={`Filtrar colunas de ${tabela.nome}`}
            className={cn(FIELD, 'h-9 pl-8 text-[13px]')}
          />
        </span>
        <ToggleChip on={soAsQueEntram} onChange={setSoAsQueEntram}>Só as que entram no INSERT</ToggleChip>
        <span className="text-xs text-muted-foreground">{visiveis.length} de {tabela.colunas.length}</span>
      </div>
      <ul className="flex flex-col divide-y divide-border/70">
        {visiveis.map((c) => (
          <ColunaLinha
            key={c.nome}
            tabela={tabela.nome}
            coluna={c}
            regra={ui.regras[c.nome] ?? regraVazia()}
            refs={refs}
            onRegra={(patch) => onRegra(c.nome, patch)}
          />
        ))}
        {visiveis.length === 0 && <li className="py-3 text-[13px] text-muted-foreground">Nenhuma coluna com esse filtro.</li>}
      </ul>
    </div>
  );
}

function ColunaLinha({
  tabela, coluna: c, regra, refs, onRegra,
}: {
  tabela: string;
  coluna: ColunaAnalise;
  regra: RegraUI;
  refs: { value: string; label: string }[];
  onRegra: (patch: Partial<RegraUI>) => void;
}) {
  const erro = regra.tipo !== AUTO ? erroDaRegra(regra) : null;
  const vai = entra(c, regra);
  return (
    <li className="grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(200px,240px)] sm:items-start">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={cn('font-code text-[13px] font-semibold', vai ? 'text-foreground' : 'text-muted-foreground')}>{c.nome}</span>
          <span className="font-code text-xs text-muted-foreground">{c.tipo}</span>
          {c.chavePrimaria && <span className={cn(CHIP, TONES.brand.chip)}><KeyRound className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />Chave</span>}
          {c.obrigatoria && !c.chavePrimaria && <span className={cn(CHIP, TONES.neutral.chip)}>Obrigatória</span>}
          {c.referencia && (
            <span className={cn(CHIP, TONES.neutral.chip)} title={c.referenciaInferida ? 'Ligação deduzida pelo nome da chave da outra tabela' : 'Chave estrangeira declarada'}>
              <Link2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />{c.referencia}{c.referenciaInferida ? ' (pelo nome)' : ''}
            </span>
          )}
          {c.padrao && <span className={cn(CHIP, TONES.neutral.chip)} title="O banco preenche quando a coluna fica fora do INSERT">Padrão {c.padrao}</span>}
          {c.permitidos.length > 0 && <span className={cn(CHIP, TONES.neutral.chip)}>Aceita {c.permitidos.join(', ')}</span>}
        </span>
        {c.comentario && <span className="text-xs text-muted-foreground">{c.comentario}</span>}
        {!vai && regra.tipo === AUTO && <span className="text-xs text-muted-foreground">Fica fora do INSERT neste modo.</span>}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <SelectField
          value={regra.tipo}
          onChange={(tipo) => onRegra({ tipo, ref: tipo === 'REFERENCIA' && !regra.ref && c.referencia ? c.referencia : regra.ref })}
          options={opcoesDeTipo(c)}
          aria-label={`Como preencher ${tabela}.${c.nome}`}
          className="w-full"
        />
        {regra.tipo === 'FIXO' && (
          <input value={regra.valor} onChange={(e) => onRegra({ valor: e.target.value })} placeholder="Ex.: 1  ou  =SYSDATE"
            aria-label={`Valor fixo de ${c.nome}`} className={cn(FIELD, 'h-9 font-code text-[13px]')} />
        )}
        {regra.tipo === 'LISTA' && (
          <input value={regra.valores} onChange={(e) => onRegra({ valores: e.target.value })} placeholder="Ex.: A, B, C"
            aria-label={`Valores de ${c.nome}`} className={cn(FIELD, 'h-9 font-code text-[13px]')} />
        )}
        {regra.tipo === 'SEQUENCIA' && (
          <span className="flex gap-2">
            <input value={regra.inicio} onChange={(e) => onRegra({ inicio: e.target.value })} placeholder="Início" inputMode="numeric"
              aria-label={`Início da sequência de ${c.nome}`} className={cn(FIELD, 'h-9 font-code text-[13px]')} />
            <input value={regra.passo} onChange={(e) => onRegra({ passo: e.target.value })} placeholder="Passo" inputMode="numeric"
              aria-label={`Passo da sequência de ${c.nome}`} className={cn(FIELD, 'h-9 w-20 font-code text-[13px]')} />
          </span>
        )}
        {regra.tipo === 'REFERENCIA' && (
          refs.length ? (
            <SelectField value={regra.ref || ''} onChange={(ref) => onRegra({ ref })} options={refs} placeholder="De qual tabela.coluna"
              aria-label={`De onde vem ${c.nome}`} className="w-full" />
          ) : (
            <span className="text-xs text-muted-foreground">Marque no lote a tabela de onde vem o valor.</span>
          )
        )}
        {erro && <span className={cn('text-xs', TONES.danger.text)}>{erro}</span>}
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ resultado

function Previa({ resultado }: { resultado: MassaResultado }) {
  return (
    <div className="flex flex-col gap-4 p-4">
      {resultado.amostras.map((a) => {
        const total = resultado.ordem.find((o) => o.tabela === a.tabela)?.linhas ?? a.linhas.length;
        return (
          <section key={a.tabela} aria-label={`Prévia de ${a.tabela}`} className="overflow-hidden rounded-xl border border-border">
            <header className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
              <span className="font-code text-[13px] font-semibold text-foreground">{a.tabela}</span>
              <span className="text-xs text-muted-foreground">{Math.min(a.linhas.length, total)} de {total} linhas</span>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full min-w-max border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border">
                    {a.colunas.map((c) => <th key={c} scope="col" className="px-3 py-2 font-code text-xs font-bold text-muted-foreground">{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {a.linhas.map((l, i) => (
                    <tr key={i} className={cn('border-b border-border last:border-0', i % 2 && 'bg-muted/30')}>
                      {l.map((v, j) => <td key={j} className="max-w-[240px] truncate px-3 py-1.5 font-code text-foreground" title={v}>{v || '—'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ListaAvisos({ avisos, onAjustar }: { avisos: { tabela: string | null; coluna: string | null; texto: string }[]; onAjustar: (tabela: string) => void }) {
  if (!avisos.length) return <p className="p-4 text-sm text-muted-foreground">Nada a revisar: todas as colunas obrigatórias têm um valor que faz sentido.</p>;
  return (
    <ul className="flex flex-col" aria-live="polite">
      {avisos.map((a, i) => (
        <li key={i} className="flex items-start gap-3 border-b border-border px-4 py-3">
          <CircleAlert className={cn('mt-0.5 h-4 w-4 shrink-0', TONES.warn.text)} strokeWidth={1.5} aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            {a.tabela && <span className="font-code text-xs font-semibold text-muted-foreground">{a.tabela}{a.coluna ? `.${a.coluna}` : ''}</span>}
            <span className="text-[13px] text-foreground">{a.texto}</span>
          </span>
          {a.tabela && (
            <ToolButton onClick={() => onAjustar(a.tabela as string)} className="h-8 shrink-0 text-[13px]" aria-label={`Ajustar ${a.tabela}${a.coluna ? `.${a.coluna}` : ''}`}>
              Ajustar
            </ToolButton>
          )}
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ diálogos

function AjudaDdl({
  open, onOpenChange, tabelas, dono, onCopiar,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tabelas: string[];
  dono: string;
  onCopiar: (t: string) => void;
}) {
  const ddl = consultaDdl(dono, tabelas);
  const dic = consultaDicionario(dono, tabelas);
  return (
    <Modal open={open} onOpenChange={onOpenChange} size="lg" icon={BookOpen} title="Como pegar o DDL das tabelas"
      description="Rode uma das consultas no banco de teste (SQL Developer, PL/SQL Developer ou outro) e cole o resultado aqui.">
      <div className="flex flex-col gap-4 text-[13px]">
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">Opção 1: DDL pronto (DBMS_METADATA)</h3>
            <ToolButton onClick={() => onCopiar(ddl)} className="h-8 text-[13px]"><Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Copiar</ToolButton>
          </div>
          <p className="text-muted-foreground">Traz tudo: tipos, NOT NULL, padrões, CHECK e chaves. Precisa de permissão para o DBMS_METADATA.</p>
          <pre className="max-h-48 overflow-auto rounded-[10px] border border-border bg-muted/40 p-3 font-code text-xs leading-relaxed text-foreground">{ddl}</pre>
        </section>
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">Opção 2: consulta ao dicionário</h3>
            <ToolButton onClick={() => onCopiar(dic)} className="h-8 text-[13px]"><Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />Copiar</ToolButton>
          </div>
          <p className="text-muted-foreground">
            Funciona sem permissão especial. Copie o resultado <strong className="font-semibold text-foreground">com os cabeçalhos</strong> (no SQL Developer:
            clique na grade, Ctrl+A e depois Ctrl+Shift+C) e cole aqui. Não traz padrões nem CHECK.
          </p>
          <pre className="max-h-48 overflow-auto rounded-[10px] border border-border bg-muted/40 p-3 font-code text-xs leading-relaxed text-foreground">{dic}</pre>
        </section>
        <p className="text-muted-foreground">
          Troque WINTHOR pelo dono das tabelas no seu banco, se for outro. Muitas ligações do WinThor não estão declaradas como chave
          estrangeira: a ferramenta deduz pelo nome (CODCLI do pedido vem de PCCLIENT.CODCLI) quando as duas tabelas estão no lote.
        </p>
      </div>
    </Modal>
  );
}

function SalvarReceita({
  open, onOpenChange, atual, onSalvar,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  atual: ReceitaResumo | null;
  onSalvar: (nome: string, descricao: string, comoNova: boolean) => Promise<void>;
}) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preenche o formulário ao abrir
    setNome(atual?.nome ?? '');
    setDescricao(atual?.descricao ?? '');
    setErro(null);
  }, [open, atual]);

  async function salvar(comoNova: boolean) {
    if (!nome.trim()) {
      setErro('Dê um nome à receita.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar(nome.trim(), descricao.trim(), comoNova);
      onOpenChange(false);
    } catch (e) {
      setErro((e as Error)?.message || 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      icon={Save}
      title={atual ? `Salvar a receita "${atual.nome}"` : 'Salvar como receita da squad'}
      description="Guarda o DDL, as tabelas, as quantidades e o que você ajustou em cada coluna. Toda a squad usa, inclusive pela API e pelo MCP."
      preventClose={salvando}
      footer={
        <>
          {atual && (
            <ToolButton onClick={() => void salvar(true)} disabled={salvando} className="h-9 text-[13px]">Salvar como nova</ToolButton>
          )}
          <ToolButton primary onClick={() => void salvar(false)} disabled={salvando} className="h-9 text-[13px]">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {atual ? 'Salvar alterações' : 'Salvar'}
          </ToolButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>Nome</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} placeholder="Ex.: Pedido com clientes e produtos"
            className={cn(FIELD, 'h-10')} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>Para que serve (opcional)</span>
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} rows={3}
            placeholder="Ex.: testar faturamento com 10 pedidos de 3 itens" className={cn(FIELD, 'resize-y py-2')} />
        </label>
        {erro && <p role="alert" className={cn('text-[13px]', TONES.danger.text)}>{erro}</p>}
      </div>
    </Modal>
  );
}
