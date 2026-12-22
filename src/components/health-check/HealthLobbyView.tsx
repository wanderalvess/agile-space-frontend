'use client';

import React, { useMemo, useState } from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Activity, EyeOff, LineChart as LineChartIcon, Radar as RadarIcon, Target, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { DataTable, DataToolbar, LoadingSkeleton, type DataColumn } from '@/components/page';
import {
  AsideCard,
  EntryGuideModal,
  FilterPills,
  FirstTimeState,
  ListErrorState,
  LIST_TABLE_CLASS,
  LOCAL_TAB_FOOTER,
  NoSquadState,
  QuietEmpty,
  RitualBand,
  RitualEntry,
  RitualListCard,
  RoomActionsCell,
  RoomNameCell,
  type GuideItem,
} from '@/components/rituals/RitualEntry';
import { ConfirmDialog, ModalButton, StatusChip } from '@/components/room-kit';
import { shortCreated } from '@/lib/brainstorming-lobby';
import { HEALTH_LOBBY_FILTERS, HEALTH_STATUS_LABELS, evolutionDelta, evolutionPoints, filterHealthRows, formatDelta, summaryOfBoard, type HealthLobbyFilter, type HealthRow } from '@/lib/health-check-lobby';
import { formatScore, scaleLabel } from '@/lib/health-check-rules';
import { IDENTIFICATION_LABEL, parseServerDate } from '@/lib/survey-form';
import type { SurveyView } from '@/lib/surveys-api';

export type HealthHubState = 'loading' | 'ready' | 'error' | 'no-squad';

export interface HealthLobbyViewProps {
  rows: HealthRow[];
  state: HealthHubState;
  onRetry: () => void;
  onNew: () => void;
  isCreating: boolean;
  onJoin: (id: string) => void;
  onOpen: (id: string) => void;
  /** Quem está logado: só o criador vê "Apagar". */
  currentUserId?: string;
  /** Apaga o radar (só o criador); deve lançar erro se falhar. */
  onDelete: (id: string) => Promise<void>;
  /** Pesquisas livres que você criou (null enquanto carrega). */
  freeSurveys?: SurveyView[] | null;
  freeFailed?: boolean;
  onOpenFree?: (id: string) => void;
  /** Abre o diálogo de nova pesquisa já em "Pesquisa livre". */
  onNewFree?: () => void;
  /** Janelas (nova pesquisa) montadas pela página, dentro do mesmo esqueleto. */
  children?: React.ReactNode;
}

type ListTab = 'squad' | 'free' | 'local';
type FreeFilter = 'all' | 'open' | 'closed';

const HOW: GuideItem[] = [
  { icon: EyeOff, title: 'Respostas sinceras', text: 'Ninguém sabe quem votou: cada pessoa vê só as próprias respostas até o facilitador encerrar, e no resultado votos e comentários saem sem nome.' },
  { icon: Activity, title: 'O que é avaliado', text: 'Oito dimensões do modelo clássico (apoio, trabalho em equipe, qualidade do código, valor, velocidade, moral, processos e missão) ou as que a squad escrever.' },
  { icon: RadarIcon, title: 'Como ler o gráfico radar', text: 'Cada ponta é uma dimensão. Quanto mais para dentro, mais a squad está perdendo energia ali: comece pelos pontos mais fundos.' },
  { icon: LineChartIcon, title: 'Compare ao longo do tempo', text: 'A direção do movimento importa mais que a nota de hoje. A Evolução do clima compara os radares encerrados da squad.' },
];

const TIPS: GuideItem[] = [
  { icon: Activity, title: 'Respostas sinceras', text: 'O radar só serve se as respostas forem honestas. Garanta que o time se sinta seguro para dizer a realidade.' },
  { icon: TrendingUp, title: 'Olhe a tendência', text: 'Compare com as pesquisas anteriores: a direção do movimento vale mais que o valor de hoje.' },
  { icon: Target, title: 'Plano de melhoria', text: 'Pegue as dimensões em atenção e combine uma ação simples para a próxima sprint.' },
];

