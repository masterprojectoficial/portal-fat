/* Testes do motor da Frente 3, só com dados fictícios. Uso: npm test */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
['config', 'parse', 'consolidada'].forEach((m) => require(path.join(__dirname, '..', 'js', m + '.js')));
const FAT = globalThis.FAT, F = FAT.consolidada, C = F.C;

const CAB = ['UNID_FISICA', 'ALUNO', 'NOME_ALUNO', 'CLASSIFICACAO_TIPO_PAGANTE', 'SITUACAO_ALUNO', 'NOME_CURSO', 'SERIE', 'CATEGORIA_CURSO', 'TIPO_COBRANCA', 'COBRANCA', 'ITEMCOBRANCA', 'ANO', 'MES', 'CODIGO_LANC', 'VALOR', 'DESCRICAO', 'DT_ENVIO_CONTAB', 'TIPO_CURSO', 'TIPO', 'TIPO_BOLSA_CALC', 'TIPO_BOLSA', 'NUMERO_RPS', 'NUMERO_NOTA'];
const PADRAO = { UNID_FISICA: 'UNIDADE A', ALUNO: 'A1', NOME_ALUNO: 'ALUNO TESTE UM', CLASSIFICACAO_TIPO_PAGANTE: 'PAGANTE', SITUACAO_ALUNO: 'MATRICULADO', NOME_CURSO: 'CURSO X', SERIE: 1, CATEGORIA_CURSO: 'GRADUACAO', TIPO_COBRANCA: 'MENSALIDADE', ITEMCOBRANCA: 1, ANO: 2026, MES: 10, CODIGO_LANC: 'MENS', DESCRICAO: 'Mensalidade', DT_ENVIO_CONTAB: '15/10/2026', TIPO_CURSO: 'GRAD', TIPO: 'FATURAMENTO_BRUTO' };
const base = (...ls) => F.deAoa([CAB, ...ls.map((l) => CAB.map((k) => (k in l ? l[k] : PADRAO[k] ?? null)))]);
const CABM = ['MÊS CONTABIL', 'ALUNO', 'COBRANCA', 'VALOR', 'DESCRICAO', 'SITUACAO_ALUNO', 'CONTA CONTABIL'];
const man = (...ls) => F.deAoa([CABM, ...ls.map((l) => CABM.map((k) => l[k] ?? null))]);
const cfg = (opcoes) => ({ consolidada: { contaTransitoria: 'TRANSITORIA FIES', opcoes: { situacaoManual: 'conferir', zeradaComNota: 'estornada', zeradaProuni: 'estornada', ...opcoes }, contas: [
  { tipo: 'FATURAMENTO_BRUTO', conta: '100' }, { tipo: 'FATURAMENTO_BRUTO', periodo: 'anterior', conta: '109' }, { tipo: 'BOLSA', bolsaCalc: 'BOLSA', conta: '200' },
  { tipo: 'BOLSA', bolsaCalc: 'BOLSA', bolsa: 'ESPECIAL', conta: '201' }, { tipo: 'BOLSA', bolsaCalc: 'FIES', conta: 'TRANSITORIA FIES' }, { tipo: 'BOLSA', bolsaCalc: 'DUVIDA', conta: '300', conferir: true }] } });
const roda = (mes, manuais, op) => F.run({ mes, manuais, competencia: '2026-10', config: cfg(op) });
const bolsa = (o) => ({ TIPO: 'BOLSA', TIPO_BOLSA_CALC: 'BOLSA', CODIGO_LANC: 'BOL', ITEMCOBRANCA: 2, ...o });
const v = (r, i, n) => r.linhas[i][C[n]];

test('layout: 46 colunas, com as duas colunas TIPO', () => {
  assert.equal(F.LAYOUT.length, 46);
  assert.deepEqual([C.ORIGEM, C.TIPO], [0, 27]);
  assert.equal(F.LAYOUT[45], 'CLASSIFICAÇÃO TD');
  assert.ok(F.PARCIAIS.every((n) => F.LAYOUT.includes(n)));
});

test('cobrança com nota: NF identificada, conta e totais', () => {
  const r = roda(base({ COBRANCA: 'C1', VALOR: 1000, NUMERO_NOTA: 77 }, bolsa({ COBRANCA: 'C1', VALOR: -200 })));
  assert.deepEqual(['CONSIDERA?', 'CONTA CONTABIL', 'OBSERVAÇÃO GERAL', 'CONTÉM NF?', 'NF', 'CLASSIFICAÇÃO TD'].map((n) => v(r, 1, n)), ['SIM', '200', 'COBRANÇA REGULAR', 'Sim', 77, 'NF IDENTIFICADA']);
  assert.equal(r.itens.length, 0);
  assert.deepEqual(r.entrada, r.saida); assert.deepEqual(r.saida, { linhas: 2, valor: 800 });
});

