'use client';

import { ChatWebhookCard } from './ChatWebhookCard';
import { myChatApi } from './notification-preferences-api';

/**
 * "Meu Google Chat": cada pessoa liga um espaço do Google Chat só dela para receber também ali os seus avisos pessoais
 * (lembretes pessoais e discrepâncias da sprint). O sino continua.
 */
export function MyChatSettings() {
  return (
    <ChatWebhookCard
      api={myChatApi}
      title="Meu Google Chat"
      description="Receba também no Google Chat os avisos que são só seus (lembretes pessoais, discrepâncias da sprint e o seu resumo do ano). O sino continua. Cada pessoa liga o seu espaço."
      note="Use um espaço só seu (crie um no Google Chat sem convidar ninguém). Quem estiver no espaço vê a chave e o título dos seus itens fora do normal."
      removedText="Webhook removido. Os avisos seguem no sino."
    />
  );
}
