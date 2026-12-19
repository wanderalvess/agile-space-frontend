"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useUser } from "@/context/UserContext";
import { squadApi } from "@/app/squad/api";
import { projectService } from "@/services/projectService";
import { useSquadConfig } from "@/hooks/useSquadConfig";
import { formatShortDate, isAssignedTo, isBugIssue, isDoneIssue, isInProgressIssue, issuesOfSprint } from "@/lib/squad-metrics";
import { lastBySquad } from "@/hooks/squad-dashboard-cache";
import type {
  SquadMetricsRollup,
  SquadIssueSnapshot,
  SquadMember,
  SquadSprintHistoryEntry,
} from "@/lib/types";

export interface SquadDashboardData {
  squadId: string;
  /** false quando a pessoa ainda não está em nenhuma squad: os painéis dizem isso em vez de mostrar zeros. */
  hasSquad: boolean;
  loading: boolean;
  error: string | null;
  rollup: SquadMetricsRollup | null;
  issues: SquadIssueSnapshot[];
  members: SquadMember[];
  myIssues: SquadIssueSnapshot[];
  sprintName: string;
  sprintOptions: { label: string; value: string }[];
  selectedSprint: string;
  /** Uma sprint encerrada está em tela (escolhida no seletor): saúde, ações e Meu painel valem só para a atual. */
  viewingPastSprint: boolean;
  setSelectedSprint: (sprint: string) => void;
  refresh: () => Promise<void>;
}

const UNMAPPED = "UNMAPPED";

/** Placar calculado das issues da sprint, para sprint sem rollup gravado (usa a categoria do Jira, não o texto do status). */
function rollupFromIssues(squadId: string, sprintId: string, sprintName: string, issues: SquadIssueSnapshot[]): SquadMetricsRollup {
  return {
    squadId,
    sprintId,
    sprintName,
    totalIssues: issues.length,
    doneIssues: issues.filter(isDoneIssue).length,
    inProgressIssues: issues.filter(isInProgressIssue).length,
    bugIssues: issues.filter(isBugIssue).length,
  } as SquadMetricsRollup;
}

export type SprintOption = { label: string; value: string };

/**
 * Lista do seletor de sprint: a atual, depois o histórico da squad (a mesma lista do Squad Hub, com a data de
 * encerramento) e, por fim, sprints que só aparecem nas issues sincronizadas.
 */
export function buildSprintOptions(args: {
  currentSprintId: string;
  currentSprintName?: string;
  history?: SquadSprintHistoryEntry[] | null;
  issues: { sprintId?: string | null; sprintName?: string | null }[];
}): SprintOption[] {
  const { currentSprintId, currentSprintName, issues } = args;
  // O backend manda `null` quando a squad ainda não tem histórico; o valor padrão de desestruturação só cobre `undefined`.
  const history = args.history ?? [];
  const options: SprintOption[] = [];
  const has = (value: string) => options.some((o) => o.value === value);

  options.push(
    currentSprintName
      ? { label: `${currentSprintName} (Atual)`, value: currentSprintId || "current" }
      : { label: "Sprint atual", value: "current" },
  );

  for (const h of history) {
    if (!h.sprintId || h.sprintId === UNMAPPED || has(h.sprintId)) continue;
    const closed = h.closedAt ? formatShortDate(h.closedAt) : "";
    const name = h.sprintName || `Sprint ${h.sprintId}`;
    options.push({ label: closed ? `${name} (${closed})` : name, value: h.sprintId });
  }

  const fromIssues = new Map<string, string>();
  for (const iss of issues) {
    if (iss.sprintName && iss.sprintId && iss.sprintId !== UNMAPPED) fromIssues.set(iss.sprintId, iss.sprintName);
  }
  fromIssues.forEach((name, id) => {
    if (!has(id)) options.push({ label: name, value: id });
  });
  return options;
}

