# Integração Contábil Azul

A integração é acionada no modal **Faturar / Emitir NF-e** do ERP, pelo botão **Gerar rascunho no Contábil Azul**. Ela cria um rascunho remoto; não transmite nem autoriza a NF-e na SEFAZ. O emissor Brasil NFe permanece separado.

## Configuração obrigatória no Firebase

1. No terminal, autentique no projeto Firebase correto:
   `firebase login`
2. Selecione o projeto `ab-clean-1f6a3`:
   `firebase use ab-clean-1f6a3`
3. Configure a chave fornecida pelo serviço Contábil Azul sem colocá-la no código ou no Git:
   `firebase functions:secrets:set CONTABILAZUL_API_KEY`
4. Faça o deploy da função:
   `firebase deploy --only functions:solicitarRascunhoNfe`

A função usa a região `southamerica-east1`. O segredo é lido exclusivamente no servidor.

## Testes

Na pasta `functions`, execute `npm test`. Os testes verificam montagem do payload, normalização de CPF/CNPJ, valor total, validações e idempotência por pedido.

## Observações

- O login próprio do ERP e os usuários atuais permanecem inalterados.
- O pedido mantém o registro do resultado em `contabil_azul_status`, `contabil_azul_resposta` e `contabil_azul_atualizado_em`.
- A chave de API não deve ser inserida no navegador, no repositório ou enviada em mensagens.
