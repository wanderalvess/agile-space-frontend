'use client';

import React, { useEffect, useState } from 'react';
import { CalendarDays, Database, Globe, Loader2, Save } from 'lucide-react';
import { JiraTokenInProfile } from '@/components/profile/JiraTokenInProfile';
import { IconTile, ModalButton, StatusChip } from '@/components/room-kit';
import { PAGE_CARD } from '@/components/page/styles';
import { MyApiKeysManager } from '@/components/shared/MyApiKeysManager';
import { useUserContext } from '@/context/UserContext';
import { useGoogleCalendarConnection } from '@/hooks/useGoogleCalendarConnection';
import { useJiraSettings } from '@/hooks/useJiraSettings';
import { useTdnSettings } from '@/hooks/useTdnSettings';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Field, TEXT_INPUT, WorkspaceSectionHeader } from './workspace-ui';

export function ConnectivitySettings() {
  const { toast } = useToast();
  const { userProfile } = useUserContext();

  // Jira Settings
  // O Jira só é lido aqui: domínio e token se editam no Perfil.
  const { settings: jiraSettings, loading: loadingJira } = useJiraSettings();

  // TDN Settings
  const { settings: tdnSettings, saveSettings: saveTdn, loading: loadingTdn } = useTdnSettings();
  const [tdnUrl, setTdnUrl] = useState('');
  const [tdnToken, setTdnToken] = useState('');
  const [tdnSpace, setTdnSpace] = useState('');
  const [tdnLabel, setTdnLabel] = useState('');

  const [isSaving, setIsSaving] = useState(false);

  // Agenda do Google (somente leitura): o consentimento fica neste navegador.
  const calendar = useGoogleCalendarConnection(userProfile?.email || userProfile?.id || '');

  // Sync state with loaded settings
  useEffect(() => {
    if (tdnSettings) {
      setTdnUrl(tdnSettings.baseUrl || '');
      setTdnToken(tdnSettings.token || '');
      setTdnSpace(tdnSettings.space || '');
      setTdnLabel(tdnSettings.label || '');
    }
  }, [tdnSettings]);

  const handleSaveTdn = async () => {
    setIsSaving(true);
    try {
      await saveTdn({ baseUrl: tdnUrl, token: tdnToken, space: tdnSpace, label: tdnLabel });
      toast({ title: 'TDN salvo', description: 'A conexão com o TDN ficou guardada na sua conta.' });
    } catch {
      toast({ title: 'Não foi possível salvar o TDN', description: 'Confira os dados e tente de novo.', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const calendarState = calendar.isConnected ? { label: 'Conectada', tone: 'success' as const } : calendar.isConnecting ? { label: 'Conectando…', tone: 'neutral' as const } : { label: 'Não conectada', tone: 'neutral' as const };

  return (
    <div className="flex w-full flex-col gap-4">
      <WorkspaceSectionHeader title="Conexões" subtitle="As ferramentas de fora que o portal usa em seu nome" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Jira: o token se informa só no perfil; aqui fica o estado e o caminho até lá. */}
        <section className={cn(PAGE_CARD, 'flex flex-col gap-5 rounded-3xl p-6')}>
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconTile icon={Database} size="lg" />
              <div>
                <h3 className="text-base font-bold text-foreground">Jira</h3>
                <p className="text-xs text-muted-foreground">O mesmo token em todas as telas</p>
              </div>
            </div>
            <StatusChip tone={jiraSettings?.token ? 'success' : 'neutral'}>{loadingJira ? 'Verificando…' : jiraSettings?.token ? 'Conectado' : 'Não conectado'}</StatusChip>
          </header>
          <div className="flex flex-col gap-4">
            {jiraSettings?.domain && (
              <p className="flex items-center gap-2 text-sm text-foreground">
                <Globe className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                {jiraSettings.domain}
              </p>
            )}
            <JiraTokenInProfile hasToken={!!jiraSettings?.token} />
          </div>
          <p className="rounded-2xl border border-border bg-muted/40 p-3.5 text-[13px] leading-relaxed text-muted-foreground">
            Usado para sincronizar a squad, importar issues no Poker e na Review, e nos seus lembretes e no Meu trabalho.
          </p>
        </section>

        {/* TDN */}
        <section className={cn(PAGE_CARD, 'flex flex-col gap-5 rounded-3xl p-6')}>
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconTile icon={Globe} size="lg" />
              <div>
                <h3 className="text-base font-bold text-foreground">TDN (Confluence)</h3>
                <p className="text-xs text-muted-foreground">Documentação técnica da empresa</p>
              </div>
            </div>
          </header>
          <div className="flex flex-col gap-4">
            <Field label="URL base do TDN" htmlFor="ws-tdn-url">
              <input id="ws-tdn-url" value={tdnUrl} onChange={(e) => setTdnUrl(e.target.value)} placeholder="wiki.suaempresa.com" autoComplete="off" className={TEXT_INPUT} />
            </Field>
            <Field label="Personal Access Token (PAT)" htmlFor="ws-tdn-token">
              <input id="ws-tdn-token" type="password" value={tdnToken} onChange={(e) => setTdnToken(e.target.value)} placeholder="••••••••••••••••" autoComplete="off" className={TEXT_INPUT} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Espaço (Space)" htmlFor="ws-tdn-space">
                <input id="ws-tdn-space" value={tdnSpace} onChange={(e) => setTdnSpace(e.target.value)} placeholder="Ex: PRO" autoComplete="off" className={TEXT_INPUT} />
              </Field>
              <Field label="Rótulo (Label)" htmlFor="ws-tdn-label">
                <input id="ws-tdn-label" value={tdnLabel} onChange={(e) => setTdnLabel(e.target.value)} placeholder="Ex: agile, space" autoComplete="off" className={TEXT_INPUT} />
              </Field>
            </div>
          </div>
          <p className="rounded-2xl border border-border bg-muted/40 p-3.5 text-[13px] leading-relaxed text-muted-foreground">
            Permite buscar páginas do TDN e importá-las para a Base de conhecimento.
          </p>
          <div className="flex justify-end">
            <ModalButton variant="primary" onClick={handleSaveTdn} disabled={isSaving || loadingTdn}>
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" strokeWidth={1.5} aria-hidden="true" /> : <Save className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
              Salvar TDN
            </ModalButton>
          </div>
        </section>
      </div>

      {/* Agenda do Google */}
      <section className={cn(PAGE_CARD, 'flex flex-wrap items-center gap-4 rounded-3xl p-5')}>
        <IconTile icon={CalendarDays} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="text-base font-bold text-foreground">Agenda do Google</h3>
          <p className="text-[13px] text-muted-foreground">Somente leitura, usada na Próxima cerimônia do Resumo da squad</p>
          {calendar.error && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
              {calendar.error}
            </p>
          )}
        </div>
        {calendar.isConfigured ? (
          <>
            <StatusChip tone={calendarState.tone}>{calendarState.label}</StatusChip>
            {calendar.isConnected ? (
              <ModalButton onClick={calendar.disconnect}>Desconectar</ModalButton>
            ) : (
              <ModalButton variant="primary" onClick={calendar.connect} disabled={calendar.isConnecting}>
                Conectar minha agenda
              </ModalButton>
            )}
          </>
        ) : (
          <StatusChip tone="neutral">Indisponível neste ambiente</StatusChip>
        )}
      </section>

      {/* Minhas API Keys: self-service, com lista e formulário */}
      <MyApiKeysManager />
    </div>
  );
}
