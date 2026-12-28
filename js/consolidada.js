/* Frente 3 - Base Consolidada: motor (sem tela).
   Lê a base do mês e, se houver, os lançamentos manuais, e monta as linhas no layout da aba "Rel de Faturamento".
   Roda no navegador e não grava nada. O que não tem regra segura sai como "A CONFERIR", nunca adivinhado. */
(function (root) {
  const FAT = (root.FAT = root.FAT || {});
  const CONFERIR = 'A CONFERIR';

  // Colunas da aba "Rel de Faturamento", na ordem. A primeira coluna TIPO diz se a linha é AUTOMATICO ou MANUAL.
  const LAYOUT = ['TIPO', 'MÊS CONTABIL', 'UNID_FISICA', 'ALUNO', 'NOME_ALUNO', 'CLASSIFICACAO_TIPO_PAGANTE', 'SITUACAO_ALUNO', 'NOME_CURSO', 'SERIE', 'CATEGORIA_CURSO', 'TIPO_COBRANCA', 'COBRANCA', 'ITEMCOBRANCA', 'ANO', 'MES', 'DATA_COMPETENCIA', 'CODIGO_LANC', 'VALOR', 'DESCRICAO', 'Vencimento_Cobranca', 'Data_Pagamento', 'DATA_PROCESSAMENTO', 'DATA_DE_FATURAMENTO', 'DT_ENVIO_CONTAB', 'ESTORNO', 'DT_ESTORNO', 'TIPO_CURSO', 'TIPO', 'VALOR_BRUTO', 'VALOR_BOLSA', 'TIPO_BOLSA_CALC', 'DEDUCAO_FIES', 'VALOR_PCLD', 'DATA_DE_GERACAO', 'TIPO_BOLSA', 'DIVIDA', 'METRICA', 'BLOCO_REFINAMENTO', 'CONSIDERA?', 'CONTA CONTABIL', 'OBSERVAÇÃO CTB', 'OBSERVAÇÃO GERAL', 'CONTÉM NF?', 'NF', 'OBSERVAÇÃO FISCAL', 'CLASSIFICAÇÃO TD'];
  // Colunas que a planilha marca como "N/ PREENCHE COMPLETO" na linha de cima do cabeçalho.
  const PARCIAIS = ['Data_Pagamento', 'DATA_PROCESSAMENTO', 'DT_ENVIO_CONTAB', 'ESTORNO', 'DT_ESTORNO', 'DATA_DE_GERACAO', 'METRICA', 'BLOCO_REFINAMENTO'];
  const DATAS = ['DATA_COMPETENCIA', 'Vencimento_Cobranca', 'Data_Pagamento', 'DATA_PROCESSAMENTO', 'DATA_DE_FATURAMENTO', 'DT_ENVIO_CONTAB', 'DT_ESTORNO', 'DATA_DE_GERACAO'];
  const C = {};
  LAYOUT.forEach((n, i) => { if (!(n in C)) C[n] = i; });
  C.ORIGEM = 0; C.TIPO = LAYOUT.lastIndexOf('TIPO');
  const NC = LAYOUT.length, PRIMEIRA_REGRA = C['CONSIDERA?'];

  const MOTIVOS = { sem_nota: 'Sem nota', notas: 'Mais de uma nota', conta: 'Conta a conferir', aluno: 'Dados do aluno' };
  // Classificações que a planilha usa hoje para cobrança sem nota (escolha manual na exceção).
  // As duas últimas levam o mês seguinte ao da competência, como na planilha (por exemplo EMISSÃO NOV26).
  function classesSemNota(competencia) {
    const [a, m] = competencia.split('-').map(Number), s = m === 12 ? [a + 1, 0] : [a, m];
    const prox = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'][s[1]] + String(s[0]).slice(2);
    return ['ANO ANTERIOR', 'BOLSA 100%', 'PROUNI', 'COBRANÇA ESTORNADA', 'CONCILIAÇÃO ACORDO', 'FIES - Inadimplente', 'ADEQUAÇÃO', 'VERIFICAR FIN', 'EMISSÃO ' + prox, 'COBRANÇA ESTORNADA ' + prox];
  }
  // Pontos que dependem de resposta da Clariens. Cada um é uma opção em Regras e parâmetros: a resposta entra sem mexer no motor.
  const PONTOS = {
    situacaoManual: { titulo: 'Situação do aluno nos lançamentos manuais', opcoes: [['conferir', 'Deixar "A CONFERIR"'], ['baseMes', 'Usar a situação da base do mês']] },
    zeradaComNota: { titulo: 'Cobrança zerada que tem nota na base do mês', opcoes: [['estornada', 'COBRANÇA ESTORNADA, sem nota'], ['nota', 'NF IDENTIFICADA, com a nota']] },
    zeradaProuni: { titulo: 'Cobrança zerada de aluno ProUni', opcoes: [['estornada', 'COBRANÇA ESTORNADA'], ['prouni', 'PROUNI']] },
  };

  const txt = (v) => (v == null ? '' : String(v).trim());
  const norm = (v) => FAT.parse.norm(v);
  const num = (v) => (typeof v === 'number' ? v : FAT.parse.parseNum(v));
  const vazio = (v) => v == null || v === '' || (typeof v === 'string' && !v.trim());
  const zero = (n) => Math.abs(n) < 0.02;
  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---------- leitura ----------
  const REQ_MES = ['COBRANCA', 'ITEMCOBRANCA', 'VALOR', 'TIPO', 'TIPO_BOLSA_CALC', 'NUMERO_NOTA'];
  const REQ_MANUAL = ['ALUNO', 'COBRANCA', 'VALOR', 'DESCRICAO', 'CONTA CONTABIL'];
  // Acha o cabeçalho nas primeiras linhas e diz de qual arquivo se trata.
  function reconhecer(aoa) {
    for (let i = 0; i < Math.min(aoa.length, 12); i++) {
      const cab = (aoa[i] || []).map(norm);
      if (REQ_MES.every((h) => cab.includes(norm(h)))) return { tipo: 'mes', linha: i, cab };
      if (REQ_MANUAL.every((h) => cab.includes(norm(h)))) return { tipo: 'manuais', linha: i, cab };
    }
    return null;
  }
  function deAoa(aoa) {
    const h = reconhecer(aoa); if (!h) return null;
    const idx = {}; h.cab.forEach((k, j) => { if (k && !(k in idx)) idx[k] = j; });
    // Layout da base do ano: a primeira TIPO é a origem e a segunda é o tipo do lançamento.
    const tipos = h.cab.reduce((a, k, j) => (k === 'TIPO' ? [...a, j] : a), []);
    if (tipos.length > 1) { idx.ORIGEM = tipos[0]; idx.TIPO = tipos[1]; }
    const linhas = [];
    for (let i = h.linha + 1; i < aoa.length; i++) { const r = aoa[i]; if (r && (!vazio(r[idx.COBRANCA]) || !vazio(r[idx.VALOR]))) linhas.push(r); }
    return { tipo: h.tipo, idx, linhas };
  }
  function lerPlanilha(dados, arquivo) {
    const XLSX = root.XLSX, achados = [];
    const wb = XLSX.read(dados, { type: 'array', dense: true, cellFormula: false, cellHTML: false, cellText: false, cellStyles: false });
    wb.SheetNames.forEach((n) => {
      const t = deAoa(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false }));
      delete wb.Sheets[n]; // libera a memória da aba já lida
      if (t) achados.push({ ...t, arquivo, aba: n, qtd: t.linhas.length });
    });
    return achados;
  }
  // Ano e mês de uma data do Excel (número de série) ou de um texto; '' quando não dá para saber.
  function anoMes(v) {
    if (typeof v === 'number' && v > 20000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 7); }
    const s = txt(v); let m = s.match(/^(\d{4})-(\d{2})/); if (m) return `${m[1]}-${m[2]}`;
    m = s.match(/^\d{1,2}\/(\d{1,2})\/(\d{4})/); if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})\/(\d{4})$/); return m ? `${m[2]}-${m[1].padStart(2, '0')}` : '';
  }
  // Competência mais comum no envio para a contabilidade: serve para avisar quando o mês escolhido não é o do arquivo.
  function competenciaDaBase(base) {
    const j = base && base.idx.DT_ENVIO_CONTAB; if (j == null) return '';
    const m = new Map(); base.linhas.forEach((r) => { const c = anoMes(r[j]); if (c) m.set(c, (m.get(c) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || '';
  }

  // ---------- regra da conta contábil ----------
  // Campo vazio na regra vale para qualquer valor. Ganha a regra mais específica; no empate, a que vem antes na lista.
  const CAMPOS_REGRA = { tipo: 1, bolsaCalc: 1, categoria: 2, codigo: 4, bolsa: 4, periodo: 8 };
  function montarContas(regras) {
    const lista = (regras || []).map((r, i) => {
      const c = {}; let peso = 0;
      Object.entries(CAMPOS_REGRA).forEach(([k, p]) => { const v = norm(r[k]); if (v) { c[k] = v; peso += p; } });
      return { i, c: Object.entries(c), peso, regra: r };
    }).filter((x) => txt(x.regra.conta)).sort((a, b) => b.peso - a.peso || a.i - b.i);
    const memo = new Map();
    return (caso) => {
      const k = [caso.tipo, caso.periodo, caso.bolsaCalc, caso.bolsa, caso.codigo, caso.categoria].join('|');
      if (memo.has(k)) return memo.get(k);
      const n = {}; Object.keys(CAMPOS_REGRA).forEach((f) => { n[f] = norm(caso[f]); });
      const r = lista.find((x) => x.c.every(([f, v]) => n[f] === v)) || null;
      memo.set(k, r); return r;
    };
  }
  const regras = (config) => {
    const p = (FAT.DEFAULT_CONFIG && FAT.DEFAULT_CONFIG.consolidada) || { contas: [], opcoes: {} }, c = (config && config.consolidada) || p;
    return { contaTransitoria: c.contaTransitoria || p.contaTransitoria || 'TRANSITORIA FIES', contas: Array.isArray(c.contas) ? c.contas : p.contas, opcoes: { ...p.opcoes, ...(c.opcoes || {}) } };
  };

  // ---------- busca da nota ----------
  // Uma fonte por enquanto: a base do mês. Quando a Clariens disser onde procurar o restante, a nova fonte entra aqui, na ordem de busca.
  function fonteBaseDoMes(base) {
    const jc = base.idx.COBRANCA, jn = base.idx.NUMERO_NOTA, jr = base.idx.NUMERO_RPS, notas = new Map(), rps = new Set();
    base.linhas.forEach((r) => {
      const c = txt(r[jc]), n = txt(r[jn]);
      if (n && n !== '0') { const s = notas.get(c); if (s) s.add(n); else notas.set(c, new Set([n])); }
      if (jr != null && !vazio(r[jr])) rps.add(c);
    });
    return { nome: 'base do mês', notas: (c) => [...(notas.get(c) || [])], temRps: (c) => rps.has(c) };
  }
  const buscarNota = (fontes, c) => { for (const f of fontes) { const n = f.notas(c); if (n.length) return n; } return []; };

  // ---------- processamento ----------
  function run({ mes, manuais, competencia, config }) {
    if (!mes || !mes.linhas || !mes.linhas.length) throw new Error('a base do mês está vazia');
    const R = regras(config), op = R.opcoes, achaConta = montarContas(R.contas);
    const [ano, m] = competencia.split('-'), mesTxt = `${m}/${ano}`, anoN = Number(ano);
    const fontes = [fonteBaseDoMes(mes)];
    const linhas = [], cobs = new Map(), alunos = new Map(), usoRegra = new Map();
    const itens = new Map(), pontos = { situacaoManual: { linhas: 0, valor: 0, comSugestao: 0 }, zeradaComNota: { linhas: 0, valor: 0, cobrancas: 0 }, zeradaProuni: { linhas: 0, valor: 0, cobrancas: 0 } };
    const DEPARA = LAYOUT.map((n, j) => (j === C.ORIGEM || j >= PRIMEIRA_REGRA || n === 'MÊS CONTABIL' ? null : mes.idx[norm(n)]));

    const marcar = (cob, i, tipo, texto) => {
      const L = linhas[i], id = cob || 'linha-' + (i + 1);
      let it = itens.get(id);
      if (!it) { it = { id, cobranca: cob, aluno: txt(L[C.ALUNO]), nome: txt(L[C.NOME_ALUNO]), unidade: txt(L[C.UNID_FISICA]), motivos: {}, idx: new Set(), sugestoes: {} }; itens.set(id, it); }
      it.motivos[tipo] = it.motivos[tipo] || texto; it.idx.add(i);
      return it;
    };

    // 1) Linhas automáticas: copia a base do mês e define a conta contábil.
    mes.linhas.forEach((r) => {
      const L = new Array(NC).fill(null);
      for (let j = 0; j < PRIMEIRA_REGRA; j++) { const k = DEPARA[j]; if (k != null) L[j] = r[k]; }
      L[C.ORIGEM] = 'AUTOMATICO'; L[C['MÊS CONTABIL']] = mesTxt; L[C.VALOR] = num(L[C.VALOR]);
      const i = linhas.push(L) - 1, cob = txt(L[C.COBRANCA]), al = txt(L[C.ALUNO]), a = Number(L[C.ANO]);
      const x = achaConta({ tipo: L[C.TIPO], periodo: a && a < anoN ? 'anterior' : 'atual', bolsaCalc: L[C.TIPO_BOLSA_CALC], bolsa: L[C.TIPO_BOLSA], codigo: L[C.CODIGO_LANC], categoria: L[C.CATEGORIA_CURSO] });
      const trans = !!x && x.regra.conta === R.contaTransitoria;
      L[C['CONTA CONTABIL']] = x ? x.regra.conta : CONFERIR;
      L[C['CONSIDERA?']] = x ? (trans ? 'NÃO' : 'SIM') : CONFERIR;
      L[C['OBSERVAÇÃO CTB']] = !x ? CONFERIR : trans ? 'NÃO É FATURAMENTO - BOLSA FIES' : a && a < anoN && norm(x.regra.periodo) === 'ANTERIOR' ? 'MOVIMENTO PERIODO ANTERIOR' : 'RELATORIO';
      if (x) { const u = usoRegra.get(x.i) || { linhas: 0, valor: 0 }; u.linhas++; u.valor += L[C.VALOR]; usoRegra.set(x.i, u); }
      let c = cobs.get(cob);
      if (!c) { c = { idx: [], total: 0, cons: 0, nConsid: 0, bruto: 0, nBruto: 0, prouni: false }; cobs.set(cob, c); }
      c.idx.push(i); c.total += L[C.VALOR];
      if (!trans) { c.nConsid++; c.cons += L[C.VALOR]; if (norm(L[C.TIPO]) === 'FATURAMENTO_BRUTO') { c.bruto += L[C.VALOR]; c.nBruto++; } }
      if (norm(L[C.CLASSIFICACAO_TIPO_PAGANTE]) === 'PROUNI') c.prouni = true;
      if (al) { const l = alunos.get(al); if (l) l.push(i); else alunos.set(al, [i]); }
      const caso = [L[C.TIPO], L[C.TIPO_BOLSA_CALC], L[C.TIPO_BOLSA], L[C.CODIGO_LANC]].map(txt).filter(Boolean).join(' · ');
      if (!x) marcar(cob, i, 'conta', `Não há regra de conta para ${caso}. Cadastre em Regras e parâmetros ou informe a conta aqui.`);
      else if (x.regra.conferir) { const it = marcar(cob, i, 'conta', `A regra sugere a conta ${x.regra.conta} para ${caso}, mas ela está marcada para conferir.`); it.sugestoes.conta = x.regra.conta; }
    });
    const nAuto = linhas.length;

    // 2) Situação de cada cobrança: zerada, ProUni, bolsa de 100% ou regular, e a nota.
    cobs.forEach((c, cob) => {
      const zerada = zero(c.total) && c.nBruto > 0 && zero(c.bruto), notas = buscarNota(fontes, cob);
      const soFies = !c.nConsid && zero(c.total); // só linhas de FIES ou coparticipação que se anulam
      c.obs = zerada || soFies ? 'COBRANÇA ZERADA' : 'COBRANÇA REGULAR'; c.obsManual = zerada ? c.obs : soFies ? CONFERIR : 'COBRANÇA REGULAR'; c.zerada = zerada; c.notas = notas;
      const semNota = (cl, fis) => { c.classe = cl; c.fiscal = fis || 'OK - ' + cl; c.contem = 'Não'; c.nf = null; };
      const comNota = () => { c.classe = 'NF IDENTIFICADA'; c.fiscal = 'NF IDENTIFICADA'; c.contem = 'Sim'; c.nf = /^\d+$/.test(notas[0]) ? Number(notas[0]) : notas[0]; };
      if (zerada && c.prouni && op.zeradaProuni === 'prouni') semNota('PROUNI');
      else if (zerada && notas.length === 1 && op.zeradaComNota === 'nota') comNota();
      else if (zerada) semNota('COBRANÇA ESTORNADA');
      else if (c.prouni && zero(c.total) && zero(c.cons)) semNota('PROUNI');
      else if (notas.length === 1) comNota();
      else if (!notas.length && zero(c.total) && zero(c.cons) && c.nBruto > 0) semNota('BOLSA 100%');
      else { c.classe = c.fiscal = c.contem = CONFERIR; c.nf = null; c.falta = notas.length ? 'notas' : 'sem_nota'; }
      if (zerada && c.prouni) { pontos.zeradaProuni.cobrancas++; pontos.zeradaProuni.linhas += c.idx.length; pontos.zeradaProuni.valor += c.bruto; }
      else if (zerada && notas.length) { pontos.zeradaComNota.cobrancas++; pontos.zeradaComNota.linhas += c.idx.length; pontos.zeradaComNota.valor += c.bruto; }
    });
    const motivoNota = (cob, L, c) => {
      if (c && c.falta === 'notas') return `A base do mês traz ${c.notas.length} notas para esta cobrança: ${c.notas.join(', ')}.`;
      const velho = Number(L[C.ANO]) && Number(L[C.ANO]) < anoN ? ` É de ${L[C.ANO]}, ano anterior ao da competência.` : '';
      if (!cob) return 'O lançamento está sem o número da cobrança.';
      if (!c) return 'A cobrança não está na base do mês, então não há onde buscar a nota.' + velho;
      return (fontes[0].temRps(cob) ? 'A cobrança tem RPS na base do mês, mas sem número de nota.' : 'A cobrança está na base do mês, mas sem RPS e sem número de nota.') + velho;
    };
    const fiscal = (L, i, cob, c) => {
      if (L[C['CONSIDERA?']] === 'NÃO') {
        L[C['OBSERVAÇÃO GERAL']] = c && c.obs === 'COBRANÇA ZERADA' ? c.obs : 'NÃO É FATURAMENTO - BOLSA FIES';
        L[C['CONTÉM NF?']] = L[C['OBSERVAÇÃO FISCAL']] = 'NÃO CONSIDERA'; L[C['CLASSIFICAÇÃO TD']] = 'NÃO É FATURAMENTO - BOLSA FIES';
        return;
      }
      // Lançamento manual de cobrança que não está no mês: não dá para saber se ela foi zerada.
      L[C['OBSERVAÇÃO GERAL']] = !c ? CONFERIR : L[C.ORIGEM] === 'MANUAL' ? c.obsManual : c.obs;
      L[C['CONTÉM NF?']] = c ? c.contem : CONFERIR; L[C.NF] = c ? c.nf : null;
      L[C['OBSERVAÇÃO FISCAL']] = c ? c.fiscal : CONFERIR; L[C['CLASSIFICAÇÃO TD']] = c ? c.classe : CONFERIR;
      if (!c || c.falta) { const t = (c && c.falta) || 'sem_nota', it = marcar(cob, i, t, motivoNota(cob, L, c)); if (t === 'notas') it.sugestoes.notas = c.notas; }
    };
    for (let i = 0; i < nAuto; i++) { const cob = txt(linhas[i][C.COBRANCA]); fiscal(linhas[i], i, cob, cobs.get(cob)); }

    // 3) Lançamentos manuais: completa o que está em branco pela cobrança e, na falta, pelo número do aluno.
    const ignoradas = { outroMes: 0, automaticas: 0 }, origemDados = { cobranca: 0, aluno: 0, nenhum: 0 };
    let entradaManual = 0, valorManual = 0;
    const NIVEL_ALUNO = ['NOME_ALUNO', 'CLASSIFICACAO_TIPO_PAGANTE', 'NOME_CURSO', 'SERIE', 'CATEGORIA_CURSO', 'TIPO_CURSO'].map((n) => C[n]);
    const NIVEL_COBRANCA = ['ALUNO', 'TIPO_COBRANCA', 'ANO', 'MES', 'DATA_COMPETENCIA', 'Vencimento_Cobranca'].map((n) => C[n]);
    const OBRIGA = [['NOME_ALUNO', 'nome'], ['CLASSIFICACAO_TIPO_PAGANTE', 'tipo de pagante'], ['NOME_CURSO', 'curso'], ['SERIE', 'série']].map(([n, t]) => [C[n], t]);
    // Um valor só entra quando todas as linhas encontradas dizem o mesmo; com valores diferentes, fica a conferir.
    const unico = (idx, col) => { let v = null; for (const i of idx) { const x = linhas[i][col]; if (vazio(x)) continue; if (v == null) v = x; else if (txt(v) !== txt(x)) return undefined; } return v; };
    if (manuais) {
      const MAPA = LAYOUT.map((n, j) => (j === C.TIPO ? manuais.idx.TIPO : j < PRIMEIRA_REGRA && j !== C.ORIGEM ? manuais.idx[norm(n)] : null));
      const jm = manuais.idx[norm('MÊS CONTABIL')], jo = manuais.idx.ORIGEM, jconta = manuais.idx[norm('CONTA CONTABIL')];
      manuais.linhas.forEach((r) => {
        if (jo != null && norm(r[jo]) === 'AUTOMATICO') { ignoradas.automaticas++; return; }
        if (jm != null && !vazio(r[jm]) && anoMes(r[jm]) !== competencia) { ignoradas.outroMes++; return; }
        const L = new Array(NC).fill(null);
        for (let j = 0; j < PRIMEIRA_REGRA; j++) { const k = MAPA[j]; if (k != null && !vazio(r[k])) L[j] = r[k]; }
        // Arquivo com uma coluna TIPO só, dizendo MANUAL: é a origem, não o tipo do lançamento.
        if (norm(L[C.TIPO]) === 'MANUAL') L[C.TIPO] = null;
        L[C.ORIGEM] = 'MANUAL'; L[C['MÊS CONTABIL']] = mesTxt; L[C.VALOR] = num(L[C.VALOR]);
        entradaManual++; valorManual += L[C.VALOR];
        const i = linhas.push(L) - 1, cob = txt(L[C.COBRANCA]), c = cobs.get(cob);
        if (c) NIVEL_COBRANCA.forEach((k) => { if (vazio(L[k])) { const v = unico(c.idx, k); if (v != null) L[k] = v; } });
        const doAluno = alunos.get(txt(L[C.ALUNO])), fonte = c ? c.idx : doAluno;
        origemDados[c ? 'cobranca' : doAluno ? 'aluno' : 'nenhum']++;
        const falta = [];
        NIVEL_ALUNO.forEach((k) => { if (vazio(L[k]) && fonte) { const v = unico(fonte, k); if (v != null) L[k] = v; } });
        [...NIVEL_ALUNO, C.TIPO_COBRANCA, C.Vencimento_Cobranca].forEach((k) => { if (vazio(L[k]) && !OBRIGA.some(([o]) => o === k)) L[k] = CONFERIR; });
        OBRIGA.forEach(([k, t]) => { if (vazio(L[k])) { L[k] = CONFERIR; falta.push(t); } });
        if (vazio(L[C.SITUACAO_ALUNO])) {
          const s = fonte ? unico(fonte, C.SITUACAO_ALUNO) : null;
          pontos.situacaoManual.linhas++; pontos.situacaoManual.valor += L[C.VALOR]; if (s != null) pontos.situacaoManual.comSugestao++;
          L[C.SITUACAO_ALUNO] = op.situacaoManual === 'baseMes' && s != null ? s : CONFERIR;
          if (op.situacaoManual === 'baseMes' && s == null) falta.push('situação');
        }
        const conta = jconta != null ? txt(r[jconta]) : '';
        L[C['CONTA CONTABIL']] = conta || CONFERIR; L[C['OBSERVAÇÃO CTB']] = 'MANUAL';
        L[C['CONSIDERA?']] = !conta ? CONFERIR : conta === R.contaTransitoria ? 'NÃO' : 'SIM';
        fiscal(L, i, cob, c);
        if (!conta) marcar(cob, i, 'conta', 'O lançamento manual veio sem a conta contábil.');
        if (falta.length) marcar(cob, i, 'aluno', `${fonte ? 'A base do mês tem valores diferentes ou vazios para' : 'O aluno não está na base do mês. Falta'}: ${falta.join(', ')}.`);
      });
    }

    // O item reúne a cobrança inteira (automáticas e manuais), para a pessoa ver tudo de uma vez.
    linhas.forEach((L, i) => { const it = itens.get(txt(L[C.COBRANCA])); if (it) it.idx.add(i); });
    const lista = [...itens.values()].map((it) => {
      const idx = [...it.idx].sort((a, b) => a - b), nM = idx.filter((i) => i >= nAuto).length;
      const L = linhas[idx[0]];
      return { ...it, idx, nome: txt(L[C.NOME_ALUNO]), aluno: txt(L[C.ALUNO]), origem: !nM ? 'Automática' : nM === idx.length ? 'Manual' : 'As duas', valor: r2(idx.reduce((a, i) => a + linhas[i][C.VALOR], 0)) };
    }).sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor) || (a.id < b.id ? -1 : 1));

    // Prova de totais: tudo que entrou saiu, em linhas e em reais.
    const jv = mes.idx.VALOR, entrada = { linhas: mes.linhas.length + entradaManual, valor: r2(mes.linhas.reduce((a, r) => a + num(r[jv]), 0) + valorManual) };
    const saida = { linhas: linhas.length, valor: r2(linhas.reduce((a, L) => a + L[C.VALOR], 0)) };
    return { competencia, linhas, nAuto, itens: lista, pontos, opcoes: clone(op), contaTransitoria: R.contaTransitoria, usoRegra: [...usoRegra.entries()].map(([i, u]) => ({ regra: R.contas[i], ...u })), ignoradas, origemDados, entrada, saida, resumo: resumir(linhas, lista), feitoEm: new Date().toISOString() };
  }

  // Totais: por classificação, por conta e por unidade, separando as linhas resolvidas das que estão em exceção.
  function resumir(linhas, itens) {
    const emExc = new Set(); itens.forEach((it) => it.idx.forEach((i) => emExc.add(i)));
    const soma = (m, k, L, exc) => { let g = m.get(k); if (!g) { g = { nome: k, linhas: 0, valor: 0, excecoes: 0, valorExc: 0, cobs: new Set() }; m.set(k, g); } g.linhas++; g.valor += L[C.VALOR]; g.cobs.add(L[C.COBRANCA]); if (exc) { g.excecoes++; g.valorExc += L[C.VALOR]; } };
    const classe = new Map(), conta = new Map(), unidade = new Map(), t = { linhas: linhas.length, valor: 0, automaticas: 0, manuais: 0, valorAuto: 0, valorManual: 0, resolvidas: 0, valorResolvido: 0, considerado: 0, naoConsiderado: 0 };
    linhas.forEach((L, i) => {
      const e = emExc.has(i), v = L[C.VALOR], a = L[C.ORIGEM] === 'AUTOMATICO';
      t.valor += v; if (a) { t.automaticas++; t.valorAuto += v; } else { t.manuais++; t.valorManual += v; }
      if (!e) { t.resolvidas++; t.valorResolvido += v; soma(classe, L[C['CLASSIFICAÇÃO TD']], L, false); }
      if (L[C['CONSIDERA?']] === 'NÃO') t.naoConsiderado += v; else t.considerado += v;
      soma(conta, txt(L[C['CONTA CONTABIL']]), L, e); soma(unidade, txt(L[C.UNID_FISICA]) || '(sem unidade)', L, e);
    });
    const fim = (m) => [...m.values()].map((g) => ({ ...g, cobs: g.cobs.size, valor: r2(g.valor), valorExc: r2(g.valorExc) })).sort((a, b) => b.linhas - a.linhas);
    Object.keys(t).forEach((k) => { t[k] = r2(t[k]); });
    return { totais: t, classes: fim(classe), contas: fim(conta), unidades: fim(unidade) };
  }

  // ---------- resposta da pessoa em cada exceção ----------
  // aj = { nota, classe, conta, ciente, obs }. Diz o que ainda falta para o item ficar resolvido.
  function faltaNoItem(it, aj) {
    const a = aj || {}, f = [];
    if ((it.motivos.sem_nota || it.motivos.notas) && !txt(a.nota) && !txt(a.classe)) f.push('nota ou classificação');
    if (it.motivos.conta && !txt(a.conta)) f.push('conta contábil');
    if (it.motivos.aluno && !a.ciente) f.push('dados do aluno');
    return f;
  }
  // Linhas finais com as respostas aplicadas. Não altera o resultado do motor: devolve cópia das linhas mexidas.
  function aplicar(res, ajustes) {
    const out = res.linhas.slice();
    res.itens.forEach((it) => {
      const a = (ajustes || {})[it.id]; if (!a) return;
      const nota = txt(a.nota), cl = txt(a.classe), conta = txt(a.conta);
      if (!nota && !cl && !conta) return;
      it.idx.forEach((i) => {
        const L = out[i].slice(); out[i] = L;
        if (conta && it.motivos.conta && contaEmAberto(res, it, L)) { const t = conta === res.contaTransitoria; L[C['CONTA CONTABIL']] = conta; L[C['CONSIDERA?']] = t ? 'NÃO' : 'SIM'; if (L[C['OBSERVAÇÃO CTB']] === CONFERIR || t) L[C['OBSERVAÇÃO CTB']] = t ? 'NÃO É FATURAMENTO - BOLSA FIES' : 'RELATORIO'; if (t) { L[C['CONTÉM NF?']] = L[C['OBSERVAÇÃO FISCAL']] = 'NÃO CONSIDERA'; L[C['CLASSIFICAÇÃO TD']] = 'NÃO É FATURAMENTO - BOLSA FIES'; L[C.NF] = null; return; } }
        if (!it.motivos.sem_nota && !it.motivos.notas) return;
        if (L[C['CONSIDERA?']] === 'NÃO') return;
        // Cobrança fora da base do mês: a resposta da pessoa também define se ela é regular ou zerada.
        if (L[C['OBSERVAÇÃO GERAL']] === CONFERIR) L[C['OBSERVAÇÃO GERAL']] = !nota && /^COBRANÇA ESTORNADA/.test(cl) ? 'COBRANÇA ZERADA' : 'COBRANÇA REGULAR';
        if (nota) { L[C.NF] = /^\d+$/.test(nota) ? Number(nota) : nota; L[C['CONTÉM NF?']] = 'Sim'; L[C['OBSERVAÇÃO FISCAL']] = L[C['CLASSIFICAÇÃO TD']] = 'NF IDENTIFICADA'; }
        else if (cl) { L[C.NF] = null; L[C['CONTÉM NF?']] = 'Não'; L[C['OBSERVAÇÃO FISCAL']] = L[C['CLASSIFICAÇÃO TD']] = cl; }
      });
    });
    return out;
  }
  // A conta informada vale só para as linhas sem conta ou com a conta sugerida para conferir.
  const contaEmAberto = (res, it, L) => { const c = L[C['CONTA CONTABIL']]; return c === CONFERIR || (it.sugestoes.conta && c === it.sugestoes.conta); };

  FAT.consolidada = { LAYOUT, PARCIAIS, DATAS, C, CONFERIR, MOTIVOS, PONTOS, classesSemNota, CAMPOS_REGRA, REQ_MANUAL, reconhecer, deAoa, lerPlanilha, competenciaDaBase, anoMes, montarContas, regras, run, faltaNoItem, aplicar };
})(typeof window !== 'undefined' ? window : globalThis);
