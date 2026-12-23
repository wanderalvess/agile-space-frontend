'use client';

/** Biblioteca › Tudo: uma busca só para atalhos, prompts, snippets e o que é da squad, com os mais usados na frente. */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Code, Copy, ExternalLink, Library, Link2, Search, Sparkles, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { DEFAULT_FILTERS } from '@/app/prompt-hub/catalog-logic';
import { fetchCatalog } from '@/app/prompt-hub/catalog-query';
import type { PromptItem } from '@/app/prompt-hub/types';
import { workspaceApi, type QuickLink, type Snippet } from '@/app/workspace/api';
import { EmptyState, LoadingSkeleton } from '@/components/page';
import { PAGE_CARD } from '@/components/page/styles';
import { usePromptActions } from '@/components/prompt-hub/usePromptActions';
import { FIELD, FOCUS_RING, IconTile, ModalButton, StatusChip } from '@/components/room-kit';
import { KIND_LABELS, mostUsed, searchLibrary, type LibraryEntry, type LibraryKind } from '@/lib/biblioteca';
import { copyToClipboard } from '@/lib/copy-to-clipboard';
import { safeHref } from '@/lib/safe-url';
import { cn } from '@/lib/utils';
import { squadLibraryApi, type SquadLibraryItem } from './squad-library-api';
import type { WorkspaceSub } from './workspace-nav';
import { WorkspaceSectionHeader } from './workspace-ui';

const ICON: Record<LibraryKind, LucideIcon> = { atalho: Link2, prompt: Sparkles, snippet: Code };
const ACTION = cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-border px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-accent max-sm:h-11', FOCUS_RING);
/** O catálogo de prompts vem em páginas; a busca aqui olha os 100 mais recentes da pessoa. */
const MAX_PROMPTS = 100;

const host = (url: string) => { try { return new URL(url).host; } catch { return url; } };

export function fromSquadItem(i: SquadLibraryItem): LibraryEntry {
  return {
    id: `squad:${i.id}`, kind: i.kind === 'ATALHO' ? 'atalho' : 'snippet', title: i.title, squad: true, uses: 0,
    detail: i.description || (i.url ? host(i.url) : i.language ?? ''), text: i.content ?? i.url ?? '', url: i.url ?? undefined, content: i.content ?? undefined,
  };
}

interface Props {
  links: QuickLink[];
  userId: string;
  squadId?: string;
  onAdd: (sub: WorkspaceSub) => void;
}

