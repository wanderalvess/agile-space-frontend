import { redirect } from 'next/navigation';

/** Endereço antigo do relatório: o mesmo relatório agora fica no Radar de clima. */
export default async function OldSurveyReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/health-check/livre/${encodeURIComponent(id)}`);
}
