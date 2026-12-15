import { redirect } from "next/navigation";

// Atalho antigo: a pergunta dos painéis por papel (Métricas) abre sozinha no painel do papel de quem está logado.
export default function SquadDashboardsLegacyRedirect() {
  redirect("/squad/metricas?pergunta=papel");
}