export function BibliotecaTudo({ links, userId, squadId, onAdd }: Props) {
  const [query, setQuery] = useState('');
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [squad, setSquad] = useState<SquadLibraryItem[]>([]);
  const [linkUses, setLinkUses] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const actions = usePromptActions({ onUsed: (id) => setPrompts((cur) => cur.map((p) => (p.id === id ? { ...p, useCount: (p.useCount || 0) + 1 } : p))) });
  const favorites = useRef(actions.localFavorites);

  useEffect(() => {
    let alive = true;
    const errors: string[] = [];
    const part = <T,>(name: string, run: Promise<T>, put: (v: T) => void) => run.then((v) => { if (alive) put(v); }, () => { errors.push(name); });
    void Promise.all([
      part('snippets', workspaceApi.getSnippets(userId), setSnippets),
      part('prompts', fetchCatalog({
        filters: { ...DEFAULT_FILTERS, status: 'all' }, sort: 'recent', favoritesOnly: false, mineOnly: true, page: 0, size: MAX_PROMPTS, sessionId: userId, anonymous: false,
      }, favorites.current), (r) => setPrompts(r.items)),
      ...(squadId ? [part('itens da squad', squadLibraryApi.list(squadId), (l) => setSquad(l.itens))] : []),
    ]).then(() => { if (alive) { setFailed(errors); setLoading(false); } });
    return () => { alive = false; };
  }, [userId, squadId]);

  const entries = useMemo<LibraryEntry[]>(() => [
    ...links.map((l) => ({ id: `atalho:${l.id}`, kind: 'atalho' as const, title: l.title, detail: host(l.url), text: l.url, squad: false, uses: (l.useCount ?? 0) + (linkUses[l.id ?? ''] ?? 0), url: l.url })),
    ...prompts.map((p) => ({ id: `prompt:${p.id}`, kind: 'prompt' as const, title: p.title, detail: p.description ?? '', text: p.content ?? '', squad: false, uses: p.useCount || 0, content: p.content ?? undefined })),
    ...snippets.map((s) => ({ id: `snippet:${s.id}`, kind: 'snippet' as const, title: s.title, detail: s.language ?? '', text: s.content, squad: false, uses: s.useCount ?? 0, content: s.content })),
    ...squad.map(fromSquadItem),
  ], [links, linkUses, prompts, snippets, squad]);
  const found = useMemo(() => searchLibrary(entries, query), [entries, query]);
  const top = useMemo(() => mostUsed(entries), [entries]);
  const searching = query.trim().length > 0;

  const rawId = (e: LibraryEntry) => e.id.slice(e.id.indexOf(':') + 1);

  async function copy(e: LibraryEntry) {
    if (e.kind === 'prompt') {
      const p = prompts.find((x) => x.id === rawId(e));
      if (p) await actions.copyText(p, p.content ?? '');
      return;
    }
    if (!(await copyToClipboard(e.content ?? ''))) { toast.error('Não foi possível copiar.'); return; }
    toast.success('Copiado.');
    if (e.squad) return;
    setSnippets((cur) => cur.map((s) => (s.id === rawId(e) ? { ...s, useCount: (s.useCount ?? 0) + 1 } : s)));
    workspaceApi.countUse('snippets', rawId(e)).catch(() => {});
  }

  function opened(e: LibraryEntry) {
    if (e.squad) return;
    setLinkUses((cur) => ({ ...cur, [rawId(e)]: (cur[rawId(e)] ?? 0) + 1 }));
    workspaceApi.countUse('links', rawId(e)).catch(() => {});
  }

  const row = (e: LibraryEntry) => (
    <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-3 first:border-t-0">
      <IconTile icon={ICON[e.kind]} size="sm" />
      <span className="flex min-w-[10rem] flex-1 flex-col">
        <span className="break-words text-sm font-semibold text-foreground">{e.title}</span>
        <span className="line-clamp-1 break-all text-[13px] text-muted-foreground">{KIND_LABELS[e.kind]}{e.detail ? ` · ${e.detail}` : ''}</span>
      </span>
      {e.squad && <StatusChip tone="brand">Da squad</StatusChip>}
      {e.uses > 0 && <span className="text-[13px] tabular-nums text-muted-foreground">{e.uses} {e.uses === 1 ? 'uso' : 'usos'}</span>}
      {e.url ? (
        <a href={safeHref(e.url)} target="_blank" rel="noopener noreferrer" onClick={() => opened(e)} className={ACTION} aria-label={`Abrir ${e.title}`}>
          Abrir <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </a>
      ) : e.content ? (
        <button type="button" onClick={() => void copy(e)} className={ACTION} aria-label={`Copiar ${e.title}`}>
          <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Copiar
        </button>
      ) : e.kind === 'prompt' ? (
        <Link href={`/prompt-hub/${encodeURIComponent(rawId(e))}`} className={ACTION}>Abrir</Link>
      ) : null}
    </li>
  );

  return (
    <div className="flex w-full flex-col gap-4">
      <WorkspaceSectionHeader
        title="Biblioteca"
        subtitle="Atalhos, prompts, snippets e o que é da squad, numa busca só"
        action={
          <>
            <ModalButton onClick={() => onAdd('atalhos')}>Novo atalho</ModalButton>
            <ModalButton onClick={() => onAdd('snippets')}>Novo snippet</ModalButton>
            <Link href="/prompt-hub/novo" className="inline-flex h-10 items-center rounded-[10px] border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11">Novo prompt</Link>
          </>
        }
      />
      <div className="relative w-full">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar na biblioteca" placeholder="Nome, endereço, linguagem ou um trecho do texto" className={cn(FIELD, 'h-11 pl-9 text-sm')} />
      </div>
      {failed.length > 0 && <p role="alert" className="text-[13px] text-destructive">Não foi possível carregar: {failed.join(', ')}. O resto está completo.</p>}
      {loading && entries.length === 0 ? (
        <LoadingSkeleton variant="table" rows={4} label="Carregando a biblioteca" />
      ) : entries.length === 0 ? (
        <EmptyState icon={Library} title="Sua biblioteca está vazia" description="Guarde aqui o que você abre ou copia sempre: endereços, trechos de código e prompts." />
      ) : (
        <>
          {!searching && top.length > 0 && (
            <section aria-label="Mais usados" className={cn(PAGE_CARD, 'px-5 pb-2 pt-4')}>
              <h3 className="text-base font-bold text-foreground">Mais usados</h3>
              <ul className="m-0 list-none p-0">{top.map(row)}</ul>
            </section>
          )}
          <section aria-label={searching ? 'Resultado da busca' : 'Todos os itens'} className={cn(PAGE_CARD, 'px-5 pb-2 pt-4')}>
            <h3 className="flex flex-wrap items-baseline gap-x-2 text-base font-bold text-foreground" aria-live="polite">{searching ? `${found.length} ${found.length === 1 ? 'resultado' : 'resultados'}` : 'Todos os itens'}{loading && <span className="text-[13px] font-normal text-muted-foreground">carregando o resto…</span>}</h3>
            {found.length > 0 ? <ul className="m-0 list-none p-0">{found.map(row)}</ul> : <p className="py-3 text-sm text-muted-foreground">Nada com esse texto. Tente outra palavra.</p>}
          </section>
        </>
      )}
    </div>
  );
}
