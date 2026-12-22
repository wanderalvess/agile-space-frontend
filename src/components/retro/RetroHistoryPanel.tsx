'use client';

import { useEffect, useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, AlertTriangle, CheckCircle2, History } from 'lucide-react';
import { WidgetCard } from '@/components/ui/WidgetCard';
import { retroApi } from '@/app/retro/api';
import type { RetroBoard, RetroCard, RetroParticipant, HealthCheckAnswer } from '@/lib/types';
import { RETRO_TEMPLATES } from '@/lib/types';

const MOOD_SCORE: Record<HealthCheckAnswer, number> = {
  exhausted: 1,
  tired: 2,
  neutral: 3,
  good: 4,
  great: 5,
};

const MAX_BOARDS = 12;

interface BoardSummary {
  board: RetroBoard;
  moodAvg: number | null;
  moodCount: number;
  actionsDone: number;
  actionsTotal: number;
}

interface RecurringAction {
  carriedFromBoardId: string;
  carriedFromBoardTitle: string;
  content: string;
  carryCount: number;
  isDone: boolean;
}

export function RetroHistoryPanel({ squadId }: { squadId?: string | null }) {
  const [summaries, setSummaries] = useState<BoardSummary[]>([]);
  const [recurring, setRecurring] = useState<RecurringAction[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const filterKey = squadId?.trim();

  useEffect(() => {
    if (!filterKey) {
      setSummaries([]);
      setRecurring([]);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    (async () => {
      try {
        const boards = await retroApi.listBoards({ squadId: filterKey });
        const recentBoards = boards.slice(0, MAX_BOARDS);

        const perBoard = await Promise.all(recentBoards.map(async (board) => {
          const [cards, participants] = await Promise.all([
            retroApi.getCards(board.id).catch(() => [] as RetroCard[]),
            retroApi.getParticipants(board.id).catch(() => [] as RetroParticipant[]),
          ]);
          return { board, cards, participants };
        }));

        if (cancelled) return;

        // Quadros antigos não gravaram `columns`: valem as colunas do modelo clássico, senão contavam 0 ações.
        const actionIdsOf = (b: RetroBoard) => new Set(
          (b.columns && b.columns.length > 0 ? b.columns : RETRO_TEMPLATES.classic)
            .filter(c => c.theme === 'action')
            .map(c => c.id)
        );

        const boardSummaries: BoardSummary[] = perBoard.map(({ board, cards, participants }) => {
          const moodValues = participants
            .map(p => p.healthCheckAnswer && MOOD_SCORE[p.healthCheckAnswer])
            .filter((v): v is number => typeof v === 'number');
          const actionColumnIds = actionIdsOf(board);
          const actionCards = cards.filter(c => actionColumnIds.has(c.columnKey));

          return {
            board,
            moodAvg: moodValues.length > 0 ? moodValues.reduce((a, b) => a + b, 0) / moodValues.length : null,
            moodCount: moodValues.length,
            actionsDone: actionCards.filter(c => c.isDone).length,
            actionsTotal: actionCards.length,
          };
        }).sort((a, b) => new Date(a.board.createdAt).getTime() - new Date(b.board.createdAt).getTime());

        // Recorrência: cards com carryCount > 1, dedupe pela raiz da cadeia (carriedFromBoardId)
        const recurringMap = new Map<string, RecurringAction>();
        for (const { cards } of perBoard) {
          for (const card of cards) {
            if ((card.carryCount || 0) > 1 && card.carriedFromBoardId) {
              // Chave pela raiz E pelo texto: duas ações diferentes que vieram da mesma retro não podem virar uma só.
              const key = `${card.carriedFromBoardId}|${(card.content || '').trim().toLowerCase()}`;
              const existing = recurringMap.get(key);
              if (!existing || (card.carryCount || 0) > existing.carryCount) {
                recurringMap.set(key, {
                  carriedFromBoardId: card.carriedFromBoardId,
                  carriedFromBoardTitle: card.carriedFromBoardTitle || 'Retro anterior',
                  content: card.content,
                  carryCount: card.carryCount || 0,
                  isDone: !!card.isDone,
                });
              }
            }
          }
        }

        if (cancelled) return;
        setSummaries(boardSummaries);
        setRecurring(Array.from(recurringMap.values()).sort((a, b) => b.carryCount - a.carryCount).slice(0, 5));
      } catch (error) {
        console.error('Erro ao carregar o histórico de retros:', error);
        if (!cancelled) { setSummaries([]); setRecurring([]); }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [filterKey]);

  const moodChartData = useMemo(() => summaries
    .filter(s => s.moodAvg !== null)
    .map(s => ({
      name: s.board.title || new Date(s.board.createdAt).toLocaleDateString('pt-BR'),
      mood: Number(s.moodAvg!.toFixed(2)),
    })), [summaries]);

  const overallActionsDone = summaries.reduce((a, s) => a + s.actionsDone, 0);
  const overallActionsTotal = summaries.reduce((a, s) => a + s.actionsTotal, 0);
  const completionRate = overallActionsTotal > 0 ? Math.round((overallActionsDone / overallActionsTotal) * 100) : null;

  if (!filterKey) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <WidgetCard title="Tendência de Check-in" headerIcon={<TrendingUp className="h-4 w-4" />}>
        {isLoading ? (
          <p className="text-xs font-semibold text-muted-foreground py-8 text-center">Carregando...</p>
        ) : moodChartData.length < 2 ? (
          <p className="text-xs font-semibold text-muted-foreground py-8 text-center">
            Precisa de 2+ retros com check-in respondido para mostrar tendência.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={moodChartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis domain={[1, 5]} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} />
              <Tooltip formatter={(v: number) => v.toFixed(2)} />
              <Line type="monotone" dataKey="mood" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </WidgetCard>

      <WidgetCard title="Ações: Concluídas vs. Recorrentes" headerIcon={<History className="h-4 w-4" />}>
        {isLoading ? (
          <p className="text-xs font-semibold text-muted-foreground py-8 text-center">Carregando...</p>
        ) : overallActionsTotal === 0 ? (
          <p className="text-xs font-semibold text-muted-foreground py-8 text-center">
            Sem itens de ação nas últimas retros dessa squad.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/10 rounded-xl border border-emerald-500/30">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
              </div>
              <div>
                <p className="text-lg font-bold text-foreground leading-none">{completionRate}%</p>
                <p className="text-xs font-semibold text-muted-foreground">
                  {overallActionsDone} de {overallActionsTotal} ações concluídas ({summaries.length} retros)
                </p>
              </div>
            </div>

            {recurring.length > 0 && (
              <div className="space-y-1.5 pt-3 border-t border-border">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Temas recorrentes
                </p>
                {recurring.map(r => (
                  <div key={`${r.carriedFromBoardId}|${r.content}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-foreground">{r.content}</span>
                    <span className="shrink-0 font-bold text-amber-700 dark:text-amber-300">{r.carryCount}x</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </WidgetCard>
    </div>
  );
}
