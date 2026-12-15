'use client';

import React from 'react';
import { CloudDownload } from 'lucide-react';
import { JiraProfieldsImport } from '@/components/jira/JiraProfieldsImport';
import { PAGE_CARD } from '@/components/page';
import { IconTile } from '@/components/room-kit';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

// Gestão de roster/membros de squad mudou de casa: agora vive em /squad/pessoas,
// com gate de negócio (Agile Master/Tech Lead/etc), não mais atrás do admin de
// sistema. Aqui fica só a importação do Jira, a MESMA do onboarding e do Resumo da squad
// (Profields: projeto, pessoas e papéis, com prévia antes de gravar). Havia um segundo
// importador só do Admin, que gravava o roster sem passar pelo cadastro do time.
// O título da aba vem do cabeçalho do admin; este componente só traz o conteúdo.
export function GovernanceHub() {
  const { toast } = useToast();

  return (
    <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
      <section className={cn(PAGE_CARD, 'overflow-clip')} aria-label="Importar squads do Jira">
        <header className="flex flex-wrap items-center gap-3.5 border-b border-border px-6 py-4">
          <IconTile icon={CloudDownload} />
          <div className="flex min-w-0 flex-1 basis-[14rem] flex-col">
            <h2 className="text-lg font-bold tracking-tight text-foreground">Importar squads do Jira</h2>
            <p className="text-[13px] text-muted-foreground">Usa o seu token pessoal. Nada é gravado até você conferir a prévia.</p>
          </div>
        </header>
        <div className="p-6">
          <JiraProfieldsImport
            onImported={({ importedProjects, notImportedKeys }) => {
              toast({
                title: importedProjects.length > 1 ? `${importedProjects.length} squads importadas` : `${importedProjects[0]?.id ?? 'Squad'} importada`,
                description: notImportedKeys.length > 0 ? `Sem importar: ${notImportedKeys.join(', ')}.` : 'Pessoas e papéis vieram do Jira.',
              });
            }}
          />
        </div>
      </section>
    </div>
  );
}
