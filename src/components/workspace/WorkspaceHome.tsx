'use client';

/**
 * Aba Início: o que precisa da pessoa hoje, o que está com ela na sprint, a semana de horas, captura rápida, o que está
 * acontecendo na squad e as notas fixadas. Cada bloco lê a sua fonte: uma que falha não derruba as outras.
 */

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Copy, History, LayoutGrid, Pin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { BRAND_TEXT, FOCUS_RING, IconTile, ModalButton, StatusChip } from '@/components/room-kit';
import { ErrorState } from '@/components/page';
import { PAGE_CARD } from '@/components/page/styles';
import type { ToolSession } from '@/hooks/home/types';
import { copyToClipboard } from '@/lib/copy-to-clipboard';
import { dailyAlerts, greeting, pendingAction, pendingChip } from '@/lib/meu-espaco';
import { hoursText } from '@/lib/meu-trabalho';
import { dailyText, dayLabel, longDayLabel } from '@/lib/meu-trabalho-visao';
import { fmtHoras } from '@/lib/metricas-pessoais';
import { moduleIcon } from '@/lib/modules-registry';
import { SESSION_CHIP_CLASSES } from '@/lib/session-status';
import type { UserProfile } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CapturaRapida } from './CapturaRapida';
import { HISTORY_MODULE, HISTORY_TYPE_LABELS, historyDate, historyRoomUrl, historyStatusChip } from './history-utils';
import { countByStatus, isArchivedCard } from './kanban-utils';
import { noteTone } from './note-colors';
import type { HistoryItem, KanbanCardData, StickyNote } from './types';
import { ready, type MeuDia } from './useMeuDia';
import type { WorkspaceLocation } from './workspace-nav';

interface WorkspaceHomeProps {
  tasks: KanbanCardData[];
  history: HistoryItem[] | null;
  notes: StickyNote[];
  userProfile: Pick<UserProfile, 'name'> | null;
  onNavigate: (loc: WorkspaceLocation) => void;
  onAddTask: () => void;
  onAddNote: () => void;
  /** Pendências, sprint e horas (useMeuDia). */
  dia?: MeuDia;
  live?: ToolSession[];
  /** Endereço do Jira para abrir uma issue. */
  jiraUrl?: string;
  onCaptureTask?: (text: string) => Promise<boolean>;
  onCaptureNote?: (text: string) => Promise<boolean>;
  /** Falha ao carregar o espaço: mostra o erro em vez de números zerados. */
  loadError?: boolean;
  onRetry?: () => void;
}

const H2 = 'text-base font-bold text-foreground';
const MUTED = 'text-[13px] text-muted-foreground';
const CHIP = 'inline-flex min-h-[22px] shrink-0 items-center rounded-full border px-2.5 text-xs font-semibold';
const TONES = {
  danger: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  neutral: 'border-border bg-muted/50 text-muted-foreground',
};
const ROW_ACTION = cn('inline-flex h-9 shrink-0 items-center rounded-[10px] border border-border px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-accent max-sm:h-11', FOCUS_RING);

function SectionLink({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1 text-[13px] font-semibold hover:underline max-sm:min-h-11', BRAND_TEXT, FOCUS_RING)}>
      {children}
    </button>
  );
}

function RowLink({ href, children, label }: { href: string; children: React.ReactNode; label: string }) {
  return href.startsWith('/')
    ? <Link href={href} className={ROW_ACTION} aria-label={label}>{children}</Link>
    : <a href={href} target="_blank" rel="noopener noreferrer" className={ROW_ACTION} aria-label={`${label} (abre em nova aba)`}>{children}</a>;
}

