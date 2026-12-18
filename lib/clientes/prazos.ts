/**
 * Regras puras (sem banco) da área de Clientes: datas, dias úteis, nível de urgência dos prazos,
 * leitura do texto do PDF do orçamento e quando mostrar o aviso de prazos.
 * Datas sempre como "AAAA-MM-DD" (sem fuso) para não "pular" um dia.
 */

export const STATUS_ORCAMENTO = [
  { value: "aprovado", label: "Aprovado", ativo: true },
  { value: "em_producao", label: "Em produção", ativo: true },
  { value: "pronto", label: "Pronto p/ entregar", ativo: true },
  { value: "entregue", label: "Entregue", ativo: false },
  { value: "cancelado", label: "Cancelado", ativo: false },
] as const;
export type StatusOrcamento = (typeof STATUS_ORCAMENTO)[number]["value"];
export const rotuloStatus = (s: string) => STATUS_ORCAMENTO.find((x) => x.value === s)?.label ?? s;
export const statusAtivo = (s: string) => STATUS_ORCAMENTO.find((x) => x.value === s)?.ativo ?? false;

export type Cliente = {
  id: string;
  cnpj: string | null;
  razao_social: string;
  responsavel: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
};

export type Orcamento = {
  id: string;
  cliente_id: string;
  numero: string | null;
  descricao: string | null;
  valor_total: number | null;
  data_orcamento: string | null;
  data_aprovacao: string;
  prazo_entrega: string | null;
  status: StatusOrcamento;
  entregue_em: string | null;
  observacoes: string | null;
  arquivo_path: string | null;
  arquivo_nome: string | null;
  tamanho: number | null;
  leitura: LeituraOrcamento | Record<string, never>;
  created_at: string;
  updated_at: string;
};

export type Foto = {
  id: string;
  cliente_id: string;
  legenda: string | null;
  arquivo_path: string;
  arquivo_nome: string;
  mime: string | null;
  tamanho: number | null;
  created_at: string;
};

export type AlertaConfig = {
  ativo: boolean;
  antecedencia_dias: number;
  urgente_dias: number;
  intervalo_horas: number;
  ultimo_aviso: string | null;
};
export const ALERTA_PADRAO: AlertaConfig = { ativo: true, antecedencia_dias: 7, urgente_dias: 2, intervalo_horas: 24, ultimo_aviso: null };

// ------------------------------------------------------------------ datas

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isISO = (s: string | null | undefined): s is string => !!s && ISO.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));

