'use client';

import * as React from 'react';
import { GitMerge, Save, Trash2 } from 'lucide-react';
import { InitialsAvatar } from '@/components/common/InitialsAvatar';
import { Badge } from '@/components/ui/badge';
import { IconButton, ModalButton } from '@/components/room-kit';
import type { SquadMember } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { useMemberEdits } from './hooks/useMemberEdits';
import { baseRoleOf } from './hooks/useMemberEdits';
import { RoleSelect } from './RoleSelect';
import { ICON_STROKE, ROSTER_CARD, ROSTER_GRID_COLS } from './styles';

const COLUMNS = ['Pessoa', 'Papel', 'Situação'];

/** Rótulo que só aparece quando a linha vira cartão (abaixo de 1280 px); no desktop a coluna tem cabeçalho. */
function CellLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-xs font-semibold text-muted-foreground xl:hidden">{children}</span>;
}

interface RosterTableProps {
  members: SquadMember[];
  isAdmin: boolean;
  canManageTeam: boolean;
  /** Liderança da squad: vê e-mail e as ações. Quem não lidera recebe do servidor só nome e papel e vê só isso. */
  isLeadership: boolean;
  edits: ReturnType<typeof useMemberEdits>;
  /** Linhas que são a mesma pessoa de outra: conta (sem caixa) ou e-mail iguais, nunca o nome. */
  duplicates: Record<string, SquadMember>;
  onUnify: (m: SquadMember, other: SquadMember) => void;
  onRemove: (m: SquadMember) => void;
  /** Estados vazios (time vazio, filtro sem resultado) entram no rodapé do cartão. */
  footer?: React.ReactNode;
}

export function RosterTable({ members, isAdmin, canManageTeam, isLeadership, edits, duplicates, onUnify, onRemove, footer }: RosterTableProps) {
  // Quem está no cadastro do projeto (tem papel no time) primeiro; quem veio só do Jira, num grupo à parte.
  const team = members.filter((m) => m.inTeam !== false);
  const outside = members.filter((m) => m.inTeam === false);
  const renderMember = (m: SquadMember) => (
    <div key={m.jiraAccountId} role="rowgroup" className="border-t border-border first:border-t-0 xl:first:border-t">
      <RosterRow
        m={m}
        isAdmin={isAdmin}
        canManageTeam={canManageTeam}
        isLeadership={isLeadership}
        edits={edits}
        duplicate={duplicates[m.jiraAccountId]}
        onUnify={onUnify}
        onRemove={onRemove}
      />
    </div>
  );
  return (
    <section aria-label="Integrantes da squad" className={cn(ROSTER_CARD, 'overflow-hidden')}>
      <div role="table" aria-label="Time da squad" aria-rowcount={members.length + 1}>
        <div role="row" className={cn('hidden items-center gap-3 bg-muted/60 px-5 py-3 text-xs font-bold leading-tight text-muted-foreground xl:grid', ROSTER_GRID_COLS)}>
          {COLUMNS.map((c) => (
            <span key={c} role="columnheader">{c}</span>
          ))}
          {isLeadership && <span role="columnheader" className="text-right">Ações</span>}
        </div>
        {team.map(renderMember)}
        {outside.length > 0 && (
          <div role="row" className="border-t border-border bg-muted/40 px-5 py-2.5">
            <p role="cell" className="text-xs text-muted-foreground">
              <span className="font-bold text-foreground">No Jira, sem papel no time ({outside.length})</span>
              {' · '}
              {canManageTeam
                ? 'Aparecem por serem responsáveis de tarefas. Escolha o papel e salve para incluir no time.'
                : 'Aparecem por serem responsáveis de tarefas, mas não têm papel no time.'}
            </p>
          </div>
        )}
        {outside.map(renderMember)}
      </div>
      {footer}
    </section>
  );
}

function RosterRow({
  m, isAdmin, canManageTeam, isLeadership, edits, duplicate, onUnify, onRemove,
}: Pick<RosterTableProps, 'isAdmin' | 'canManageTeam' | 'isLeadership' | 'edits' | 'onUnify' | 'onRemove'> & { m: SquadMember; duplicate?: SquadMember }) {
  const id = m.jiraAccountId;
  const draft = edits.draftOf(m);
  const saving = edits.savingId === id;
  const roleChanged = draft.role !== baseRoleOf(m);

  return (
    <div
      role="row"
      className={cn(
        'grid grid-cols-2 items-start gap-x-4 gap-y-3 px-4 py-3.5 transition-colors duration-fast hover:bg-muted/40 sm:grid-cols-3',
        'xl:items-center xl:gap-3 xl:px-5 xl:py-2.5',
        isLeadership ? ROSTER_GRID_COLS : 'xl:grid-cols-[minmax(0,1.6fr)_200px]'
      )}
    >
      <div role="cell" className="col-span-full flex min-w-0 items-center gap-2.5 xl:col-span-1">
        <InitialsAvatar name={m.displayName || id} email={isLeadership ? m.email : undefined} userId={isLeadership ? m.claimedByUid : undefined} className="h-8 w-8 text-xs" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold text-foreground" title={m.displayName}>{m.displayName}</span>
          {isLeadership && <span className="truncate text-xs text-muted-foreground" title={m.email || id}>{m.email || id}</span>}
        </div>
      </div>

      <div role="cell" className="flex min-w-0 flex-col gap-1">
        <CellLabel>Papel</CellLabel>
        <RoleSelect
          aria-label={`Papel de ${m.displayName}`}
          value={draft.role}
          onChange={(r) => edits.setRole(id, r)}
          isAdmin={isAdmin}
          editable={canManageTeam}
          className="w-full xl:w-[180px]"
        />
      </div>

      {isLeadership && (
        <div role="cell" className="flex flex-col gap-1">
          <CellLabel>Situação</CellLabel>
          {duplicate ? (
            <Badge variant="outline" className="w-fit border-amber-500/60 text-amber-700 dark:text-amber-300">Duplicada no time</Badge>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </div>
      )}

      {isLeadership && (
        <div role="cell" className="col-span-full flex flex-wrap items-center justify-end gap-1 xl:col-span-1 xl:flex-nowrap">
          {duplicate && (
            <ModalButton className="h-8 rounded-lg px-2.5 text-xs" onClick={() => onUnify(m, duplicate)}>
              <GitMerge className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Unificar
            </ModalButton>
          )}
          {canManageTeam && (
            <ModalButton variant="primary" className="h-8 rounded-lg px-2.5 text-xs" disabled={saving || !roleChanged} onClick={() => edits.saveRole(m)}>
              <Save className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} aria-hidden="true" />
              {saving ? 'Salvando…' : 'Salvar'}
            </ModalButton>
          )}
          {canManageTeam && (
            <IconButton
              size="sm"
              label={`Remover ${m.displayName} da squad`}
              icon={Trash2}
              className="border-transparent text-red-700 hover:bg-red-500/10 dark:text-red-300 xl:border-border"
              onClick={() => onRemove(m)}
            />
          )}
        </div>
      )}
    </div>
  );
}
