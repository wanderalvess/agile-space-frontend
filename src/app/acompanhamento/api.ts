import { authFetch } from '@/lib/auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_SPRING_API_URL || 'http://localhost:8002/api';

/** OK | STALE (dado antigo, a atualização falhou) | REFRESHING | NO_TOKEN | NO_JIRA | ERROR. */
export type SquadHoursStatus = 'OK' | 'STALE' | 'REFRESHING' | 'NO_TOKEN' | 'NO_JIRA' | 'ERROR';

/**
 * DAILY lança quase todo dia; BATCH lança em poucos dias, de uma vez; IRREGULAR; NONE nada no período; AWAY o período
 * todo é feriado ou ausência; UNKNOWN sem leitura.
 */
export type Habit = 'DAILY' | 'BATCH' | 'IRREGULAR' | 'NONE' | 'AWAY' | 'UNKNOWN';

/**
 * Dia em que não se espera lançamento, vindo do Sprint Planner: feriado da squad ou ausência de dia inteiro da pessoa.
 * `label` é o nome do feriado ou o motivo da ausência (pode ser vazio).
 */
export interface DayMark {
  kind: 'HOLIDAY' | 'ABSENCE';
  label: string;
  day: string;
}

/** Os 5 dias úteis mais recentes da squad contra os 5 anteriores. Só da squad; nunca de pessoa. */
export interface Trend {
  currentFrom: string;
  currentTo: string;
  previousFrom: string;
  previousTo: string;
  currentHours: number;
  previousHours: number;
  /** Dias com lançamento sobre os dias em que se esperava lançar; `null` = nenhum dia esperado. */
  currentLoggedDaysPercent: number | null;
  previousLoggedDaysPercent: number | null;
}

/** Andamento da sprint ativa. Sem plano no Sprint Planner, datas e dias vêm `null` e só o trabalho aparece. */
export interface SprintProgress {
  startDate: string | null;
  endDate: string | null;
  businessDaysTotal: number | null;
  businessDaysElapsed: number | null;
  /** Dias úteis que faltam, contando hoje. */
  businessDaysRemaining: number | null;
  timeElapsedPercent: number | null;
  /** Estimativa entregue sobre (entregue + restante). */
  workDonePercent: number | null;
  /** Tarefas da squad inteira, inclusive sem responsável. */
  work: SprintWork;
  /** Capacidade cadastrada vezes os dias úteis que faltam, sem as ausências; `null` = ninguém tem capacidade. */
  remainingCapacityHours: number | null;
}

/** Horas lançadas por tipo de tarefa (Bug, Subtarefa...) no período mostrado. */
export interface TypeHours {
  type: string;
  hours: number;
}

/** Tarefas da sprint atual de uma pessoa. "Entregues" = concluídas; só entram na comparação as que têm estimativa. */
export interface SprintWork {
  doneIssues: number;
  doneEstimateHours: number;
  doneLoggedHours: number;
  /** Entregues em que o lançado passou do estimado. */
  doneOverEstimate: number;
  doneWithoutEstimate: number;
  openIssues: number;
  openRemainingHours: number;
  openWithoutEstimate: number;
}

/** Entrega (tarefa-pai) em que quase todo o trabalho que falta está com uma pessoa. */
export interface RiskItem {
  parentKey: string;
  parentTitle: string | null;
  ownerAccountId: string;
  ownerName: string | null;
  /** 0 quando a entrega não tem estimativa (a conta foi por número de tarefas). */
  remainingHours: number;
  openIssues: number;
  ownerSharePercent: number;
}

export interface PersonHours {
  accountId: string;
  name: string;
  /** Horas por dia na capacidade cadastrada; `null` = não cadastrada. */
  capacityHoursPerDay: number | null;
  /** Uma posição por dia de `days`; `null` = não foi possível ler (nunca é 0h). */
  hours: Array<number | null>;
  total: number;
  habit: Habit;
  /** Dias úteis seguidos com 0h até o último dia. */
  zeroStreak: number;
  /** Onde as horas do período foram, por tipo de tarefa (vazio = nada lançado ou sem leitura). */
  byType: TypeHours[];
  /** `null` = sem sprint lida ou sem tarefas da pessoa nela. */
  sprint: SprintWork | null;
  /** Chaves das entregas em que a pessoa é a única responsável pelo que falta. */
  soleOwnerOf: string[];
  /** Uma por dia de `days`: `null` = dia normal; lista vazia = a squad não tem calendário. */
  marks: Array<DayMark | null>;
  /** Papel na squad (nome canônico); ausente em resposta antiga. PL, PO, SME e Agile Master nem vêm: não lançam horas. */
  role?: string | null;
}

export interface OutsiderHours {
  name: string;
  hours: number;
}

