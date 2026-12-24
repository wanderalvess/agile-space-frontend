'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Search, UserRound } from 'lucide-react';
import { EmptyState, LoadingSkeleton, PageHeader, PageShell } from '@/components/page';
import { StatusChip, TabBar } from '@/components/room-kit';
import { useAuth } from '@/context/AuthContext';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useLiveSessions } from '@/hooks/home/useLiveSessions';
import { useMySquads } from '@/hooks/home/useMySquads';
import type { SquadRef } from '@/hooks/home/types';
import { useJiraSettings } from '@/hooks/useJiraSettings';
import { jiraBaseUrl } from '@/lib/meu-espaco';
import { TrabalhoManualDialog } from '@/components/workspace/TrabalhoManualDialog';
import { toast } from 'sonner';

import { workspaceApi } from '@/app/workspace/api';
import { BibliotecaDaSquad } from '@/components/workspace/BibliotecaDaSquad';
import { BibliotecaTudo } from '@/components/workspace/BibliotecaTudo';
import { ContaPronta } from '@/components/workspace/ContaPronta';
import { CalmariaButton } from '@/components/workspace/CalmariaButton';
import { CommandPalette } from '@/components/workspace/CommandPalette';
import { ConnectivitySettings } from '@/components/workspace/ConnectivitySettings';
import { HistoryTimeline } from '@/components/workspace/HistoryTimeline';
import { KanbanBoard } from '@/components/workspace/KanbanBoard';
import { MyPrompts } from '@/components/workspace/MyPrompts';
import { MyChatSettings } from '@/components/workspace/MyChatSettings';
import { AparelhosCard } from '@/components/push/AparelhosCard';
import { NotificationSettings } from '@/components/workspace/NotificationSettings';
import { MySquadsAlerts } from '@/components/workspace/MySquadsAlerts';
import { MeuTrabalho } from '@/components/workspace/MeuTrabalho';
import { PersonalAlerts } from '@/components/workspace/PersonalAlerts';
import { ProfileSettings } from '@/components/workspace/ProfileSettings';
import { QuickLinks, type QuickLinkInput } from '@/components/workspace/QuickLinks';
import { SnippetLibrary } from '@/components/workspace/SnippetLibrary';
import { StickyNotes } from '@/components/workspace/StickyNotes';
import { TaskDialog } from '@/components/workspace/TaskDialog';
import { WorkspaceHome } from '@/components/workspace/WorkspaceHome';
import { SubTabs } from '@/components/workspace/workspace-ui';
import { ready, useMeuDia } from '@/components/workspace/useMeuDia';
import { useWorkspaceData } from '@/components/workspace/useWorkspaceData';
import type { KanbanCardData, KanbanStatus } from '@/components/workspace/types';
import {
  ACCOUNT_LABELS,
  ACCOUNT_SUBS,
  LIBRARY_LABELS,
  LIBRARY_SUBS,
  TAB_LABELS,
  WORKSPACE_TABS,
  parseWorkspaceLocation,
  workspaceHref,
  type WorkspaceLocation,
  type WorkspaceTab,
} from '@/components/workspace/workspace-nav';

/** Pedido de uma ação que depende de uma aba que ainda vai montar (paleta de comandos). */
type Intent = 'new-snippet' | 'new-link' | 'focus-note-search' | null;

const NO_SQUADS: SquadRef[] = [];

