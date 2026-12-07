# Decisões, "Preciso de ajuda" e comentários por item

Tudo fica no JSON que já existe em `conferencias.decisoes` (não houve mudança de estrutura no banco). O GET de `/api/conferencias` devolve `decisoes` com este formato por chave:

```js
decisoes['<idOp>'] = {
  decisao: 'Reprocessar' | 'Justificar' | 'Criar regra' | 'Abrir chamado' | '',
  obs: 'texto',
  por: 'Nome', usuario_id: '...', em: '07/12/2026, 15:20:26',   // quem decidiu e quando
  ajuda: { marcado: true, por, usuario_id, em },                // "Preciso de ajuda" (última pessoa que marcou ou desmarcou)
  comentarios: [{ id, texto, papel, por, usuario_id, em }],     // em ordem de envio
}
```

Todos os campos são opcionais: conferências antigas têm só `{ decisao, obs }`. Item sem decisão, sem ajuda marcada e sem comentários some do JSON.

## Como gravar (PATCH `/api/conferencias?id=`)

Pode mandar um, dois ou os três blocos na mesma chamada:

| Corpo | Quem pode | Quando |
|---|---|---|
| `{ decisoes: { X: { decisao, obs } } }` | executora (ou ambos, admin) | rascunho ou devolvido |
| `{ decisoes: { X: null } }` limpa decisão e observação, mantém a conversa | executora | rascunho ou devolvido |
| `{ ajuda: { X: true \| false } }` | qualquer pessoa logada | qualquer status, menos descartada |
| `{ comentarios: { X: 'texto' } }` (ou `{ texto }`) acrescenta um comentário | qualquer pessoa logada | qualquer status, menos descartada |
| `{ comentarios: { X: { remover: '<id>' } } }` | quem escreveu, ou admin | qualquer status, menos descartada |

- `por`, `em` e `usuario_id` são preenchidos pelo servidor; o que a tela mandar nesses campos é ignorado. Reenviar a mesma decisão e observação não muda o `em`.
- A resposta traz os itens mexidos já gravados: `{ ok: true, decisoes: { X: {...} | null } }`. A tela pode usar isso para atualizar o item sem recarregar a conferência.
- Limites: comentário até 2000 caracteres, até 200 comentários por item, observação até 1000.
- A chave `X` é o `idOp` da pendência na Frente 1. Para conversa em itens do aval (Frente 2, por exemplo), use a mesma chave do aval (`u:<unidade>`).
- Ao reprocessar uma conferência devolvida, decisões e conversa passam para a nova conferência nos itens que continuam existindo.
- O envio de hoje (`agendar('f1', 'decisoes', k)`) continua funcionando sem mudança: o servidor guarda só `decisao` e `obs` e preserva ajuda e comentários.
