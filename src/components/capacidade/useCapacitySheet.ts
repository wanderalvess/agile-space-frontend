'use client';

import { useCallback, useMemo, useState, type RefObject } from 'react';
import { useSquadStore } from '@/store/useSquadStore';
import { useToast } from '@/hooks/use-toast';
import type { SquadMember } from '@/lib/types';
import type { CapacityRule } from '@/lib/roster/calc';
import { decodeCsvBytes, downloadTextFile, type CsvDelimiter } from '@/lib/roster/csv';
import {
  buildCapacitySheetCsv,
  buildCapacityTemplateCsv,
  buildSheetWrites,
  countByStatus,
  parseCapacitySheet,
  type SheetRow,
  type SheetRowStatus,
} from '@/lib/roster/capacity-sheet';

/**
 * Planilha de cargas já calculadas: baixar o modelo, importar com PRÉVIA e exportar. Importar só lê o arquivo; nada
 * vai ao servidor até "Gravar as alteradas", e só as linhas "Alterada" são enviadas (pelo endpoint de membros em lote,
 * que o servidor restringe à liderança da squad).
 */
export function useCapacitySheet(args: { squadId: string; members: SquadMember[]; rule: CapacityRule; inputRef: RefObject<HTMLInputElement | null> }) {
  const { squadId, members, rule, inputRef } = args;
  const { toast } = useToast();
  const batchUpdateMembers = useSquadStore((s) => s.batchUpdateMembers);

  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [blank, setBlank] = useState(0);
  const [delimiter, setDelimiter] = useState<CsvDelimiter>(';');
  const [filter, setFilter] = useState<SheetRowStatus | null>(null);
  const [applying, setApplying] = useState(false);

  const pickFile = useCallback(() => inputRef.current?.click(), [inputRef]);

  const onFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = ''; // permite escolher o mesmo arquivo de novo depois de corrigi-lo
      if (!file) return;
      try {
        const result = parseCapacitySheet(decodeCsvBytes(await file.arrayBuffer()), members, rule);
        if (!result || result.rows.length === 0) {
          toast({ title: 'Planilha sem dados', description: 'Use o modelo: cabeçalho e ao menos uma linha de pessoa.', variant: 'destructive' });
          return;
        }
        setRows(result.rows);
        setBlank(result.blank);
        setDelimiter(result.delimiter);
        setFileName(file.name);
        setFilter(null);
        setOpen(true);
      } catch {
        toast({ title: 'Erro na leitura', description: 'Não foi possível ler o arquivo CSV.', variant: 'destructive' });
      }
    },
    [members, rule, toast],
  );

  const counts = useMemo(() => countByStatus(rows), [rows]);
  const visibleRows = useMemo(() => (filter ? rows.filter((r) => r.status === filter) : rows), [rows, filter]);

  const close = useCallback(() => {
    setOpen(false);
    setRows([]);
    setFileName('');
    setFilter(null);
  }, []);

  const downloadTemplate = useCallback(() => downloadTextFile('modelo_capacidade.csv', buildCapacityTemplateCsv()), []);

  const exportSheet = useCallback(() => {
    if (members.length === 0) {
      toast({ title: 'Sem dados', description: 'Nenhuma pessoa para exportar.', variant: 'destructive' });
      return;
    }
    downloadTextFile(`capacidade_${squadId}_${new Date().toISOString().split('T')[0]}.csv`, buildCapacitySheetCsv(members, rule));
    toast({ title: 'Exportação concluída', description: `Planilha com ${members.length} ${members.length === 1 ? 'pessoa' : 'pessoas'}.` });
  }, [members, rule, squadId, toast]);

  const confirm = useCallback(async () => {
    const writes = buildSheetWrites(rows, rule);
    if (writes.length === 0) return;
    setApplying(true);
    try {
      await batchUpdateMembers(squadId, writes);
      toast({ title: 'Capacidade atualizada', description: `${writes.length} ${writes.length === 1 ? 'pessoa alterada' : 'pessoas alteradas'}. As demais linhas não foram gravadas.` });
      close();
    } catch (err: unknown) {
      toast({ title: 'Erro ao gravar', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    } finally {
      setApplying(false);
    }
  }, [rows, rule, batchUpdateMembers, squadId, toast, close]);

  return {
    pickFile, onFileChange, open, close, fileName, rows, blank, delimiter,
    counts, filter, setFilter, visibleRows, applying, confirm, downloadTemplate, exportSheet,
  };
}