export function useSquadDashboardData(): SquadDashboardData {
  const { userProfile } = useUser();
  const rawSquadId = userProfile?.squadId || "";
  const hasSquad = !!rawSquadId && rawSquadId !== "Sem Time";
  const squadId = hasSquad ? rawSquadId : "";

  const [loading, setLoading] = useState<boolean>(hasSquad && !lastBySquad.has(squadId));
  const [error, setError] = useState<string | null>(null);
  const [rawRollup, setRawRollup] = useState<SquadMetricsRollup | null>(() => lastBySquad.get(squadId)?.rollup ?? null);
  const [allIssues, setAllIssues] = useState<SquadIssueSnapshot[]>(() => lastBySquad.get(squadId)?.issues ?? []);
  const [members, setMembers] = useState<SquadMember[]>(() => lastBySquad.get(squadId)?.members ?? []);
  const [selectedSprint, setSelectedSprint] = useState<string>("current");
  const { config: squadConfig } = useSquadConfig(squadId);
  const [pastRollup, setPastRollup] = useState<{ sprintId: string; rollup: SquadMetricsRollup | null } | null>(null);

  // Squad que este hook mostra agora: uma leitura da squad anterior que chega atrasada não pisa na nova.
  const currentSquad = useRef(squadId);
  currentSquad.current = squadId;

  const fetchData = useCallback(async () => {
    if (!squadId) {
      setLoading(false);
      return;
    }
    // Com dado guardado desta squad, a tela segue com ele enquanto a leitura nova chega.
    if (!lastBySquad.has(squadId)) setLoading(true);
    setError(null);
    // Sem Promise.all que engole tudo: se as issues falharem (sem permissão, servidor fora), a tela diz isso
    // em vez de mostrar uma squad "vazia".
    const [rollupRes, issuesRes, membersRes] = await Promise.allSettled([
      squadApi.getRollup(squadId),
      squadApi.getIssues(squadId),
      squadApi.getMembers(squadId),
    ]);
    if (currentSquad.current !== squadId) return;

    if (issuesRes.status === "rejected") {
      setError(issuesRes.reason?.message || "Não foi possível carregar os dados da squad agora.");
    }
    setRawRollup(rollupRes.status === "fulfilled" ? rollupRes.value : null);
    setAllIssues(issuesRes.status === "fulfilled" && Array.isArray(issuesRes.value) ? issuesRes.value : []);

    let teamMembers: SquadMember[] = membersRes.status === "fulfilled" && Array.isArray(membersRes.value) ? membersRes.value : [];
    // Sem pessoas sincronizadas do Jira, usa o cadastro do projeto (mesma fonte do Painel) para os dashboards
    // não dizerem "0 pessoas" de um time que existe.
    if (teamMembers.length === 0) {
      const detail = await projectService.getProjectByKey(squadId).catch(() => null);
      teamMembers = (detail?.members || []).map((m) => ({
        dbId: m.id || `${squadId}_${m.email || m.displayName}`,
        squadId,
        jiraAccountId: m.jiraAccountId || m.email || m.displayName,
        displayName: m.displayName,
        email: m.email,
        role: m.roleName,
      }));
    }
    setMembers(teamMembers);
    if (issuesRes.status === "fulfilled") {
      lastBySquad.set(squadId, {
        rollup: rollupRes.status === "fulfilled" ? rollupRes.value : null,
        issues: Array.isArray(issuesRes.value) ? issuesRes.value : [],
        members: teamMembers,
      });
    } else {
      lastBySquad.delete(squadId);
    }
    setLoading(false);
  }, [squadId]);

  useEffect(() => {
    // Troca de squad: zera a sprint escolhida e o que sobrou da squad anterior.
    setSelectedSprint("current");
    setPastRollup(null);
    const cached = lastBySquad.get(squadId);
    setRawRollup(cached?.rollup ?? null);
    setAllIssues(cached?.issues ?? []);
    setMembers(cached?.members ?? []);
    fetchData();
  }, [fetchData]);

  const currentSprintId = rawRollup?.sprintId && rawRollup.sprintId !== UNMAPPED ? rawRollup.sprintId : "";
  const isCurrentSelected = !selectedSprint || selectedSprint === "current" || (!!currentSprintId && selectedSprint === currentSprintId);

  // Mesma lista do seletor do Squad Hub (histórico da squad), mais o que só aparece nas issues sincronizadas.
  const sprintOptions = useMemo(
    () =>
      buildSprintOptions({
        currentSprintId,
        currentSprintName: rawRollup?.sprintName,
        history: squadConfig?.sprintHistory,
        issues: allIssues,
      }),
    [allIssues, rawRollup, currentSprintId, squadConfig?.sprintHistory],
  );

  // Sprint escolhida que não é a atual: busca o placar gravado dela no servidor.
  useEffect(() => {
    if (!squadId || isCurrentSelected) return;
    let alive = true;
    squadApi.getRollup(squadId, selectedSprint)
      .then((r) => alive && setPastRollup({ sprintId: selectedSprint, rollup: r }))
      .catch(() => alive && setPastRollup({ sprintId: selectedSprint, rollup: null }));
    return () => { alive = false; };
  }, [squadId, selectedSprint, isCurrentSelected]);

  // Issues da sprint em foco. Antes "atual" trazia as issues de TODAS as sprints da squad.
  const activeIssues = useMemo(() => {
    const sprintId = isCurrentSelected ? currentSprintId : selectedSprint;
    return sprintId ? issuesOfSprint(allIssues, sprintId) : allIssues;
  }, [allIssues, isCurrentSelected, currentSprintId, selectedSprint]);

  const activeRollup = useMemo<SquadMetricsRollup | null>(() => {
    if (isCurrentSelected) return rawRollup;
    const label = sprintOptions.find((o) => o.value === selectedSprint)?.label || selectedSprint;
    if (pastRollup && pastRollup.sprintId === selectedSprint && pastRollup.rollup) return pastRollup.rollup;
    // Ainda carregando o placar gravado, ou a sprint não tem um: calcula das issues (sem copiar o da sprint atual por cima).
    return activeIssues.length > 0 ? rollupFromIssues(squadId, selectedSprint, label, activeIssues) : null;
  }, [isCurrentSelected, rawRollup, pastRollup, selectedSprint, sprintOptions, activeIssues, squadId]);

  // Issues da própria pessoa: id do Jira ou nome completo igual (nunca "contém").
  const myIssues = useMemo(
    () => activeIssues.filter((issue) => isAssignedTo(issue, { jiraAccountId: userProfile?.jiraAccountId, name: userProfile?.name })),
    [activeIssues, userProfile?.jiraAccountId, userProfile?.name],
  );

  return {
    squadId,
    hasSquad,
    loading,
    error,
    rollup: activeRollup,
    issues: activeIssues,
    members,
    myIssues,
    sprintName: activeRollup?.sprintName || "Sprint atual",
    sprintOptions,
    selectedSprint,
    viewingPastSprint: !isCurrentSelected,
    setSelectedSprint,
    refresh: fetchData,
  };
}
