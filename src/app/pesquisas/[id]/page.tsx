'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Check, Copy, Download, Printer } from 'lucide-react';
import { ReportView } from '@/components/surveys/ReportView';
import { ViewersField } from '@/components/surveys/SurveyBuilder';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CeremonyApiError, errorMessage } from '@/lib/ceremony-api';
import { IDENTIFICATION_LABEL, inputFromView, reportToCsv, surveyLink } from '@/lib/survey-form';
import { surveysApi, type SurveyReport, type SurveyView } from '@/lib/surveys-api';

export default function SurveyDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id as string;
  const router = useRouter();
  const { toast } = useToast();
  const { session } = useAuth();
  const [survey, setSurvey] = useState<SurveyView | null>(null);
  const [report, setReport] = useState<SurveyReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied' | 'failed'>('loading');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await surveysApi.get(id);
      setSurvey(s);
      setReport(await surveysApi.report(id));
      setState('ready');
    } catch (e) {
      setState(e instanceof CeremonyApiError && (e.status === 403 || e.status === 404) ? 'denied' : 'failed');
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(surveyLink(window.location.origin, id));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: 'destructive', title: 'Não foi possível copiar', description: 'Copie o link da caixa.' });
    }
  };

  const close = async () => {
    try { setSurvey(await surveysApi.close(id)); toast({ title: 'Pesquisa encerrada' }); await load(); }
    catch (e) { toast({ variant: 'destructive', title: 'Não foi possível encerrar', description: errorMessage(e, 'Tente de novo.') }); }
  };

  const downloadCsv = () => {
    if (!survey || !report) return;
    const blob = new Blob(['\uFEFF' + reportToCsv(report, survey.questions)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pesquisa-${id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveViewers = async (emails: string[]) => {
    if (!survey) return;
    try { setSurvey(await surveysApi.update(id, inputFromView(survey, emails))); }
    catch (e) { toast({ variant: 'destructive', title: 'Não foi possível salvar', description: errorMessage(e, 'Tente de novo.') }); }
  };

  const remove = async () => {
    if (!window.confirm('Apagar esta pesquisa e todas as respostas? Não dá para desfazer.')) return;
    try { await surveysApi.remove(id); router.push('/pesquisas'); }
    catch (e) { toast({ variant: 'destructive', title: 'Não foi possível apagar', description: errorMessage(e, 'Tente de novo.') }); }
  };

  if (state === 'loading') return <main className="mx-auto max-w-5xl p-6 text-sm text-muted-foreground">Carregando...</main>;
  if (state === 'denied') return <main className="mx-auto max-w-5xl p-6"><h1 className="text-xl font-bold">Sem acesso a esta pesquisa</h1><p className="mt-2 text-sm text-muted-foreground">Ela não existe ou você não foi autorizado a ver o relatório.</p></main>;
  if (state === 'failed' || !survey || !report) return <main className="mx-auto max-w-5xl p-6"><h1 className="text-xl font-bold">Não foi possível carregar</h1></main>;

  const canManage = !!session && (session.id === survey.creatorId || session.role === 'ADMIN');
  const link = surveyLink(typeof window === 'undefined' ? '' : window.location.origin, id);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground"><Link href="/health-check" className="underline-offset-2 hover:underline">Radar de clima</Link> / <Link href="/pesquisas" className="underline-offset-2 hover:underline">Pesquisas livres</Link> / Relatório</p>
          <h1 className="text-xl font-bold">{survey.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-muted px-2.5 py-1">{IDENTIFICATION_LABEL[survey.identification]}</span>
            <span className="rounded-full bg-muted px-2.5 py-1">{survey.status === 'open' ? 'Aberta' : 'Encerrada'}</span>
            {survey.closesAt && survey.status === 'open' && <span className="rounded-full bg-muted px-2.5 py-1">Fecha em {new Date(survey.closesAt).toLocaleDateString('pt-BR')}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {!report.hidden && <Button variant="outline" size="lg" onClick={downloadCsv}><Download /> CSV</Button>}
          {!report.hidden && <Button variant="outline" size="lg" onClick={() => window.print()}><Printer /> PDF</Button>}
          {canManage && survey.status === 'open' && <Button variant="outline" size="lg" onClick={close}>Encerrar</Button>}
          {canManage && <Button variant="outline" size="lg" className="text-destructive" onClick={remove}>Apagar</Button>}
        </div>
      </header>

      {survey.status === 'open' && (
        <section className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 print:hidden">
          <label htmlFor="sv-link" className="text-xs font-semibold text-muted-foreground">Link para responder</label>
          <input id="sv-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-11 min-w-0 flex-1 basis-64 rounded-lg border border-input bg-background px-3 text-sm" />
          <Button size="lg" onClick={copy}>{copied ? <Check /> : <Copy />} {copied ? 'Copiado' : 'Copiar link'}</Button>
        </section>
      )}

      {canManage && <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 print:hidden">
        <h2 className="text-sm font-bold">Quem vê o relatório</h2>
        <p className="text-xs text-muted-foreground">Você e os administradores sempre veem. Quem você adicionar entra com a conta do portal e abre este mesmo endereço.</p>
        <ViewersField emails={survey.reportViewers.map((v) => v.email).filter((e): e is string => !!e)} onChange={saveViewers} />
      </section>}

      <ReportView report={report} questions={survey.questions} />
    </main>
  );
}
