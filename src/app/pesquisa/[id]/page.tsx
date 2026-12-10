'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, EyeOff, Lock, LogIn, SearchX, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';
import { EmptyState, ErrorState, LoadingSkeleton, PAGE_CARD, PageHeader, PageShell } from '@/components/page';
import { FOCUS_RING, IconTile, ModalButton, StatusChip } from '@/components/room-kit';
import { QuestionInput } from '@/components/surveys/AnswerForm';
import { useAuth } from '@/context/AuthContext';
import { CeremonyApiError, errorMessage } from '@/lib/ceremony-api';
import { IDENTIFICATION_HELP, IDENTIFICATION_LABEL, answeredCount, firstMissing, toAnswers, type AnswerMap } from '@/lib/survey-form';
import { markAnswered, publicSurveysApi, surveysApi, wasAnswered, type Identification, type PublicSurvey } from '@/lib/surveys-api';
import { cn } from '@/lib/utils';

const CARD = `${PAGE_CARD} p-5 sm:p-6`;
const MODE_ICON: Record<Identification, LucideIcon> = { anonymous: EyeOff, confidential: ShieldCheck, identified: UserRound };

/**
 * Responder uma pesquisa livre. Abre sem login: na anônima a resposta vai pelo endpoint público, sem credenciais e
 * sem identificar ninguém; nas confidenciais e com nome pede a conta. Mesmo esqueleto do Radar de clima, com o
 * cabeçalho de visitante (só "Entrar") quando não há sessão.
 */
