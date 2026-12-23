export type KanbanStatus = 'todo' | 'doing' | 'done';
export type KanbanPriority = 'baixa' | 'media' | 'alta' | 'critica';

export interface KanbanStep {
  texto: string;
  feito: boolean;
}

export interface KanbanCardData {
  id: string;
  title: string;
  description?: string;
  status: KanbanStatus;
  priority: KanbanPriority;
  dueDate?: string;
  tag: string;
  originLink?: string;
  exportedAt?: string;
  updatedAt: string;
  steps?: KanbanStep[] | null;
  /** Quando entrou em Concluído (escrito pelo servidor). */
  doneAt?: string | null;
  /** MEU-n com as horas desta tarefa em Meu trabalho. */
  workKey?: string | null;
}

export interface StickyNote {
  id: string;
  content: string;
  color: string;
  updatedAt: string;
  isPinned?: boolean;
  title?: string | null;
  tags?: string[] | null;
  /** "yyyy-MM-ddTHH:mm:ss" escolhido pela pessoa, sem fuso. */
  reminderAt?: string | null;
  /** Preenchido quando o sino já avisou. */
  reminderSentAt?: string | null;
  archived?: boolean;
}

export interface HistoryItem {
  id: string;
  roomId: string;
  type: 'poker' | 'retro' | 'health' | 'review' | 'brainstorming';
  title: string;
  team: string;
  creatorId: string;
  createdAt: string;
  participantIds?: string[];
  summary?: any;
  /** Já resolvido pelo servidor; sem ele a tela deduz da listagem crua. */
  sessionStatus?: 'LIVE' | 'ASYNC_OPEN' | 'PLANNING' | 'FINISHED';
  link?: string;
  /** Resultado em uma frase ("9 tarefas estimadas"). */
  result?: string | null;
  /** Ações abertas da pessoa que nasceram nesta sessão. */
  myActions?: number;
}

/** Campos que a escrita parcial (PATCH) de uma tarefa aceita; `null` limpa descrição, prazo e etiqueta. */
export interface KanbanCardPatch {
  title?: string;
  description?: string | null;
  status?: KanbanStatus;
  priority?: KanbanPriority;
  tag?: string | null;
  /** "yyyy-MM-ddT00:00:00" ou null para limpar. */
  dueDate?: string | null;
  steps?: KanbanStep[] | null;
  workKey?: string | null;
}
