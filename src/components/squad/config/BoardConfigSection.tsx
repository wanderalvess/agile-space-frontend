'use client';

/**
 * Configurações › Quadro: filtros rápidos, raias e limites de WIP do quadro Scrum. A configuração é SEMPRE da squad
 * (servidor); o que ficou guardado só neste navegador pode ser enviado para a squad por um botão.
 */

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/page';
import { LoadingSkeleton } from '@/components/page/States';
import { ModalButton } from '@/components/room-kit';
import { BoardConfigModal } from '@/components/squad/BoardConfigModal';
import { Card } from '@/components/ui/card';
import {
  EMPTY_GREENHOPPER_DATA,
  fetchGreenhopperWorkData,
  fetchScrumBoards,
  type GreenhopperWorkData,
} from '@/services/greenhopperService';
import {
  applyBoardConfig,
  boardConfigApi,
  readLegacyBoardConfig,
  type BoardConfig,
  type BoardConfigPatch,
  type SwimlaneStrategy,
} from '@/lib/squad-board-config';
import { describeParts, legacyOnlyParts } from './board-config-migration';
import { useBoardConfigSave } from './useBoardConfigSave';
import { useResetKey, useSquadConfigData } from './useSquadConfigData';
import { useOpenProfile } from '@/components/profile/open-profile';

type Phase = 'loading' | 'ready' | 'no-jira' | 'no-board' | 'error';

export function BoardConfigSection() {
  const { squadId, config, jiraSettings, loadFailed } = useSquadConfigData();
  const save = useBoardConfigSave(squadId);
  const openProfile = useOpenProfile();
  const [resetKey, reset] = useResetKey();
  const [phase, setPhase] = useState<Phase>('loading');
  const [data, setData] = useState<GreenhopperWorkData>(EMPTY_GREENHOPPER_DATA);
  const [shared, setShared] = useState<BoardConfig | null>(null);
  const [boardId, setBoardId] = useState<number | string>('');
  const [legacy, setLegacy] = useState<BoardConfigPatch>({});
  const [migrating, setMigrating] = useState(false);

  const domain = config?.jiraDomain || jiraSettings?.domain || '';
  const token = jiraSettings?.token || '';
  const projectKey = config?.jiraProjectKey || squadId;
  const configuredBoard = config?.rapidViewId || '';

  useEffect(() => {
    if (!squadId) return;
    // Sem isto a tela ficava em "Carregando" para sempre quando a configuração da squad não vinha.
    if (loadFailed) { setPhase('error'); return; }
    if (!config) { setPhase('loading'); return; }
    if (!domain || !token) { setPhase('no-jira'); return; }
    let alive = true;
    setPhase('loading');
    (async () => {
      try {
        const remote = await boardConfigApi.get(squadId);
        let id: number | string = configuredBoard;
        if (!id) {
          const boards = await fetchScrumBoards({ domain, token, projectKey });
          id = boards[0]?.id ?? '';
        }
        if (!id) { if (alive) setPhase('no-board'); return; }
        const live = await fetchGreenhopperWorkData({ domain, token, rapidViewId: id, selectedProjectKey: projectKey });
        if (!alive) return;
        if (live.isFallback) { setPhase('error'); return; }
        const local = readLegacyBoardConfig(squadId);
        setShared(remote);
        setLegacy(legacyOnlyParts(remote, local));
        setBoardId(id);
        setData(applyBoardConfig(live, { ...local, ...stripNull(remote) }));
        setPhase('ready');
      } catch {
        if (alive) setPhase('error');
      }
    })();
    return () => { alive = false; };
  }, [squadId, config, domain, token, projectKey, configuredBoard, resetKey, loadFailed]);

  const strategy: SwimlaneStrategy = shared?.swimlaneStrategy ?? readLegacyBoardConfig(squadId).swimlaneStrategy ?? 'queries';

  const onSaveAll = useCallback(
    async ({ quickFilters, columns, swimlanes, strategy: next }: { quickFilters: BoardConfig['quickFilters']; columns: { id: string | number; min?: number | null; max?: number | null }[]; swimlanes: BoardConfig['swimlanes']; strategy: string }) => {
      const saved = await save({
        quickFilters,
        swimlanes,
        swimlaneStrategy: next as SwimlaneStrategy,
        columns: columns.map((c) => ({ id: c.id, min: c.min ?? null, max: c.max ?? null })),
      });
      if (saved) reset();
    },
    [save, reset],
  );

  const migrate = async () => {
    setMigrating(true);
    try {
      const saved = await save(legacy);
      if (saved) reset();
    } finally {
      setMigrating(false);
    }
  };

  const pending = useMemo(() => describeParts(legacy), [legacy]);

  return (
    <>
      <PageHeader title="Quadro" />
      {phase === 'loading' && <LoadingSkeleton variant="cards" rows={2} label="Carregando o quadro do Jira" />}
      {phase === 'no-jira' && (
        <Notice>
          Conecte o seu Jira para configurar o quadro.{' '}
          <button type="button" onClick={() => openProfile('jira')} className="font-semibold text-primary hover:underline">Informar o token no meu perfil</button>
        </Notice>
      )}
      {phase === 'no-board' && (
        <Notice>
          Não encontrei um quadro Scrum para este projeto. Informe o número do quadro em{' '}
          <Link href="/squad/configuracoes/jira" className="font-semibold text-primary hover:underline">Configurações › Jira</Link> (Opções avançadas).
        </Notice>
      )}
      {phase === 'error' && (
        <Notice>
          Não foi possível carregar o quadro do Jira agora. Confira a conexão em{' '}
          <Link href="/squad/configuracoes/jira" className="font-semibold text-primary hover:underline">Configurações › Jira</Link> e tente de novo.
        </Notice>
      )}
      {phase === 'ready' && (
        <>
          {pending && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm" role="status">
              <p className="max-w-2xl text-muted-foreground">
                Este navegador guarda uma personalização que a squad ainda não tem ({pending}). Envie para a squad para que todos vejam.
              </p>
              <ModalButton variant="primary" onClick={() => void migrate()} disabled={migrating}>
                {migrating ? 'Enviando…' : 'Enviar para a squad'}
              </ModalButton>
            </Card>
          )}
          <BoardConfigModal
            key={`${squadId}-${boardId}-${resetKey}`}
            inline
            open
            onOpenChange={reset}
            columns={data.columnsData.columns}
            issues={data.issuesData.issues}
            quickFilters={data.quickFiltersData.quickFilters}
            swimlanes={data.swimlanesData.swimlanes}
            swimlaneStrategy={strategy}
            rapidViewId={boardId}
            boardName={data.boardName}
            initialTab="filters"
            onSaveAll={(cfg) => void onSaveAll(cfg)}
          />
        </>
      )}
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <Card className="p-5 text-sm text-muted-foreground" role="status">{children}</Card>;
}

function stripNull(c: BoardConfig | null): BoardConfig {
  const out: BoardConfig = {};
  if (!c) return out;
  if (c.quickFilters) out.quickFilters = c.quickFilters;
  if (c.swimlanes) out.swimlanes = c.swimlanes;
  if (c.swimlaneStrategy) out.swimlaneStrategy = c.swimlaneStrategy;
  if (c.columns) out.columns = c.columns;
  return out;
}
