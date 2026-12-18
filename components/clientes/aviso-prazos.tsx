"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { marcarAvisoVistoAction } from "@/app/actions/clientes";
import { cn } from "@/lib/utils";
import { NIVEL_INFO, textoIntervalo, type NivelPrazo } from "@/lib/clientes/prazos";

export type ItemAviso = { id: string; cliente: string; clienteId: string; numero: string | null; texto: string; nivel: NivelPrazo };

/** Janela de aviso de prazos: abre ao entrar no sistema, conforme a frequência escolhida em /prazos/alertas. */
export function AvisoPrazos({ itens, intervaloHoras }: { itens: ItemAviso[]; intervaloHoras: number }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(true);
  const fechar = React.useCallback(() => {
    setOpen(false);
    void marcarAvisoVistoAction();
  }, []);
  // não interrompe quem já está olhando os prazos ou mudando a configuração
  if (pathname.startsWith("/prazos")) return null;
  const atrasados = itens.filter((i) => i.nivel === "atrasado").length;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && fechar()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellRing className="h-6 w-6 text-orange-600" aria-hidden /> Prazos de entrega
          </DialogTitle>
          <DialogDescription>
            {atrasados ? `${atrasados} pedido(s) atrasado(s). ` : ""}
            {itens.length} pedido(s) pedem atenção.
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-2xl border-2 border-slate-200">
          {itens.slice(0, 30).map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <Link href={`/clientes/${i.clienteId}`} onClick={fechar} className="block truncate font-bold hover:underline">
                  {i.cliente}
                </Link>
                {i.numero && <span className="text-sm text-slate-500">Orçamento {i.numero}</span>}
              </div>
              <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold", NIVEL_INFO[i.nivel].classe)}>{i.texto}</span>
            </li>
          ))}
        </ul>
        {itens.length > 30 && <p className="text-sm text-slate-500">E mais {itens.length - 30}…</p>}
        <p className="text-xs text-slate-500">
          Próximo aviso: {intervaloHoras === 0 ? "na próxima vez que entrar" : textoIntervalo(intervaloHoras)}.{" "}
          <Link href="/prazos/alertas" onClick={fechar} className="font-semibold text-orange-700 hover:underline">Mudar</Link>
        </p>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={fechar}>
            Lembrar depois
          </Button>
          <Button size="lg" asChild>
            <Link href="/prazos" onClick={fechar}>Ver todos os prazos</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
