/**
 * Regras do formulário de pesquisa, sem React: tipos de pergunta, perguntas novas, validação (espelha os limites do
 * servidor, `SurveyService`) e checagem das respostas antes de enviar.
 */
import type { Identification, QuestionType, SurveyAnswer, SurveyInput, SurveyQuestion, SurveyReport, SurveyView } from './surveys-api';

export const MAX_QUESTIONS = 30;
export const MAX_OPTIONS = 12;
export const MAX_TITLE = 255;
export const MAX_TEXT = 2000;

export const QUESTION_TYPES: { type: QuestionType; label: string; hint: string }[] = [
  { type: 'scale5', label: 'Nota de 1 a 5', hint: 'Média e distribuição' },
  { type: 'nps', label: 'NPS de 0 a 10', hint: 'Mostra o índice de recomendação' },
  { type: 'yesno', label: 'Sim ou não', hint: 'Mostra a porcentagem de sim' },
  { type: 'single', label: 'Escolha única', hint: 'Uma opção entre várias' },
  { type: 'multi', label: 'Várias opções', hint: 'Pode marcar mais de uma' },
  { type: 'traffic', label: 'Semáforo', hint: 'Ótimo, atenção ou ruim' },
  { type: 'emoji', label: 'Emoji', hint: 'Bom, médio ou ruim' },
  { type: 'text', label: 'Texto livre', hint: 'Comentários agrupados no relatório' },
];

export const IDENTIFICATION_LABEL: Record<Identification, string> = {
  anonymous: 'Anônima',
  confidential: 'Confidencial',
  identified: 'Com nome',
};

export const IDENTIFICATION_HELP: Record<Identification, string> = {
  anonymous: 'Não pede login e o sistema não guarda quem respondeu. Ninguém vê o autor, nem você.',
  confidential: 'Pede login. Só você vê o nome de quem respondeu; quem recebe o relatório vê sem nome.',
  identified: 'Pede login. O nome aparece junto de cada resposta no relatório.',
};

export const SUBJECT_LABEL: Record<SurveyInput['subjectKind'], string> = {
  tool: 'Uma ferramenta',
  work: 'Uma entrega ou projeto',
  squad: 'Clima da squad',
  free: 'Tema livre',
};

export const TRAFFIC_LABEL: Record<string, string> = { green: 'Ótimo', yellow: 'Atenção', red: 'Ruim' };
export const EMOJI_LABEL: Record<string, string> = { happy: 'Bom', neutral: 'Médio', sad: 'Ruim' };

