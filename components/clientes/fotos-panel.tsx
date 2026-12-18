"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Download, ImageOff, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/states";
import { enviarFotoAction, excluirFotoAction, urlArquivoAction, urlsFotosAction } from "@/app/actions/clientes";
import { formatDate } from "@/lib/utils";
import type { Foto } from "@/lib/clientes/prazos";

/** Reduz fotos grandes do celular (máx. 2000 px, JPEG) para caber no limite e carregar rápido. */
async function reduzir(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function FotosPanel({ clienteId, fotos }: { clienteId: string; fotos: Foto[] }) {
  const router = useRouter();
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [legenda, setLegenda] = React.useState("");
  const [enviando, setEnviando] = React.useState<{ feitas: number; total: number } | null>(null);
  const [aberta, setAberta] = React.useState<Foto | null>(null);
  const [pending, start] = React.useTransition();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const chave = fotos.map((f) => f.id).join(",");

  React.useEffect(() => {
    let vivo = true;
    if (!chave) return;
    urlsFotosAction(clienteId).then((r) => {
      if (vivo && r.ok) setUrls(r.data);
    });
    return () => {
      vivo = false;
    };
  }, [clienteId, chave]);

  async function enviar(lista: FileList | null) {
    if (!lista?.length) return;
    const arquivos = Array.from(lista);
    setEnviando({ feitas: 0, total: arquivos.length });
    let ok = 0;
    for (const original of arquivos) {
      const file = await reduzir(original);
      const fd = new FormData();
      fd.set("clienteId", clienteId);
      fd.set("legenda", legenda);
      fd.set("arquivo", file);
      try {
        const r = await enviarFotoAction(fd);
        if (r.ok) ok++;
        else toast.error(r.error);
      } catch {
        toast.error(`Falha de conexão ao enviar "${original.name}".`);
      }
      setEnviando((e) => (e ? { ...e, feitas: e.feitas + 1 } : e));
    }
    setEnviando(null);
    setLegenda("");
    if (inputRef.current) inputRef.current.value = "";
    if (ok) toast.success(ok === 1 ? "Foto guardada." : `${ok} fotos guardadas.`);
    router.refresh();
  }

  const baixar = (f: Foto) =>
    start(async () => {
      const r = await urlArquivoAction("foto", f.id, true);
      if (r.ok) window.location.href = r.data.url;
      else toast.error(r.error);
    });

  const excluir = (f: Foto) => {
    if (!window.confirm("Excluir esta foto? Isso não pode ser desfeito.")) return;
    start(async () => {
      const r = await excluirFotoAction(f.id);
      if (r.ok) {
        setAberta(null);
        toast.success("Foto excluída.");
        router.refresh();
      } else toast.error(r.error);
    });
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-60 flex-1">
          <label htmlFor="legenda" className="mb-1.5 block text-sm font-semibold text-slate-700">Legenda (opcional, vale para as fotos que você escolher agora)</label>
          <Input id="legenda" value={legenda} onChange={(e) => setLegenda(e.target.value)} maxLength={200} placeholder="Ex.: modelo aprovado, logo bordado, prova de roupa" />
        </div>
        <Button size="lg" loading={!!enviando} onClick={() => inputRef.current?.click()}>
          <Camera className="h-5 w-5" aria-hidden />
          {enviando ? `Enviando ${enviando.feitas + 1} de ${enviando.total}…` : "Adicionar fotos"}
        </Button>
        <input ref={inputRef} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => enviar(e.target.files)} />
      </Card>

      {fotos.length === 0 ? (
        <Card>
          <EmptyState title="Nenhuma foto ainda" description="Guarde aqui fotos de modelos, logos, provas e entregas deste cliente." />
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label="Fotos do cliente">
          {fotos.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => setAberta(f)}
                className="group block w-full overflow-hidden rounded-2xl border-2 border-slate-200 bg-white text-left hover:border-brand"
              >
                <div className="flex aspect-square items-center justify-center bg-slate-100">
                  {urls[f.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={urls[f.id]} alt={f.legenda ?? f.arquivo_nome} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <ImageOff className="h-8 w-8 text-slate-300" aria-hidden />
                  )}
                </div>
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-semibold">{f.legenda ?? f.arquivo_nome}</p>
                  <p className="text-xs text-slate-500">{formatDate(f.created_at)}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {aberta && (
        <div role="dialog" aria-modal="true" aria-label="Foto ampliada" className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4" onClick={() => setAberta(null)}>
          <div className="flex items-center justify-between gap-3 text-white" onClick={(e) => e.stopPropagation()}>
            <p className="min-w-0 truncate font-semibold">{aberta.legenda ?? aberta.arquivo_nome}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => baixar(aberta)} disabled={pending}>
                <Download className="h-4 w-4" aria-hidden /> Baixar
              </Button>
              <Button size="sm" variant="danger" onClick={() => excluir(aberta)} disabled={pending}>
                <Trash2 className="h-4 w-4" aria-hidden /> Excluir
              </Button>
              <Button size="sm" variant="dark" onClick={() => setAberta(null)} aria-label="Fechar">
                <X className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center pt-4">
            {urls[aberta.id] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[aberta.id]} alt={aberta.legenda ?? aberta.arquivo_nome} className="max-h-full max-w-full rounded-xl object-contain" onClick={(e) => e.stopPropagation()} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
