import { cn } from "@/lib/utils";
import { NIVEL_INFO, formatDataBR, nivelPrazo, textoPrazo, type AlertaConfig, type NivelPrazo } from "@/lib/clientes/prazos";

export function PrazoBadge({
  prazo,
  hoje,
  cfg,
  ativo = true,
  className,
}: {
  prazo: string | null;
  hoje: string;
  cfg: Pick<AlertaConfig, "antecedencia_dias" | "urgente_dias">;
  /** entregue/cancelado: mostra só a data, sem urgência */
  ativo?: boolean;
  className?: string;
}) {
  if (!ativo) return <span className={cn("tabular-nums text-slate-500", className)}>{formatDataBR(prazo)}</span>;
  const nivel: NivelPrazo = nivelPrazo(prazo, hoje, cfg);
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <span className={cn("w-fit rounded-full border px-2.5 py-0.5 text-xs font-bold", NIVEL_INFO[nivel].classe)}>{textoPrazo(prazo, hoje)}</span>
      {prazo && <span className="text-xs tabular-nums text-slate-500">{formatDataBR(prazo)}</span>}
    </span>
  );
}
