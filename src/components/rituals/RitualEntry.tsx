'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Plus, RefreshCw, Trash2, Users, type LucideIcon } from 'lucide-react';
import { EmptyState, ErrorState, PageShell } from '@/components/page';
import { PAGE_CARD } from '@/components/page/styles';
import { FOCUS_RING, IconButton, IconTile, Modal, ModalButton, TabBar, type TabBarItem } from '@/components/room-kit';
import { getModule, moduleIcon } from '@/lib/modules-registry';
import type { RitualKind } from '@/lib/ritual-join';
import { cn } from '@/lib/utils';
import { JoinRoomField } from './JoinRoomField';
import { RitualTabs } from './RitualTabs';

export interface RitualEntryProps {
  ritual: RitualKind;
  phrase: string;
  createLabel: string;
  onCreate: () => void;
  isCreating?: boolean;
  onGuide: () => void;
  /** Código deste ritual (o link de outro ritual navega sozinho). */
  onJoin: (id: string) => void;
  /** Sem squad ativa: o seletor do cabeçalho não tem o que mostrar. */
  hideSquadControl?: boolean;
  band: React.ReactNode;
  list: React.ReactNode;
  /** Só o que é próprio deste ritual. */
  aside?: React.ReactNode;
  /** Janelas. */
  children?: React.ReactNode;
}

/**
 * Entrada das salas, igual nos seis rituais: abas, título com Guia e criar, faixa (ao vivo ou última sessão) ao lado
 * do código, e a lista com o que é próprio do ritual à direita. No celular os botões ficam presos embaixo.
 */
