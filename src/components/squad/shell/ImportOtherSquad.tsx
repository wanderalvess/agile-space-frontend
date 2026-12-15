'use client';

/**
 * "Importar outra squad do Jira": atalho do cabeçalho da squad (menu ⋯) e do seletor de squad do topo.
 * Só Agile Master, People Lead e administrador veem. A chave do projeto vem vazia: a pessoa digita a da squad nova.
 */

import { useCallback, useMemo, useState } from 'react';
import { CloudDownload } from 'lucide-react';
import { JiraProfieldsImport } from '@/components/jira/JiraProfieldsImport';
import { useSquadSwitcher } from '@/components/layout/useSquadSwitcher';
import { Modal } from '@/components/room-kit';
import { useUserContext } from '@/context/UserContext';
import { useToast } from '@/hooks/use-toast';
import { invalidateTeamAvatars } from '@/hooks/useTeamAvatars';
import { canImportSquads } from '@/lib/squad-import-access';

export function useImportOtherSquad() {
  const { userProfile } = useUserContext();
  const { squads } = useSquadSwitcher();
  const [open, setOpen] = useState(false);

  const canImport = useMemo(
    () => canImportSquads({ isAdmin: userProfile?.role?.toLowerCase() === 'admin', roleNames: squads.map((s) => s.roleName) }),
    [userProfile?.role, squads],
  );
  const openDialog = useCallback(() => setOpen(true), []);

  return { canImport, openDialog, dialog: canImport ? <ImportOtherSquadDialog open={open} onOpenChange={setOpen} /> : null };
}

export function ImportOtherSquadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      className="sm:max-w-4xl"
      icon={CloudDownload}
      title="Importar outra squad do Jira"
      description="Digite a chave do projeto da squad. Traz projeto, pessoas e papéis do Profields. Nada é gravado até você conferir a prévia."
    >
      <JiraProfieldsImport
        onImported={({ importedProjects, notImportedKeys }) => {
          onOpenChange(false);
          importedProjects.forEach((p) => invalidateTeamAvatars(p.id));
          toast({
            title: importedProjects.length > 1 ? `${importedProjects.length} squads importadas` : `${importedProjects[0]?.id ?? 'Squad'} importada`,
            description: notImportedKeys.length > 0 ? `Sem importar: ${notImportedKeys.join(', ')}.` : 'Pessoas e papéis vieram do Jira.',
          });
        }}
      />
    </Modal>
  );
}
