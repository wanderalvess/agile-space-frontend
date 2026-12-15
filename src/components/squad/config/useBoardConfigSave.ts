'use client';

/**
 * Grava a personalização do quadro NO SERVIDOR (vale para a squad inteira; só a liderança grava). Nunca cai para o
 * navegador: se o servidor recusa, a pessoa vê o motivo e nada muda.
 */

import { useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { boardConfigApi, clearLegacyBoardConfig, type BoardConfig, type BoardConfigPatch } from '@/lib/squad-board-config';

export function useBoardConfigSave(squadId: string) {
  const { toast } = useToast();
  return useCallback(
    async (patch: BoardConfigPatch): Promise<BoardConfig | null> => {
      try {
        const saved = await boardConfigApi.save(squadId, patch);
        clearLegacyBoardConfig(squadId, Object.keys(patch) as (keyof BoardConfig)[]);
        toast({
          title: 'Quadro salvo para a squad',
          description: 'Filtros, raias e limites de WIP agora valem para todos que abrem o quadro.',
        });
        return saved;
      } catch (err) {
        const status = (err as { status?: number })?.status;
        toast({
          title: 'Não foi possível salvar o quadro',
          description: status === 403
            ? 'Só a liderança da squad altera o quadro.'
            : err instanceof Error ? err.message : 'Tente de novo em instantes.',
          variant: 'destructive',
        });
        return null;
      }
    },
    [squadId, toast],
  );
}
