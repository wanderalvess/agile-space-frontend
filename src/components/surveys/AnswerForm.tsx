'use client';

import React from 'react';
import { Frown, Meh, Smile } from 'lucide-react';
import { FIELD, FOCUS_RING } from '@/components/room-kit';
import { TONE_DOT, TONE_SELECTED } from '@/components/health-check/health-ui';
import type { HealthTone } from '@/lib/health-check-rules';
import { EMOJI_LABEL, TRAFFIC_LABEL, type AnswerMap } from '@/lib/survey-form';
import type { SurveyQuestion } from '@/lib/surveys-api';
import { cn } from '@/lib/utils';

const BASE = 'flex min-h-12 items-center justify-center gap-2 rounded-[10px] border px-3 text-sm font-semibold transition-colors duration-fast';
const ON = 'border-primary bg-primary/10 text-primary dark:bg-primary/15 [.theme-totvs:not(.dark)_&]:text-foreground';
const OFF = 'border-border bg-muted/40 text-foreground hover:bg-accent';

/** Botão de resposta do Radar: 48 px de altura, marcado com borda e fundo de marca (ou o tom, no semáforo e nos rostos). */
function Choice({ on, onClick, children, className, tone }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string; tone?: HealthTone }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(BASE, on ? (tone ? TONE_SELECTED[tone] : ON) : OFF, FOCUS_RING, className)}
    >
      {children}
    </button>
  );
}

const TRAFFIC_TONE: Record<string, HealthTone> = { green: 'good', yellow: 'mid', red: 'bad' };
const EMOJI_TONE: Record<string, HealthTone> = { happy: 'good', neutral: 'mid', sad: 'bad' };
const FACE = { good: Smile, mid: Meh, bad: Frown } as const;

export function QuestionInput({ q, answer, onChange }: { q: SurveyQuestion; answer: AnswerMap[string] | undefined; onChange: (a: AnswerMap[string]) => void }) {
  const value = answer?.value;
  switch (q.type) {
    case 'scale5':
      return (
        <div className="flex flex-col gap-1.5">
          <div role="group" aria-label={q.title} className="grid grid-cols-5 gap-1.5">
            {['1', '2', '3', '4', '5'].map((n) => (
              <Choice key={n} on={value === n} onClick={() => onChange({ value: n })} className="text-base font-bold tabular-nums">{n}</Choice>
            ))}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground"><span>1 · Nada</span><span>5 · Muito</span></div>
        </div>
      );
    case 'nps':
      return (
        <div className="flex flex-col gap-1.5">
          <div role="group" aria-label={q.title} className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
            {Array.from({ length: 11 }, (_, i) => String(i)).map((n) => (
              <Choice key={n} on={value === n} onClick={() => onChange({ value: n })} className="px-0 text-base font-bold tabular-nums">{n}</Choice>
            ))}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground"><span>0 · Não recomendaria</span><span>10 · Recomendaria muito</span></div>
        </div>
      );
    case 'yesno':
      return (
        <div role="group" aria-label={q.title} className="grid grid-cols-2 gap-1.5 sm:max-w-sm">
          <Choice on={value === 'yes'} onClick={() => onChange({ value: 'yes' })}>Sim</Choice>
          <Choice on={value === 'no'} onClick={() => onChange({ value: 'no' })}>Não</Choice>
        </div>
      );
    case 'traffic':
      return (
        <div role="group" aria-label={q.title} className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {Object.entries(TRAFFIC_LABEL).map(([k, label]) => (
            <Choice key={k} on={value === k} onClick={() => onChange({ value: k })} tone={TRAFFIC_TONE[k]}>
              <span aria-hidden="true" className={cn('h-3 w-3 shrink-0 rounded-full', TONE_DOT[TRAFFIC_TONE[k]])} /> {label}
            </Choice>
          ))}
        </div>
      );
    case 'emoji':
      return (
        <div role="group" aria-label={q.title} className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {Object.entries(EMOJI_LABEL).map(([k, label]) => {
            const Face = FACE[EMOJI_TONE[k]];
            return (
              <Choice key={k} on={value === k} onClick={() => onChange({ value: k })} tone={EMOJI_TONE[k]}>
                <Face aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} /> {label}
              </Choice>
            );
          })}
        </div>
      );
    case 'single':
      return (
        <div role="group" aria-label={q.title} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {q.options.map((o) => (
            <Choice key={o} on={value === o} onClick={() => onChange({ value: o })} className="justify-start text-left">{o}</Choice>
          ))}
        </div>
      );
    case 'multi': {
      const values = answer?.values ?? [];
      const toggle = (o: string) => onChange({ values: values.includes(o) ? values.filter((v) => v !== o) : [...values, o] });
      return (
        <div role="group" aria-label={q.title} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {q.options.map((o) => (
            <Choice key={o} on={values.includes(o)} onClick={() => toggle(o)} className="justify-start text-left">{o}</Choice>
          ))}
        </div>
      );
    }
    default:
      return (
        <textarea
          aria-label={q.title}
          rows={3}
          maxLength={2000}
          value={answer?.text ?? ''}
          onChange={(e) => onChange({ text: e.target.value })}
          placeholder="Escreva sem detalhes que só você saberia, para não revelar quem é."
          className={cn(FIELD, 'resize-y py-2.5 leading-relaxed')}
        />
      );
  }
}