function WorkspaceView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { session } = useAuth();
  const { userProfile, requestIdentity, isInitializing } = useUserContext();
  const { squadId: activeSquadId } = useActiveSquad();
  const { squads } = useMySquads();

  // O servidor só aceita o próprio id do login na rota; ele vem primeiro.
  const effectiveUserId = session?.id || userProfile?.id || userProfile?.email || '';
  const currentSquadId = activeSquadId || undefined;

  const location = useMemo(() => parseWorkspaceLocation(searchParams), [searchParams]);
  const data = useWorkspaceData(effectiveUserId);

  const onHome = location.aba === 'inicio' && !!effectiveUserId;
  // O Kanban usa só os itens da sprint; as horas e pendências são do Início.
  const dia = useMeuDia(currentSquadId, onHome, onHome || (location.aba === 'kanban' && !!effectiveUserId));
  const { settings: jiraSettings, loading: jiraLoading } = useJiraSettings();
  const jiraUrl = jiraBaseUrl(jiraSettings?.domain) || ready(dia.work)?.jiraUrl || undefined;
  const [hoursFor, setHoursFor] = useState<KanbanCardData | null>(null);
  const { data: live } = useLiveSessions(onHome ? squads : NO_SQUADS);

  // Diálogo de tarefa
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<KanbanCardData | null>(null);
  const [newTaskStatus, setNewTaskStatus] = useState<KanbanStatus>('todo');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [intent, setIntent] = useState<Intent>(null);
  const clearIntent = useCallback(() => setIntent(null), []);

  useEffect(() => {
    if (!isInitializing && !userProfile && !session) requestIdentity();
  }, [userProfile, session, isInitializing, requestIdentity]);

  const go = useCallback(
    (loc: WorkspaceLocation) => {
      router.push(`${pathname}${workspaceHref(loc).replace('/workspace', '')}`, { scroll: false });
    },
    [router, pathname],
  );

  const openTask = useCallback((status: KanbanStatus = 'todo', card: KanbanCardData | null = null) => {
    setEditingCard(card);
    setNewTaskStatus(card?.status ?? status);
    setTaskOpen(true);
  }, []);

  const todoCount = data.cards.filter((c) => c.status === 'todo').length;
  const tabItems = WORKSPACE_TABS.map((id) => ({
    id,
    label: TAB_LABELS[id],
    count: id === 'kanban' ? todoCount : id === 'notas' ? data.notes.filter((n) => !n.archived).length : id === 'biblioteca' ? data.links.length : id === 'historico' ? data.history?.length ?? 0 : undefined,
  }));

  const handleSaveLink = (link: QuickLinkInput) =>
    data.saveLink({
      ...(link.id ? { id: link.id, createdAt: link.createdAt } : {}),
      title: link.name,
      url: link.url,
      iconType: link.iconType,
      color: link.color,
    });

  if (isInitializing) {
    return (
      <PageShell documentTitle="Meu espaço" feedbackName="Meu espaço">
        <LoadingSkeleton variant="cards" rows={3} label="Carregando dados do seu Espaço." />
      </PageShell>
    );
  }

  if (!userProfile && !session) {
    return (
      <PageShell documentTitle="Meu espaço" feedbackName="Meu espaço">
        <EmptyState icon={UserRound} title="Autenticação requerida" description="Por favor, conecte-se para acessar o seu Espaço Privado." />
      </PageShell>
    );
  }

  const aba: WorkspaceTab = location.aba;

  return (
    <PageShell documentTitle="Meu espaço" feedbackName="Meu espaço">
      <PageHeader
        title="Meu espaço"
        module="workspace"
        badges={
          data.isSaving ? (
            <StatusChip tone="brand">
              <span role="status" className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" strokeWidth={1.5} aria-hidden="true" /> Salvando…
              </span>
            </StatusChip>
          ) : undefined
        }
        actions={
          <>
            <CalmariaButton />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Busca e comandos"
              className="inline-flex h-10 items-center gap-2.5 rounded-[10px] border border-border bg-muted/40 px-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Search className="h-[15px] w-[15px]" strokeWidth={1.5} aria-hidden="true" />
              Buscar em tudo
              <kbd className="hidden rounded-md border border-border px-1.5 py-px font-code text-xs font-medium sm:inline">⌘K</kbd>
            </button>
          </>
        }
      />

      <TabBar
        tabs={tabItems}
        value={aba}
        onChange={(id) => go({ aba: id })}
        label="Seções do Meu espaço"
        idPrefix="workspace"
        // Rola de lado no celular sem barra nem setas: o -mb-px das abas passava 1 px da altura e o navegador
        // desenhava uma barra de rolagem vertical (as "setinhas" à direita das abas).
        className="overflow-x-auto overflow-y-hidden px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        tabClassName="mb-0 shrink-0 whitespace-nowrap max-sm:h-11 [&>span]:text-xs"
      />

      <div role="tabpanel" id={`workspace-panel-${aba}`} aria-labelledby={`workspace-tab-${aba}`} tabIndex={-1} className="flex min-w-0 flex-col gap-4 outline-none">
        {aba === 'inicio' &&
          (data.isLoading && !data.loadError ? (
            <LoadingSkeleton variant="cards" rows={3} label="Carregando dados do seu Espaço." />
          ) : (
            <WorkspaceHome
              tasks={data.cards}
              history={data.history}
              notes={data.notes}
              userProfile={userProfile}
              onNavigate={go}
              onAddTask={() => openTask('todo')}
              onAddNote={data.addNote}
              dia={dia}
              live={live}
              jiraUrl={jiraUrl}
              onCaptureTask={(title) => data.createCard({ title, description: '', status: 'todo', priority: 'media', tag: '' })}
              onCaptureNote={(content) => data.createNote({ content })}
              loadError={data.loadError}
              onRetry={data.reload}
            />
          ))}

        {aba === 'kanban' && (
          <KanbanBoard
            cards={data.cards}
            isLoading={data.isLoading}
            loadError={data.loadError}
            onRetry={data.reload}
            onUpdateStatus={data.moveCard}
            onEditCard={(card) => openTask(card.status, card)}
            onAddTask={(status) => openTask(status)}
            jiraItems={ready(dia.sprint ?? undefined)?.itens}
            jiraUrl={jiraUrl}
            onLogHours={setHoursFor}
          />
        )}

        {aba === 'notas' && (
          <StickyNotes
            notes={data.notes}
            isLoading={data.isLoading}
            loadError={data.loadError}
            onRetry={data.reload}
            onAdd={(initial) => void data.createNote(initial)}
            jiraUrl={jiraUrl}
            onUpdate={data.updateNote}
            onDelete={data.deleteNote}
            onConvertToTask={data.promoteNote}
            focusSearch={intent === 'focus-note-search'}
            onFocusHandled={clearIntent}
          />
        )}

        {aba === 'biblioteca' && (
          <>
            <SubTabs
              label="Biblioteca"
              idPrefix="workspace-biblioteca"
              value={location.sub as (typeof LIBRARY_SUBS)[number]}
              onChange={(sub) => go({ aba: 'biblioteca', sub })}
              items={LIBRARY_SUBS.map((id) => ({ id, label: LIBRARY_LABELS[id], count: id === 'atalhos' ? data.links.length : undefined }))}
            />
            <div role="tabpanel" id="workspace-biblioteca-panel" aria-labelledby={`workspace-biblioteca-tab-${location.sub}`} className="flex min-w-0 flex-col outline-none">
              {location.sub === 'tudo' && effectiveUserId && !data.isLoading && (
                <BibliotecaTudo
                  key={currentSquadId ?? ''}
                  links={data.links}
                  userId={effectiveUserId}
                  squadId={currentSquadId}
                  onAdd={(sub) => {
                    setIntent(sub === 'snippets' ? 'new-snippet' : 'new-link');
                    go({ aba: 'biblioteca', sub });
                  }}
                />
              )}
              {location.sub === 'squad' && <BibliotecaDaSquad key={currentSquadId ?? ''} squadId={currentSquadId} squadName={squads.find((s) => s.isActive)?.name} />}
              {location.sub === 'atalhos' && (
                <QuickLinks
                  links={data.links.map((l) => ({ id: l.id as string, name: l.title, url: l.url, iconType: l.iconType || 'link', color: l.color || '', createdAt: l.createdAt }))}
                  loadError={data.loadError}
                  onRetry={data.reload}
                  onSaveLink={handleSaveLink}
                  onDeleteLink={data.deleteLink}
                  onOpenLink={(id) => { workspaceApi.countUse('links', id).catch(() => {}); }}
                  openNew={intent === 'new-link'}
                  onOpenNewHandled={clearIntent}
                />
              )}
              {location.sub === 'prompts' && <MyPrompts userProfile={userProfile} />}
              {location.sub === 'snippets' && <SnippetLibrary openNew={intent === 'new-snippet'} onOpenNewHandled={clearIntent} />}
            </div>
          </>
        )}

        {aba === 'trabalho' && <MeuTrabalho />}

        {aba === 'historico' && (
          <HistoryTimeline items={data.history} isLoading={data.isLoadingHistory} error={data.historyError} onRetry={data.retryHistory} userId={effectiveUserId} />
        )}

        {aba === 'conta' && (
          <>
            <ContaPronta
              hasPhoto={!!userProfile?.photoUrl}
              hasJira={jiraLoading ? undefined : !!jiraSettings?.token}
              sub={location.sub as (typeof ACCOUNT_SUBS)[number]}
              onGo={(sub) => go({ aba: 'conta', sub })}
            />
            <SubTabs
              label="Conta"
              idPrefix="workspace-conta"
              value={location.sub as (typeof ACCOUNT_SUBS)[number]}
              onChange={(sub) => go({ aba: 'conta', sub })}
              items={ACCOUNT_SUBS.map((id) => ({ id, label: ACCOUNT_LABELS[id] }))}
            />
            <div role="tabpanel" id="workspace-conta-panel" aria-labelledby={`workspace-conta-tab-${location.sub}`} className="flex min-w-0 flex-col outline-none">
              {location.sub === 'perfil' && <ProfileSettings />}
              {location.sub === 'notificacoes' && (
                <div className="flex min-w-0 flex-col gap-4">
                  <AparelhosCard />
                  <NotificationSettings />
                  <MySquadsAlerts />
                  <PersonalAlerts />
                  <MyChatSettings />
                </div>
              )}
              {location.sub === 'conectividade' && <ConnectivitySettings />}
            </div>
          </>
        )}
      </div>

      <TaskDialog
        open={taskOpen}
        onOpenChange={setTaskOpen}
        card={editingCard}
        initialStatus={newTaskStatus}
        onCreate={data.createCard}
        onPatch={data.patchCard}
        onDelete={data.deleteCard}
      />

      <TrabalhoManualDialog
        open={!!hoursFor}
        initialTitle={hoursFor?.title}
        onOpenChange={(open) => { if (!open) setHoursFor(null); }}
        onSaved={(item) => {
          if (hoursFor) void data.patchCard(hoursFor.id, { workKey: item.chave });
          toast.success(`Horas guardadas em Meu trabalho como ${item.chave}.`);
        }}
        onDeleted={() => {}}
      />

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onNavigate={go}
        onAddTask={() => openTask('todo')}
        onAddNote={() => {
          go({ aba: 'notas' });
          data.addNote();
        }}
        onAddSnippet={() => {
          setIntent('new-snippet');
          go({ aba: 'biblioteca', sub: 'snippets' });
        }}
        onAddLink={() => {
          setIntent('new-link');
          go({ aba: 'biblioteca', sub: 'atalhos' });
        }}
        onSearchNotes={() => {
          setIntent('focus-note-search');
          go({ aba: 'notas' });
        }}
        tasks={data.cards}
        notes={data.notes}
        onOpenTask={(card) => openTask(card.status, card)}
      />
    </PageShell>
  );
}

export default function WorkspacePage() {
  // useSearchParams precisa de Suspense para a página poder ser pré-renderizada.
  return (
    <Suspense
      fallback={
        <PageShell documentTitle="Meu espaço" feedbackName="Meu espaço">
          <LoadingSkeleton variant="cards" rows={3} label="Carregando dados do seu Espaço." />
        </PageShell>
      }
    >
      <WorkspaceView />
    </Suspense>
  );
}
