const test = require("node:test");
const assert = require("node:assert/strict");
const { _buildEmissionRequest } = require("./contabil-azul");

test("monta rascunho com dados do pedido e documento normalizado", () => {
  const result = _buildEmissionRequest({
    pedidoId: "pedido-123",
    cliente: { nome: "Cliente Teste", documento: "12.345.678/0001-90" },
    itens: [{ descricao: "Detergente", quantidade: 2, valorUnitario: 19.9 }]
  });
  assert.equal(result.payload.tipo, "nfe");
  assert.equal(result.payload.cliente.documento, "12345678000190");
  assert.equal(result.payload.valor, 39.8);
  assert.equal(result.payload.itens[0].quantidade, 2);
  assert.match(result.idempotencyKey, /^abchemicals-nfe-/);
});

test("repetições do mesmo pedido usam a mesma chave de idempotência", () => {
  const input = {
    pedidoId: "pedido-123",
    cliente: { nome: "Cliente Teste", documento: "12345678901" },
    itens: [{ descricao: "Produto", quantidade: 1, valorUnitario: 10 }]
  };
  assert.equal(_buildEmissionRequest(input).idempotencyKey, _buildEmissionRequest(input).idempotencyKey);
});

test("rejeita pedido sem cliente/documento válido ou sem itens", () => {
  assert.throws(() => _buildEmissionRequest({
    pedidoId: "pedido-1",
    cliente: { nome: "Cliente", documento: "123" },
    itens: [{ descricao: "Produto", quantidade: 1, valorUnitario: 10 }]
  }), /CPF\/CNPJ válido/);
  assert.throws(() => _buildEmissionRequest({
    pedidoId: "pedido-1",
    cliente: { nome: "Cliente", documento: "12345678901" },
    itens: []
  }), /ao menos um item/);
});
