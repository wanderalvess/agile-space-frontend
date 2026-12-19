'use client';

import { Check } from 'lucide-react';
import { PAGE_CARD } from '@/components/page/styles';
import { ProfileSheet } from '@/components/profile/ProfileSheet';
import { cn } from '@/lib/utils';
import { WorkspaceSectionHeader } from './workspace-ui';

/**
 * Perfil no Meu espaço: a mesma ficha do "Meu perfil" do menu (nome, foto, cargo, squads, Jira, senha e aparência), para a
 * conta ter um lugar só. Antes esta aba tinha uma versão menor (só o nome) e mandava abrir o modal para o resto.
 */
export function ProfileSettings() {
  return (
    <div className="flex w-full flex-col gap-4">
      <WorkspaceSectionHeader title="Perfil" subtitle="Seu nome, foto, cargo, squads, conexão com o Jira, senha e aparência" />
      <section className={cn(PAGE_CARD, 'overflow-hidden rounded-3xl p-0')}>
        <ProfileSheet />
        <p role="status" className="flex items-center gap-2 border-t border-border px-6 py-4 text-[13px] text-muted-foreground max-sm:px-4">
          <Check aria-hidden="true" className="h-4 w-4 text-emerald-700 dark:text-emerald-400" strokeWidth={1.5} />
          As alterações são salvas na hora.
        </p>
      </section>
    </div>
  );
}