export interface SquadHours {
  squadId: string;
  name: string;
  jiraProjectKey: string | null;
  status: SquadHoursStatus;
  /** ISO da última leitura do Jira; `null` = nunca leu. */
  asOf: string | null;
  message: string | null;
  people: PersonHours[];
  outsiders: { totalHours: number; people: OutsiderHours[] } | null;
  byType: TypeHours[];
  /** Sprint usada em "estimado x lançado" e nos avisos; `null` = não lida. */
  sprint: { name: string | null; syncedAt: string | null } | null;
  risks: RiskItem[];
  /** `null` = a leitura guardada não cobre os dois períodos. */
  trend: Trend | null;
  /** `null` = sem sprint lida. */
  progress: SprintProgress | null;
  /** Feriados da squad entre os dias mostrados. */
  holidays: DayMark[];
}

export interface Acompanhamento {
  generatedAt: string;
  zone: string;
  /** Dias úteis (YYYY-MM-DD), do mais antigo ao mais recente; hoje fica de fora. */
  days: string[];
  squads: SquadHours[];
}

export class AcompanhamentoError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'AcompanhamentoError';
  }
}

async function readError(res: Response): Promise<AcompanhamentoError> {
  let detail = '';
  try {
    const text = (await res.text()).trim();
    if (text) {
      try {
        const body = JSON.parse(text);
        detail = body.message || body.reason || body.error || '';
      } catch {
        detail = text;
      }
    }
  } catch {
    // corpo ilegível: segue só com o status
  }
  const fallback = res.status === 401 || res.status === 403 ? 'Sua sessão expirou. Entre de novo.' : 'Não foi possível carregar as horas agora.';
  return new AcompanhamentoError(res.status, detail ? detail.slice(0, 300) : fallback);
}

export const acompanhamentoApi = {
  /**
   * Horas lançadas nos últimos `dias` dias úteis (5 ou 10) das squads em que a pessoa tem liderança.
   * `atualizar` pede leitura nova do Jira (o servidor ainda espera 2 minutos desde a última, para não sobrecarregá-lo).
   */
  async get(dias: number, atualizar = false): Promise<Acompanhamento> {
    const query = `dias=${encodeURIComponent(String(dias))}${atualizar ? '&atualizar=true' : ''}`;
    const res = await authFetch(`${API_BASE_URL}/me/acompanhamento?${query}`);
    if (!res.ok) throw await readError(res);
    const body = (await res.json()) as Acompanhamento;
    return { ...body, days: body.days ?? [], squads: (body.squads ?? []).map((s) => ({
        ...s,
        // Respostas de um servidor mais antigo não trazem os blocos novos.
        people: (s.people ?? []).map((p) => ({ ...p, byType: p.byType ?? [], sprint: p.sprint ?? null, soleOwnerOf: p.soleOwnerOf ?? [], marks: p.marks ?? [] })),
        byType: s.byType ?? [],
        sprint: s.sprint ?? null,
        risks: s.risks ?? [],
        trend: s.trend ?? null,
        progress: s.progress ?? null,
        holidays: s.holidays ?? [],
      })),
    };
  },
};

/**
 * Webhook do Google Chat de uma squad. A URL (com key e token) nunca volta do servidor: só se está ligado e o final do id
 * do espaço, para reconhecer qual espaço é.
 */
export interface ChatStatus {
  squadId: string;
  configured: boolean;
  /** Final do id do espaço (4 caracteres). */
  spaceHint: string | null;
  /** Último dia de horas já enviado ao Chat (YYYY-MM-DD). */
  lastDigestDay: string | null;
  /** Último erro de envio, em português e sem a URL. */
  lastError: string | null;
  lastErrorAt: string | null;
}

async function chatRequest(path: string, init?: RequestInit): Promise<Response> {
  const res = await authFetch(`${API_BASE_URL}/me/acompanhamento/chat${path}`, init);
  if (!res.ok) throw await readError(res);
  return res;
}

