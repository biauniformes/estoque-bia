"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { salvarAlertaConfigAction } from "@/app/actions/clientes";
import { cn } from "@/lib/utils";
import { textoIntervalo, type AlertaConfig } from "@/lib/clientes/prazos";

const FREQUENCIAS = [
  { horas: 0, rotulo: "Toda vez que eu entrar" },
  { horas: 4, rotulo: "A cada 4 horas" },
  { horas: 24, rotulo: "Uma vez por dia" },
  { horas: 48, rotulo: "A cada 2 dias" },
  { horas: 72, rotulo: "A cada 3 dias" },
  { horas: 168, rotulo: "Uma vez por semana" },
];
const ANTECEDENCIAS = [3, 5, 7, 10, 15, 30];
const URGENTES = [1, 2, 3, 5];

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={ativo}
      onClick={onClick}
      className={cn(
        "min-h-12 rounded-xl border-2 px-4 text-base font-bold transition-colors",
        ativo ? "border-brand bg-brand text-black" : "border-slate-300 bg-white text-slate-700 hover:border-brand hover:bg-orange-50",
      )}
    >
      {children}
    </button>
  );
}

function Numero({ id, valor, onChange, max, sufixo }: { id: string; valor: number; onChange: (n: number) => void; max: number; sufixo: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <input
        id={id}
        inputMode="numeric"
        value={String(valor)}
        onChange={(e) => onChange(Math.min(max, parseInt(e.target.value.replace(/\D/g, "") || "0", 10)))}
        className="h-12 w-20 rounded-xl border-2 border-slate-300 bg-white px-3 text-right text-lg font-bold tabular-nums focus-visible:border-brand focus-visible:outline-none"
      />
      <span className="text-sm font-semibold text-slate-600">{sufixo}</span>
    </span>
  );
}

export function AlertasForm({ inicial }: { inicial: AlertaConfig }) {
  const router = useRouter();
  const [c, setC] = React.useState(inicial);
  const [pending, start] = React.useTransition();
  const freqPersonalizada = !FREQUENCIAS.some((f) => f.horas === c.intervalo_horas);
  const set = (k: keyof AlertaConfig, v: number | boolean) => setC((o) => ({ ...o, [k]: v }));

  const salvar = () =>
    start(async () => {
      const r = await salvarAlertaConfigAction({ ativo: c.ativo, antecedencia_dias: c.antecedencia_dias, urgente_dias: c.urgente_dias, intervalo_horas: c.intervalo_horas });
      if (r.ok) {
        toast.success("Preferências de aviso salvas.");
        router.refresh();
      } else toast.error(r.error);
    });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-lg font-extrabold">Aviso de prazos ao entrar no sistema</p>
          <p className="text-sm text-slate-500">Uma janela mostra os pedidos atrasados e os que vencem em breve.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={c.ativo}
          onClick={() => set("ativo", !c.ativo)}
          className={cn("relative h-9 w-16 rounded-full transition-colors", c.ativo ? "bg-emerald-500" : "bg-slate-300")}
        >
          <span className="sr-only">{c.ativo ? "Ligado" : "Desligado"}</span>
          <span className={cn("absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-all", c.ativo ? "left-8" : "left-1")} />
        </button>
      </Card>

      <fieldset disabled={!c.ativo} className={cn("space-y-5", !c.ativo && "opacity-50")}>
        <Card className="p-5">
          <p className="text-lg font-extrabold">De quanto em quanto tempo me avisar?</p>
          <p className="mb-3 text-sm text-slate-500">Depois de ver o aviso e tocar em “Lembrar depois”, ele só volta depois desse tempo.</p>
          <div role="radiogroup" aria-label="Frequência do aviso" className="flex flex-wrap gap-2">
            {FREQUENCIAS.map((f) => (
              <Chip key={f.horas} ativo={c.intervalo_horas === f.horas} onClick={() => set("intervalo_horas", f.horas)}>
                {f.rotulo}
              </Chip>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="freq" className={cn("text-sm font-semibold", freqPersonalizada ? "text-slate-900" : "text-slate-600")}>Ou personalizado: a cada</label>
            <Numero id="freq" valor={c.intervalo_horas} onChange={(n) => set("intervalo_horas", n)} max={8760} sufixo="horas" />
          </div>
        </Card>

        <Card className="p-5">
          <p className="text-lg font-extrabold">Começar a avisar quantos dias antes da entrega?</p>
          <p className="mb-3 text-sm text-slate-500">Pedidos com entrega dentro desse período entram no aviso. Atrasados sempre entram.</p>
          <div role="radiogroup" aria-label="Antecedência" className="flex flex-wrap gap-2">
            {ANTECEDENCIAS.map((d) => (
              <Chip key={d} ativo={c.antecedencia_dias === d} onClick={() => set("antecedencia_dias", d)}>
                {d} dias
              </Chip>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="antec" className="text-sm font-semibold text-slate-600">Ou personalizado:</label>
            <Numero id="antec" valor={c.antecedencia_dias} onChange={(n) => set("antecedencia_dias", n)} max={365} sufixo="dias antes" />
          </div>
        </Card>

        <Card className="p-5">
          <p className="text-lg font-extrabold">Quando o prazo fica “urgente” (em laranja)?</p>
          <p className="mb-3 text-sm text-slate-500">Faltando esse número de dias ou menos.</p>
          <div role="radiogroup" aria-label="Urgente" className="flex flex-wrap gap-2">
            {URGENTES.map((d) => (
              <Chip key={d} ativo={c.urgente_dias === d} onClick={() => set("urgente_dias", d)}>
                {d} {d === 1 ? "dia" : "dias"}
              </Chip>
            ))}
          </div>
        </Card>
      </fieldset>

      <Card className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 p-5">
        <p className="text-sm text-slate-700">
          {c.ativo ? (
            <>
              Resumo: aviso <strong>{textoIntervalo(c.intervalo_horas)}</strong>, a partir de <strong>{c.antecedencia_dias} dias</strong> antes da entrega; urgente com{" "}
              <strong>{c.urgente_dias} {c.urgente_dias === 1 ? "dia" : "dias"}</strong> ou menos.
            </>
          ) : (
            "Aviso desligado. Os prazos continuam no painel."
          )}
        </p>
        <Button size="lg" loading={pending} onClick={salvar}>
          Salvar
        </Button>
      </Card>
    </div>
  );
}
