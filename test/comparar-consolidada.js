/*
 * Compara o motor da Frente 3 com a base do ano já classificada (gabarito), coluna por coluna.
 * Só mostra contagens e percentuais: nenhum nome, número de aluno ou cobrança sai na tela.
 *
 * Uso: NODE_PATH=<pasta com node_modules/xlsx> node test/comparar-consolidada.js <base do mês.xlsx> <base do ano.tsv> <AAAA-MM>
 * O TSV sai de scripts/consolidada/converter.py (a base do ano é grande demais para abrir de uma vez).
 */
const fs = require('fs'), path = require('path'), readline = require('readline');
globalThis.XLSX = require('xlsx');
['config', 'parse', 'consolidada'].forEach((m) => require(path.join(__dirname, '..', 'js', m + '.js')));
const FAT = globalThis.FAT, F = FAT.consolidada, C = F.C;
const [, , arqMes, arqAno, comp] = process.argv;
const mesTxt = comp.slice(5) + '/' + comp.slice(0, 4);
const numero = (v) => (v !== '' && /^-?\d+(\.\d+)?(E-?\d+)?$/.test(v) && !/^0\d/.test(v) ? Number(v) : v === '' ? null : v);
const chave = (L) => [L[C.COBRANCA], L[C.ITEMCOBRANCA], L[C.CODIGO_LANC], Math.round(L[C.VALOR] * 100)].join('|');

