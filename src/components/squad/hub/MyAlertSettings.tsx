'use client';

/**
 * "Quero ser avisado": cada pessoa escolhe o que recebe no sino do portal sobre o que está fora do normal na sprint.
 * O dev e o QA recebem só os itens atribuídos a eles; a liderança pode escolher o panorama da squad. Começa desligado:
 * ninguém recebe cobrança sem ter pedido. Nada sai para o Google Chat nem para o Jira.
 */

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { discrepanciasApi } from '@/app/squad/discrepancias-api';
import {
  AVISO_HOURS, AVISO_WEEKDAYS, formatAvisoDate, scheduleSummary, toPessoalConfig, typesForScope, validatePessoal,
  type PessoalConfig, type PessoalState,
} from '@/lib/discrepancias-aviso';
import { DISCREPANCY_TYPES } from '@/lib/discrepancias';
import { cn } from '@/lib/utils';
import { PAGE_CARD } from '@/components/page';

const BUTTON =
  'inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 max-sm:h-11';
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const SECONDARY = `${BUTTON} border border-border text-foreground hover:bg-accent`;
const SELECT =
  'h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11';
const CHECK = 'h-5 w-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed';

const TITLES: Record<string, string> = {
  SEM_ESTIMATIVA: 'Sem estimativa',
  PARADO_ALEM_DO_NORMAL: 'Parado além do normal',
  ATRASADO_PARA_INICIAR: 'Atrasado para iniciar',
  SEM_RESPONSAVEL: 'Sem responsável',
  HORAS_ACIMA_DO_ESTIMADO: 'Horas acima do estimado',
};

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; saved: PessoalState };

