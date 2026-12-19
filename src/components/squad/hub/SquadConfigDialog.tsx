'use client';

/**
 * "Configurar a squad": conexão com o Jira (todos), projeto, capacidade e opções avançadas (só liderança).
 * Quem não é liderança só conecta o próprio Jira; a configuração da squad é da liderança (o servidor também recusa).
 */

import { useEffect, useState } from 'react';
import { Settings2 } from 'lucide-react';
import { JiraTokenInProfile } from '@/components/profile/JiraTokenInProfile';
import { ModalButton } from '@/components/room-kit';
import { panelFor } from '@/components/squad/shell/InlinePanel';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { defaultSyncJql, resolveSyncJql } from '@/lib/squad-hub';
import type { SquadConfig } from '@/lib/types';
import type { useSquadStore } from '@/store/useSquadStore';

interface JiraSettingsLike {
  domain?: string;
  token?: string;
}

export interface SquadConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  squadId: string;
  config: SquadConfig | null;
  isLeadership: boolean;
  jiraSettings: JiraSettingsLike | null | undefined;
  saveSquadConfig: ReturnType<typeof useSquadStore.getState>['saveSquadConfig'];
  /** Desenha como cartão da página (Configurações › Jira) em vez de janela. */
  inline?: boolean;
}

