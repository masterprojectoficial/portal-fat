# Portal FAT - Automação do Faturamento

Portal da Master Project para a Clariens (Contabilidade e Controladoria). Funciona de dois jeitos:

- **Versão compartilhada (publicada na Vercel):** cada pessoa entra com e-mail e senha. Todas veem as mesmas conferências, cada uma no seu computador. O resultado de cada conferência, as decisões, o histórico, os relatórios finais e os parâmetros ficam no banco MySQL da Master. Os relatórios brutos do Lyceum e do Protheus são lidos no navegador de quem sobe e não vão para o servidor. Publicação e banco estão em `docs/DEPLOY.md`.
- **Modo local:** abrindo o `index.html` com duplo clique, tudo fica no navegador de quem usa e nada é enviado para servidor.

## Fluxo (igual nas Frentes 1 e 2)

1. **Arquivos** - quem executa sobe os relatórios e o portal processa.
2. **Conferência** - o portal cruza as bases e aponta o que precisa de atenção. Na Frente 1, cada pendência recebe uma decisão.
3. **Relatório final** - o botão "Concluir conferência" libera na hora o relatório em HTML e o Excel, grava no Histórico quem concluiu e trava as decisões.

Desde a versão 2.2 não existe etapa de aprovação. Dá para concluir com pendências sem decisão ou com diferença no check: o portal avisa antes. As conferências aprovadas ou devolvidas em versões anteriores continuam no Histórico como foram registradas, e as que estavam em aprovação ou devolvidas voltaram a ficar abertas. No banco, a conferência concluída usa o status `aprovado`.

A lista de reprocessamento pode ser baixada a qualquer momento. A "Prévia do relatório" sai marcada como não concluída.

## Painel

A tela inicial mostra o que há para fazer, as conferências com a situação de cada uma, as decisões e as pendências por dia da Frente 1, a atividade recente e o quadro "O que já foi feito", com os seis últimos meses de cada rotina. O clique num mês abre a conferência. O número ao lado de "Painel" no menu conta as conferências abertas.

## Histórico em cada frente e relatório final (versão 2.4)

- Cada frente tem a aba **Histórico**, com tudo o que foi concluído nela. "Ver a conferência" abre a passada por dentro, só para leitura, sem mexer na que está em aberto.
- O **relatório final** aparece na própria aba e também abre em tela cheia, baixa em HTML e imprime em PDF. Começa pelo resultado em uma frase e deixa as listas longas recolhidas em "Detalhes".
- Relatórios guardados em versões anteriores são remontados no formato novo com os dados gravados da conferência. O arquivo original continua no banco.
- Na Frente 3 a base não é gravada: a aba mostra só o registro dos Excel baixados naquele navegador, com os totais.

## Perfis (versão compartilhada)

- **Executa (padrão):** sobe, confere, conclui e ajusta os parâmetros.
- **Só consulta:** vê tudo, comenta nos itens e baixa os resultados. É o antigo "Só aprova" (`aprovadora` no banco).
- **Administradora:** faz tudo e cadastra as pessoas na tela "Usuários". A senha temporária aparece uma vez e é trocada no primeiro acesso.

## Regras de semestre (Frente 2)

Ficam em "Regras e parâmetros > Ajustes de aluno":
- **Regra automática:** semestre sem aluno não fica com valor. O valor vai para o próximo semestre com aluno do mesmo tipo e, se não houver próximo, para o anterior. Pode ser desligada.
- **Ajustes manuais:** para casos pontuais, por lançamento (RA, lote/doc/linha, conta e valor) ou para todos os lançamentos de um RA. O motivo é obrigatório. O ajuste pode ficar "para revisar", "ativo" ou "revogado".
- **Importar ajustes de uma planilha do resumo:** lê a aba Razão e traz para revisão só os lançamentos digitados à mão que a regra automática não explica.

Na planilha de set/26 eram 68 lançamentos digitados à mão: 41 a regra automática cobre e 21 viram ajustes. Os outros 6 não mudam o resultado. Com isso, todos os semestres batem com a planilha, menos Pouso Alegre MED, por causa do CF.

As regras aplicadas aparecem no resumo ("Regras de semestre aplicadas"), no detalhe da unidade e no relatório final.

Processar de novo a mesma rotina e competência, antes de concluir, mantém as decisões, a conversa e o trâmite dos itens que continuam.

## Contas de cada valor e lançamentos sem aluno (Frente 2)

