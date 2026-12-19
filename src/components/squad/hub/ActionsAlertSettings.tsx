'use client';

/**
 * Aviso diário das ações da sprint (o "O que fazer agora" do Resumo). A liderança liga, escolhe a hora e os canais.
 * Uma vez por dia útil o portal lê as ações e só avisa se apareceu alguma nova. O teste escreve numa conversa real,
 * então só sai no clique do botão.
 */

import { useCallback, useEffect, useState } from 'react';
import { LEADERSHIP_ONLY } from '@/app/squad/discrepancias-api';
import { acoesAvisoApi, type AcoesAvisoConfig, type AcoesAvisoState } from '@/app/squad/acoes-aviso-api';
import { AVISO_HOURS, formatAvisoDate, type AvisoTestResult } from '@/lib/discrepancias-aviso';
import { cn } from '@/lib/utils';

const BUTTON =
  'inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 max-sm:h-11';
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const SECONDARY = `${BUTTON} border border-border text-foreground hover:bg-accent`;
const SELECT =
  'h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11';
const CHECK = 'h-5 w-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed';

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; saved: AcoesAvisoState };

function toConfig(s: AcoesAvisoState): AcoesAvisoConfig {
  return { ativo: s.ativo, hora: s.hora, canalChat: s.canalChat, canalSino: s.canalSino };
}

export function ActionsAlertSettings({ squadId }: { squadId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [draft, setDraft] = useState<AcoesAvisoConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AvisoTestResult | null>(null);

  const [attempt, setAttempt] = useState(0);
  const fetchAviso = useCallback(() => {
    setLoad({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    acoesAvisoApi.get(squadId).then(
      (saved) => {
        if (!alive) return;
        setLoad({ kind: 'ready', saved });
        setDraft(toConfig(saved));
      },
      (e: unknown) => {
        if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar o aviso das ações.' });
      },
    );
    return () => { alive = false; };
  }, [squadId, attempt]);

  const patch = (p: Partial<AcoesAvisoConfig>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setFeedback(null);
  };

  const saved = load.kind === 'ready' ? load.saved : null;
  const chatOff = !!saved && !saved.chatConfigurado;
  const invalid = draft?.ativo && !(draft.canalSino || (draft.canalChat && !chatOff)) ? 'Ligue ao menos um canal (Google Chat ou sino).' : null;
  const dirty = !!(saved && draft && JSON.stringify(toConfig(saved)) !== JSON.stringify(draft));

  async function save() {
    if (!draft || invalid) return;
    setSaving(true);
    setFeedback(null);
    try {
      const s = await acoesAvisoApi.save(squadId, { ...draft, canalChat: draft.canalChat && !chatOff });
      setLoad({ kind: 'ready', saved: s });
      setDraft(toConfig(s));
      setFeedback({ tone: 'ok', text: s.ativo ? `Salvo. Aviso ligado: todo dia útil às ${s.hora}, quando houver ação nova.` : 'Salvo. O aviso das ações está desligado.' });
    } catch (e) {
      setFeedback({ tone: 'error', text: (e as Error)?.message || 'Não foi possível salvar o aviso das ações.' });
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await acoesAvisoApi.test(squadId));
    } catch (e) {
      setTestResult({ resultado: 'ERRO', mensagem: (e as Error)?.message || 'Não foi possível enviar o teste.' });
    } finally {
      setTesting(false);
    }
  }

  let content: React.ReactNode;
  if (load.kind === 'loading') {
    content = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando o aviso das ações…</p>;
  } else if (load.kind === 'error') {
    content = load.message === LEADERSHIP_ONLY ? (
      <p className="text-sm text-muted-foreground">{LEADERSHIP_ONLY}</p>
    ) : (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{load.message}</p>
        <button type="button" onClick={() => void fetchAviso()} className={SECONDARY}>Tentar de novo</button>
      </div>
    );
  } else if (draft && saved) {
    content = (
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex flex-col gap-4" aria-label="Configurar o aviso das ações">
        <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <input type="checkbox" checked={draft.ativo} onChange={(e) => patch({ ativo: e.target.checked })} className={CHECK} />
          Avisar quando aparecer ação nova
          <span className="font-normal text-muted-foreground">({draft.ativo ? 'ligado' : 'desligado'})</span>
        </label>

        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
          Todo dia útil, às
          <select value={draft.hora} onChange={(e) => patch({ hora: e.target.value })} className={SELECT}>
            {!AVISO_HOURS.includes(draft.hora) && <option value={draft.hora}>{draft.hora}</option>}
            {AVISO_HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-bold text-foreground">Onde receber</legend>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={draft.canalChat && !chatOff} disabled={chatOff} onChange={(e) => patch({ canalChat: e.target.checked })} className={CHECK} />
            Google Chat da squad
          </label>
          {chatOff && <p className="ml-7 text-[13px] text-muted-foreground">Ligue antes o Google Chat da squad, no bloco acima.</p>}
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={draft.canalSino} onChange={(e) => patch({ canalSino: e.target.checked })} className={CHECK} />
            Sino de quem lidera a squad
          </label>
          <p className="text-[13px] text-muted-foreground">
            O espaço do Google Chat deve ser só da liderança. Mesmo assim, as ações sobre a carga de uma pessoa (“Redistribuir trabalho de …”) não vão para lá: chegam só no sino de quem lidera.
          </p>
        </fieldset>

        <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
          {saved.ultimoEnvioEm && (
            <div>
              <dt className="inline font-semibold text-foreground">Último aviso: </dt>
              <dd className="inline tabular-nums text-muted-foreground">{formatAvisoDate(saved.ultimoEnvioEm)}</dd>
            </div>
          )}
          {saved.proximoEnvioEm && (
            <div>
              <dt className="inline font-semibold text-foreground">Próxima leitura: </dt>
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
          <button type="submit" disabled={saving || !!invalid || !dirty} className={PRIMARY}>{saving ? 'Salvando…' : 'Salvar'}</button>
          <button type="button" onClick={() => void sendTest()} disabled={testing || saving || chatOff} className={SECONDARY}>
            {testing ? 'Enviando o teste…' : 'Enviar um teste ao Google Chat'}
          </button>
        </div>
        {testResult && (
          <p
            role={testResult.resultado === 'ENVIADO' ? 'status' : 'alert'}
            className={cn('break-words text-sm', testResult.resultado === 'ENVIADO' ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}
          >
            {testResult.mensagem}
          </p>
        )}
      </form>
    );
  }

  return (
    <section aria-label="Aviso das ações da sprint" className="flex flex-col gap-3">
      <div className="min-w-0">
        <h3 className="text-base font-bold text-foreground">Ações da sprint</h3>
        <p className="text-[13px] text-muted-foreground">
          O “O que fazer agora” do Resumo da squad, sem precisar abrir: uma vez por dia útil, só quando aparece ação que não
          estava no aviso anterior (impedimento novo, item parado, escopo que entrou…).
        </p>
      </div>
      {content}
    </section>
  );
}
