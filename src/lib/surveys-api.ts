/**
 * Pesquisas e feedbacks. Gerenciar e ver relatório usa o login (`/api/surveys`); responder pesquisa anônima usa os
 * endpoints públicos (`/api/public/surveys`), SEM Authorization: quem responde de forma anônima nunca é identificado,
 * nem pelo token. O token do navegador (`getBrowserToken`) só evita resposta duplicada e fica guardado só aqui.
 */
import { authFetch } from '@/lib/auth-client';
import { ensureOk } from '@/lib/ceremony-api';
import { API_BASE_URL } from '@/lib/home-api';

export type QuestionType = 'scale5' | 'nps' | 'yesno' | 'single' | 'multi' | 'traffic' | 'emoji' | 'text';
export type Identification = 'anonymous' | 'confidential' | 'identified';
export type SubjectKind = 'tool' | 'work' | 'squad' | 'free';

export interface SurveyQuestion {
  key: string;
  title: string;
  description?: string | null;
  type: QuestionType;
  required: boolean;
  options: string[];
}

export interface SurveyInput {
  title: string;
  intro: string;
  subjectKind: SubjectKind;
  subjectName: string;
  subjectOwner: string;
  identification: Identification;
  minResponses: number;
  invitedCount: number | null;
  closesAt: string | null;
  questions: SurveyQuestion[];
  /** E-mails do portal de quem pode ver o relatório (além de quem criou e dos administradores). */
  reportViewerEmails: string[];
}

export interface ReportViewer {
  id: string;
  email: string | null;
  name: string | null;
}

export interface SurveyView extends Omit<SurveyInput, 'reportViewerEmails'> {
  id: string;
  creatorId: string;
  status: 'open' | 'closed';
  createdAt: string;
  closedAt: string | null;
  responseCount: number;
  reportViewers: ReportViewer[];
}

/** O que quem responde vê. Nunca traz o criador. */
export interface PublicSurvey {
  id: string;
  title: string;
  intro: string | null;
  subjectKind: SubjectKind;
  subjectName: string | null;
  subjectOwner: string | null;
  identification: Identification;
  open: boolean;
  minResponses: number;
  closesAt: string | null;
  questions: SurveyQuestion[];
}

export interface SurveyAnswer {
  questionKey: string;
  value?: string;
  values?: string[];
  text?: string;
}

export interface QuestionReport {
  key: string;
  title: string;
  type: QuestionType;
  answered: number;
  distribution: Record<string, number>;
  average: number | null;
  nps: number | null;
  yesShare: number | null;
  comments: string[];
}

export interface SurveyReport {
  surveyId: string;
  title: string;
  identification: Identification;
  status: 'open' | 'closed';
  responses: number;
  invitedCount: number | null;
  minResponses: number;
  hidden: boolean;
  perDay: Record<string, number>;
  questions: QuestionReport[];
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const TOKEN_KEY = 'agileSpace_survey_tokens';

/** Token aleatório por pesquisa, só neste navegador. Não identifica a pessoa e não tem ligação com a resposta no servidor. */
export function getBrowserToken(surveyId: string): string {
  const random = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  };
  try {
    const all = JSON.parse(localStorage.getItem(TOKEN_KEY) || '{}') as Record<string, string>;
    if (!all[surveyId]) {
      all[surveyId] = random();
      localStorage.setItem(TOKEN_KEY, JSON.stringify(all));
    }
    return all[surveyId];
  } catch {
    return random();
  }
}

/** Marca neste navegador que a pesquisa já foi respondida, para a tela mostrar "obrigado" em vez do formulário. */
const DONE_KEY = 'agileSpace_survey_done';
export function markAnswered(surveyId: string): void {
  try {
    const all = JSON.parse(localStorage.getItem(DONE_KEY) || '[]') as string[];
    if (!all.includes(surveyId)) localStorage.setItem(DONE_KEY, JSON.stringify([...all, surveyId].slice(-200)));
  } catch { /* sem localStorage: segue sem a marca */ }
}
export function wasAnswered(surveyId: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(DONE_KEY) || '[]') as string[]).includes(surveyId);
  } catch {
    return false;
  }
}

export const surveysApi = {
  async list(): Promise<SurveyView[]> {
    const res = await authFetch(`${API_BASE_URL}/surveys`);
    await ensureOk(res, 'Não foi possível carregar as pesquisas.');
    return res.json();
  },
  async get(id: string): Promise<SurveyView> {
    const res = await authFetch(`${API_BASE_URL}/surveys/${encodeURIComponent(id)}`);
    await ensureOk(res, 'Não foi possível carregar a pesquisa.');
    return res.json();
  },
  async create(input: SurveyInput): Promise<SurveyView> {
    const res = await authFetch(`${API_BASE_URL}/surveys`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(input) });
    await ensureOk(res, 'Não foi possível criar a pesquisa.');
    return res.json();
  },
  async update(id: string, input: SurveyInput): Promise<SurveyView> {
    const res = await authFetch(`${API_BASE_URL}/surveys/${encodeURIComponent(id)}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(input) });
    await ensureOk(res, 'Não foi possível salvar a pesquisa.');
    return res.json();
  },
  async close(id: string): Promise<SurveyView> {
    const res = await authFetch(`${API_BASE_URL}/surveys/${encodeURIComponent(id)}/close`, { method: 'POST' });
    await ensureOk(res, 'Não foi possível encerrar a pesquisa.');
    return res.json();
  },
  async remove(id: string): Promise<void> {
    const res = await authFetch(`${API_BASE_URL}/surveys/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await ensureOk(res, 'Não foi possível apagar a pesquisa.');
  },
  async report(id: string): Promise<SurveyReport> {
    const res = await authFetch(`${API_BASE_URL}/surveys/${encodeURIComponent(id)}/report`);
    await ensureOk(res, 'Não foi possível carregar o relatório.');
    return res.json();
  },
  /** Pesquisa confidencial ou identificada: exige login. */
  async respond(id: string, answers: SurveyAnswer[]): Promise<void> {
    const res = await authFetch(`${API_BASE_URL}/surveys/${encodeURIComponent(id)}/responses`, {
      method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ answers }),
    });
    await ensureOk(res, 'Não foi possível enviar as respostas.');
  },
};

/** Endpoints sem login. Nunca manda Authorization nem cookies. */
export const publicSurveysApi = {
  async get(id: string): Promise<PublicSurvey> {
    const res = await fetch(`${API_BASE_URL}/public/surveys/${encodeURIComponent(id)}`, { credentials: 'omit' });
    await ensureOk(res, 'Não foi possível abrir a pesquisa.');
    return res.json();
  },
  async respondAnonymous(id: string, answers: SurveyAnswer[]): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/public/surveys/${encodeURIComponent(id)}/responses`, {
      method: 'POST', headers: JSON_HEADERS, credentials: 'omit',
      body: JSON.stringify({ token: getBrowserToken(id), answers }),
    });
    await ensureOk(res, 'Não foi possível enviar as respostas.');
  },
};
