'use client';

/**
 * Cabeçalho único da área Squad: uma linha de identidade (ícone, nome da squad, sprint) e três controles iguais em
 * todas as abas: o seletor de sprint (quando faz sentido), UM botão Sincronizar e o menu "Mais ações".
 */

import { useState, type ReactNode } from 'react';
import { CloudDownload, MoreHorizontal, Network, Plug, RefreshCw, RotateCcw, Settings2 } from 'lucide-react';
import { useImportOtherSquad } from '@/components/squad/shell/ImportOtherSquad';
import { ModuleIntegrationDialog } from '@/components/shared/ModuleIntegrationDialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export interface SquadHeaderProps {
  squadName: string;
  /** "Sprint 12 · 01/12 a 15/12 · dia 3 de 10" */
  subtitle?: string;
  /** O seletor de sprint, quando a aba o usa. */
  sprintControl?: ReactNode;
  /** "Sincronizado há 12 h" */
  syncLabel: string;
  onSync: () => void;
  isSyncing: boolean;
  /** Impede sincronizar (vendo uma sprint encerrada). */
  syncDisabled?: boolean;
  syncDisabledHint?: string;
  /** "Ressincronizar a sprint": só liderança e só em sprint encerrada. */
  onResync?: () => void;
  isResyncing?: boolean;
  /** "Conectar o meu Jira": quem não lidera não tem a aba Configurações. */
  onConnectJira?: () => void;
  /** Esconde a ação de integração quando o módulo não tem catálogo. */
  hideIntegration?: boolean;
}

export function SquadHeader({
  squadName, subtitle, sprintControl, syncLabel, onSync, isSyncing, syncDisabled, syncDisabledHint,
  onResync, isResyncing, onConnectJira, hideIntegration,
}: SquadHeaderProps) {
  const [integrationOpen, setIntegrationOpen] = useState(false);
  const importOther = useImportOtherSquad();
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
          <Network className="h-5 w-5" strokeWidth={1.5} />
        </span>
        <div className="flex min-w-0 flex-col">
          <h1 className="truncate font-headline text-[18px] font-semibold leading-tight text-foreground">{squadName || 'Squad'}</h1>
          {subtitle && <p className="truncate text-[13px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {sprintControl}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSync}
          disabled={isSyncing || syncDisabled}
          title={syncDisabled ? syncDisabledHint : 'Sincronizar os dados da squad agora com o Jira'}
          aria-label="Sincronizar com o Jira"
          className="gap-2 max-sm:min-h-11"
        >
          <RefreshCw className={isSyncing ? 'h-4 w-4 animate-spin motion-reduce:animate-none' : 'h-4 w-4'} strokeWidth={1.5} aria-hidden="true" />
          Sincronizar
        </Button>
        <span role="status" className="max-sm:order-last max-sm:basis-full text-[13px] text-muted-foreground">{isSyncing ? 'Sincronizando…' : syncLabel}</span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" aria-label="Mais ações" className="px-2.5 max-sm:min-h-11">
              <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!hideIntegration && (
              <DropdownMenuItem onSelect={() => setIntegrationOpen(true)} className="gap-2">
                <Plug className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> API &amp; MCP
              </DropdownMenuItem>
            )}
            {onResync && (
              <DropdownMenuItem onSelect={onResync} disabled={isResyncing} className="gap-2">
                <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Ressincronizar a sprint
              </DropdownMenuItem>
            )}
            {importOther.canImport && (
              <DropdownMenuItem onSelect={importOther.openDialog} className="gap-2">
                <CloudDownload className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Importar outra squad do Jira
              </DropdownMenuItem>
            )}
            {onConnectJira && (
              <DropdownMenuItem onSelect={onConnectJira} className="gap-2">
                <Settings2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Conectar o meu Jira
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ModuleIntegrationDialog moduleId="squad" open={integrationOpen} onOpenChange={setIntegrationOpen} />
      {importOther.dialog}
    </header>
  );
}
