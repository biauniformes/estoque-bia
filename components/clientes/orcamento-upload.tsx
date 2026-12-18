"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, FileSearch, FileUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { lerOrcamentoAction, salvarOrcamentoAction } from "@/app/actions/clientes";
import { calcularPrazo, formatCnpj, formatDataBR, hojeBR, type LeituraOrcamento } from "@/lib/clientes/prazos";

type Campos = { numero: string; descricao: string; valor: string; dataOrcamento: string; dataAprovacao: string; prazoEntrega: string; observacoes: string };

/** Anexar orçamento aprovado: escolhe o PDF → o sistema lê → a pessoa confere/corrige → guarda. */
export function OrcamentoUpload({ clienteId, clienteCnpj }: { clienteId: string; clienteCnpj: string | null }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [arquivo, setArquivo] = React.useState<File | null>(null);
  const [leitura, setLeitura] = React.useState<LeituraOrcamento | null>(null);
  const [lendo, setLendo] = React.useState(false);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [c, setC] = React.useState<Campos>(() => ({ numero: "", descricao: "", valor: "", dataOrcamento: "", dataAprovacao: hojeBR(), prazoEntrega: "", observacoes: "" }));
  const inputRef = React.useRef<HTMLInputElement>(null);

  const reset = () => {
    setArquivo(null);
    setLeitura(null);
    setErro(null);
    setC({ numero: "", descricao: "", valor: "", dataOrcamento: "", dataAprovacao: hojeBR(), prazoEntrega: "", observacoes: "" });
    if (inputRef.current) inputRef.current.value = "";
  };

  async function escolher(file: File | undefined) {
    if (!file) return;
    setErro(null);
    setArquivo(file);
    setLendo(true);
    try {
      const fd = new FormData();
      fd.set("arquivo", file);
      const r = await lerOrcamentoAction(fd);
      if (!r.ok) {
        setErro(r.error);
        setArquivo(null);
        return;
      }
      const l = r.data;
      setLeitura(l);
      setC((o) => ({
        ...o,
        numero: l.numero ?? "",
        valor: l.valorTotal ? l.valorTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "",
        dataOrcamento: l.dataOrcamento ?? "",
        prazoEntrega: calcularPrazo(l, o.dataAprovacao) ?? "",
      }));
    } catch {
      setErro("Falha de conexão ao ler o PDF. Tente de novo.");
      setArquivo(null);
    } finally {
      setLendo(false);
    }
  }

  /** Se o prazo veio em "N dias", mudar a data de aprovação recalcula a entrega. */
  function mudarAprovacao(v: string) {
    setC((o) => {
      const novo = { ...o, dataAprovacao: v };
      if (leitura && !leitura.prazoData && leitura.prazoDias && v) novo.prazoEntrega = calcularPrazo(leitura, v) ?? o.prazoEntrega;
      return novo;
    });
  }

  async function salvar() {
    if (!arquivo) return;
    setSalvando(true);
    setErro(null);
    try {
      const fd = new FormData();
      fd.set("arquivo", arquivo);
      fd.set("clienteId", clienteId);
      for (const [k, v] of Object.entries(c)) fd.set(k, v);
      const r = await salvarOrcamentoAction(fd);
      if (!r.ok) {
        setErro(r.error);
        return;
      }
      toast.success("Orçamento guardado na pasta do cliente. O prazo já está no painel.");
      setOpen(false);
      reset();
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  const cnpjDiferente = leitura && clienteCnpj && leitura.cnpjs.length > 0 && !leitura.cnpjs.includes(clienteCnpj);
  const set = (k: keyof Campos) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC((o) => ({ ...o, [k]: e.target.value }));

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <FileUp className="h-5 w-5" aria-hidden /> Anexar orçamento aprovado
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Orçamento aprovado</DialogTitle>
            <DialogDescription>Escolha o PDF. O sistema lê o prazo de entrega, o número e o valor — confira antes de guardar.</DialogDescription>
          </DialogHeader>

          {!arquivo ? (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-10 text-center hover:border-brand hover:bg-orange-50">
              <FileSearch className="h-10 w-10 text-slate-400" aria-hidden />
              <span className="text-lg font-bold">Escolher PDF do orçamento</span>
              <span className="text-sm text-slate-500">Até 5 MB</span>
              <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => escolher(e.target.files?.[0])} />
            </label>
          ) : lendo ? (
            <p role="status" className="rounded-2xl bg-slate-50 py-10 text-center text-lg font-semibold text-slate-600">
              Lendo o PDF…
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
                <span className="min-w-0 truncate font-semibold">{arquivo.name}</span>
                <Button type="button" size="sm" variant="ghost" onClick={reset}>
                  Trocar arquivo
                </Button>
              </div>

              {leitura && (
                <div className="rounded-xl border-2 border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-4 w-4" aria-hidden /> O que o sistema encontrou no PDF
                  </p>
                  <ul className="mt-1 list-inside list-disc">
                    <li>Número: {leitura.numero ?? "não encontrado"}</li>
                    <li>Data do orçamento: {leitura.dataOrcamento ? formatDataBR(leitura.dataOrcamento) : "não encontrada"}</li>
                    <li>
                      Prazo de entrega:{" "}
                      {leitura.prazoData
                        ? formatDataBR(leitura.prazoData)
                        : leitura.prazoDias
                          ? `${leitura.prazoDias} dias ${leitura.prazoUteis ? "úteis" : "corridos"} (contados da aprovação)`
                          : "não encontrado"}
                    </li>
                    {leitura.trechoPrazo && <li className="italic">“{leitura.trechoPrazo}”</li>}
                    <li>Valor total: {leitura.valorTotal ? leitura.valorTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "não encontrado"}</li>
                  </ul>
                  {leitura.avisos.map((a) => (
                    <p key={a} className="mt-2 flex items-start gap-1.5 font-semibold text-amber-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {a}
                    </p>
                  ))}
                  {cnpjDiferente && (
                    <p className="mt-2 flex items-start gap-1.5 font-semibold text-amber-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> O CNPJ deste cliente não aparece no PDF (achei {leitura.cnpjs.map(formatCnpj).join(", ")}). Confira se é o cliente certo.
                    </p>
                  )}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Data de aprovação *" htmlFor="o-aprov" hint="Dia em que o cliente aprovou">
                  <Input id="o-aprov" type="date" value={c.dataAprovacao} onChange={(e) => mudarAprovacao(e.target.value)} required />
                </Field>
                <Field label="Prazo de entrega *" htmlFor="o-prazo" hint={leitura?.prazoDias && !leitura.prazoData ? `Calculado: ${leitura.prazoDias} dias ${leitura.prazoUteis ? "úteis" : "corridos"}` : undefined}>
                  <Input id="o-prazo" type="date" value={c.prazoEntrega} onChange={set("prazoEntrega")} required aria-invalid={!c.prazoEntrega || undefined} />
                </Field>
                <Field label="Número do orçamento" htmlFor="o-num">
                  <Input id="o-num" value={c.numero} onChange={set("numero")} maxLength={40} />
                </Field>
                <Field label="Valor total (R$)" htmlFor="o-valor">
                  <Input id="o-valor" value={c.valor} onChange={set("valor")} inputMode="decimal" placeholder="0,00" />
                </Field>
                <Field label="Data do orçamento" htmlFor="o-data">
                  <Input id="o-data" type="date" value={c.dataOrcamento} onChange={set("dataOrcamento")} />
                </Field>
                <Field label="Descrição curta" htmlFor="o-desc" hint="Ex.: 50 camisetas polo + 20 calças">
                  <Input id="o-desc" value={c.descricao} onChange={set("descricao")} maxLength={300} />
                </Field>
                <Field label="Observações" htmlFor="o-obs" className="sm:col-span-2">
                  <Textarea id="o-obs" value={c.observacoes} onChange={set("observacoes")} maxLength={2000} className="min-h-20" />
                </Field>
              </div>
            </div>
          )}

          {erro && (
            <p role="alert" className="mt-3 flex items-center gap-2 font-bold text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> {erro}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button type="button" size="lg" loading={salvando} disabled={!arquivo || lendo || !c.prazoEntrega || !c.dataAprovacao} onClick={salvar}>
              Guardar orçamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