test('conta: vale a regra mais específica e o ano anterior', () => {
  const r = roda(base({ COBRANCA: 'C1', VALOR: 1000, ANO: 2025, NUMERO_NOTA: 1 }, bolsa({ COBRANCA: 'C1', VALOR: -10, TIPO_BOLSA: 'ESPECIAL' })));
  assert.equal(v(r, 0, 'CONTA CONTABIL'), '109'); assert.equal(v(r, 0, 'OBSERVAÇÃO CTB'), 'MOVIMENTO PERIODO ANTERIOR');
  assert.equal(v(r, 1, 'CONTA CONTABIL'), '201');
});

test('transitória FIES não é considerada', () => {
  const r = roda(base({ COBRANCA: 'C1', VALOR: 1000, NUMERO_NOTA: 1 }, bolsa({ COBRANCA: 'C1', VALOR: -900, TIPO_BOLSA_CALC: 'FIES' })));
  assert.equal(v(r, 1, 'CONSIDERA?'), 'NÃO'); assert.equal(v(r, 1, 'CLASSIFICAÇÃO TD'), 'NÃO É FATURAMENTO - BOLSA FIES');
  assert.equal(r.resumo.totais.naoConsiderado, -900);
});

test('zerada, bolsa de 100% e ProUni se resolvem sem nota', () => {
  const r = roda(base(
    { COBRANCA: 'Z', VALOR: 500 }, { COBRANCA: 'Z', VALOR: -500, ITEMCOBRANCA: 2 },
    { COBRANCA: 'B', VALOR: 500 }, bolsa({ COBRANCA: 'B', VALOR: -500 }),
    { COBRANCA: 'P', VALOR: 500, CLASSIFICACAO_TIPO_PAGANTE: 'PROUNI' }, bolsa({ COBRANCA: 'P', VALOR: -500, CLASSIFICACAO_TIPO_PAGANTE: 'PROUNI' })));
  assert.deepEqual([0, 2, 4].map((i) => v(r, i, 'CLASSIFICAÇÃO TD')), ['COBRANÇA ESTORNADA', 'BOLSA 100%', 'PROUNI']);
  assert.equal(v(r, 0, 'OBSERVAÇÃO GERAL'), 'COBRANÇA ZERADA'); assert.equal(r.itens.length, 0);
});

test('pontos em aberto mudam só com a opção', () => {
  const b = () => base({ COBRANCA: 'Z', VALOR: 500, NUMERO_NOTA: 9 }, { COBRANCA: 'Z', VALOR: -500 }, { COBRANCA: 'P', VALOR: 500, CLASSIFICACAO_TIPO_PAGANTE: 'PROUNI' }, { COBRANCA: 'P', VALOR: -500, CLASSIFICACAO_TIPO_PAGANTE: 'PROUNI' });
  const a = roda(b()), n = roda(b(), null, { zeradaComNota: 'nota', zeradaProuni: 'prouni' });
  assert.deepEqual([v(a, 0, 'CLASSIFICAÇÃO TD'), v(a, 2, 'CLASSIFICAÇÃO TD')], ['COBRANÇA ESTORNADA', 'COBRANÇA ESTORNADA']);
  assert.deepEqual([v(n, 0, 'CLASSIFICAÇÃO TD'), v(n, 0, 'NF'), v(n, 2, 'CLASSIFICAÇÃO TD')], ['NF IDENTIFICADA', 9, 'PROUNI']);
  assert.deepEqual([a.pontos.zeradaComNota.cobrancas, a.pontos.zeradaProuni.cobrancas], [1, 1]);
});

test('exceções: sem nota, duas notas, conta sem regra e conta a conferir', () => {
  const r = roda(base({ COBRANCA: 'S', VALOR: 10 }, { COBRANCA: 'D', VALOR: 20, NUMERO_NOTA: 1 }, { COBRANCA: 'D', VALOR: 20, NUMERO_NOTA: 2 }, { COBRANCA: 'N', VALOR: 30, TIPO: 'OUTRO', NUMERO_NOTA: 3 }, bolsa({ COBRANCA: 'Q', VALOR: -40, TIPO_BOLSA_CALC: 'DUVIDA', NUMERO_NOTA: 4 })));
  const it = Object.fromEntries(r.itens.map((x) => [x.id, x]));
  assert.deepEqual(['S', 'D', 'N', 'Q'].map((k) => Object.keys(it[k].motivos).join()), ['sem_nota', 'notas', 'conta', 'conta']);
  assert.equal(v(r, 0, 'CLASSIFICAÇÃO TD'), F.CONFERIR); assert.equal(v(r, 3, 'CONTA CONTABIL'), F.CONFERIR);
  assert.equal(it.Q.sugestoes.conta, '300'); assert.equal(it.D.idx.length, 2);
});

