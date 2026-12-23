'use client';

import { useEffect, useState } from 'react';
import { useUserContext } from '@/context/UserContext';
import { useToast } from '@/hooks/use-toast';
import { useProfilePhoto } from '@/hooks/useProfilePhoto';
import { isUserLeadershipOrAdmin } from '@/lib/dashboard-roles';
import { IdentityHero } from './IdentityHero';
import { RowAppearance } from './RowAppearance';
import { RowCargo } from './RowCargo';
import { RowJira } from './RowJira';
import { RowPassword } from './RowPassword';
import { RowSquads } from './RowSquads';
import { takeProfileRow, type ProfileRowId } from './open-profile';
import { useJiraConnection } from './useJiraConnection';
import { useMyLinks } from './useMyLinks';

export interface ProfileSheetProps {
  /** Chamado quando um link da ficha leva para outra tela (o modal fecha). */
  onNavigate?: () => void;
  /** Foto, nome ou sincronização do Jira em andamento: o modal não fecha no meio. */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * A ficha "Minha identidade": avatar, nome editável e e-mail no topo; abaixo, Cargo, Squads, Jira, Senha e Aparência,
 * que abrem ali mesmo (uma por vez). Tudo salva na hora. É a mesma no modal do perfil e em Meu espaço › Conta › Perfil,
 * para a conta ter um lugar só. Projeto, squad e papel não se escolhem aqui: o vínculo nasce por Jira, convite ou pedido.
 */
const NOOP = () => {};

export function ProfileSheet({ onNavigate = NOOP, onBusyChange }: ProfileSheetProps) {
  const { toast } = useToast();
  const { userProfile, updateProfile, mustOnboard, legacyOnly } = useUserContext();
  // Quem abriu o perfil por um motivo (ex.: falta o token do Jira) já encontra a linha aberta.
  const [openRow, setOpenRow] = useState<ProfileRowId | null>(() => takeProfileRow());
  const [heroBusy, setHeroBusy] = useState(false);

  const email = userProfile?.email || '';
  const name = userProfile?.name || '';
  const userStoreId = userProfile?.id || userProfile?.email;
  const canChangePassword = !!userProfile && !userProfile.isGuest;

  const { links, active: activeLink, activate, switchingTo, canSwitch } = useMyLinks();
  const jira = useJiraConnection({ isOpen: true, userStoreId, userId: userProfile?.id, currentJiraAccountId: userProfile?.jiraAccountId });

  // Foto do Jira: da importação do time, da última sincronização ou da sincronização feita agora.
  const { photo, reportBroken, available: photoAvailable, photoOff, setPhotoOff, hasUploaded } = useProfilePhoto({
    jiraAvatarUrls: jira.account?.avatarUrls,
    jiraAccountId: jira.account?.accountId,
  });

  const busy = heroBusy || jira.syncing;
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const toggle = (id: ProfileRowId) => setOpenRow((cur) => (cur === id ? null : id));

  // Só o nome é da pessoa: papel e squad seguem os do vínculo (o contexto reenvia os valores atuais).
  const saveName = async (next: string) => {
    // Salva na hora e a ficha continua aberta: sem isso o contexto fechava o modal ao gravar o nome.
    await updateProfile({ name: next }, { keepOpen: true });
  };

  // O botão "Usar o nome do Jira" não tem campo onde mostrar o erro: avisa por toast.
  const adoptJiraName = async (next: string) => {
    try {
      await saveName(next);
    } catch {
      toast({ title: 'Não foi possível salvar o nome', description: 'Tente de novo em instantes.', variant: 'destructive' });
    }
  };

  // O cargo da administração (lib/cargo.ts): o mesmo em todas as telas.
  const roleOfPerson = userProfile?.cargo || '';

  return (
    <>
      <IdentityHero
        userId={userProfile?.id}
        name={name}
        email={email}
        photo={photo}
        onPhotoError={reportBroken}
        hasUploaded={hasUploaded}
        photoAvailable={photoAvailable}
        photoOff={photoOff}
        onPhotoOff={setPhotoOff}
        onSaveName={saveName}
        onBusyChange={setHeroBusy}
      />
      <div>
        <RowCargo
          open={openRow === 'cargo'}
          onToggle={() => toggle('cargo')}
          cargo={roleOfPerson}
          email={email}
          name={name}
          squad={activeLink?.id}
          leadership={!!activeLink?.leadership || isUserLeadershipOrAdmin(roleOfPerson)}
          onNavigate={onNavigate}
        />
        <RowSquads
          open={openRow === 'squads'}
          onToggle={() => toggle('squads')}
          links={links}
          active={activeLink}
          canSwitch={canSwitch}
          switchingTo={switchingTo}
          onActivate={(link) => void activate(link)}
          email={email}
          mustOnboard={mustOnboard}
          legacyOnly={legacyOnly}
          onNavigate={onNavigate}
        />
        <RowJira open={openRow === 'jira'} onToggle={() => toggle('jira')} jira={jira} currentName={name} onUseJiraName={(n) => void adoptJiraName(n)} />
        {canChangePassword && <RowPassword open={openRow === 'senha'} onToggle={() => toggle('senha')} />}
        <RowAppearance open={openRow === 'aparencia'} onToggle={() => toggle('aparencia')} />
      </div>
    </>
  );
}