export function SquadConfigDialog({ open, onOpenChange, squadId, config, isLeadership, jiraSettings, saveSquadConfig, inline }: SquadConfigDialogProps) {
  const Panel = panelFor(inline);
  const { toast } = useToast();
  const [projectKey, setProjectKey] = useState('');
  const [jql, setJql] = useState('');
  const [jiraDomain, setJiraDomain] = useState('');
  const [sprintFieldId, setSprintFieldId] = useState('');
  const [rapidViewId, setRapidViewId] = useState<number | string>('');
  const [rankingEnabled, setRankingEnabled] = useState(false);

  useEffect(() => {
    const defaultKey = squadId || '';
    if (config) {
      const activeKey = config.jiraProjectKey || defaultKey;
      setProjectKey(activeKey);
      setJql(resolveSyncJql(config.syncJql, activeKey));
      setRankingEnabled(!!config.rankingEnabled);
      setJiraDomain(config.jiraDomain || jiraSettings?.domain || '');
      setSprintFieldId(config.sprintFieldId || '');
      setRapidViewId(config.rapidViewId || '');
    } else if (squadId) {
      setProjectKey(defaultKey);
      setJql(defaultSyncJql(defaultKey));
      setJiraDomain(jiraSettings?.domain || '');
    }
  }, [config, squadId, jiraSettings?.domain]);

  const handleSave = async () => {
    if (!squadId) return;
    try {
      if (!isLeadership) {
        onOpenChange(false);
        return;
      }
      await saveSquadConfig(squadId, {
        jiraProjectKey: projectKey.trim().toUpperCase(),
        syncJql: jql.trim(),
        rankingEnabled,
        jiraDomain: jiraDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || undefined,
        sprintFieldId: sprintFieldId.trim() || undefined,
        rapidViewId: rapidViewId ? Number(rapidViewId) || rapidViewId : undefined,
      });
      onOpenChange(false);
      toast({ title: 'Configuração salva', description: 'Squad e credenciais prontas para sincronizar com o Jira.' });
    } catch (err: unknown) {
      toast({ title: 'Erro ao salvar', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    }
  };

  return (
    <Panel
      open={open}
      onOpenChange={onOpenChange}
      icon={Settings2}
      title={isLeadership ? 'Configurar a squad' : 'Jira da squad'}
      description={
        isLeadership ? (
          <>
            Conecte o Jira e diga de onde vêm as issues da sprint de <strong className="text-foreground">{squadId}</strong>. O essencial está logo abaixo; o resto fica em Opções avançadas.
          </>
        ) : (
          <>
            Como <strong className="text-foreground">{squadId}</strong> se liga ao Jira. Daqui você só confere o seu token; o resto é da liderança.
          </>
        )
      }
      footer={
        // Quem não lidera não muda nada aqui: um "Salvar" que só fechava a janela dava a entender que algo foi gravado.
        isLeadership ? (
          <>
            <ModalButton onClick={() => onOpenChange(false)}>Cancelar</ModalButton>
            <ModalButton variant="primary" onClick={handleSave}>Salvar configuração</ModalButton>
          </>
        ) : (
          <ModalButton onClick={() => onOpenChange(false)}>Fechar</ModalButton>
        )
      }
    >
        <div className="space-y-5">
          <section className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4">
            <h3 className="text-sm font-bold">1. Conexão com o Jira</h3>
            {isLeadership && (
              <div className="space-y-1.5">
                <label htmlFor="squad-jira-domain" className="block text-sm font-semibold">Endereço do Jira</label>
                <Input id="squad-jira-domain" value={jiraDomain} onChange={(e) => setJiraDomain(e.target.value)} placeholder="jira.suaempresa.com.br" className="h-11 rounded-xl text-sm" />
                <p className="text-xs text-muted-foreground">O endereço que você usa para abrir o Jira no navegador.</p>
              </div>
            )}
            <JiraTokenInProfile hasToken={!!jiraSettings?.token} onBeforeOpen={() => onOpenChange(false)} />
          </section>

          {!isLeadership && (
            <p className="rounded-2xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              O projeto, a capacidade e o filtro de issues da squad são configurados pela liderança (Agile Master, People Lead, Tech Lead, PO). O seu token do Jira fica no seu perfil.
            </p>
          )}

          {isLeadership && (
            <>
              <section className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4">
                <h3 className="text-sm font-bold">2. Projeto da squad</h3>
                <div className="space-y-1.5">
                  <label htmlFor="squad-project-key" className="block text-sm font-semibold">Chave do projeto</label>
                  <Input id="squad-project-key" value={projectKey} onChange={(e) => setProjectKey(e.target.value)} placeholder="Ex.: ABC" className="h-11 rounded-xl text-sm" />
                  <p className="text-xs text-muted-foreground">A sigla que aparece antes do número nas issues (em ABC-123, a chave é ABC).</p>
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4">
                <h3 className="text-sm font-bold">3. Capacidade do time</h3>
                <p className="text-xs text-muted-foreground">As horas por dia de cada pessoa e o padrão da squad ficam na Equipe, em Regra de cálculo.</p>
                <div className="flex items-start gap-2.5">
                  <Checkbox id="rankingEnabled" checked={rankingEnabled} onCheckedChange={(v) => setRankingEnabled(!!v)} className="mt-0.5" />
                  <label htmlFor="rankingEnabled" className="cursor-pointer text-sm">
                    <span className="block font-semibold">Calcular a capacidade e as horas de cada pessoa</span>
                    <span className="text-xs text-muted-foreground">Ao sincronizar, busca também as horas lançadas por cada pessoa no Jira.</span>
                  </label>
                </div>
              </section>

              <details className="group rounded-2xl border border-border bg-muted/30 p-4">
                <summary className="flex cursor-pointer list-none select-none items-center justify-between text-sm font-bold">
                  Opções avançadas
                  <span className="text-xs font-medium text-muted-foreground group-open:hidden">Só se algo não aparecer</span>
                </summary>
                <div className="mt-3 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="squad-jql" className="block text-sm font-semibold">Filtro das issues da sprint (JQL)</label>
                    <Input id="squad-jql" value={jql} onChange={(e) => setJql(e.target.value)} placeholder='project = "CHAVE" AND sprint in openSprints()' className="h-11 rounded-xl font-code text-sm" />
                    <p className="text-xs text-muted-foreground">Consulta do Jira que escolhe as issues da sprint ativa. Se não souber o que é, deixe como está.</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="squad-board-id" className="block text-sm font-semibold">Número do quadro Scrum</label>
                      <Input id="squad-board-id" value={rapidViewId} onChange={(e) => setRapidViewId(e.target.value)} placeholder="Ex.: 1234" className="h-11 rounded-xl font-code text-sm" />
                      <p className="text-xs text-muted-foreground">Preencha se o Quadro da squad não for encontrado.</p>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="squad-sprint-field" className="block text-sm font-semibold">Campo da sprint no Jira</label>
                      <Input id="squad-sprint-field" value={sprintFieldId} onChange={(e) => setSprintFieldId(e.target.value)} placeholder="customfield_10005" className="h-11 rounded-xl font-code text-sm" />
                      <p className="text-xs text-muted-foreground">Nome técnico do campo. Só mude se as sprints não aparecerem.</p>
                    </div>
                  </div>
                </div>
              </details>
            </>
          )}
        </div>
    </Panel>
  );
}
