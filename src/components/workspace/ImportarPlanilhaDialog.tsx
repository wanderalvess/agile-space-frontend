'use client';

/**
 * Importar as observações de uma planilha de controle para o "Meu trabalho". Não substitui o Jira: o servidor lê o
 * arquivo, confere cada número de issue no Jira e devolve o que achou. As achadas viram observação/stack; as não
 * achadas aparecem aqui para a pessoa vincular a outra issue, virar trabalho fora do Jira ou ignorar.
 */

import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  buildApply, importSummary, manualTitle, shortDate,
  type ImportApplied, type ImportCheck, type ImportMissing, type MissingChoice,
} from '@/lib/meu-trabalho';
import { cn } from '@/lib/utils';
import { meuTrabalhoApi } from './meu-trabalho-api';

const CELL = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

function MissingRow({ item, choice, onChoose }: { item: ImportMissing; choice: MissingChoice; onChoose: (c: MissingChoice) => void }) {
  const [typed, setTyped] = useState(item.chave);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function link() {
    const chave = typed.trim().toUpperCase();
    if (!chave) { setError('Digite o número da issue.'); return; }
    setChecking(true);
    setError(null);
    try {
      const is = await meuTrabalhoApi.findIssue(chave);
      onChoose({ kind: 'link', chave: is.chave, titulo: is.titulo });
    } catch (e) {
      setError((e as Error)?.message || 'Não achei essa issue no Jira.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 border-b border-border/60 px-3 py-3 last:border-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xs font-semibold text-muted-foreground">Linha {item.linha}</span>
        <span className="text-sm font-semibold text-foreground">{item.chave || item.texto || 'Sem número'}</span>
        <span className="text-xs text-muted-foreground">· {item.motivo}</span>
      </div>
      {(item.observacao || item.stack) && (
        <p className="break-words text-[13px] text-muted-foreground">
          {item.stack && <span className="mr-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">{item.stack}</span>}
          {item.observacao}
        </p>
      )}

      {choice.kind === 'link' ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Vinculada a {choice.chave}</span>
          <span className="min-w-0 break-words text-muted-foreground">{choice.titulo}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChoose({ kind: 'ignore' })}>Desfazer</Button>
        </div>
      ) : choice.kind === 'manual' ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-800 dark:bg-violet-950 dark:text-violet-200">Vira trabalho fora do Jira</span>
          <span className="min-w-0 break-words text-muted-foreground">
            “{manualTitle(item)}”{item.data ? ` · ${shortDate(item.data)}/${item.data.slice(0, 4)}` : ''}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChoose({ kind: 'ignore' })}>Desfazer</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex min-w-[12rem] flex-1 flex-col gap-1">
            <div className="flex gap-2">
              <input
                aria-label={`Vincular linha ${item.linha} a uma issue`}
                className={CELL}
                placeholder="Número certo da issue (ex.: DDPDV-123)"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void link(); } }}
              />
              <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" disabled={checking} onClick={() => void link()}>
                {checking ? 'Conferindo…' : 'Vincular'}
              </Button>
            </div>
            {error && <p role="alert" className="break-words text-xs text-destructive">{error}</p>}
          </div>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => onChoose({ kind: 'manual' })}>
            Criar como trabalho fora do Jira
          </Button>
        </div>
      )}
    </li>
  );
}

