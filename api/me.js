// GET /api/me  -> usuário logado
const { rota } = require('./_lib/http');
const { usuario } = require('./_lib/auth');

module.exports = rota({
  GET: async (req) => {
    const u = await usuario(req, null, { permitirTroca: true });
    return { usuario: { id: u.id, nome: u.nome, email: u.email, papel: u.papel, trocar_senha: u.trocar_senha } };
  },
});
