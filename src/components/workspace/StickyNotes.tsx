'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArchiveRestore, ArrowRight, Bell, Clock, Pin, Plus, Search, StickyNote as StickyNoteIcon, Trash2 } from 'lucide-react';
import { BRAND_TEXT, FOCUS_RING, IconButton, ModalButton, FIELD } from '@/components/room-kit';
import { EmptyState, ErrorState } from '@/components/page';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/utils';
import type { StickyNote } from './types';
import { NOTE_COLORS, matchNoteColor } from './note-colors';
import { NOTE_TEMPLATES, NO_FILTER, issueKeys, noteFilters, parseTags, reminderInput, reminderLabel, reminderToServer, visibleNotes } from './notes-utils';
import { SubTabs, WorkspaceSectionHeader } from './workspace-ui';

interface StickyNotesProps {
  notes: StickyNote[];
  isLoading: boolean;
  loadError?: boolean;
  onRetry?: () => void;
  onAdd: (initial?: Partial<StickyNote>) => void;
  /** Endereço do Jira: a chave de uma issue citada na nota vira link. */
  jiraUrl?: string;
  onUpdate: (id: string, updates: Partial<StickyNote>) => void;
  onDelete: (id: string) => void;
  onConvertToTask: (note: StickyNote) => void;
  /** Pedido de foco na busca (vindo da paleta de comandos). */
  focusSearch?: boolean;
  onFocusHandled?: () => void;
}

export function StickyNotes({ notes, isLoading, loadError, onRetry, onAdd, onUpdate, onDelete, onConvertToTask, jiraUrl, focusSearch, onFocusHandled }: StickyNotesProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(NO_FILTER);
  const filters = useMemo(() => noteFilters(notes), [notes]);
  // A etiqueta escolhida pode sumir quando a última nota dela muda: volta para todas.
  const activeFilter = filters.some((f) => f.id === filter) ? filter : NO_FILTER;
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusSearch) return;
    searchRef.current?.focus();
    onFocusHandled?.();
  }, [focusSearch, onFocusHandled]);

  const sortedNotes = useMemo(() => visibleNotes(notes, query, activeFilter), [notes, query, activeFilter]);

  const searching = query.trim().length > 0;

  return (
    <div className="flex w-full flex-col gap-4">
      <WorkspaceSectionHeader
        title="Mural de notas"
        subtitle="Ideias e anotações rápidas, salvas na hora"
        action={
          <>
            <div className="relative w-full sm:w-[280px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar nas notas"
                aria-label="Buscar nas notas"
                className={cn(FIELD, 'h-[42px] pl-9 text-sm')}
              />
            </div>
            <ModalButton variant="primary" onClick={() => onAdd()}>
              <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Nova nota
            </ModalButton>
          </>
        }
      />

      {!loadError && !isLoading && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-muted-foreground">Começar de um modelo:</span>
          {NOTE_TEMPLATES.map((t) => (
            <ModalButton key={t.title} className="h-9 px-3 text-[13px]" onClick={() => { setFilter(NO_FILTER); setQuery(''); onAdd({ title: t.title, content: t.content, tags: [t.tag] }); }}>
              {t.title}
            </ModalButton>
          ))}
        </div>
      )}
      {!loadError && !isLoading && notes.length > 0 && <SubTabs role="group" label="Filtrar as notas" value={activeFilter} onChange={setFilter} items={filters} />}

      {loadError ? (
        <ErrorState title="Não foi possível carregar as notas" description="Verifique a conexão e tente de novo." onRetry={onRetry} />
      ) : isLoading ? (
        <div role="status" aria-label="Carregando as notas" className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-56 rounded-2xl border border-border bg-muted/40 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <EmptyState
          icon={StickyNoteIcon}
          title="Seu mural está vazio"
          description="Anote uma ideia; ela fica salva e dá para virar tarefa depois."
          actions={
            <ModalButton variant="primary" onClick={() => onAdd()}>
              <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Criar primeira nota
            </ModalButton>
          }
        />
      ) : sortedNotes.length === 0 && searching ? (
        <EmptyState icon={Search} title="Nenhuma nota encontrada" description={`Nenhuma nota tem "${query.trim()}".`} actions={<ModalButton onClick={() => setQuery('')}>Limpar busca</ModalButton>} />
      ) : sortedNotes.length === 0 ? (
        <EmptyState icon={StickyNoteIcon} title="Nenhuma nota neste filtro" />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 pb-6">
          {sortedNotes.map((note) => (
            <StickyNoteCard key={note.id} note={note} jiraUrl={jiraUrl} onUpdate={onUpdate} onDelete={onDelete} onConvertToTask={onConvertToTask} />
          ))}
        </div>
      )}
    </div>
  );
}

