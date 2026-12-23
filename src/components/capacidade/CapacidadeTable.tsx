'use client';

import { RotateCcw, Save } from 'lucide-react';
import { InitialsAvatar } from '@/components/common/InitialsAvatar';
import { DecimalInput } from '@/components/roster/DecimalInput';
import type { useMemberEdits } from '@/components/roster/hooks/useMemberEdits';
import { FIELD_32 } from '@/components/roster/styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { SquadMember } from '@/lib/types';
import {
  isMemberOverridden,
  memberSource,
  sprintHours,
  systemHoursOf,
  variationPercent,
  weeklyHours,
  type CapacityRule,
  type MemberSource,
} from '@/lib/roster/calc';
import { formatHours } from '@/lib/roster/numbers';
import { sheetRoleOf } from '@/lib/roster/capacity-sheet';

const SOURCE_LABEL: Record<MemberSource, string> = {
  IMPORTED: 'Planilha',
  MANAGER: 'Gestor',
  SYSTEM: 'Sugestão do sistema',
};

export interface CapacidadeTableProps {
  members: SquadMember[];
  rule: CapacityRule;
  edits: ReturnType<typeof useMemberEdits>;
  /** Pode gravar horas (o servidor confere de novo). */
  canEdit: boolean;
  /** Horas estimadas no Jira por pessoa (chave: conta do Jira). Ausente = ainda sem leitura. */
  loadHours?: Record<string, number>;
  /** Dias úteis da sprint atual, já sem feriados. Ausente = sprint padrão de 10 dias. */
  sprintWorkdays?: number;
}

/**
 * Capacidade por pessoa. Todos os papéis do time aparecem aqui, inclusive PL, PO, SME e Agile Master: quem não lança
 * horas continua podendo ter capacidade (a regra de "não lança horas" vale só no painel de horas do Acompanhamento).
 */
export function CapacidadeTable({ members, rule, edits, canEdit, loadHours, sprintWorkdays }: CapacidadeTableProps) {
  return (
    <Table aria-label="Capacidade por pessoa">
      <TableHeader>
        <TableRow>
          <TableHead>Pessoa</TableHead>
          <TableHead>Papel</TableHead>
          <TableHead className="text-right">Sugeridas (h/dia)</TableHead>
          <TableHead>Reais (h/dia)</TableHead>
          <TableHead className="text-right">Semana (h)</TableHead>
          <TableHead className="text-right">Sprint (h)</TableHead>
          <TableHead className="text-right">Variação</TableHead>
          <TableHead>Origem</TableHead>
          <TableHead className="text-right">Horas estimadas na sprint</TableHead>
          {canEdit && <TableHead className="text-right">Ações</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => {
          const draft = edits.draftOf(m);
          const suggested = systemHoursOf(m, rule);
          const real = draft.valid ? draft.capacity : suggested;
          const source = memberSource(m, real, suggested);
          const variation = variationPercent(real, suggested);
          const saving = edits.savingId === m.jiraAccountId;
          const load = loadHours?.[m.jiraAccountId];
          const sprint = sprintHours(real, sprintWorkdays);
          return (
            <TableRow key={m.jiraAccountId}>
              <TableCell>
                <div className="flex min-w-0 items-center gap-2.5">
                  <InitialsAvatar name={m.displayName || m.jiraAccountId} email={m.email} userId={m.claimedByUid} className="h-8 w-8 text-xs" />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-foreground" title={m.displayName}>{m.displayName}</span>
                    <span className="truncate text-xs text-muted-foreground">{m.email || m.jiraAccountId}</span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-sm">{sheetRoleOf(m)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{formatHours(suggested)}</TableCell>
              <TableCell>
                {canEdit ? (
                  <DecimalInput
                    aria-label={`Horas reais por dia de ${m.displayName}`}
                    value={draft.capacityText}
                    onValueChange={(t) => edits.setCapacityText(m.jiraAccountId, t)}
                    invalid={!draft.valid}
                    className={`${FIELD_32} w-20 tabular-nums`}
                  />
                ) : (
                  <span className="tabular-nums">{formatHours(real)}</span>
                )}
                {(canEdit ? draft.valid && draft.capacity === 0 : real === 0) && (
                  <span className="mt-0.5 block text-xs text-muted-foreground">fora desta sprint</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatHours(weeklyHours(real))}</TableCell>
              <TableCell className="text-right tabular-nums">{formatHours(sprint)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">
                {variation === 0 ? '—' : `${variation > 0 ? '+' : ''}${variation}%`}
              </TableCell>
              <TableCell>
                <Badge variant={isMemberOverridden(m, real, suggested) ? 'secondary' : 'outline'}>{SOURCE_LABEL[source]}</Badge>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {load === undefined ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <span className={load > sprint ? 'font-semibold text-destructive' : undefined} title="Horas estimadas no Jira para as tarefas da pessoa na sprint, contra a capacidade da sprint">
                    {formatHours(load)} / {formatHours(sprint)} h
                  </span>
                )}
              </TableCell>
              {canEdit && (
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    <Button size="sm" disabled={saving || !draft.dirty || !draft.valid} onClick={() => void edits.saveRow(m)}>
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      {saving ? 'Salvando…' : 'Salvar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Voltar ${m.displayName} para a hora sugerida`}
                      title="Voltar para a hora sugerida"
                      disabled={saving || !isMemberOverridden(m, real, suggested)}
                      onClick={() => void edits.restoreRow(m)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