export function ImportarPlanilhaDialog({ open, onOpenChange, onImported }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replace, setReplace] = useState(false);
  const [choices, setChoices] = useState<Record<string, MissingChoice>>({});
  const [done, setDone] = useState<ImportApplied | null>(null);
  const [fileName, setFileName] = useState('');

  function reset() {
    setCheck(null); setError(null); setReplace(false); setChoices({}); setDone(null); setReading(false); setSaving(false); setFileName('');
    if (input.current) input.current.value = '';
  }

  async function read(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setReading(true);
    setError(null);
    setCheck(null);
    setChoices({});
    setDone(null);
    try {
      setCheck(await meuTrabalhoApi.checkImport(file));
    } catch (e) {
      setError((e as Error)?.message || 'Não foi possível ler a planilha.');
    } finally {
      setReading(false);
    }
  }

  const summary = useMemo(() => importSummary(check?.achadas ?? [], replace), [check, replace]);
  const linked = Object.values(choices).filter((c) => c.kind === 'link').length;
  const manual = Object.values(choices).filter((c) => c.kind === 'manual').length;
  const toSave = summary.novas + summary.completar + linked + manual;

  async function apply() {
    if (!check) return;
    setSaving(true);
    setError(null);
    try {
      const r = await meuTrabalhoApi.applyImport(buildApply(check, choices, replace));
      setDone(r);
      onImported();
    } catch (e) {
      setError((e as Error)?.message || 'Não foi possível importar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle>Importar observações de uma planilha</DialogTitle>
          <DialogDescription>
            Traz a observação e a stack de cada tarefa da sua planilha de controle. As horas continuam vindo do Jira; nada muda lá.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {done ? (
            <div role="status" className="flex flex-col gap-2 py-4 text-sm">
              <p className="text-base font-semibold text-foreground">Importação concluída</p>
              <ul className="list-disc pl-5 text-foreground">
                <li>{plural(done.notasNovas, 'issue ganhou anotação', 'issues ganharam anotação')}</li>
                <li>{plural(done.notasAtualizadas, 'issue foi completada', 'issues foram completadas')}</li>
                {done.mantidas > 0 && <li>{plural(done.mantidas, 'issue ficou como estava', 'issues ficaram como estavam')}</li>}
                {done.manuaisCriados > 0 && <li>{plural(done.manuaisCriados, 'trabalho fora do Jira criado', 'trabalhos fora do Jira criados')}</li>}
              </ul>
              <p className="text-[13px] text-muted-foreground">As anotações aparecem na issue e nas subtarefas dela em que você lançou horas, quando o período da lista inclui essas datas.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* O seletor nativo do navegador some no tema escuro: o input fica escondido e um botão do kit abre ele. */}
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border px-4 py-3">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{fileName || 'Nenhuma planilha escolhida'}</p>
                  <p className="text-[13px] text-muted-foreground">.xlsx ou .csv, até 5 MB. Usamos a primeira aba.</p>
                </div>
                <Button type="button" variant="outline" disabled={reading} onClick={() => input.current?.click()} className="max-sm:h-11">
                  {fileName ? 'Trocar planilha' : 'Escolher planilha'}
                </Button>
                <input
                  ref={input}
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  aria-label="Planilha (.xlsx ou .csv)"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => void read(e.target.files?.[0])}
                />
              </div>
              {reading && <p aria-busy="true" className="text-sm text-muted-foreground">Lendo a planilha e conferindo as issues no Jira…</p>}
              {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}

              {check && !reading && (
                <>
                  <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
                    <p className="text-foreground">
                      <b>{check.arquivo || 'Planilha'}</b>: {plural(check.linhasLidas, 'linha lida', 'linhas lidas')}. Colunas usadas:{' '}
                      issue <b>{check.colunas.chave || '—'}</b>, observação <b>{check.colunas.observacao || '—'}</b>, stack <b>{check.colunas.stack || '—'}</b>
                      {check.colunas.mes ? <>, mês <b>{check.colunas.mes}</b></> : null}.
                    </p>
                    {check.linhasSemDados > 0 && (
                      <p className="mt-1 text-[13px] text-muted-foreground">{plural(check.linhasSemDados, 'linha não tinha', 'linhas não tinham')} observação nem stack e {check.linhasSemDados === 1 ? 'ficou' : 'ficaram'} de fora.</p>
                    )}
                    {check.stacksNaoReconhecidas.length > 0 && (
                      <p className="mt-1 text-[13px] text-muted-foreground">Stack não reconhecida (fica sem stack): {check.stacksNaoReconhecidas.join(', ')}.</p>
                    )}
                    {check.jiraIndisponivel && (
                      <p role="alert" className="mt-1 text-[13px] text-destructive">O Jira não respondeu agora, então nenhuma issue pôde ser conferida. Tente de novo em instantes.</p>
                    )}
                  </div>

                  <section aria-label="Encontradas no Jira" className="flex flex-col gap-2">
                    <h4 className="text-sm font-bold text-foreground">{plural(check.achadas.length, 'issue encontrada', 'issues encontradas')} no Jira</h4>
                    {/* Só as linhas que têm o que contar: "0 vão ser completadas" era ruído. */}
                    <ul className="flex flex-col gap-1 text-sm text-foreground">
                      {summary.novas > 0 && <li>{plural(summary.novas, 'ainda sem anotação: vai ganhar a da planilha', 'ainda sem anotação: vão ganhar a da planilha')}</li>}
                      {summary.completar > 0 && <li>{plural(summary.completar, 'vai ser completada', 'vão ser completadas')}</li>}
                      {summary.iguais > 0 && <li>{plural(summary.iguais, 'já está igual', 'já estão iguais')}</li>}
                      {summary.conflito > 0 && <li>{plural(summary.conflito, 'já tem outra anotação sua: fica a sua', 'já têm outra anotação sua: fica a sua')}</li>}
                      {summary.novas + summary.completar + summary.iguais + summary.conflito === 0 && <li className="text-muted-foreground">Nenhuma tem observação ou stack na planilha.</li>}
                    </ul>
                    {(summary.conflito > 0 || replace) && (
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                        <input type="checkbox" className="h-[18px] w-[18px]" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                        Substituir pelo que está na planilha quando já houver observação ou stack
                      </label>
                    )}
                  </section>

                  {check.naoAchadas.length > 0 && (
                    <section aria-label="Não encontradas" className="flex flex-col gap-2">
                      <h4 className="text-sm font-bold text-foreground">{plural(check.naoAchadas.length, 'não encontrada', 'não encontradas')}</h4>
                      <p className="text-[13px] text-muted-foreground">
                        Vincule ao número certo da issue, crie como trabalho fora do Jira (ganha um número MEU-…) ou deixe como está para ignorar.
                      </p>
                      <ul className="rounded-lg border border-border">
                        {check.naoAchadas.map((m) => (
                          <MissingRow
                            key={m.id}
                            item={m}
                            choice={choices[m.id] ?? { kind: 'ignore' }}
                            onChoose={(c) => setChoices((cur) => ({ ...cur, [m.id]: c }))}
                          />
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {done ? (
            <Button type="button" onClick={() => { reset(); onOpenChange(false); }}>Fechar</Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => { reset(); onOpenChange(false); }}>Cancelar</Button>
              <Button type="button" disabled={!check || reading || saving || toSave === 0} onClick={() => void apply()} className={cn(saving && 'opacity-80')}>
                {/* "Nada a importar" só depois de conferir: antes disso (sem planilha ou lendo) a frase dava a entender que a planilha estava vazia. */}
                {saving ? 'Importando…' : reading ? 'Conferindo…' : !check ? 'Importar' : toSave === 0 ? 'Nada a importar' : `Importar ${toSave}`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