test('manuais: completa pela cobrança, depois pelo aluno, e não adivinha a situação', () => {
  const mes = base({ COBRANCA: 'C1', VALOR: 100, NUMERO_NOTA: 5 }, { COBRANCA: 'C2', ALUNO: 'A2', NOME_ALUNO: 'ALUNO TESTE DOIS', VALOR: 100, NUMERO_NOTA: 6 });
  const m = () => man({ COBRANCA: 'C1', VALOR: -10, DESCRICAO: 'x', 'CONTA CONTABIL': '500' }, { COBRANCA: 'FORA', ALUNO: 'A2', VALOR: -20, DESCRICAO: 'x', 'CONTA CONTABIL': '500' }, { COBRANCA: 'FORA2', ALUNO: 'A9', VALOR: -30, DESCRICAO: 'x', 'CONTA CONTABIL': '500' });
  const r = roda(mes, m());
  assert.deepEqual([2, 3, 4].map((i) => v(r, i, 'NOME_ALUNO')), ['ALUNO TESTE UM', 'ALUNO TESTE DOIS', F.CONFERIR]);
  assert.deepEqual([2, 3, 4].map((i) => v(r, i, 'SITUACAO_ALUNO')), [F.CONFERIR, F.CONFERIR, F.CONFERIR]);
  assert.deepEqual([v(r, 2, 'NF'), v(r, 3, 'CLASSIFICAÇÃO TD'), v(r, 3, 'OBSERVAÇÃO GERAL')], [5, F.CONFERIR, F.CONFERIR]);
  assert.deepEqual(r.origemDados, { cobranca: 1, aluno: 1, nenhum: 1 });
  assert.deepEqual(r.itens.map((x) => [x.id, Object.keys(x.motivos).sort().join()]), [['FORA2', 'aluno,sem_nota'], ['FORA', 'sem_nota']]);
  assert.equal(v(roda(mes, m(), { situacaoManual: 'baseMes' }), 2, 'SITUACAO_ALUNO'), 'MATRICULADO');
  assert.deepEqual(r.saida, { linhas: 5, valor: 140 });
});

test('manuais: valores diferentes do mesmo aluno ficam a conferir', () => {
  const r = roda(base({ COBRANCA: 'C1', VALOR: 100, NUMERO_NOTA: 5 }, { COBRANCA: 'C2', VALOR: 100, NUMERO_NOTA: 6, SERIE: 2 }), man({ COBRANCA: 'FORA', ALUNO: 'A1', VALOR: 1, DESCRICAO: 'x', 'CONTA CONTABIL': '5' }));
  assert.equal(v(r, 2, 'SERIE'), F.CONFERIR); assert.match(r.itens[0].motivos.aluno, /série/);
});

test('manuais: ignora automáticas e outros meses do layout do ano, e conta quantas foram', () => {
  const cab = ['TIPO', 'MÊS CONTABIL', 'ALUNO', 'COBRANCA', 'VALOR', 'DESCRICAO', 'TIPO', 'CONTA CONTABIL'];
  const m = F.deAoa([['N/ PREENCHE COMPLETO'], cab, ['AUTOMATICO', '10/2026', 'A1', 'C1', 1, 'x', 'BOLSA', '5'], ['MANUAL', '09/2026', 'A1', 'C1', 2, 'x', '', '5'], ['MANUAL', '10/2026', 'A1', 'C1', 4, 'x', 'BOLSA', '5']]);
  const r = roda(base({ COBRANCA: 'C1', VALOR: 100, NUMERO_NOTA: 5 }), m);
  assert.deepEqual(r.ignoradas, { outroMes: 1, automaticas: 1 });
  assert.deepEqual([r.linhas.length, v(r, 1, 'VALOR'), r.linhas[1][C.TIPO]], [2, 4, 'BOLSA']);
});

test('respostas da pessoa: aplicam no resultado sem mexer no original', () => {
  const r = roda(base({ COBRANCA: 'S', VALOR: 10 }, { COBRANCA: 'T', VALOR: 11 }, { COBRANCA: 'N', VALOR: 30, TIPO: 'OUTRO', NUMERO_NOTA: 3 }));
  const aj = { S: { nota: '123' }, T: { classe: 'ADEQUAÇÃO' }, N: { conta: '900' } }, l = F.aplicar(r, aj);
  assert.deepEqual([l[0][C.NF], l[0][C['CLASSIFICAÇÃO TD']], l[1][C['CLASSIFICAÇÃO TD']], l[2][C['CONTA CONTABIL']], l[2][C['CONSIDERA?']]], [123, 'NF IDENTIFICADA', 'ADEQUAÇÃO', '900', 'SIM']);
  assert.equal(v(r, 0, 'CLASSIFICAÇÃO TD'), F.CONFERIR);
  assert.ok(r.itens.every((it) => !F.faltaNoItem(it, aj[it.id]).length)); assert.ok(r.itens.every((it) => F.faltaNoItem(it).length));
});

test('configuração salva antes da Frente 3 usa as regras padrão', () => {
  assert.ok(F.regras({}).contas.length > 50); assert.equal(F.regras({ consolidada: { contas: [] } }).contas.length, 0);
});

test('competência do arquivo, meses de texto e classificações do mês seguinte', () => {
  assert.equal(F.competenciaDaBase(base({ COBRANCA: 'C1', VALOR: 1 })), '2026-10');
  assert.deepEqual(['10/2026', '2026-10-05', '05/10/2026', 46310, ''].map(F.anoMes), ['2026-10', '2026-10', '2026-10', '2026-10', '']);
  assert.ok(F.classesSemNota('2026-12').includes('EMISSÃO JAN27'));
});
