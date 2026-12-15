import { redirect } from "next/navigation";

// O painel de cada papel virou atalho para uma pergunta das Métricas. Esta rota fica só como redirecionamento.
export default function ProductOwnerDashboardLegacyRedirect() {
  redirect("/squad/metricas?pergunta=papel&papel=product-owner");
}
