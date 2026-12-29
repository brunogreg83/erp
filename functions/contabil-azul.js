const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { createHash } = require("node:crypto");

const contabilAzulKey = defineSecret("CONTABILAZUL_API_KEY");
const API_BASE = "https://vtxennqlrjrjkfecvzuu.supabase.co/functions/v1/api-publica";

function digits(value) {
  return String(value || "").replace(/\\D/g, "");
}

function money(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new HttpsError("invalid-argument", `Campo inválido: ${field}.`);
  }
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

function buildEmissionRequest(input) {
  const pedidoId = String(input.pedidoId || "").trim();
  if (!pedidoId) throw new HttpsError("invalid-argument", "pedidoId é obrigatório.");

  const cliente = input.cliente || {};
  const documento = digits(cliente.documento);
  const nome = String(cliente.nome || "").trim();
  if (![11, 14].includes(documento.length) || !nome || nome.length > 150) {
    throw new HttpsError("invalid-argument", "Informe nome e CPF/CNPJ válido do cliente.");
  }

  if (!Array.isArray(input.itens) || input.itens.length === 0) {
    throw new HttpsError("invalid-argument", "O pedido precisa conter ao menos um item.");
  }

  const itens = input.itens.map((item, index) => {
    const descricao = String(item.descricao || "").trim();
    const quantidade = Number(item.quantidade ?? 1);
    const valorUnitario = money(item.valorUnitario, `itens[${index}].valorUnitario`);
    if (!descricao || descricao.length > 120 || !Number.isFinite(quantidade) || quantidade <= 0) {
      throw new HttpsError("invalid-argument", `Item ${index + 1}: descrição ou quantidade inválida.`);
    }
    const codigo = String(item.codigo || "").trim();
    if (codigo.length > 60) {
      throw new HttpsError("invalid-argument", `Item ${index + 1}: código excede 60 caracteres.`);
    }
    return {
      descricao,
      ...(codigo ? { codigo } : {}),
      quantidade,
      valorUnitario
    };
  });

  const totalCentavos = itens.reduce((sum, item) =>
    sum + Math.round(item.quantidade * item.valorUnitario * 100), 0);
  const valor = totalCentavos / 100;

  const referencia = String(input.referencia || `ABERP-${pedidoId}`).slice(0, 80);
  const payload = {
    tipo: "nfe",
    cliente: { documento, nome },
    itens,
    valor,
    referencia,
    ...(input.observacao ? { observacao: String(input.observacao).slice(0, 500) } : {})
  };

  // A chave estável por pedido faz com que uma repetição de chamada não crie outro pedido.
  const idempotencyKey = "abchemicals-nfe-" +
    createHash("sha256").update(pedidoId).digest("hex").slice(0, 40);

  return { payload, idempotencyKey, pedidoId };
}

exports.solicitarRascunhoNfe = onCall(
  {
    region: "southamerica-east1",
    secrets: [contabilAzulKey],
    timeoutSeconds: 30
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Entre no ERP para solicitar o rascunho fiscal.");
    }

    const { payload, idempotencyKey, pedidoId } = buildEmissionRequest(request.data || {});
    const key = contabilAzulKey.value();
    if (!key) {
      throw new HttpsError("failed-precondition", "A chave do Contábil Azul não está configurada no servidor.");
    }

    let response;
    try {
      response = await fetch(`${API_BASE}/v1/notas/emissoes`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Idempotency-Key": idempotencyKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      // Repetir a chamada com a mesma chave é seguro segundo a regra de idempotência da API.
      throw new HttpsError("unavailable", "Não foi possível conectar ao Contábil Azul. Consulte o histórico antes de tentar novamente.");
    }

    const responseText = await response.text();
    let result;
    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch {
      result = { resposta: responseText.slice(0, 1000) };
    }

    if (!response.ok) {
      const apiMessage = result?.erro?.mensagem || result?.mensagem || result?.erro || `HTTP ${response.status}`;
      const code = response.status === 401 ? "permission-denied"
        : response.status === 403 ? "permission-denied"
        : response.status === 409 ? "already-exists"
        : response.status === 429 ? "resource-exhausted"
        : response.status >= 500 ? "unavailable" : "failed-precondition";
      throw new HttpsError(code, `Contábil Azul: ${String(apiMessage).slice(0, 400)}`, {
        httpStatus: response.status,
        pedidoId
      });
    }

    return {
      pedidoId,
      httpStatus: response.status,
      dados: result?.dados || result,
      repetido: Boolean(result?.repetido)
    };
  }
);

exports._buildEmissionRequest = buildEmissionRequest;
