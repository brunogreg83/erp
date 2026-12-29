const { onSchedule } = require("firebase-functions/v2/scheduler");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { shouldCancelPendingReactivation } = require("./reactivation-logic");

initializeApp();
const db = getFirestore();

const TIME_ZONE = "America/Sao_Paulo";
const ELIGIBLE_ORDER_STATUSES = new Set(["entregue", "faturado"]);

function localDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dateOnly(value) {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  if (value && typeof value.toDate === "function") {
    return localDateString(value.toDate());
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return localDateString(value);
  }
  return null;
}

function daysBetween(start, end) {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.floor((b - a) / 86400000);
}

function safeDocId(value) {
  return encodeURIComponent(String(value)).replace(/%/g, "_");
}

function buildMessage() {
  return [
    "Olá, tudo bem? 😊",
    "",
    "Passando para saber como estão as coisas por aí! Já faz 30 dias desde seu último pedido e gostaríamos de saber se está precisando de algum dos nossos produtos.",
    "",
    "Se precisar de algo, estamos à disposição para ajudar!",
    "",
    "Um abraço, equipe AB Chemicals! 🤝",
  ].join("\n");
}

/**
 * Todos os dias às 09:00 (horário de Brasília), identifica clientes ativos
 * cujo último pedido faturado/entregue ocorreu há pelo menos 30 dias.
 *
 * Esta função NÃO envia WhatsApp. Ela apenas cria uma fila de mensagens
 * pendentes para revisão e integração segura com o provedor de envio.
 */
exports.prepararReativacaoClientes = onSchedule(
  {
    schedule: "0 9 * * *",
    timeZone: TIME_ZONE,
    region: "southamerica-east1",
    retryCount: 1,
  },
  async () => {
    const hoje = localDateString();
    const [clientesSnap, pedidosSnap] = await Promise.all([
      db.collection("clientes").get(),
      db.collection("pedidos").get(),
    ]);

    const pedidosPorCliente = new Map();
    for (const pedidoDoc of pedidosSnap.docs) {
      const pedido = pedidoDoc.data();
      const status = String(pedido.status || "").trim().toLowerCase();
      if (!ELIGIBLE_ORDER_STATUSES.has(status)) continue;

      const nomeCliente = String(pedido.cliente || "").trim();
      const dataPedido = dateOnly(pedido.data);
      if (!nomeCliente || !dataPedido) continue;

      const atual = pedidosPorCliente.get(nomeCliente);
      if (!atual || dataPedido > atual) pedidosPorCliente.set(nomeCliente, dataPedido);
    }

    // Se um cliente comprar novamente depois da criação da pendência,
    // cancela a mensagem antiga antes de avaliar novas pendências.
    const pendentesSnap = await db
      .collection("reativacao_whatsapp")
      .where("status", "==", "PENDENTE_REVISAO")
      .get();

    const clientesPorId = new Map(
      clientesSnap.docs.map((doc) => [doc.id, doc.data()])
    );
    let canceladasPorNovaCompra = 0;

    for (const pendenteDoc of pendentesSnap.docs) {
      const pendente = pendenteDoc.data();
      const clienteAtual = clientesPorId.get(pendente.clienteId);
      if (!clienteAtual) continue;

      const nomeAtual = String(clienteAtual.nome || "").trim();
      const ultimoPedidoAtual = pedidosPorCliente.get(nomeAtual);
      const ultimoPedidoDaPendencia = dateOnly(pendente.ultimoPedido);

      if (shouldCancelPendingReactivation(ultimoPedidoAtual, ultimoPedidoDaPendencia)) {
        await pendenteDoc.ref.update({
          status: "CANCELADA_NOVA_COMPRA",
          canceladoEm: new Date(),
          motivoCancelamento: "Cliente realizou nova compra após a criação da pendência.",
          novoUltimoPedido: ultimoPedidoAtual,
        });
        canceladasPorNovaCompra++;
      }
    }

    let criadas = 0;
    let ignoradas = 0;

    for (const clienteDoc of clientesSnap.docs) {
      const cliente = clienteDoc.data();
      const statusCliente = String(cliente.status || "Ativo").trim().toLowerCase();
      if (statusCliente === "inativo") {
        ignoradas++;
        continue;
      }

      const nome = String(cliente.nome || "").trim();
      const telefone = String(cliente.tel || "").replace(/\D/g, "");
      const ultimoPedido = pedidosPorCliente.get(nome);

      if (!nome || !telefone || !ultimoPedido || daysBetween(ultimoPedido, hoje) < 30) {
        ignoradas++;
        continue;
      }

      // Um registro por cliente e data do último pedido impede duplicidade diária.
      const filaId = `${safeDocId(clienteDoc.id)}__${ultimoPedido}`;
      const filaRef = db.collection("reativacao_whatsapp").doc(filaId);
      const existente = await filaRef.get();
      if (existente.exists) {
        ignoradas++;
        continue;
      }

      await filaRef.create({
        clienteId: clienteDoc.id,
        clienteNome: nome,
        telefone,
        ultimoPedido,
        criadoEm: new Date(),
        status: "PENDENTE_REVISAO",
        mensagem: buildMessage(),
        origem: "prepararReativacaoClientes",
      });
      criadas++;
    }

    console.log("Preparação da reativação concluída", {
      hoje,
      clientesAnalisados: clientesSnap.size,
      pedidosAnalisados: pedidosSnap.size,
      mensagensPendentesCriadas: criadas,
      pendenciasCanceladasPorNovaCompra: canceladasPorNovaCompra,
      registrosIgnorados: ignoradas,
    });
  }
);


// Integração fiscal Contábil Azul (isolada do emissor Brasil NFe).
exports.solicitarRascunhoNfe = require("./contabil-azul").solicitarRascunhoNfe;
