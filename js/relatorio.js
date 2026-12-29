/* Relatório final (HTML autocontido) gerado quando a conferência é concluída. Abre em qualquer navegador e imprime em PDF.
   Ordem de leitura: resultado em uma frase, números, o que fazer, onde está e, no fim, o detalhe recolhido.
   A marca data-rel="2" no <html> diz ao portal que o relatório guardado já está neste formato. */
(function (root) {
  const FAT = (root.FAT = root.FAT || {});

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fN2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fInt = new Intl.NumberFormat('pt-BR');
  const brl = (n) => fBRL.format(n || 0);
  const n2 = (n) => fN2.format(n || 0);
  const int = (n) => fInt.format(n || 0);
  // Nunca arredonda para 100% quando ainda falta algo.
  const pct = (a, b) => { if (!b) return '-'; const t = ((a / b) * 100).toFixed(1); return (t === '100.0' && a < b ? '99.9' : t === '0.0' && a > 0 ? '0.1' : t).replace('.', ',') + '%'; };
  const inv = (n) => (n ? -n : 0); // o razão traz receita negativa; na leitura ela aparece positiva
  const pl = (n, um, muitos) => `${int(n)} ${n === 1 ? um : muitos}`;
  const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso || '');
  const compBR = (c) => (c ? c.slice(5, 7) + '/' + c.slice(0, 4) : '');
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const compExt = (c) => (c && MESES[+c.slice(5, 7) - 1] ? `${MESES[+c.slice(5, 7) - 1]} de ${c.slice(0, 4)}` : compBR(c));

  const CSS = `
  :root{--navy:#01314f;--navy-dd:#00162e;--navy-l:#e6eef4;--accent:#d28027;--ink:#0f172a;--ink-2:#2d3748;--muted:#56616f;--line:#e1e6ed;--ok:#16653e;--ok-l:#e4f1e9;--warn:#875200;--warn-l:#fdf1dc;--bad:#a3211a;--bad-l:#fbe9e7;--mono:"IBM Plex Mono","Cascadia Mono",Consolas,monospace}
  *{box-sizing:border-box}
  html{scroll-behavior:smooth}
  body{margin:0;background:#f1f3f6;color:var(--ink);font:14px/1.5 Inter,"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif}
  .wrap{max-width:1480px;margin:0 auto;padding:20px 24px 48px}
  .emb body{background:transparent}.emb .wrap{max-width:none;padding:0 0 4px}.emb footer{display:none}
  .largo td:first-child{white-space:nowrap}
  .capa{background:var(--navy-dd);color:#fff;border-radius:20px;padding:24px 28px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px 24px;align-items:center}
  .capa img{height:44px;background:#fff;border-radius:10px;padding:6px 10px;display:block}
  .capa small{display:block;color:#a9bacb;font-size:12.5px}
  .capa h1{font-size:26px;line-height:1.2;margin:2px 0;font-weight:700;letter-spacing:-.01em}
  .capa .per{font-size:15px;color:#f0b577;font-weight:600}
  .selo{text-align:right;font-size:13px;line-height:1.45}
  .selo b{display:block;font-size:14px}
  .print{margin-top:8px;background:var(--accent);color:#231303;border:0;border-radius:10px;padding:9px 16px;font:inherit;font-weight:700;cursor:pointer}
  .frase{display:flex;gap:16px;align-items:flex-start;background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px 24px;margin:16px 0}
  .frase .ic{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:20px;font-weight:700;background:var(--ok-l);color:var(--ok)}
  .frase.at .ic{background:var(--warn-l);color:var(--warn)}
  .frase p{margin:0;font-size:19px;line-height:1.4;font-weight:600;color:var(--navy-dd);text-wrap:pretty}
  .frase p+p{font-size:14.5px;font-weight:400;color:var(--ink-2);margin-top:6px}
  .frase .ob{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
  .tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:16px}
  .tile{border-radius:16px;padding:16px 20px;color:#fff;background:var(--navy);min-width:0;container-type:inline-size}
  .tile.t1{background:var(--accent);color:#231303}.tile.t2{background:var(--navy-dd)}.tile.t4{background:#235a80}
  .tile .l{font-size:13px;font-weight:600}
  .tile .v{font:600 28px/1.25 var(--mono);font-size:min(28px,calc(100cqi / (var(--n,8) * .61)));letter-spacing:-.02em;white-space:nowrap}
  .tile .s{font-size:12.5px}
  .g{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px;margin-bottom:16px}
  .g>*{grid-column:span 12;margin:0!important}.g>.c8{grid-column:span 8}.g>.c7{grid-column:span 7}.g>.c6{grid-column:span 6}.g>.c5{grid-column:span 5}.g>.c4{grid-column:span 4}
  .card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px 22px;margin-bottom:16px;min-width:0}
  h2{font-size:16px;margin:0 0 4px;color:var(--navy-dd);font-weight:700}
  h3{font-size:14px;margin:18px 0 8px;color:var(--navy-dd)}
  .dica{color:var(--muted);font-size:13px;margin:0 0 14px}
  .badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
  .badge.ok{background:var(--ok-l);color:var(--ok)}.badge.bad{background:var(--bad-l);color:var(--bad)}.badge.warn{background:var(--warn-l);color:var(--warn)}.badge.nt{background:var(--navy-l);color:var(--navy)}
  .faixa{display:flex;gap:2px;height:26px;margin:4px 0 14px}
  .faixa i{display:block;min-width:4px;border-radius:4px}
  .leg{list-style:none;margin:0;padding:0;display:grid;gap:8px;font-size:13.5px}
  .leg li{display:flex;align-items:center;gap:9px}.leg i{width:11px;height:11px;border-radius:3px;flex:none}
  .leg b{margin-left:auto;font-family:var(--mono);font-weight:600}.leg em{font-style:normal;color:var(--muted);min-width:52px;text-align:right;font-size:12.5px}
  .leg.col{grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px 28px}
  .rosca{display:flex;align-items:center;gap:22px;flex-wrap:wrap}.rosca svg{width:150px;height:150px;flex:none}.rosca .leg{flex:1 1 170px}
  .rosca .rn{font:600 16px var(--mono);text-anchor:middle;fill:var(--ink)}.rosca .rt{font-size:9px;text-anchor:middle;fill:var(--muted)}
  .bars{display:grid;gap:9px}
  .bar{display:grid;grid-template-columns:minmax(110px,220px) minmax(0,1fr) auto;gap:12px;align-items:center;font-size:13px}
  .bar .trk{height:14px}.bar .fill{height:100%;min-width:3px;border-radius:0 4px 4px 0;background:#1f6fae}.bar .fill.am{background:var(--accent)}
  .bar .n{text-align:right;font-family:var(--mono);font-weight:600;white-space:nowrap}.bar .n small{font-weight:400;color:var(--muted);margin-left:8px}
  .bar.tt{border-top:1px solid var(--line);padding-top:9px;font-weight:700}.bar.tt .fill{background:var(--navy-dd)}
  .cols{display:flex;align-items:stretch;gap:2px;height:210px}
  .cols div{flex:1 1 0;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}
  .cols i{display:block;width:78%;max-width:26px;background:#1f6fae;border-radius:4px 4px 0 0;flex:none;max-height:calc(100% - 44px)}
  .cols span{font:600 11px var(--mono)}.cols small{width:100%;text-align:center;font-size:11px;color:var(--muted);border-top:1px solid #c3ccd8;padding-top:4px}
  .tw{overflow-x:auto}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
  th{color:var(--muted);font-size:12px;font-weight:600;white-space:nowrap;border-bottom-color:#c3ccd8}
  td.n,th.n{text-align:right;white-space:nowrap}td.n{font-family:var(--mono);font-size:12.5px}
  tr.tot td{font-weight:700;background:#f4f6f9}tr:last-child td{border-bottom:0}
  .neg{color:var(--bad);font-weight:700}.pos{color:var(--ok)}
  .mx td.c,.mx th.c{text-align:center;padding-left:4px;padding-right:4px}.mx td.okc{color:var(--ok)}.mx td.badc{background:var(--bad-l);color:var(--bad);font-weight:700}
  .muted{color:var(--muted)}.small{font-size:12.5px}
  .tl{list-style:none;margin:0;padding:0}.tl li{padding:9px 0;border-bottom:1px solid var(--line)}.tl li:first-child{padding-top:0}.tl li:last-child{border:0;padding-bottom:0}
  .dt-h{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:26px 0 12px}.dt-h h2{font-size:18px;margin:0}.dt-h p{margin:0;flex:1;color:var(--muted);font-size:13px}
  .lk{background:#fff;border:1px solid #c3ccd8;border-radius:10px;padding:7px 14px;font:inherit;font-size:13px;font-weight:600;color:var(--navy);cursor:pointer}
  details{background:#fff;border:1px solid var(--line);border-radius:14px;margin-bottom:10px}
  summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:12px;padding:14px 20px;font-weight:600;color:var(--navy-dd)}
  summary::-webkit-details-marker{display:none}summary::before{content:"";flex:none;width:8px;height:8px;border-right:2px solid var(--accent);border-bottom:2px solid var(--accent);transform:rotate(-45deg);transition:transform .15s}
  details[open]>summary::before{transform:rotate(45deg)}summary span{font-weight:400;color:var(--muted);font-size:13px}summary .badge{font-weight:600;color:var(--navy)}
  summary .r{margin-left:auto;text-align:right}
  details>.in{padding:2px 20px 18px}
  .busca{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px}.busca input{flex:0 1 340px;font:inherit;padding:8px 12px;border:1px solid #c3ccd8;border-radius:10px}
  :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
  footer{color:var(--muted);font-size:12px;text-align:center;margin-top:28px}
  @media (max-width:1000px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.g>.c8,.g>.c7,.g>.c6,.g>.c5,.g>.c4{grid-column:span 12}}
  @media (max-width:640px){.wrap{padding:12px 12px 32px}.capa{grid-template-columns:1fr;padding:18px;gap:12px}.capa img{justify-self:start}.capa h1{font-size:22px}.selo{text-align:left}.frase{padding:16px;gap:12px}.frase p{font-size:17px}.tiles{gap:10px}.tile{padding:12px 14px}.card{padding:16px}.bar{grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}.bar .trk{grid-column:1/-1;grid-row:2}summary{flex-wrap:wrap;padding:12px 14px}summary .r{margin-left:20px;text-align:left}details>.in{padding:2px 14px 14px}.cols span{font-size:9px}.cols small{font-size:9px}}
  @media print{@page{size:A4 landscape;margin:10mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:#fff;font-size:11.5px}.wrap{max-width:none;padding:0}.print,.lk,.busca{display:none!important}.card,.tile,.frase,.capa,tr{break-inside:avoid}h2,h3,summary{break-after:avoid}thead{display:table-header-group}details{border:0;border-top:2px solid var(--navy-dd);border-radius:0}summary::before{display:none}summary{padding:10px 0}details>.in{padding:0 0 10px}.tw{overflow:visible}table{font-size:10px}td.n{font-size:9.5px}th,td{padding:4px 6px}.largo table{font-size:7px}.largo td.n{font-size:6.8px}.largo th{font-size:6.6px;white-space:normal}.largo th,.largo td{padding:3px 2px}.tile .v{font-size:min(22px,calc(100cqi / (var(--n,8) * .61)))}}
  `;

  // Abre tudo na hora de imprimir (e volta como estava), abre e fecha todos os detalhes e filtra as tabelas com busca.
  const SCRIPT = `(function(){var D=function(){return [].slice.call(document.querySelectorAll('details'))},g=null;
window.addEventListener('beforeprint',function(){if(g)return;g=D().map(function(d){return d.open});D().forEach(function(d){d.open=true})});
window.addEventListener('afterprint',function(){if(!g)return;D().forEach(function(d,i){d.open=g[i]});g=null});
document.addEventListener('click',function(e){var b=e.target.closest('[data-tudo]');if(b){var a=D().some(function(d){return !d.open});D().forEach(function(d){d.open=a});b.textContent=a?'Fechar todos':'Abrir todos'}if(e.target.closest('.print'))window.print()});
document.addEventListener('input',function(e){var c=e.target.closest('.busca');if(!c)return;var q=e.target.value.toLowerCase(),n=0;[].forEach.call(c.parentNode.querySelectorAll('tbody tr'),function(t){var v=t.textContent.toLowerCase().indexOf(q)>=0;t.hidden=!v;if(v)n++});c.querySelector('span').textContent=n.toLocaleString('pt-BR')+' na lista'});
})();`;

  // ---------------------------------------------------------------- peças
  function pagina({ titulo, frente, assunto, ctx, frase, corpo }) {
    const f = ctx.fluxo || {}, fim = f.conclusao || f.aprovacao, antiga = !f.conclusao && f.aprovacao;
    return `<!doctype html><html lang="pt-BR" data-rel="2"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(titulo)} · ${esc(assunto ? assunto + ' · ' : '')}${esc(compBR(ctx.competencia))}</title><style>${CSS}</style></head><body><div class="wrap">
<header class="capa">${FAT.LOGO ? `<img src="${FAT.LOGO}" alt="Master Project">` : '<b>Master Project</b>'}<div><small>Clariens · Contabilidade e Controladoria · ${esc(frente)}</small><h1>${esc(titulo)}</h1><div class="per">${assunto ? esc(assunto) + ' · ' : ''}${esc(compExt(ctx.competencia))}</div></div>
<div class="selo">${fim ? `<small>${antiga ? 'Aprovada por' : 'Concluída por'}</small><b>${esc(fim.por)}</b><small>${esc(fim.em)}</small>` : '<b>Em conferência</b><small>ainda não concluída</small>'}<button type="button" class="print">Imprimir ou salvar PDF</button></div></header>
<main>${frase}${corpo}</main><footer>Gerado pelo Portal FAT · Master Project para Clariens</footer></div><script>${SCRIPT}</script></body></html>`;
  }
  function fraseHTML(ok, principal, apoio, fluxo) {
    const f = fluxo || {}, obs = (f.conclusao || {}).obs || (f.aprovacao || {}).parecer;
    return `<section class="frase ${ok ? '' : 'at'}"><span class="ic" aria-hidden="true">${ok ? '✓' : '!'}</span><div><p>${principal}</p>${apoio ? `<p>${apoio}</p>` : ''}${obs ? `<p class="ob"><b>Observação de quem concluiu:</b> ${esc(obs)}</p>` : ''}</div></section>`;
  }
  const tile = (cls, l, v, s) => `<div class="tile ${cls}"><div class="l">${esc(l)}</div><div class="v" style="--n:${String(v).length}">${v}</div><div class="s">${s}</div></div>`;
  const card = (cls, titulo, dica, corpo) => `<section class="card ${cls}"><h2>${esc(titulo)}</h2><p class="dica">${dica}</p>${corpo}</section>`;
  const det = (titulo, qtd, apoio, corpo, dir = '') => `<details><summary>${esc(titulo)}${qtd == null ? '' : ` <span class="badge nt">${int(qtd)}</span>`} <span>${apoio}</span>${dir ? `<span class="r">${dir}</span>` : ''}</summary><div class="in">${corpo}</div></details>`;
  const tabela = (cab, linhas, cls = '') => `<div class="tw ${cls}"><table><thead><tr>${cab.map((c) => (c.startsWith('#') ? `<th class="n">${esc(c.slice(1))}</th>` : `<th>${esc(c)}</th>`)).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table></div>`;
  const legenda = (partes, total, cls = '') => `<ul class="leg ${cls}">${partes.map(([n, q, cor]) => `<li><i style="background:${cor}"></i><span>${esc(n)}</span><b>${int(q)}</b><em>${pct(q, total)}</em></li>`).join('')}</ul>`;
  function rosca(partes, total, centro, rot) {
    const C = 2 * Math.PI * 46, vis = partes.filter((x) => x[1]), folga = vis.length > 1 ? 2.5 : 0; let ini = 0;
    const arcos = vis.map(([n, q, cor]) => { const t = (q / total) * C, a = `<circle cx="60" cy="60" r="46" fill="none" stroke="${cor}" stroke-width="15" stroke-dasharray="${Math.max(t - folga, 1).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-ini).toFixed(2)}"><title>${esc(n)}: ${int(q)}</title></circle>`; ini += t; return a; }).join('');
    return `<div class="rosca"><svg viewBox="0 0 120 120" role="img" aria-label="${esc(centro)} ${esc(rot)}"><g transform="rotate(-90 60 60)">${arcos}</g><text x="60" y="61" class="rn">${esc(centro)}</text><text x="60" y="75" class="rt">${esc(rot)}</text></svg>${legenda(partes, total)}</div>`;
  }
  // itens: { l rótulo, v valor da barra, t texto, s texto menor, cls, tot }
  function barras(itens) {
    const max = Math.max(1e-9, ...itens.map((i) => Math.abs(i.v)));
    return `<div class="bars">${itens.map((i) => `<div class="bar ${i.tot ? 'tt' : ''}"><span>${esc(i.l)}</span><div class="trk">${i.v ? `<div class="fill ${i.cls || ''}" style="width:${((Math.abs(i.v) / max) * 100).toFixed(1)}%"></div>` : ''}</div><span class="n">${i.t}${i.s ? `<small>${i.s}</small>` : ''}</span></div>`).join('')}</div>`;
  }
  const cabDetalhe = '<div class="dt-h"><h2>Detalhes</h2><p>Clique para abrir. Na impressão, todos saem abertos.</p><button type="button" class="lk" data-tudo>Abrir todos</button></div>';
  function detTramite(fluxo) {
    const t = (fluxo && fluxo.tramite) || [], env = fluxo && fluxo.envio;
    return t.length ? det('Trâmite', t.length, 'quem fez o quê e quando', `<ul class="tl">${t.map((x) => `<li><b>${esc(x.acao)}</b> por ${esc(x.por)} em ${esc(x.em)}${x.obs ? `<br><span class="muted">${esc(x.obs)}</span>` : ''}</li>`).join('')}</ul>${env && env.por && fluxo.aprovacao ? `<p class="small muted">Enviada para aprovação por ${esc(env.por)}.</p>` : ''}`) : '';
  }

  // Aval item a item: só existe nas conferências de antes da versão 2.2.
  const temAval = (ctx) => Object.values(ctx.aval || {}).some((a) => a && a.ok);
  const avalCab = (ctx) => (temAval(ctx) ? ['Aval', 'Obs. da aprovadora'] : []);
  const avalTd = (ctx, key) => { if (!temAval(ctx)) return ''; const a = (ctx.aval || {})[key] || {}; return `<td>${a.ok === 'sim' ? '<span class="badge ok">De acordo</span>' : a.ok === 'nao' ? '<span class="badge bad">Não de acordo</span>' : '-'}</td><td>${esc(a.obs || '')}</td>`; };
  function detAval(ctx) {
    const itens = ctx.avalItens || [];
    if (!itens.length || !temAval(ctx)) return '';
    let sim = 0, nao = 0; const obs = [];
    itens.forEach((i) => { const a = (ctx.aval || {})[i.key] || {}; if (a.ok === 'sim') sim++; if (a.ok === 'nao') nao++; if (a.obs) obs.push(`<li><b>${esc(i.label)}</b> · ${a.ok === 'nao' ? 'não de acordo' : 'de acordo'} · ${esc(a.obs)}</li>`); });
    return det('Aval da aprovadora', sim + nao, `${int(sim)} de acordo · ${int(nao)} não de acordo`, obs.length ? `<ul class="tl">${obs.join('')}</ul>` : '<p class="muted">Sem observações nos itens.</p>');
  }

  // ---------------------------------------------------------------- Frente 1
  const DEC = [
    ['Reprocessar', '#1f6fae', 'Reprocessar só os dias e unidades da lista abaixo.'],
    ['Justificar', '#d28027', 'Nada a fazer. A justificativa está nos detalhes.'],
    ['Criar regra', '#7a5ea8', 'Criar a regra para o tipo de operação.'],
    ['Abrir chamado', '#0b9484', 'Acompanhar o chamado até a correção.'],
    ['Sem decisão', '#b3bfcd', 'Decidir e registrar o motivo.'],
  ];
  function conferencia(res, ctx) {
    const k = res.kpis, S = FAT.conferencia.STATUS, fil = (ctx.config && ctx.config.filiais) || {};
    const nomeF = (f) => (fil[f] ? `${f} · ${fil[f]}` : f);
    const dec = ctx.decisoes || {}, decDe = (p) => (dec[p.idOp] || {}).decisao || 'Sem decisão';
    const rot = res.rotina === 'Baixa' ? 'Baixas' : 'Faturamento', P = res.pendencias, np = P.length;
    const grupo = (chave) => { const m = new Map(); P.forEach((p) => { const c = chave(p), g = m.get(c) || { n: 0, v: 0 }; g.n++; g.v += p.valor || 0; m.set(c, g); }); return m; };

    const porDec = grupo(decDe), sem = (porDec.get('Sem decisão') || { n: 0 }).n, resolvidas = k.contabilizado + k.justificado;
    const frase = np
      ? fraseHTML(false, `${pct(resolvidas, k.total)} das ${int(k.total)} operações estão certas. ${np === 1 ? 'Ficou 1 pendente' : `Ficaram ${int(np)} pendentes`}, no valor de ${brl(k.valorPendente)}.`, sem ? `${sem === np ? 'Nenhuma tem decisão registrada ainda' : `${pl(np - sem, 'tem', 'têm')} decisão registrada e ${pl(sem, 'ainda não tem', 'ainda não têm')}`}.` : 'Todas as pendentes têm decisão registrada.', ctx.fluxo)
      : fraseHTML(true, `Todas as ${int(k.total)} operações estão certas.`, 'Cada uma está contabilizada no razão ou justificada por regra. Nada a reprocessar.', ctx.fluxo);

    let c = `<div class="tiles">
      ${tile('t1', 'Pendentes', int(k.pendentes), brl(k.valorPendente))}
      ${tile('t2', 'Operações no escopo', int(k.total), brl(k.valorTotal))}
      ${tile('t3', 'Contabilizadas no razão', int(k.contabilizado), pct(k.contabilizado, k.total) + ' do total')}
      ${tile('t4', 'Justificadas por regra', int(k.justificado), brl(k.valor_justificado))}</div>`;

    const sit = [['Contabilizadas', k.contabilizado, '#1f8a55'], ['Justificadas por regra', k.justificado, '#1f6fae'], ['Integraram, fora do razão', k.nao_contabilizado, '#d28027'], ['Não integraram', k.nao_integrado, '#a3211a'], ['Erro na integração', k.erro, '#5b3a8c']].filter((x) => x[1]);
    c += card('', 'Situação das operações', 'Cada operação do Lyceum, comparada com a integração e com o razão do Protheus.', `<div class="faixa" aria-hidden="true">${sit.map(([n, q, cor]) => `<i style="flex:${q} 1 0;background:${cor}" title="${esc(n)}: ${int(q)}"></i>`).join('')}</div>${legenda(sit, k.total, 'col')}`);

    if (np) {
      const linhasDec = DEC.filter(([n]) => porDec.has(n)).map(([n, cor, faz]) => { const g = porDec.get(n); return `<tr><td><i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${cor};margin-right:8px"></i><b>${esc(n)}</b></td><td class="n">${int(g.n)}</td><td class="n">${brl(g.v)}</td><td>${esc(faz)}</td></tr>`; });
      c += `<div class="g">${card('c8', 'O que fazer com as pendentes', 'A decisão de cada operação e o próximo passo.', tabela(['Decisão', '#Operações', '#Valor', 'Próximo passo'], linhasDec))}
        ${card('c4', 'Decisões', 'Quanto já foi decidido.', rosca(DEC.map(([n, cor]) => [n, (porDec.get(n) || { n: 0 }).n, cor]).filter((x) => x[1]), np, pct(np - sem, np), 'decididas'))}</div>`;

      const un = [...grupo((p) => p.filial).entries()].sort((a, b) => b[1].n - a[1].n), dias = new Map(res.matriz.dias.map((d) => [d, 0]));
      P.forEach((p) => dias.set(p.dia, (dias.get(p.dia) || 0) + 1));
      const ld = [...dias.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), mx = Math.max(...ld.map((x) => x[1])), poucos = ld.length <= 16;
      c += `<div class="g">${card('c6', 'Pendentes por unidade', 'Quantidade e valor.', barras(un.map(([f, g]) => ({ l: nomeF(f), v: g.n, t: int(g.n), s: brl(g.v) }))))}
        ${card('c6', 'Pendentes por dia', 'Pelo dia da operação.', `<div class="cols">${ld.map(([d, n]) => `<div title="${esc(dataBR(d))}: ${int(n)}"><span>${n && (poucos || n === mx) ? int(n) : ''}</span><i style="height:${n ? Math.max(3, (n / mx) * 100).toFixed(1) : 0}%"></i><small>${esc(String(d || '?').slice(8, 10) || '?')}</small></div>`).join('')}</div>`)}</div>`;
    }

    const rp = res.reprocessar, linhasRp = rp.map((x) => `<tr><td>${esc(nomeF(x.filial))}</td><td>${esc(dataBR(x.dia))}</td><td class="n">${int(x.qtd)}</td><td class="n">${brl(x.valor)}</td><td>${esc(x.motivos)}</td></tr>`), cabRp = ['Unidade', 'Dia', '#Pendentes', '#Valor', 'Motivos'];
    const txRp = 'Reprocessar só esses dias e unidades, nunca o período inteiro.';
    if (rp.length && rp.length <= 12) c += card('', 'Dias e unidades com pendência', txRp, tabela(cabRp, linhasRp));

    c += cabDetalhe;
    if (rp.length > 12) c += det('Dias e unidades com pendência', rp.length, 'a lista para reprocessar', `<p class="dica">${txRp}</p>` + tabela(cabRp, linhasRp));
    if (np) c += det('Pendentes, uma a uma', np, 'com a decisão e a observação de cada', `<div class="busca"><input type="search" placeholder="Buscar por operação, tipo, unidade ou decisão" aria-label="Buscar nas pendentes"><span class="small muted">${int(np)} na lista</span></div>` + tabela(['Situação', 'Unidade', 'Dia', 'ID operação', 'Tipo', '#Valor', 'Decisão', 'Observação', ...avalCab(ctx)], P.map((p) => { const d = dec[p.idOp] || {}; return `<tr><td>${esc(S[p.status])}</td><td>${esc(nomeF(p.filial))}</td><td>${esc(dataBR(p.dia))}</td><td>${esc(p.idOp)}</td><td>${esc(p.tipoOp)} · ${esc(p.nomeTipoOp)}</td><td class="n">${brl(p.valor)}</td><td>${d.decisao ? `<b>${esc(d.decisao)}</b>` : '<span class="muted">Sem decisão</span>'}</td><td>${esc(d.obs || '')}</td>${avalTd(ctx, 'p:' + p.idOp)}</tr>`; })));
    if (res.porTipo.length) c += det('Pendentes por tipo de operação', res.porTipo.length, 'onde o problema se repete', tabela(['Situação', 'Tipo', '#Operações', '#Valor'], res.porTipo.map((g) => `<tr><td>${esc(S[g.status])}</td><td>${esc(g.tipoOp)} · ${esc(g.nome)}</td><td class="n">${int(g.qtd)}</td><td class="n">${brl(g.valor)}</td></tr>`)));
    const m = res.matriz;
    c += det('Unidade x dia', null, 'o mês inteiro em um quadro', `<p class="dica">O número é a quantidade de pendentes no dia. "ok" quer dizer tudo contabilizado ou justificado.</p><div class="tw"><table class="mx"><thead><tr><th>Unidade</th>${m.dias.map((d) => `<th class="c">${esc(d.slice(8, 10))}</th>`).join('')}</tr></thead><tbody>${m.filiais.map((f) => `<tr><td>${esc(nomeF(f))}</td>${m.dias.map((d) => { const x = m.cells[f + '|' + d]; return x ? (x.pend ? `<td class="c badc">${x.pend}</td>` : '<td class="c okc">ok</td>') : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table></div>`);
    const just = new Map();
    res.justificados.forEach((j) => { const g = just.get(j.tipoOp) || { tipo: j.tipoOp, nome: j.nomeTipoOp, analise: j.regraAnalise, qtd: 0, valor: 0 }; g.qtd++; g.valor += j.valor; just.set(j.tipoOp, g); });
    if (just.size) c += det('Justificadas por regra', k.justificado, 'o que o portal resolveu sozinho', tabela(['Tipo', 'Operação', '#Operações', '#Valor', 'Regra aplicada', ...avalCab(ctx)], [...just.values()].sort((a, b) => b.qtd - a.qtd).map((g) => `<tr><td>${esc(g.tipo)}</td><td>${esc(g.nome)}</td><td class="n">${int(g.qtd)}</td><td class="n">${brl(g.valor)}</td><td>${esc(g.analise)}</td>${avalTd(ctx, 'j:' + g.tipo)}</tr>`)));
    if (res.semRegra.length) c += det('Tipos de operação sem regra', res.semRegra.length, 'cairiam na conta lixo e não sobem para o Protheus', tabela(['Tipo', 'Nome', '#Operações', '#Valor'], res.semRegra.map((x) => `<tr><td>${esc(x.tipoOp)}</td><td>${esc(x.nome)}</td><td class="n">${int(x.qtd)}</td><td class="n">${brl(x.valor)}</td></tr>`)));
    if (k.semOrigem) c += det('No Protheus sem origem no Lyceum', k.semOrigem, 'informativo, a lista completa está no Excel', '<p class="muted">Lançamentos integrados no Protheus que não aparecem na movimentação do Lyceum. Não contam como pendentes.</p>');
    c += detAval(ctx) + detTramite(ctx.fluxo);
    return pagina({ titulo: 'Conferência da Integração', frente: 'Frente 1', assunto: rot, ctx, frase, corpo: c });
  }

  // ---------------------------------------------------------------- Frente 2
  function resumo(res, ctx) {
    const T = FAT.resumo.T, tg = res.totalGeral, tp = res.topicos, TA = FAT.resumo.TIPOS_ALUNO;
    const comDif = (u) => Math.abs(u.check.difFaturamento) > 0.05 || u.check.difAlunos !== 0;
    const difs = res.unidades.filter(comDif), soma = (o) => tp.reduce((a, t) => a + (o[t] || 0), 0);
    const fat = inv(tg[T.FAT]), liq = inv(soma(tg)), ex = res.excecoes, sp = FAT.resumo.separarSemAluno(ex.semAluno), nu = res.unidades.length;
    const frase = fraseHTML(!difs.length, `Faturamento de ${brl(fat)} em ${pl(tg.qtd, 'aluno', 'alunos')}, com ticket médio de ${brl(inv(tg.ticket))}.`,
      (difs.length ? `<b>${pl(difs.length, 'unidade tem', 'unidades têm')} diferença no check:</b> ${difs.map((u) => esc(u.unidade)).join(', ')}.` : `O check fechou nas ${int(nu)} unidades: o resumo bate com o razão e com o BI.`) + (sp.pendentes.length ? ` ${sp.pendentes.length === 1 ? 'Há 1 lançamento sem aluno' : `Há ${int(sp.pendentes.length)} lançamentos sem aluno`} para analisar.` : ''), ctx.fluxo);

    let c = `<div class="tiles">
      ${tile('t1', 'Faturamento por semestre', brl(fat), pl(nu, 'unidade', 'unidades'))}
      ${tile('t2', 'Receita líquida', brl(liq), fat ? pct(liq, fat) + ' do faturamento' : 'depois das deduções')}
      ${tile('t3', 'Alunos no BI', int(tg.qtd), 'pagante, ProUni e FIES')}
      ${tile('t4', 'Ticket médio', brl(inv(tg.ticket)), 'líquido de ' + brl(inv(tg.ticketLiquido)))}</div>`;

    const passos = tp.map((t) => ({ l: t, v: inv(tg[t]), t: n2(inv(tg[t])), cls: inv(tg[t]) < 0 ? 'am' : '' })).filter((x) => Math.abs(x.v) > 0.005);
    const al = TA.map((t, i) => [{ PAGANTE: 'Pagante', PROUNI: 'ProUni', FIES: 'FIES' }[t] || t, res.unidades.reduce((a, u) => a + (u.totalBloco[t] ? u.totalBloco[t].qtd : 0), 0), ['#1f6fae', '#d28027', '#7a5ea8'][i]]), tAl = al.reduce((a, x) => a + x[1], 0);
    c += `<div class="g">${card('c8', 'Do faturamento à receita líquida', 'Em azul o que soma, em laranja o que desconta. Valores em reais.', barras([...passos, { l: 'Receita líquida', v: liq, t: n2(liq), tot: true }]))}
      ${card('c4', 'Alunos por tipo', 'Todas as unidades.', tAl ? rosca(al, tAl, int(tAl), 'alunos') : '<p class="muted">Nenhum aluno na base.</p>')}</div>`;

    const maxU = Math.max(1e-9, ...res.consolidado.map((u) => Math.abs(u[T.FAT] || 0)));
    c += card('', 'Resultado por unidade', 'O detalhe de cada uma, por semestre e tipo de aluno, está mais abaixo.', tabela(['Unidade', '', '#Faturamento', '#Receita líquida', '#Alunos', '#Ticket médio', '#Ticket líquido', 'Check', ...avalCab(ctx)],
      res.consolidado.map((u) => { const x = res.unidades.find((y) => y.unidade === u.unidade); return `<tr><td><b>${esc(u.unidade)}</b></td><td style="width:22%;min-width:90px"><div style="height:12px;margin-top:4px;border-radius:0 4px 4px 0;background:#1f6fae;width:${((Math.abs(u[T.FAT] || 0) / maxU) * 100).toFixed(1)}%"></div></td><td class="n">${n2(inv(u[T.FAT]))}</td><td class="n">${n2(inv(soma(u)))}</td><td class="n">${int(u.qtd)}</td><td class="n">${n2(inv(u.ticket))}</td><td class="n">${n2(inv(u.ticketLiquido))}</td><td>${x && comDif(x) ? '<span class="badge bad">Com diferença</span>' : '<span class="badge ok">Fechado</span>'}</td>${avalTd(ctx, 'u:' + u.unidade)}</tr>`; })
        .concat(`<tr class="tot"><td>Total</td><td></td><td class="n">${n2(fat)}</td><td class="n">${n2(liq)}</td><td class="n">${int(tg.qtd)}</td><td class="n">${n2(inv(tg.ticket))}</td><td class="n">${n2(inv(tg.ticketLiquido))}</td><td></td>${temAval(ctx) ? '<td></td><td></td>' : ''}</tr>`)));

    const at = (n, txt, apoio) => `<li><span class="badge ${n ? 'warn' : 'ok'}">${int(n)}</span> <b>${txt}</b><br><span class="muted small">${apoio}</span></li>`;
    c += `<div class="g">${card('c6', 'Pontos de atenção', 'O que vale olhar antes de usar os números.', `<ul class="tl">
        ${at(sp.pendentes.length, 'lançamentos sem aluno para analisar', sp.pendentes.length ? `Somam ${brl(inv(sp.valorPendentes))} e não entram em nenhum semestre.` : 'Nenhum ficou sem explicação.')}
        ${at(ex.foraUnidade.length, 'lançamentos fora das unidades do resumo', 'Filial ou centro de custo que não está no resumo.')}
        ${at(ex.contasSemTopico.length, 'contas de receita sem tópico', ex.contasSemTopico.length ? 'Não entram no resumo: ' + ex.contasSemTopico.slice(0, 8).map((x) => esc(x.conta)).join(', ') + (ex.contasSemTopico.length > 8 ? '...' : '') + '.' : 'Todas as contas de receita estão mapeadas.')}</ul>`)}
      ${card('c6', 'Já explicado pelo portal', 'Não precisa de análise.', `<ul class="tl">
        <li><span class="badge nt">${int(sp.qtdVestibular)}</span> <b>lançamentos de taxa de matrícula e vestibular</b><br><span class="muted small">Somam ${brl(inv(sp.valorVestibular))}. São de candidatos, que não têm aluno no BI.</span></li>
        <li><span class="badge nt">${int(sp.qtdZerados)}</span> <b>lançamentos que zeram no mesmo RA</b><br><span class="muted small">De ${pl(sp.zerados.length, 'aluno', 'alunos')}. O lançamento e o estorno se anulam.</span></li>
        <li><span class="badge nt">${int((res.realocacoes || []).length + (res.ajustesAplicados || []).length)}</span> <b>regras de semestre aplicadas</b><br><span class="muted small">Semestre sem aluno passado para o próximo e ajustes manuais.</span></li></ul>`)}</div>`;

    c += cabDetalhe;
    res.unidades.forEach((u) => {
      const rs = u.resumoSemestre, tl = (nome, b, cls) => `<tr class="${cls}"><td>${esc(nome)}</td><td class="n">${int(b.qtd)}</td><td class="n">${n2(b.ticket)}</td>${tp.map((x) => `<td class="n">${n2(b.valores[x])}</td>`).join('')}<td class="n">${n2(b.ticketLiquido)}</td></tr>`;
      const linhas = [];
      TA.forEach((t) => { u.blocos[t].filter((l) => l.qtd || tp.some((x) => Math.abs(l.valores[x]) > 0.005)).forEach((l) => linhas.push(tl(`${t} · ${l.serie}º`, l, ''))); linhas.push(tl('Total ' + t, u.totalBloco[t], 'tot')); });
      linhas.push(tl('Total da unidade', u.total, 'tot'));
      c += det(u.unidade, null, `${esc(u.razaoSocial)} · filial ${esc(u.filial)}`, `<p class="dica">ISS ${n2(u.iss * 100)}% · PDD ${n2(u.pdd * 100)}%</p><h3>Por semestre</h3>${tabela(['Semestre', '#Alunos', '#Ticket bruto', '#Receita bruta', '#Ticket líquido', '#Receita líquida'], rs.linhas.map((l) => `<tr><td>${esc(l.serie)}º</td><td class="n">${int(l.qtd)}</td><td class="n">${n2(l.ticketBruto)}</td><td class="n">${n2(l.receitaBruta)}</td><td class="n">${n2(l.ticketLiquido)}</td><td class="n">${n2(l.receitaLiquida)}</td></tr>`).concat(`<tr class="tot"><td>Total</td><td class="n">${int(rs.total.qtd)}</td><td class="n">${n2(rs.total.ticketBruto)}</td><td class="n">${n2(rs.total.receitaBruta)}</td><td class="n">${n2(rs.total.ticketLiquido)}</td><td class="n">${n2(rs.total.receitaLiquida)}</td></tr>`))}
        <h3>Tópicos por tipo de aluno e semestre</h3><p class="dica">Com o sinal do razão: receita negativa, deduções positivas.</p>${tabela(['Tipo · semestre', '#Alunos', '#Ticket médio', ...tp.map((t) => '#' + t), '#Ticket líquido'], linhas, 'largo')}`, `${brl(inv(u.total.valores[T.FAT]))} · ${pl(u.total.qtd, 'aluno', 'alunos')}`);
    });
    c += det('Consolidado com todos os tópicos', null, 'unidades nas linhas, tópicos nas colunas', `<p class="dica">Com o sinal do razão: receita negativa, deduções positivas.</p>` + tabela(['Unidade', '#Alunos', '#Ticket médio', '#Ticket líquido', ...tp.map((t) => '#' + t)], [...res.consolidado, tg].map((u, i, a) => `<tr class="${i === a.length - 1 ? 'tot' : ''}"><td>${esc(u.unidade)}</td><td class="n">${int(u.qtd)}</td><td class="n">${n2(u.ticket)}</td><td class="n">${n2(u.ticketLiquido)}</td>${tp.map((t) => `<td class="n">${n2(u[t])}</td>`).join('')}</tr>`), 'largo'));
    c += det('Check com o razão e com o BI', nu, difs.length ? `${int(difs.length)} com diferença` : 'todas fechadas', tabela(['Unidade', '#Faturamento no resumo', '#Faturamento no razão', '#Diferença', '#Alunos no resumo', '#Alunos no BI', '#Diferença'], res.unidades.map((u) => { const x = u.check; return `<tr><td>${esc(u.unidade)}</td><td class="n">${n2(x.faturamentoResumo)}</td><td class="n">${n2(x.faturamentoRazao)}</td><td class="n ${Math.abs(x.difFaturamento) > 0.05 ? 'neg' : 'pos'}">${n2(x.difFaturamento)}</td><td class="n">${int(x.alunosResumo)}</td><td class="n">${int(x.alunosBI)}</td><td class="n ${x.difAlunos ? 'neg' : 'pos'}">${int(x.difAlunos)}</td></tr>`; })));
    const re = res.realocacoes || [], aj = res.ajustesAplicados || [];
    if (re.length) c += det('Semestre sem aluno, passado para o próximo', re.length, 'regra automática', tabela(['Unidade', 'Tipo', 'De', 'Para', '#Faturamento', '#Total'], re.map((x) => `<tr><td>${esc(x.unidade)}</td><td>${esc(x.tipo)}</td><td>${esc(x.de)}º</td><td>${esc(x.para)}º</td><td class="n">${n2(x.faturamento)}</td><td class="n">${n2(x.valor)}</td></tr>`)));
    if (aj.length) c += det('Ajustes manuais', aj.length, 'cadastrados em Regras e parâmetros', tabela(['Unidade', 'RA', 'Tópico', 'De', 'Para', '#Valor', 'Motivo'], aj.map((x) => `<tr><td>${esc(x.unidade)}</td><td>${esc(x.ra)}</td><td>${esc(x.topico)}</td><td>${esc(x.deTipo)} ${esc(x.deSerie)}º</td><td>${esc(x.paraTipo)} ${esc(x.paraSerie)}º</td><td class="n">${n2(x.movimento)}</td><td>${esc(x.motivo)}</td></tr>`)));
    if (ex.contasSemTopico.length) c += det('Contas de receita sem tópico', ex.contasSemTopico.length, 'não entram no resumo', tabela(['Conta', '#Lançamentos', '#Movimento'], ex.contasSemTopico.map((x) => `<tr><td>${esc(x.conta)}</td><td class="n">${int(x.qtd)}</td><td class="n">${n2(x.movimento)}</td></tr>`)));
    c += detAval(ctx) + detTramite(ctx.fluxo);
    return pagina({ titulo: 'Resumo de Tópicos', frente: 'Frente 2', assunto: '', ctx, frase, corpo: c });
  }

  function baixar(html, nome) {
    const a = root.document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  function abrir(html) {
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    root.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  FAT.relatorio = { conferencia, resumo, baixar, abrir };
})(typeof window !== 'undefined' ? window : globalThis);
