'use client';

import React, { useState, useEffect } from 'react';
import { ModalButton } from '@/components/room-kit';
import { panelFor } from '@/components/squad/shell/InlinePanel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Columns,
  Filter,
  Layers,
  SlidersHorizontal,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  RotateCcw,
  Info,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Sparkles,
} from 'lucide-react';
import type {
  GreenhopperColumn,
  GreenhopperQuickFilter,
  GreenhopperSwimlane,
  GreenhopperIssue,
} from '@/services/greenhopperService';

interface StatusMappingItem {
  id: string | number;
  name: string;
  count: number | string;
  hasWarning?: boolean;
}

interface ColumnConfigDetail {
  id: string | number;
  name: string;
  min: number | null;
  max: number | null;
  accentColor: string;
  statuses: StatusMappingItem[];
}

const COLUMN_ACCENT_PALETTE = [
  'bg-foreground',
  'bg-blue-600 dark:bg-blue-500',
  'bg-primary',
  'bg-violet-600 dark:bg-violet-500',
  'bg-cyan-600 dark:bg-cyan-500',
  'bg-amber-600 dark:bg-amber-500',
  'bg-orange-600 dark:bg-orange-500',
  'bg-emerald-600 dark:bg-emerald-500',
];

// Constrói a lista de colunas editáveis a partir do board real (colunas + issues
// vivas), em vez do fixture fixo — antes a aba WIP sempre mostrava dados
// fabricados independente do squad conectado.
function buildColumnListFromLive(liveColumns: GreenhopperColumn[], issues: GreenhopperIssue[]): ColumnConfigDetail[] {
  return liveColumns.map((col, idx) => {
    const statusCounts = new Map<string, { name: string; count: number }>();
    for (const issue of issues) {
      const matchesColumn =
        col.statusIds.includes(issue.statusId) ||
        col.statusIds.includes(Number(issue.statusId)) ||
        (col.name === 'A Fazer' && issue.statusCategory === 'new') ||
        (col.name === 'Finalizado' && issue.statusCategory === 'done');
      if (!matchesColumn) continue;
      const key = String(issue.statusId);
      const entry = statusCounts.get(key);
      if (entry) entry.count += 1;
      else statusCounts.set(key, { name: issue.statusName || key, count: 1 });
    }
    const statuses: StatusMappingItem[] = Array.from(statusCounts.entries()).map(([id, v]) => ({
      id,
      name: v.name,
      count: `${v.count} ${v.count === 1 ? 'item' : 'itens'}`,
    }));
    return {
      id: col.id,
      name: col.name,
      min: col.min ?? null,
      max: col.max ?? null,
      accentColor: COLUMN_ACCENT_PALETTE[idx % COLUMN_ACCENT_PALETTE.length],
      statuses,
    };
  });
}

export const DEFAULT_QUICK_FILTERS: GreenhopperQuickFilter[] = [
  { id: 1, name: 'Minhas issues', query: 'assignee = currentUser()', description: 'Itens atribuídos a você' },
  { id: 2, name: 'Sprint Goal', query: 'labels = Sprint_goal', description: '' },
  { id: 3, name: 'Bugs', query: 'issuetype in (Bug, Defeito)', description: 'Defeitos no escopo' },
  { id: 4, name: 'Abertas', query: 'statusCategory != Done', description: 'Tudo que ainda não foi concluído' },
];

export const DEFAULT_SWIMLANES: GreenhopperSwimlane[] = [
  {
    id: 101,
    name: 'Prioridades',
    query: 'priority in (Highest, High, Crítica, Alta)',
    description: 'Itens com prioridade alta',
    isDefault: false,
  },
  {
    id: 102,
    name: 'Pausada',
    query: 'labels in (Pausada,pausada)',
    description: 'Tarefas e histórias temporariamente pausadas',
    isDefault: false,
  },
  {
    id: 103,
    name: 'Todo o Resto',
    query: '',
    description: 'Demais tarefas e itens ativos da sprint',
    isDefault: true,
  },
];

