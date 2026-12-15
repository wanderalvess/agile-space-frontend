"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SquadPanelsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/squad/metricas?pergunta=papel&papel=custom");
  }, [router]);

  return null;
}
