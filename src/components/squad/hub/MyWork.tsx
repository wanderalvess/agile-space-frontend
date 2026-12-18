'use client';

/**
 * "O que está comigo?": os itens da sprint atribuídos a quem abre a tela, as horas dele e o que está fora do normal
 * neles. Cada pessoa vê só o que é seu (o servidor devolve só isso). Serve ao dev, ao QA e a quem mais tenha itens.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { metricasPessoaisApi } from '@/app/squad/metricas-pessoais-api';
import { PAGE_CARD } from '@/components/page';
import { jiraIssueUrl } from '@/lib/discrepancias';
import { fmtHoras, fmtPct, type MeuItem, type MeuTrabalho } from '@/lib/metricas-pessoais';
import { questionHref } from '@/lib/squad-metrics-questions';
import { cn } from '@/lib/utils';

const SINAL_TONE: Record<string, string> = {
  sobrecarga: 'text-red-600 dark:text-red-400',
  'carga alta': 'text-amber-600 dark:text-amber-400',
  folga: 'text-emerald-700 dark:text-emerald-400',
};

const CATEGORIA: Record<string, string> = { new: 'A fazer', indeterminate: 'Em andamento', done: 'Concluído' };

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: MeuTrabalho };

function Metric({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] leading-tight text-muted-foreground">{label}</p>
      <p className={cn('text-lg font-bold tabular-nums text-foreground', tone)}>{value}</p>
      {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
    </div>
  );
}

function ItemRow({ i, jiraDomain }: { i: MeuItem; jiraDomain?: string | null }) {
  const url = jiraIssueUrl(jiraDomain, i.chave);
  return (
    <tr className="border-b border-border/60 align-top last:border-0">
      <th scope="row" className="min-w-0 break-words py-2 pr-3 font-medium text-foreground">
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground">
            {i.chave}<span className="sr-only"> (abre no Jira)</span>
          </a>
        ) : (
          <span className="font-bold">{i.chave}</span>
        )}
        <span className="block font-normal text-muted-foreground">{i.titulo}</span>
        {i.foraDoNormal.length > 0 && (
          <span className="mt-1 block text-[13px] font-semibold text-amber-700 dark:text-amber-400">
            Fora do normal: {i.foraDoNormal.join(', ')}
          </span>
        )}
      </th>
      <td className="py-2 pr-3 text-foreground">{i.status ?? CATEGORIA[i.categoria ?? ''] ?? '—'}</td>
      <td className="py-2 pr-3 text-right tabular-nums">{fmtHoras(i.estimativaHoras)}</td>
      <td className="py-2 pr-3 text-right tabular-nums">{fmtHoras(i.lancadoHoras)}</td>
      <td className="py-2 text-right tabular-nums">{fmtHoras(i.restanteHoras)}</td>
    </tr>
  );
}

export function MyWork({ squadId, jiraDomain }: { squadId: string; jiraDomain?: string | null }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    metricasPessoaisApi.meuTrabalho(squadId).then(
      (data) => { if (alive) setLoad({ kind: 'ready', data }); },
      (e: unknown) => { if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar os seus itens.' }); },
    );
    return () => { alive = false; };
  }, [squadId, attempt]);

  let body: React.ReactNode;
  if (load.kind === 'loading') {
    body = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando os seus itens…</p>;
  } else if (load.kind === 'error') {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{load.message}</p>
        <button
          type="button"
          onClick={() => { setLoad({ kind: 'loading' }); setAttempt((n) => n + 1); }}
          className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11"
        >
          Tentar de novo
        </button>
      </div>
    );
  } else {
    const d = load.data;
    body = (
      <>
        <p className="mb-4 break-words text-sm text-foreground">{d.leitura}</p>
        {!d.contaJiraCadastrada && (
          <p className="mb-4 text-sm text-muted-foreground">
            <Link href="/configuracoes" className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Abrir Configurações
            </Link>
          </p>
        )}
        {d.contaJiraCadastrada && (
          <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
            <Metric label="A fazer" value={String(d.aFazer)} />
            <Metric label="Em andamento" value={String(d.emAndamento)} />
            <Metric label="Concluídos" value={String(d.concluidos)} />
            <Metric label="Horas restantes" value={fmtHoras(d.horasRestantes)} />
            {d.temHoras && (
              <>
                <Metric label="Horas lançadas" value={fmtHoras(d.horasLancadas)} />
                <Metric label="Horas livres até o fim" value={fmtHoras(d.horasLivres)} note={`${d.diasUteisRestantes} ${d.diasUteisRestantes === 1 ? 'dia útil' : 'dias úteis'}`} />
                <Metric label="Carga do que resta" value={fmtPct(d.cargaPercentual)} tone={d.sinal ? SINAL_TONE[d.sinal] : undefined} note={d.sinal ?? undefined} />
              </>
            )}
          </div>
        )}
        {d.itens.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">Itens atribuídos a você na sprint</caption>
              <thead>
                <tr className="border-b border-border text-[13px] text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-semibold">Item</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Situação</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Estimado</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Lançado</th>
                  <th scope="col" className="py-2 text-right font-semibold">Restante</th>
                </tr>
              </thead>
              <tbody>{d.itens.map((i) => <ItemRow key={i.chave} i={i} jiraDomain={jiraDomain} />)}</tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="O que está comigo">
      <div className="mb-3">
        <h3 className="text-base font-bold text-foreground">O que está comigo?</h3>
        <p className="text-[13px] text-muted-foreground">
          Só os itens atribuídos a você na sprint ativa: o que falta, se cabe no tempo que resta e o que está fora do normal. Ninguém mais vê esta tela por você.
          {load.kind === 'ready' && load.data.sprintNome ? ` Sprint: ${load.data.sprintNome}.` : ''}
        </p>
        <Link href={questionHref('avisos')} scroll={false} className="mt-1 inline-flex min-h-9 items-center text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Como quero ser avisado do que está fora do normal
        </Link>
      </div>
      {body}
    </section>
  );
}
