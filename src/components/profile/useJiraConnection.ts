'use client';

import { useEffect, useState } from 'react';
import { userApi } from '@/app/users/api';
import { useToast } from '@/hooks/use-toast';
import { useJiraSettings } from '@/hooks/useJiraSettings';
import { bestJiraAvatar, writeStoredProfilePhoto } from '@/lib/profile-photo';

/** Resposta do `/myself` do Jira que a tela usa. */
export interface JiraAccount {
  displayName?: string;
  name?: string;
  key?: string;
  accountId?: string;
  emailAddress?: string;
  timeZone?: string;
  avatarUrls?: Record<string, string | null | undefined>;
}

/** A identificação da pessoa no Jira, na mesma ordem que o servidor usa ao montar o time (JiraAdminService). */
export function jiraAccountIdOf(account: JiraAccount | null | undefined): string {
  return (account?.accountId || account?.name || account?.key || '').trim();
}

/**
 * Conexão com o Jira da pessoa (domínio, token pessoal, sincronização). A fonte única das credenciais é
 * `useJiraSettings` (localStorage por usuário + backend): o perfil é o único lugar onde o token se digita.
 * Conectar sempre guarda o token na conta (o servidor precisa dele para sincronizar a squad) e grava qual é a conta da
 * pessoa no Jira, que liga a conta às linhas do time (lembretes, Meu trabalho, aviso dos seus itens).
 * A conta sincronizada fica só enquanto a ficha está aberta e alimenta a foto do Jira (`useProfilePhoto`).
 */
export function useJiraConnection({ isOpen, userStoreId, userId, currentJiraAccountId }: { isOpen: boolean; userStoreId?: string; userId?: string; currentJiraAccountId?: string | null }) {
  const { settings, saveSettings, removeSettings } = useJiraSettings();
  const { toast } = useToast();
  const [domain, setDomain] = useState('');
  const [token, setToken] = useState('');
  // O PAT guardado não volta para o campo: a tela mostra "salvo" e só pede o valor de novo ao trocar.
  const [replacingToken, setReplacingToken] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [account, setAccount] = useState<JiraAccount | null>(null);

  const hasSavedToken = !!settings?.token && !replacingToken;
  const connected = !!settings?.token || !!account;

  useEffect(() => {
    if (isOpen && settings) {
      setDomain(settings.domain || '');
      setToken('');
      setReplacingToken(false);
    }
  }, [isOpen, settings]);

  // Ao fechar, esquece a conta sincronizada.
  useEffect(() => {
    if (!isOpen) setAccount(null);
  }, [isOpen]);

  const sync = async () => {
    const tokenToUse = (token || settings?.token || '').trim();
    const domainToUse = (domain || settings?.domain || '').trim();

    if (!tokenToUse) {
      toast({ title: 'Token do Jira necessário', variant: 'destructive' });
      return;
    }
    if (!domainToUse) {
      toast({ title: 'Domínio do Jira necessário', variant: 'destructive' });
      return;
    }

    setSyncing(true);
    try {
      const jiraUser: JiraAccount | null = await userApi.getMyself(domainToUse, tokenToUse);
      if (jiraUser) {
        await saveSettings({ domain: domainToUse, token: tokenToUse });
        setToken('');
        setReplacingToken(false);
        setDomain(domainToUse);
        setAccount(jiraUser);
        // A foto fica guardada para os cabeçalhos mostrarem a mesma imagem.
        writeStoredProfilePhoto(userStoreId, bestJiraAvatar(jiraUser.avatarUrls) ?? null);
        const linked = await linkAccount(jiraUser);
        toast({
          title: 'Jira sincronizado',
          description: linked
            ? `Identidade carregada: ${jiraUser.displayName || jiraUser.name}.`
            : `Identidade carregada: ${jiraUser.displayName || jiraUser.name}. A sua conta do Jira não pôde ser ligada ao seu login: lembretes e Meu trabalho ficam sem os seus itens até o Suporte ajustar.`,
        });
      }
    } catch (err) {
      toast({
        title: 'Erro ao conectar ao Jira',
        description: (err instanceof Error && err.message) || 'Verifique o token e o domínio.',
        variant: 'destructive',
      });
    } finally {
      setSyncing(false);
    }
  };

  /**
   * Grava a conta do Jira no login quando ainda não é a mesma. Devolve false só quando o servidor recusou (a conta já é de
   * outra pessoa); sem sessão ou sem id no Jira não há o que gravar.
   */
  const linkAccount = async (jiraUser: JiraAccount): Promise<boolean> => {
    const jiraId = jiraAccountIdOf(jiraUser);
    if (!userId || !jiraId) return true;
    if (jiraId.toLowerCase() === (currentJiraAccountId || '').trim().toLowerCase()) return true;
    try {
      await userApi.linkJiraAccount(userId, jiraId);
      return true;
    } catch {
      return false;
    }
  };

  const removeToken = async () => {
    await removeSettings();
    setToken('');
    setAccount(null);
    // Sem token, a foto sincronizada some e voltam as iniciais (se o time não tiver foto).
    writeStoredProfilePhoto(userStoreId, null);
    toast({ title: 'Token do Jira removido', description: 'Ele saiu deste navegador e da sua conta.' });
  };

  return {
    connected,
    domain,
    setDomain,
    token,
    setToken,
    hasSavedToken,
    replaceToken: () => setReplacingToken(true),
    syncing,
    account,
    sync,
    removeToken,
  };
}

export type JiraConnection = ReturnType<typeof useJiraConnection>;
