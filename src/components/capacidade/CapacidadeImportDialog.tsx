'use client';

import { CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { Modal, ModalButton } from '@/components/room-kit';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SHEET_STATUS_LABEL, type SheetRow, type SheetRowStatus } from '@/lib/roster/capacity-sheet';
import { formatHours } from '@/lib/roster/numbers';
import { cn } from '@/lib/utils';
import type { useCapacitySheet } from './useCapacitySheet';

const STATUS_ORDER: SheetRowStatus[] = ['changed', 'unchanged', 'invalid', 'notFound', 'duplicate'];

function StatusBadge({ status }: { status: SheetRowStatus }) {
  const tone =
    status === 'changed'
      ? 'default'
      : status === 'unchanged'
        ? 'outline'
        : status === 'invalid' || status === 'notFound'
          ? 'destructive'
          : 'secondary';
  return <Badge variant={tone}>{SHEET_STATUS_LABEL[status]}</Badge>;
}

function FilterPill({ active, label, count, onClick }: { active: boolean; label: string; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent',
      )}
    >
      {label} <span className="tabular-nums">{count}</span>
    </button>
  );
}

function rowKey(r: SheetRow) {
  return r.line;
}

/** Prévia da planilha: nada é gravado até "Gravar as alteradas". Só as linhas "Alterada" vão para o servidor. */
export function CapacidadeImportDialog({ sheet }: { sheet: ReturnType<typeof useCapacitySheet> }) {
  const { counts, filter } = sheet;
  return (
    <Modal
      open={sheet.open}
      onOpenChange={(o) => { if (!o) sheet.close(); }}
      size="lg"
      icon={FileSpreadsheet}
      title="Prévia da planilha de capacidade"
      description="Confira antes de gravar. A pessoa é casada só pela conta do Jira ou pelo e-mail, nunca pelo nome, e a importação não cria ninguém."
      preventClose={sheet.applying}
      footerStart={<ModalButton variant="ghost" onClick={sheet.downloadTemplate}>Baixar modelo</ModalButton>}
      footer={
        <>
          <ModalButton disabled={sheet.applying} onClick={sheet.close}>Cancelar</ModalButton>
          <ModalButton variant="primary" disabled={sheet.applying || counts.changed === 0} onClick={() => void sheet.confirm()}>
            <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            {sheet.applying ? 'Gravando…' : `Gravar as alteradas (${counts.changed})`}
          </ModalButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          {sheet.fileName} · {sheet.rows.length} {sheet.rows.length === 1 ? 'linha' : 'linhas'}
          {sheet.blank > 0 && ` (${sheet.blank} em branco ignoradas)`} · separador {sheet.delimiter} · só as linhas &ldquo;Alterada&rdquo; são gravadas
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_ORDER.map((s) => (
            <FilterPill
              key={s}
              active={filter === s}
              label={SHEET_STATUS_LABEL[s]}
              count={counts[s]}
              onClick={() => sheet.setFilter(filter === s ? null : s)}
            />
          ))}
        </div>
        <div className="max-h-[340px] overflow-y-auto rounded-lg border border-border">
          <Table aria-label="Linhas da planilha">
            <TableHeader>
              <TableRow>
                <TableHead>Linha</TableHead>
                <TableHead>ID da conta / e-mail</TableHead>
                <TableHead>Nome na planilha</TableHead>
                <TableHead className="text-right">Horas hoje</TableHead>
                <TableHead className="text-right">Horas na planilha</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sheet.visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">Nenhuma linha nesta situação.</TableCell>
                </TableRow>
              ) : (
                sheet.visibleRows.map((r) => (
                  <TableRow key={rowKey(r)}>
                    <TableCell className="tabular-nums text-muted-foreground">{r.line}</TableCell>
                    <TableCell className="max-w-[200px] truncate" title={r.jiraAccountId || r.email}>{r.jiraAccountId || r.email || '—'}</TableCell>
                    <TableCell className="max-w-[160px] truncate">{r.name || '—'}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{r.currentHours === undefined ? '—' : `${formatHours(r.currentHours)}h`}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">{r.hoursText || '—'}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={r.status} />
                        {r.reason && <span className="max-w-[260px] text-xs text-muted-foreground">{r.reason}</span>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </Modal>
  );
}
