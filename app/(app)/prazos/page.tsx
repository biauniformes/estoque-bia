import Link from "next/link";
import { AlarmClock, BellRing, CalendarCheck, CalendarClock, Users, Wallet } from "lucide-react";
import { requireClientes } from "@/lib/auth/session";
import { getAlertaConfig, listEntreguesRecentes, listOrcamentosEmAberto } from "@/services/clientes";
import { PageHeader, StatCard } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/states";
import { PainelPrazos } from "@/components/clientes/painel-prazos";
import { formatBRL } from "@/lib/utils";
import { hojeBR, nivelPrazo, somaDias, textoIntervalo } from "@/lib/clientes/prazos";

export const metadata = { title: "Prazos de entrega" };

export default async function PrazosPage() {
  const profile = await requireClientes();
  const hoje = hojeBR();
  let dados: [Awaited<ReturnType<typeof listOrcamentosEmAberto>>, Awaited<ReturnType<typeof getAlertaConfig>>, Awaited<ReturnType<typeof listEntreguesRecentes>>];
  try {
    dados = await Promise.all([listOrcamentosEmAberto(), getAlertaConfig(profile.id), listEntreguesRecentes(somaDias(hoje, -90))]);
  } catch {
    return (
      <>
        <PageHeader title="Prazos de entrega" />
        <ErrorState
          title="Falta atualizar o banco de dados"
          description="Rode o arquivo supabase/migrations/0021_clientes_orcamentos.sql no SQL Editor do Supabase e recarregue esta página."
        />
      </>
    );
  }
  const [itens, cfg, entregues] = dados;
  const niveis = itens.map((o) => nivelPrazo(o.prazo_entrega, hoje, cfg));
  const atrasados = niveis.filter((n) => n === "atrasado").length;
  const hojeN = niveis.filter((n) => n === "hoje").length;
  const proximos = niveis.filter((n) => n === "urgente" || n === "atencao").length;
  const valorAberto = itens.reduce((s, o) => s + Number(o.valor_total ?? 0), 0);
  const clientes = new Set(itens.map((o) => o.cliente_id)).size;
  const comPrazo = entregues.filter((e) => e.prazo_entrega && e.entregue_em);
  const noPrazo = comPrazo.filter((e) => e.entregue_em! <= e.prazo_entrega!).length;

  return (
    <>
      <PageHeader
        title="Prazos de entrega"
        description="Todos os pedidos aprovados em aberto, de todos os clientes."
        actions={
          <>
            <Button asChild size="lg" variant="outline">
              <Link href="/prazos/alertas">
                <BellRing className="h-5 w-5" aria-hidden /> Configurar avisos
              </Link>
            </Button>
            <Button asChild size="lg">
              <Link href="/clientes">
                <Users className="h-5 w-5" aria-hidden /> Clientes
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Atrasados" value={atrasados} icon={<AlarmClock className="h-7 w-7" aria-hidden />} tone={atrasados ? "danger" : "neutral"} />
        <StatCard label="Entregar hoje" value={hojeN} icon={<CalendarCheck className="h-7 w-7" aria-hidden />} tone={hojeN ? "danger" : "neutral"} />
        <StatCard label={`Próximos ${cfg.antecedencia_dias} dias`} value={proximos} icon={<CalendarClock className="h-7 w-7" aria-hidden />} tone={proximos ? "warning" : "neutral"} />
        <StatCard label="Em aberto" value={itens.length} icon={<Wallet className="h-7 w-7" aria-hidden />} tone="info" hint={`${clientes} cliente(s)${valorAberto ? ` · ${formatBRL(valorAberto)}` : ""}`} />
        <StatCard
          label="Entregues no prazo"
          value={comPrazo.length ? `${Math.round((noPrazo / comPrazo.length) * 100)}%` : "—"}
          icon={<CalendarCheck className="h-7 w-7" aria-hidden />}
          tone="success"
          hint={comPrazo.length ? `${noPrazo} de ${comPrazo.length} nos últimos 90 dias` : "últimos 90 dias"}
        />
      </div>

      <p className="mb-3 text-sm text-slate-500">
        Aviso {cfg.ativo ? textoIntervalo(cfg.intervalo_horas) : "desligado"} · começa {cfg.antecedencia_dias} dias antes da entrega · urgente com {cfg.urgente_dias} dia(s) ou menos.{" "}
        <Link href="/prazos/alertas" className="font-semibold text-orange-700 hover:underline">Mudar</Link>
      </p>

      <PainelPrazos itens={itens} hoje={hoje} cfg={cfg} />
    </>
  );
}
