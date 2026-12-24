'use client';

import React, { useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, EyeOff, Plus, ShieldCheck, Trash2, UserRound, X, type LucideIcon } from 'lucide-react';
import { FIELD, FOCUS_RING, ModalButton, SelectField, StatusChip } from '@/components/room-kit';
import {
  IDENTIFICATION_HELP, IDENTIFICATION_LABEL, MAX_OPTIONS, MAX_QUESTIONS, MAX_TITLE, QUESTION_TYPES,
  needsOptions, newQuestion, parseEmails, type SurveyErrors,
} from '@/lib/survey-form';
import type { Identification, SubjectKind, SurveyInput, SurveyQuestion } from '@/lib/surveys-api';
import { cn } from '@/lib/utils';

const LABEL = 'text-[13px] font-semibold text-foreground';
const HINT = 'm-0 text-xs text-muted-foreground';

const SUBJECTS: { id: SubjectKind; label: string }[] = [
  { id: 'tool', label: 'Uma ferramenta' },
  { id: 'work', label: 'Uma entrega ou projeto' },
  { id: 'free', label: 'Tema livre' },
];

const MODES: { id: Identification; icon: LucideIcon }[] = [
  { id: 'anonymous', icon: EyeOff },
  { id: 'confidential', icon: ShieldCheck },
  { id: 'identified', icon: UserRound },
];

const TYPE_OPTIONS = QUESTION_TYPES.map((t) => ({ value: t.type, label: t.label }));

/** Erro em linha, no mesmo formato do diálogo do Radar. */
export function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="m-0 flex items-center gap-1.5 text-xs text-red-700 dark:text-red-300">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" /> {children}
    </p>
  );
}

