'use client';

/**
 * "Aviso automático" das discrepâncias: a liderança escolhe quando e onde receber o resumo do que está fora do
 * normal na sprint. O envio de teste escreve numa conversa real, então só acontece no clique do botão.
 */

import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { LEADERSHIP_ONLY, discrepanciasApi } from '@/app/squad/discrepancias-api';
import {
  AVISO_HOURS, AVISO_WEEKDAYS, formatAvisoDate, scheduleSummary, toAvisoConfig, validateAviso,
  type AvisoConfig, type AvisoState, type AvisoTestResult,
} from '@/lib/discrepancias-aviso';
import { DISCREPANCY_TYPES } from '@/lib/discrepancias';
import { squadAvisosHref } from '@/lib/squad-link';
import { cn } from '@/lib/utils';

const BUTTON =
  'inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 max-sm:h-11';
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const SECONDARY = `${BUTTON} border border-border text-foreground hover:bg-accent`;
const SELECT =
  'h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11';
const CHECK = 'h-5 w-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed';

const FALLBACK_TITLES: Record<string, string> = {
  SEM_ESTIMATIVA: 'Sem estimativa',
  PARADO_ALEM_DO_NORMAL: 'Parado além do normal',
  ATRASADO_PARA_INICIAR: 'Atrasado para iniciar',
  SEM_RESPONSAVEL: 'Sem responsável',
  HORAS_ACIMA_DO_ESTIMADO: 'Horas acima do estimado',
};

const TEST_LABEL: Record<string, string> = {
  ENVIADO: 'Enviado',
  SEM_CHAT: 'Sem Google Chat cadastrado',
  FALHOU: 'Falhou',
};

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; leadershipOnly: boolean }
  | { kind: 'ready'; saved: AvisoState };