interface BoardConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns?: GreenhopperColumn[];
  issues?: GreenhopperIssue[];
  quickFilters?: GreenhopperQuickFilter[];
  swimlanes?: GreenhopperSwimlane[];
  swimlaneStrategy?: 'queries' | 'parents' | 'assignees' | 'epics' | 'none';
  rapidViewId?: number | string;
  boardName?: string;
  initialTab?: 'filters' | 'columns' | 'swimlanes';
  onSaveQuickFilters?: (filters: GreenhopperQuickFilter[]) => void;
  onSaveColumns?: (columns: ColumnConfigDetail[]) => void;
  onSaveSwimlanes?: (swimlanes: GreenhopperSwimlane[], strategy: string) => void;
  /** Salvar tudo de uma vez (uma gravação só no servidor). Quando existe, substitui os três callbacks acima. */
  onSaveAll?: (config: { quickFilters: GreenhopperQuickFilter[]; columns: ColumnConfigDetail[]; swimlanes: GreenhopperSwimlane[]; strategy: string }) => void;
  /** Desenha como cartão da página (Configurações › Quadro) em vez de janela. */
  inline?: boolean;
}

export function BoardConfigModal({
  open,
  onOpenChange,
  columns,
  issues,
  quickFilters: initialQuickFilters,
  swimlanes: initialSwimlanes,
  swimlaneStrategy: initialSwimlaneStrategy = 'queries',
  rapidViewId,
  boardName = 'Quadro Scrum',
  initialTab = 'filters',
  onSaveQuickFilters,
  onSaveColumns,
  onSaveSwimlanes,
  onSaveAll,
  inline,
}: BoardConfigModalProps) {
  const Panel = panelFor(inline);
  const [activeTab, setActiveTab] = useState<'filters' | 'columns' | 'swimlanes'>(initialTab);
  const [columnList, setColumnList] = useState<ColumnConfigDetail[]>(() =>
    columns && columns.length > 0 ? buildColumnListFromLive(columns, issues || []) : []
  );
  const [filterList, setFilterList] = useState<GreenhopperQuickFilter[]>(
    initialQuickFilters && initialQuickFilters.length > 0
      ? initialQuickFilters
      : DEFAULT_QUICK_FILTERS
  );
  const [swimlaneStrategy, setSwimlaneStrategy] = useState<'queries' | 'parents' | 'assignees' | 'epics' | 'none'>(initialSwimlaneStrategy);
  const [swimlaneList, setSwimlaneList] = useState<GreenhopperSwimlane[]>(
    initialSwimlanes && initialSwimlanes.length > 0
      ? initialSwimlanes
      : DEFAULT_SWIMLANES
  );

  // Ressincroniza com os dados reais do quadro toda vez que o modal reabre —
  // antes o estado só era lido na primeira montagem, então reabrir o modal
  // (ele nunca desmonta, só o Dialog fecha/abre) mostrava dados obsoletos de
  // uma abertura anterior, inclusive a aba em que o usuário tinha ficado.
  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setColumnList(columns && columns.length > 0 ? buildColumnListFromLive(columns, issues || []) : []);
    setFilterList(initialQuickFilters && initialQuickFilters.length > 0 ? initialQuickFilters : DEFAULT_QUICK_FILTERS);
    setSwimlaneStrategy(initialSwimlaneStrategy);
    setSwimlaneList(initialSwimlanes && initialSwimlanes.length > 0 ? initialSwimlanes : DEFAULT_SWIMLANES);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Estado para edição inline de filtros
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [editName, setEditName] = useState('');
  const [editQuery, setEditQuery] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Estado para novo filtro
  const [isAddingFilter, setIsAddingFilter] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQuery, setNewQuery] = useState('');
  const [newDesc, setNewDesc] = useState('');

  // Estado para edição inline de raias
  const [editingSwimlaneId, setEditingSwimlaneId] = useState<string | number | null>(null);
  const [editSwimlaneName, setEditSwimlaneName] = useState('');
  const [editSwimlaneQuery, setEditSwimlaneQuery] = useState('');
  const [editSwimlaneDesc, setEditSwimlaneDesc] = useState('');

  // Estado para nova raia
  const [isAddingSwimlane, setIsAddingSwimlane] = useState(false);
  const [newSwimlaneName, setNewSwimlaneName] = useState('');
  const [newSwimlaneQuery, setNewSwimlaneQuery] = useState('');
  const [newSwimlaneDesc, setNewSwimlaneDesc] = useState('');

  const handleMinChange = (colId: string | number, val: string) => {
    const num = val === '' ? null : Number(val);
    setColumnList(prev =>
      prev.map(c => (c.id === colId ? { ...c, min: isNaN(num as number) ? null : num } : c))
    );
  };

  const handleMaxChange = (colId: string | number, val: string) => {
    const num = val === '' ? null : Number(val);
    setColumnList(prev =>
      prev.map(c => (c.id === colId ? { ...c, max: isNaN(num as number) ? null : num } : c))
    );
  };

  const startEdit = (filter: GreenhopperQuickFilter) => {
    setEditingId(filter.id);
    setEditName(filter.name);
    setEditQuery(filter.query || '');
    setEditDesc(filter.description || '');
  };

  const saveEdit = (id: string | number) => {
    setFilterList(prev =>
      prev.map(f =>
        f.id === id
          ? { ...f, name: editName.trim(), query: editQuery.trim(), description: editDesc.trim() }
          : f
      )
    );
    setEditingId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const deleteFilter = (id: string | number) => {
    setFilterList(prev => prev.filter(f => f.id !== id));
  };

  const moveFilter = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= filterList.length) return;
    const updated = [...filterList];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setFilterList(updated);
  };

  const addFilter = () => {
    if (!newName.trim() || !newQuery.trim()) return;
    const newFilterItem: GreenhopperQuickFilter = {
      id: Date.now(),
      name: newName.trim(),
      query: newQuery.trim(),
      description: newDesc.trim(),
    };
    setFilterList(prev => [...prev, newFilterItem]);
    setNewName('');
    setNewQuery('');
    setNewDesc('');
    setIsAddingFilter(false);
  };

  const resetToDefaultFilters = () => {
    setFilterList(DEFAULT_QUICK_FILTERS);
  };

  const startEditSwimlane = (swimlane: GreenhopperSwimlane) => {
    setEditingSwimlaneId(swimlane.id);
    setEditSwimlaneName(swimlane.name);
    setEditSwimlaneQuery(swimlane.query || '');
    setEditSwimlaneDesc(swimlane.description || '');
  };

  const saveEditSwimlane = (id: string | number) => {
    setSwimlaneList(prev =>
      prev.map(s =>
        s.id === id
          ? {
              ...s,
              name: editSwimlaneName.trim(),
              query: editSwimlaneQuery.trim(),
              description: editSwimlaneDesc.trim(),
            }
          : s
      )
    );
    setEditingSwimlaneId(null);
  };

  const cancelEditSwimlane = () => {
    setEditingSwimlaneId(null);
  };

  const deleteSwimlane = (id: string | number) => {
    setSwimlaneList(prev => prev.filter(s => s.id !== id || s.isDefault));
  };

  const moveSwimlane = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= swimlaneList.length) return;
    // Não move além do default 'Todo o Resto'
    if (swimlaneList[index].isDefault || swimlaneList[targetIndex].isDefault) return;
    const updated = [...swimlaneList];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setSwimlaneList(updated);
  };

  const addSwimlane = () => {
    if (!newSwimlaneName.trim() || !newSwimlaneQuery.trim()) return;
    const newSwimlaneItem: GreenhopperSwimlane = {
      id: Date.now(),
      name: newSwimlaneName.trim(),
      query: newSwimlaneQuery.trim(),
      description: newSwimlaneDesc.trim(),
      isDefault: false,
    };
    // Insere antes do default 'Todo o Resto'
    const defaultIdx = swimlaneList.findIndex(s => s.isDefault);
    if (defaultIdx !== -1) {
      const updated = [...swimlaneList];
      updated.splice(defaultIdx, 0, newSwimlaneItem);
      setSwimlaneList(updated);
    } else {
      setSwimlaneList(prev => [...prev, newSwimlaneItem]);
    }
    setNewSwimlaneName('');
    setNewSwimlaneQuery('');
    setNewSwimlaneDesc('');
    setIsAddingSwimlane(false);
  };

  const resetToDefaultSwimlanes = () => {
    setSwimlaneList(DEFAULT_SWIMLANES);
  };

  const handleApplyChanges = () => {
    if (onSaveAll) {
      onSaveAll({ quickFilters: filterList, columns: columnList, swimlanes: swimlaneList, strategy: swimlaneStrategy });
    } else {
      if (onSaveQuickFilters) onSaveQuickFilters(filterList);
      if (onSaveColumns) onSaveColumns(columnList);
      if (onSaveSwimlanes) onSaveSwimlanes(swimlaneList, swimlaneStrategy);
    }
    onOpenChange(false);
  };

  return (
    <Panel
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      icon={SlidersHorizontal}
      title="Painel de Configuração Ágil"
      description={`${boardName}${rapidViewId ? ` #${rapidViewId}` : ''} · Gerencie os filtros rápidos com consultas JQL, limites de WIP por coluna e o fluxo do time.`}
      className="h-[88vh]"
      bodyClassName="flex flex-col overflow-hidden p-0"
      footer={
        <>
          <ModalButton onClick={() => onOpenChange(false)}>Cancelar</ModalButton>
          <ModalButton variant="primary" onClick={handleApplyChanges}>
            <Check className="mr-1.5 h-4 w-4" />
            Salvar e aplicar
          </ModalButton>
        </>
      }
    >
        {/* Layout com Sidebar e Área de Conteúdo */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border bg-muted/50 md:flex-row">
          {/* Sidebar lateral estilo Jira Settings */}
          <div className="w-full md:w-56 p-3 border-b md:border-b-0 md:border-r border-border bg-card shrink-0 flex md:flex-col gap-1 overflow-x-auto">
            <span className="text-xs font-semibold text-muted-foreground p-2 hidden md:block">
              CONFIGURAÇÃO
            </span>

            <button
              type="button"
              onClick={() => setActiveTab('filters')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                activeTab === 'filters'
                  ? 'bg-primary/10 text-primary border border-primary/30'
                  : 'text-muted-foreground hover:bg-muted/50'
              }`}
            >
              <Filter className="h-3.5 w-3.5 shrink-0" />
              <span>Filtros Rápidos</span>
              <Badge variant="secondary" className="ml-auto text-xs font-bold px-1.5 py-0 hidden md:inline-flex">
                {filterList.length}
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('columns')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                activeTab === 'columns'
                  ? 'bg-primary/10 text-primary border border-primary/30'
                  : 'text-muted-foreground hover:bg-muted/50'
              }`}
            >
              <Columns className="h-3.5 w-3.5 shrink-0" />
              <span>Colunas & WIP</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('swimlanes')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                activeTab === 'swimlanes'
                  ? 'bg-primary/10 text-primary border border-primary/30'
                  : 'text-muted-foreground hover:bg-muted/50'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>Raias (Swimlanes)</span>
            </button>
          </div>

          {/* Área Principal */}
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {/* ═════════════════════════════════════════════════════════════════
                ABA: FILTROS RÁPIDOS (IMAGEM 3)
               ═════════════════════════════════════════════════════════════════ */}
            {activeTab === 'filters' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Filtros Rápidos
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Filtros Rápidos podem ser usados para filtrar ainda mais os itens do Quadro, baseado na consulta adicional JQL.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={resetToDefaultFilters}
                      className="h-8 text-xs font-bold gap-1 rounded-xl text-muted-foreground"
                      title={`Restaura os ${DEFAULT_QUICK_FILTERS.length} filtros padrões`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar Padrões
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setIsAddingFilter(true)}
                      className="h-8 text-xs font-bold gap-1 rounded-xl bg-primary hover:bg-primary/10 text-primary-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar Filtro
                    </Button>
                  </div>
                </div>

                {/* Formulário de Adicionar Novo Filtro */}
                {isAddingFilter && (
                  <div className="p-4 rounded-2xl bg-card border border-primary/30 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-primary">
                        Novo Filtro Rápido
                      </h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddingFilter(false)}
                        className="h-6 w-6 p-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="text-xs font-bold text-muted-foreground block mb-1">
                          Nome do Filtro
                        </label>
                        <Input
                          placeholder="Ex: Minhas Tarefas"
                          value={newName}
                          onChange={e => setNewName(e.target.value)}
                          className="h-8 text-xs rounded-xl"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-xs font-bold text-muted-foreground block mb-1">
                          Consulta JQL
                        </label>
                        <Input
                          placeholder='Ex: assignee = currentUser() AND statusCategory != Done'
                          value={newQuery}
                          onChange={e => setNewQuery(e.target.value)}
                          className="h-8 text-xs rounded-xl font-code"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-muted-foreground block mb-1">
                        Descrição (Opcional)
                      </label>
                      <Input
                        placeholder="Ex: Itens atribuídos diretamente ao usuário ativo"
                        value={newDesc}
                        onChange={e => setNewDesc(e.target.value)}
                        className="h-8 text-xs rounded-xl"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddingFilter(false)}
                        className="h-7 text-xs"
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        onClick={addFilter}
                        disabled={!newName.trim() || !newQuery.trim()}
                        className="h-7 text-xs font-bold bg-primary text-primary-foreground rounded-xl"
                      >
                        Salvar Filtro
                      </Button>
                    </div>
                  </div>
                )}

                {/* Tabela de Filtros Rápidos */}
                <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                          <th className="p-3 pl-4 sm:w-40">Nome</th>
                          <th className="hidden p-3 sm:table-cell">JQL</th>
                          <th className="p-3 w-48 hidden lg:table-cell">Descrição</th>
                          <th className="p-3 pr-4 w-28 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filterList.map((filter, index) => {
                          const isEditing = editingId === filter.id;

                          if (isEditing) {
                            return (
                              <tr key={filter.id} className="bg-primary/10/40">
                                <td className="p-2 pl-4">
                                  <Input
                                    aria-label="Nome do filtro"
                                    value={editName}
                                    onChange={e => setEditName(e.target.value)}
                                    className="h-7 text-xs rounded-lg font-bold"
                                  />
                                  <Input
                                    aria-label="Consulta JQL"
                                    value={editQuery}
                                    onChange={e => setEditQuery(e.target.value)}
                                    className="mt-2 h-7 text-xs rounded-lg font-code sm:hidden"
                                  />
                                </td>
                                <td className="hidden p-2 sm:table-cell">
                                  <Input
                                    aria-label="Consulta JQL"
                                    value={editQuery}
                                    onChange={e => setEditQuery(e.target.value)}
                                    className="h-7 text-xs rounded-lg font-code"
                                  />
                                </td>
                                <td className="p-2 hidden lg:table-cell">
                                  <Input
                                    value={editDesc}
                                    onChange={e => setEditDesc(e.target.value)}
                                    className="h-7 text-xs rounded-lg"
                                  />
                                </td>
                                <td className="p-2 pr-4 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <Button
                                      size="sm"
                                      onClick={() => saveEdit(filter.id)}
                                      className="h-6 w-6 p-0 rounded-md bg-emerald-700 text-white"
                                      title="Salvar"
                                    >
                                      <Check className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={cancelEdit}
                                      className="h-6 w-6 p-0 rounded-md"
                                      title="Cancelar"
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr
                              key={filter.id}
                              className="hover:bg-muted/50 transition-colors group"
                            >
                              <td className="p-3 pl-4 font-bold text-foreground">
                                <span className="px-2 py-0.5 rounded-md bg-muted/50 text-xs">
                                  {filter.name}
                                </span>
                                <span className="mt-1.5 block break-all font-code text-xs font-normal leading-relaxed text-muted-foreground sm:hidden">
                                  {filter.query}
                                </span>
                              </td>
                              <td className="hidden p-3 font-code text-xs text-muted-foreground break-all leading-relaxed sm:table-cell">
                                {filter.query}
                              </td>
                              <td className="p-3 text-xs text-muted-foreground hidden lg:table-cell">
                                {filter.description || '—'}
                              </td>
                              <td className="p-3 pr-4 text-right">
                                <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => moveFilter(index, 'up')}
                                    disabled={index === 0}
                                    className="h-6 w-6 p-0 rounded-md text-muted-foreground hover:text-muted-foreground"
                                    title="Mover para cima"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => moveFilter(index, 'down')}
                                    disabled={index === filterList.length - 1}
                                    className="h-6 w-6 p-0 rounded-md text-muted-foreground hover:text-muted-foreground"
                                    title="Mover para baixo"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => startEdit(filter)}
                                    className="h-6 w-6 p-0 rounded-md text-primary hover:text-primary/80"
                                    title="Editar Filtro"
                                  >
                                    <Edit2 className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => deleteFilter(filter.id)}
                                    className="h-6 w-6 p-0 rounded-md text-rose-500 hover:text-rose-600"
                                    title="Excluir Filtro"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ═════════════════════════════════════════════════════════════════
                ABA: COLUNAS & WIP (IMAGEM 2)
               ═════════════════════════════════════════════════════════════════ */}
            {activeTab === 'columns' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    Colunas e Limites de WIP
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Mapeamento de colunas, limites mínimos/máximos e distribuição de status do fluxo do Jira.
                  </p>
                </div>

                {columnList.length === 0 && (
                  <p role="status" className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    O Jira não devolveu colunas para este quadro. Atualize o Quadro ou confira o número do quadro em Configurar a squad.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 my-2 overflow-x-auto pb-4">
                  {columnList.map(col => {
                    const hasMax = col.max !== null && col.max > 0;
                    const hasMin = col.min !== null && col.min > 0;

                    return (
                      <div
                        key={col.id}
                        className="bg-card rounded-2xl border border-border p-3.5 flex flex-col justify-between shadow-xs hover:border-primary/60 transition-all min-w-[155px]"
                      >
                        <div>
                          <h4 className="text-xs font-semibold text-foreground mb-2 leading-snug min-h-[28px] flex items-center">
                            {col.name}
                          </h4>

                          <div className="grid grid-cols-2 gap-1.5 mb-3">
                            <div>
                              <span className="text-xs font-bold text-muted-foreground block mb-0.5 text-center">
                                MÍN
                              </span>
                              <Input
                                type="text"
                                placeholder="Sem Min"
                                value={col.min === null ? '' : col.min}
                                onChange={e => handleMinChange(col.id, e.target.value)}
                                className={`h-7 px-1 text-xs text-center font-bold rounded-lg ${
                                  hasMin
                                    ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-amber-500/5'
                                    : 'border-amber-500/60 text-muted-foreground placeholder:text-amber-700/60 dark:placeholder:text-amber-400/60'
                                }`}
                              />
                            </div>
                            <div>
                              <span className="text-xs font-bold text-muted-foreground block mb-0.5 text-center">
                                MÁX
                              </span>
                              <Input
                                type="text"
                                placeholder="Sem Máx"
                                value={col.max === null ? '' : col.max}
                                onChange={e => handleMaxChange(col.id, e.target.value)}
                                className={`h-7 px-1 text-xs text-center font-bold rounded-lg ${
                                  hasMax
                                    ? 'border-orange-500 text-orange-600 dark:text-orange-400 bg-orange-500/5'
                                    : 'border-orange-500/60 text-muted-foreground placeholder:text-orange-700/60 dark:placeholder:text-orange-400/60'
                                }`}
                              />
                            </div>
                          </div>

                          <div className={`h-1.5 w-full rounded-full ${col.accentColor} mb-3`} />

                          <div className="space-y-1.5">
                            {col.statuses.map(st => (
                              <div
                                key={st.id}
                                className={`p-2 rounded-xl border text-xs transition-all ${
                                  st.hasWarning
                                    ? 'bg-amber-500/5 border-amber-500/30'
                                    : 'bg-muted/50 border-border/80'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span
                                    className={`font-semibold leading-tight break-words ${
                                      st.hasWarning
                                        ? 'text-amber-700 dark:text-amber-300'
                                        : col.name === 'Finalizado'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-foreground'
                                    }`}
                                  >
                                    {st.name}
                                  </span>
                                  {st.hasWarning && (
                                    <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0 mt-0.5" />
                                  )}
                                </div>
                                <p className="text-xs font-bold text-muted-foreground mt-1">
                                  {st.count}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ═════════════════════════════════════════════════════════════════
                ABA: RAIAS (SWIMLANES)
               ═════════════════════════════════════════════════════════════════ */}
            {activeTab === 'swimlanes' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                {/* Cabeçalho explicativo */}
                <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-3">
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Raia
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Uma Raia é uma linha no Quadro que pode ser utilizada nos itens em grupo. O tipo de Raia pode ser alterado abaixo e será salvo automaticamente. <span className="font-semibold text-muted-foreground">Nota: consultas não vão ser perdidas quando alteradas por outro tipo de Raia.</span>
                    </p>
                  </div>

                  <div className="pt-2 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-semibold text-muted-foreground shrink-0">
                        Basear as Raias no:
                      </label>
                      <select
                        value={swimlaneStrategy}
                        onChange={e => setSwimlaneStrategy(e.target.value as any)}
                        className="h-8 px-3 text-xs font-bold rounded-xl border border-border bg-muted/50 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value="queries">Pesquisas (Consultas JQL)</option>
                        <option value="parents">Histórias (Itens Pai)</option>
                        <option value="assignees">Responsáveis</option>
                        <option value="epics">Épicos</option>
                        <option value="none">Nenhuma</option>
                      </select>
                    </div>

                    {swimlaneStrategy === 'queries' && (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={resetToDefaultSwimlanes}
                          className="h-8 text-xs font-bold gap-1 rounded-xl text-muted-foreground"
                          title={`Restaura as ${DEFAULT_SWIMLANES.length} raias padrões (${DEFAULT_SWIMLANES.map(s => s.name).join(', ')})`}
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restaurar Padrões
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setIsAddingSwimlane(true)}
                          className="h-8 text-xs font-bold gap-1 rounded-xl bg-primary hover:bg-primary/10 text-primary-foreground"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar Raia
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Se a estratégia for "Pesquisas", exibe a tabela JQL */}
                {swimlaneStrategy === 'queries' ? (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground px-1 leading-relaxed">
                      Agrupar o item por pesquisas customizadas. Pesquisas são baseadas no JQL adicional salvo do Quadro. Por exemplo: para agrupar itens que têm uma prioridade bloqueante, utilize o JQL <code>priority in (Crítica, Alta)</code>.
                    </p>

                    {/* Formulário para Nova Raia */}
                    {isAddingSwimlane && (
                      <div className="p-4 rounded-2xl bg-card border border-primary/30 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold text-primary">
                            Nova Raia de Pesquisa
                          </h4>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsAddingSwimlane(false)}
                            className="h-6 w-6 p-0"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="text-xs font-bold text-muted-foreground block mb-1">
                              Nome da Raia
                            </label>
                            <Input
                              placeholder="Ex: Tarefas de Backend"
                              value={newSwimlaneName}
                              onChange={e => setNewSwimlaneName(e.target.value)}
                              className="h-8 text-xs rounded-xl"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="text-xs font-bold text-muted-foreground block mb-1">
                              Consulta JQL
                            </label>
                            <Input
                              placeholder='Ex: labels in (backend, api)'
                              value={newSwimlaneQuery}
                              onChange={e => setNewSwimlaneQuery(e.target.value)}
                              className="h-8 text-xs rounded-xl font-code"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-muted-foreground block mb-1">
                            Descrição (Opcional)
                          </label>
                          <Input
                            placeholder="Ex: Itens de integração e serviços backend"
                            value={newSwimlaneDesc}
                            onChange={e => setNewSwimlaneDesc(e.target.value)}
                            className="h-8 text-xs rounded-xl"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsAddingSwimlane(false)}
                            className="h-7 text-xs"
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            onClick={addSwimlane}
                            disabled={!newSwimlaneName.trim() || !newSwimlaneQuery.trim()}
                            className="h-7 text-xs font-bold bg-primary text-primary-foreground rounded-xl"
                          >
                            Salvar Raia
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Tabela de Raias */}
                    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                              <th className="p-3 pl-4 sm:w-48">Nome</th>
                              <th className="hidden p-3 sm:table-cell">JQL</th>
                              <th className="p-3 w-48 hidden lg:table-cell">Descrição</th>
                              <th className="p-3 pr-4 w-28 text-right">Ações</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {swimlaneList.map((swimlane, index) => {
                              const isEditing = editingSwimlaneId === swimlane.id;
                              const isDefault = !!swimlane.isDefault;

                              if (isEditing) {
                                return (
                                  <tr key={swimlane.id} className="bg-primary/10/40">
                                    <td className="p-2 pl-4">
                                      <Input
                                        aria-label="Nome da raia"
                                        value={editSwimlaneName}
                                        onChange={e => setEditSwimlaneName(e.target.value)}
                                        disabled={isDefault}
                                        className="h-7 text-xs rounded-lg font-bold"
                                      />
                                      <Input
                                        aria-label="Consulta JQL"
                                        value={editSwimlaneQuery}
                                        onChange={e => setEditSwimlaneQuery(e.target.value)}
                                        disabled={isDefault}
                                        placeholder={isDefault ? 'Filtro padrão para todos os demais itens' : ''}
                                        className="mt-2 h-7 text-xs rounded-lg font-code sm:hidden"
                                      />
                                    </td>
                                    <td className="hidden p-2 sm:table-cell">
                                      <Input
                                        aria-label="Consulta JQL"
                                        value={editSwimlaneQuery}
                                        onChange={e => setEditSwimlaneQuery(e.target.value)}
                                        disabled={isDefault}
                                        placeholder={isDefault ? 'Filtro padrão para todos os demais itens' : ''}
                                        className="h-7 text-xs rounded-lg font-code"
                                      />
                                    </td>
                                    <td className="p-2 hidden lg:table-cell">
                                      <Input
                                        value={editSwimlaneDesc}
                                        onChange={e => setEditSwimlaneDesc(e.target.value)}
                                        className="h-7 text-xs rounded-lg"
                                      />
                                    </td>
                                    <td className="p-2 pr-4 text-right">
                                      <div className="flex items-center justify-end gap-1">
                                        <Button
                                          size="sm"
                                          onClick={() => saveEditSwimlane(swimlane.id)}
                                          className="h-6 w-6 p-0 rounded-md bg-emerald-700 text-white"
                                          title="Salvar"
                                        >
                                          <Check className="h-3 w-3" />
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={cancelEditSwimlane}
                                          className="h-6 w-6 p-0 rounded-md"
                                          title="Cancelar"
                                        >
                                          <X className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              }

                              return (
                                <tr
                                  key={swimlane.id}
                                  className="hover:bg-muted/50 transition-colors group"
                                >
                                  <td className="p-3 pl-4 font-bold text-foreground">
                                    <div className="flex items-center gap-1.5">
                                      <span className="px-2 py-0.5 rounded-md bg-muted/50 text-xs">
                                        {swimlane.name}
                                      </span>
                                      {isDefault && (
                                        <Badge variant="outline" className="text-xs font-bold text-muted-foreground">
                                          Padrão
                                        </Badge>
                                      )}
                                    </div>
                                    <span className="mt-1.5 block break-all font-code text-xs font-normal leading-relaxed text-muted-foreground sm:hidden">
                                      {isDefault ? 'Todos os itens que não corresponderem a nenhuma consulta acima' : swimlane.query}
                                    </span>
                                  </td>
                                  <td className="hidden p-3 font-code text-xs text-muted-foreground break-all leading-relaxed sm:table-cell">
                                    {isDefault ? (
                                      <span className="text-muted-foreground font-sans text-xs">
                                        Todos os itens que não corresponderem a nenhuma consulta acima
                                      </span>
                                    ) : (
                                      swimlane.query
                                    )}
                                  </td>
                                  <td className="p-3 text-xs text-muted-foreground hidden lg:table-cell">
                                    {swimlane.description || '—'}
                                  </td>
                                  <td className="p-3 pr-4 text-right">
                                    {!isDefault && (
                                      <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => moveSwimlane(index, 'up')}
                                          disabled={index === 0}
                                          className="h-6 w-6 p-0 rounded-md text-muted-foreground hover:text-muted-foreground"
                                          title="Mover para cima"
                                        >
                                          <ArrowUp className="h-3 w-3" />
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => moveSwimlane(index, 'down')}
                                          disabled={index >= swimlaneList.length - 2}
                                          className="h-6 w-6 p-0 rounded-md text-muted-foreground hover:text-muted-foreground"
                                          title="Mover para baixo"
                                        >
                                          <ArrowDown className="h-3 w-3" />
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => startEditSwimlane(swimlane)}
                                          className="h-6 w-6 p-0 rounded-md text-primary hover:text-primary/80"
                                          title="Editar Raia"
                                        >
                                          <Edit2 className="h-3 w-3" />
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => deleteSwimlane(swimlane.id)}
                                          className="h-6 w-6 p-0 rounded-md text-rose-500 hover:text-rose-600"
                                          title="Excluir Raia"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-card border border-border text-center">
                    <Layers className="h-8 w-8 text-primary mx-auto mb-2" />
                    <h4 className="text-xs font-semibold text-foreground">
                      {swimlaneStrategy === 'parents'
                        ? 'Agrupamento por Histórias (Itens Pai)'
                        : swimlaneStrategy === 'assignees'
                        ? 'Agrupamento por Responsáveis'
                        : swimlaneStrategy === 'epics'
                        ? 'Agrupamento por Épicos'
                        : 'Sem Divisão de Raias'}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                      {swimlaneStrategy === 'parents'
                        ? 'Subtarefas são agrupadas sob seus itens Pai. Itens sem subtarefas serão apresentados no próprio grupo na parte inferior.'
                        : swimlaneStrategy === 'assignees'
                        ? 'Cada desenvolvedor/membro possui uma raia dedicada com todas as suas tarefas atribuídas.'
                        : swimlaneStrategy === 'epics'
                        ? 'As tarefas são agrupadas conforme seu vínculo de Épico Pai.'
                        : 'Todas as tarefas do quadro são renderizadas em um único fluxo contínuo sem divisões horizontais.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
    </Panel>
  );
}

// Exporta também com o nome anterior para retrocompatibilidade
export { BoardConfigModal as BoardColumnConfigModal };