/** Hoje no horário de Brasília, "AAAA-MM-DD". */
export function hojeBR(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

const toUTC = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const fromUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const somaDias = (iso: string, n: number) => fromUTC(toUTC(iso) + n * 86400000);
/** Dias de `de` até `ate` (positivo = no futuro). */
export const diasEntre = (de: string, ate: string) => Math.round((toUTC(ate) - toUTC(de)) / 86400000);

export function formatDataBR(iso: string | null | undefined) {
  if (!isISO(iso)) return "—";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Feriados nacionais (fixos + Carnaval, Sexta-feira Santa e Corpus Christi). */
export function feriadosNacionais(ano: number): Set<string> {
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].map((d) => `${ano}-${d}`);
  const p = pascoa(ano);
  return new Set([...fixos, somaDias(p, -48), somaDias(p, -47), somaDias(p, -2), somaDias(p, 60)]);
}

export function ehDiaUtil(iso: string) {
  const dow = new Date(toUTC(iso)).getUTCDay();
  return dow !== 0 && dow !== 6 && !feriadosNacionais(+iso.slice(0, 4)).has(iso);
}

/** Soma N dias úteis (pula sábado, domingo e feriados nacionais). */
export function somaDiasUteis(iso: string, n: number) {
  let d = iso;
  let falta = n;
  while (falta > 0) {
    d = somaDias(d, 1);
    if (ehDiaUtil(d)) falta--;
  }
  return d;
}

// ------------------------------------------------------------------ urgência

export type NivelPrazo = "atrasado" | "hoje" | "urgente" | "atencao" | "em_dia" | "sem_prazo";

export function nivelPrazo(prazo: string | null, hoje: string, cfg: Pick<AlertaConfig, "antecedencia_dias" | "urgente_dias">): NivelPrazo {
  if (!isISO(prazo)) return "sem_prazo";
  const d = diasEntre(hoje, prazo);
  if (d < 0) return "atrasado";
  if (d === 0) return "hoje";
  if (d <= cfg.urgente_dias) return "urgente";
  if (d <= cfg.antecedencia_dias) return "atencao";
  return "em_dia";
}

export const NIVEL_INFO: Record<NivelPrazo, { titulo: string; classe: string; ordem: number }> = {
  atrasado: { titulo: "Atrasados", classe: "bg-red-100 text-red-800 border-red-300", ordem: 0 },
  hoje: { titulo: "Entregar hoje", classe: "bg-red-100 text-red-800 border-red-300", ordem: 1 },
  urgente: { titulo: "Urgentes", classe: "bg-orange-100 text-orange-900 border-orange-300", ordem: 2 },
  atencao: { titulo: "Atenção", classe: "bg-amber-100 text-amber-900 border-amber-300", ordem: 3 },
  em_dia: { titulo: "Em dia", classe: "bg-emerald-100 text-emerald-800 border-emerald-300", ordem: 4 },
  sem_prazo: { titulo: "Sem prazo definido", classe: "bg-slate-100 text-slate-700 border-slate-300", ordem: 5 },
};

export function textoPrazo(prazo: string | null, hoje: string) {
  if (!isISO(prazo)) return "Sem prazo";
  const d = diasEntre(hoje, prazo);
  if (d < 0) return `Atrasado ${-d} ${-d === 1 ? "dia" : "dias"}`;
  if (d === 0) return "Entrega hoje";
  if (d === 1) return "Entrega amanhã";
  return `Faltam ${d} dias`;
}

/** O aviso (janela que abre ao entrar no sistema) deve aparecer agora? */
export function deveAvisar(cfg: AlertaConfig, agora: Date, haPendencias: boolean) {
  if (!cfg.ativo || !haPendencias) return false;
  if (!cfg.ultimo_aviso) return true;
  const passou = agora.getTime() - new Date(cfg.ultimo_aviso).getTime();
  return passou >= cfg.intervalo_horas * 3600000;
}

export function textoIntervalo(horas: number) {
  if (horas === 0) return "toda vez que entrar no sistema";
  if (horas < 24) return `a cada ${horas} ${horas === 1 ? "hora" : "horas"}`;
  if (horas % 168 === 0) return horas === 168 ? "uma vez por semana" : `a cada ${horas / 168} semanas`;
  if (horas % 24 === 0) return horas === 24 ? "uma vez por dia" : `a cada ${horas / 24} dias`;
  return `a cada ${horas} horas`;
}

// ------------------------------------------------------------------ CNPJ / telefone

export const soDigitos = (s: string) => s.replace(/\D/g, "");

export function cnpjValido(cnpj: string) {
  const c = soDigitos(cnpj);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = base.split("").reduce((acc, n, i) => acc + +n * pesos[i], 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(c.slice(0, 12));
  const d2 = dv(c.slice(0, 12) + d1);
  return c.endsWith(`${d1}${d2}`);
}

export function formatCnpj(cnpj: string | null | undefined) {
  const c = soDigitos(cnpj ?? "");
  if (c.length !== 14) return cnpj ?? "—";
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}

export function formatTelefone(t: string | null | undefined) {
  const d = soDigitos(t ?? "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t ?? "—";
}

// ------------------------------------------------------------------ leitura do PDF

export type LeituraOrcamento = {
  numero: string | null;
  dataOrcamento: string | null;
  /** data exata encontrada no PDF */
  prazoData: string | null;
  /** prazo em dias ("30 dias úteis após aprovação") */
  prazoDias: number | null;
  prazoUteis: boolean;
  /** pedaço do texto de onde o prazo foi tirado, para a pessoa conferir */
  trechoPrazo: string | null;
  valorTotal: number | null;
  cnpjs: string[];
  avisos: string[];
};

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** "15/01/2027", "15/01/27", "15.01.2027", "15-01-2027" ou "15 de janeiro de 2027" → ISO */
function dataDe(trecho: string): { iso: string; idx: number; len: number } | null {
  const t = semAcento(trecho).toLowerCase();
  const re = /(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{2,4})|(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    let dia: number, mes: number, ano: number;
    if (m[1]) {
      dia = +m[1];
      mes = +m[2];
      ano = +m[3];
      if (m[3].length === 2) ano += 2000;
      else if (m[3].length === 3) continue;
    } else {
      dia = +m[4];
      mes = MESES.indexOf(m[5]) + 1;
      ano = +m[6];
      if (mes === 0) continue;
    }
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || ano < 2000 || ano > 2100) continue;
    const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    if (!isISO(iso) || fromUTC(toUTC(iso)) !== iso) continue;
    return { iso, idx: m.index, len: m[0].length };
  }
  return null;
}

const num = (s: string) => parseFloat(s.replace(/\./g, "").replace(",", "."));

const ROTULOS_PRAZO =
  /(prazo\s+(?:de\s+|para\s+)?entrega|data\s+(?:de\s+|da\s+|para\s+)?entrega|previs[aã]o\s+(?:de\s+)?entrega|entrega\s+prevista|data\s+prevista|prazo\s+de\s+produ[cç][aã]o|entregar\s+(?:at[eé]|em)|entrega\s+(?:at[eé]|em)|prazo)/gi;

/**
 * Lê o texto do orçamento e tenta achar número, data, prazo de entrega, valor total e CNPJs.
 * É uma leitura "de melhor esforço": a tela sempre mostra o resultado para a pessoa conferir e corrigir.
 */
export function lerTextoOrcamento(texto: string): LeituraOrcamento {
  const plano = texto.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  const avisos: string[] = [];

  // número do orçamento / proposta / pedido
  const numM = plano.match(/(?:or[çc]amento|proposta(?:\s+comercial)?|pedido)\s*(?:n[º°o.]*|n[uú]mero|#)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9./-]{0,24})/i);
  const numero = numM && /\d/.test(numM[1]) ? numM[1].replace(/[./-]+$/, "") : null;

  // data do orçamento: depois de "data", "emissão" ou "emitido em"; senão a primeira data do documento
  let dataOrcamento: string | null = null;
  const dataRot = /(?:data\s+(?:do\s+or[çc]amento|da\s+proposta|de\s+emiss[aã]o)|emiss[aã]o|emitido\s+em|data)\s*:?\s*/gi;
  let m: RegExpExecArray | null;
  while ((m = dataRot.exec(plano)) && !dataOrcamento) {
    const antes = plano.slice(Math.max(0, m.index - 25), m.index);
    if (/entrega|prevista|validade/i.test(antes + m[0])) continue;
    const d = dataDe(plano.slice(m.index + m[0].length, m.index + m[0].length + 30));
    if (d && d.idx < 4) dataOrcamento = d.iso;
  }
  if (!dataOrcamento) dataOrcamento = dataDe(plano)?.iso ?? null;

  // prazo de entrega: data exata ou "N dias (úteis/corridos)" logo depois do rótulo
  let prazoData: string | null = null;
  let prazoDias: number | null = null;
  let prazoUteis = false;
  let trechoPrazo: string | null = null;
  const candidatos: { prioridade: number; data?: string; dias?: number; uteis?: boolean; trecho: string }[] = [];
  ROTULOS_PRAZO.lastIndex = 0;
  while ((m = ROTULOS_PRAZO.exec(plano))) {
    const rotulo = m[1].toLowerCase();
    // "prazo" sozinho também aparece em "prazo de pagamento" / "prazo de validade": ignora esses
    const depois = plano.slice(m.index + m[0].length, m.index + m[0].length + 90);
    if (/^\s*(?:de\s+)?(?:pagamento|validade|garantia)/i.test(depois)) continue;
    const trecho = (m[0] + depois).split("\n").slice(0, 2).join(" ").trim();
    const prioridade = rotulo === "prazo" ? 2 : 1;
    const d = dataDe(depois.slice(0, 60));
    const dm = semAcento(depois.slice(0, 80)).match(/(\d{1,3})\s*(?:\(\s*[a-z\s]+\)\s*)?dias?\s*(uteis|corridos)?/i);
    if (d && (!dm || d.idx <= (dm.index ?? 99))) candidatos.push({ prioridade, data: d.iso, trecho });
    else if (dm) candidatos.push({ prioridade, dias: +dm[1], uteis: (dm[2] ?? "").toLowerCase() === "uteis", trecho });
  }
  candidatos.sort((a, b) => a.prioridade - b.prioridade);
  const c = candidatos[0];
  if (c) {
    trechoPrazo = c.trecho.slice(0, 140);
    if (c.data) prazoData = c.data;
    else if (c.dias) {
      prazoDias = c.dias;
      prazoUteis = !!c.uteis;
    }
  } else avisos.push("Não encontrei o prazo de entrega no PDF. Informe a data manualmente.");

  // valor total: o maior valor que vem depois de "total"
  let valorTotal: number | null = null;
  const totRe = /total(?:\s+geral|\s+do\s+(?:or[çc]amento|pedido)|\s+da\s+proposta|\s+a\s+pagar)?\s*:?\s*(?:R\$)?\s*(\d{1,3}(?:\.\d{3})*,\d{2})/gi;
  while ((m = totRe.exec(plano))) {
    const v = num(m[1]);
    if (v > 0 && (valorTotal === null || v > valorTotal)) valorTotal = v;
  }

  const cnpjs = [...new Set([...plano.matchAll(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g)].map((x) => soDigitos(x[0])).filter(cnpjValido))];

  return { numero, dataOrcamento, prazoData, prazoDias, prazoUteis, trechoPrazo, valorTotal, cnpjs, avisos };
}

/** Prazo final: a data exata do PDF ou "N dias" contados a partir da data de aprovação. */
export function calcularPrazo(l: Pick<LeituraOrcamento, "prazoData" | "prazoDias" | "prazoUteis">, dataAprovacao: string): string | null {
  if (l.prazoData) return l.prazoData;
  if (l.prazoDias && isISO(dataAprovacao)) return l.prazoUteis ? somaDiasUteis(dataAprovacao, l.prazoDias) : somaDias(dataAprovacao, l.prazoDias);
  return null;
}
