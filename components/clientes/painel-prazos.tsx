"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/states";
import { PrazoBadge } from "./prazo-badge";
import { atualizarOrcamentoAction } from "@/app/actions/clientes";
import { cn, formatBRL } from "@/lib/utils";
import { NIVEL_INFO, STATUS_ORCAMENTO, nivelPrazo, rotuloStatus, type AlertaConfig, type NivelPrazo } from "@/lib/clientes/prazos";
import type { OrcamentoComCliente } from "@/services/clientes";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ATIVOS = STATUS_ORCAMENTO.filter((s) => s.ativo);

function Linha({ o, hoje, cfg, mostrarCliente }: { o: OrcamentoComCliente; hoje: string; cfg: AlertaConfig; mostrarCliente: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const mudar = (status: string, msg: string) =>
    start(async () => {
      const r = await atualizarOrcamentoAction(o.id, { status });
      if (r.ok) {
        toast.success(msg);
        router.refresh();
      } else toast.error(r.error);
    });
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <PrazoBadge prazo={o.prazo_entrega} hoje={hoje} cfg={cfg} className="w-36 shrink-0" />
      <div className="min-w-48 flex-1">
        {mostrarCliente && (
          <Link href={`/clientes/${o.cliente.id}`} className="font-bold hover:text-orange-700 hover:underline">
            {o.cliente.razao_social}
          </Link>
        )}
        <p className={cn(mostrarCliente ? "text-sm text-slate-600" : "font-semibold")}>
          {o.numero ? `Orçamento ${o.numero}` : "Orçamento"}
          {o.descricao && <> · {o.descricao}</>}
          {o.valor_total ? <> · {formatBRL(Number(o.valor_total))}</> : null}
        </p>
      </div>
      <select
        value={o.status}
        disabled={pending}
        aria-label="Situação"
        onChange={(e) => mudar(e.target.value, `Situação: ${rotuloStatus(e.target.value)}.`)}
        className="h-10 rounded-xl border-2 border-slate-300 bg-white px-3 text-sm font-semibold"
      >
        {STATUS_ORCAMENTO.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>
      <Button size="sm" variant="outline" loading={pending} onClick={() => mudar("entregue", "Marcado como entregue hoje.")}>
        <CheckCircle2 className="h-4 w-4" aria-hidden /> Entregue
      </Button>
    </li>
  );
}

export function PainelPrazos({ itens, hoje, cfg }: { itens: OrcamentoComCliente[]; hoje: string; cfg: AlertaConfig }) {
  const [ver, setVer] = React.useState<"prazo" | "cliente">("prazo");
  const [busca, setBusca] = React.useState("");
  const [status, setStatus] = React.useState("");

  const filtrados = React.useMemo(() => {
    const t = norm(busca.trim());
    return itens.filter(
      (o) => (!status || o.status === status) && (!t || norm(`${o.cliente.razao_social} ${o.numero ?? ""} ${o.descricao ?? ""}`).includes(t)),
    );
  }, [itens, busca, status]);

  const porNivel = React.useMemo(() => {
    const g = new Map<NivelPrazo, OrcamentoComCliente[]>();
    for (const o of filtrados) {
      const n = nivelPrazo(o.prazo_entrega, hoje, cfg);
      g.set(n, [...(g.get(n) ?? []), o]);
    }
    return [...g.entries()].sort((a, b) => NIVEL_INFO[a[0]].ordem - NIVEL_INFO[b[0]].ordem);
  }, [filtrados, hoje, cfg]);

  const porCliente = React.useMemo(() => {
    const g = new Map<string, { nome: string; id: string; itens: OrcamentoComCliente[] }>();
    for (const o of filtrados) {
      const c = g.get(o.cliente.id) ?? { nome: o.cliente.razao_social, id: o.cliente.id, itens: [] };
      c.itens.push(o);
      g.set(o.cliente.id, c);
    }
    // cliente com a entrega mais próxima primeiro
    return [...g.values()].sort((a, b) => (a.itens[0].prazo_entrega ?? "9999").localeCompare(b.itens[0].prazo_entrega ?? "9999"));
  }, [filtrados]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
        <div role="radiogroup" aria-label="Organizar por" className="flex rounded-xl border-2 border-slate-300 p-1">
          {(
            [
              ["prazo", "Por urgência"],
              ["cliente", "Por cliente"],
            ] as const
          ).map(([v, r]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={ver === v}
              onClick={() => setVer(v)}
              className={cn("rounded-lg px-4 py-2 text-sm font-bold", ver === v ? "bg-black text-white" : "text-slate-600 hover:bg-slate-100")}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar por cliente ou orçamento"
            aria-label="Filtrar"
            className="h-12 w-full rounded-xl border-2 border-slate-300 bg-white pl-11 pr-4 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação" className="h-12 rounded-xl border-2 border-slate-300 bg-white px-3 font-semibold">
          <option value="">Todas as situações</option>
          {ATIVOS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      {filtrados.length === 0 ? (
        <EmptyState
          title={itens.length ? "Nada com esse filtro" : "Nenhum pedido em aberto"}
          description={itens.length ? "Mude o filtro para ver os outros." : "Quando um orçamento aprovado for anexado na pasta do cliente, o prazo aparece aqui."}
        />
      ) : ver === "prazo" ? (
        porNivel.map(([nivel, lista]) => (
          <section key={nivel} aria-label={NIVEL_INFO[nivel].titulo}>
            <h2 className={cn("flex items-center justify-between border-y px-4 py-2 text-sm font-extrabold uppercase tracking-wide", NIVEL_INFO[nivel].classe)}>
              {nivel === "atencao" ? `Próximos ${cfg.antecedencia_dias} dias` : NIVEL_INFO[nivel].titulo}
              <span>{lista.length}</span>
            </h2>
            <ul className="divide-y divide-slate-100">
              {lista.map((o) => (
                <Linha key={o.id} o={o} hoje={hoje} cfg={cfg} mostrarCliente />
              ))}
            </ul>
          </section>
        ))
      ) : (
        porCliente.map((c) => {
          const total = c.itens.reduce((s, o) => s + Number(o.valor_total ?? 0), 0);
          return (
            <section key={c.id} aria-label={c.nome}>
              <h2 className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-200 bg-slate-50 px-4 py-2">
                <Link href={`/clientes/${c.id}`} className="font-extrabold hover:text-orange-700 hover:underline">
                  {c.nome}
                </Link>
                <span className="text-sm font-semibold text-slate-600">
                  {c.itens.length} em aberto{total ? ` · ${formatBRL(total)}` : ""}
                </span>
              </h2>
              <ul className="divide-y divide-slate-100">
                {c.itens.map((o) => (
                  <Linha key={o.id} o={o} hoje={hoje} cfg={cfg} mostrarCliente={false} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </Card>
  );
}