export function WorkspaceHome({
  tasks, history, notes, userProfile, onNavigate, onAddTask, onAddNote, dia, live = [], jiraUrl, onCaptureTask, onCaptureNote, loadError, onRetry,
}: WorkspaceHomeProps) {
  const recent = useMemo(() => (history || []).slice(0, 3), [history]);
  const pinned = useMemo(() => notes.filter((n) => n.isPinned && !n.archived).slice(0, 3), [notes]);
  const counts = useMemo(() => countByStatus(tasks.filter((t) => !isArchivedCard(t))), [tasks]);
  const firstName = userProfile?.name?.split(' ')[0] || 'Agilista';

  if (loadError) {
    return <ErrorState title="Não foi possível carregar o seu espaço" description="Verifique a conexão e tente de novo." onRetry={onRetry} />;
  }

  const day = ready(dia?.day);
  const work = ready(dia?.work);
  const sprint = ready(dia?.sprint ?? undefined);

  async function copyDaily() {
    if (!work || !dia) return;
    if (await copyToClipboard(dailyText(work.itens, dia.today, dailyAlerts(day)))) toast.success('Resumo da daily copiado.');
    else toast.error('Não foi possível copiar. Use o Resumo pronto em Meu trabalho.');
  }

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <section aria-label="Resumo do dia" className={cn(PAGE_CARD, 'flex flex-col gap-4 p-6')}>
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 className="text-[28px] font-bold leading-tight tracking-tight text-foreground" suppressHydrationWarning>{greeting(new Date().getHours())}, {firstName}</h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {sprint?.leitura || 'Aqui fica o que é seu no Portal: o que precisa de você, as suas horas, tarefas e notas.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {work && work.itens.length > 0 && (
              <ModalButton variant="primary" onClick={() => void copyDaily()}>
                <Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Copiar resumo da daily
              </ModalButton>
            )}
            <ModalButton onClick={onAddTask}>
              <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Nova tarefa
            </ModalButton>
            <ModalButton variant="ghost" onClick={onAddNote}>
              <Pin className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Nova nota
            </ModalButton>
          </div>
        </section>

        {dia && <PrecisaDeVoce dia={dia} onNavigate={onNavigate} />}
        {dia?.sprint && <ComigoNaSprint dia={dia} jiraUrl={jiraUrl} />}

        <section aria-label="Meu Kanban" className={cn(PAGE_CARD, 'flex flex-wrap items-center justify-between gap-3 px-5 py-4')}>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className={H2}>Meu Kanban</h2>
            <p className={MUTED}>
              {tasks.length === 0 ? 'Nenhuma tarefa ainda.' : `${counts.todo} a fazer · ${counts.doing} em andamento · ${counts.done} ${counts.done === 1 ? 'concluída' : 'concluídas'} nesta semana`}
            </p>
          </div>
          <ModalButton onClick={() => onNavigate({ aba: 'kanban' })}>
            <LayoutGrid className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Ir para o Kanban
          </ModalButton>
        </section>

        <section aria-label="Atividade recente" className={cn(PAGE_CARD, 'flex flex-col gap-1 p-5')}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className={H2}>Atividade recente</h2>
            <SectionLink onClick={() => onNavigate({ aba: 'historico' })}>Ver todas <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /></SectionLink>
          </div>
          {recent.map((h) => {
            const chip = historyStatusChip(h);
            return (
              <Link
                key={`${h.type}-${h.id}`}
                href={h.link ?? historyRoomUrl(h.type, h.roomId || h.id)}
                className={cn('flex items-center gap-3 rounded-lg border-t border-border py-2.5 transition-colors first-of-type:border-t-0 hover:bg-accent/60', FOCUS_RING)}
              >
                <IconTile icon={moduleIcon(HISTORY_MODULE[h.type])} size="sm" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-foreground">{h.title || 'Cerimônia sem título'}</span>
                  <span className="text-xs text-muted-foreground" suppressHydrationWarning>{HISTORY_TYPE_LABELS[h.type]} · {historyDate(h.createdAt)}</span>
                </span>
                <span className={cn(CHIP, SESSION_CHIP_CLASSES[chip.tone], chip.tone === 'live' && '[.theme-totvs:not(.dark)_&]:text-foreground')}>{chip.label}</span>
              </Link>
            );
          })}
          {recent.length === 0 && (
            <p className="flex items-center gap-2 py-3 text-[13px] text-muted-foreground">
              <History className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Nenhuma sessão registrada recentemente
            </p>
          )}
        </section>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {dia && <MinhaSemana dia={dia} onNavigate={onNavigate} />}
        {onCaptureTask && onCaptureNote && <CapturaRapida onTask={onCaptureTask} onNote={onCaptureNote} />}

        {live.length > 0 && (
          <section aria-label="Agora na squad" className={cn(PAGE_CARD, 'flex flex-col gap-1 p-5')}>
            <h2 className={H2}>Agora na squad</h2>
            {live.slice(0, 4).map((s) => (
              <div key={`${s.tool}-${s.id}`} className="flex items-center gap-3 border-t border-border py-2.5 first-of-type:border-t-0">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-foreground">{s.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {s.squadName} · {s.status === 'live' ? 'ao vivo' : s.status === 'async' ? 'aberta para responder' : 'esperando começar'}
                  </span>
                </span>
                <Link href={s.href} className={ROW_ACTION} aria-label={`Entrar em ${s.title}`}>Entrar</Link>
              </div>
            ))}
          </section>
        )}

        <section aria-label="Notas fixadas" className={cn(PAGE_CARD, 'flex flex-col gap-3 p-5')}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className={H2}>Notas fixadas</h2>
            <SectionLink onClick={() => onNavigate({ aba: 'notas' })}>Ver todas ({notes.filter((n) => !n.archived).length})</SectionLink>
          </div>
          {pinned.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onNavigate({ aba: 'notas' })}
              className={cn('flex flex-col gap-1 rounded-xl border p-3.5 text-left', FOCUS_RING, noteTone(n.color).surface)}
            >
              {n.title && <span className="text-sm font-semibold">{n.title}</span>}
              <span className="line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed">{n.content || 'Nota sem conteúdo...'}</span>
            </button>
          ))}
          {pinned.length === 0 && <p className={MUTED}>Fixe uma nota para ela aparecer aqui.</p>}
        </section>
      </div>
    </div>
  );
}

