# Frente 3 - Base Consolidada de Faturamento

Primeira versão, feita com o que se sabia em 28/12/2026. O motor fica em `js/consolidada.js`, separado da tela, e a tela em `js/app.js`.

## O que faz

1. Lê a base do mês (Fat_ctb) e, se houver, os lançamentos manuais.
2. Preenche as colunas que hoje são feitas à mão.
3. Mostra as exceções para a pessoa resolver, uma a uma ou em lote.
4. Gera o Excel no layout da aba `Rel de Faturamento`, com mais duas abas: Exceções e Totais.

Tudo roda no navegador. Nenhum dado de aluno vai para o servidor ou para o banco, e a base se perde ao fechar a página. Só as regras (contas e opções) ficam salvas, junto com os outros parâmetros.

O andamento é o mesmo das outras frentes: Arquivos, Conferência e Relatório final. A diferença é que aqui não há o botão "Concluir conferência": como nada é gravado, a frente não trava as respostas nem entra no Histórico.

## Regras

**Conta contábil.** Tabela editável em Regras e parâmetros, com os campos tipo, período, tipo de bolsa calculado, tipo de bolsa, código do lançamento e categoria do curso. Campo em branco vale para qualquer valor. Ganha a regra mais específica e, no empate, a primeira da lista. A tabela inicial saiu dos lançamentos automáticos de janeiro a setembro de 2026. As regras com menos de 95% de repetição nesse período estão marcadas "Conferir": a conta sai preenchida e a cobrança entra nas exceções. Só com tipo, bolsa calculada e tipo de bolsa, o acerto em outubro era de 98,94%. Com código, ano anterior e categoria, foi para 99,63%.

**CONSIDERA?** É NÃO quando a conta é TRANSITORIA FIES e SIM nas demais.

**Situação da cobrança**, pela soma das linhas dela na base do mês:

| Caso | Classificação |
|---|---|
| Faturamento lançado e estornado, soma zero | COBRANÇA ESTORNADA (observação COBRANÇA ZERADA) |
| Aluno ProUni com soma zero | PROUNI |
| Bolsa que cobre o valor inteiro, sem nota | BOLSA 100% |
| Uma nota na base do mês | NF IDENTIFICADA |
| Nenhuma nota ou mais de uma | A CONFERIR, com o motivo |

**Lançamentos manuais.** O que já vem no arquivo é mantido. O que falta do aluno é buscado pela cobrança e, na falta, pelo número do aluno. Se as linhas encontradas têm valores diferentes, fica A CONFERIR. A conta vem do próprio arquivo. O arquivo pode ter o layout completo do ano: as linhas automáticas e as de outros meses são ignoradas e contadas na tela.

## Acerto medido

As regras foram tiradas de janeiro a setembro e testadas em outubro de 2026, contra a planilha já classificada pela Clariens. A quantidade de linhas e os totais em reais bateram.

| Coluna | Automáticas: certo | A conferir | Diferente | Manuais: certo | A conferir | Diferente |
|---|---|---|---|---|---|---|
| CONSIDERA? | 99,91% | 0% | 0,09% | 100% | 0% | 0% |
| CONTA CONTABIL | 99,63% | 0% | 0,37% | veio do arquivo | | |
| OBSERVAÇÃO GERAL | 99,68% | 0% | 0,32% | 35,07% | 64,93% | 0% |
| CONTÉM NF? | 98,28% | 1,50% | 0,22% | 35,03% | 64,97% | 0% |
| NF | 98,52% | 1,36% | 0,12% | 35,48% | 64,52% | 0% |
| CLASSIFICAÇÃO TD | 95,82% | 1,50% | 2,67% | 35,03% | 64,97% | 0% |

Nas manuais, CONSIDERA? depende da conta que já vem no arquivo, então os 100% não medem uma regra do portal.

Principais diferenças nas automáticas:
- **ProUni zerada:** é quase toda a diferença da CLASSIFICAÇÃO TD. De janeiro a setembro a planilha usou COBRANÇA ESTORNADA e em outubro usou PROUNI. Com a opção trocada, o acerto sobe para 98,25%.
- **Conta contábil:** a maior parte dos casos diferentes já aparece na lista de exceções, por causa das regras marcadas "Conferir".

Para medir de novo (o TSV tem dado de aluno: grave fora do repositório e apague depois):

```
python scripts/consolidada/converter.py <base do ano.xlsx> "Rel de Faturamento" <saida.tsv>
NODE_PATH=<pasta com node_modules/xlsx> node test/comparar-consolidada.js <base do mês.xlsx> <saida.tsv> 2026-10
```

O comparador mostra só contagens e percentuais. Os testes com dados fictícios rodam com `npm test`.

## O que depende da Clariens

| Pergunta | Como está hoje | Onde a resposta entra |
|---|---|---|
| 1. De onde vêm as linhas MANUAL? É o razão do Protheus? | A pessoa sobe um arquivo no modelo | Novo leitor, ao lado de `lerPlanilha` |
| 2. Onde buscar a nota quando a cobrança não está na base do mês? | Vira exceção "Sem nota" | Nova fonte em `fontes`, na função `run` |
| 3. De onde vêm Vestibular, Clínica Veterinária e Outras Receitas? | Fora desta versão | Novo arquivo de entrada |
| 4. Como se define a situação do aluno nas manuais? | A CONFERIR | Opção "Situação do aluno". Em outubro, a da base do mês é igual à da planilha em 98,02% das linhas |
| 5. O valor do RPS não bate com a soma da cobrança. É esperado? | O portal não compara | Novo motivo de exceção, se for preciso |

Perguntas novas, que apareceram na medição:
- **6. Cobrança zerada de ProUni** é COBRANÇA ESTORNADA (janeiro a setembro) ou PROUNI (outubro)? Já é uma opção.
- **7. Cobrança zerada que tem nota** é COBRANÇA ESTORNADA (maioria dos meses e outubro) ou NF IDENTIFICADA (setembro)? Já é uma opção.
- **8. Dados do aluno na base do ano.** Nas linhas automáticas, a situação do aluno, o tipo de bolsa e, em menos casos, a série são diferentes da base do mês. A base do ano é atualizada depois com outra fonte? O portal mantém o que vem na base do mês.

O cruzamento com a prefeitura também ficou fora desta versão.

## O que falta decidir para gravar e concluir

- **Acesso:** quem pode ver a base, que tem nome e número de aluno.
- **Prazo de guarda:** por quanto tempo fica guardada e quem apaga.
- **O que gravar:** a base inteira ou só os totais, as exceções e as respostas. A segunda opção guarda menos dado pessoal, mas ainda guarda o das exceções.
- **Conclusão:** quando a base for gravada, usar o mesmo "Concluir conferência" das Frentes 1 e 2 e decidir se dá para concluir com exceções em aberto.
- **Acúmulo do ano:** começar pela planilha de 2026 já classificada ou processar mês a mês. O arquivo do ano tem mais de 300 mil linhas e não abre bem no navegador, então precisa de outro caminho de carga.
- **Auditoria:** a base de 2026 é esperada por volta de 15/01, e a carga ainda não foi decidida.
