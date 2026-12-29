# Integração Contábil Azul — NF-e modelo 55

Esta etapa adiciona somente o adaptador seguro de backend. Ela **não substitui nem desativa** o emissor Brasil NFe e não dispara emissão fiscal automática.

## O que faz

- Expõe a callable Firebase Function `solicitarRascunhoNfe`, na região `southamerica-east1`.
- Exige usuário autenticado no Firebase.
- Lê a chave em Secret Manager por meio de `CONTABILAZUL_API_KEY`.
- Envia `POST /v1/notas/emissoes` com `tipo: "nfe"`.
- Envia `Idempotency-Key` estável por pedido para evitar duplicidade em repetição.
- Calcula `valor` pela soma de quantidade × valor unitário dos itens.
- Apenas cria o pedido/rascunho no Contábil Azul; a pessoa ainda precisa conferir e confirmar no aplicativo.

## Configuração do segredo

No projeto Firebase correto, configure o segredo sem colocá-lo no GitHub, frontend, logs ou chat:

```bash
firebase functions:secrets:set CONTABILAZUL_API_KEY
```

Cole a chave de produção no prompt seguro do CLI. Não a coloque em arquivo .env versionado.

## Entrada da callable

```js
{
  pedidoId: "ID_INTERNO_DO_PEDIDO",
  referencia: "PED-123", // opcional; até 80 caracteres
  cliente: {
    documento: "CNPJ ou CPF",
    nome: "Razão social / nome"
  },
  itens: [
    {
      descricao: "Descrição do produto",
      codigo: "SKU", // opcional
      quantidade: 2,
      valorUnitario: 125.50
    }
  ],
  observacao: "Observação opcional" // opcional
}
```

## Restrições e validações pendentes antes de uso real

1. O manual exibido documenta descrição, código, quantidade e valor unitário, mas não mostra campos fiscais como NCM, CFOP, CST/CSOSN, ICMS, PIS e COFINS. Confirmar como o Contábil Azul determina a tributação antes de emitir notas reais.
2. O manual informa que `valor` da NF-e deve corresponder à soma dos itens. Confirmar como descontos do pedido são representados e se os valores unitários recebidos já são líquidos de desconto.
3. A resposta 201 representa solicitação recebida, não nota autorizada. A confirmação deve ser consultada em `GET /v1/envios?tipo=emissao` ou recebida pelo webhook `nota.emitida`.
4. O frontend ainda precisa ser conectado a esta callable e exibir os estados recebido/pendente/confirmada/descartada.
5. Não implantar em produção nem remover Brasil NFe antes de testar o payload com uma chave de teste e validar os dados fiscais com o contador/fornecedor.

## Implantação

Depois da revisão e aprovação do código:

```bash
firebase functions:secrets:set CONTABILAZUL_API_KEY
firebase deploy --only functions:solicitarRascunhoNfe
```
