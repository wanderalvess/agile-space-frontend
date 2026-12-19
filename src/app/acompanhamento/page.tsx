'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { PageShell, PageHeader, KpiCard, KpiRow, EmptyState, ErrorState, LoadingSkeleton } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useDesignatedAccess } from '@/hooks/useDesignatedAccess';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { SquadHoursCard } from './SquadHoursCard';
import { dayLabel, formatHours, summarize } from './hours-model';
import { useAcompanhamento } from './useAcompanhamento';
import { useAvisos } from './useAvisos';
import { DesigneesSettings } from './DesigneesSettings';
import { useDesignees } from './useDesignees';

const PERIODS = [
  { dias: 5, label: 'Semana' },
  { dias: 10, label: '2 semanas' },
] as const;

/**
 * Acompanhamento: para quem lidera squads, as horas lançadas no Jira por pessoa e por dia útil, quem ficou com 0h e o
 * hábito de lançamento de cada pessoa. Horas lançadas mostram o hábito de lançar, não produtividade: a tela não ordena
 * nem compara pessoas.
 */
export default function AcompanhamentoPage() {
  const router = useRouter();
  const { switchProject } = useAuth();
  const { squadId: activeSquadId } = useActiveSquad();
  const { toast } = useToast();
  const { userProfile } = useUserContext();
  const isAdmin = userProfile?.role?.toLowerCase() === 'admin';
  const [dias, setDias] = useState<number>(5);
  // `undefined` = ainda não escolheu (abre na squad ativa); `null` = todas.
  const [scope, setScope] = useState<string | null | undefined>(undefined);
  const [opening, setOpening] = useState<string | null>(null);
  const { data, loading, refreshing, error, refresh } = useAcompanhamento(dias);
  const avisos = useAvisos();
  const designated = useDesignatedAccess();
  const designees = useDesignees();

  const squads = useMemo(() => data?.squads ?? [], [data]);
  const days = useMemo(() => data?.days ?? [], [data]);
  // Quem lidera a squad ativa abre nela ("esta squad"); "Todas que lidero" fica a um clique. Admin e quem só vê por liberação abrem em todas.
  const activeInList = squads.length > 1 ? squads.find((s) => s.squadId.toUpperCase() === (activeSquadId ?? '').toUpperCase() && avisos.byId[s.squadId])?.squadId ?? null : null;
  const effectiveScope = scope === undefined ? activeInList : scope && squads.some((s) => s.squadId === scope) ? scope : null;
  const shown = useMemo(() => (effectiveScope ? squads.filter((s) => s.squadId === effectiveScope) : squads), [squads, effectiveScope]);
  const summary = useMemo(() => summarize(days, shown), [days, shown]);

  const openSquad = useCallback(
    async (squadId: string) => {
      setOpening(squadId);
      try {
        if (!activeSquadId || activeSquadId.toUpperCase() !== squadId.toUpperCase()) await switchProject(squadId);
        router.push('/squad');
      } catch (err) {
        toast({
          variant: 'destructive',
          title: 'Não foi possível abrir a squad',
          description: err instanceof Error && err.message ? err.message : 'Tente novamente em instantes.',
        });
      } finally {
        setOpening(null);
      }
    },
    [router, activeSquadId, switchProject, toast],
  );

  // Vê a squad só porque a liderança liberou (não lidera e não é admin): a tela diz isso e esconde o que é da liderança.
  const viewerOf = (squadId: string) => {
    if (isAdmin || avisos.byId[squadId]) return undefined;
    const d = designated.find((x) => x.squadId === squadId);
    return d ? { grantedByName: d.grantedByName } : undefined;
  };

  // O texto muda para quem só vê por liberação (não lidera nenhuma das squads) e para quem mistura as duas coisas.
  const viewerCount = squads.filter((s) => viewerOf(s.squadId)).length;
  const base = 'Horas lançadas no Jira por pessoa e por dia útil';
  const subtitle = isAdmin
    ? `${base}, em todas as squads com projeto do Jira.`
    : squads.length > 0 && viewerCount === squads.length
      ? `${base}, nas squads que a liderança liberou para você.`
      : viewerCount > 0
        ? `${base}, nas squads em que você é liderança e nas que a liderança liberou para você.`
        : `${base}, nas squads em que você é liderança.`;

  const lastLabel = summary.lastDay ? dayLabel(summary.lastDay) : '';

  return (
    <PageShell documentTitle="Acompanhamento" header={{ squadControl: null }}>
      <PageHeader
        title="Acompanhamento das squads"
        module="acompanhamento"
        breadcrumb={[{ label: 'Home', href: '/' }, { label: 'Acompanhamento' }]}
        subtitle={subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Período" className="flex gap-1.5">
              {PERIODS.map((p) => (
                <Button
                  key={p.dias}
                  variant={dias === p.dias ? 'default' : 'outline'}
                  className="min-h-11"
                  aria-pressed={dias === p.dias}
                  onClick={() => setDias(p.dias)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <Button variant="outline" className="min-h-11" onClick={refresh} disabled={loading || refreshing}>
              <RefreshCw className={cn('mr-2 h-4 w-4', refreshing && 'animate-spin motion-reduce:animate-none')} strokeWidth={1.5} aria-hidden="true" />
              Atualizar
            </Button>
          </div>
        }
      />

      {loading && <LoadingSkeleton variant="page" rows={5} label="Buscando as horas no Jira…" />}

      {!loading && error && !data && <ErrorState title="Não foi possível carregar as horas" description={error} onRetry={refresh} />}

      {!loading && error && data && (
        <p role="alert" className="rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
          {error} Mostrando o que já estava na tela.
        </p>
      )}

      {!loading && data && squads.length === 0 && (
        <EmptyState
          title={isAdmin ? 'Nenhuma squad com projeto do Jira' : 'Nenhuma squad para acompanhar ainda'}
          description={isAdmin
            ? 'Como administrador você vê todas as squads que têm projeto do Jira configurado, e ainda não há nenhuma. Configure o projeto do Jira na squad para as horas aparecerem aqui.'
            : 'Aqui aparecem as squads que você lidera e que já têm projeto do Jira configurado. Se você lidera uma squad e ela não aparece, configure o projeto do Jira em Configurações › Jira. Se não aparece nenhuma, confira o seu papel na squad: a tela é para Agile Master, People Lead, Product Owner ou Tech Lead (vale o papel na squad, não o cargo do perfil). Quem pode ajustar o papel é o Agile Master, o People Lead ou um administrador, na aba Pessoas da squad.'}
          actions={
            <Link href="/squad" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
              Ver o painel da minha squad
            </Link>
          }
        />
      )}

      {!loading && data && squads.length > 0 && (
        <>
          {squads.length > 1 && (
            <div role="group" aria-label="Filtrar por squad" className="flex flex-wrap gap-2">
              <Button variant={effectiveScope === null ? 'default' : 'outline'} className="min-h-11 rounded-full" aria-pressed={effectiveScope === null} onClick={() => setScope(null)}>
                {isAdmin || viewerCount > 0 ? 'Todas' : 'Todas que lidero'} · {squads.length}
              </Button>
              {squads.map((s) => (
                <Button
                  key={s.squadId}
                  variant={effectiveScope === s.squadId ? 'default' : 'outline'}
                  className="min-h-11 rounded-full"
                  aria-pressed={effectiveScope === s.squadId}
                  onClick={() => setScope(s.squadId)}
                >
                  {s.name || s.squadId}
                </Button>
              ))}
            </div>
          )}

          <KpiRow>
            <KpiCard label={`Lançado em ${lastLabel}`} value={summary.people > 0 ? formatHours(summary.lastDayHours) : '—'} hint={`${summary.people} ${summary.people === 1 ? 'pessoa' : 'pessoas'} com dado lido`} />
            <KpiCard label={`Sem lançamento em ${lastLabel}`} value={summary.people > 0 ? String(summary.zeroLastDay) : '—'} hint={summary.people > 0 ? `de ${summary.people} ${summary.people === 1 ? 'pessoa' : 'pessoas'}` : undefined} tone="warn" />
            <KpiCard label="Média por pessoa por dia" value={summary.avgPerPersonDay === null ? '—' : formatHours(summary.avgPerPersonDay)} hint={`nos últimos ${days.length} dias úteis, do time todo`} />
            <KpiCard label="Sem lançar há 2 dias úteis ou mais" value={String(summary.longGap)} hint="o nome aparece na tabela da squad" tone="warn" />
          </KpiRow>

          {shown.map((s) => (
            <SquadHoursCard key={s.squadId} squad={s} days={days} opening={opening === s.squadId} onOpenSquad={openSquad} onRetry={refresh} viewerOf={viewerOf(s.squadId)} />
          ))}

          {shown.some((s) => designees.byId[s.squadId]) && (
            <section aria-labelledby="quem-mais-ve" className="flex flex-col gap-3">
              <div>
                <h2 id="quem-mais-ve" className="text-base font-bold text-foreground">Quem mais vê esta tela</h2>
                <p className="text-[13px] text-muted-foreground">
                  A liderança pode liberar o Acompanhamento a outras pessoas, só para ver. Quem não é do time aparece marcado como “fora da squad”.
                </p>
              </div>
              {shown.filter((s) => designees.byId[s.squadId]).map((s) => (
                <div key={s.squadId} className="rounded-xl border border-border">
                  <p className="px-5 pt-4 text-sm font-semibold text-foreground">{s.name || s.squadId}</p>
                  <DesigneesSettings squad={designees.byId[s.squadId]} state={designees} />
                </div>
              ))}
            </section>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">
            As horas vêm do Jira e mostram o hábito de lançar, não a produtividade de ninguém: 0 h pode ser férias, folga ou reunião.
            O dia de hoje entra amanhã. Sábado, domingo e feriados ficam fora da conta, e quem estiver fora do time cadastrado aparece só na linha de aviso de cada squad.
          </p>
        </>
      )}
    </PageShell>
  );
}
