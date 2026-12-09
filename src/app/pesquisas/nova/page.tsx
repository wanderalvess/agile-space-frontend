import { redirect } from 'next/navigation';

/** Endereço antigo: abre o Radar de clima com o diálogo já em "Pesquisa livre". */
export default function OldNewSurveyPage() {
  redirect('/health-check?nova=livre');
}