- **Contas:** no consolidado e no detalhe por unidade, o clique num valor abre as contas contábeis que formam ele, e passar o mouse mostra as maiores. Impostos (ISS) e PDD são calculados, não vêm de conta. O Excel traz tudo na aba "Contas por valor". Resumos processados antes da versão 2.2 precisam ser processados de novo para ter essa abertura.
- **Sem aluno classificado:** o portal separa o que já se explica (taxa de matrícula / vestibular; RA cujos lançamentos somam zero na unidade, juntando todas as contas) do que precisa de análise. Nada disso muda os totais do resumo.

## Frentes

**Frente 1 - Conferência da Integração**
- Entradas: Relatório de Integração (Protheus), Movimentação Contábil do Lyceum e Razão do Protheus. Pode ser um arquivo por relatório ou um único Excel com as abas.
- Rotina Faturamento (1º dia útil) ou Baixas (4º dia útil).
- Cruza Lyceum x integração x razão (chave valor + histórico, lote 008888) e classifica cada operação: contabilizada, justificada por regra, não integrou, integrou e não está no razão, erro.
- Pré-análise: aponta tipos de operação sem regra (risco de conta lixo).
- Matriz filial x dia: mostra só os dias e filiais que precisam reprocessar.
- Saídas: relatório final em HTML e Excel da conferência (ao concluir) e lista de reprocessamento (a qualquer momento).

**Frente 2 - Resumo de Tópicos**
- Entradas: Razão do Protheus (contas de resultado) e Base de Alunos do BI. A base pode ser a aba tratada da planilha (RA, Tipo de Aluno, Unidade BI) ou a exportação direta do BI (aba Export). Na exportação, o portal usa `MATRICULA`, `CLASSIFICACAO_TIPO_PAGANTE`, `ATIVOS_HOJE` e `CODIGO_UNIDADE` + `NOME_CURSO`: o curso "Medicina" (parâmetro `cursoMedicina`) fica na unidade MED e os demais cursos, inclusive Medicina Veterinária e Biomedicina, vão para a variante EXMED/ODON. A lista de alunos por matrícula do Lyceum é opcional (reserva para RA não encontrado).
- Monta o resumo por unidade, tipo de aluno (pagante, ProUni, FIES) e semestre, com impostos (ISS) e PDD calculados pelos percentuais de cada unidade.
- Check razão x resumo e alunos BI x resumo, mais as exceções (sem aluno, fora das unidades, contas sem tópico).
- Saídas (ao concluir): relatório final em HTML e Excel com consolidado, check, contas por valor e uma aba por unidade.

**Frente 3 - Base Consolidada** (primeira versão)
- Entradas: a base do mês (arquivo Fat_ctb) e, se houver, os lançamentos manuais. O arquivo do ano inteiro não entra na tela.
- Preenche CONSIDERA?, CONTA CONTABIL, OBSERVAÇÃO GERAL, CONTÉM NF?, NF e CLASSIFICAÇÃO TD. O que não tem regra segura sai como "A CONFERIR" e vira exceção.
- A conta contábil vem da tabela em "Regras e parâmetros > Contas da base consolidada".
- Saída: Excel no layout da aba `Rel de Faturamento`, como prévia (não há "Concluir" nesta frente, porque nada é gravado).
- A base roda só no navegador e **não fica salva**, nem na versão compartilhada. Fechar ou recarregar a página apaga tudo.
- Regras, acerto medido e o que falta decidir: `docs/frente-3-base-consolidada.md`.

## Regras e parâmetros

Tudo que é regra fica na tela "Regras e parâmetros": regras de justificativa, classificação dos tipos de operação, unidades e filiais, tópicos, percentuais de ISS/PDD e contas da base consolidada. O time ajusta sem depender de desenvolvimento.

Os parâmetros ficam salvos no navegador. Para levar para outra máquina, use "Exportar parâmetros" e depois "Importar parâmetros" lá. O histórico também fica no navegador.

## Validação feita com set/26

O script `test/validar-com-setembro.js` roda os dois motores com as planilhas reais de setembro:
- Frente 1: 47.417 operações de faturamento, 47.312 contabilizadas, 105 não integraram (Salvador 01, 09 e 15/09; Itumbiara 14 e 28/09).
- Frente 2: as 8 unidades batem com a aba CONSOLIDADO.

Ponto para alinhar com a Raquel: em Pouso Alegre Medicina a planilha não considerou o CF (curso de férias) de -169.736,00 que está no razão (conta 301010101002). O portal considera, por isso Impostos e PDD dessa unidade ficam um pouco maiores que na planilha.
