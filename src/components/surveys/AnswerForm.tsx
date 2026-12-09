'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { EMOJI_LABEL, TRAFFIC_LABEL, type AnswerMap } from '@/lib/survey-form';
import type { SurveyQuestion } from '@/lib/surveys-api';

/** Botão de escolha: 44 px de altura mínima (toque no celular), marcado com borda e fundo de ação. */
function Choice({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-accent',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function QuestionInput({ q, answer, onChange }: { q: SurveyQuestion; answer: AnswerMap[string] | undefined; onChange: (a: AnswerMap[string]) => void }) {
  const value = answer?.value;
  switch (q.type) {
    case 'scale5':
      return (
        <div>
          <div className="grid grid-cols-5 gap-2">
            {['1', '2', '3', '4', '5'].map((n) => (
              <Choice key={n} on={value === n} onClick={() => onChange({ value: n })}>{n}</Choice>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-muted-foreground"><span>Nada</span><span>Muito</span></div>
        </div>
      );
    case 'nps':
      return (
        <div>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
            {Array.from({ length: 11 }, (_, i) => String(i)).map((n) => (
              <Choice key={n} on={value === n} onClick={() => onChange({ value: n })} className="px-0">{n}</Choice>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-muted-foreground"><span>Não recomendaria</span><span>Recomendaria muito</span></div>
        </div>
      );
    case 'yesno':
      return (
        <div className="flex gap-2">
          <Choice on={value === 'yes'} onClick={() => onChange({ value: 'yes' })} className="px-8">Sim</Choice>
          <Choice on={value === 'no'} onClick={() => onChange({ value: 'no' })} className="px-8">Não</Choice>
        </div>
      );
    case 'traffic':
      return (
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(TRAFFIC_LABEL).map(([k, label]) => (
            <Choice key={k} on={value === k} onClick={() => onChange({ value: k })}>{label}</Choice>
          ))}
        </div>
      );
    case 'emoji':
      return (
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(EMOJI_LABEL).map(([k, label]) => (
            <Choice key={k} on={value === k} onClick={() => onChange({ value: k })}>{label}</Choice>
          ))}
        </div>
      );
    case 'single':
      return (
        <div className="flex flex-wrap gap-2">
          {q.options.map((o) => (
            <Choice key={o} on={value === o} onClick={() => onChange({ value: o })}>{o}</Choice>
          ))}
        </div>
      );
    case 'multi': {
      const values = answer?.values ?? [];
      const toggle = (o: string) => onChange({ values: values.includes(o) ? values.filter((v) => v !== o) : [...values, o] });
      return (
        <div className="flex flex-wrap gap-2">
          {q.options.map((o) => (
            <Choice key={o} on={values.includes(o)} onClick={() => toggle(o)}>{o}</Choice>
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
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      );
  }
}