export default function AnswerSurveyPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id as string;
  const { isAuthenticated } = useAuth();
  const [survey, setSurvey] = useState<PublicSurvey | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    publicSurveysApi.get(id)
      .then((s) => { if (alive) { setSurvey(s); setDone(wasAnswered(id)); setState('ready'); } })
      .catch((e) => { if (alive) setState(e instanceof CeremonyApiError && e.status === 404 ? 'missing' : 'failed'); });
    return () => { alive = false; };
  }, [id]);

  const total = survey?.questions.length ?? 0;
  const answered = useMemo(() => (survey ? answeredCount(survey.questions, answers) : 0), [survey, answers]);
  const percent = total ? Math.round((answered / total) * 100) : 0;
  const needsLogin = !!survey && survey.identification !== 'anonymous' && !isAuthenticated;
  const header = isAuthenticated
    ? undefined
    : { squadControl: null, minimal: true, signInHref: `/login?returnUrl=${encodeURIComponent(`/pesquisa/${id}`)}` } as const;

  const submit = async () => {
    if (!survey) return;
    const missing = firstMissing(survey.questions, answers);
    if (missing) { setError(`Responda: ${missing.title}`); return; }
    setSending(true);
    setError(null);
    try {
      const payload = toAnswers(survey.questions, answers);
      if (survey.identification === 'anonymous') await publicSurveysApi.respondAnonymous(id, payload);
      else await surveysApi.respond(id, payload);
      markAnswered(id);
      setDone(true);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível enviar. Tente de novo.'));
    } finally {
      setSending(false);
    }
  };

  if (state !== 'ready' || !survey) {
    return (
      <PageShell documentTitle="Pesquisa" width="narrow" header={header}>
        {state === 'loading' ? (
          <LoadingSkeleton label="Carregando a pesquisa" />
        ) : state === 'missing' ? (
          <EmptyState icon={SearchX} title="Pesquisa não encontrada" description="O link pode estar incompleto ou a pesquisa foi apagada." />
        ) : (
          <ErrorState title="Não foi possível abrir a pesquisa" description="Confira a conexão e tente de novo." onRetry={() => { setState('loading'); window.location.reload(); }} />
        )}
      </PageShell>
    );
  }

  const credit = [survey.subjectName && `Sobre ${survey.subjectName}`, survey.subjectOwner && `criado por ${survey.subjectOwner}`].filter(Boolean).join(', ');
  const ModeIcon = MODE_ICON[survey.identification];
  const modeTitle = survey.identification === 'anonymous' ? 'Resposta anônima, sem login' : survey.identification === 'confidential' ? 'Resposta confidencial' : 'Resposta com nome';

  return (
    <PageShell documentTitle={survey.title} width="narrow" header={header} feedbackName="Responder pesquisa">
      <PageHeader
        title={survey.title}
        module="health"
        subtitle={[credit, survey.intro].filter(Boolean).join('. ') || undefined}
        badges={<StatusChip tone={survey.open && !done ? 'brand' : 'success'}>{done ? 'Respondida' : survey.open ? 'Aberta' : 'Encerrada'}</StatusChip>}
      />

      <section aria-label="Privacidade" className={cn(CARD, 'flex items-start gap-3')}>
        <IconTile icon={ModeIcon} size="md" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="m-0 text-base font-bold leading-tight">{modeTitle}</h2>
          <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
            {IDENTIFICATION_HELP[survey.identification]}
            {survey.minResponses > 0 && ` O relatório só aparece com pelo menos ${survey.minResponses} respostas.`}
          </p>
        </div>
      </section>

      {done ? (
        <section role="status" aria-label="Resposta enviada" className={cn(CARD, 'flex flex-col items-center gap-3 py-10 text-center')}>
          <IconTile icon={CheckCircle2} tone="success" size="lg" />
          <h2 className="m-0 text-lg font-bold">Obrigado!</h2>
          <p className="m-0 max-w-sm text-sm text-muted-foreground">Sua resposta foi enviada. Ela ajuda a decidir o que melhorar.</p>
          {isAuthenticated && (
            <Link href="/" className={cn('text-[13px] font-semibold text-primary underline-offset-2 hover:underline [.theme-totvs:not(.dark)_&]:text-foreground', FOCUS_RING)}>Ir para a Home</Link>
          )}
        </section>
      ) : !survey.open ? (
        <EmptyState icon={Lock} title="Esta pesquisa já foi encerrada" description="Ela não recebe mais respostas." />
      ) : needsLogin ? (
        <section aria-label="Entrar para responder" className={cn(CARD, 'flex flex-col items-center gap-3 py-10 text-center')}>
          <IconTile icon={LogIn} size="lg" />
          <h2 className="m-0 text-lg font-bold">Entre para responder</h2>
          <p className="m-0 max-w-sm text-sm text-muted-foreground">Esta pesquisa identifica quem responde, então pede a sua conta do portal.</p>
          <ModalButton variant="primary" className="gap-2" onClick={() => { window.location.href = `/login?returnUrl=${encodeURIComponent(`/pesquisa/${id}`)}`; }}>
            Entrar <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </ModalButton>
        </section>
      ) : (
        <>
          <section aria-label="Progresso" className={cn(PAGE_CARD, 'flex flex-col gap-2 px-5 py-4')}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold">{answered} de {total} respondidas</span>
              <span className="text-xs tabular-nums text-muted-foreground">{percent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Progresso das respostas">
              <div className="h-full rounded-full bg-primary transition-[width] duration-slow motion-reduce:transition-none" style={{ width: `${percent}%` }} />
            </div>
          </section>

          <ol className="m-0 flex list-none flex-col gap-4 p-0">
            {survey.questions.map((q, i) => (
              <li key={q.key}>
                <section aria-label={q.title} className={cn(CARD, 'flex flex-col gap-4')}>
                  <div className="flex items-start gap-3">
                    <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold tabular-nums text-primary dark:bg-primary/15 [.theme-totvs:not(.dark)_&]:text-foreground">{i + 1}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <h2 className="m-0 text-base font-bold leading-snug">
                        {q.title}{!q.required && <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">(opcional)</span>}
                      </h2>
                      {q.description && <p className="m-0 text-[13px] text-muted-foreground">{q.description}</p>}
                    </div>
                  </div>
                  <QuestionInput q={q} answer={answers[q.key]} onChange={(a) => { setAnswers((prev) => ({ ...prev, [q.key]: a })); setError(null); }} />
                </section>
              </li>
            ))}
          </ol>

          {error && (
            <p role="alert" className="m-0 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[13px] font-medium text-red-700 dark:text-red-300">{error}</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {survey.identification === 'anonymous' ? 'Depois de enviar, não dá para trocar as respostas.' : 'Uma resposta por pessoa.'}
            </span>
            <ModalButton variant="primary" className="h-11 min-w-44 gap-2" onClick={() => void submit()} disabled={sending}>
              {sending ? 'Enviando...' : 'Enviar respostas'}
              {!sending && <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
            </ModalButton>
          </div>
        </>
      )}
    </PageShell>
  );
}
