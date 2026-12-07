// Uso: node --env-file=<.env.local de hml> test/conversa-hml.js
// Teste do PATCH /api/conferencias (decisão com autor, ajuda, comentários) contra homologação, numa conferência temporária.
const path = require('path');
const W = path.resolve(__dirname, '..');
const Module = require('module');
if (process.env.NODE_PATH) Module._initPaths();
if (!/_hml$/.test(process.env.MYSQL_DATABASE)) { console.error('Só roda em homologação.'); process.exit(1); }
const h = require(path.join(W, 'api/conferencias.js'));
const { assinar, COOKIE } = require(path.join(W, 'api/_lib/auth.js'));
const { q, um } = require(path.join(W, 'api/_lib/db.js'));

function chamar(u, method, id, body) {
  return new Promise((ok) => {
    const req = { method, url: '/api/conferencias?id=' + id, query: { id }, body,
      headers: { 'content-type': 'application/json', cookie: `${COOKIE}=${assinar({ sub: u.id, v: u.sessao_versao, exp: Math.floor(Date.now() / 1000) + 600 })}` } };
    const res = { statusCode: 200, writableEnded: false, setHeader() {}, end(s) { this.writableEnded = true; ok({ st: this.statusCode, b: JSON.parse(s) }); } };
    h(req, res);
  });
}
let falhas = 0;
const conf = (nome, cond, x) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + nome + (cond ? '' : ' -> ' + JSON.stringify(x))); if (!cond) falhas++; };

(async () => {
  const us = await q("SELECT id, nome, papel, sessao_versao FROM usuarios WHERE ativo = 1 AND trocar_senha = 0");
  const exe = us.find((u) => u.papel === 'executora' || u.papel === 'ambos') || us.find((u) => u.papel === 'admin');
  const apr = us.find((u) => u.papel === 'aprovadora');
  console.log('executora:', exe && exe.papel, '| aprovadora:', apr ? apr.papel : '(nenhuma ativa)');
  const id = require('crypto').randomUUID();
  // Conferência antiga (2000) para não virar a "atual" da tela; o resultado tem a pendência X1. decisoes no formato antigo.
  await q("INSERT INTO conferencias (id, frente, rotina, competencia, status, resultado, arquivos, decisoes, aval, fluxo, criado_por, criado_em) VALUES (?, 'f1', 'Faturamento', '2000-01', 'rascunho', ?, '{}', ?, '{}', '{}', ?, '2000-01-01')",
    [id, JSON.stringify({ kpis: {}, pendencias: [{ idOp: 'X1' }, { idOp: 'X2' }] }), JSON.stringify({ X2: { decisao: 'Justificar', obs: 'antiga' } }), exe.id]);
  try {
    let r = await chamar(exe, 'GET', id);
    conf('GET abre conferência com decisão no formato antigo', r.st === 200 && r.b.decisoes.X2.decisao === 'Justificar', r);

    r = await chamar(exe, 'PATCH', id, { decisoes: { X1: { decisao: 'Reprocessar', obs: 'ver amanhã' } } });
    const d1 = r.b.decisoes && r.b.decisoes.X1;
    conf('executora decide e grava quem/quando', r.st === 200 && d1.por === exe.nome && d1.usuario_id === exe.id && d1.em, r);

    await new Promise((s) => setTimeout(s, 1100));
    r = await chamar(exe, 'PATCH', id, { decisoes: { X1: { decisao: 'Reprocessar', obs: 'ver amanhã', comentarios: ['lixo'] } } });
    conf('reenvio igual não muda o "em"', r.b.decisoes.X1.em === d1.em && !r.b.decisoes.X1.comentarios, r);

    r = await chamar(exe, 'PATCH', id, { ajuda: { X1: true }, comentarios: { X1: 'Raquel, pode olhar?' } });
    const c1 = r.b.decisoes.X1.comentarios[0];
    conf('ajuda marcada com autor', r.st === 200 && r.b.decisoes.X1.ajuda.marcado === true && r.b.decisoes.X1.ajuda.por === exe.nome, r);
    conf('comentário gravado com autor e id', c1 && c1.texto === 'Raquel, pode olhar?' && c1.id && c1.em && r.b.decisoes.X1.decisao === 'Reprocessar', r);

    if (apr) {
      r = await chamar(apr, 'PATCH', id, { decisoes: { X1: { decisao: 'Justificar' } } });
      conf('aprovadora não decide (403)', r.st === 403, r);
      r = await chamar(apr, 'PATCH', id, { comentarios: { X1: { texto: 'Pode justificar.' } }, ajuda: { X1: false } });
      conf('aprovadora comenta e desmarca ajuda', r.st === 200 && r.b.decisoes.X1.comentarios.length === 2 && r.b.decisoes.X1.ajuda.marcado === false && r.b.decisoes.X1.ajuda.por === apr.nome, r);
      r = await chamar(apr, 'PATCH', id, { comentarios: { X1: { remover: c1.id } } });
      conf('aprovadora não apaga comentário de outra pessoa', r.st === 403 || (apr.papel === 'admin' && r.st === 200), r);
    }
    r = await chamar(exe, 'PATCH', id, { comentarios: { X1: { remover: c1.id } } });
    conf('autora apaga o próprio comentário', r.st === 200 && !r.b.decisoes.X1.comentarios.some((x) => x.id === c1.id), r);

    r = await chamar(exe, 'PATCH', id, { decisoes: { X1: null } });
    conf('null limpa a decisão e mantém a conversa', r.st === 200 && !r.b.decisoes.X1.decisao && !r.b.decisoes.X1.por && (r.b.decisoes.X1.comentarios || []).length === (apr ? 1 : 0), r);

    r = await chamar(exe, 'PATCH', id, { ajuda: { X1: 'sim' } });
    conf('ajuda inválida (400)', r.st === 400, r);
    r = await chamar(exe, 'PATCH', id, { comentarios: { X1: '   ' } });
    conf('comentário vazio (400)', r.st === 400, r);

    await q("UPDATE conferencias SET status = 'em_aprovacao' WHERE id = ?", [id]);
    r = await chamar(exe, 'PATCH', id, { decisoes: { X2: { decisao: 'Reprocessar' } } });
    conf('decisão travada em aprovação (409)', r.st === 409, r);
    r = await chamar(exe, 'PATCH', id, { comentarios: { X2: 'Comentário durante a aprovação' } });
    conf('comentário aceito em aprovação, item antigo preservado', r.st === 200 && r.b.decisoes.X2.decisao === 'Justificar' && r.b.decisoes.X2.obs === 'antiga' && r.b.decisoes.X2.comentarios.length === 1, r);

    r = await chamar(exe, 'GET', id);
    conf('GET devolve tudo', r.st === 200 && r.b.decisoes.X2.comentarios.length === 1 && r.b.decisoes.X1, r.b.decisoes);
    console.log(JSON.stringify(r.b.decisoes, null, 1));
  } finally {
    await q('DELETE FROM conferencias WHERE id = ?', [id]);
    console.log('conferência temporária apagada:', !(await um('SELECT id FROM conferencias WHERE id = ?', [id])));
  }
  console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
