'use client';

import React from 'react';
import { valueLabel, valueOrder } from '@/lib/survey-form';
import type { QuestionReport, SurveyQuestion, SurveyReport } from '@/lib/surveys-api';

const CARD = 'rounded-xl border border-border bg-card p-4';

const fmtDay = (d: string) => d.split('-').reverse().join('/');

function Bar({ pct, tone = 'bg-primary' }: { pct: number; tone?: string }) {
  return <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className={`h-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}

function Kpi({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className={CARD}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function Distribution({ q, meta }: { q: QuestionReport; meta: Pick<SurveyQuestion, 'type' | 'options'> }) {
  const keys = valueOrder(meta);
  const extra = Object.keys(q.distribution).filter((k) => !keys.includes(k));
  const all = [...keys, ...extra];
  const max = Math.max(1, ...all.map((k) => q.distribution[k] ?? 0));
  return (
    <div className="flex flex-col gap-1.5">
      {all.map((k) => (
        <div key={k} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
          <span className="truncate">{valueLabel(q.type, k)}</span>
          <Bar pct={((q.distribution[k] ?? 0) / max) * 100} />
          <span className="text-right tabular-nums text-muted-foreground">{q.distribution[k] ?? 0}</span>
        </div>
      ))}
    </div>
  );
}

/** Relatório agregado de uma pesquisa. Quando `hidden`, só mostra quantas respostas faltam para liberar. */
export function ReportView({ report, questions }: { report: SurveyReport; questions: SurveyQuestion[] }) {
  const meta = new Map(questions.map((q) => [q.key, q]));
  if (report.hidden) {
    return (
      <section role="status" className={CARD}>
        <h2 className="text-base font-bold">Relatório ainda indisponível</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {report.responses} de {report.minResponses} respostas. Para proteger quem respondeu, os números só aparecem a partir de {report.minResponses} respostas.
        </p>
      </section>
    );
  }
  const days = Object.entries(report.perDay).sort(([a], [b]) => a.localeCompare(b));
  const maxDay = Math.max(1, ...days.map(([, n]) => n));
  const adherence = report.invitedCount ? Math.round((report.responses / report.invitedCount) * 100) : null;
  const yes = report.questions.find((q) => q.type === 'yesno' && q.yesShare !== null);
  const scale = report.questions.find((q) => q.type === 'scale5' && q.average !== null);
  const nps = report.questions.find((q) => q.type === 'nps' && q.nps !== null);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Responderam" value={report.responses} note={report.invitedCount ? `de ${report.invitedCount} convidados (${adherence}%)` : undefined} />
        {yes && <Kpi label={yes.title} value={`${Math.round(yes.yesShare ?? 0)}%`} note="responderam sim" />}
        {scale && <Kpi label={scale.title} value={<>{String(scale.average).replace('.', ',')}<span className="text-sm font-medium text-muted-foreground"> de 5</span></>} />}
        {nps && <Kpi label={nps.title} value={`${(nps.nps ?? 0) > 0 ? '+' : ''}${Math.round(nps.nps ?? 0)}`} note="NPS" />}
      </div>

      {days.length > 0 && (
        <section className={CARD}>
          <h2 className="mb-3 text-sm font-bold">Respostas por dia</h2>
          <div className="flex h-28 items-end gap-2 border-b border-border" role="img" aria-label={`Respostas por dia: ${days.map(([d, n]) => `${d}: ${n}`).join(', ')}`}>
            {days.map(([d, n]) => (
              <div key={d} className="flex h-full w-full max-w-12 flex-1 flex-col items-center justify-end gap-1" title={`${d}: ${n}`}>
                <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">{n}</span>
                <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(4, (n / maxDay) * 80)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>{fmtDay(days[0][0])}</span>{days.length > 1 && <span>{fmtDay(days[days.length - 1][0])}</span>}</div>
        </section>
      )}

      {report.questions.map((q) => (
        <section key={q.key} className={CARD}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold">{q.title}</h2>
            <span className="text-xs text-muted-foreground">{q.answered} respostas</span>
          </div>
          {q.type === 'text' ? (
            q.comments.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum comentário.</p> : (
              <ul className="flex list-none flex-col gap-2 p-0">
                {q.comments.map((c, i) => <li key={i} className="rounded-lg border border-border bg-background px-3 py-2 text-sm leading-snug">&ldquo;{c}&rdquo;</li>)}
              </ul>
            )
          ) : (
            <Distribution q={q} meta={meta.get(q.key) ?? { type: q.type, options: [] }} />
          )}
        </section>
      ))}
    </div>
  );
}
