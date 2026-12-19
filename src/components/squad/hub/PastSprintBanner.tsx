'use client';

import { History } from 'lucide-react';
import { ModalButton } from '@/components/room-kit';
import type { HubTab } from '@/lib/squad-hub';

/** O que a sprint escolhida muda em cada aba: a pessoa sabe o que está vendo sem procurar o seletor. */
export function pastSprintText(tab: HubTab, sprintName: string): string {
  const name = sprintName.trim();
  const sprint = name ? `a ${name}` : 'uma sprint encerrada';
  const seeing = name ? `Você está vendo a ${name}, já encerrada.` : 'Você está vendo uma sprint encerrada.';
  switch (tab) {
    case 'quadro':
      return `O Quadro mostra sempre a sprint atual do Jira. As outras abas estão n${sprint}.`;
    case 'metricas':
      return `As perguntas sobre o ritmo do time mostram ${sprint}. As que têm seletor próprio seguem a escolha delas.`;
    case 'resumo':
      return `${seeing} Saúde da sprint, ações e Meu painel valem só para a sprint atual.`;
    default:
      return seeing;
  }
}

/**
 * Faixa no topo de todas as abas do hub quando uma sprint encerrada foi escolhida. A escolha vale para o hub
 * inteiro, mas o seletor só aparece no Resumo e no Cronograma: sem esta faixa, a pessoa via a sprint antiga nas
 * Métricas sem saber e sem ter como voltar.
 */
export function PastSprintBanner({ tab, sprintName, onBack }: { tab: HubTab; sprintName: string; onBack: () => void }) {
  return (
    <section
      role="status"
      aria-label="Sprint encerrada em tela"
      className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-[13px]"
    >
      <History className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" strokeWidth={1.5} aria-hidden="true" />
      <p className="min-w-0 flex-1 font-semibold text-foreground">{pastSprintText(tab, sprintName)}</p>
      <ModalButton variant="secondary" onClick={onBack}>
        Voltar à sprint atual
      </ModalButton>
    </section>
  );
}
