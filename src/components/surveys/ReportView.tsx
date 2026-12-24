'use client';

import React from 'react';
import { BarChart3, CalendarDays, EyeOff, MessageSquareQuote, ThumbsUp, TrendingUp, Users, type LucideIcon } from 'lucide-react';
import { KpiCard, KpiRow, PAGE_CARD } from '@/components/page';
import { IconTile, StatusChip } from '@/components/room-kit';
import { valueLabel, valueOrder } from '@/lib/survey-form';
import type { QuestionReport, SurveyQuestion, SurveyReport } from '@/lib/surveys-api';
import { cn } from '@/lib/utils';

const CARD = `${PAGE_CARD} p-5 sm:p-6`;
const fmtDay = (d: string) => d.split('-').reverse().join('/');
const fmtNum = (n: number) => String(n).replace('.', ',');

function CardTitle({ icon, title, aside }: { icon: LucideIcon; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 max-sm:flex-wrap max-sm:gap-y-2">
      <IconTile icon={icon} size="md" />
      <h2 className="m-0 min-w-0 flex-1 text-base max-sm:basis-[60%] font-bold leading-tight">{title}</h2>
      {aside}
    </div>
  );
}

function Bar({ pct }: { pct: number }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

function Distribution({ q, meta }: { q: QuestionReport; meta: Pick<SurveyQuestion, 'type' | 'options'> }) {
  const keys = valueOrder(meta);
  const extra = Object.keys(q.distribution).filter((k) => !keys.includes(k));
  const all = [...keys, ...extra];
  const total = Math.max(1, q.answered);
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {all.map((k) => {
        const n = q.distribution[k] ?? 0;
        return (
          <li key={k} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_4.5rem] items-center gap-3 text-[13px]">
            <span className="truncate font-semibold">{valueLabel(q.type, k)}</span>
            <Bar pct={(n / total) * 100} />
            <span className="text-right tabular-nums text-muted-foreground">{n} <span className="text-xs">({Math.round((n / total) * 100)}%)</span></span>
          </li>
        );
      })}
    </ul>
  );
}

function headline(q: QuestionReport): string | null {
  if (q.type === 'scale5' && q.average !== null) return `média ${fmtNum(q.average)} de 5`;
  if (q.type === 'nps' && q.nps !== null) return `NPS ${q.nps > 0 ? '+' : ''}${Math.round(q.nps)}`;
  if (q.type === 'yesno' && q.yesShare !== null) return `${Math.round(q.yesShare)}% sim`;
  return null;
}

/** Relatório agregado de uma pesquisa livre, nos cartões do Radar de clima. Quando `hidden`, só diz quanto falta. */
export function ReportView({ report, questions }: { report: SurveyReport; questions: SurveyQuestion[] }) {
  const meta = new Map(questions.map((q) => [q.key, q]));
  if (report.hidden) {
    return (
      <section role="status" aria-label="Resultado oculto" className={cn(CARD, 'flex flex-col items-center gap-3 py-10 text-center')}>
        <IconTile icon={EyeOff} tone="neutral" size="lg" />
        <h2 className="m-0 text-base font-bold">Resultado ainda oculto</h2>
        <p className="m-0 max-w-md text-sm text-muted-foreground">
          {report.responses} de {report.minResponses} respostas. Para proteger quem respondeu, os números só aparecem a partir de {report.minResponses}.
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
      <KpiRow>
        <KpiCard label="Responderam" value={report.responses} hint={report.invitedCount ? `de ${report.invitedCount} convidados (${adherence}%)` : 'pessoas'} icon={Users} />
        {scale && <KpiCard label={scale.title} value={<>{fmtNum(scale.average ?? 0)}<span className="text-sm font-medium text-muted-foreground"> de 5</span></>} hint="média" icon={BarChart3} />}
        {nps && <KpiCard label={nps.title} value={`${(nps.nps ?? 0) > 0 ? '+' : ''}${Math.round(nps.nps ?? 0)}`} hint="NPS (-100 a +100)" icon={TrendingUp} />}
        {yes && <KpiCard label={yes.title} value={`${Math.round(yes.yesShare ?? 0)}%`} hint="responderam sim" icon={ThumbsUp} tone="success" />}
      </KpiRow>

      {days.length > 0 && (
        <section aria-label="Respostas por dia" className={cn(CARD, 'flex flex-col gap-4')}>
          <CardTitle icon={CalendarDays} title="Respostas por dia" />
          <div className="flex h-28 items-end gap-2 border-b border-border" role="img" aria-label={`Respostas por dia: ${days.map(([d, n]) => `${fmtDay(d)}: ${n}`).join(', ')}`}>
            {days.map(([d, n]) => (
              <div key={d} className="flex h-full w-full max-w-12 flex-1 flex-col items-center justify-end gap-1" title={`${fmtDay(d)}: ${n}`}>
                <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">{n}</span>
                <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(4, (n / maxDay) * 80)}%` }} />
              </div>
            ))}
          </div>
          <div className="-mt-2 flex justify-between text-[11px] text-muted-foreground"><span>{fmtDay(days[0][0])}</span>{days.length > 1 && <span>{fmtDay(days[days.length - 1][0])}</span>}</div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {report.questions.map((q) => {
          const head = headline(q);
          return (
            <section key={q.key} aria-label={q.title} className={cn(CARD, 'flex flex-col gap-4', q.type === 'text' && 'lg:col-span-2')}>
              <CardTitle
                icon={q.type === 'text' ? MessageSquareQuote : BarChart3}
                title={q.title}
                aside={<StatusChip tone={head ? 'brand' : 'neutral'}>{head ?? `${q.answered} ${q.answered === 1 ? 'resposta' : 'respostas'}`}</StatusChip>}
              />
              {q.type === 'text' ? (
                q.comments.length === 0 ? (
                  <p className="m-0 rounded-xl border border-dashed border-border px-5 py-6 text-center text-sm text-muted-foreground">Nenhum comentário.</p>
                ) : (
                  <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2">
                    {q.comments.map((c, i) => (
                      <li key={i} className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-sm leading-relaxed">&ldquo;{c}&rdquo;</li>
                    ))}
                  </ul>
                )
              ) : (
                <>
                  <Distribution q={q} meta={meta.get(q.key) ?? { type: q.type, options: [] }} />
                  <p className="m-0 text-xs text-muted-foreground">{q.answered} {q.answered === 1 ? 'resposta' : 'respostas'}</p>
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
