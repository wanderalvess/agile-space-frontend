'use client';

import { cn } from '@/lib/utils';
import { useOpenProfile } from './open-profile';

/**
 * "Conectar o meu Jira": abre o perfil já na linha do Jira. Serve aos avisos de "o portal não sabe qual é a sua conta no
 * Jira" (lembretes, Meu trabalho, aviso dos seus itens): ao conectar e sincronizar ali, a conta fica gravada no login.
 * Antes esses avisos mandavam para "Configurações", que só tinha o tema.
 */
export function ConnectJiraLink({ className, children = 'Conectar o meu Jira' }: { className?: string; children?: string }) {
  const openProfile = useOpenProfile();
  return (
    <button
      type="button"
      onClick={() => openProfile('jira')}
      className={cn('font-semibold text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
    >
      {children}
    </button>
  );
}
