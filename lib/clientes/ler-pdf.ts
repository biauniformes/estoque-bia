import "server-only";
import { getDocumentProxy } from "unpdf";

/** Extrai o texto do PDF, linha por linha (agrupa pedaços na mesma altura). Devolve "" se o PDF for só imagem. */
export async function textoDoPdf(pdf: Uint8Array): Promise<string> {
  const doc = await getDocumentProxy(pdf);
  let saida = "";
  const paginas = Math.min(doc.numPages, 30);
  for (let n = 1; n <= paginas; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const pedacos: { x: number; y: number; s: string }[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      pedacos.push({ x: it.transform[4], y: it.transform[5], s: it.str });
    }
    pedacos.sort((a, b) => b.y - a.y || a.x - b.x);
    const linhas: (typeof pedacos)[] = [];
    for (const p of pedacos) {
      const ultima = linhas[linhas.length - 1];
      if (ultima && Math.abs(ultima[0].y - p.y) <= 2.5) ultima.push(p);
      else linhas.push([p]);
    }
    saida += linhas.map((l) => l.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join(" ")).join("\n") + "\n";
  }
  return saida.slice(0, 200_000);
}
