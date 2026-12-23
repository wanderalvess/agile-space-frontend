'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { workspaceApi, type QuickLink } from '@/app/workspace/api';
import { useToast } from '@/hooks/use-toast';
import { fromServer } from './history-utils';
import { meuEspacoApi } from './meu-espaco-api';
import type { HistoryItem, KanbanCardData, KanbanCardPatch, KanbanPriority, KanbanStatus, KanbanStep, StickyNote } from './types';

/** Os dados do Meu espaço e as ações que os alteram. Tudo que a tela mostra passa por aqui. */
export function useWorkspaceData(userId: string) {
  const { toast } = useToast();

  const [cards, setCards] = useState<KanbanCardData[]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [links, setLinks] = useState<QuickLink[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Todos os rituais, em todas as squads da pessoa: quem junta e confere o acesso é o servidor.
  const [history, setHistory] = useState<HistoryItem[] | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [historyNonce, setHistoryNonce] = useState(0);

  // --- Indicador "Salvando…" (some em 1,5 s) ---
  const [isSaving, setIsSaving] = useState(false);
  const savingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markSaving = useCallback(() => {
    setIsSaving(true);
    if (savingTimer.current) clearTimeout(savingTimer.current);
    savingTimer.current = setTimeout(() => setIsSaving(false), 1500);
  }, []);
  useEffect(() => () => { if (savingTimer.current) clearTimeout(savingTimer.current); }, []);

  const reportError = useCallback((title: string, e: unknown) => {
    console.error(e);
    toast({ title, description: e instanceof Error ? e.message : 'Tente novamente.', variant: 'destructive' });
  }, [toast]);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [cardsList, notesList, linksList] = await Promise.all([
        workspaceApi.getKanbanCards(userId),
        workspaceApi.getStickyNotes(userId),
        workspaceApi.getQuickLinks(userId),
      ]);
      setCards(cardsList || []);
      setNotes(notesList || []);
      setLinks(linksList || []);
      setLoadError(false);
    } catch (e) {
      console.error(e);
      setLoadError(true);
      toast({ title: 'Não foi possível carregar o seu espaço', description: 'Verifique a conexão e recarregue a página.', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [userId, toast]);

  useEffect(() => {
    if (userId) load();
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      setIsLoadingHistory(true);
      setHistoryError(false);
      try {
        const list = await meuEspacoApi.historico();
        if (!cancelled) setHistory(fromServer(list, userId));
      } catch (e) {
        console.error(e);
        if (!cancelled) setHistoryError(true);
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId, historyNonce]);

  const retryHistory = useCallback(() => setHistoryNonce((n) => n + 1), []);

  // --- Kanban ---
  const moveCard = useCallback(async (id: string, status: KanbanStatus) => {
    if (!userId) return;
    markSaving();
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c))); // otimista
    try {
      // Escrita parcial: só o status muda (antes ia um card incompleto e o servidor recusava).
      await workspaceApi.patchKanbanCard(id, { status });
    } catch (e) {
      reportError('Não foi possível mover a tarefa', e);
      load();
    }
  }, [userId, markSaving, reportError, load]);

  const createCard = useCallback(async (card: { title: string; description: string; status: KanbanStatus; priority: KanbanPriority; tag: string; dueDate?: string; steps?: KanbanStep[] }) => {
    if (!userId) return false;
    markSaving();
    try {
      await workspaceApi.saveKanbanCard(userId, card);
      await load();
      return true;
    } catch (e) {
      // Mantém o diálogo aberto: o que foi digitado não se perde.
      reportError('Não foi possível salvar a tarefa', e);
      return false;
    }
  }, [userId, markSaving, reportError, load]);

  const patchCard = useCallback(async (id: string, changes: KanbanCardPatch) => {
    markSaving();
    try {
      await workspaceApi.patchKanbanCard(id, changes);
      await load();
      return true;
    } catch (e) {
      reportError('Não foi possível salvar a tarefa', e);
      return false;
    }
  }, [markSaving, reportError, load]);

  const deleteCard = useCallback(async (id: string) => {
    markSaving();
    try {
      await workspaceApi.deleteKanbanCard(id);
      await load();
      return true;
    } catch (e) {
      reportError('Não foi possível excluir a tarefa', e);
      return false;
    }
  }, [markSaving, reportError, load]);

  // --- Notas ---
  /** Nota nova, vazia ou já com texto (modelo, captura rápida). Devolve se gravou. */
  const createNote = useCallback(async (initial: Partial<StickyNote> = {}): Promise<boolean> => {
    if (!userId) return false;
    markSaving();
    try {
      await workspaceApi.saveStickyNote(userId, { content: '', color: 'bg-amber-50 border-amber-200/60 text-amber-900', isPinned: false, ...initial });
      await load();
      return true;
    } catch (e) {
      reportError('Não foi possível criar a nota', e);
      return false;
    }
  }, [userId, markSaving, reportError, load]);
  const addNote = useCallback(() => { void createNote(); }, [createNote]);

  const updateNote = useCallback(async (id: string, updates: Partial<StickyNote>) => {
    if (!userId) return;
    markSaving();
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...updates } : n))); // otimista
    try {
      // Se o sino já avisou é o servidor quem escreve; aqui só vale para a tela.
      const changes = { ...updates };
      delete changes.reminderSentAt;
      await workspaceApi.patchStickyNote(id, changes);
    } catch (e) {
      reportError('Não foi possível salvar a nota', e);
      load();
    }
  }, [userId, markSaving, reportError, load]);

  const deleteNote = useCallback(async (id: string) => {
    markSaving();
    setNotes((prev) => prev.filter((n) => n.id !== id)); // otimista
    try {
      await workspaceApi.deleteStickyNote(id);
    } catch (e) {
      reportError('Não foi possível excluir a nota', e);
      load();
    }
  }, [markSaving, reportError, load]);

  const promoteNote = useCallback(async (note: StickyNote) => {
    if (!userId) return;
    markSaving();
    const lines = note.content.split('\n');
    // Com título próprio, o texto inteiro vira a descrição; sem ele, a primeira linha é o título.
    const own = note.title?.trim();
    const title = (own || lines[0].trim() || 'Rascunho de Nota').slice(0, 255);
    const description = (own ? note.content : lines.slice(1).join('\n')).trim();
    try {
      await workspaceApi.saveKanbanCard(userId, {
        title,
        description: description || undefined,
        status: 'todo',
        priority: 'media',
        tag: 'Nota Rápida',
      });
      await workspaceApi.deleteStickyNote(note.id);
      await load();
      toast({ title: 'Nota promovida!', description: 'Convertida em tarefa no Kanban.' });
    } catch (e) {
      reportError('Não foi possível promover a nota', e);
      load();
    }
  }, [userId, markSaving, reportError, load, toast]);

  // --- Atalhos ---
  const saveLink = useCallback(async (link: Partial<QuickLink>): Promise<boolean> => {
    if (!userId) return false;
    markSaving();
    try {
      await workspaceApi.saveQuickLink(userId, link);
      await load();
      return true;
    } catch (e) {
      reportError('Não foi possível salvar o atalho', e);
      return false;
    }
  }, [userId, markSaving, reportError, load]);

  const deleteLink = useCallback(async (id: string) => {
    markSaving();
    try {
      await workspaceApi.deleteQuickLink(id);
      await load();
    } catch (e) {
      reportError('Não foi possível excluir o atalho', e);
    }
  }, [markSaving, load, reportError]);

  return {
    cards, notes, links,
    isLoading, loadError, reload: load,
    history, isLoadingHistory, historyError, retryHistory,
    isSaving, markSaving,
    moveCard, createCard, patchCard, deleteCard,
    addNote, createNote, updateNote, deleteNote, promoteNote,
    saveLink, deleteLink,
  };
}