(async () => {
  let t = Date.now();
  const base = F.lerPlanilha(new Uint8Array(fs.readFileSync(arqMes)), 'mes').find((x) => x.tipo === 'mes');
  console.log(`Base do mês: ${base.qtd} linhas em ${Date.now() - t} ms · competência no arquivo: ${F.competenciaDaBase(base)}`);
  const gab = []; let n = 0;
  for await (const l of readline.createInterface({ input: fs.createReadStream(arqAno), crlfDelay: Infinity })) { if (n++ < 2) continue; const r = l.split('\t'); if (r[1] === mesTxt) { while (r.length < F.LAYOUT.length) r.push(''); gab.push(r.map(numero)); } }
  const gAuto = gab.filter((r) => r[0] === 'AUTOMATICO'), gMan = gab.filter((r) => r[0] === 'MANUAL');
  // Lançamentos manuais como entrariam: sem dados do aluno e sem as colunas de classificação.
  const ENTRA = ['UNID_FISICA', 'ALUNO', 'COBRANCA', 'ANO', 'MES', 'DATA_COMPETENCIA', 'CODIGO_LANC', 'VALOR', 'DESCRICAO', 'DATA_DE_FATURAMENTO', 'VALOR_BOLSA', 'CONTA CONTABIL'];
  const manuais = F.deAoa([ENTRA, ...gMan.map((r) => ENTRA.map((c) => r[C[c]]))]);
  t = Date.now();
  const res = F.run({ mes: base, manuais, competencia: comp, config: FAT.DEFAULT_CONFIG });
  console.log(`Processado em ${Date.now() - t} ms · entrada ${JSON.stringify(res.entrada)} · saída ${JSON.stringify(res.saida)}`);
  const soma = (l) => Math.round(l.reduce((a, r) => a + r[C.VALOR], 0) * 100) / 100;
  console.log(`Gabarito: ${gab.length} linhas · automáticas ${soma(gAuto)} · manuais ${soma(gMan)} · total ${soma(gab)}`);
  console.log(`Portal:   ${res.linhas.length} linhas · automáticas ${res.resumo.totais.valorAuto} · manuais ${res.resumo.totais.valorManual} · total ${res.resumo.totais.valor}`);

  const idx = new Map(); gAuto.forEach((r) => { const k = chave(r); (idx.get(k) || idx.set(k, []).get(k)).push(r); });
  const pares = { auto: [], man: [] }; let semPar = 0;
  res.linhas.forEach((L, i) => { if (i < res.nAuto) { const g = (idx.get(chave(L)) || []).shift(); if (g) pares.auto.push([L, g]); else semPar++; } else pares.man.push([L, gMan[i - res.nAuto]]); });
  console.log(`Linhas automáticas sem par no gabarito: ${semPar}`);
  const igual = (a, b) => { const x = a == null ? '' : String(a).trim(), y = b == null ? '' : String(b).trim(); return x === y || (x !== '' && y !== '' && !isNaN(x) && !isNaN(y) && Math.abs(x - y) < 0.005); };
  const compara = (nome, lista, cols) => {
    console.log(`\n${nome} (${lista.length} linhas)`);
    cols.forEach((c) => {
      let ok = 0, conf = 0, err = 0; const dif = new Map();
      lista.forEach(([L, g]) => { const a = L[C[c]], b = g[C[c]]; if (igual(a, b)) ok++; else { const cf = a === F.CONFERIR || (c === 'NF' && L[C['CONTÉM NF?']] === F.CONFERIR); if (cf) conf++; else err++; if (!['NOME_ALUNO', 'ALUNO', 'NF', 'COBRANCA', 'DESCRICAO'].includes(c)) { const k = `${a == null ? '(vazio)' : a} => ${b == null ? '(vazio)' : b}`; dif.set(k, (dif.get(k) || 0) + 1); } } });
      const p = (x) => ((x / lista.length) * 100).toFixed(2) + '%';
      console.log(`  ${c.padEnd(26)} certo ${p(ok)} (${ok}) · a conferir ${p(conf)} (${conf}) · diferente ${p(err)} (${err})  ${[...dif.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k}: ${v}`).join(' | ')}`);
    });
  };
  const REGRAS = ['CONSIDERA?', 'CONTA CONTABIL', 'OBSERVAÇÃO CTB', 'OBSERVAÇÃO GERAL', 'CONTÉM NF?', 'NF', 'OBSERVAÇÃO FISCAL', 'CLASSIFICAÇÃO TD'];
  compara('AUTOMÁTICAS · colunas preenchidas', pares.auto, REGRAS);
  compara('MANUAIS · colunas preenchidas', pares.man, REGRAS);
  compara('MANUAIS · dados do aluno', pares.man, ['NOME_ALUNO', 'CLASSIFICACAO_TIPO_PAGANTE', 'SITUACAO_ALUNO', 'NOME_CURSO', 'SERIE', 'CATEGORIA_CURSO', 'TIPO_CURSO', 'TIPO_COBRANCA', 'Vencimento_Cobranca']);
  compara('AUTOMÁTICAS · colunas copiadas', pares.auto, ['UNID_FISICA', 'NOME_ALUNO', 'CLASSIFICACAO_TIPO_PAGANTE', 'SITUACAO_ALUNO', 'NOME_CURSO', 'SERIE', 'TIPO', 'TIPO_BOLSA', 'VALOR', 'METRICA']);
  const contaRev = new Set(res.itens.filter((it) => it.motivos.conta).flatMap((it) => it.idx)); let ce = 0, cr = 0;
  const mapaPar = new Map([...pares.auto].map(([L, g]) => [L, g])); res.linhas.forEach((L, i) => { if (i < res.nAuto && !igual(L[C['CONTA CONTABIL']], mapaPar.get(L)[C['CONTA CONTABIL']])) { ce++; if (contaRev.has(i)) cr++; } });
  console.log(`\nContas diferentes do gabarito: ${ce}, das quais ${cr} já aparecem na lista de exceções`);
  const cfg2 = JSON.parse(JSON.stringify(FAT.DEFAULT_CONFIG)); Object.assign(cfg2.consolidada.opcoes, { situacaoManual: 'baseMes', zeradaProuni: 'prouni' });
  const r2 = F.run({ mes: base, manuais, competencia: comp, config: cfg2 });
  const sit = r2.linhas.slice(r2.nAuto).filter((L, i) => igual(L[C.SITUACAO_ALUNO], gMan[i][C.SITUACAO_ALUNO])).length;
  console.log(`Com a opção "usar a situação da base do mês": ${sit} de ${gMan.length} situações iguais nas manuais (${((sit / gMan.length) * 100).toFixed(2)}%)`);
  const td = r2.linhas.slice(0, r2.nAuto).filter((L, i) => igual(L[C['CLASSIFICAÇÃO TD']], mapaPar.get(res.linhas[i])[C['CLASSIFICAÇÃO TD']])).length;
  console.log(`Com a opção "zerada de ProUni = PROUNI": classificação certa em ${((td / r2.nAuto) * 100).toFixed(2)}% das automáticas`);
  const cont = {}; res.itens.forEach((it) => Object.keys(it.motivos).forEach((k) => { cont[k] = (cont[k] || 0) + 1; }));
  console.log(`\nExceções: ${res.itens.length} cobranças`, cont, '· origem', res.itens.reduce((a, x) => ((a[x.origem] = (a[x.origem] || 0) + 1), a), {}));
  console.log('Pontos em aberto:', JSON.stringify(res.pontos), '· dados do aluno por', JSON.stringify(res.origemDados));
  console.log('Classes:', res.resumo.classes.map((c) => `${c.nome}: ${c.linhas} (${c.valor})`).join(' | '), JSON.stringify(res.resumo.totais));
})();
