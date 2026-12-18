import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calcularPrazo,
  cnpjValido,
  deveAvisar,
  ehDiaUtil,
  lerTextoOrcamento,
  nivelPrazo,
  somaDiasUteis,
  textoIntervalo,
  ALERTA_PADRAO,
} from "./prazos";

test("dias úteis pulam fim de semana e feriados (Natal, Carnaval)", () => {
  assert.equal(ehDiaUtil("2026-12-25"), false);
  assert.equal(ehDiaUtil("2026-12-26"), false); // sábado
  assert.equal(somaDiasUteis("2026-12-24", 1), "2026-12-28");
  assert.equal(ehDiaUtil("2027-02-08"), false); // segunda de Carnaval 2027
  assert.equal(ehDiaUtil("2027-03-26"), false); // Sexta-feira Santa 2027
});

test("nível do prazo", () => {
  const cfg = { antecedencia_dias: 7, urgente_dias: 2 };
  assert.equal(nivelPrazo("2026-12-17", "2026-12-18", cfg), "atrasado");
  assert.equal(nivelPrazo("2026-12-18", "2026-12-18", cfg), "hoje");
  assert.equal(nivelPrazo("2026-12-20", "2026-12-18", cfg), "urgente");
  assert.equal(nivelPrazo("2026-12-25", "2026-12-18", cfg), "atencao");
  assert.equal(nivelPrazo("2027-01-30", "2026-12-18", cfg), "em_dia");
  assert.equal(nivelPrazo(null, "2026-12-18", cfg), "sem_prazo");
});

test("aviso respeita o intervalo escolhido", () => {
  const agora = new Date("2026-12-18T12:00:00Z");
  assert.equal(deveAvisar({ ...ALERTA_PADRAO, ultimo_aviso: "2026-12-18T00:00:00Z" }, agora, true), false);
  assert.equal(deveAvisar({ ...ALERTA_PADRAO, ultimo_aviso: "2026-12-17T11:00:00Z" }, agora, true), true);
  assert.equal(deveAvisar({ ...ALERTA_PADRAO, intervalo_horas: 0, ultimo_aviso: agora.toISOString() }, agora, true), true);
  assert.equal(deveAvisar({ ...ALERTA_PADRAO, ativo: false }, agora, true), false);
  assert.equal(deveAvisar(ALERTA_PADRAO, agora, false), false);
  assert.equal(textoIntervalo(168), "uma vez por semana");
  assert.equal(textoIntervalo(48), "a cada 2 dias");
});

test("CNPJ", () => {
  assert.equal(cnpjValido("11.222.333/0001-81"), true);
  assert.equal(cnpjValido("11.222.333/0001-82"), false);
});

test("lê orçamento com data de entrega exata", () => {
  const l = lerTextoOrcamento(`BIA UNIFORMES
ORÇAMENTO Nº 2026/154
Data: 10/12/2026
Cliente: Padaria Pão Bom LTDA CNPJ 11.222.333/0001-81
Camiseta PV MC 50 un 35,00 1.750,00
TOTAL GERAL: R$ 2.450,00
Prazo de pagamento: 30 dias
Prazo de entrega: 20/01/2027
Validade da proposta: 10 dias`);
  assert.equal(l.numero, "2026/154");
  assert.equal(l.dataOrcamento, "2026-12-10");
  assert.equal(l.prazoData, "2027-01-20");
  assert.equal(l.valorTotal, 2450);
  assert.deepEqual(l.cnpjs, ["11222333000181"]);
});

test("lê prazo em dias úteis e calcula a partir da aprovação", () => {
  const l = lerTextoOrcamento("Proposta 88\nEmissão: 01/12/2026\nPrazo de entrega: 15 dias úteis após a aprovação\nTotal: 980,50");
  assert.equal(l.prazoData, null);
  assert.equal(l.prazoDias, 15);
  assert.equal(l.prazoUteis, true);
  assert.equal(calcularPrazo(l, "2026-12-18"), "2027-01-12");
  assert.equal(l.valorTotal, 980.5);
});

test("sem prazo no PDF gera aviso", () => {
  const l = lerTextoOrcamento("Orçamento 12\nPrazo de pagamento: 28 dias\nTotal R$ 100,00");
  assert.equal(l.prazoData, null);
  assert.equal(l.prazoDias, null);
  assert.equal(l.avisos.length, 1);
});
