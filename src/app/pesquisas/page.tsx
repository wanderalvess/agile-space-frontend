import { redirect } from 'next/navigation';

/** As pesquisas livres moraram aqui até a v4.32.2; agora ficam no Radar de clima. */
export default function OldSurveysPage() {
  redirect('/health-check');
}
