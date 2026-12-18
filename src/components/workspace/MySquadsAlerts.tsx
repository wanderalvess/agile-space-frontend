'use client';

/**
 * "Meu espaço › Notificações › Minhas squads": o que a pessoa quer receber de CADA squad, com o nome dela, num lugar só.
 * Não depende da squad ativa, então não há como escolher na squad errada. Quem lidera escolhe horas e entregas de dono
 * único (e pode juntar as horas de todas as squads); todo mundo escolhe as discrepâncias da sprint. O que a SQUAD recebe
 * (Google Chat, resumo de horas, aviso automático) fica em Squad › Configurações › Avisos, link em cada bloco de quem lidera.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { PAGE_CARD } from '@/components/page';
import { Switch } from '@/components/ui/switch';
import { MyAlertSettings } from '@/components/squad/hub/MyAlertSettings';
import { useAvisos } from '@/app/acompanhamento/useAvisos';
import { MINHAS_SQUADS_ANCHOR, squadAvisosHref, squadPhrase } from '@/lib/squad-link';
import { cn } from '@/lib/utils';
import { meusAvisosApi, type MyAvisosSquads, type MySquadAvisos } from './meus-avisos-api';

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: MyAvisosSquads };

export { MINHAS_SQUADS_ANCHOR };

const BADGE = 'rounded-full px-2 py-0.5 text-xs font-semibold';

function Row({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="cursor-pointer text-sm font-semibold text-foreground">{title}</label>
        <p className="break-words text-[13px] text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

function hoursLine(s: MySquadAvisos): string | null {
  if (!s.horasParaLideranca) return null;
  return s.chatDaSquad
    ? 'A liderança desta squad recebe todo dia útil um resumo das horas lançadas no Jira por pessoa, no sino e no Google Chat da squad.'
    : 'A liderança desta squad recebe todo dia útil um resumo das horas lançadas no Jira por pessoa.';
}

function SquadBlock({ squad, avisos, horasEnvioAtivo }: { squad: MySquadAvisos; avisos: ReturnType<typeof useAvisos>; horasEnvioAtivo: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lead = squad.lidero ? avisos.byId[squad.squadId] : undefined;
  const label = squad.name || squad.key || squad.squadId;
  const panelId = `discrepancias-${squad.squadId}`;

  const toggle = async (field: 'hoursDigest' | 'riskAlert', value: boolean) => {
    setError(null);
    try {
      await avisos.save({ squads: [{ squadId: squad.squadId, [field]: value }] });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section aria-labelledby={`squad-${squad.squadId}`} className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={`squad-${squad.squadId}`} className="flex min-w-0 flex-wrap items-center gap-2 text-[15px] font-bold text-foreground">
          <span className="truncate">{label}</span>
          <span className={cn(BADGE, squad.lidero ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
            {squad.lidero ? 'Você lidera' : 'Membro'}
          </span>
        </h4>
        {squad.lidero && (
          <Link href={squadAvisosHref(squad.squadId)} className="text-sm font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Avisos da {squadPhrase(label)}
          </Link>
        )}
      </div>

      <div className="flex flex-col divide-y divide-border/60">
        {lead && (
          <>
            <Row
              id={`horas-${squad.squadId}`}
              title="Horas no Jira"
              description={horasEnvioAtivo
                ? 'Todo dia útil, cedo: quanto cada pessoa lançou no dia útil anterior e quem ficou com 0 h.'
                : 'O envio diário está desligado no portal. A escolha fica guardada para quando for ligado.'}
            >
              <Switch id={`horas-${squad.squadId}`} checked={lead.hoursDigest} onCheckedChange={(v) => void toggle('hoursDigest', v)} aria-label={`Horas no Jira, ${label}`} />
            </Row>
            <Row id={`risco-${squad.squadId}`} title="Entregas de dono único" description="Quando a sprint tem entrega que só uma pessoa conhece.">
              <Switch id={`risco-${squad.squadId}`} checked={lead.riskAlert} onCheckedChange={(v) => void toggle('riskAlert', v)} aria-label={`Entregas de dono único, ${label}`} />
            </Row>
          </>
        )}
        {squad.lidero && !lead && avisos.avisos && (
          <p className="py-3 text-[13px] text-muted-foreground">Horas e entregas aparecem quando a squad tiver um projeto do Jira.</p>
        )}

        <div className="py-3">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11"
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">Discrepâncias da sprint</span>
              <span className="block text-[13px] text-muted-foreground">
                {squad.lidero ? 'Os seus itens ou o panorama da squad' : 'Os seus itens'} sem estimativa, parados ou sem responsável.
              </span>
            </span>
            <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', open && 'rotate-180')} aria-hidden="true" />
          </button>
          {open && (
            <div id={panelId} className="mt-3">
              {!squad.contaJiraReconhecida && (
                <p className="mb-3 text-[13px] text-muted-foreground">
                  O portal ainda não reconhece a sua conta do Jira nesta squad. Ela é necessária para o aviso dos seus próprios itens.
                </p>
              )}
              <MyAlertSettings squadId={squad.squadId} variant="inline" />
            </div>
          )}
        </div>

        {!squad.lidero && hoursLine(squad) && (
          <p className="py-3 text-[13px] text-muted-foreground">{hoursLine(squad)}</p>
        )}
      </div>
      {error && <p role="alert" className="mt-2 break-words text-sm text-destructive">{error}</p>}
    </section>
  );
}

export function MySquadsAlerts() {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const avisos = useAvisos();
  const [consolidateError, setConsolidateError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    meusAvisosApi.squads().then(
      (data) => { if (alive) setLoad({ kind: 'ready', data }); },
      (e: unknown) => { if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar as suas squads.' }); },
    );
    return () => { alive = false; };
  }, [attempt]);

  const ledCount = avisos.avisos?.squads.length ?? 0;

  let body: React.ReactNode;
  if (load.kind === 'loading') {
    body = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando as suas squads…</p>;
  } else if (load.kind === 'error') {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{load.message}</p>
        <button type="button" onClick={() => { setLoad({ kind: 'loading' }); setAttempt((n) => n + 1); }} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-accent max-sm:h-11">
          Tentar de novo
        </button>
      </div>
    );
  } else if (load.data.squads.length === 0) {
    body = <p className="text-sm text-muted-foreground">Você ainda não está em nenhuma squad. Quando entrar, os avisos dela aparecem aqui.</p>;
  } else {
    body = (
      <div className="flex flex-col gap-3">
        {ledCount >= 2 && avisos.avisos && (
          <Row
            id="horas-juntas"
            title="Juntar as horas de todas as squads"
            description="Um aviso por dia com todas as squads que você lidera, em vez de um por squad."
          >
            <Switch
              id="horas-juntas"
              checked={avisos.avisos.consolidate}
              onCheckedChange={(v) => { setConsolidateError(null); avisos.save({ consolidate: v }).catch((e: Error) => setConsolidateError(e.message)); }}
              aria-label="Juntar as horas de todas as squads"
            />
          </Row>
        )}
        {consolidateError && <p role="alert" className="text-sm text-destructive">{consolidateError}</p>}
        {load.data.squads.map((s) => (
          <SquadBlock key={s.squadId} squad={s} avisos={avisos} horasEnvioAtivo={load.data.horasEnvioAtivo} />
        ))}
        {!load.data.discrepanciasEnvioAtivo && (
          <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[13px] text-foreground">
            O envio automático de discrepâncias ainda está pausado no portal. Você já pode escolher; os avisos começam quando ele for ligado.
          </p>
        )}
      </div>
    );
  }

  return (
    <section id={MINHAS_SQUADS_ANCHOR} className={cn(PAGE_CARD, 'flex min-w-0 scroll-mt-24 flex-col p-5')} aria-label="Minhas squads">
      <div className="mb-3">
        <h3 className="text-base font-bold text-foreground">Minhas squads</h3>
        <p className="text-[13px] text-muted-foreground">
          O que você quer receber de cada squad. Cada bloco é de uma squad só, com o nome dela.
        </p>
      </div>
      {body}
    </section>
  );
}