/** `inline`: só o formulário, para morar dentro do bloco da squad em Meu espaço › Notificações › Minhas squads. */
export function MyAlertSettings({ squadId, variant = 'card' }: { squadId: string; variant?: 'card' | 'inline' }) {
  const id = useId();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [draft, setDraft] = useState<PessoalConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    discrepanciasApi.getMeuAviso(squadId).then(
      (saved) => {
        if (!alive) return;
        setLoad({ kind: 'ready', saved });
        setDraft(toPessoalConfig(saved));
      },
      (e: unknown) => {
        if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar os seus avisos.' });
      },
    );
    return () => { alive = false; };
  }, [squadId, attempt]);

  const retry = () => {
    setLoad({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  const patch = (p: Partial<PessoalConfig>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setFeedback(null);
  };

  const saved = load.kind === 'ready' ? load.saved : null;
  const invalid = draft && saved ? validatePessoal(draft, saved.contaJiraCadastrada) : null;

  async function save() {
    if (!draft || !saved || invalid) return;
    setSaving(true);
    setFeedback(null);
    try {
      // O servidor tira "sem responsável" dos meus itens; já mandamos limpo.
      const body = { ...draft, tipos: typesForScope(draft.tipos, draft.escopo) };
      const next = await discrepanciasApi.saveMeuAviso(squadId, body);
      setLoad({ kind: 'ready', saved: next });
      setDraft(toPessoalConfig(next));
      setFeedback({ tone: 'ok', text: next.ativo ? `Salvo. Você será avisado: ${scheduleSummary(next)}.` : 'Salvo. Você não receberá este aviso.' });
    } catch (e) {
      setFeedback({ tone: 'error', text: (e as Error)?.message || 'Não foi possível salvar os seus avisos.' });
    } finally {
      setSaving(false);
    }
  }

  let body: React.ReactNode;
  if (load.kind === 'loading') {
    body = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando os seus avisos…</p>;
  } else if (load.kind === 'error') {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{load.message}</p>
        <button type="button" onClick={retry} className={SECONDARY}>Tentar de novo</button>
      </div>
    );
  } else if (draft && saved) {
    const meus = draft.escopo === 'MEUS';
    const typeList = typesForScope(DISCREPANCY_TYPES, draft.escopo);
    const dirty = JSON.stringify(toPessoalConfig(saved)) !== JSON.stringify({ ...draft, diasSemana: [...draft.diasSemana].sort((a, b) => a - b) });
    body = (
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex flex-col gap-4" aria-label="Configurar os meus avisos">
        <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <input type="checkbox" checked={draft.ativo} onChange={(e) => patch({ ativo: e.target.checked })} className={CHECK} />
          Quero receber este aviso
          <span className="font-normal text-muted-foreground">({draft.ativo ? 'ligado' : 'desligado'})</span>
        </label>

        {saved.podeEscopoSquad && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-bold text-foreground">O que receber</legend>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="radio" name={`${id}-escopo`} checked={meus} onChange={() => patch({ escopo: 'MEUS' })} className={CHECK} />
              Só os itens atribuídos a mim
            </label>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="radio" name={`${id}-escopo`} checked={!meus} onChange={() => patch({ escopo: 'SQUAD' })} className={CHECK} />
              O panorama da squad (todos os itens)
            </label>
            {!meus && <p className="ml-7 text-[13px] text-muted-foreground">Quem liga o panorama aqui deixa de receber também o aviso geral da squad, para não chegar duas vezes.</p>}
          </fieldset>
        )}

        {meus && !saved.contaJiraCadastrada && (
          <p role="alert" className="break-words text-sm text-destructive">
            Falta cadastrar a sua conta do Jira, que o portal usa para saber quais itens são seus.{' '}
            <Link href="/configuracoes" className="font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Abrir Configurações
            </Link>
          </p>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-bold text-foreground">Quando</legend>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="radio" name={`${id}-freq`} checked={draft.frequencia === 'DIARIA'} onChange={() => patch({ frequencia: 'DIARIA' })} className={CHECK} />
            Todo dia útil
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="radio" name={`${id}-freq`} checked={draft.frequencia === 'SEMANAL'} onChange={() => patch({ frequencia: 'SEMANAL' })} className={CHECK} />
            Em dias da semana escolhidos
          </label>
          {draft.frequencia === 'SEMANAL' && (
            <div role="group" aria-label="Dias da semana" className="ml-7 flex flex-wrap gap-x-4 gap-y-2">
              {AVISO_WEEKDAYS.map((d) => (
                <label key={d.value} className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={draft.diasSemana.includes(d.value)}
                    onChange={(e) => patch({ diasSemana: e.target.checked ? [...draft.diasSemana, d.value] : draft.diasSemana.filter((x) => x !== d.value) })}
                    className={CHECK}
                  />
                  {d.label}
                </label>
              ))}
            </div>
          )}
          <label className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
            Hora do aviso
            <select value={draft.hora} onChange={(e) => patch({ hora: e.target.value })} className={cn(SELECT, 'font-normal')}>
              {!AVISO_HOURS.includes(draft.hora) && <option value={draft.hora}>{draft.hora}</option>}
              {AVISO_HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-bold text-foreground">Sobre o quê</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {typeList.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={draft.tipos.includes(t)}
                  onChange={(e) => patch({ tipos: e.target.checked ? [...draft.tipos, t] : draft.tipos.filter((x) => x !== t) })}
                  className={CHECK}
                />
                {TITLES[t] ?? t}
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-[13px] text-muted-foreground">
          O aviso chega no sino do portal e, se você ligou o Meu Google Chat, lá também. Nada vai para o Jira, e só o que
          for seu aparece{meus ? ': os itens atribuídos a você' : ' para quem é da liderança'}. Quando não há nada fora do normal, nada é enviado.
        </p>

        <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="inline font-semibold text-foreground">Programação: </dt>
            <dd className="inline text-muted-foreground">{draft.ativo ? scheduleSummary(draft) : 'Desligado'}</dd>
          </div>
          {saved.ultimoEnvioEm && (
            <div>
              <dt className="inline font-semibold text-foreground">Último aviso: </dt>
              <dd className="inline tabular-nums text-muted-foreground">{formatAvisoDate(saved.ultimoEnvioEm)}</dd>
            </div>
          )}
          {saved.proximoEnvioEm && (
            <div>
              <dt className="inline font-semibold text-foreground">Próximo aviso: </dt>
              <dd className="inline tabular-nums text-muted-foreground">{formatAvisoDate(saved.proximoEnvioEm)}</dd>
            </div>
          )}
        </dl>

        {(invalid || feedback) && (
          <p
            role={feedback?.tone === 'ok' && !invalid ? 'status' : 'alert'}
            className={cn('break-words text-sm', feedback?.tone === 'ok' && !invalid ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}
          >
            {feedback?.tone === 'error' ? feedback.text : invalid ?? feedback?.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving || !!invalid} className={PRIMARY}>{saving ? 'Salvando…' : 'Salvar'}</button>
          {dirty && !saving && <span className="text-[13px] text-muted-foreground">Há mudanças ainda não salvas.</span>}
        </div>
      </form>
    );
  }

  if (variant === 'inline') return <div className="flex min-w-0 flex-col">{body}</div>;

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="Meus avisos do que está fora do normal">
      <div className="mb-4">
        <h3 className="text-base font-bold text-foreground">Como quero ser avisado do que está fora do normal?</h3>
        <p className="text-[13px] text-muted-foreground">
          Cada pessoa escolhe o que recebe. Quem desenvolve ou testa costuma querer só os próprios itens sem estimativa ou
          parados; a liderança pode preferir o panorama da squad.{' '}
          Se você ligou o Meu Google Chat, o aviso chega lá também. Os demais avisos ficam em{' '}
          <Link href="/workspace?aba=conta&sub=notificacoes" className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Meu espaço › Notificações
          </Link>
          .
        </p>
      </div>
      {body}
    </section>
  );
}