export function RitualEntry({ ritual, phrase, createLabel, onCreate, isCreating, onGuide, onJoin, hideSquadControl, band, list, aside, children }: RitualEntryProps) {
  const label = getModule(ritual).label;
  return (
    <PageShell documentTitle={label} header={hideSquadControl ? { squadControl: null } : undefined}>
      <RitualTabs current={ritual} />
      <div className="flex flex-wrap items-end justify-between gap-4 max-sm:contents">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[32px]">{label}</h1>
          <p className="m-0 text-sm text-muted-foreground">{phrase}</p>
        </div>
        <div className="flex gap-2.5 max-sm:sticky max-sm:bottom-[var(--barra-inferior)] max-sm:z-20 max-sm:order-last max-sm:-mx-4 max-sm:border-t max-sm:border-border max-sm:bg-background max-sm:px-4 max-sm:py-3">
          <ModalButton className="h-11 gap-2 font-semibold" onClick={onGuide}>
            <BookOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Guia
          </ModalButton>
          <ModalButton variant="primary" className="h-11 gap-2 px-5 font-bold max-sm:flex-1" onClick={onCreate} disabled={isCreating}>
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {createLabel}
          </ModalButton>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {band}
        <JoinRoomField ritual={ritual} onJoin={onJoin} />
      </div>
      <div className={cn('grid grid-cols-1 items-start gap-4', aside && 'xl:grid-cols-[minmax(0,1fr)_340px]')}>
        {list}
        {aside && <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-1">{aside}</div>}
      </div>
      {children}
    </PageShell>
  );
}

export interface RitualBandData {
  /** "Ao vivo agora", "Última Review"… */
  label: string;
  title: string;
  live: boolean;
  detail?: React.ReactNode;
  action: { label: string; onClick: () => void };
}

/** A faixa do topo: a sala ao vivo ou, sem nenhuma, a última sessão. */
export function RitualBand({ data, loading }: { data: RitualBandData | null; loading?: boolean }) {
  if (loading && !data) {
    return <section aria-label="Carregando a última sessão" aria-busy="true" className={cn(PAGE_CARD, 'min-h-[116px] motion-safe:animate-pulse')} />;
  }
  if (!data) {
    return (
      <section aria-label="Ao vivo" className={cn(PAGE_CARD, 'flex min-h-[116px] flex-col justify-center gap-1 px-5 py-4')}>
        <span className="text-base font-bold">Nada ao vivo agora</span>
        <span className="text-[13px] text-muted-foreground">A sala ao vivo ou a última sessão da squad aparece aqui.</span>
      </section>
    );
  }
  return (
    <section
      aria-label={data.label}
      className={cn(PAGE_CARD, 'flex min-h-[116px] flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4', data.live && 'border-emerald-500/45 bg-emerald-500/5')}
    >
      <div className="flex min-w-0 flex-1 basis-[240px] flex-col gap-1">
        <span className={cn('inline-flex items-center gap-2 text-[13px] font-bold', data.live ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground')}>
          {data.live && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500 motion-safe:animate-pulse" />}
          {data.label}
        </span>
        <h2 className="m-0 truncate text-lg font-bold leading-snug" title={data.title}>{data.title}</h2>
        {data.detail && <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">{data.detail}</div>}
      </div>
      <ModalButton
        className={cn(
          'h-11 px-5 font-bold max-sm:w-full',
          data.live ? 'border-transparent bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400 dark:hover:text-emerald-950' : 'bg-muted',
        )}
        onClick={data.action.onClick}
      >
        {data.action.label}
      </ModalButton>
    </section>
  );
}

export interface PillFilter<F extends string> {
  id: F;
  label: string;
  count?: number;
}

/** Filtros em pílula, com a contagem de cada um. */
export function FilterPills<F extends string>({ filters, value, onChange, label = 'Filtrar por situação' }: { filters: readonly PillFilter<F>[]; value: F; onChange: (id: F) => void; label?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {filters.map((f) => {
        const on = f.id === value;
        return (
          <button
            key={f.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(f.id)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors max-sm:h-11',
              // Ativo em foreground: laranja sobre laranja claro não passa no contraste do tema claro.
              on ? 'border-primary/50 bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-accent/40',
              FOCUS_RING,
            )}
          >
            {f.label}
            {f.count !== undefined && <span className="font-normal tabular-nums">{f.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Tabela dentro do cartão da lista: sem o cartão próprio do DataTable. */
export const LIST_TABLE_CLASS = 'rounded-none border-0 bg-transparent shadow-none dark:shadow-none';

/** O cartão da lista: abas em cima e, embaixo, a barra, a tabela e o rodapé da aba ativa. */
export function RitualListCard<T extends string>({ label, tabs, tab, onTab, toolbar, footer, children }: {
  label: string;
  tabs: readonly TabBarItem<T>[];
  tab: T;
  onTab: (id: T) => void;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={label} className={cn(PAGE_CARD, 'flex min-w-0 flex-col overflow-clip')}>
      <TabBar tabs={tabs} value={tab} onChange={onTab} label={label} idPrefix="ritual-list" className="overflow-x-auto overflow-y-hidden px-5 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" tabClassName="shrink-0 whitespace-nowrap" />
      <div role="tabpanel" id={`ritual-list-panel-${tab}`} aria-labelledby={`ritual-list-tab-${tab}`} className="flex min-w-0 flex-col">
        {toolbar && <div className="px-5 py-3.5">{toolbar}</div>}
        {children}
        {footer && <p className="m-0 border-t border-border px-5 py-3 text-xs text-muted-foreground">{footer}</p>}
      </div>
    </section>
  );
}

/** Nome da sala na lista: link de verdade (abre em outra aba com Ctrl), com a linha de apoio embaixo. */
export function RoomNameCell({ href, title, sub, onOpen }: { href: string; title: string; sub?: React.ReactNode; onOpen: () => void }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <Link
        href={href}
        title={title}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onOpen();
        }}
        className={cn('truncate rounded-md text-sm font-semibold text-foreground hover:underline', FOCUS_RING)}
      >
        {title}
      </Link>
      {sub && <span className="truncate text-xs text-muted-foreground">{sub}</span>}
    </span>
  );
}

/** Ações da linha: excluir (só para quem pode) e abrir. */
export function RoomActionsCell({ label, title, onOpen, deleteLabel, onDelete }: { label: string; title: string; onOpen: () => void; deleteLabel?: string; onDelete?: () => void }) {
  return (
    <span className="flex items-center justify-end gap-1.5">
      {onDelete && deleteLabel && <IconButton size="sm" label={deleteLabel} icon={Trash2} onClick={onDelete} className="border-transparent hover:text-red-700 dark:hover:text-red-300" />}
      <ModalButton className="h-9 whitespace-nowrap px-3 text-[13px] font-semibold" onClick={onOpen} aria-label={`${label} ${title}`}>{label}</ModalButton>
    </span>
  );
}

/** Lista por squad e a pessoa sem squad: diz o que fazer. */
export function NoSquadState({ what }: { what: string }) {
  return (
    <EmptyState
      embedded
      icon={Users}
      title={`Escolha uma squad para ver ${what}`}
      description="A lista é por squad. Quem está em mais de uma escolhe a ativa no cabeçalho; quem ainda não tem vínculo recebe um convite ou pede acesso a quem lidera. Entrar com código ou link continua funcionando."
      actions={<Link href="/squad" className={cn('inline-flex h-10 items-center rounded-[10px] border border-border px-4 text-sm font-medium hover:bg-accent max-sm:min-h-11', FOCUS_RING)}>Ver minhas squads</Link>}
    />
  );
}

/** Falha da lista: nunca parece vazia, e criar ou entrar continuam. */
export function ListErrorState({ what, onRetry }: { what: string; onRetry: () => void }) {
  return <ErrorState embedded title={`Não foi possível carregar ${what}`} description="Confira a conexão e tente de novo. Você ainda pode criar ou entrar por código." onRetry={onRetry} />;
}

/** Falha ao atualizar com a lista anterior na tela. */
export function StaleListNotice({ onRetry, loading }: { onRetry: () => void; loading?: boolean }) {
  return (
    <p role="alert" className="m-0 flex flex-wrap items-center gap-2 border-t border-amber-500/30 bg-amber-500/10 px-5 py-2.5 text-[13px] text-amber-800 dark:text-amber-200">
      Não foi possível atualizar a lista; ela pode estar desatualizada.
      <button type="button" onClick={onRetry} disabled={loading} className={cn('inline-flex items-center gap-1 rounded font-semibold underline underline-offset-2', FOCUS_RING)}>
        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Tentar de novo
      </button>
    </p>
  );
}

/** Primeira vez: só aqui o guia é sugerido na tela. */
export function FirstTimeState({ ritual, title, description, createLabel, onCreate, isCreating, onGuide }: { ritual: RitualKind; title: string; description: string; createLabel: string; onCreate: () => void; isCreating?: boolean; onGuide: () => void }) {
  return (
    <EmptyState
      embedded
      icon={moduleIcon(ritual)}
      title={title}
      description={description}
      actions={
        <>
          <ModalButton variant="primary" onClick={onCreate} disabled={isCreating}>{createLabel}</ModalButton>
          <ModalButton onClick={onGuide}>Ver o guia</ModalButton>
        </>
      }
    />
  );
}

/** Nada no filtro, ou aba vazia. */
export function QuietEmpty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">{children}</p>;
}

export const LOCAL_TAB_FOOTER = 'Salvo só neste navegador.';

/** Cartão da coluna da direita. */
export function AsideCard({ title, hint, label, children }: { title: string; hint?: string; label?: string; children: React.ReactNode }) {
  return (
    <section aria-label={label ?? title} className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-3 p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-base font-bold">{title}</h2>
        {hint && <span className="min-w-0 truncate text-right text-xs text-muted-foreground" title={hint}>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export interface GuideItem {
  icon: LucideIcon;
  title: string;
  text: string;
}

/** Guia da entrada: "Como funciona" e "Dicas" que antes ocupavam a página. */
export function EntryGuideModal({ open, onOpenChange, ritual, how, howTitle = 'Como funciona', tips }: { open: boolean; onOpenChange: (open: boolean) => void; ritual: RitualKind; how: readonly GuideItem[]; howTitle?: string; tips: readonly GuideItem[] }) {
  const grid = (items: readonly GuideItem[]) => (
    <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.title} className="flex gap-3 rounded-xl border border-border bg-muted/30 p-3.5">
          <IconTile icon={item.icon} size="sm" />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-sm font-bold">{item.title}</span>
            <span className="text-[13px] leading-relaxed text-muted-foreground">{item.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Modal open={open} onOpenChange={onOpenChange} size="lg" icon={moduleIcon(ritual)} title={`Guia: ${getModule(ritual).label}`} description="Como funciona e dicas para a cerimônia.">
      <div className="flex flex-col gap-5">
        <section aria-label="Como funciona" className="flex flex-col gap-3">
          <h3 className="m-0 text-base font-bold">{howTitle}</h3>
          {grid(how)}
        </section>
        <section aria-label="Dicas" className="flex flex-col gap-3">
          <h3 className="m-0 text-base font-bold">Dicas para a cerimônia</h3>
          {grid(tips)}
        </section>
      </div>
    </Modal>
  );
}