let seq = 0;
export function newQuestionKey(): string {
  seq += 1;
  return `q-${Date.now().toString(36)}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function newQuestion(type: QuestionType = 'scale5'): SurveyQuestion {
  return { key: newQuestionKey(), title: '', description: '', type, required: true, options: needsOptions(type) ? ['', ''] : [] };
}

export function needsOptions(type: QuestionType): boolean {
  return type === 'single' || type === 'multi';
}

export function emptySurvey(): SurveyInput {
  return {
    title: '', intro: '', subjectKind: 'tool', subjectName: '', subjectOwner: '', identification: 'anonymous',
    minResponses: 5, invitedCount: null, closesAt: null, questions: [newQuestion('scale5')], reportViewerEmails: [],
  };
}

export interface SurveyErrors {
  title?: string;
  questions?: string;
  /** Erro por chave de pergunta. */
  byQuestion: Record<string, string>;
}

export function validateSurvey(s: SurveyInput): SurveyErrors {
  const errors: SurveyErrors = { byQuestion: {} };
  if (!s.title.trim()) errors.title = 'Dê um título para a pesquisa.';
  else if (s.title.trim().length > MAX_TITLE) errors.title = `O título passa de ${MAX_TITLE} caracteres.`;
  if (s.questions.length === 0) errors.questions = 'Adicione pelo menos uma pergunta.';
  else if (s.questions.length > MAX_QUESTIONS) errors.questions = `No máximo ${MAX_QUESTIONS} perguntas.`;
  for (const q of s.questions) {
    if (!q.title.trim()) errors.byQuestion[q.key] = 'Escreva a pergunta.';
    else if (q.title.trim().length > MAX_TITLE) errors.byQuestion[q.key] = `A pergunta passa de ${MAX_TITLE} caracteres.`;
    else if (needsOptions(q.type)) {
      const opts = q.options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) errors.byQuestion[q.key] = 'Coloque pelo menos 2 opções.';
      else if (new Set(opts).size !== opts.length) errors.byQuestion[q.key] = 'As opções precisam ser diferentes.';
      else if (opts.length > MAX_OPTIONS) errors.byQuestion[q.key] = `No máximo ${MAX_OPTIONS} opções.`;
    }
  }
  return errors;
}

export function hasErrors(e: SurveyErrors): boolean {
  return !!e.title || !!e.questions || Object.keys(e.byQuestion).length > 0;
}

/** Corpo para o servidor: textos aparados e opções vazias removidas. */
export function cleanSurvey(s: SurveyInput): SurveyInput {
  return {
    ...s,
    title: s.title.trim(),
    intro: s.intro.trim(),
    subjectName: s.subjectName.trim(),
    subjectOwner: s.subjectOwner.trim(),
    questions: s.questions.map((q) => ({
      ...q,
      title: q.title.trim(),
      description: (q.description ?? '').trim(),
      options: needsOptions(q.type) ? q.options.map((o) => o.trim()).filter(Boolean) : [],
    })),
  };
}

export type AnswerMap = Record<string, { value?: string; values?: string[]; text?: string }>;

export function isAnswered(a: AnswerMap[string] | undefined): boolean {
  if (!a) return false;
  return !!(a.value && a.value.trim()) || !!(a.values && a.values.length) || !!(a.text && a.text.trim());
}

/** Quantas perguntas já têm resposta. */
export function answeredCount(questions: SurveyQuestion[], answers: AnswerMap): number {
  return questions.filter((q) => isAnswered(answers[q.key])).length;
}

/** Primeira pergunta obrigatória sem resposta, ou null quando pode enviar. */
export function firstMissing(questions: SurveyQuestion[], answers: AnswerMap): SurveyQuestion | null {
  return questions.find((q) => q.required && !isAnswered(answers[q.key])) ?? null;
}

export function toAnswers(questions: SurveyQuestion[], answers: AnswerMap): SurveyAnswer[] {
  const out: SurveyAnswer[] = [];
  for (const q of questions) {
    const a = answers[q.key];
    if (!isAnswered(a)) continue;
    out.push({ questionKey: q.key, ...(a.values?.length ? { values: a.values } : {}), ...(a.value ? { value: a.value } : {}), ...(a.text?.trim() ? { text: a.text.trim() } : {}) });
  }
  return out;
}

/** Rótulo de uma resposta do relatório (sim/não, semáforo e emoji vêm em código). */
export function valueLabel(type: QuestionType, value: string): string {
  if (type === 'yesno') return value === 'yes' ? 'Sim' : 'Não';
  if (type === 'traffic') return TRAFFIC_LABEL[value] ?? value;
  if (type === 'emoji') return EMOJI_LABEL[value] ?? value;
  return value;
}

/** Valores possíveis, na ordem em que o relatório os mostra. */
export function valueOrder(q: Pick<SurveyQuestion, 'type' | 'options'>): string[] {
  switch (q.type) {
    case 'scale5': return ['5', '4', '3', '2', '1'];
    case 'nps': return ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'];
    case 'yesno': return ['yes', 'no'];
    case 'traffic': return ['green', 'yellow', 'red'];
    case 'emoji': return ['happy', 'neutral', 'sad'];
    default: return q.options;
  }
}

export function surveyLink(origin: string, id: string): string {
  return `${origin}/pesquisa/${id}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Separa e-mails colados (vírgula, ponto e vírgula, espaço ou quebra de linha); devolve os válidos, sem repetir, e os inválidos. */
export function parseEmails(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean)) {
    if (EMAIL.test(raw)) { if (!valid.includes(raw)) valid.push(raw); } else invalid.push(raw);
  }
  return { valid, invalid };
}

/** Corpo de edição a partir da pesquisa que o servidor devolveu, trocando só a lista de quem vê o relatório. */
export function inputFromView(v: SurveyView, viewerEmails: string[]): SurveyInput {
  return {
    title: v.title, intro: v.intro ?? '', subjectKind: v.subjectKind, subjectName: v.subjectName ?? '', subjectOwner: v.subjectOwner ?? '',
    identification: v.identification, minResponses: v.minResponses, invitedCount: v.invitedCount ?? null, closesAt: v.closesAt ?? null,
    questions: v.questions, reportViewerEmails: viewerEmails,
  };
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v);
  // Protege contra fórmula em planilha: texto que começa com = + - @ vira texto.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV do relatório (só agregados e comentários, nunca autor). Separador ponto e vírgula, como o Excel em português espera. */
export function reportToCsv(report: SurveyReport, questions: SurveyQuestion[]): string {
  const meta = new Map(questions.map((q) => [q.key, q]));
  const rows: (string | number | null)[][] = [
    ['Pesquisa', report.title],
    ['Respostas', report.responses],
    ['Convidados', report.invitedCount],
    [],
    ['Pergunta', 'Tipo', 'Resposta', 'Quantidade'],
  ];
  for (const q of report.questions) {
    if (q.type === 'text') {
      for (const c of q.comments) rows.push([q.title, 'Texto livre', c, 1]);
      continue;
    }
    const m = meta.get(q.key) ?? { type: q.type, options: [] };
    for (const k of valueOrder(m)) rows.push([q.title, q.type, valueLabel(q.type, k), q.distribution[k] ?? 0]);
    if (q.average !== null) rows.push([q.title, q.type, 'Média', q.average]);
    if (q.nps !== null) rows.push([q.title, q.type, 'NPS', q.nps]);
    if (q.yesShare !== null) rows.push([q.title, q.type, '% sim', q.yesShare]);
  }
  rows.push([], ['Dia', 'Respostas']);
  for (const [day, n] of Object.entries(report.perDay).sort(([a], [b]) => a.localeCompare(b))) rows.push([day, n]);
  return rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}

/**
 * A API devolve instantes em UTC sem o "Z" ("2026-12-09T05:55:50.268432"); o navegador leria isso como horário local
 * (3 h no futuro em Brasília). Sem fuso na string, trata como UTC.
 */
export function parseServerDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const d = new Date(hasZone || !iso.includes('T') ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}
