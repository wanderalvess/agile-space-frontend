'use client';

/**
 * "Estamos estimando bem?": horas lançadas contra as estimadas nos itens concluídos da sprint, no agregado e por
 * tipo de item (sem nomes de pessoas). Ajuda o PL, o Agile Master e o time a calibrar as próximas estimativas.
 */

import { useEffect, useState } from 'react';
import { metricasPessoaisApi } from '@/app/squad/metricas-pessoais-api';
import { PAGE_CARD } from '@/components/page';
import { jiraIssueUrl } from '@/lib/discrepancias';
import { fmtHoras, fmtPct, type Precisao } from '@/lib/metricas-pessoais';
import { cn } from '@/lib/utils';

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: Precisao };

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] leading-tight text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular-nums text-foreground">{value}</p>
      {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
    </div>
  );
}

export function EstimateAccuracy({ squadId, jiraDomain }: { squadId: string; jiraDomain?: string | null }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    metricasPessoaisApi.estimativas(squadId).then(
      (data) => { if (alive) setLoad({ kind: 'ready', data }); },
      (e: unknown) => { if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar a precisão das estimativas.' }); },
    );
    return () => { alive = false; };
  }, [squadId, attempt]);

  let body: React.ReactNode;
  if (load.kind === 'loading') {
    body = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando a precisão das estimativas…</p>;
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
    const hasBase = d.considerados > 0;
    body = (
      <>
        <p className="mb-4 break-words text-sm text-foreground">{d.leitura}</p>
        {hasBase && (
          <>
            <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
              <Metric label="Lançado ÷ estimado" value={fmtPct(d.razaoPercentual)} note={d.amostraSuficiente ? undefined : 'amostra pequena'} />
              <Metric label="Estimado" value={fmtHoras(d.estimadoHoras)} note={`${d.considerados} ${d.considerados === 1 ? 'item' : 'itens'}`} />
              <Metric label="Lançado" value={fmtHoras(d.lancadoHoras)} />
              <Metric label="No alvo (±20%)" value={String(d.noAlvo)} note={`${d.acima} acima · ${d.abaixo} abaixo`} />
            </div>

            {d.porTipo.length > 0 && (
              <div className="mb-4 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <caption className="sr-only">Estimado e lançado por tipo de item</caption>
                  <thead>
                    <tr className="border-b border-border text-[13px] text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-semibold">Tipo</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Itens</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Estimado</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Lançado</th>
                      <th scope="col" className="py-2 text-right font-semibold">Lançado ÷ estimado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.porTipo.map((t) => (
                      <tr key={t.tipo} className="border-b border-border/60 last:border-0">
                        <th scope="row" className="py-2 pr-3 font-medium text-foreground">{t.tipo}</th>
                        <td className="py-2 pr-3 text-right tabular-nums">{t.itens}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{fmtHoras(t.estimadoHoras)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{fmtHoras(t.lancadoHoras)}</td>
                        <td className="py-2 text-right tabular-nums">{fmtPct(t.razaoPercentual)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {d.maioresDesvios.length > 0 && (
              <div className="min-w-0">
                <h4 className="mb-1 text-sm font-bold text-foreground">Onde a estimativa mais errou</h4>
                <ul className="flex flex-col gap-1">
                  {d.maioresDesvios.map((i) => {
                    const url = jiraIssueUrl(jiraDomain, i.chave);
                    return (
                      <li key={i.chave} className="min-w-0 break-words text-sm text-foreground">
                        {url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground">
                            {i.chave}<span className="sr-only"> (abre no Jira)</span>
                          </a>
                        ) : (
                          <span className="font-bold">{i.chave}</span>
                        )}{' '}
                        <span className="text-muted-foreground">{i.titulo}</span>
                        <span className="block tabular-nums text-[13px] text-muted-foreground">
                          estimado {fmtHoras(i.estimadoHoras)} · lançado {fmtHoras(i.lancadoHoras)} ({fmtPct(i.razaoPercentual)})
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="Precisão das estimativas">
      <div className="mb-3">
        <h3 className="text-base font-bold text-foreground">Estamos estimando bem?</h3>
        <p className="text-[13px] text-muted-foreground">
          Compara as horas lançadas com as estimadas nos itens concluídos da sprint. Só entram itens com os dois dados, e itens de gestão ficam de fora. Não mostra nomes de pessoas.
          {load.kind === 'ready' && load.data.sprintNome ? ` Sprint: ${load.data.sprintNome}.` : ''}
        </p>
      </div>
      {body}
    </section>
  );
}
