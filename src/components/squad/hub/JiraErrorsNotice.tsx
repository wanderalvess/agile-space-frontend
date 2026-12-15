'use client';

/**
 * Aviso simples no Resumo (só liderança): há envios ao Jira com erro. Leva para Configurações › Jira, onde fica a fila.
 * Falha ao consultar a fila = sem aviso (nunca atrapalha o Resumo). O cartão completo é da etapa do Resumo.
 */

import { useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Notice } from '@/components/home/Notice';
import { jiraPublishApi } from '@/app/room/jira-publish-api';
import { countByFilter } from '@/app/envios-jira/queue-helpers';

export function jiraErrorsText(count: number): string {
  return count === 1 ? '1 envio ao Jira deu erro.' : `${count} envios ao Jira deram erro.`;
}

export function JiraErrorsNotice({ squadId, enabled }: { squadId: string; enabled: boolean }) {
  const [state, setState] = useState<{ squadId: string; count: number } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!enabled || !squadId) return;
    let alive = true;
    jiraPublishApi
      .squadQueue(squadId)
      .then((queue) => { if (alive) setState({ squadId, count: countByFilter(queue.jobs).ERROR }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [enabled, squadId]);

  if (!enabled || !state || state.squadId !== squadId || state.count === 0 || dismissed) return null;
  return (
    <Notice
      compact
      variant="important"
      icon={CircleAlert}
      title={jiraErrorsText(state.count)}
      text="Veja o motivo e tente de novo."
      action={{ label: 'Abrir Configurações › Jira', href: '/squad/configuracoes/jira' }}
      dismissLabel="Dispensar aviso de envios com erro"
      onDismiss={() => setDismissed(true)}
    />
  );
}
