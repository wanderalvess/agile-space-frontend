import { redirect } from "next/navigation";

// O painel de cada papel virou atalho para uma pergunta das Métricas. Esta rota fica só como redirecionamento.
export default function AgileMasterDashboardLegacyRedirect() {
  redirect("/squad/metricas?pergunta=papel&papel=agile-master");
}