function ago(iso: string | null | undefined): string {
  if (!iso) return 'Recentemente';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Recentemente' : formatDistanceToNow(d, { addSuffix: true, locale: ptBR });
}

function statusTone(status: HealthRow['status']) {
  return status === 'finished' ? ('success' as const) : status === 'collecting' ? ('brand' as const) : ('neutral' as const);
}

/** Evolução do clima: nota de 0 a 10 dos radares encerrados da squad. */
function EvolutionCard({ rows }: { rows: HealthRow[] }) {
  const boards = useMemo(() => rows.flatMap((r) => (r.board ? [r.board] : [])), [rows]);
  const points = useMemo(() => evolutionPoints(boards), [boards]);
  const delta = evolutionDelta(points);
  const data = points.map((p) => ({ id: p.id, name: format(new Date(p.createdAt), 'dd/MM'), title: p.title, score: Number(p.score.toFixed(1)) }));
  return (
    <AsideCard title="Evolução do clima" hint="nota de 0 a 10">
      {points.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[32px] font-bold leading-none tabular-nums">{formatScore(points[points.length - 1].score)}</span>
          {delta !== null && (
            <StatusChip tone={delta > 0.05 ? 'success' : delta < -0.05 ? 'danger' : 'neutral'}>
              {delta < -0.05 ? <TrendingDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> : <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              {formatDelta(delta)} sobre o anterior
            </StatusChip>
          )}
        </div>
      )}
      {points.length < 2 ? (
        <p className="m-0 rounded-xl border border-dashed border-border px-5 py-9 text-center text-sm text-muted-foreground">
          {points.length === 0
            ? 'A evolução aparece depois do primeiro radar encerrado.'
            : `A primeira nota é ${formatScore(points[0].score)}. A evolução aparece depois do segundo radar encerrado.`}
        </p>
      ) : (
        <>
          <div className="w-full [--health-accent:hsl(var(--primary))] [.theme-totvs:not(.dark)_&]:[--health-accent:hsl(var(--foreground))]" style={{ height: 160 }} role="img" aria-label={`Nota de clima dos ${points.length} últimos radares: ${points.map((p) => formatScore(p.score)).join(', ')}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis domain={[0, 10]} ticks={[0, 5, 10]} tickLine={false} axisLine={false} width={34} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                <Line type="monotone" dataKey="score" stroke="var(--health-accent)" strokeWidth={2} dot={{ r: 4, fill: 'hsl(var(--card))', stroke: 'var(--health-accent)', strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ul className="sr-only">
            {points.map((p) => <li key={p.id}>{p.title}: {formatScore(p.score)} de 10</li>)}
          </ul>
        </>
      )}
      <p className="m-0 text-xs text-muted-foreground">
        Nota de clima (0 a 10) dos radares encerrados da squad. Radares com perguntas diferentes entram na nota geral; a comparação por dimensão só vale entre os que têm a mesma pergunta.
      </p>
    </AsideCard>
  );
}

/** Uma linha de apoio para a faixa: quantos responderam, ou a nota com fortes e atenção. */
function bandDetail(row: HealthRow): React.ReactNode {
  if (row.status === 'collecting') {
    const answers = row.answers === null ? '' : row.participants ? `${row.answers} de ${row.participants} já responderam` : `Respostas até agora: ${row.answers}`;
    return [answers, 'resultado oculto até o facilitador encerrar'].filter(Boolean).join(' · ');
  }
  const summary = row.board ? summaryOfBoard(row.board) : null;
  if (!summary || summary.climate === null) return `criada ${ago(row.createdAt)}`;
  const names = (list: { title: string }[]) => list.slice(0, 2).map((s) => s.title).join(', ');
  return (
    <>
      <strong className="text-foreground" aria-label={`Nota de clima ${formatScore(summary.climate)} de 10`}>Nota {formatScore(summary.climate)} de 10</strong>
      {summary.strong.length > 0 && <span>· <span className="font-semibold text-emerald-700 dark:text-emerald-300">Fortes:</span> {names(summary.strong)}</span>}
      {summary.attention.length > 0 && <span>· <span className="font-semibold text-red-700 dark:text-red-300">Atenção:</span> {names(summary.attention)}</span>}
      {row.finishedAt && <span>· encerrada {ago(row.finishedAt)}</span>}
    </>
  );
}

const actionOf = (r: HealthRow) => (r.status === 'finished' ? 'Ver resultado' : r.status === 'collecting' ? 'Responder' : 'Abrir');

/**
 * Entrada do Radar de clima: a última pesquisa (coletando ou com a nota), as da squad, as pesquisas livres, as
 * abertas neste navegador e a evolução do clima. A página só busca os dados e liga os callbacks.
 */
export function HealthLobbyView({ rows, state, onRetry, onNew, isCreating, onJoin, onOpen, currentUserId, onDelete, freeSurveys, freeFailed, onOpenFree, onNewFree, children }: HealthLobbyViewProps) {
  const [tab, setTab] = useState<ListTab>('squad');
  const [filter, setFilter] = useState<HealthLobbyFilter>('all');
  const [freeFilter, setFreeFilter] = useState<FreeFilter>('all');
  const [query, setQuery] = useState('');
  const [guideOpen, setGuideOpen] = useState(false);
  const [toDelete, setToDelete] = useState<HealthRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const squadRows = useMemo(() => rows.filter((r) => r.board), [rows]);
  const localRows = useMemo(() => rows.filter((r) => !r.board), [rows]);
  const last = squadRows[0] ?? null;
  const base = tab === 'local' ? localRows : squadRows;
  const visible = useMemo(() => filterHealthRows(base, tab === 'local' ? 'all' : filter, query), [base, tab, filter, query]);
  const free = freeSurveys ?? [];
  const freeIn = (f: FreeFilter) => free.filter((s) => f === 'all' || (f === 'open') === (s.status === 'open'));
  const needle = query.trim().toLowerCase();
  const visibleFree = freeIn(freeFilter).filter((s) => !needle || s.title.toLowerCase().includes(needle));

  const columns: DataColumn<HealthRow>[] = [
    {
      id: 'title',
      header: 'Nome',
      primary: true,
      width: 'minmax(0,2fr)',
      cell: (r) => (
        <RoomNameCell
          href={`/health-check/${encodeURIComponent(r.id)}`}
          title={r.title}
          sub={[r.scale ? scaleLabel(r.scale) : '', r.dimensionCount ? `${r.dimensionCount} ${r.dimensionCount === 1 ? 'dimensão' : 'dimensões'}` : ''].filter(Boolean).join(' · ') || 'Aberta neste navegador'}
          onOpen={() => onOpen(r.id)}
        />
      ),
    },
    { id: 'status', header: 'Situação', width: '150px', cell: (r) => (r.status ? <StatusChip tone={statusTone(r.status)} className="self-start">{HEALTH_STATUS_LABELS[r.status]}</StatusChip> : <span className="text-sm text-muted-foreground">—</span>) },
    { id: 'answers', header: 'Respostas', width: '80px', cell: (r) => <span className="text-sm tabular-nums">{r.answers === null ? '—' : r.participants ? `${r.answers} de ${r.participants}` : r.answers}</span> },
    { id: 'score', header: 'Nota', width: '50px', cell: (r) => <span className="text-sm font-semibold tabular-nums">{formatScore(r.score)}</span> },
    { id: 'created', header: 'Criada', width: '90px', cell: (r) => <span className="text-sm text-muted-foreground">{shortCreated(r.createdAt) || '—'}</span> },
    {
      id: 'actions',
      header: 'Ações',
      width: '160px',
      align: 'end',
      cell: (r) => (
        <RoomActionsCell
          label={actionOf(r)}
          title={r.title}
          onOpen={() => onOpen(r.id)}
          deleteLabel={`Apagar a pesquisa ${r.title}`}
          onDelete={currentUserId && r.board?.creatorId === currentUserId ? () => { setDeleteFailed(false); setToDelete(r); } : undefined}
        />
      ),
    },
  ];

  const freeColumns: DataColumn<SurveyView>[] = [
    {
      id: 'title',
      header: 'Nome',
      primary: true,
      width: 'minmax(0,2fr)',
      cell: (s) => (
        <RoomNameCell
          href={`/health-check/livre/${encodeURIComponent(s.id)}`}
          title={s.title}
          sub={s.subjectName ? `${s.subjectName}${s.subjectOwner ? ` · por ${s.subjectOwner}` : ''}` : `${s.questions.length} ${s.questions.length === 1 ? 'pergunta' : 'perguntas'}`}
          onOpen={() => onOpenFree?.(s.id)}
        />
      ),
    },
    { id: 'mode', header: 'Modo', width: '140px', cell: (s) => <StatusChip tone="neutral" className="self-start">{IDENTIFICATION_LABEL[s.identification]}</StatusChip> },
    { id: 'status', header: 'Situação', width: '100px', cell: (s) => <StatusChip tone={s.status === 'open' ? 'brand' : 'neutral'} className="self-start">{s.status === 'open' ? 'Aberta' : 'Encerrada'}</StatusChip> },
    { id: 'answers', header: 'Respostas', width: '80px', cell: (s) => <span className="text-sm tabular-nums">{s.responseCount}</span> },
    { id: 'created', header: 'Criada', width: '90px', cell: (s) => <span className="text-sm text-muted-foreground">{shortCreated(parseServerDate(s.createdAt)?.toISOString() ?? '') || '—'}</span> },
    { id: 'actions', header: 'Ações', width: '130px', align: 'end', cell: (s) => <RoomActionsCell label="Ver relatório" title={s.title} onOpen={() => onOpenFree?.(s.id)} /> },
  ];

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteFailed(false);
    try {
      await onDelete(toDelete.id);
      setToDelete(null);
    } catch {
      setDeleteFailed(true);
    } finally {
      setDeleting(false);
    }
  };

  const freeBody = freeFailed ? (
    <p role="alert" className="m-0 border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">Não foi possível carregar as pesquisas livres.</p>
  ) : !freeSurveys ? (
    <LoadingSkeleton variant="table" rows={3} label="Carregando as pesquisas livres" className="px-5 pb-5 pt-4" />
  ) : free.length === 0 ? (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-10 text-center">
      <p className="m-0 max-w-md text-sm text-muted-foreground">Pergunte o que acharam de uma ferramenta ou entrega, com as suas perguntas, e mostre o resultado ao gestor.</p>
      {onNewFree && <ModalButton onClick={onNewFree}>Nova pesquisa livre</ModalButton>}
    </div>
  ) : (
    <DataTable ariaLabel="Pesquisas livres" columns={freeColumns} rows={visibleFree} getRowId={(s) => s.id} stackBelow="md" stickyHeader={false} className={LIST_TABLE_CLASS} empty={<QuietEmpty>Nenhuma pesquisa com esse filtro.</QuietEmpty>} />
  );

  const body = tab === 'free' ? freeBody : tab === 'squad' && state === 'no-squad' ? (
    <NoSquadState what="as pesquisas" />
  ) : tab === 'squad' && state === 'loading' ? (
    <LoadingSkeleton variant="table" rows={4} label="Carregando as pesquisas" className="px-5 pb-5 pt-4" />
  ) : tab === 'squad' && state === 'error' ? (
    <ListErrorState what="as pesquisas" onRetry={onRetry} />
  ) : base.length === 0 ? (
    tab === 'squad' ? (
      <FirstTimeState ritual="health" title="Nenhuma pesquisa ainda" description="A primeira pesquisa da squad aparece aqui, com as respostas e a nota de clima depois de encerrada." createLabel="Nova pesquisa" onCreate={onNew} isCreating={isCreating} onGuide={() => setGuideOpen(true)} />
    ) : (
      <QuietEmpty>Nenhuma pesquisa aberta aqui fora da lista da squad.</QuietEmpty>
    )
  ) : (
    <DataTable ariaLabel="Pesquisas da squad" columns={columns} rows={visible} getRowId={(r) => r.id} stackBelow="md" stickyHeader={false} className={LIST_TABLE_CLASS} empty={<QuietEmpty>Nenhuma pesquisa com esse filtro.</QuietEmpty>} />
  );

  const showBar = tab === 'free' ? free.length > 0 && !freeFailed : base.length > 0 && (tab === 'local' || state === 'ready');
  const collecting = last?.status === 'collecting';

  return (
    <RitualEntry
      ritual="health"
      phrase="Pesquisa anônima da squad, ou livre sobre uma ferramenta ou entrega."
      createLabel="Nova pesquisa"
      onCreate={onNew}
      isCreating={isCreating}
      onGuide={() => setGuideOpen(true)}
      onJoin={onJoin}
      hideSquadControl={state === 'no-squad'}
      band={
        <RitualBand
          loading={state === 'loading'}
          data={state === 'ready' && last ? {
            label: collecting ? 'Coletando respostas' : 'Última pesquisa',
            live: collecting,
            title: last.title,
            detail: bandDetail(last),
            action: { label: actionOf(last), onClick: () => onOpen(last.id) },
          } : null}
        />
      }
      list={
        <RitualListCard<ListTab>
          label="Lista de pesquisas"
          tabs={[
            { id: 'squad', label: 'Da squad' },
            ...(onOpenFree ? [{ id: 'free' as const, label: 'Pesquisas livres', count: free.length }] : []),
            { id: 'local', label: 'Abertas neste navegador', count: localRows.length },
          ]}
          tab={tab}
          onTab={(id) => { setTab(id); setFilter('all'); setFreeFilter('all'); setQuery(''); }}
          toolbar={showBar && (
            <DataToolbar
              search={{ value: query, onChange: setQuery, placeholder: 'Buscar por nome', ariaLabel: 'Buscar pesquisa por nome' }}
              filters={tab === 'free' ? (
                <FilterPills
                  filters={[
                    { id: 'all', label: 'Todas', count: free.length },
                    { id: 'open', label: 'Abertas', count: freeIn('open').length },
                    { id: 'closed', label: 'Encerradas', count: freeIn('closed').length },
                  ]}
                  value={freeFilter}
                  onChange={setFreeFilter}
                />
              ) : tab === 'squad' ? (
                <FilterPills filters={HEALTH_LOBBY_FILTERS.map((f) => ({ ...f, count: filterHealthRows(squadRows, f.id, '').length }))} value={filter} onChange={setFilter} />
              ) : undefined}
              actions={tab === 'free' && onNewFree ? <ModalButton onClick={onNewFree}>Nova pesquisa livre</ModalButton> : undefined}
            />
          )}
          footer={tab === 'free' ? 'As pesquisas livres que você criou.' : tab === 'local' ? LOCAL_TAB_FOOTER : showBar ? `${visible.length} de ${base.length} na lista. Apagar aparece só para quem criou.` : undefined}
        >
          {body}
        </RitualListCard>
      }
      aside={state === 'ready' && <EvolutionCard rows={rows} />}
    >
      <EntryGuideModal open={guideOpen} onOpenChange={setGuideOpen} ritual="health" how={HOW} tips={TIPS} />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => { if (!o) { setToDelete(null); setDeleteFailed(false); } }}
        tone="danger"
        icon={Trash2}
        title="Apagar a pesquisa?"
        description={toDelete ? `"${toDelete.title}" será apagada com todas as respostas e comentários. Quem estiver na sala é avisado. Não dá para desfazer.` : undefined}
        confirmLabel="Apagar pesquisa"
        loading={deleting}
        loadingLabel="Apagando…"
        keepOpenOnConfirm
        onConfirm={() => void confirmDelete()}
      >
        {deleteFailed && (
          <p role="alert" className="m-0 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[13px] text-red-700 dark:text-red-300">
            Não foi possível apagar agora. Só quem criou a pesquisa pode apagar; confira a conexão e tente de novo.
          </p>
        )}
      </ConfirmDialog>
      {children}
    </RitualEntry>
  );
}