function PrecisaDeVoce({ dia, onNavigate }: { dia: MeuDia; onNavigate: (loc: WorkspaceLocation) => void }) {
  const day = ready(dia.day);
  const loading = dia.day === undefined;
  const items = day?.pendencias ?? [];
  const empty = dia.emptyDays;
  const total = (day?.total ?? 0) + (empty.length > 0 ? 1 : 0);
  return (
    <section aria-label="Precisa de você" aria-busy={loading} className={cn(PAGE_CARD, 'flex flex-col gap-1 p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={H2}>Precisa de você</h2>
        {total > 0 && <span className={MUTED}>{total} {total === 1 ? 'item' : 'itens'}</span>}
      </div>
      {empty.length > 0 && (
        <Pending
          title={empty.length === 1 ? `Sem horas em ${longDayLabel(empty[0].id).toLowerCase()}` : `${empty.length} dias úteis sem horas`}
          detail={empty.length === 1 ? 'Lance no Jira ou registre fora dele' : empty.map((b) => dayLabel(b.id)).join(' · ')}
          chip={{ label: 'Horas', tone: 'danger' }}
          action={<button type="button" className={ROW_ACTION} onClick={() => onNavigate({ aba: 'trabalho' })}>Registrar horas</button>}
        />
      )}
      {items.map((p, i) => (
        <Pending
          key={`${p.tipo}-${p.origemId ?? ''}-${i}`}
          title={p.titulo}
          detail={p.detalhe}
          chip={pendingChip(p)}
          action={p.link ? <RowLink href={p.link} label={`${pendingAction(p)}: ${p.titulo}`}>{pendingAction(p)}</RowLink> : null}
        />
      ))}
      {dia.day instanceof Error && <p role="alert" className="py-2 text-[13px] text-destructive">{dia.day.message}</p>}
      {loading && <p className={cn(MUTED, 'py-2')}>Vendo o que precisa de você…</p>}
      {day && total === 0 && (
        <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" strokeWidth={1.5} aria-hidden="true" /> Nada esperando por você agora.
        </p>
      )}
      {day && day.total > items.length && <p className={cn(MUTED, 'pt-2')}>Mostrando os {items.length} mais urgentes de {day.total}.</p>}
    </section>
  );
}

function Pending({ title, detail, chip, action }: { title: string; detail: string | null; chip: { label: string; tone: keyof typeof TONES } | null; action: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-3 first-of-type:border-t-0">
      <div className="flex min-w-[12rem] flex-1 flex-col gap-0.5">
        <span className="break-words text-sm font-semibold text-foreground">{title}</span>
        {detail && <span className="break-words text-[13px] text-muted-foreground">{detail}</span>}
      </div>
      {chip && <span className={cn(CHIP, TONES[chip.tone])}>{chip.label}</span>}
      {action}
    </div>
  );
}

function ComigoNaSprint({ dia, jiraUrl }: { dia: MeuDia; jiraUrl?: string }) {
  const s = ready(dia.sprint ?? undefined);
  if (!s) {
    return dia.sprint instanceof Error ? (
      <section aria-label="Comigo na sprint" className={cn(PAGE_CARD, 'flex flex-col gap-1 p-5')}>
        <h2 className={H2}>Comigo na sprint</h2>
        <p role="alert" className={MUTED}>{dia.sprint.message}</p>
      </section>
    ) : null;
  }
  const open = s.itens.filter((i) => i.categoria !== 'done');
  return (
    <section aria-label="Comigo na sprint" className={cn(PAGE_CARD, 'flex flex-col gap-1 p-5')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className={H2}>Comigo na sprint</h2>
        <span className={MUTED}>
          {[s.sprintNome, s.concluidos ? `${s.concluidos} ${s.concluidos === 1 ? 'concluído' : 'concluídos'}` : null, s.temHoras && s.horasRestantes !== null ? `faltam ${fmtHoras(s.horasRestantes)}` : null].filter(Boolean).join(' · ')}
        </span>
      </div>
      {open.slice(0, 8).map((i) => (
        <div key={i.chave} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border py-2.5 first-of-type:border-t-0">
          {jiraUrl
            ? <a href={`${jiraUrl}/browse/${i.chave}`} target="_blank" rel="noopener noreferrer" className={cn('rounded text-[13px] font-semibold tabular-nums underline-offset-2 hover:underline', BRAND_TEXT, FOCUS_RING)}>{i.chave}</a>
            : <span className="text-[13px] font-semibold tabular-nums text-foreground">{i.chave}</span>}
          <span className="min-w-[10rem] flex-1 break-words text-sm text-foreground">{i.titulo}</span>
          {i.foraDoNormal[0] && <span className={cn(CHIP, TONES.warn)}>{i.foraDoNormal[0]}</span>}
          {i.status && <StatusChip tone="neutral">{i.status}</StatusChip>}
          {s.temHoras && i.restanteHoras !== null && <span className="text-[13px] tabular-nums text-muted-foreground">faltam {fmtHoras(i.restanteHoras)}</span>}
        </div>
      ))}
      {open.length === 0 && (
        <p className={cn(MUTED, 'py-2')}>{s.contaJiraCadastrada ? 'Nada em aberto com você nesta sprint.' : 'Ligue a sua conta do Jira em Conta para ver os seus itens.'}</p>
      )}
      {open.length > 8 && <p className={cn(MUTED, 'pt-2')}>E mais {open.length - 8} no Jira.</p>}
    </section>
  );
}

function MinhaSemana({ dia, onNavigate }: { dia: MeuDia; onNavigate: (loc: WorkspaceLocation) => void }) {
  const work = ready(dia.work);
  const max = Math.max(8, ...dia.week.map((b) => b.hours));
  return (
    <section aria-label="Minha semana" className={cn(PAGE_CARD, 'flex flex-col gap-3 p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={H2}>Minha semana</h2>
        <SectionLink onClick={() => onNavigate({ aba: 'trabalho' })}>Meu trabalho</SectionLink>
      </div>
      {dia.work instanceof Error ? (
        <p role="alert" className={cn(MUTED, 'break-words')}>{dia.work.message}</p>
      ) : !work ? (
        <p className={MUTED} aria-busy="true">Lendo as suas horas…</p>
      ) : (
        <>
          <ol className="m-0 grid list-none grid-cols-5 gap-2 p-0">
            {dia.week.map((b) => (
              <li key={b.id} aria-label={b.title} title={b.title} className="flex flex-col items-center gap-1 text-xs">
                <span className={cn('flex h-16 w-full items-end overflow-hidden rounded-md', b.empty && !work.truncado ? 'bg-red-500/20' : 'bg-muted')}>
                  <span className="block w-full rounded-t bg-primary" style={{ height: `${(b.hours / max) * 100}%` }} />
                </span>
                <span className="max-w-full truncate font-semibold tabular-nums text-foreground">{b.off ?? (b.id > dia.today ? '–' : hoursText(b.hours))}</span>
                <span className="text-muted-foreground">{dayLabel(b.id).slice(0, 3)}</span>
              </li>
            ))}
          </ol>
          <p className={MUTED}><strong className="tabular-nums text-foreground">{hoursText(dia.weekHours)}</strong> de {hoursText(dia.weekExpected)} até hoje{work.truncado ? ' (pode faltar hora: há muitos lançamentos)' : ''}</p>
        </>
      )}
    </section>
  );
}
