// POST /api/acao  { id, acao: 'concluir', obs }
// Quem faz a conferência conclui: não existe mais etapa de aprovação (versão 2.2).
// No banco a conferência concluída continua com status 'aprovado', para não mudar a estrutura nem o que já está gravado.
const { rota, corpo, Erro, agoraBR } = require('./_lib/http');
const { um, tx } = require('./_lib/db');
const { usuario, pode } = require('./_lib/auth');
const { json, resultadoTexto, paraTela, SELECT_CONF, NOME_FRENTE, ABERTAS } = require('./_lib/conf');

const texto = (s, max) => String(s == null ? '' : s).trim().slice(0, max);

module.exports = rota({
  POST: async (req) => {
    const u = await usuario(req);
    const b = await corpo(req);
    const id = String(b.id || '');
    const acao = String(b.acao || '');
    if (['enviar', 'devolver', 'aprovar'].includes(acao)) throw new Erro(409, 'O portal foi atualizado e não tem mais etapa de aprovação. Atualize a página com Ctrl + F5.');
    if (acao !== 'concluir') throw new Erro(400, 'Ação inválida.');

    await tx(async (t) => {
      const c = await t.um('SELECT * FROM conferencias WHERE id = ? FOR UPDATE', [id]);
      if (!c) throw new Erro(404, 'Conferência não encontrada.');
      const f = json(c.fluxo, { tramite: [] });
      f.tramite = f.tramite || [];
      const res = json(c.resultado, {});
      const em = agoraBR();
      const hist = (status, obs) => t.q('INSERT INTO historico (conferencia_id, frente, rotina, competencia, status, por, usuario_id, resultado, obs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [c.id, NOME_FRENTE[c.frente], c.rotina, c.competencia, status, u.nome, u.id, resultadoTexto(c.frente, res, json(c.decisoes, {})), obs || '']);

      if (!pode(u, 'executora')) throw new Erro(403, 'Seu perfil só consulta. Quem conclui é quem executa a conferência.');
      if (!ABERTAS.includes(c.status)) throw new Erro(409, 'Esta conferência já foi concluída.');
      f.conclusao = { por: u.nome, usuario_id: u.id, em, obs: texto(b.obs, 1000) };
      f.tramite.push({ acao: 'Concluído', por: u.nome, em, obs: f.conclusao.obs });
      await t.q("UPDATE conferencias SET status = 'aprovado', fluxo = ?, versao = versao + 1 WHERE id = ?", [JSON.stringify(f), c.id]);
      await hist('Concluído', f.conclusao.obs);
    });
    return { conferencia: paraTela(await um(`${SELECT_CONF} WHERE c.id = ?`, [id])) };
  },
});
