// Uso: node test/motor-contas.js [pasta com os js de uma versão anterior, para comparar os totais]
// Dados fictícios: confere que as contas somam o valor de cada célula do resumo e a separação dos lançamentos sem aluno.
const path = require('path');
const carregar = (dir) => { delete globalThis.FAT; ['config', 'parse', 'conferencia', 'resumo'].forEach((m) => { const p = path.join(dir, m + '.js'); delete require.cache[require.resolve(p)]; require(p); }); return globalThis.FAT; };
globalThis.XLSX = globalThis.XLSX || {};
const novo = carregar(path.join(__dirname, '..', 'js'));
const velho = process.argv[2] ? carregar(path.resolve(process.argv[2])) : null;
let falhas = 0;
const ok = (nome, c, x) => { console.log((c ? 'OK    ' : 'FALHA ') + nome + (c ? '' : ' -> ' + JSON.stringify(x))); if (!c) falhas++; };
let sem = 7; const rnd = () => ((sem = (sem * 16807) % 2147483647) / 2147483647), de = (l) => l[Math.floor(rnd() * l.length)];

const cfg = novo.DEFAULT_CONFIG, T = novo.resumo.T, contas = Object.keys(cfg.contaTopico), med = cfg.centroCustoMedicina;
const baseAlunos = [], razao = [];
cfg.unidadesResumo.forEach((u, i) => { for (let n = 0; n < 60; n++) baseAlunos.push({ ra: `${i}0${n}`, status: n % 9 ? 1 : 0, tipoAluno: de(['PAGANTE', 'PROUNI', 'FIES']), unidadeBI: u.unidadeBI, serie: 1 + Math.floor(rnd() * 12) }); });
const lanc = (u, conta, ra, mov, n) => ({ conta, data: '2026-10-05', lote: '008888', doc: 'D' + n, historico: 'FICTICIO ' + n, filial: u.filial, cc: u.ccRegra === 'diferente' ? '999' : med, itemConta: ra, movimento: mov, valor: Math.abs(mov) });
cfg.unidadesResumo.forEach((u, i) => { for (let n = 0; n < 900; n++) razao.push(lanc(u, de(contas), `${i}0${Math.floor(rnd() * 60)}`, Math.round((rnd() - 0.7) * 500000) / 100, n)); });
const u0 = cfg.unidadesResumo[0], cFat = contas.find((c) => cfg.contaTopico[c] === T.FAT), cDesc = contas.find((c) => cfg.contaTopico[c] === T.DESCINC), cVest = contas.filter((c) => cfg.contaTopico[c] === T.TXMAT);
razao.push(lanc(u0, cVest[0], 'V1', -80, 'v1'), lanc(u0, cVest[0], 'V2', -80, 'v2'), lanc(u0, cVest[1], '', -50, 'v3'));  // vestibular
razao.push(lanc(u0, cFat, 'Z1', -100.1, 'z1'), lanc(u0, cDesc, 'Z1', 60.05, 'z2'), lanc(u0, cDesc, 'Z1', 40.05, 'z3'));       // zera por RA, em contas diferentes
razao.push(lanc(u0, cFat, 'P1', -100, 'p1'), lanc(u0, cDesc, 'P1', 99.99, 'p2'), lanc(u0, cFat, '', -10, 'p3'), lanc(u0, cFat, '', 10, 'p4')); // sobra 1 centavo; sem RA não se anula
razao.push(lanc(cfg.unidadesResumo.find((u) => u.filial !== u0.filial), cFat, 'Z1', -5, 'z4'));                                // mesmo RA em outra unidade

const r = novo.resumo.run({ razao, baseAlunos, alunosLyceum: [], config: cfg });
if (velho) {
  const a = velho.resumo.run({ razao, baseAlunos, alunosLyceum: [], config: velho.DEFAULT_CONFIG }), { composicao, contasUsadas, ...b } = r;
  ok('totais iguais aos da versão anterior', JSON.stringify(a) === JSON.stringify(b));
}
ok('houve realocação de semestre no teste', r.realocacoes.length > 0);
let celulas = 0, erradas = [];
const bate = (v, f) => { if (f.topico === T.IMPOSTOS || f.topico === T.PDD) return; celulas++; const s = novo.resumo.contasDe(r, f).reduce((x, c) => x + c.valor, 0); if (Math.abs(s - v) > 0.05) erradas.push([f, v, s]); };
r.unidades.forEach((u) => r.topicos.forEach((t) => {
  bate(u.total.valores[t], { unidade: u.unidade, topico: t });
  novo.resumo.TIPOS_ALUNO.forEach((tipo) => { bate(u.totalBloco[tipo].valores[t], { unidade: u.unidade, topico: t, tipo }); u.blocos[tipo].forEach((l) => bate(l.valores[t], { unidade: u.unidade, topico: t, tipo, serie: l.serie })); });
}));
r.topicos.forEach((t) => bate(r.totalGeral[t], { topico: t }));
ok(`as contas somam o valor em ${celulas} células`, celulas > 1000 && !erradas.length, erradas.slice(0, 3));
const g = novo.resumo.separarSemAluno(r.excecoes.semAluno);
ok('vestibular validado', g.qtdVestibular === 3 && g.vestibular.length === 2 && g.valorVestibular === -210, g.vestibular);
ok('zerado por RA validado', g.zerados.length === 1 && g.zerados[0].ra === 'Z1' && g.qtdZerados === 3, g.zerados);
ok('o resto continua pendente', g.pendentes.length === 5, g.pendentes);
ok('nenhum lançamento some na separação', g.qtdVestibular + g.qtdZerados + g.pendentes.length === r.excecoes.semAluno.length);
ok('resultado antigo, sem composição, não quebra', novo.resumo.contasDe({}, { topico: T.FAT }) === null);
console.log(falhas ? falhas + ' falha(s)' : 'Tudo certo.'); process.exit(falhas ? 1 : 0);
