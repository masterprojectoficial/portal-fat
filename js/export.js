/* Exportação dos resultados em Excel. */
(function (root) {
  const FAT = (root.FAT = root.FAT || {});

  function sheet(rows, cols) {
    const XLSX = root.XLSX;
    const aoa = [cols.map((c) => c.titulo)];
    rows.forEach((r) => aoa.push(cols.map((c) => (typeof c.v === 'function' ? c.v(r) : r[c.v]))));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = cols.map((c) => ({ wch: c.largura || Math.max(12, c.titulo.length + 2) }));
    return ws;
  }

  function aoaSheet(aoa, larguras) {
    const ws = root.XLSX.utils.aoa_to_sheet(aoa);
    if (larguras) ws['!cols'] = larguras.map((w) => ({ wch: w }));
    return ws;
  }

  // Aba com o aval item a item, só nas conferências de antes da versão 2.2, quando havia aprovação
  function abaAval(wb, meta) {
    const itens = meta.avalItens || [], av = meta.aval || {};
    if (!itens.length || !Object.values(av).some((a) => a && a.ok)) return;
    root.XLSX.utils.book_append_sheet(wb, sheet(itens, [
      { titulo: 'Item', v: 'label', largura: 60 },
      { titulo: 'Aval da aprovadora', v: (i) => ({ sim: 'De acordo', nao: 'Não de acordo' })[(av[i.key] || {}).ok] || 'Sem aval', largura: 20 },
      { titulo: 'Observação da aprovadora', v: (i) => (av[i.key] || {}).obs || '', largura: 50 },
    ]), 'Aval da aprovação');
  }

  const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso || '');

  function conferencia(res, meta, decisoes) {
    const XLSX = root.XLSX;
    const wb = XLSX.utils.book_new();
    const k = res.kpis;
    XLSX.utils.book_append_sheet(wb, aoaSheet([
      ['Conferência da Integração - ' + res.rotina], [],
      ['Competência', meta.competencia], ['Concluído por', meta.validadoPor || '(em conferência)'], ['Concluído em', meta.validadoEm || ''], ['Observação', meta.observacao || ''], [],
      ['Operações no escopo (Lyceum)', k.total, k.valorTotal],
      ['Contabilizadas', k.contabilizado, k.valor_contabilizado],
      ['Justificadas por regra', k.justificado, k.valor_justificado],
      ['Não integraram', k.nao_integrado, k.valor_nao_integrado],
      ['Integraram, não estão no razão', k.nao_contabilizado, k.valor_nao_contabilizado],
      ['Erro na integração', k.erro, k.valor_erro],
      ['Total pendente', k.pendentes, k.valorPendente],
      ['Integrado sem origem no Lyceum', k.semOrigem], ['Tipos sem regra (pré-análise)', k.semRegra], ['Excluídas (não contabiliza)', k.naoContabiliza],
    ], [38, 18, 18]), 'Resumo');

    const S = FAT.conferencia.STATUS;
    const dec = (p) => (decisoes && decisoes[p.idOp]) || {};
    XLSX.utils.book_append_sheet(wb, sheet(res.pendencias, [
      { titulo: 'Situação', v: (p) => S[p.status], largura: 28 }, { titulo: 'Filial', v: 'filial' }, { titulo: 'Dia', v: (p) => dataBR(p.dia) },
      { titulo: 'ID Operação Lyceum', v: 'idOp', largura: 18 }, { titulo: 'Tipo', v: 'tipoOp' }, { titulo: 'Tipo de operação', v: 'nomeTipoOp', largura: 36 },
      { titulo: 'Cobrança', v: 'cobranca' }, { titulo: 'Aluno', v: 'aluno' }, { titulo: 'PRINCIP_COD_LANC', v: 'principCodLanc', largura: 18 },
      { titulo: 'Valor', v: 'valor' }, { titulo: 'Histórico integração', v: 'historico', largura: 40 }, { titulo: 'Msg erro', v: 'msgErro', largura: 30 },
      { titulo: 'Decisão', v: (p) => dec(p).decisao || '', largura: 18 }, { titulo: 'Observação', v: (p) => dec(p).obs || '', largura: 40 },
    ]), 'Pendências');
    XLSX.utils.book_append_sheet(wb, sheet(res.reprocessar, [
      { titulo: 'Filial', v: 'filial' }, { titulo: 'Dia', v: (r) => dataBR(r.dia) }, { titulo: 'Qtd', v: 'qtd' }, { titulo: 'Valor', v: 'valor' }, { titulo: 'Motivos', v: 'motivos', largura: 50 },
    ]), 'Reprocessar');
    XLSX.utils.book_append_sheet(wb, sheet(res.justificados, [
      { titulo: 'Filial', v: 'filial' }, { titulo: 'Dia', v: (p) => dataBR(p.dia) }, { titulo: 'ID Operação Lyceum', v: 'idOp', largura: 18 },
      { titulo: 'Tipo', v: 'tipoOp' }, { titulo: 'Tipo de operação', v: 'nomeTipoOp', largura: 36 }, { titulo: 'Valor', v: 'valor' },
      { titulo: 'Análise (regra)', v: 'regraAnalise', largura: 60 }, { titulo: 'Ação', v: 'regraAcao', largura: 30 },
    ]), 'Justificadas');
    const m = res.matriz;
    const aoa = [['Filial', ...m.dias.map(dataBR)]];
    m.filiais.forEach((f) => aoa.push([f, ...m.dias.map((d) => { const c = m.cells[f + '|' + d]; return c ? (c.pend ? `${c.pend} pend.` : 'OK') : ''; })]));
    XLSX.utils.book_append_sheet(wb, aoaSheet(aoa), 'Filial x dia');
    if (res.semRegra.length) XLSX.utils.book_append_sheet(wb, sheet(res.semRegra, [{ titulo: 'Tipo', v: 'tipoOp' }, { titulo: 'Nome', v: 'nome', largura: 40 }, { titulo: 'Qtd', v: 'qtd' }, { titulo: 'Valor', v: 'valor' }]), 'Pré-análise');
    if (res.semOrigem.length) XLSX.utils.book_append_sheet(wb, sheet(res.semOrigem, [{ titulo: 'Filial', v: 'filial' }, { titulo: 'Dia', v: (r) => dataBR(r.dia) }, { titulo: 'ID Operação', v: 'idOp' }, { titulo: 'Tipo', v: 'tipoOp' }, { titulo: 'Descrição', v: 'descTipoOp', largura: 36 }, { titulo: 'Valor', v: 'valor' }, { titulo: 'Histórico', v: 'historico', largura: 40 }]), 'Sem origem Lyceum');
    abaAval(wb, meta);
    XLSX.writeFile(wb, `Conferencia_${res.rotina}_${meta.competencia}.xlsx`);
  }

  function reprocessamento(res, meta) {
    const XLSX = root.XLSX;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet(res.reprocessar, [
      { titulo: 'Filial', v: 'filial' }, { titulo: 'Dia', v: (r) => dataBR(r.dia) }, { titulo: 'Qtd pendências', v: 'qtd' }, { titulo: 'Valor', v: 'valor' }, { titulo: 'Motivos', v: 'motivos', largura: 50 },
    ]), 'Reprocessar');
    XLSX.writeFile(wb, `Reprocessar_${res.rotina}_${meta.competencia}.xlsx`);
  }

  function resumo(res, meta) {
    const XLSX = root.XLSX;
    const wb = XLSX.utils.book_new();
    const tp = res.topicos;
    const cab = ['Unidade', 'Qtd alunos', 'Ticket médio', 'Ticket médio líquido', ...tp];
    const linhas = [...res.consolidado, res.totalGeral].map((c) => [c.unidade, c.qtd, c.ticket, c.ticketLiquido, ...tp.map((t) => c[t])]);
    XLSX.utils.book_append_sheet(wb, aoaSheet([['Resumo de Tópicos - ' + meta.competencia], ['Concluído por', meta.validadoPor || '(em conferência)', 'em', meta.validadoEm || ''], [], cab, ...linhas], [22, 12, 14, 16, ...tp.map(() => 16)]), 'Consolidado');
    XLSX.utils.book_append_sheet(wb, sheet(res.unidades, [
      { titulo: 'Unidade', v: 'unidade', largura: 22 }, { titulo: 'Faturamento resumo', v: (u) => u.check.faturamentoResumo, largura: 18 },
      { titulo: 'Faturamento razão', v: (u) => u.check.faturamentoRazao, largura: 18 }, { titulo: 'Diferença', v: (u) => u.check.difFaturamento },
      { titulo: 'Alunos resumo', v: (u) => u.check.alunosResumo }, { titulo: 'Alunos BI', v: (u) => u.check.alunosBI }, { titulo: 'Diferença alunos', v: (u) => u.check.difAlunos },
    ]), 'Check');
    res.unidades.forEach((u) => {
      const aoa = [[u.unidade, u.razaoSocial], ['% ISS', u.iss, '% PDD', u.pdd], []];
      FAT.resumo.TIPOS_ALUNO.forEach((t) => {
        aoa.push([t], ['Semestre', 'Qtd alunos', 'Ticket médio', ...tp, 'Ticket médio líquido']);
        u.blocos[t].forEach((l) => aoa.push([l.serie, l.qtd, l.ticket, ...tp.map((k) => l.valores[k]), l.ticketLiquido]));
        const tb = u.totalBloco[t];
        aoa.push(['Total ' + t, tb.qtd, tb.ticket, ...tp.map((k) => tb.valores[k]), tb.ticketLiquido], []);
      });
      aoa.push(['Total unidade', u.total.qtd, u.total.ticket, ...tp.map((k) => u.total.valores[k]), u.total.ticketLiquido], []);
      const rs = u.resumoSemestre;
      aoa.push(['Resumo por semestre'], ['Semestre', 'Total alunos', 'Ticket bruto', 'Receita bruta', 'Ticket líquido', 'Receita líquida']);
      rs.linhas.forEach((l) => aoa.push([l.serie, l.qtd, l.ticketBruto, l.receitaBruta, l.ticketLiquido, l.receitaLiquida]));
      aoa.push(['Total', rs.total.qtd, rs.total.ticketBruto, rs.total.receitaBruta, rs.total.ticketLiquido, rs.total.receitaLiquida]);
      aoa.push(['Conferência', rs.dif.alunos, '', rs.dif.receitaBruta, '', rs.dif.receitaLiquida]);
      XLSX.utils.book_append_sheet(wb, aoaSheet(aoa, [16, 12, 14, ...tp.map(() => 16)]), u.unidade.slice(0, 31));
    });
    if (res.composicao) {
      const linhas = [];
      Object.entries(res.composicao).forEach(([un, l]) => l.forEach(([t, s, conta, v, q]) => linhas.push({ un, topico: res.contasUsadas[conta], conta, t, s, v, q })));
      XLSX.utils.book_append_sheet(wb, sheet(linhas, [{ titulo: 'Unidade', v: 'un', largura: 22 }, { titulo: 'Tópico', v: 'topico', largura: 28 }, { titulo: 'Conta contábil', v: 'conta', largura: 16 }, { titulo: 'Tipo de aluno', v: 't' }, { titulo: 'Semestre', v: 's' }, { titulo: 'Lançamentos', v: 'q' }, { titulo: 'Valor', v: 'v', largura: 16 }]), 'Contas por valor');
    }
    const ex = res.excecoes, sp = FAT.resumo.separarSemAluno(ex.semAluno), zer = new Set(sp.zerados.map((g) => g.unidade + '|' + g.ra));
    const leitura = (r) => (r.topico === FAT.resumo.T.TXMAT ? 'Taxa de matrícula / vestibular' : zer.has(r.unidade + '|' + r.ra) ? 'Zera por RA' : 'Pendente');
    if (ex.semAluno.length) XLSX.utils.book_append_sheet(wb, sheet(ex.semAluno, [{ titulo: 'Leitura do portal', v: leitura, largura: 28 }, { titulo: 'Unidade', v: 'unidade' }, { titulo: 'Conta', v: 'conta' }, { titulo: 'Tópico', v: 'topico', largura: 26 }, { titulo: 'RA', v: 'ra' }, { titulo: 'Data', v: (r) => dataBR(r.data) }, { titulo: 'Histórico', v: 'historico', largura: 40 }, { titulo: 'Movimento', v: 'movimento' }]), 'Sem aluno');
    if (ex.foraUnidade.length) XLSX.utils.book_append_sheet(wb, sheet(ex.foraUnidade, [{ titulo: 'Filial', v: 'filial' }, { titulo: 'C. Custo', v: 'cc' }, { titulo: 'Conta', v: 'conta' }, { titulo: 'Tópico', v: 'topico', largura: 26 }, { titulo: 'RA', v: 'ra' }, { titulo: 'Data', v: (r) => dataBR(r.data) }, { titulo: 'Histórico', v: 'historico', largura: 40 }, { titulo: 'Movimento', v: 'movimento' }]), 'Fora das unidades');
    if (ex.contasSemTopico.length) XLSX.utils.book_append_sheet(wb, sheet(ex.contasSemTopico, [{ titulo: 'Conta', v: 'conta', largura: 16 }, { titulo: 'Lançamentos', v: 'qtd' }, { titulo: 'Movimento', v: 'movimento' }]), 'Contas sem tópico');
    abaAval(wb, meta);
    XLSX.writeFile(wb, `Resumo_de_Topicos_${meta.competencia}.xlsx`);
  }

  // Frente 3: a base no layout da aba "Rel de Faturamento" (aviso na linha 1, cabeçalho na linha 2), mais as exceções e os totais.
  function linhasConsolidada(res, ajustes) {
    const F = FAT.consolidada, C = F.C, datas = F.DATAS.map((n) => C[n]);
    const fmt = {}; datas.forEach((j) => { fmt[j] = 'dd/mm/yyyy'; }); fmt[C.DATA_COMPETENCIA] = 'mm/yyyy';
    ['VALOR', 'VALOR_BRUTO', 'VALOR_BOLSA', 'DEDUCAO_FIES', 'VALOR_PCLD'].forEach((n) => { fmt[C[n]] = '#,##0.00'; });
    const pares = Object.entries(fmt).map(([j, z]) => [Number(j), z]);
    const corpo = F.aplicar(res, ajustes).map((L) => { const r = L.slice(); pares.forEach(([j, z]) => { if (typeof r[j] === 'number') r[j] = { v: r[j], t: 'n', z }; }); return r; });
    return [F.LAYOUT.map((n) => (F.PARCIAIS.includes(n) ? 'N/ PREENCHE COMPLETO' : null)), F.LAYOUT.slice(), ...corpo];
  }
  function consolidada(res, ajustes) {
    const XLSX = root.XLSX, F = FAT.consolidada, C = F.C, wb = XLSX.utils.book_new(), aj = ajustes || {}, t = res.resumo.totais;
    const ws = XLSX.utils.aoa_to_sheet(linhasConsolidada(res, aj), { dense: true });
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 1, c: 0 }, e: { r: res.linhas.length + 1, c: F.LAYOUT.length - 1 } }) };
    ws['!cols'] = F.LAYOUT.map((n) => ({ wch: n === 'DESCRICAO' || n === 'NOME_ALUNO' ? 34 : Math.max(12, n.length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, 'Rel de Faturamento');
    XLSX.utils.book_append_sheet(wb, sheet(res.itens, [
      { titulo: 'Situação', v: (i) => (F.faltaNoItem(i, aj[i.id]).length ? 'A resolver' : 'Resolvida') }, { titulo: 'Motivo', v: (i) => Object.keys(i.motivos).map((k) => F.MOTIVOS[k]).join(' · '), largura: 26 },
      { titulo: 'Detalhe', v: (i) => Object.values(i.motivos).join(' '), largura: 70 }, { titulo: 'Cobrança', v: 'cobranca' }, { titulo: 'Aluno', v: 'aluno' }, { titulo: 'Nome', v: 'nome', largura: 34 },
      { titulo: 'Unidade', v: 'unidade', largura: 18 }, { titulo: 'Origem', v: 'origem' }, { titulo: 'Linhas', v: (i) => i.idx.length }, { titulo: 'Valor', v: 'valor' },
      ...[['Nota informada', 'nota'], ['Classificação informada', 'classe'], ['Conta informada', 'conta'], ['Observação', 'obs']].map(([titulo, k]) => ({ titulo, v: (i) => (aj[i.id] || {})[k] || '', largura: 24 })),
    ]), 'Exceções');
    const finais = new Map(); F.aplicar(res, aj).forEach((L) => { const k = L[C['CLASSIFICAÇÃO TD']], g = finais.get(k) || [k, 0, 0]; g[1]++; g[2] += L[C.VALOR]; finais.set(k, g); });
    XLSX.utils.book_append_sheet(wb, aoaSheet([['Base consolidada - prévia, não gravada no portal'], ['Competência', res.competencia], [], ['', 'Linhas', 'Valor'], ['Automáticas', t.automaticas, t.valorAuto], ['Manuais', t.manuais, t.valorManual], ['Total', t.linhas, t.valor], [], ['Classificação', 'Linhas', 'Valor'], ...[...finais.values()].sort((a, b) => b[1] - a[1]).map(([a, b, v]) => [a, b, Math.round(v * 100) / 100])], [38, 12, 18]), 'Totais');
    XLSX.writeFile(wb, `Base_Consolidada_${res.competencia}_previa.xlsx`, { compression: true });
  }
  // Modelo em branco dos lançamentos manuais, com as colunas da base do ano.
  function modeloManuais() {
    const XLSX = root.XLSX, F = FAT.consolidada, wb = XLSX.utils.book_new();
    const cab = F.LAYOUT.slice(0, F.C['CONSIDERA?']).concat('CONTA CONTABIL');
    XLSX.utils.book_append_sheet(wb, aoaSheet([cab], cab.map((n) => Math.max(12, n.length + 2))), 'Manuais');
    XLSX.writeFile(wb, 'Modelo_Lancamentos_Manuais.xlsx');
  }

  FAT.exportar = { conferencia, reprocessamento, resumo, consolidada, linhasConsolidada, modeloManuais, dataBR };
})(typeof window !== 'undefined' ? window : globalThis);
