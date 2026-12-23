'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Check, Copy, Download, Link2, Lock, Printer, Trash2, UsersRound } from 'lucide-react';
import { ErrorState, LoadingSkeleton, PAGE_CARD, PageHeader, PageShell } from '@/components/page';
import { ConfirmDialog, FIELD, IconTile, ModalButton, StatusChip } from '@/components/room-kit';
import { ViewersField } from '@/components/health-check/FreeSurveyFields';
import { ReportView } from '@/components/surveys/ReportView';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CeremonyApiError, errorMessage } from '@/lib/ceremony-api';
import { IDENTIFICATION_HELP, IDENTIFICATION_LABEL, SUBJECT_LABEL, inputFromView, parseServerDate, reportToCsv, surveyLink } from '@/lib/survey-form';
import { surveysApi, type SurveyReport, type SurveyView } from '@/lib/surveys-api';
import { cn } from '@/lib/utils';

const CARD = `${PAGE_CARD} p-5 sm:p-6`;
const CRUMBS = [{ label: 'Home', href: '/' }, { label: 'Radar de clima', href: '/health-check' }];

/** Pesquisa livre do Radar de clima: link para responder, quem vê o relatório e o resultado agregado. */
export default function FreeSurveyPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id as string;
  const router = useRouter();
  const { toast } = useToast();
  const { session } = useAuth();
  const [survey, setSurvey] = useState<SurveyView | null>(null);
  const [report, setReport] = useState<SurveyReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied' | 'failed'>('loading');
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<'close' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);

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

  const link = surveyLink(typeof window === 'undefined' ? '' : window.location.origin, id);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: 'destructive', title: 'Não foi possível copiar', description: 'Copie o link do campo.' });
    }
  };

  const doConfirm = async () => {
    setBusy(true);
    try {
      if (confirm === 'close') {
        await surveysApi.close(id);
        toast({ title: 'Pesquisa encerrada' });
        await load();
      } else if (confirm === 'delete') {
        await surveysApi.remove(id);
        toast({ title: 'Pesquisa apagada' });
        router.push('/health-check');
      }
      setConfirm(null);
    } catch (e) {
      toast({ variant: 'destructive', title: confirm === 'close' ? 'Não foi possível encerrar' : 'Não foi possível apagar', description: errorMessage(e, 'Tente de novo.') });
    } finally {
      setBusy(false);
    }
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

  if (state !== 'ready' || !survey || !report) {
    return (
      <PageShell documentTitle="Pesquisa livre">
        <PageHeader title="Pesquisa livre" module="health" breadcrumb={[...CRUMBS, { label: 'Pesquisa livre' }]} />
        {state === 'loading' ? (
          <LoadingSkeleton />
        ) : state === 'denied' ? (
          <ErrorState title="Sem acesso a esta pesquisa" description="Ela não existe ou você não foi autorizado a ver o relatório. Peça a quem criou para incluir o seu e-mail." />
        ) : (
          <ErrorState title="Não foi possível carregar a pesquisa" description="Confira a conexão e tente de novo." onRetry={() => { setState('loading'); void load(); }} />
        )}
      </PageShell>
    );
  }

  const canManage = !!session && (session.id === survey.creatorId || session.role === 'ADMIN');
  const open = survey.status === 'open';
  const subject = survey.subjectName ? `${SUBJECT_LABEL[survey.subjectKind]}: ${survey.subjectName}${survey.subjectOwner ? `, criada por ${survey.subjectOwner}` : ''}` : null;

  return (
    <PageShell documentTitle={survey.title}>
      <PageHeader
        title={survey.title}
        module="health"
        breadcrumb={[...CRUMBS, { label: survey.title }]}
        subtitle={subject ?? survey.intro ?? undefined}
        badges={
          <>
            <StatusChip tone={open ? 'brand' : 'success'}>{open ? 'Coletando' : 'Encerrada'}</StatusChip>
            <StatusChip tone="neutral">{IDENTIFICATION_LABEL[survey.identification]}</StatusChip>
            {survey.closesAt && open && <StatusChip tone="neutral">Fecha em {parseServerDate(survey.closesAt)?.toLocaleDateString('pt-BR')}</StatusChip>}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            {!report.hidden && <ModalButton className="gap-1.5" onClick={downloadCsv}><Download className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> CSV</ModalButton>}
            {!report.hidden && <ModalButton className="gap-1.5" onClick={() => window.print()}><Printer className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> PDF</ModalButton>}
            {canManage && open && <ModalButton variant="primary" className="gap-1.5" onClick={() => setConfirm('close')}><Lock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Encerrar</ModalButton>}
            {canManage && <ModalButton variant="ghost" className="gap-1.5 hover:text-red-700 dark:hover:text-red-300" onClick={() => setConfirm('delete')}><Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Apagar</ModalButton>}
          </div>
        }
      />

      {(open || canManage) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 print:hidden">
          {open && (
            <section aria-label="Link para responder" className={cn(CARD, 'flex flex-col gap-4', canManage ? 'lg:col-span-7' : 'lg:col-span-12')}>
              <div className="flex items-center gap-3">
                <IconTile icon={Link2} size="md" />
                <div className="flex min-w-0 flex-col">
                  <h2 className="m-0 text-base font-bold leading-tight">Link para responder</h2>
                  <span className="text-[13px] text-muted-foreground">{IDENTIFICATION_HELP[survey.identification]}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <label htmlFor="free-link" className="sr-only">Link para responder</label>
                <input id="free-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={cn(FIELD, 'h-11 min-w-0 flex-1 font-mono text-[13px]')} />
                <ModalButton variant="primary" className="h-11 gap-1.5" onClick={copy}>
                  {copied ? <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </ModalButton>
              </div>
            </section>
          )}
          {canManage && (
            <section aria-label="Quem vê o relatório" className={cn(CARD, 'flex flex-col gap-4', open ? 'lg:col-span-5' : 'lg:col-span-12')}>
              <div className="flex items-center gap-3">
                <IconTile icon={UsersRound} size="md" />
                <div className="flex min-w-0 flex-col">
                  <h2 className="m-0 text-base font-bold leading-tight">Quem vê o relatório</h2>
                  <span className="text-[13px] text-muted-foreground">Você e os administradores sempre veem.</span>
                </div>
              </div>
              <ViewersField emails={survey.reportViewers.map((v) => v.email).filter((e): e is string => !!e)} onChange={saveViewers} />
            </section>
          )}
        </div>
      )}

      <ReportView report={report} questions={survey.questions} />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        tone={confirm === 'delete' ? 'danger' : 'warn'}
        icon={confirm === 'delete' ? Trash2 : Lock}
        title={confirm === 'delete' ? 'Apagar a pesquisa?' : 'Encerrar a pesquisa?'}
        description={confirm === 'delete'
          ? `"${survey.title}" será apagada com todas as respostas. Não dá para desfazer.`
          : 'O link para de aceitar respostas. O relatório continua disponível.'}
        confirmLabel={confirm === 'delete' ? 'Apagar pesquisa' : 'Encerrar'}
        loading={busy}
        loadingLabel={confirm === 'delete' ? 'Apagando…' : 'Encerrando…'}
        keepOpenOnConfirm
        onConfirm={() => void doConfirm()}
      />
    </PageShell>
  );
}
