'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { QuestionInput } from '@/components/surveys/AnswerForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { CeremonyApiError, errorMessage } from '@/lib/ceremony-api';
import { answeredCount, firstMissing, IDENTIFICATION_HELP, toAnswers, type AnswerMap } from '@/lib/survey-form';
import { markAnswered, publicSurveysApi, surveysApi, wasAnswered, type PublicSurvey } from '@/lib/surveys-api';

/**
 * Responder uma pesquisa. Abre sem login: na pesquisa anônima a resposta vai pelo endpoint público, sem credenciais
 * e sem identificar ninguém. Nas pesquisas com nome ou confidenciais pede login.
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
  const needsLogin = !!survey && survey.identification !== 'anonymous' && !isAuthenticated;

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

  if (state === 'loading') return <main className="mx-auto max-w-2xl p-6 text-sm text-muted-foreground">Carregando a pesquisa...</main>;
  if (state === 'missing') return <main className="mx-auto max-w-2xl p-6"><h1 className="text-xl font-bold">Pesquisa não encontrada</h1><p className="mt-2 text-sm text-muted-foreground">O link pode estar incompleto ou a pesquisa foi apagada.</p></main>;
  if (state === 'failed' || !survey) return <main className="mx-auto max-w-2xl p-6"><h1 className="text-xl font-bold">Não foi possível abrir a pesquisa</h1><p className="mt-2 text-sm text-muted-foreground">Tente de novo em instantes.</p></main>;

  const credit = [survey.subjectName && `Sobre ${survey.subjectName}`, survey.subjectOwner && `criado por ${survey.subjectOwner}`].filter(Boolean).join(', ');

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-col gap-2">
        {credit && <p className="text-xs font-semibold text-muted-foreground">{credit}</p>}
        <h1 className="text-2xl font-bold leading-tight">{survey.title}</h1>
        {survey.intro && <p className="text-sm leading-relaxed text-muted-foreground">{survey.intro}</p>}
      </header>

      <p role="note" className="rounded-xl bg-primary/10 px-3.5 py-3 text-[13px] leading-snug text-foreground">
        <strong>{survey.identification === 'anonymous' ? 'Resposta anônima, sem login. ' : survey.identification === 'confidential' ? 'Resposta confidencial. ' : 'Resposta com nome. '}</strong>
        {IDENTIFICATION_HELP[survey.identification]}
        {survey.minResponses > 0 && ` O relatório só aparece com pelo menos ${survey.minResponses} respostas.`}
      </p>

      {done ? (
        <section role="status" className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-lg font-bold">Obrigado!</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sua resposta foi enviada.</p>
        </section>
      ) : !survey.open ? (
        <section role="status" className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-lg font-bold">Esta pesquisa já foi encerrada</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ela não recebe mais respostas.</p>
        </section>
      ) : needsLogin ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-lg font-bold">Entre para responder</h2>
          <p className="mt-1 text-sm text-muted-foreground">Esta pesquisa identifica quem responde, então pede a sua conta do portal.</p>
          <Button asChild className="mt-3"><a href={`/login?returnUrl=${encodeURIComponent(`/pesquisa/${id}`)}`}>Entrar</a></Button>
        </section>
      ) : (
        <>
          <div className="flex items-center gap-3" aria-label="Progresso">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} /></div>
            <span className="whitespace-nowrap text-xs text-muted-foreground">{answered} de {total} respondidas</span>
          </div>
          {survey.questions.map((q, i) => (
            <section key={q.key} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
              <h2 className="text-[15px] font-semibold leading-snug">
                {i + 1}. {q.title}{!q.required && <span className="ml-1 text-[13px] font-normal text-muted-foreground">(opcional)</span>}
              </h2>
              {q.description && <p className="-mt-1 text-xs text-muted-foreground">{q.description}</p>}
              <QuestionInput q={q} answer={answers[q.key]} onChange={(a) => { setAnswers((prev) => ({ ...prev, [q.key]: a })); setError(null); }} />
            </section>
          ))}
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {survey.identification === 'anonymous' ? 'Depois de enviar, não dá para trocar as respostas.' : 'Uma resposta por pessoa.'}
            </span>
            <Button size="lg" onClick={submit} disabled={sending} className="min-w-44">{sending ? 'Enviando...' : 'Enviar respostas'}</Button>
          </div>
        </>
      )}
    </main>
  );
}