export const chatApi = {
  /** Uma entrada por squad que a pessoa lidera. */
  async list(): Promise<ChatStatus[]> {
    const body = (await (await chatRequest('')).json()) as ChatStatus[];
    return Array.isArray(body) ? body : [];
  },
  /** Liga (ou troca) o webhook da squad. A URL é segredo: não vai para log nem para a tela. */
  async save(squadId: string, url: string): Promise<ChatStatus> {
    const res = await chatRequest(`/${encodeURIComponent(squadId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    return (await res.json()) as ChatStatus;
  },
  async remove(squadId: string): Promise<void> {
    await chatRequest(`/${encodeURIComponent(squadId)}`, { method: 'DELETE' });
  },
  /** Posta uma frase de teste no espaço; falha com o motivo se o Chat recusar. */
  async test(squadId: string): Promise<ChatStatus> {
    const res = await chatRequest(`/${encodeURIComponent(squadId)}/teste`, { method: 'POST' });
    return (await res.json()) as ChatStatus;
  },
};

/** O que a pessoa recebe no sino de uma squad que lidera. */
export interface SquadAvisos {
  squadId: string;
  /** Chave do projeto do Jira (ex.: DDWMISSI). */
  key: string;
  name: string | null;
  /** Aviso diário de horas. */
  hoursDigest: boolean;
  /** Aviso de entregas que dependem de uma pessoa só. */
  riskAlert: boolean;
}

export interface Avisos {
  /** Um aviso de horas por dia com todas as squads, em vez de um por squad. */
  consolidate: boolean;
  squads: SquadAvisos[];
}

/** Só o que mudou: o que não vem fica como está. */
export interface AvisosPatch {
  consolidate?: boolean;
  squads?: { squadId: string; hoursDigest?: boolean; riskAlert?: boolean }[];
}

export interface SendNowResult {
  /** Dia das horas enviadas (YYYY-MM-DD): o último dia útil. */
  day: string;
  people: number;
  chat: 'SENT' | 'NOT_CONFIGURED' | 'FAILED';
  /** Hora do envio (HH:mm). */
  at: string;
}

async function avisosRequest(path: string, init?: RequestInit): Promise<Response> {
  const res = await authFetch(`${API_BASE_URL}/me/acompanhamento/avisos${path}`, init);
  if (!res.ok) throw await readError(res);
  return res;
}

export const avisosApi = {
  async get(): Promise<Avisos> {
    const body = (await (await avisosRequest('')).json()) as Avisos;
    return { consolidate: !!body.consolidate, squads: body.squads ?? [] };
  },
  async save(patch: AvisosPatch): Promise<Avisos> {
    const res = await avisosRequest('', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
    const body = (await res.json()) as Avisos;
    return { consolidate: !!body.consolidate, squads: body.squads ?? [] };
  },
  /** Relê o Jira e reenvia o status ao sino de quem pediu e ao Google Chat da squad. */
  async sendNow(squadId: string): Promise<SendNowResult> {
    const res = await avisosRequest(`/${encodeURIComponent(squadId)}/enviar-agora`, { method: 'POST' });
    return (await res.json()) as SendNowResult;
  },
};

/** Alguém a quem a liderança liberou o Acompanhamento, só para ver. */
export interface Designee {
  userId: string;
  name: string;
  email: string | null;
  /** Quem da liderança liberou. */
  grantedByName: string | null;
  grantedAt: string | null;
  /** Não tem vínculo com a squad: vê as horas de todos sem ser do time. */
  outsideSquad?: boolean;
}

/** Pessoa da squad, com conta no portal, que ainda pode ser designada. */
export interface DesigneeCandidate {
  userId: string;
  name: string;
  email: string | null;
}

export interface SquadDesignees {
  squadId: string;
  key: string;
  name: string | null;
  designees: Designee[];
  candidates: DesigneeCandidate[];
}

/** Uma squad que a pessoa vê por designação (e não por liderar). */
export interface DesignatedAccess {
  squadId: string;
  key: string | null;
  name: string | null;
  grantedByName: string | null;
}

async function designadosRequest(path: string, init?: RequestInit): Promise<Response> {
  const res = await authFetch(`${API_BASE_URL}/me/acompanhamento${path}`, init);
  if (!res.ok) throw await readError(res);
  return res;
}

function normalizeSquadDesignees(s: SquadDesignees): SquadDesignees {
  return { ...s, designees: s.designees ?? [], candidates: s.candidates ?? [] };
}

export const designadosApi = {
  /** Uma entrada por squad que a pessoa lidera. */
  async list(): Promise<SquadDesignees[]> {
    const body = (await (await designadosRequest('/designados')).json()) as SquadDesignees[];
    return Array.isArray(body) ? body.map(normalizeSquadDesignees) : [];
  },
  /** Libera a tela a uma pessoa da squad (`userId`) ou, de fora dela, pelo e-mail exato da conta no portal. */
  async add(squadId: string, who: { userId?: string; email?: string }): Promise<SquadDesignees> {
    const res = await designadosRequest(`/designados/${encodeURIComponent(squadId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(who),
    });
    return normalizeSquadDesignees((await res.json()) as SquadDesignees);
  },
  async remove(squadId: string, userId: string): Promise<SquadDesignees> {
    const res = await designadosRequest(`/designados/${encodeURIComponent(squadId)}/${encodeURIComponent(userId)}`, { method: 'DELETE' });
    return normalizeSquadDesignees((await res.json()) as SquadDesignees);
  },
  /** Em que squads a pessoa logada vê o painel por designação. */
  async acesso(): Promise<DesignatedAccess[]> {
    const body = (await (await designadosRequest('/acesso')).json()) as { designated?: DesignatedAccess[] };
    return body.designated ?? [];
  },
};
