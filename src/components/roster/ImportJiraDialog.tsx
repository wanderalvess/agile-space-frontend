'use client';

import { CloudDownload } from 'lucide-react';
import { Modal } from '@/components/room-kit';
import { JiraProfieldsImport } from '@/components/jira/JiraProfieldsImport';
import { invalidateTeamAvatars } from '@/hooks/useTeamAvatars';

interface ImportJiraDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  squadId: string;
  /** Depois de importar: o Time se relê. */
  onImported: (projectId: string) => void;
}

/** Importar do Jira (Pessoas › Time): traz projeto, pessoas e papéis do Profields, com prévia antes de gravar. */
export function ImportJiraDialog({ open, onOpenChange, squadId, onImported }: ImportJiraDialogProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      className="sm:max-w-4xl"
      icon={CloudDownload}
      title={`Importar a ${squadId} do Jira`}
      description="Traz projeto, pessoas e papéis do Profields. Nada é gravado até você conferir a prévia."
    >
      <JiraProfieldsImport
        initialProjectKey={squadId}
        onImported={({ project }) => {
          onOpenChange(false);
          invalidateTeamAvatars(project.id);
          onImported(project.id);
        }}
      />
    </Modal>
  );
}