function StickyNoteCard({
  note,
  onUpdate,
  onDelete,
  onConvertToTask,
  jiraUrl,
}: {
  note: StickyNote;
  jiraUrl?: string;
  onUpdate: (id: string, updates: Partial<StickyNote>) => void;
  onDelete: (id: string) => void;
  onConvertToTask: (note: StickyNote) => void;
}) {
  const [localContent, setLocalContent] = useState(note.content);
  const debouncedContent = useDebounce(localContent, 2000);
  const remoteContentRef = useRef(note.content);

  useEffect(() => {
    setLocalContent(note.content);
  }, [note.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    remoteContentRef.current = note.content;
  }, [note.content]);

  const onUpdateRef = useRef(onUpdate);
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (debouncedContent !== remoteContentRef.current) {
      onUpdateRef.current(note.id, { content: debouncedContent });
    }
  }, [debouncedContent, note.id]);

  // Trocar de aba ou sair da página antes dos 2 s do debounce perdia o que foi digitado: grava ao desmontar.
  const discardedRef = useRef(false); // nota excluída/promovida: não regravar o texto
  const latestContentRef = useRef(localContent);
  useEffect(() => {
    latestContentRef.current = localContent;
  }, [localContent]);
  useEffect(() => {
    const id = note.id;
    return () => {
      if (!discardedRef.current && latestContentRef.current !== remoteContentRef.current) {
        onUpdateRef.current(id, { content: latestContentRef.current });
      }
    };
  }, [note.id]);

  const [title, setTitle] = useState(note.title ?? '');
  const [tagsText, setTagsText] = useState((note.tags ?? []).join(', '));
  const [reminderOpen, setReminderOpen] = useState(false);
  const keys = issueKeys(`${title} ${localContent}`);
  const reminder = reminderLabel(note);
  const saveTitle = () => { if (title.trim() !== (note.title ?? '')) onUpdate(note.id, { title: title.trim() }); };
  const saveTags = () => {
    const tags = parseTags(tagsText);
    setTagsText(tags.join(', '));
    if (tags.join('|') !== (note.tags ?? []).join('|')) onUpdate(note.id, { tags });
  };

  // Nota salva com a classe antiga (sem dark:) é reconhecida pela cor.
  const color = matchNoteColor(note.color);
  const pinLabel = note.isPinned ? 'Desafixar nota' : 'Fixar nota no topo';

  return (
    <article className={cn('group relative flex flex-col rounded-2xl border p-4 shadow-xs transition-shadow duration-fast hover:shadow-md', color.class, note.isPinned && 'ring-2 ring-primary/40')}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide opacity-80">{note.isPinned ? 'Fixada' : ' '}</span>
        <div className="flex items-center gap-1">
          <IconButton size="sm" icon={Pin} label={pinLabel} pressed={!!note.isPinned} onClick={() => onUpdate(note.id, { isPinned: !note.isPinned })} className="bg-background/60" />
          <IconButton size="sm" icon={Bell} label={reminder ? 'Mudar o lembrete' : 'Lembrar desta nota'} pressed={!!note.reminderAt} aria-expanded={reminderOpen} onClick={() => setReminderOpen((v) => !v)} className="bg-background/60" />
          <IconButton
            size="sm"
            icon={note.archived ? ArchiveRestore : Archive}
            label={note.archived ? 'Tirar do arquivo' : 'Arquivar nota'}
            onClick={() => onUpdate(note.id, { archived: !note.archived })}
            className="bg-background/60"
          />
          <IconButton
            size="sm"
            icon={ArrowRight}
            label="Promover nota para o Kanban"
            onClick={() => {
              discardedRef.current = true;
              // Vai com o que está escrito agora, mesmo antes da gravação automática.
              onConvertToTask({ ...note, title, content: localContent });
            }}
            className="bg-background/60"
          />
          <IconButton
            size="sm"
            icon={Trash2}
            label="Excluir nota"
            onClick={() => {
              discardedRef.current = true;
              onDelete(note.id);
            }}
            className="bg-background/60"
          />
        </div>
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        aria-label="Título da nota"
        maxLength={255}
        autoComplete="off"
        placeholder="Título"
        className="mb-1 w-full rounded border-none bg-transparent text-[15px] font-semibold text-inherit outline-none placeholder:text-current placeholder:opacity-50 focus-visible:ring-2 focus-visible:ring-ring"
      />
      {reminderOpen && (
        <div className="mb-2 flex flex-wrap items-end gap-2 rounded-lg bg-background/60 p-2.5 text-foreground">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold">
            Avisar no sino em
            <input type="datetime-local" value={reminderInput(note.reminderAt)} onChange={(e) => { if (e.target.value) onUpdate(note.id, { reminderAt: reminderToServer(e.target.value), reminderSentAt: null }); }} className={cn(FIELD, 'h-9 min-w-0 text-[13px]')} />
          </label>
          {note.reminderAt && <ModalButton variant="ghost" className="h-9 px-2.5 text-[13px]" onClick={() => { onUpdate(note.id, { reminderAt: null, reminderSentAt: null }); setReminderOpen(false); }}>Tirar</ModalButton>}
        </div>
      )}
      <textarea
        value={localContent}
        onChange={(e) => setLocalContent(e.target.value)}
        aria-label="Texto da nota"
        maxLength={20000}
        placeholder="Rascunhe seus insights..."
        className="min-h-[140px] w-full flex-1 resize-none border-none bg-transparent text-sm leading-relaxed text-inherit outline-none placeholder:text-current placeholder:opacity-50 focus-visible:ring-0"
      />

      {keys.length > 0 && jiraUrl && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {keys.map((k) => (
            <a key={k} href={`${jiraUrl}/browse/${k}`} target="_blank" rel="noopener noreferrer" className={cn('inline-flex h-6 items-center rounded-md bg-background/70 px-2 text-xs font-semibold underline-offset-2 hover:underline max-sm:h-8', BRAND_TEXT, FOCUS_RING)}>{k}</a>
          ))}
        </div>
      )}
      <input
        value={tagsText}
        onChange={(e) => setTagsText(e.target.value)}
        onBlur={saveTags}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        aria-label="Etiquetas da nota, separadas por vírgula"
        autoComplete="off"
        placeholder="Etiquetas, separadas por vírgula"
        className="mt-2 w-full rounded border-none bg-transparent text-xs text-inherit outline-none placeholder:text-current placeholder:opacity-60 focus-visible:ring-2 focus-visible:ring-ring"
      />
      {reminder && <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold"><Bell className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" /> {reminder}</p>}

      <div className="mt-3 flex items-center justify-between border-t border-current/15 pt-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 opacity-80" suppressHydrationWarning>
          <Clock className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          {new Date(note.updatedAt).toLocaleDateString('pt-BR')}
        </span>
        <div className="flex items-center" role="group" aria-label="Cor da nota">
          {NOTE_COLORS.map((c) => (
            <button
              key={c.name}
              type="button"
              title={c.name}
              aria-label={`Cor ${c.name}`}
              aria-pressed={color.name === c.name}
              onClick={() => onUpdate(note.id, { color: c.class })}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-8 max-sm:w-8"
            >
              <span className={cn('h-3 w-3 rounded-full border border-foreground/20 transition-transform hover:scale-125', c.dot, color.name === c.name && 'ring-2 ring-current ring-offset-1 ring-offset-transparent')} />
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
