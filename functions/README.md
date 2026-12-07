# Reativação de clientes — AB Chemicals

## O que esta versão faz

- Executa diariamente às 09:00 no fuso America/Sao_Paulo.
- Lê as coleções Firestore `clientes` e `pedidos`.
- Considera compras com status `Entregue` ou `Faturado`.
- Ignora clientes com status `Inativo`.
- Considera o campo `data` dos pedidos no formato usado pelo ERP (data textual YYYY-MM-DD).
- Cria um documento em `reativacao_whatsapp` para cada cliente com 30 dias ou mais desde a última compra.
- Usa o ID do cliente e a data do último pedido para impedir registros duplicados.

## Importante

Esta versão **não envia mensagens**. Os registros são criados com status
`PENDENTE_REVISAO`. A integração de envio com o CadenceFlow ainda precisa ser
definida e testada antes de qualquer disparo.

A correspondência entre pedidos e clientes usa o nome do cliente, pois esse é
o vínculo utilizado atualmente pelo ERP. Cadastros com nomes repetidos precisam
ser tratados antes de ativar o envio automático.

## Implantação

A rotina agendada do Firebase exige que o projeto tenha faturamento habilitado
no plano Blaze e os serviços necessários do Google Cloud disponíveis.

Antes do deploy:
1. Sincronize estes arquivos do GitHub com a pasta local do projeto.
2. Execute `npm install` dentro de `functions`.
3. Revise os dados e as regras de acesso do Firestore.
4. Só então faça o deploy da função.