export function DiscrepancyAlertSettings({
  squadId, typeTitles, inSquadAvisos = false,
}: {
  squadId: string;
  /** Mora em Squad › Configurações › Avisos: abre já aberto, e o Google Chat da squad é o bloco logo acima. */
  inSquadAvisos?: boolean;
  /** Títulos vindos do resumo do servidor (tipo -> título); o que faltar usa o texto padrão. */
  typeTitles?: Record<string, string>;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(inSquadAvisos);
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [draft, setDraft] = useState<AvisoConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AvisoTestResult | { resultado: 'ERRO'; mensagem: string } | null>(null);

  const fetchAviso = useCallback(async () => {
    setLoad({ kind: 'loading' });
    try {
      const saved = await discrepanciasApi.getAviso(squadId);
      setLoad({ kind: 'ready', saved });
      setDraft(toAvisoConfig(saved));
    } catch (e) {
      const message = (e as Error)?.message || 'Não foi possível carregar o aviso automático.';
      setLoad({ kind: 'error', message, leadershipOnly: message === LEADERSHIP_ONLY });
    }
  }, [squadId]);

  // Só busca quando a liderança abre o bloco.
  useEffect(() => {
    if (open) void fetchAviso();
  }, [open, fetchAviso]);

  const titleOf = (tipo: string) => typeTitles?.[tipo] ?? FALLBACK_TITLES[tipo] ?? tipo;
  const patch = (p: Partial<AvisoConfig>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setFeedback(null);
  };

  async function save() {
    if (!draft) return;
    const invalid = validateAviso(draft);
    if (invalid) {
      setFeedback({ tone: 'error', text: invalid });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await discrepanciasApi.saveAviso(squadId, draft);
      setLoad({ kind: 'ready', saved });
      setDraft(toAvisoConfig(saved));
      setFeedback({ tone: 'ok', text: saved.ativo ? `Salvo. Aviso ligado: ${scheduleSummary(saved)}.` : 'Salvo. O aviso automático está desligado.' });
    } catch (e) {
      setFeedback({ tone: 'error', text: (e as Error)?.message || 'Não foi possível salvar o aviso automático.' });
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await discrepanciasApi.testAviso(squadId));
    } catch (e) {
      setTestResult({ resultado: 'ERRO', mensagem: (e as Error)?.message || 'Não foi possível enviar o teste.' });
    } finally {
      setTesting(false);
    }
  }

  const saved = load.kind === 'ready' ? load.saved : null;
  const invalid = draft ? validateAviso(draft) : null;
  const dirty = !!(saved && draft && JSON.stringify(toAvisoConfig(saved)) !== JSON.stringify({ ...draft, diasSemana: [...draft.diasSemana].sort((a, b) => a - b) }));
  const typeList = Array.from(new Set([...DISCREPANCY_TYPES, ...(draft?.tipos ?? [])]));

  let content: React.ReactNode = null;
  if (open) {
    if (load.kind === 'loading') {
      content = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando o aviso automático…</p>;
    } else if (load.kind === 'error') {
      content = load.leadershipOnly ? (
        <p className="text-sm text-muted-foreground">{LEADERSHIP_ONLY}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{load.message}</p>
          <button type="button" onClick={() => void fetchAviso()} className={SECONDARY}>Tentar de novo</button>
        </div>
      );
    } else if (draft && saved) {
      const chatOff = !saved.chatConfigurado;
      content = (
        <form
          onSubmit={(e) => { e.preventDefault(); void save(); }}
          className="flex flex-col gap-4"
          aria-label="Configurar o aviso automático"
        >
          <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <input type="checkbox" checked={draft.ativo} onChange={(e) => patch({ ativo: e.target.checked })} className={CHECK} />
            Enviar o aviso automático
            <span className="font-normal text-muted-foreground">({draft.ativo ? 'ligado' : 'desligado'})</span>
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-bold text-foreground">Quando</legend>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="radio" name={`${panelId}-freq`} checked={draft.frequencia === 'DIARIA'} onChange={() => patch({ frequencia: 'DIARIA' })} className={CHECK} />
              Todo dia útil
            </label>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="radio" name={`${panelId}-freq`} checked={draft.frequencia === 'SEMANAL'} onChange={() => patch({ frequencia: 'SEMANAL' })} className={CHECK} />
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
              Hora do envio
              <select value={draft.hora} onChange={(e) => patch({ hora: e.target.value })} className={cn(SELECT, 'font-normal')}>
                {!AVISO_HOURS.includes(draft.hora) && <option value={draft.hora}>{draft.hora}</option>}
                {AVISO_HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-bold text-foreground">O que entra no resumo</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {typeList.map((t) => (
                <label key={t} className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={draft.tipos.includes(t)}
                    onChange={(e) => patch({ tipos: e.target.checked ? [...draft.tipos, t] : draft.tipos.filter((x) => x !== t) })}
                    className={CHECK}
                  />
                  {titleOf(t)}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-bold text-foreground">Onde receber</legend>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={draft.canalChat && !chatOff} disabled={chatOff} onChange={(e) => patch({ canalChat: e.target.checked })} className={CHECK} />
              Google Chat da squad
            </label>
            {chatOff && (
              <p className="ml-7 text-[13px] text-muted-foreground">
                {inSquadAvisos ? (
                  'Ligue antes o Google Chat da squad, no bloco acima.'
                ) : (
                  <>
                    Cadastre o espaço do Google Chat da squad.{' '}
                    <Link href={squadAvisosHref(squadId)} className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      Configurar o Google Chat da squad
                    </Link>
                  </>
                )}
              </p>
            )}
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={draft.canalSino} onChange={(e) => patch({ canalSino: e.target.checked })} className={CHECK} />
              Sino do portal
            </label>
            <p className="text-[13px] text-muted-foreground">
              O aviso no Google Chat traz só a contagem, a chave e o título dos itens, sem nomes de pessoas nem horas.
            </p>
          </fieldset>

          <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="inline font-semibold text-foreground">Programação: </dt>
              <dd className="inline text-muted-foreground">{scheduleSummary(draft)}</dd>
            </div>
            {saved.ultimoEnvioEm && (
              <div>
                <dt className="inline font-semibold text-foreground">Último envio: </dt>
                <dd className="inline tabular-nums text-muted-foreground">{formatAvisoDate(saved.ultimoEnvioEm)}</dd>
              </div>
            )}
            {saved.proximoEnvioEm && (
              <div>
                <dt className="inline font-semibold text-foreground">Próximo envio: </dt>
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
            <button type="submit" disabled={saving || !!invalid} className={PRIMARY}>
              {saving ? 'Salvando…' : dirty ? 'Salvar' : 'Salvar aviso'}
            </button>
            <button type="button" onClick={() => void sendTest()} disabled={testing || saving} className={SECONDARY}>
              {testing ? 'Enviando o teste…' : 'Enviar um teste agora'}
            </button>
          </div>
          {dirty && !saving && <p className="text-[13px] text-muted-foreground">Há mudanças ainda não salvas. O teste usa o que está salvo.</p>}

          {testResult && (
            <p
              role={testResult.resultado === 'ENVIADO' ? 'status' : 'alert'}
              className={cn('break-words text-sm', testResult.resultado === 'ENVIADO' ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}
            >
              <span className="font-bold">{TEST_LABEL[testResult.resultado] ?? (testResult.resultado === 'ERRO' ? 'Falhou' : testResult.resultado)}.</span>{' '}
              {testResult.mensagem}
            </p>
          )}
        </form>
      );
    }
  }

  return (
    <section aria-label="Aviso automático" className="mb-4 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-foreground">Aviso automático</h4>
          <p className="text-[13px] text-muted-foreground">
            {inSquadAvisos
              ? 'O resumo do que está fora do normal na sprint, sem precisar abrir as Métricas.'
              : 'Receba o resumo do que está fora do normal sem precisar abrir esta tela.'}
            {saved ? ` ${saved.ativo ? `Ligado: ${scheduleSummary(saved)}.` : 'Desligado.'}` : ''}
          </p>
        </div>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)} className={SECONDARY}>
          {open ? 'Fechar' : 'Configurar o aviso'}
        </button>
      </div>
      <div id={panelId} hidden={!open} className={open ? 'mt-4' : undefined}>{content}</div>
    </section>
  );
}
