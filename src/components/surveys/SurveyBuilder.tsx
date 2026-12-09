'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  IDENTIFICATION_HELP, IDENTIFICATION_LABEL, MAX_OPTIONS, MAX_QUESTIONS, QUESTION_TYPES, SUBJECT_LABEL,
  needsOptions, newQuestion, parseEmails, type SurveyErrors,
} from '@/lib/survey-form';
import type { Identification, SubjectKind, SurveyInput, SurveyQuestion } from '@/lib/surveys-api';

const FIELD = 'h-9 max-sm:h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const LABEL = 'text-xs font-semibold text-muted-foreground';
const CARD = 'rounded-xl border border-border bg-card p-4';
const HEAD = 'text-[13px] font-bold';

function Segment<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'min-h-9 max-sm:min-h-11 rounded-lg border px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === o.id ? 'border-primary bg-primary/10 text-primary [.theme-totvs:not(.dark)_&]:text-foreground' : 'border-border bg-background hover:bg-accent',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function QuestionRow({ q, index, total, error, onChange, onMove, onRemove }: {
  q: SurveyQuestion; index: number; total: number; error?: string;
  onChange: (q: SurveyQuestion) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const setType = (type: SurveyQuestion['type']) => onChange({ ...q, type, options: needsOptions(type) ? (q.options.length >= 2 ? q.options : ['', '']) : [] });
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border bg-background p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-5 text-center text-xs font-bold text-muted-foreground">{index + 1}</span>
        <input
          aria-label={`Pergunta ${index + 1}`}
          value={q.title}
          onChange={(e) => onChange({ ...q, title: e.target.value })}
          placeholder="Escreva a pergunta"
          maxLength={255}
          className={cn(FIELD, 'min-w-0 flex-1 basis-56')}
        />
        <select
          aria-label={`Tipo da pergunta ${index + 1}`}
          value={q.type}
          onChange={(e) => setType(e.target.value as SurveyQuestion['type'])}
          className={cn(FIELD, 'w-40 max-sm:w-full')}
        >
          {QUESTION_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
        </select>
        <label className="flex min-h-9 items-center gap-1.5 text-xs text-muted-foreground max-sm:min-h-11">
          <input type="checkbox" checked={q.required} onChange={(e) => onChange({ ...q, required: e.target.checked })} className="h-4 w-4" />
          Obrigatória
        </label>
        <div className="flex">
          <Button type="button" variant="ghost" size="icon" aria-label="Subir pergunta" disabled={index === 0} onClick={() => onMove(-1)} className="max-sm:h-11 max-sm:w-11"><ArrowUp /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Descer pergunta" disabled={index === total - 1} onClick={() => onMove(1)} className="max-sm:h-11 max-sm:w-11"><ArrowDown /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Remover pergunta" onClick={onRemove} className="text-destructive max-sm:h-11 max-sm:w-11"><Trash2 /></Button>
        </div>
      </div>
      {needsOptions(q.type) && (
        <div className="ml-7 flex flex-col gap-1.5">
          {q.options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input
                aria-label={`Opção ${i + 1} da pergunta ${index + 1}`}
                value={o}
                maxLength={120}
                onChange={(e) => onChange({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })}
                placeholder={`Opção ${i + 1}`}
                className={FIELD}
              />
              {q.options.length > 2 && (
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover opção ${i + 1}`} onClick={() => onChange({ ...q, options: q.options.filter((_, j) => j !== i) })} className="max-sm:h-11 max-sm:w-11"><Trash2 /></Button>
              )}
            </div>
          ))}
          {q.options.length < MAX_OPTIONS && (
            <Button type="button" variant="outline" size="sm" className="w-fit max-sm:h-11" onClick={() => onChange({ ...q, options: [...q.options, ''] })}><Plus /> Opção</Button>
          )}
        </div>
      )}
      {error && <p role="alert" className="ml-7 text-xs font-medium text-destructive">{error}</p>}
    </li>
  );
}

/** Formulário de criação/edição. `locked` = já há respostas: perguntas e modo ficam fixos. */
/** Campo para autorizar outras pessoas do portal (por e-mail) a ver o relatório. */
export function ViewersField({ emails, onChange, error }: { emails: string[]; onChange: (e: string[]) => void; error?: string }) {
  const [text, setText] = React.useState('');
  const [bad, setBad] = React.useState<string[]>([]);
  const add = () => {
    const { valid, invalid } = parseEmails(text);
    setBad(invalid);
    if (valid.length) onChange([...emails, ...valid.filter((e) => !emails.includes(e))]);
    if (invalid.length === 0) setText('');
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="E-mails de quem vê o relatório"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder="email@totvs.com.br (pode colar vários)"
          className={cn(FIELD, 'min-w-0 flex-1 basis-64')}
        />
        <Button type="button" variant="outline" className="h-9 max-sm:h-11" onClick={add}>Adicionar</Button>
      </div>
      {bad.length > 0 && <p role="alert" className="text-xs font-medium text-destructive">E-mail inválido: {bad.join(', ')}</p>}
      {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
      {emails.length > 0 && (
        <ul className="flex list-none flex-wrap gap-2 p-0">
          {emails.map((e) => (
            <li key={e} className="flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-xs">
              {e}
              <button type="button" aria-label={`Remover ${e}`} onClick={() => onChange(emails.filter((x) => x !== e))} className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-accent max-sm:h-11 max-sm:w-11">×</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SurveyBuilder({ value, onChange, errors, locked }: { value: SurveyInput; onChange: (v: SurveyInput) => void; errors: SurveyErrors; locked?: boolean }) {
  const set = <K extends keyof SurveyInput>(k: K, v: SurveyInput[K]) => onChange({ ...value, [k]: v });
  const setQuestion = (i: number, q: SurveyQuestion) => set('questions', value.questions.map((x, j) => (j === i ? q : x)));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...value.questions];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    set('questions', next);
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <section className={cn(CARD, 'flex flex-col gap-2')}>
          <label htmlFor="sv-title" className={LABEL}>Título da pesquisa</label>
          <input id="sv-title" value={value.title} maxLength={255} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: O que você achou do Jolt Sandbox?" className={FIELD} />
          {errors.title && <p role="alert" className="text-xs font-medium text-destructive">{errors.title}</p>}
          <label htmlFor="sv-intro" className={cn(LABEL, 'mt-1')}>Texto de abertura (quem responde lê antes)</label>
          <textarea id="sv-intro" rows={2} maxLength={2000} value={value.intro} onChange={(e) => set('intro', e.target.value)} placeholder="Leva 2 minutos. Sua resposta ajuda a decidir o que melhorar." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </section>

        <section className={cn(CARD, 'flex flex-col gap-3')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={HEAD}>Perguntas <span className="font-medium text-muted-foreground">({value.questions.length} de {MAX_QUESTIONS})</span></h2>
            {!locked && (
              <Button type="button" size="sm" className="max-sm:h-11" disabled={value.questions.length >= MAX_QUESTIONS} onClick={() => set('questions', [...value.questions, newQuestion('scale5')])}><Plus /> Pergunta</Button>
            )}
          </div>
          {errors.questions && <p role="alert" className="text-xs font-medium text-destructive">{errors.questions}</p>}
          <ol className="flex list-none flex-col gap-2 p-0">
            {value.questions.map((q, i) => (
              locked ? (
                <li key={q.key} className="rounded-lg border border-border bg-background px-3 py-2 text-sm"><span className="mr-2 font-bold text-muted-foreground">{i + 1}</span>{q.title}</li>
              ) : (
                <QuestionRow key={q.key} q={q} index={i} total={value.questions.length} error={errors.byQuestion[q.key]}
                  onChange={(nq) => setQuestion(i, nq)} onMove={(d) => move(i, d)} onRemove={() => set('questions', value.questions.filter((_, j) => j !== i))} />
              )
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">Dica: pergunte sobre a entrega (&quot;o Espaço Ágil melhora sua produtividade?&quot;), não sobre a pessoa.</p>
        </section>
      </div>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
        <section className={cn(CARD, 'flex flex-col gap-2')}>
          <h2 className={HEAD}>Sobre o quê é a pesquisa</h2>
          <Segment<SubjectKind> label="Sobre o quê" value={value.subjectKind} onChange={(v) => set('subjectKind', v)}
            options={(Object.keys(SUBJECT_LABEL) as SubjectKind[]).map((id) => ({ id, label: SUBJECT_LABEL[id] }))} />
          {value.subjectKind !== 'squad' && value.subjectKind !== 'free' && (
            <>
              <input aria-label="Nome da ferramenta ou entrega" value={value.subjectName} maxLength={255} onChange={(e) => set('subjectName', e.target.value)} placeholder="Nome" className={FIELD} />
              <input aria-label="Criado por" value={value.subjectOwner} maxLength={255} onChange={(e) => set('subjectOwner', e.target.value)} placeholder="Criado por (quem recebe o crédito)" className={FIELD} />
            </>
          )}
        </section>

        <section className={cn(CARD, 'flex flex-col gap-2')}>
          <h2 className={HEAD}>Como as pessoas aparecem</h2>
          <p className="text-xs text-muted-foreground">{locked ? 'Já há respostas: o modo não muda mais.' : 'Quem responde vê esta escolha antes de enviar.'}</p>
          <div role="radiogroup" aria-label="Modo de identificação" className="flex flex-col gap-1.5">
            {(['anonymous', 'confidential', 'identified'] as Identification[]).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={value.identification === m}
                disabled={locked}
                onClick={() => set('identification', m)}
                className={cn(
                  'flex flex-col gap-0.5 rounded-lg border-2 px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 max-sm:min-h-11',
                  value.identification === m ? 'border-primary bg-primary/10' : 'border-border bg-background hover:bg-accent',
                )}
              >
                <span className="text-[13px] font-bold">{IDENTIFICATION_LABEL[m]}</span>
                <span className="text-[11px] leading-snug text-muted-foreground">{IDENTIFICATION_HELP[m]}</span>
              </button>
            ))}
          </div>
          {value.identification === 'anonymous' && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
              Com poucas respostas, anônimo deixa de ser anônimo, por isso o relatório só aparece depois do mínimo.
            </p>
          )}
        </section>

        <section className={cn(CARD, 'flex flex-col gap-3')}>
          <h2 className={HEAD}>Prazo e relatório</h2>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            Fica aberta até (opcional)
            <input type="date" value={value.closesAt ? value.closesAt.slice(0, 10) : ''} onChange={(e) => set('closesAt', e.target.value || null)} className={FIELD} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Mínimo para ver
              <input type="number" min={0} max={1000} value={value.minResponses} onChange={(e) => set('minResponses', Math.max(0, Math.min(1000, Number(e.target.value) || 0)))} className={FIELD} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Convidados
              <input type="number" min={1} value={value.invitedCount ?? ''} onChange={(e) => set('invitedCount', e.target.value ? Math.max(1, Number(e.target.value)) : null)} placeholder="Opcional" className={FIELD} />
            </label>
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">O relatório só aparece depois do mínimo de respostas. Informe os convidados para calcular a adesão.</p>
        </section>

        <section className={cn(CARD, 'flex flex-col gap-2')}>
          <h2 className={HEAD}>Quem vê o relatório</h2>
          <p className="text-xs text-muted-foreground">Você e os administradores sempre veem. Adicione o gestor ou outras pessoas do portal pelo e-mail.</p>
          <ViewersField emails={value.reportViewerEmails} onChange={(e) => set('reportViewerEmails', e)} />
        </section>
      </aside>
    </div>
  );
}
