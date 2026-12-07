function shouldCancelPendingReactivation(ultimoPedidoAtual, ultimoPedidoDaPendencia) {
  return Boolean(
    ultimoPedidoAtual &&
    ultimoPedidoDaPendencia &&
    ultimoPedidoAtual > ultimoPedidoDaPendencia
  );
}

module.exports = { shouldCancelPendingReactivation };
