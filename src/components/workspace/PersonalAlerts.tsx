'use client';

/**
 * "Meu espaço › Notificações › Lembretes pessoais": três avisos que falam só de quem os liga (horas do dia útil
 * anterior, itens parados no nome dela e o resumo da semana). Nascem desligados; a chave grava na hora e o horário,
 * o dia e o limite têm o seu botão de salvar. O teste manda o aviso de verdade, com os dados de hoje.
 */

import { useEffect, useState } from 'react';
import { PAGE_CARD } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  WEEKDAYS, draftOf, isDirty, nextText, summaryOf, validDraft,
  type AlertDraft, type PersonalAlert, type PersonalAlertTest,
} from '@/lib/personal-alerts';
import { cn } from '@/lib/utils';
import { personalAlertsApi } from './notification-preferences-api';
import { ConnectJiraLink } from '@/components/profile/ConnectJiraLink';

function AlertRow({ alert, onChange }: { alert: PersonalAlert; onChange: (a: PersonalAlert) => void }) {
  const [draft, setDraft] = useState<AlertDraft>(draftOf(alert));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<PersonalAlertTest | null>(null);
  const id = `aviso-${alert.tipo}`;
  const dirty = isDirty(alert, draft);

  async function run<T>(fn: () => Promise<T>, then: (v: T) => void) {
    setBusy(true);
    setError(null);
    try {
      then(await fn());
    } catch (e) {
      setError((e as Error)?.message || 'Não foi possível concluir agora.');
    } finally {
      setBusy(false);
    }
  }

  const body = () => ({
    hora: draft.hora,
    ...(alert.tipo === 'RESUMO_SEMANAL' ? { diaSemana: draft.diaSemana } : {}),
    ...(alert.tipo === 'MEUS_PARADOS' ? { limiteDias: Number(draft.limiteDias) } : {}),
  });

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="cursor-pointer text-sm font-semibold text-foreground">{alert.titulo}</label>
          <p className="break-words text-[13px] text-muted-foreground">{alert.descricao}</p>
          {alert.ativo && (
            <p className="mt-1 text-[13px] text-foreground">
              {summaryOf(alert)}{alert.proximoEnvioEm && ` Próximo: ${nextText(alert.proximoEnvioEm)}.`}
            </p>
          )}
        </div>
        <Switch
          id={id}
          checked={alert.ativo}
          disabled={busy || (!alert.ativo && !alert.contaJiraCadastrada)}
          onCheckedChange={(v) => void run(() => personalAlertsApi.save(alert.tipo, v ? { ativo: true, ...body() } : { ativo: false }), (a) => { onChange(a); setDraft(draftOf(a)); })}
          aria-label={alert.titulo}
        />
      </div>

      {!alert.contaJiraCadastrada && !alert.ativo && (
        <p className="text-[13px] text-muted-foreground">
          Para ligar este aviso, o portal precisa saber qual é a sua conta no Jira. <ConnectJiraLink />
        </p>
      )}

      {alert.ativo && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-foreground" htmlFor={`${id}-hora`}>
            Horário
            <Input id={`${id}-hora`} type="time" value={draft.hora} onChange={(e) => setDraft({ ...draft, hora: e.target.value })} className="h-10 w-32" />
          </label>
          {alert.tipo === 'RESUMO_SEMANAL' && (
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-foreground" htmlFor={`${id}-dia`}>
              Dia
              <select
                id={`${id}-dia`}
                value={draft.diaSemana}
                onChange={(e) => setDraft({ ...draft, diaSemana: Number(e.target.value) })}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                {WEEKDAYS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
              </select>
            </label>
          )}
          {alert.tipo === 'MEUS_PARADOS' && (
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-foreground" htmlFor={`${id}-limite`}>
              Parado há quantos dias
              <Input id={`${id}-limite`} inputMode="numeric" value={draft.limiteDias} onChange={(e) => setDraft({ ...draft, limiteDias: e.target.value })} className="h-10 w-28" />
            </label>
          )}
          <Button type="button" disabled={busy || !dirty || !validDraft(alert, draft)}
            onClick={() => void run(() => personalAlertsApi.save(alert.tipo, body()), (a) => { onChange(a); setDraft(draftOf(a)); })}>
            Salvar
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run(() => personalAlertsApi.test(alert.tipo), setTest)}>
            Enviar um teste agora
          </Button>
        </div>
      )}

      {error && <p role="alert" className="break-words text-[13px] text-destructive">{error}</p>}
      {test && (
        <p role="status" className="break-words rounded-lg border border-border bg-accent/30 p-3 text-[13px] text-foreground">
          {test.enviado ? <><span className="font-semibold">Enviado ({test.canais}):</span> {test.texto}</> : test.texto}
        </p>
      )}
      {alert.ativo && alert.ultimoResultado && (
        <p className="break-words text-[12px] text-muted-foreground">Último resultado: {alert.ultimoResultado}</p>
      )}
    </li>
  );
}

export function PersonalAlerts() {
  const [alerts, setAlerts] = useState<PersonalAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    personalAlertsApi.list().then(
      (l) => { if (alive) { setAlerts(l); setError(null); } },
      (e: unknown) => { if (alive) setError((e as Error)?.message || 'Não foi possível carregar os seus avisos.'); },
    );
    return () => { alive = false; };
  }, [attempt]);

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="Lembretes pessoais">
      <div className="mb-1">
        <h3 className="text-base font-bold text-foreground">Lembretes pessoais</h3>
        <p className="text-[13px] text-muted-foreground">
          Avisos que falam só de você, no seu sino e no seu Google Chat. Todos começam desligados: ligue só o que quiser.
        </p>
      </div>
      {error && !alerts ? (
        <div className="flex flex-wrap items-center gap-3 py-2">
          <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{error}</p>
          <Button type="button" variant="outline" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Tentar de novo</Button>
        </div>
      ) : !alerts ? (
        <p aria-busy="true" className="py-2 text-sm text-muted-foreground">Carregando os seus lembretes…</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border/60">
          {alerts.map((a) => (
            <AlertRow key={a.tipo} alert={a} onChange={(n) => setAlerts((cur) => (cur ?? []).map((x) => (x.tipo === n.tipo ? n : x)))} />
          ))}
        </ul>
      )}
    </section>
  );
}