/** E-mails de quem vê o relatório (além de quem criou e dos administradores). */
export function ViewersField({ emails, onChange, error }: { emails: string[]; onChange: (e: string[]) => void; error?: string }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState<string[]>([]);
  const add = () => {
    const { valid, invalid } = parseEmails(text);
    setBad(invalid);
    if (valid.length) onChange([...emails, ...valid.filter((e) => !emails.includes(e))]);
    if (invalid.length === 0) setText('');
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          aria-label="E-mails de quem vê o relatório"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder="email@suaempresa.com.br (pode colar vários)"
          className={cn(FIELD, 'h-10 min-w-0 flex-1 max-sm:h-11')}
        />
        <ModalButton className="h-10 gap-1.5 max-sm:h-11" onClick={add} disabled={!text.trim()}>
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Adicionar
        </ModalButton>
      </div>
      {bad.length > 0 && <FieldError>E-mail inválido: {bad.join(', ')}</FieldError>}
      {error && <FieldError>{error}</FieldError>}
      {emails.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {emails.map((e) => (
            <li key={e} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/40 py-0.5 pl-3 pr-0.5 text-xs">
              <span className="min-w-0 truncate" title={e}>{e}</span>
              <button type="button" aria-label={`Remover ${e}`} onClick={() => onChange(emails.filter((x) => x !== e))} className={cn('inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent max-sm:h-11 max-sm:w-11', FOCUS_RING)}>
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Aba 1 da pesquisa livre: sobre o quê, título, como as pessoas aparecem, prazo e quem vê o relatório. */
export function FreeSurveyAbout({ value, onChange, errors, titleError, onSubmit }: {
  value: SurveyInput; onChange: (v: SurveyInput) => void; errors: SurveyErrors; titleError: boolean; onSubmit: () => void;
}) {
  const set = <K extends keyof SurveyInput>(k: K, v: SurveyInput[K]) => onChange({ ...value, [k]: v });
  const named = value.subjectKind === 'tool' || value.subjectKind === 'work';
  return (
    // Duas colunas quando cabe: assunto e textos à esquerda; privacidade, prazo e quem vê à direita. Menos rolagem.
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-start md:gap-x-8">
      <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <span className={LABEL} id="free-subject-label">Sobre o quê</span>
        <div role="radiogroup" aria-labelledby="free-subject-label" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {SUBJECTS.map((s) => {
            const on = value.subjectKind === s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set('subjectKind', s.id)}
                className={cn(
                  'flex h-10 items-center justify-center rounded-xl border px-3 text-[13px] font-semibold transition-colors duration-base max-sm:h-11',
                  on ? 'border-primary/60 bg-primary/10 dark:bg-primary/15' : 'border-border hover:bg-accent/50',
                  FOCUS_RING
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {named && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="free-subject-name" className={LABEL}>{value.subjectKind === 'tool' ? 'Nome da ferramenta' : 'Nome da entrega'}</label>
            <input id="free-subject-name" value={value.subjectName} maxLength={MAX_TITLE} onChange={(e) => set('subjectName', e.target.value)} placeholder="Ex.: Portal Tech V&D" className={cn(FIELD, 'h-11')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="free-subject-owner" className={LABEL}>Criado por <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <input id="free-subject-owner" value={value.subjectOwner} maxLength={MAX_TITLE} onChange={(e) => set('subjectOwner', e.target.value)} placeholder="Quem recebe o crédito" className={cn(FIELD, 'h-11')} />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="free-title" className={LABEL}>Título da pesquisa</label>
        <input
          id="free-title"
          autoFocus
          value={value.title}
          maxLength={MAX_TITLE}
          onChange={(e) => set('title', e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onSubmit(); }}
          placeholder="Ex.: O Portal Tech V&D melhora sua produtividade?"
          aria-invalid={titleError}
          aria-describedby={titleError ? 'free-title-error' : undefined}
          className={cn(FIELD, 'h-11', titleError && 'border-red-500/60')}
        />
        {titleError && <FieldError id="free-title-error">{errors.title ?? 'Dê um título para a pesquisa.'}</FieldError>}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="free-intro" className={LABEL}>Texto de abertura <span className="font-normal text-muted-foreground">(opcional)</span></label>
        <textarea id="free-intro" rows={2} maxLength={2000} value={value.intro} onChange={(e) => set('intro', e.target.value)} placeholder="Leva 2 minutos. Sua resposta ajuda a decidir o que melhorar." className={cn(FIELD, 'resize-y py-2.5 leading-relaxed')} />
      </div>

      </div>
      <div className="flex flex-col gap-5">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-[13px] font-semibold text-muted-foreground">Como as pessoas aparecem no resultado</legend>
        <div role="radiogroup" aria-label="Como as pessoas aparecem no resultado" className="flex flex-col gap-2">
          {MODES.map((m) => {
            const on = value.identification === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set('identification', m.id)}
                className={cn(
                  'flex min-h-[56px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors duration-base',
                  on ? 'border-primary/60 bg-primary/10 dark:bg-primary/15' : 'border-border hover:bg-accent/50',
                  FOCUS_RING
                )}
              >
                <m.icon className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-bold">{IDENTIFICATION_LABEL[m.id]}</span>
                  <span className="text-xs text-muted-foreground">{IDENTIFICATION_HELP[m.id]}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <span className={LABEL}>Quem vê o relatório</span>
        <p className={HINT}>Você e os administradores sempre veem. Adicione o gestor ou outras pessoas do portal.</p>
        <ViewersField emails={value.reportViewerEmails} onChange={(e) => set('reportViewerEmails', e)} />
      </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 md:col-span-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="free-closes" className={LABEL}>Fica aberta até</label>
          <input id="free-closes" type="date" value={value.closesAt ? value.closesAt.slice(0, 10) : ''} onChange={(e) => set('closesAt', e.target.value || null)} className={cn(FIELD, 'h-11')} />
          <p className={HINT}>Opcional. Sem data, você encerra.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="free-min" className={LABEL}>Mínimo para ver o resultado</label>
          <input id="free-min" type="number" min={0} max={1000} value={value.minResponses} onChange={(e) => set('minResponses', Math.max(0, Math.min(1000, Number(e.target.value) || 0)))} className={cn(FIELD, 'h-11')} />
          <p className={HINT}>{value.identification === 'anonymous' ? 'Com poucas respostas, anônimo deixa de ser anônimo.' : 'Respostas antes de o relatório aparecer.'}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="free-invited" className={LABEL}>Pessoas convidadas</label>
          <input id="free-invited" type="number" min={1} value={value.invitedCount ?? ''} onChange={(e) => set('invitedCount', e.target.value ? Math.max(1, Number(e.target.value)) : null)} placeholder="Opcional" className={cn(FIELD, 'h-11')} />
          <p className={HINT}>Para mostrar a adesão.</p>
        </div>
      </div>
    </div>
  );
}

function QuestionItem({ q, index, total, error, onChange, onMove, onRemove }: {
  q: SurveyQuestion; index: number; total: number; error?: string;
  onChange: (q: SurveyQuestion) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const setType = (type: string) => {
    const t = type as SurveyQuestion['type'];
    onChange({ ...q, type: t, options: needsOptions(t) ? (q.options.length >= 2 ? q.options : ['', '']) : [] });
  };
  const ICON_BTN = cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent disabled:opacity-40 max-sm:h-11 max-sm:w-11', FOCUS_RING);
  return (
    <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
      <span aria-hidden="true" className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold tabular-nums text-primary dark:bg-primary/15 [.theme-azul:not(.dark)_&]:text-foreground">{index + 1}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <input
          value={q.title}
          maxLength={MAX_TITLE}
          onChange={(e) => onChange({ ...q, title: e.target.value })}
          placeholder="Escreva a pergunta"
          aria-label={`Pergunta ${index + 1}`}
          aria-invalid={!!error}
          className={cn(FIELD, 'h-9 bg-transparent px-2 font-bold max-sm:h-11', error && 'border-red-500/60')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SelectField aria-label={`Tipo da pergunta ${index + 1}`} value={q.type} onChange={setType} options={TYPE_OPTIONS} className="w-44 max-sm:h-11 max-sm:w-full" />
          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] text-muted-foreground max-sm:min-h-11">
            <input type="checkbox" checked={q.required} onChange={(e) => onChange({ ...q, required: e.target.checked })} className={cn('h-4 w-4 accent-[hsl(var(--primary))]', FOCUS_RING)} />
            Obrigatória
          </label>
        </div>
        {needsOptions(q.type) && (
          <div className="flex flex-col gap-1.5">
            {q.options.map((o, i) => (
              <div key={i} className="flex gap-2">
                <input
                  aria-label={`Opção ${i + 1} da pergunta ${index + 1}`}
                  value={o}
                  maxLength={120}
                  onChange={(e) => onChange({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })}
                  placeholder={`Opção ${i + 1}`}
                  className={cn(FIELD, 'h-9 min-w-0 flex-1 max-sm:h-11')}
                />
                {q.options.length > 2 && (
                  <button type="button" aria-label={`Remover opção ${i + 1}`} onClick={() => onChange({ ...q, options: q.options.filter((_, j) => j !== i) })} className={ICON_BTN}>
                    <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {q.options.length < MAX_OPTIONS && (
              <ModalButton variant="ghost" className="h-9 w-fit gap-1.5 text-[13px] max-sm:h-11" onClick={() => onChange({ ...q, options: [...q.options, ''] })}>
                <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Opção
              </ModalButton>
            )}
          </div>
        )}
        {error && <FieldError>{error}</FieldError>}
      </div>
      <div className="mt-0.5 flex shrink-0 flex-col gap-1 sm:flex-row">
        <button type="button" aria-label="Subir pergunta" disabled={index === 0} onClick={() => onMove(-1)} className={ICON_BTN}><ArrowUp className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /></button>
        <button type="button" aria-label="Descer pergunta" disabled={index === total - 1} onClick={() => onMove(1)} className={ICON_BTN}><ArrowDown className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /></button>
        <button type="button" aria-label={`Remover a pergunta ${index + 1}`} onClick={onRemove} className={cn(ICON_BTN, 'hover:text-red-700 dark:hover:text-red-300')}><Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /></button>
      </div>
    </li>
  );
}

/** Aba 2 da pesquisa livre: perguntas com o tipo de resposta de cada uma. */
export function FreeSurveyQuestions({ value, onChange, errors }: { value: SurveyInput; onChange: (v: SurveyInput) => void; errors: SurveyErrors }) {
  const qs = value.questions;
  const setQs = (next: SurveyQuestion[]) => onChange({ ...value, questions: next });
  const move = (i: number, dir: -1 | 1) => {
    const next = [...qs];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setQs(next);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="m-0 flex items-center gap-2 text-sm font-bold">
          Perguntas da pesquisa
          <StatusChip tone="brand">{qs.length} de {MAX_QUESTIONS}</StatusChip>
        </h3>
        <span className="flex-1" />
        <ModalButton variant="primary" className="h-9 gap-1.5 text-[13px] max-sm:h-11" disabled={qs.length >= MAX_QUESTIONS} onClick={() => setQs([...qs, newQuestion('scale5')])}>
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Pergunta
        </ModalButton>
      </div>
      {errors.questions && <FieldError>{errors.questions}</FieldError>}
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {qs.map((q, i) => (
          <QuestionItem
            key={q.key}
            q={q}
            index={i}
            total={qs.length}
            error={errors.byQuestion[q.key]}
            onChange={(nq) => setQs(qs.map((x, j) => (j === i ? nq : x)))}
            onMove={(d) => move(i, d)}
            onRemove={() => setQs(qs.filter((_, j) => j !== i))}
          />
        ))}
      </ol>
      <p className="m-0 text-xs text-muted-foreground">Pergunte sobre a entrega (&quot;o Portal melhora sua produtividade?&quot;), não sobre a pessoa.</p>
    </div>
  );
}
