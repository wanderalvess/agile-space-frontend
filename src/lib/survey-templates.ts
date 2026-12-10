/**
 * Modelos da pesquisa livre: carregam perguntas, assunto e privacidade. Cada chamada de `build` gera chaves novas
 * (as perguntas são editáveis depois, então nada é compartilhado entre pesquisas).
 */
import { newQuestion } from './survey-form';
import type { Identification, QuestionType, SubjectKind, SurveyInput, SurveyQuestion } from './surveys-api';

export type SurveyTemplateId = 'blank' | 'tool' | 'work' | 'nps';

export interface SurveyTemplate {
  id: SurveyTemplateId;
  name: string;
  desc: string;
  subjectKind: SubjectKind;
  identification: Identification;
  minResponses: number;
  /** Título sugerido (só entra se o título ainda estiver vazio). */
  title: string;
  intro: string;
  questions: { title: string; type: QuestionType; required?: boolean; options?: string[] }[];
}

export const SURVEY_TEMPLATES: SurveyTemplate[] = [
  {
    id: 'blank', name: 'Em branco', desc: 'Uma pergunta de nota, para você montar do zero.',
    subjectKind: 'tool', identification: 'anonymous', minResponses: 5, title: '', intro: '',
    questions: [{ title: '', type: 'scale5' }],
  },
  {
    id: 'tool', name: 'Teste de uma ferramenta', desc: 'Usou, foi útil, é fácil, recomendaria e o que melhorar. Serve para provar que foi testada.',
    subjectKind: 'tool', identification: 'anonymous', minResponses: 5,
    title: 'O que você achou da ferramenta?', intro: 'Leva 2 minutos. Sua resposta ajuda a decidir o que melhorar.',
    questions: [
      { title: 'Você usou a ferramenta?', type: 'yesno' },
      { title: 'Ela foi útil para o seu trabalho?', type: 'scale5' },
      { title: 'Foi fácil de usar?', type: 'scale5' },
      { title: 'Você recomendaria a ferramenta a um colega?', type: 'nps' },
      { title: 'O que precisa melhorar?', type: 'text', required: false },
    ],
  },
  {
    id: 'work', name: 'Entrega ou projeto', desc: 'Se atendeu, se melhora a produtividade, a frequência de uso e comentários.',
    subjectKind: 'work', identification: 'anonymous', minResponses: 5,
    title: 'A entrega atendeu ao que você esperava?', intro: 'Leva 2 minutos. Responda pensando no que foi entregue, não em quem fez.',
    questions: [
      { title: 'A entrega atendeu ao que você esperava?', type: 'scale5' },
      { title: 'Ela está melhorando a sua produtividade?', type: 'yesno' },
      { title: 'Com que frequência você usa?', type: 'single', options: ['Todo dia', 'Algumas vezes por semana', 'Raramente', 'Ainda não usei'] },
      { title: 'Algum comentário ou sugestão?', type: 'text', required: false },
    ],
  },
  {
    id: 'nps', name: 'NPS rápido', desc: 'Uma nota de recomendação de 0 a 10 e o motivo. Para medir em poucos segundos.',
    subjectKind: 'free', identification: 'anonymous', minResponses: 5,
    title: 'De 0 a 10, o quanto você recomendaria?', intro: 'Duas perguntas, menos de um minuto.',
    questions: [
      { title: 'De 0 a 10, o quanto você recomendaria?', type: 'nps' },
      { title: 'Por que essa nota?', type: 'text', required: false },
    ],
  },
];

export function getSurveyTemplate(id: string): SurveyTemplate {
  return SURVEY_TEMPLATES.find((t) => t.id === id) ?? SURVEY_TEMPLATES[0];
}

/** Aplica um modelo à pesquisa atual: troca perguntas, assunto e privacidade; mantém prazo, convidados e quem vê. */
export function applyTemplate(current: SurveyInput, id: SurveyTemplateId): SurveyInput {
  const t = getSurveyTemplate(id);
  const questions: SurveyQuestion[] = t.questions.map((q) => ({
    ...newQuestion(q.type),
    title: q.title,
    required: q.required ?? true,
    options: q.options ?? newQuestion(q.type).options,
  }));
  return {
    ...current,
    subjectKind: t.subjectKind,
    identification: t.identification,
    minResponses: t.minResponses,
    title: current.title.trim() ? current.title : t.title,
    intro: current.intro.trim() ? current.intro : t.intro,
    questions,
  };
}
