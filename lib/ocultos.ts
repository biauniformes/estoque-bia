/**
 * Modelos "ocultos": itens cujo nome tem uma destas palavras só aparecem nas listas quando
 * já têm estoque (> 0) ou quando a busca digitada cita a palavra (ex.: "carregador"), o que
 * permite achá-los para dar a primeira entrada/contagem.
 */
export const PALAVRAS_OCULTAS = ["carregador", "medianeira"] as const;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const temPalavraOculta = (texto: string) => {
  const n = norm(texto);
  return PALAVRAS_OCULTAS.some((p) => n.includes(p));
};

/** Aparece na lista? Sim se não é de modelo oculto, se tem estoque, ou se a busca cita a palavra. */
export function visivelNaLista(v: { produto: string; estoque: number }, busca: string) {
  if (v.estoque > 0) return true;
  if (!temPalavraOculta(v.produto)) return true;
  return temPalavraOculta(busca);
}

/** Mesma regra para consultas do Supabase (coluna `produto`, campo `estoque`). */
export function filtroOcultosPostgrest(busca: string | undefined) {
  if (temPalavraOculta(busca ?? "")) return null;
  return `estoque.gt.0,and(${PALAVRAS_OCULTAS.map((p) => `produto.not.ilike.*${p}*`).join(",")})`;
}
