const STATUS = { aguardando: "Sem resposta", interessado: "Interessado", sem_interesse: "Sem interesse", saiu: "Pediu para sair" };
const ENVIO = { "": "Não enviado", enviado: "Enviado", nao_existe: "Número não existe" };
const BASE_AB = ["Inteira", "A", "B"];
/* Árvore da carta (desde 17/12/2026). No lugar do gancho solto, cada envio é classificado em 3 níveis, dentro da sua frente:
   1. Base: de onde vieram os leads; 2. Abordagem: o que a carta oferece em relação ao que o lead cotou; 3. Tema: do que a carta trata.
   Com poucas opções por nível, cada ramo junta envios suficientes para comparar. O gancho dos envios antigos continua guardado
   (campo gancho), mas o cadastro não pede mais. Campos nos documentos: arvore_base, arvore_abordagem e arvore_tema. */
const ARV_BASES = [["Metabase", "Quem já cotou na plataforma (consulta do Metabase)."], ["Enriquecida", "Leads novos, com quem nunca tivemos contato."]];
const ARV_ABORDAGENS = [["Direta", "Oferece o mesmo produto ou serviço que o lead cotou."], ["Indireta", "Oferece outro produto ou serviço, ligado à última cotação ou ao segmento do lead."]];
const ARV_TEMAS = [
  ["Regionalização", "Fornecedor perto, que atende a região do lead."],
  ["Lote mínimo", "A quantidade do pedido: o mínimo com que o fornecedor trabalha, ou o fato de ele atender pedidos pequenos."],
  ["Demanda pontual", "Locação ou serviço eventual, para a necessidade que aparece e some."],
  ["Reposição", "Compra ou manutenção que se repete e não pode faltar."],
  ["Época do ano", "Safra, virada do ano ou outra época forte do segmento."],
  ["Mais opções", "Outros tipos do mesmo produto, outros itens da operação ou outro fornecedor."],
];
const ARV_NIVEIS = [["base", "Base", ARV_BASES], ["abordagem", "Abordagem", ARV_ABORDAGENS], ["tema", "Tema da carta", ARV_TEMAS]];
const arvDe = (d) => ({ base: d?.arvore_base || "", abordagem: d?.arvore_abordagem || "", tema: d?.arvore_tema || "" });
const arvTrilha = (d) => { const a = arvDe(d); return [a.base, a.abordagem, a.tema].filter(Boolean).join(" › "); };
const arvCompleta = (d) => { const a = arvDe(d); return !!(a.base && a.abordagem && a.tema); };
const ARV_NOTA = "A árvore do Estudo das cartas: de onde veio a base, se a carta oferece o mesmo produto que o lead cotou (Direta) ou outro ligado a ele (Indireta) e do que a carta trata.";
/* Os 3 campos nos formulários; pre é o prefixo dos campos (f_, i_, c_ ou z_). A base começa em Metabase, a única usada até agora. */
function camposArvore(pre, d, dis = "") {
  const a = arvDe(d);
  return ARV_NIVEIS.map(([k, rot, lista], i) => { const val = a[k] || (k === "base" ? "Metabase" : "");
    return `<label class="campo" for="${pre}arvore_${k}">${i + 1}. ${rot}<select id="${pre}arvore_${k}"${dis}><option value="">Escolha</option>${val && !lista.some(([n]) => n === val) ? `<option selected>${esc(val)}</option>` : ""}${lista.map(([n, sb]) => `<option value="${esc(n)}" title="${esc(sb)}"${n === val ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`; }).join("");
}
const lerArvore = (pre) => Object.fromEntries(ARV_NIVEIS.map(([k]) => ["arvore_" + k, ($(pre + "arvore_" + k)?.value ?? "").trim()]));
/* A mensagem do primeiro nível sem escolha (e o foco nele), ou "" quando a árvore está completa. */
function faltaArvore(pre, x) {
  const k = ARV_NIVEIS.find(([n]) => !x["arvore_" + n]); if (!k) return "";
  $(pre + "arvore_" + k[0])?.focus();
  return `Escolha ${k[0] === "base" ? "a base" : k[0] === "abordagem" ? "a abordagem" : "o tema da carta"}: é a árvore do Estudo das cartas.`;
}
/* Por que a carta recebeu esse tema (arvore_motivo) e os trechos que mostram isso (arvore_trechos, um por linha). Opcionais: aparecem no Estudo das cartas. */
const camposMotivo = (pre, d, dis = "") => `<label class="campo largo" for="${pre}arvore_motivo">Por que esse tema (opcional)<input type="text" id="${pre}arvore_motivo" value="${esc(d.arvore_motivo || "")}" placeholder="Ex.: o fornecedor produz em SP e atende todo o estado"${dis}></label>
      <label class="campo largo" for="${pre}arvore_trechos">Trechos da carta que mostram o tema (opcional, um por linha)<textarea id="${pre}arvore_trechos" rows="2" placeholder="Copie da carta. No Estudo das cartas, eles aparecem destacados"${dis}>${esc(d.arvore_trechos || "")}</textarea></label>`;
const lerMotivo = (pre) => ({ arvore_motivo: ($(pre + "arvore_motivo")?.value ?? "").trim(), arvore_trechos: ($(pre + "arvore_trechos")?.value ?? "").trim() });
/* O texto com os trechos marcados. Diferença de espaço, de quebra de linha ou de maiúscula não atrapalha; trecho que não está no texto é ignorado. */
function marcarTrechos(texto, trechos) {
  const t = String(texto ?? ""); const partes = [];
  String(trechos || "").split("\n").map((x) => x.trim()).filter(Boolean).forEach((x) => {
    const re = new RegExp(x.split(/\s+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "gi");
    for (const m of t.matchAll(re)) partes.push([m.index, m.index + m[0].length]);
  });
  partes.sort((p, q) => p[0] - q[0]); let i = 0; let html = "";
  partes.forEach(([ini, fim]) => { if (fim <= i) return; const de = Math.max(ini, i); html += esc(t.slice(i, de)) + `<mark>${esc(t.slice(de, fim))}</mark>`; i = fim; });
  return html + esc(t.slice(i));
}
/* A lista nova do ColdZap começa com a classificação do último envio de e-mail do mesmo fornecedor. */
const cmArvUltima = (fo) => { const u = (fo?.envios || []).filter(arvCompleta).pop(); return u ? { arvore_base: u.arvore_base, arvore_abordagem: u.arvore_abordagem, arvore_tema: u.arvore_tema } : {}; };
const state = {
  pastas: [], estrategia: null, disparos: [], leads: [], bases: {}, inst: [], cm: [], cz: [], czFid: [], czLeads: [], carregado: {}, czSel: new Set(), fidSel: new Set(),
  downloads: null, leadsOk: false, czOk: false, orcs: [], orcOk: false, orcErro: false, podeEditar: true, rota: { tipo: "inicio" }, vista: "caixas",
  busca: "", canal: "", status: "", envio: "", leadsAberto: false, instMes: "", geralMes: "", cmMes: "", czMes: "", gMes: "", gFrente: "", gCanal: "", editMeta: false, fidMes: "", cmBusca: "", cmRetorno: "", blocosAbertos: new Set(), blocosFechados: new Set(), fornBusca: "", fornMes: "", fornDois: false, czBuscaLista: "", instBusca: "",
  orcMes: "", orcCanal: "", orcFrente: "", orcBusca: "",
};
let db = null; let iniciado = false;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const br = (n) => String(n).replace(".", ",");
const fmtData = (s) => { if (!s) return ""; const [y, m, d] = s.slice(0, 10).split("-"); return d ? `${d}/${m}/${y}` : s; };
const hoje = () => new Date().toISOString().slice(0, 10);
const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
const VAZIO = { total: 0, enviados: 0, respostas: 0, interessados: 0, sairam: 0, pedidos: 0, voltaram: 0 };
const carregando = () => `<div class="empty"><i class="ti ti-loader-2" aria-hidden="true"></i>Carregando…</div>`;
const semPermissao = (e) => !!e && (e.code === "permission-denied" || e.code === "invalid_argument");
/* Indicador: [rótulo, valor, linha de apoio, destaque, ícone, medidor 0–100] */
const kpiGrid = (itens, cls = "") => `<div class="kpis${cls ? " " + cls : ""}">${itens.map(([l, v, s, h, ic, m]) => `<div class="kpi${h ? " highlight" : ""}">
  <div class="topo">${ic ? `<span class="ico" aria-hidden="true"><i class="ti ${ic}"></i></span>` : ""}<span class="l">${l}</span></div>
  <span class="v">${v}</span>${m != null ? `<div class="medidor" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, m))}%"></span></div>` : ""}<span class="s">${esc(s)}</span></div>`).join("")}</div>`;
/* Seletor de Período (mês) das telas das frentes; mes vazio = todos os meses. */
const periodoSel = (id, mes, ms, explicacao) => `<div class="acoes periodo"><label for="${id}" class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ti-calendar-month" aria-hidden="true" style="font-size:17px"></i>Período <select id="${id}"><option value="">Todos os meses</option>${ms.map((m) => `<option value="${m}"${mes === m ? " selected" : ""}>${nomeMes(m)}</option>`).join("")}</select></label>${ajuda(explicacao)}</div>`;
/* "+120 vs outubro" para a linha de apoio do cartão da base (vazio quando é "Todos os meses"). */
const vsMes = (mes, atual, anterior) => { if (!mes) return ""; const nomeAnt = MESES[+mesAnterior(mes).slice(5) - 1]; if (anterior == null) return `sem envios em ${nomeAnt}`; const d = atual - anterior; return d === 0 ? `igual a ${nomeAnt}` : `${d > 0 ? "+" : ""}${d} vs ${nomeAnt}`; };
const mesesDe = (datas) => [...new Set(datas.map((x) => String(x || "").slice(0, 7)).filter(Boolean))].sort().reverse();
const vazio = (ic, titulo, texto) => `<div class="empty"><i class="ti ${ic}" aria-hidden="true"></i><b>${titulo}</b>${texto ? `<span>${texto}</span>` : ""}</div>`;
const secao = (id, ic, titulo, nota, corpo, acao = "") => `<section aria-labelledby="${id}"><div class="section-head"><h2 id="${id}">${ic ? `<i class="ti ${ic}" aria-hidden="true"></i>` : ""}${titulo}</h2>${acao ? `<div class="cab-dir">${nota ? `<span class="note">${nota}</span>` : ""}${acao}</div>` : nota ? `<span class="note">${nota}</span>` : ""}</div>${corpo}</section>`;
/* Modo de ver os fornecedores (Cold mail e ColdZap) e os disparos da Reativação: "caixas" (cartões) ou "lista" (fileiras). Fica guardado neste navegador. */
const CHAVE_VISTA = "painel-vista";
const lerVista = () => { try { return localStorage.getItem(CHAVE_VISTA) === "lista" ? "lista" : "caixas"; } catch (e) { return "caixas"; } };
const seletorVista = () => `<div class="vista" role="group" aria-label="Modo de ver">${[["caixas", "ti-layout-grid", "Caixas"], ["lista", "ti-list", "Lista"]].map(([k, ic, nome]) =>
  `<button type="button" data-vista="${k}" aria-pressed="${state.vista === k}"><i class="ti ${ic}" aria-hidden="true"></i><span>${nome}</span></button>`).join("")}</div>`;
/* Fileira compacta: nome e detalhe, situação, até 3 números e a seta. */
const fileira = (cls, ir, nome, sub, sit, nums) => `<button type="button" class="linha ${cls}" data-ir="${ir}">
  <span class="l-nome"><b>${nome}</b><small>${sub}</small></span><span class="l-sit">${sit}</span>
  ${nums.map(([v, l]) => `<span class="l-num"><b>${v}</b><small>${l}</small></span>`).join("")}<i class="ti ti-chevron-right" aria-hidden="true"></i></button>`;
const painel = (id, ic, titulo, nota, corpo, extra = "") => `<section class="painel${extra}" aria-labelledby="${id}"><div class="section-head"><h2 id="${id}">${ic ? `<i class="ti ${ic}" aria-hidden="true"></i>` : ""}${titulo}</h2>${nota ? `<span class="note">${nota}</span>` : ""}</div>${corpo}</section>`;
function cab(titulo, sub) {
  $("titulo").textContent = titulo;
  const s = $("subtitulo"); if (s) { s.textContent = sub || ""; s.hidden = !sub; }
}
/* Explicação que aparece ao passar o mouse ou tocar no "?" (no lugar de texto fixo na tela). dir = abre para a esquerda. */
const ajuda = (txt, dir) => `<span class="ajuda${dir ? " dir" : ""}" tabindex="0" role="img" aria-label="${esc(txt)}" data-tip="${esc(txt)}"><i class="ti ti-help-circle" aria-hidden="true"></i></span>`;
/* Funil em barras horizontais: largura relativa à primeira etapa. A conversão (% da etapa anterior) aparece numa etiqueta
   e a última etapa (orçamentos) fica em destaque, para o resultado não sumir quando a barra é pequena. */
function funil(etapas, cor) {
  const max = Math.max(1, ...etapas.map((e) => e.v || 0)); const ult = etapas.length - 1;
  return `<div class="funil" style="--cor:${cor || "var(--primaria)"}"><div class="funil-cab" aria-hidden="true"><span></span><span></span><span>Total</span><span>Conversão</span></div>${etapas.map((e, i) => {
    const ant = i ? etapas[i - 1].v : null;
    const w = e.v ? Math.max(2.5, (e.v / max) * 100) : 0;
    const seta = e.v > ant ? "ti-arrow-up-right" : e.v === ant ? "ti-arrow-right" : "ti-arrow-down-right";
    const p = i === 0 ? `<span class="funil-p">base</span>`
      : ant ? `<span class="funil-p conv"><i class="ti ${seta}" aria-hidden="true"></i>${br(pct(e.v, ant))}%</span>` : `<span class="funil-p">—</span>`;
    return `<div class="funil-linha${i === ult && i ? " fim" : ""}" title="${esc(e.nome)}: ${e.v}${i && ant ? ` · ${br(pct(e.v, ant))}% da etapa anterior (${esc(etapas[i - 1].nome)})` : ""}">
      <span class="funil-nome"><i class="ti ${e.icone || "ti-point"}" aria-hidden="true"></i>${e.nome}</span>
      <span class="funil-trilho" aria-hidden="true"><span class="funil-barra" style="width:${w}%"></span></span>
      <span class="funil-v">${e.v}</span>${p}</div>`;
  }).join("")}${etapas.some((e) => e.nota) ? `<p class="funil-legenda">${etapas.filter((e) => e.nota).map((e) => `<span>${e.nome}: ${e.nota}</span>`).join("")}</p>` : ""}</div>`;
}
/* Barra de progresso de uma lista: [rótulo, quantidade, classe do segmento] */
function progresso(partes, total) {
  const t = total || partes.reduce((a, p) => a + p[1], 0) || 1;
  return `<div class="progresso"><div class="trilho" role="img" aria-label="${esc(partes.map(([l, v]) => `${l}: ${v}`).join(", "))}">${partes.filter((p) => p[1] > 0).map(([l, v, c]) => `<span class="${c}" style="width:${(v / t) * 100}%" title="${esc(l)}: ${v}"></span>`).join("")}</div>
    <div class="legenda">${partes.map(([l, v, c]) => `<span><i class="${c}" aria-hidden="true"></i>${l} ${v}</span>`).join("")}</div></div>`;
}

/* ---------- métricas (reativação) ---------- */
function calc(leads, disp) {
  const env = leads.filter((l) => (l.canal === "email" ? !!disp.enviado_em : !!l.enviado));
  const r = { total: leads.length, enviados: env.length, respostas: 0, interessados: 0, sairam: 0, pedidos: 0, voltaram: 0 };
  env.forEach((l) => {
    if (l.status && l.status !== "aguardando") r.respostas++;
    if (l.status === "interessado") r.interessados++;
    if (l.status === "saiu") r.sairam++;
    if (l.pedido_cadastrado) r.pedidos++;
    if (l.voltou_cotar) r.voltaram++;
  });
  return r;
}
/* Disparo lançado no painel ("manual"): os números vêm do formulário Novo disparo, não da lista de leads.
   E-mail: enviados = Success do BillionMail (ou a base limpa, se o Success ainda não foi lançado).
   WhatsApp: a lista de leads do disparo (igual à do ColdZap), quando existe; sem lista, o que foi digitado. */
function fidManual(d) {
  const r = d.retorno || {}; const e = r.email || {}; const w = r.whatsapp || {};
  const enviou = !!dataEnvio(d); const limpa = num(d.base_limpa_email); const succ = num(d.bm?.enviados);
  const emEnv = enviou ? succ ?? limpa ?? 0 : 0; const emTotal = enviou ? emEnv : limpa ?? 0;
  const canal = (total, env, x) => ({ total, enviados: env, respostas: num(x.respostas) || 0, interessados: num(x.interessados) || 0, sairam: num(x.sairam) || 0, pedidos: num(x.pedidos) || 0, voltaram: 0 });
  const email = canal(emTotal, emEnv, e); const wEnv = num(w.enviados) || 0;
  const z = czDoFid(d.id); const zm = z && czMetricas(z);
  const whatsapp = zm ? { total: zm.total, enviados: zm.enviados, respostas: zm.respostas, interessados: zm.interessados, sairam: zm.sairam, pedidos: zm.orcamentos, voltaram: 0 }
    : canal(Math.max(num(w.total) || 0, wEnv), wEnv, w);
  return { geral: somar([email, whatsapp]), email, whatsapp };
}
/* Data em que o disparo saiu: na lista de leads é o "Envio do e-mail"; no disparo lançado é a data do disparo, se já chegou. */
const dataEnvio = (d) => (d.manual ? (d.data && d.data <= hojeLocal() ? d.data : "") : d.enviado_em || "");
function metricasDisparo(d) {
  if (d.manual) return fidManual(d);
  if (state.leadsOk) {
    const ls = state.leads.filter((l) => l.disparo === d.id);
    return { geral: calc(ls, d), email: calc(ls.filter((l) => l.canal === "email"), d), whatsapp: calc(ls.filter((l) => l.canal === "whatsapp"), d) };
  }
  return d.metricas || { geral: { ...VAZIO, total: d.leads || 0 }, email: VAZIO, whatsapp: VAZIO };
}
function somar(lista) {
  const s = { ...VAZIO };
  lista.forEach((m) => Object.keys(s).forEach((k) => (s[k] += m[k] || 0)));
  return s;
}
function metricasPasta(p) { return somar(state.disparos.filter((d) => d.pasta === p.id).map((d) => metricasDisparo(d).geral)); }

/* ---------- navegação ---------- */
const FRENTE = (r) => (r.tipo === "geral" ? "geral" : r.tipo === "estrategia" ? "estrategia" : r.tipo === "ganchos" ? "ganchos" : r.tipo === "orcamentos" ? "orcamentos" :["coldmail", "cmf", "cm", "cm-novo"].includes(r.tipo) ? "coldmail" : ["institucional", "inst", "inst-novo"].includes(r.tipo) ? "institucional" : ["coldzap", "czd", "cz-nova", "cz-editar"].includes(r.tipo) ? "coldzap" : "fidelizacao");
function hashDe(r) {
  if (r.tipo === "geral") return "";
  if (r.tipo === "inicio") return "fidelizacao";
  if (r.tipo === "institucional" || r.tipo === "coldzap" || r.tipo === "estrategia" || r.tipo === "ganchos" || r.tipo === "orcamentos") return r.tipo;
  if (r.tipo === "inst-novo") return "institucional-novo";
  if (r.tipo === "coldmail") return "coldmail";
  if (r.tipo === "fornecedor") return "fornecedor";
  if (r.tipo === "cm-novo") return "coldmail-novo";
  if (r.tipo === "cmf") return "cmf-" + encodeURIComponent(r.id);
  if (r.tipo === "cz-nova") return "coldzap-nova" + (r.id ? "-" + encodeURIComponent(r.id) : "");
  if (r.tipo === "cz-editar") return "coldzap-editar-" + r.id;
  if (r.tipo === "fidzap") return "whatsapp-" + r.id;
  if (r.tipo === "fid-novo") return "fidelizacao-novo-" + r.id;
  if (r.tipo === "fid-editar") return "editar-" + r.id;
  if (r.tipo === "visao") return "fid-" + r.id;
  return r.id;
}
/* Prepara o estado para mostrar uma rota (limpa buscas, filtros e seleções da tela anterior). */
function prepararRota(rota) {
  state.rota = rota; state.busca = ""; state.canal = ""; state.status = ""; state.envio = ""; state.leadsAberto = false; state.czSel = new Set(); state.fidSel = new Set(); state.verAnalise = false; state.czUp = null; if (FRENTE(rota) !== "coldmail") state.cmBusca = ""; if (rota.tipo !== "fornecedor" && rota.tipo !== "cmf") { state.fornBusca = ""; state.fornDois = false; } if (FRENTE(rota) !== "coldzap") state.czBuscaLista = ""; if (FRENTE(rota) !== "institucional") state.instBusca = "";
}
/* Abre uma tela. Cada tela vira um passo no histórico do navegador, então o Voltar (do navegador ou do celular) volta tela
   por tela, e não sai do painel. substituir = true troca o passo atual (usado depois de salvar ou excluir, para o Voltar
   não reabrir o formulário nem um item excluído). A posição da rolagem fica guardada para o Voltar devolver no mesmo lugar. */
function ir(rota, substituir) {
  const antes = hashDe(state.rota);
  prepararRota(rota);
  try {
    const h = hashDe(rota); const url = h ? "#" + h : location.pathname;
    if (substituir || h === antes) history.replaceState({ y: 0 }, "", url);
    else { history.replaceState({ ...(history.state || {}), y: window.scrollY }, ""); history.pushState({ y: 0 }, "", url); }
  } catch (e) {}
  render(); window.scrollTo(0, 0);
}
function rotaDoHash() {
  const h = decodeURIComponent((location.hash || "").slice(1));
  if (!h) return { tipo: "geral" };
  if (h === "fidelizacao") return { tipo: "inicio" };
  if (h === "estrategia") return { tipo: "estrategia" };
  if (h === "fid-produto" || h === "fid-necessidade") return { tipo: "visao", id: h.slice(4) };
  if (h === "institucional") return { tipo: "institucional" };
  if (h === "institucional-novo") return { tipo: "inst-novo" };
  if (h === "coldmail") return { tipo: "coldmail" };
  if (h === "fornecedor") return { tipo: "fornecedor" };
  if (h === "coldmail-novo") return { tipo: "cm-novo" };
  if (h === "ganchos") return { tipo: "ganchos" };
  if (h === "orcamentos") return { tipo: "orcamentos" };
  if (h.startsWith("cmf-")) return { tipo: "cmf", id: h.slice(4) };
  if (h.startsWith("cm-")) return { tipo: "cm", id: h };
  if (h === "coldzap") return { tipo: "coldzap" };
  if (h === "coldzap-nova") return { tipo: "cz-nova" };
  if (h.startsWith("coldzap-nova-")) return { tipo: "cz-nova", id: h.slice(13) };
  if (h.startsWith("coldzap-editar-")) return { tipo: "cz-editar", id: h.slice(15) };
  if (h.startsWith("in-")) return { tipo: "inst", id: h };
  if (h.startsWith("cz-")) return { tipo: "czd", id: h };
  if (h.startsWith("fidelizacao-novo-")) return { tipo: "fid-novo", id: h.slice(17) === "necessidade" ? "necessidade" : "produto" };
  if (h.startsWith("editar-")) return { tipo: "fid-editar", id: h.slice(7) };
  if (h.startsWith("whatsapp-")) return { tipo: "fidzap", id: h.slice(9) };
  if (state.disparos.some((d) => d.id === h)) return { tipo: "disparo", id: h };
  if (state.pastas.some((p) => p.id === h)) return { tipo: "pasta", id: h };
  return { tipo: "geral" };
}

/* No menu, a campanha do fornecedor (a página que soma os dois canais) acende o item Fornecedor; as listas e os formulários de
   cada canal acendem o Cold mail ou o ColdZap. */
const menuAtual = (r) => (r.tipo === "fornecedor" || r.tipo === "cmf" ? "fornecedor" : FRENTE(r));
function abas() {
  const f = menuAtual(state.rota);
  const r = state.rota;
  const sub = (k) => `<button type="button" class="menu-item menu-sub" data-ir="visao:${k}"${(r.tipo === "visao" || r.tipo === "fid-novo") && r.id === k ? ' aria-current="page"' : ""}><i class="ti ${VISOES[k].ico}" aria-hidden="true"></i>${VISOES[k].nome}</button>`;
  const item = ([k, destino, ico, nome, qtd]) => `<button type="button" class="menu-item" data-ir="${destino}"${f === k && r.tipo !== "visao" && r.tipo !== "fid-novo" ? ' aria-current="page"' : ""}><i class="ti ${ico}" aria-hidden="true"></i>${nome}${iniciado && qtd != null ? `<span class="qtd" aria-label="${qtd} registro(s)">${qtd}</span>` : ""}</button>`;
  const subCanal = (k, ico, nome) => `<button type="button" class="menu-item menu-sub" data-ir="${k}"${f === k ? ' aria-current="page"' : ""}><i class="ti ${ico}" aria-hidden="true"></i>${nome}</button>`;
  /* cada opção num bloco, com uma linha fina entre os blocos; a Reativação leva as duas visões no mesmo bloco, e o Fornecedor, os dois canais */
  const grupo = (html) => `<div class="menu-grupo">${html}</div>`;
  $("abas").innerHTML = `<div class="menu-rotulo">Painel</div>` + [
    ["geral", "geral", "ti-layout-dashboard", "Visão geral"],
    /* Orçamentos só para quem opera: a lista tem nome, e-mail e telefone do comprador. */
    ...(state.podeEditar ? [["orcamentos", "orcamentos", "ti-file-invoice", "Orçamentos"]] : []),
    ["estrategia", "estrategia", "ti-route", "Estratégia"],
    ["ganchos", "ganchos", "ti-hierarchy", "Estudo das cartas"],
  ].map((x) => grupo(item(x))).join("") + `<div class="menu-rotulo">Frentes</div>`
    + grupo(item(["fidelizacao", "inicio", "ti-refresh", "Reativação", state.disparos.length]) + sub("produto") + sub("necessidade")) + [
    ["institucional", "institucional", "ti-building", "Institucional", state.inst.length],
  ].map((x) => grupo(item(x))).join("")
    + grupo(item(["fornecedor", "fornecedor", "ti-building-store", "Fornecedor", nForns(fornLinhas())]) + subCanal("coldmail", "ti-mail-forward", "Cold mail") + subCanal("coldzap", "ti-brand-whatsapp", "ColdZap"));
}
/* Os disparos da Reativação ficam dentro da visão (Por produto ou Por segmento): o caminho passa por ela. */
const crumbVisao = (d) => { const k = d && visaoDe(d); return k && VISOES[k] ? [`<button type="button" data-ir="visao:${k}">${VISOES[k].nome}</button>`] : []; };
function crumbs() {
  const c = $("crumbs"); const r = state.rota; const sep = `<i class="ti ti-chevron-right" aria-hidden="true"></i>`;
  let parts = [];
  if (r.tipo === "pasta") parts = [`<button type="button" data-ir="inicio">Reativação</button>`, `<span aria-current="page">${esc(state.pastas.find((p) => p.id === r.id)?.nome)}</span>`];
  if (r.tipo === "disparo") {
    const d = state.disparos.find((x) => x.id === r.id);
    parts = [`<button type="button" data-ir="inicio">Reativação</button>`, ...crumbVisao(d), `<span aria-current="page">${esc(d?.nome)}</span>`];
  }
  if (r.tipo === "fidzap") { const d = state.disparos.find((x) => x.id === r.id);
    parts = [`<button type="button" data-ir="inicio">Reativação</button>`, ...crumbVisao(d),
      ...(d ? [`<button type="button" data-ir="disparo:${esc(d.id)}">${esc(d.nome)}</button>`] : []), `<span aria-current="page">Lista do WhatsApp</span>`]; }
  if (r.tipo === "visao") parts = [`<button type="button" data-ir="inicio">Reativação</button>`, `<span aria-current="page">${VISOES[r.id]?.nome || ""}</span>`];
  if (r.tipo === "fid-novo") parts = [`<button type="button" data-ir="inicio">Reativação</button>`, `<button type="button" data-ir="visao:${esc(r.id)}">${VISOES[r.id]?.nome || ""}</button>`, `<span aria-current="page">Novo disparo</span>`];
  if (r.tipo === "fid-editar") { const d = state.disparos.find((x) => x.id === r.id);
    parts = [`<button type="button" data-ir="inicio">Reativação</button>`, ...crumbVisao(d), ...(d ? [`<button type="button" data-ir="disparo:${esc(d.id)}">${esc(d.nome)}</button>`] : []), `<span aria-current="page">Editar disparo</span>`]; }
  const fornB = `<button type="button" data-ir="fornecedor">Fornecedor</button>`;
  if (r.tipo === "coldmail") parts = [fornB, `<span aria-current="page">Cold mail</span>`];
  if (r.tipo === "coldzap") parts = [fornB, `<span aria-current="page">ColdZap</span>`];
  if (r.tipo === "cmf") parts = [fornB, `<span aria-current="page">${esc(cmFornecedores().find((x) => x.k === r.id)?.empresa || conjDoCliente(r.id)[0]?.clientes.find((c) => c.k === r.id)?.empresa || "Fornecedor")}</span>`];
  if (r.tipo === "cm" || r.tipo === "cm-novo") { const d = r.tipo === "cm" ? state.cm.find((x) => x.id === r.id) : null; const k = d ? normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase() : r.id; const fo = k ? cmFornecedores().find((x) => x.k === k) : null;
    parts = [fornB, `<button type="button" data-ir="coldmail">Cold mail</button>`, ...(fo ? [`<button type="button" data-ir="cmf:${esc(fo.k)}">${esc(fo.empresa)}</button>`] : []), `<span aria-current="page">${r.tipo === "cm" ? "Editar envio" : "Novo envio"}</span>`]; }
  if (r.tipo === "inst" || r.tipo === "inst-novo") parts = [`<button type="button" data-ir="institucional">Institucional</button>`, `<span aria-current="page">${r.tipo === "inst-novo" ? "Novo disparo" : "Ficha do disparo"}</span>`];
  if (r.tipo === "cz-nova") parts = [fornB, `<button type="button" data-ir="coldzap">ColdZap</button>`, `<span aria-current="page">Nova lista</span>`];
  if (r.tipo === "cz-editar") parts = [fornB, `<button type="button" data-ir="coldzap">ColdZap</button>`, `<button type="button" data-ir="czd:${esc(r.id)}">${esc(czNome(state.cz.find((x) => x.id === r.id) || {}) || "Lista")}</button>`, `<span aria-current="page">Editar lista</span>`];
  if (r.tipo === "czd") parts = [fornB, `<button type="button" data-ir="coldzap">ColdZap</button>`, `<span aria-current="page">${esc(czNome(state.cz.find((x) => x.id === r.id) || {}) || "Lista")}</span>`];
  c.innerHTML = parts.join(sep);
}

/* ---------- blocos (reativação) ---------- */
function kpis(m, base) {
  return kpiGrid([
    ...(base ? [["Tamanho da base", base.tamanho ?? m.total, base.sub, false, "ti-users-group"]] : []),
    ["Enviados", m.enviados, m.enviados < m.total ? `${m.total - m.enviados} aguardando envio` : base ? "toda a base enviada" : `${m.total} na base`, false, "ti-send", m.total ? pct(m.enviados, m.total) : null],
    ["Responderam", m.respostas, `${br(pct(m.respostas, m.enviados))}% dos enviados`, false, "ti-message-circle"],
    ["Interessados", m.interessados, `${br(pct(m.interessados, m.enviados))}% dos enviados`, false, "ti-thumb-up"],
    ["Orçamentos gerados", m.pedidos, `${br(pct(m.pedidos, m.respostas))}% das respostas`, true, "ti-file-invoice"],
    ["Pediram para sair", m.sairam, `${br(pct(m.sairam, m.enviados))}% dos enviados`, false, "ti-door-exit"],
  ]);
}
const fidEtapas = (m) => [
  { nome: "Na base", icone: "ti-database", v: m.total }, { nome: "Enviados", icone: "ti-send", v: m.enviados },
  { nome: "Responderam", icone: "ti-message-circle", v: m.respostas }, { nome: "Interessados", icone: "ti-thumb-up", v: m.interessados },
  { nome: "Orçamentos", icone: "ti-file-invoice", v: m.pedidos },
];
function canais(mm) {
  const card = (m, nome, ic, cor) => `<div class="canal" style="--cor:${cor}"><h3><span style="font:inherit;color:inherit;display:inline-flex;gap:8px;align-items:center"><i class="ti ${ic}" aria-hidden="true" style="color:${cor}"></i>${nome}</span><span>${m.enviados} enviados</span></h3>${[["Responderam", m.respostas], ["Interessados", m.interessados], ["Orçamentos", m.pedidos]].map(([l, v]) => {
    const p = pct(v, m.enviados);
    return `<div class="bar"><span>${l}</span><span class="track" aria-hidden="true"><span class="fill" style="width:${Math.min(p, 100)}%"></span></span><span class="pct">${br(p)}%</span></div>`;
  }).join("")}</div>`;
  return `<div class="canais">${card(mm.whatsapp, "WhatsApp", "ti-brand-whatsapp", "var(--f-cz)")}${card(mm.email, "E-mail", "ti-mail", "var(--f-fid)")}</div>`;
}
function situacao(d) {
  if (!d.manual) return d.enviado_em ? `<span class="chip ok">Enviado em ${fmtData(d.enviado_em)}</span>` : `<span class="chip neutro">Preparado, aguardando envio</span>`;
  if (!d.data) return `<span class="chip neutro">Sem data de disparo</span>`;
  if (d.data > hojeLocal()) return `<span class="chip info sem-ponto"><i class="ti ti-calendar-event" aria-hidden="true"></i>Programado para ${fmtData(d.data)}</span>`;
  const temNum = num(d.bm?.enviados) || num(d.retorno?.whatsapp?.enviados);
  return temNum ? `<span class="chip ok">Enviado em ${fmtData(d.data)}</span>` : `<span class="chip neutro">Enviado em ${fmtData(d.data)} · sem números</span>`;
}

/* As duas visões da Reativação. Todo disparo tem uma visão (campo "visao"; sem o campo, conta como "produto"). */
const VISOES = {
  produto: { nome: "Por produto", ico: "ti-box", curto: "Outras opções do que o lead cotou",
    texto: "Quem cotou um produto recebe as outras opções desse mesmo produto: tipos, modelos, medidas e materiais. Exemplo: para quem cotou pallet de madeira, apresentamos as opções em plástico, metal, papelão e descartável, em diversas medidas, para compra ou locação.",
    base: "Quem cotou o produto na plataforma.", oferta: "As outras opções do mesmo produto. O tipo que o lead cotou sai da lista." },
  necessidade: { nome: "Por segmento", ico: "ti-puzzle", curto: "O que o segmento do lead costuma usar",
    texto: "A base é definida por segmento, e a oferta reúne os produtos que esse tipo de empresa costuma comprar. Exemplo: para uma distribuidora ou fábrica de bebidas, apresentamos garrafa PET, câmara fria e filme termoencolhível, itens que esse segmento cota bem acima da média.",
    base: "Todos os leads de um segmento (identificado pelo nome da empresa) que já cotaram na plataforma.", oferta: "Os produtos que o segmento cota acima da média na plataforma, mais os complementos de quem usa o produto." },
};
const visaoDe = (d) => (d.visao === "necessidade" ? "necessidade" : "produto");
const chipVisao = (d) => `<span class="chip info sem-ponto"><i class="ti ${VISOES[visaoDe(d)].ico}" aria-hidden="true" style="font-size:13px"></i>${VISOES[visaoDe(d)].nome}</span>`;

/* Listas de oferta, no formato curto para o time: o que o lead cotou e o que oferecer.
   Os números da análise (lift, quantidade de leads, base) ficam escondidos atrás do botão "Ver os números da análise",
   para quem planeja o disparo. Elementos .so-analise só aparecem com o bloco aberto; .sem-analise só com ele fechado. */
const maiuscula = (t) => { const x = String(t || "").trim(); return x ? x[0].toUpperCase() + x.slice(1) : ""; };
const rotuloAnalise = () => (state.verAnalise ? `<i class="ti ti-eye-off" aria-hidden="true"></i>Esconder os números da análise` : `<i class="ti ti-chart-dots" aria-hidden="true"></i>Ver os números da análise`);
/* Período e fonte da análise da pasta (campo analise_periodo), mostrado junto com os números. */
const fonteAnalise = (p) => (p && p.analise_periodo ? `<span class="fonte-analise"><i class="ti ti-calendar-stats" aria-hidden="true"></i>${esc(p.analise_periodo)}</span>` : "");
const barraAnalise = (legenda, p) => `<div class="analise-barra"><span class="note so-analise">${fonteAnalise(p)}${legenda}</span><button type="button" class="btn secundario" data-analise="1" aria-pressed="${state.verAnalise ? "true" : "false"}">${rotuloAnalise()}</button></div>`;
const blocoOferta = (corpo) => `<div class="oferta-bloco${state.verAnalise ? " com-analise" : ""}">${corpo}</div>`;
const matrizProduto = (p) => (p.estrategia?.length ? blocoOferta(`${barraAnalise("Por que essas ofertas: as regras e a afinidade medida na plataforma.", p)}
    ${p.estrategia_nota ? `<p class="analise-nota so-analise"><i class="ti ti-info-circle" aria-hidden="true"></i>${esc(p.estrategia_nota)}</p>` : ""}
    <div class="de-para">
    <div class="de-para-cab" aria-hidden="true"><span>Se o lead cotou ${esc(p.nome.toLowerCase())}</span><span>Oferecer</span></div>
    ${p.estrategia.map((e) => `<div class="de-para-linha"><b>${esc(e.linha)}</b><span>${esc(maiuscula(e.oferta))}${e.dado ? `<small class="so-analise">${esc(e.dado)}</small>` : ""}</span></div>`).join("")}</div>`) : "");
function matrizNecessidade(p) {
  const grupos = p.necessidade || [];
  if (!grupos.length) return "";
  const curto = (t) => String(t || "").split(":")[0].trim();
  const igual = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const card = (g) => `<article class="segmento${g.geral ? " geral" : ""}" aria-label="${esc(g.segmento)}"><div class="seg-topo"><span class="eyebrow">${g.geral ? `Quem cotou ${esc(p.nome.toLowerCase())}` : "Segmento"}</span><b>${esc(g.segmento)}</b>${g.nota ? `<p class="note so-analise">${esc(g.nota)}</p>` : ""}</div>
    <ul>${(g.itens || []).map((e) => `<li><div><b>${esc(e.linha)}</b>${e.oferta && !igual(e.oferta, e.linha) ? `<span>${esc(e.oferta)}</span>` : ""}${e.dado && g.geral ? `<small class="so-analise">${esc(e.dado)}</small>` : ""}</div>${e.dado && !g.geral ? `<span class="dado-seg so-analise">${esc(e.dado)}</span>` : ""}</li>`).join("")}</ul>
    ${g.evitar ? `<p class="evitar"><i class="ti ti-ban" aria-hidden="true"></i><span class="sem-analise">Não oferecer: ${esc(curto(g.evitar))}</span><span class="so-analise">Não oferecer: ${esc(g.evitar)}</span></p>` : ""}</article>`;
  const ordem = [...grupos.filter((g) => g.geral), ...grupos.filter((g) => !g.geral)];
  return blocoOferta(`${barraAnalise("“x” = quantas vezes mais o segmento cota o produto do que um lead qualquer da plataforma · leads = quantos já cotaram (poucos leads pedem cautela)", p)}
    <div class="segmentos">${ordem.map(card).join("")}</div>`);
}
/* Quem recebeu o quê: classes A, B e C dos leads do disparo e quantos ficaram fora. */
function classesBloco(d) {
  if (!state.leadsOk) return "";
  const c = { A: 0, B: 0, C: 0 };
  state.leads.forEach((l) => { if (l.disparo === d.id && c[l.classe] != null) c[l.classe]++; });
  if (!c.A && !c.B && !c.C) return "";
  const fora = +d.fora || 0;
  return painel("h-cl", "ti-users-group", "Quem recebeu o quê", `${c.A + c.B + c.C + fora} leads avaliados`,
    progresso([["Classe A", c.A, "seg-a"], ["Classe B", c.B, "seg-b"], ["Classe C", c.C, "seg-c"], ["Fora", fora, "seg-fora"]]) +
    `<p class="note">A: conta recorrente, recebe WhatsApp personalizado (ou e-mail personalizado sem celular). B e C: carta do grupo por e-mail. Fora: não recebe, com o motivo registrado na base.</p>`);
}
/* Envio do e-mail: o e-mail do disparo só conta como enviado quando o disparo tem a data de envio (enviado_em).
   Só quem opera vê este bloco; ao salvar, as métricas guardadas no disparo são recalculadas. */
function blocoEnvioEmail(d, mm) {
  const n = mm.email.total || d.email || 0; const max = hojeLocal();
  const data = (v) => `<label class="note" for="dataEnvio" style="display:flex;gap:8px;align-items:center">Data do envio <input type="date" id="dataEnvio" value="${esc(v)}" max="${max}"></label>`;
  const corpo = d.enviado_em
    ? `<div class="acoes">${data(d.enviado_em.slice(0, 10))}<button type="button" class="btn secundario" data-enviar-email="${esc(d.id)}"><i class="ti ti-device-floppy" aria-hidden="true"></i>Salvar data</button>
        <span id="desmarcarBox"><button type="button" class="linkbtn" data-desmarcar-envio="${esc(d.id)}">Desmarcar envio</button></span></div>`
    : `<div class="acoes">${data(max)}<button type="button" class="btn" data-enviar-email="${esc(d.id)}"><i class="ti ti-mail-check" aria-hidden="true"></i>Marcar e-mail como enviado</button></div>`;
  return painel("h-env", "ti-mail-check", "Envio do e-mail", d.enviado_em ? `Enviado em ${fmtData(d.enviado_em)}` : "Ainda não marcado",
    `<p class="note">${d.enviado_em ? `Os ${n} e-mails deste disparo contam como enviados desde ${fmtData(d.enviado_em)}. Se a data estiver errada, corrija aqui.`
      : `Depois de disparar pelo BillionMail, marque aqui a data do envio. Os ${n} e-mails deste disparo passam a contar como enviados; o WhatsApp continua sendo marcado lead a lead.`}</p>${corpo}<span class="status-line" id="envioMsg" role="status"></span>`);
}
async function salvarEnvioEmail(id, data, btn, desmarcar = false) {
  const d = state.disparos.find((x) => x.id === id); const msg = $("envioMsg"); if (!d || !db) return;
  const aviso = (t) => { if (msg) { msg.textContent = t; msg.classList.add("err"); } };
  if (!desmarcar && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return aviso("Escolha a data do envio.");
  if (data > hojeLocal()) return aviso("A data do envio não pode ser depois de hoje.");
  btn.disabled = true;
  try {
    const d2 = { ...d, enviado_em: data }; const upd = { enviado_em: data };
    if (state.leadsOk) { const ls = state.leads.filter((l) => l.disparo === id);
      upd.metricas = { geral: calc(ls, d2), email: calc(ls.filter((l) => l.canal === "email"), d2), whatsapp: calc(ls.filter((l) => l.canal === "whatsapp"), d2) }; }
    await db.collection("disparos").doc(id).update(upd);
    Object.assign(d, upd); render();
  } catch (e) { btn.disabled = false; aviso(semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar. Tente de novo em alguns segundos."); }
}
/* Produto (pasta) do disparo: só os Por produto têm; os Por segmento oferecem produtos de várias famílias. */
const pastaDe = (d) => (d && visaoDe(d) === "produto" ? state.pastas.find((x) => x.id === d.pasta) || null : null);
function cardDisparo(d) {
  const m = metricasDisparo(d).geral; const p = pastaDe(d);
  return `<button type="button" class="card fid" data-ir="disparo:${esc(d.id)}">
    <div class="top"><div><div class="nome">${p ? esc(p.nome) + " · " : ""}${esc(d.nome)}</div><div class="sub">${d.segmento ? esc(d.segmento) + " · " : ""}${fmtData(d.enviado_em || d.data)} · ${m.total} leads</div></div></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${situacao(d)}${chipVisao(d)}</div>
    ${periodoBase(d) ? `<div class="sub"><i class="ti ti-calendar-stats" aria-hidden="true"></i> Base: cotações de ${periodoBase(d)}</div>` : ""}
    ${d.carta ? `<div class="sub">${esc(d.carta)}</div>` : ""}
    ${progresso([["Enviados", m.enviados, "seg-ok"], ["Aguardando envio", Math.max(0, m.total - m.enviados), "seg-neutro"]], m.total)}
    <div class="stats"><div class="stat"><b>${m.enviados}/${m.total}</b><span>enviados</span></div><div class="stat"><b>${br(pct(m.respostas, m.enviados))}%</b><span>resposta</span></div><div class="stat"><b>${m.pedidos}</b><span>orçamentos</span></div></div>
    <span class="go">Abrir disparo <i class="ti ti-arrow-right" aria-hidden="true"></i></span></button>`;
}
/* O mesmo disparo em fileira: só o assunto embaixo do nome (a data já vem na situação e o período da base fica no cartão e no disparo). */
function linhaDisparo(d) {
  const m = metricasDisparo(d).geral; const p = pastaDe(d);
  const sub = d.carta ? esc(d.carta) : fmtData(d.enviado_em || d.data);
  return fileira("fid", `disparo:${esc(d.id)}`, `${p ? esc(p.nome) + " · " : ""}${esc(d.nome)}`, sub, situacao(d),
    [[`${m.enviados}/${m.total}`, "enviados"], [`${br(pct(m.respostas, m.enviados))}%`, "resposta"], [m.pedidos, "orçamentos"]]);
}
const listaDisparos = (ds) => (state.vista === "lista" ? `<div class="linhas">${ds.map(linhaDisparo).join("")}</div>` : `<div class="grid-cards">${ds.map(cardDisparo).join("")}</div>`);
function cardVisao(k) {
  const v = VISOES[k]; const ds = state.disparos.filter((d) => visaoDe(d) === k); const m = somar(ds.map((d) => metricasDisparo(d).geral));
  return `<section class="frente fid" aria-labelledby="vs-${k}">
    <div class="frente-top"><span class="ico-frente" aria-hidden="true"><i class="ti ${v.ico}"></i></span><div><b id="vs-${k}">${v.nome}</b><span>${v.curto} · ${ds.length} disparo(s)</span></div></div>
    <p class="note" style="font-size:13.5px;color:var(--ink-2)">${v.texto}</p>
    <div class="mini"><div><b>${m.enviados}</b><span>Enviados</span></div><div><b>${m.respostas}</b><span>Responderam</span></div><div><b>${m.interessados}</b><span>Interessados</span></div><div><b>${m.pedidos}</b><span>Orçamentos</span></div></div>
    <button type="button" class="abrir" data-ir="visao:${k}">Abrir ${v.nome.toLowerCase()} <i class="ti ti-arrow-right" aria-hidden="true"></i></button></section>`;
}

/* ---------- telas (reativação) ---------- */
/* Reativação por período: mês do envio, ou a data planejada do disparo ainda não enviado. */
const mesFid = (d) => dataEnvio(d) || d.data || "";
const fidDoMes = (ds, mes) => ds.filter((d) => !mes || mesFid(d).startsWith(mes));
const baseFid = (ds, mes, m, universo) => { const ant = mes ? fidDoMes(universo, mesAnterior(mes)) : []; const tam = (ls) => ls.reduce((a, d) => a + (tamFid(d) || 0), 0);
  const tamanho = tam(ds); return { tamanho, sub: [`${ds.length} disparo(s)`, vsMes(mes, tamanho, ant.length ? tam(ant) : null)].filter(Boolean).join(" · ") }; };
function telaInicio() {
  cab("Reativação", "Quem já cotou na plataforma recebe e-mail e WhatsApp com novas ofertas, em duas visões: por produto (outras opções do que cotou) e por segmento (o que o segmento dele costuma usar).");
  const mesesFid = mesesDe(state.disparos.map(mesFid)); const mes = mesesFid.includes(state.fidMes) ? state.fidMes : "";
  const dsMes = fidDoMes(state.disparos, mes);
  const total = somar(dsMes.map((d) => metricasDisparo(d).geral));
  const rel = state.downloads && window.XLSX ? painel("h-rel", "ti-file-spreadsheet", "Relatório mensal", "", `<p class="note">Disparos enviados no mês, resultados por canal e as respostas recebidas, em Excel.</p>
      <div class="relatorio"><label for="mesRel">Mês <select id="mesRel">${meses().map((m, i) => `<option value="${m}"${i === 0 ? " selected" : ""}>${nomeMes(m)}</option>`).join("")}</select></label>
      <button type="button" class="btn" data-relatorio="1"><i class="ti ti-download" aria-hidden="true"></i>Baixar relatório</button></div><span class="note" id="relMsg"></span>`) : "";
  return `<div class="pilha">
    ${state.disparos.length ? periodoSel("fidMes", mes, mesesFid, "Mostra só os disparos do mês escolhido (mês do envio, ou a data planejada de quem ainda não enviou): tamanho da base, envios, respostas e orçamentos, e o funil. As visões continuam com todos os disparos.") : ""}
    ${secao("h-tot", "ti-chart-bar", mes ? "Disparos do período" : "Todos os disparos", `${mes ? nomeMes(mes) + " · " : ""}${dsMes.length} disparo(s)`, kpis(total, baseFid(dsMes, mes, total, state.disparos)))}
    ${secao("h-vis", "ti-arrows-split", "As duas visões", "Cada disparo segue uma das duas", `<div class="frentes">${cardVisao("produto")}${cardVisao("necessidade")}</div>`)}
    <div class="grade-2">${painel("h-ff", "ti-filter", "Funil da reativação", mes ? `As duas visões · ${nomeMes(mes)}` : "As duas visões somadas", funil(fidEtapas(total), "var(--f-fid)"))}${rel}</div>
  </div>`;
}
function telaVisao(k) {
  const v = VISOES[k]; if (!v) return telaInicio();
  cab(`Reativação · ${v.nome}`, v.texto);
  const todosV = state.disparos.filter((d) => visaoDe(d) === k);
  const mesesV = mesesDe(todosV.map(mesFid)); const mes = mesesV.includes(state.fidMes) ? state.fidMes : "";
  const ds = fidDoMes(todosV, mes).sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  const m = somar(ds.map((d) => metricasDisparo(d).geral));
  const pastas = [...state.pastas].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  const matrizes = pastas.map((p) => (k === "produto" ? matrizProduto(p) : matrizNecessidade(p))).filter(Boolean);
  const novoBtn = state.podeEditar ? `<button type="button" class="btn" data-ir="fid-novo:${k}"><i class="ti ti-plus" aria-hidden="true"></i>Novo disparo</button>` : "";
  return `<div class="pilha">
    ${novoBtn ? `<div class="acoes">${novoBtn}<button type="button" class="btn secundario" data-claude="reat:${k}"><i class="ti ti-sparkles" aria-hidden="true"></i>Pedir à IA o disparo</button>${ds.length ? `<button type="button" class="btn secundario" data-rolar="h-vd"><i class="ti ti-list" aria-hidden="true"></i>Ver os disparos (${ds.length})</button>` : ""}<span class="note">Registre aqui cada disparo, com a data, a base e os números. Para montar um novo, o Pedir à IA junta a estratégia, os disparos anteriores e as regras do time.</span></div>` : ""}
    ${todosV.length ? periodoSel("fidMes", mes, mesesV, "Mostra só os disparos do mês escolhido (mês do envio, ou a data planejada de quem ainda não enviou): tamanho da base, envios, respostas, orçamentos e a lista de disparos.") : ""}
    ${secao("h-vr", "ti-chart-bar", "Resultado", `${mes ? nomeMes(mes) + " · " : ""}${ds.length} disparo(s) ${v.nome.toLowerCase()}`, kpis(m, baseFid(ds, mes, m, todosV)))}
    ${secao("h-vd", "ti-send", "Disparos", ds.length ? `${ds.length} disparo(s) · abra um para ver ou atualizar os números` : "", ds.length ? listaDisparos(ds) : vazio("ti-send-off", `Nenhum disparo ${v.nome.toLowerCase()} ainda.`, state.podeEditar ? "Use “Novo disparo” para registrar o primeiro." : "O primeiro disparo aparece aqui quando for registrado."), (ds.length ? seletorVista() : "") + novoBtn)}
    ${secao("h-vo", "ti-target", "O que oferecer", k === "produto" ? "O tipo que o lead cotou sai da oferta" : "Por segmento da empresa", matrizes.join("") || vazio("ti-list-search", "Nenhuma lista de oferta cadastrada ainda."))}
  </div>`;
}
function telaPasta(id) {
  const p = state.pastas.find((x) => x.id === id); if (!p) return telaInicio();
  cab(p.nome, p.descricao || "");
  const ds = state.disparos.filter((d) => d.pasta === id).sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.numero || 0) - (a.numero || 0));
  return `<div class="pilha">
    ${secao("h-pr", "ti-chart-bar", "Resultado da pasta", "", kpis(metricasPasta(p)))}
    ${p.estrategia?.length ? secao("h-est", VISOES.produto.ico, "Por produto: o que oferecer", "O tipo que o lead cotou sai da oferta", matrizProduto(p)) : ""}
    ${p.necessidade?.length ? secao("h-nec", VISOES.necessidade.ico, "Por segmento: o que oferecer", "Por segmento da empresa", matrizNecessidade(p)) : ""}
    ${secao("h-ds", "ti-send", "Disparos", `${ds.length} disparo(s)`, `<div class="grid-cards">${ds.map(cardDisparo).join("") || vazio("ti-send-off", "Nenhum disparo nesta pasta ainda.")}</div>`)}
  </div>`;
}
function telaDisparo(id) {
  const d = state.disparos.find((x) => x.id === id); if (!d) return telaInicio();
  const p = pastaDe(d) || {};
  if (d.manual) return telaFidManual(d, p);
  cab(`${p.nome ? p.nome + " · " : ""}${d.nome}`, d.produto ? `Produto: ${d.produto}` : "");
  const mm = metricasDisparo(d); const cl = classesBloco(d);
  const fun = painel("h-fg", "ti-filter", "Funil do disparo", "E-mail e WhatsApp juntos", funil(fidEtapas(mm.geral), "var(--f-fid)"));
  return `<div class="pilha">
    <dl class="ficha">
      <div><dt>Situação</dt><dd>${situacao(d)}</dd></div>
      <div><dt>Visão</dt><dd>${chipVisao(d)}</dd></div>
      <div><dt>Período da base</dt><dd>${d.periodo_inicio ? `Cotações de ${fmtData(d.periodo_inicio)} a ${fmtData(d.periodo_fim)}` : esc(d.base || "")}</dd></div>
      ${d.leads_base ? `<div><dt>Leads na base</dt><dd>${d.leads_base} encontrados · ${d.fora || 0} ficaram fora</dd></div>` : ""}
      <div><dt>Canais</dt><dd>${d.email || 0} por e-mail · ${d.whatsapp || 0} por WhatsApp</dd></div>
      <div class="largo"><dt>Cartas</dt><dd>${esc(d.carta || "")}</dd></div>
      ${d.criterio ? `<div class="largo"><dt>Critério</dt><dd>${esc(d.criterio)}</dd></div>` : ""}
    </dl>
    ${state.podeEditar && (mm.email.total || d.email) ? blocoEnvioEmail(d, mm) : ""}
    ${state.downloads && window.XLSX ? `<div class="acoes">
      ${d.campanha && window.ExcelJS ? `<button type="button" class="btn" data-campanha="${esc(d.id)}"><i class="ti ti-download" aria-hidden="true"></i>Baixar campanha</button>` : ""}
      ${state.leadsOk ? `<button type="button" class="btn secundario" data-baixar="${esc(d.id)}"><i class="ti ti-file-spreadsheet" aria-hidden="true"></i>Baixar base em Excel</button>` : ""}
      <span class="note" id="dlMsg">Campanha: lista de WhatsApp pronta para enviar, lista de e-mail e textos. Base: critérios, destino de cada lead e respostas até agora.</span></div>` : ""}
    ${secao("h-res", "ti-chart-bar", "Resultado", "", kpis(mm.geral))}
    ${cl ? `<div class="grade-2 igual">${fun}${cl}</div>` : fun}
    ${secao("h-fun", "ti-mail", "Funil do e-mail", "Copie da tela de Analytics do BillionMail: o Success e os percentuais, como aparecem", funilEmail(d, mm.email))}
    ${secao("h-can", "ti-arrows-split-2", "E-mail × WhatsApp", "Percentuais sobre os enviados em cada canal", canais(mm))}
    <section>${blocoLeads(d)}</section></div>`;
}

/* Base de disparo, como no Cold mail: o link colado no formulário ou, quando a base foi gravada no painel
   (coleção bases, só para operadores), o Excel gerado na hora com os critérios e o destino de cada lead. */
function baseDisparo(d) {
  if (d.base_link && /^https?:\/\//.test(d.base_link)) return `<div><dt>Base de disparo</dt><dd><a href="${esc(d.base_link)}" target="_blank" rel="noopener">Abrir a base</a></dd></div>`;
  if (state.bases[d.id]?.linhas?.length && state.downloads && window.XLSX) return `<div><dt>Base de disparo</dt><dd><button type="button" class="linkbtn" data-baixar="${esc(d.id)}" title="Baixa a base em Excel">Abrir a base</button></dd></div>`;
  return "";
}

/* Ficha de um disparo lançado no painel: os números vêm do formulário (não há lista de leads). */
function telaFidManual(d, p) {
  cab(`${p.nome ? p.nome + " · " : ""}${d.nome}`, d.segmento ? `Segmento: ${d.segmento}` : d.carta || "");
  const mm = metricasDisparo(d); const w = d.retorno?.whatsapp || {};
  return `<div class="pilha">
    <dl class="ficha">
      <div><dt>Situação</dt><dd>${situacao(d)}</dd></div>
      <div><dt>Visão</dt><dd>${chipVisao(d)}</dd></div>
      ${d.segmento ? `<div><dt>Segmento</dt><dd>${esc(d.segmento)}</dd></div>` : ""}
      <div><dt>Data do disparo</dt><dd>${d.data ? fmtData(d.data) : "Sem data"}</dd></div>
      <div><dt>Período da base</dt><dd>${periodoBase(d) ? `Cotações de ${periodoBase(d)}` : `<span class="note">Não informado${state.podeEditar ? " · lance em Editar disparo" : ""}</span>`}</dd></div>
      ${d.remetente ? `<div><dt>Remetente</dt><dd>${esc(d.remetente)}</dd></div>` : ""}
      ${baseDisparo(d)}
      <div><dt>Canais</dt><dd>${num(d.base_limpa_email) ?? 0} por e-mail · ${mm.whatsapp.total} por WhatsApp</dd></div>
      ${d.carta || d.carta_texto ? `<div class="largo"><dt>Carta</dt><dd>${d.carta ? `Assunto: ${esc(d.carta)}` : ""}${d.carta_texto ? `<details class="carta-env"${d.carta ? ' style="margin-top:6px"' : ""}><summary>Ver a carta</summary><div class="carta-txt">${esc(String(d.carta_texto).trim())}</div></details>` : ""}</dd></div>` : ""}
      ${arvTrilha(d) ? `<div class="largo"><dt>Classificação da carta</dt><dd>${esc(arvTrilha(d))}</dd></div>` : ""}
      ${d.obs ? `<div class="largo"><dt>Observação</dt><dd>${esc(d.obs)}</dd></div>` : ""}
    </dl>
    ${state.podeEditar ? `<div class="acoes"><button type="button" class="btn" data-ir="fid-editar:${esc(d.id)}"><i class="ti ti-pencil" aria-hidden="true"></i>Editar disparo e números</button><span class="note">Os números mudam com o tempo: volte aqui para atualizar as respostas e os orçamentos.</span></div>` : ""}
    ${secao("h-res", "ti-chart-bar", "Resultado", "E-mail e WhatsApp juntos", kpis(mm.geral))}
    ${painel("h-fg", "ti-filter", "Funil do disparo", "E-mail e WhatsApp juntos", funil(fidEtapas(mm.geral), "var(--f-fid)"))}
    ${secao("h-fun", "ti-mail", "Funil do e-mail", "Copie da tela de Analytics do BillionMail: o Success e os percentuais, como aparecem", funilEmail(d, mm.email))}
    ${state.podeEditar ? secao("h-orf", "ti-file-invoice", "Orçamentos do e-mail", `${orcsDoEnvio(d.id).length} registrado(s) · entram na tela Orçamentos`, fidOrcAbreFecha(d)) : ""}
    ${secao("h-can", "ti-arrows-split-2", "E-mail × WhatsApp", "Percentuais sobre os enviados em cada canal", canais(mm))}
    ${blocoFidZap(d)}
  </div>`;
}
/* Orçamentos do e-mail do disparo da Reativação: o mesmo registro do Cold mail (coleção orcamentos, envio = id do disparo).
   Enquanto há linhas sem salvar (data-sujo), os dados que chegam do banco não redesenham a página. */
const fidOrcNome = (d) => `Reativação · ${d.segmento || pastaDe(d)?.nome || d.nome || ""}`;
const fidOrcSujo = () => $("fidOrcForm")?.dataset.sujo === "1";
/* O bloco começa fechado, para a página não ficar carregada; fica aberto enquanto se mexe nele (state.fidOrcAberto = id do disparo). */
function fidOrcAbreFecha(d) {
  const n = orcsDoEnvio(d.id).length; const aberto = state.fidOrcAberto === d.id;
  return `<details class="fid-orc" data-disparo="${esc(d.id)}"${aberto ? " open" : ""}><summary class="btn secundario">
    <span class="so-fechado"><i class="ti ti-chevron-down" aria-hidden="true"></i>${n ? `Ver os orçamentos (${n})` : "Registrar orçamento"}</span>
    <span class="so-aberto"><i class="ti ti-chevron-up" aria-hidden="true"></i>Fechar os orçamentos</span></summary>${fidOrcForm(d)}</details>`;
}
function fidOrcForm(d) {
  if (state.orcErro) return orcBloco(d.id, true);
  return `<form id="fidOrcForm" data-disparo="${esc(d.id)}" novalidate>${orcBloco(d.id, true)}
    <div class="acoes" style="margin-top:12px"><button type="submit" class="btn" id="fidOrcSalvar"><i class="ti ti-device-floppy" aria-hidden="true"></i>Salvar orçamentos</button><span class="note" id="fidOrcMsg" role="status"></span></div></form>`;
}
async function salvarFidOrc(form) {
  const id = form.dataset.disparo; const d = state.disparos.find((x) => x.id === id); if (!d || !db || !state.podeEditar) return;
  const msg = $("fidOrcMsg"); const aviso = (t, e) => { if (msg) { msg.textContent = t; msg.classList.toggle("err", !!e); } };
  const orcs = orcDoForm(); const tirar = (form.dataset.orcTirar || "").split(",").filter(Boolean);
  if (!orcs.length && !tirar.length) return aviso("Adicione um orçamento antes de salvar.", true);
  /* Número já marcado na Lista do WhatsApp deste disparo não fica como E-mail: contaria duas vezes. */
  const zl = czDoFid(id); const naLista = new Set(zl && state.czOk ? state.czLeads.filter((l) => l.disparo === zl.id && l.orcamento).flatMap(idsDoLead) : []);
  const emDobro = [...new Set(orcs.filter((o) => o.canal !== "whatsapp").flatMap((o) => idsDe(o.id_orcamento)).filter((i) => naLista.has(i)))];
  if (emDobro.length) return aviso(`Nada foi salvo: ${emDobro.length > 1 ? "os orçamentos " + emDobro.join(", ") + " já estão marcados" : "o orçamento " + emDobro[0] + " já está marcado"} na Lista do WhatsApp deste disparo. Troque o Canal para WhatsApp, para contar uma vez só, ou tire a marcação na Lista.`, true);
  const repet = cmRepetidos(orcs, id, tirar, zl?.id);
  if (repet.length && !confirmaRepetido(repet)) return aviso("Nada foi salvo. Confira o orçamento que pode estar repetido.", true);
  const agora = new Date().toISOString(); const btn = $("fidOrcSalvar"); if (btn) btn.disabled = true;
  /* Número do e-mail: sobe com os orçamentos de E-mail registrados e desce quando um sai do bloco ou vira WhatsApp. */
  const atual = num(d.retorno?.email?.pedidos) || 0; const antes = orcsEmailDoEnvio(id).length; const depois = orcs.filter((o) => o.canal !== "whatsapp").length;
  const nOrc = Math.max(depois, atual - Math.max(0, antes - depois));
  try {
    const lote = db.batch(); const salvos = [];
    orcs.forEach((o, j) => {
      const oid = o._id || `orc-${Date.now().toString(36)}-${j}`; const x = { frente: "reativacao", envio: id, fornecedor: fidOrcNome(d), atualizado_em: agora };
      ORC_CAMPOS.forEach(([c]) => (x[c] = o[c])); if (!o._id) x.criado_em = agora;
      lote.set(db.collection("orcamentos").doc(oid), x, { merge: true }); salvos.push({ _id: oid, ...x });
    });
    tirar.forEach((oid) => lote.delete(db.collection("orcamentos").doc(oid)));
    if (nOrc !== atual) lote.update(db.collection("disparos").doc(id), { "retorno.email.pedidos": nOrc, atualizado_em: agora });
    await lote.commit();
    state.orcs = [...(state.orcs || []).filter((o) => !tirar.includes(o._id) && !salvos.some((x) => x._id === o._id)), ...salvos];
    if (nOrc !== atual) d.retorno = { ...(d.retorno || {}), email: { ...(d.retorno?.email || {}), pedidos: nOrc } };
    render();
    const m2 = $("fidOrcMsg"); if (m2) m2.textContent = `Orçamentos salvos (${orcs.length}).`;
  } catch (e) {
    if (btn) btn.disabled = false;
    aviso(semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}
/* Lista do WhatsApp do disparo da Reativação: a mesma lista do ColdZap (lead a lead), ligada ao disparo pelo fid_disparo. */
function blocoFidZap(d) {
  const z = czDoFid(d.id);
  if (!z) return czPodeCriar() ? secao("h-fz", "ti-brand-whatsapp", "Lista do WhatsApp", "", `<div class="analise-nota"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i><span>Os leads deste disparo que vão pelo WhatsApp ainda não estão no painel. Suba a planilha do WhatsApp e marque o envio, a resposta e o orçamento lead a lead, como no ColdZap. Os números do WhatsApp do disparo passam a vir da lista. <button type="button" class="linkbtn" data-ir="fidzap:${esc(d.id)}">Subir a lista do WhatsApp</button></span></div>`) : "";
  const m = czMetricas(z);
  const acoes = [czPodeCriar() ? `<button type="button" class="btn secundario" data-ir="fidzap:${esc(d.id)}"><i class="ti ti-pencil" aria-hidden="true"></i>Editar lista ou acrescentar leads</button>` : "",
    state.downloads && window.XLSX && state.czOk ? `<button type="button" class="btn secundario" data-czbaixar="${esc(z.id)}"><i class="ti ti-file-spreadsheet" aria-hidden="true"></i>Baixar lista em Excel</button><span class="note" id="czMsg"></span>` : ""].join("");
  return `${secao("h-fz", "ti-brand-whatsapp", "Lista do WhatsApp", `${z.data ? "envio em " + fmtData(z.data) : "sem data de envio"}${z.remetente ? " · envia " + esc(z.remetente) : ""}`,
      `<div class="pilha" style="gap:14px">${acoes ? `<div class="acoes">${acoes}</div>` : ""}${painel("h-fzp", "ti-progress-check", "Andamento dos envios", `${m.enviados + m.nao_existe} de ${m.total} tratados`, `<div class="cz">${czProgresso(m)}</div>`)}</div>`)}
    <section>${blocoCzLeads(z)}</section>`;
}
/* Período da base: as datas das cotações que entraram na base do disparo (periodo_inicio e periodo_fim). */
const periodoBase = (d) => (d && (d.periodo_inicio || d.periodo_fim) ? `${d.periodo_inicio ? fmtData(d.periodo_inicio) : "?"} a ${d.periodo_fim ? fmtData(d.periodo_fim) : "?"}` : "");
/* Bases já usadas no mesmo produto ou segmento, para não mandar de novo para os mesmos leads. Avisa quando o período se cruza. */
function basesUsadas(id, visao, pasta, seg, ini, fim) {
  const s = String(seg || "").trim().toLowerCase(); const onde = visao === "produto" ? "neste produto" : "neste segmento";
  if (visao === "produto" ? !pasta : !s) return "";
  const ds = state.disparos.filter((x) => x.id !== id && visaoDe(x) === visao && (visao === "produto" ? x.pasta === pasta : String(x.segmento || "").trim().toLowerCase() === s))
    .sort((a, b) => String(a.enviado_em || a.data || "").localeCompare(String(b.enviado_em || b.data || "")));
  if (!ds.length) return `<i class="ti ti-database" aria-hidden="true"></i> Nenhuma base usada ainda ${onde}.`;
  const cruza = ini && fim ? ds.filter((x) => x.periodo_inicio && x.periodo_fim && x.periodo_inicio <= fim && ini <= x.periodo_fim) : [];
  return `<i class="ti ti-database" aria-hidden="true"></i> <b>Bases já usadas ${onde}:</b> ${ds.map((x) => `${esc(x.nome)}${x.enviado_em || x.data ? " (" + fmtData(x.enviado_em || x.data) + ")" : ""}, ${periodoBase(x) ? "cotações de " + periodoBase(x) : "período não informado"}`).join(" · ")}${cruza.length ? `<br><b style="color:var(--bad)">O período se cruza com ${cruza.map((x) => esc(x.nome)).join(", ")}.</b> Tire da base quem já recebeu, para não mandar de novo para os mesmos leads.` : ""}`;
}
function fidBasesVivo() {
  const el = $("fidBasesUsadas"); const fm = $("fidForm"); if (!el || !fm) return;
  const g = (k) => ($("f_" + k)?.value || "").trim();
  const t = basesUsadas(fm.dataset.id || "", g("visao") === "necessidade" ? "necessidade" : "produto", g("pasta"), g("segmento"), g("periodo_inicio"), g("periodo_fim"));
  el.innerHTML = t; el.hidden = !t;
}
/* Novo disparo / editar: tudo o que o disparo lançado no painel guarda. */
function telaFidForm(id, visaoPre) {
  const novo = !id;
  const pastas = [...state.pastas].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  const d = novo ? { manual: true, visao: visaoPre === "necessidade" ? "necessidade" : "produto", pasta: pastas[0]?.id || "" } : state.disparos.find((x) => x.id === id);
  if (!d) { cab("Disparo", ""); return `<div class="empty">Este disparo não existe mais. <button type="button" class="linkbtn" data-ir="inicio">Voltar para a Reativação</button></div>`; }
  if (!d.manual) { cab(d.nome, ""); return `<div class="empty">Este disparo tem a lista de leads: o envio, as respostas e os orçamentos são marcados na ficha dele. <button type="button" class="linkbtn" data-ir="disparo:${esc(d.id)}">Abrir o disparo</button></div>`; }
  const vs = visaoDe(d);
  if (novo) d.nome = `Disparo ${state.disparos.filter((x) => visaoDe(x) === "produto" && x.pasta === d.pasta).length + 1}`;
  cab(novo ? "Novo disparo" : `Editar · ${d.nome}`, novo ? "Registre o disparo e os números. Se ele ainda não saiu, lance só a data e a base; os números entram depois, em Editar disparo." : "Atualize a base, os números do BillionMail e o retorno de cada canal.");
  const bm = d.bm || {}; const e = d.retorno?.email || {}; const w = d.retorno?.whatsapp || {}; const zf = novo ? null : czDoFid(d.id);
  const dis = state.podeEditar ? "" : " disabled"; const nI = ' min="0" step="1" inputmode="numeric"';
  const f = (k, rot, tipo, val, extra = "", cls = "") => `<label class="campo${cls}" for="f_${k}">${rot}<input type="${tipo}" id="f_${k}" value="${esc(val ?? "")}"${extra}${dis}></label>`;
  const pc = (k, rot) => f(k, rot, "text", bm[k] != null ? br(bm[k]) : "", ' inputmode="decimal" placeholder="ex.: 98,5"');
  const segs = [...new Set([...state.pastas.flatMap((x) => (x.necessidade || []).map((g) => (g.geral ? "Qualquer segmento" : g.segmento))), ...state.disparos.map((x) => x.segmento)].filter(Boolean))].sort();
  const wTem = [w.total, w.enviados, w.respostas, w.interessados, w.pedidos, w.sairam].some((x) => x != null && x !== "");
  const wModo = zf ? "" : !czPodeCriar() || wTem ? "numeros" : novo ? "planilha" : "nenhum";
  return `<form id="fidForm" class="form" data-id="${esc(id || "")}" data-wsel="${wModo}" novalidate>
    <fieldset><legend>Disparo</legend><div class="campos">
      <label class="campo" for="f_visao">Visão<select id="f_visao"${dis}>${Object.entries(VISOES).map(([k, v]) => `<option value="${k}"${vs === k ? " selected" : ""}>${v.nome}</option>`).join("")}</select></label>
      <label class="campo" for="f_pasta" id="campoPasta"${vs === "necessidade" ? " hidden" : ""}>Produto<select id="f_pasta"${dis}>${pastas.map((x) => `<option value="${esc(x.id)}"${d.pasta === x.id ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}<option value="__novo">Outro produto…</option></select></label>
      <label class="campo" for="f_pasta_nova" id="campoPastaNova" hidden>Nome do produto<input type="text" id="f_pasta_nova" autocomplete="off" placeholder="ex.: Caixa plástica"${dis}></label>
      <label class="campo" for="f_segmento" id="campoSeg"${vs === "necessidade" ? "" : " hidden"}>Segmento<input type="text" id="f_segmento" list="fidSegList" value="${esc(d.segmento || "")}" autocomplete="off" placeholder="ex.: Bebidas"${dis}></label>
      <datalist id="fidSegList">${segs.map((x) => `<option value="${esc(x)}"></option>`).join("")}</datalist>
      ${f("nome", "Nome do disparo", "text", d.nome, ' required autocomplete="off"')}
      ${f("data", "Data do disparo", "date", d.data)}
      ${f("remetente", "Remetente", "text", d.remetente)}
      ${f("periodo_inicio", "Base: cotações de", "date", d.periodo_inicio)}
      ${f("periodo_fim", "Base: cotações até", "date", d.periodo_fim)}
      ${(() => { const t = basesUsadas(id || "", vs, d.pasta, d.segmento, d.periodo_inicio, d.periodo_fim); return `<p class="note largo" id="fidBasesUsadas" style="margin:0;grid-column:1 / -1"${t ? "" : " hidden"}>${t}</p>`; })()}
      ${f("tamanho_base", "Tamanho da base", "number", d.tamanho_base, nI)}
      ${f("base_limpa_email", "Base limpa (e-mails)", "number", d.base_limpa_email, nI)}
      ${f("base_link", "Base de disparo (link)", "text", d.base_link, ' placeholder="Link da planilha da base"', " largo")}
      ${f("carta", "Carta ou assunto do e-mail", "text", d.carta, "", " largo")}
      <p class="note largo" style="margin:0;grid-column:1 / -1">${ARV_NOTA}</p>
      ${camposArvore("f_", d, dis)}
      <label class="campo largo" for="f_carta_texto">Texto da carta (opcional)<textarea id="f_carta_texto" rows="6" placeholder="Cole a carta como foi para o BillionMail, para ela entrar no Estudo das cartas"${dis}>${esc(d.carta_texto || "")}</textarea></label>
      ${camposMotivo("f_", d, dis)}
      <label class="campo largo" for="f_obs">Observação<textarea id="f_obs" rows="2"${dis}>${esc(d.obs || "")}</textarea></label>
    </div></fieldset>
    <fieldset><legend>E-mail · BillionMail</legend><p class="note" style="margin:0">Copie da tela de Analytics: o Success em quantidade e os percentuais como aparecem (aceita vírgula). Se o e-mail ainda não saiu, deixe em branco.</p><div class="campos">
      ${f("enviados", "Enviados (Success)", "number", bm.enviados, nI)}
      ${pc("delivered_pct", "Delivered %")}${pc("opened_pct", "Opened % (lido)")}${pc("clicked_pct", "Clicked %")}${pc("bounced_pct", "Bounced %")}
    </div></fieldset>
    <fieldset><legend>Retorno do e-mail</legend><div class="campos">
      ${f("e_respostas", "Respostas", "number", e.respostas, nI)}${f("e_interessados", "Interessados", "number", e.interessados, nI)}
      ${f("e_pedidos", "Orçamentos gerados", "number", e.pedidos, nI)}${f("e_sairam", "Pediram para sair", "number", e.sairam, nI)}
    </div></fieldset>
    ${zf ? `<fieldset><legend>WhatsApp</legend><p class="note" style="margin:0">Os números do WhatsApp vêm da lista de leads deste disparo (${czMetricas(zf).total} leads). Marque o envio, a resposta e o orçamento lead a lead na ficha do disparo.</p></fieldset>` : `<fieldset><legend>WhatsApp</legend>
      ${czPodeCriar() ? `<div class="dlg-tipos" role="group" aria-label="Como lançar o WhatsApp">${W_MODOS.map(([k, ic, rot]) => `<button type="button" class="btn secundario" data-wmodo="${k}" aria-pressed="${k === wModo}"${dis}><i class="ti ${ic}" aria-hidden="true"></i>${rot}</button>`).join("")}</div>` : ""}
      <p class="note" id="wNota" style="margin:${czPodeCriar() ? "10px" : "0"} 0 0">${W_NOTA[wModo]}</p><div class="campos" id="wNumeros"${wModo === "numeros" ? "" : " hidden"}>
      ${f("w_total", "Leads separados para o WhatsApp", "number", w.total, nI)}${f("w_enviados", "Enviados", "number", w.enviados, nI)}
      ${f("w_respostas", "Respostas", "number", w.respostas, nI)}${f("w_interessados", "Interessados", "number", w.interessados, nI)}
      ${f("w_pedidos", "Orçamentos gerados", "number", w.pedidos, nI)}${f("w_sairam", "Pediram para sair", "number", w.sairam, nI)}
    </div></fieldset>`}
    <div class="acoes">
      ${state.podeEditar ? `<button type="submit" class="btn" id="fidSalvar"><i class="ti ti-device-floppy" aria-hidden="true"></i><span id="fidSalvarRot">${rotuloSalvarFid(novo, wModo)}</span></button>` : ""}
      <button type="button" class="btn secundario" data-ir="${novo ? `visao:${vs}` : `disparo:${esc(id)}`}">Voltar</button>
      ${!novo && state.podeEditar ? `<span id="fidApagarBox"><button type="button" class="btn secundario" data-fid-apagar="${esc(id)}">Excluir disparo</button></span>` : ""}
      <span class="status-line" id="formMsg" role="status"></span>
    </div>
  </form>`;
}
/* WhatsApp do disparo lançado no painel: subir a planilha (a mesma tela do ColdZap, lead a lead), lançar só os totais, ou sem WhatsApp. */
const W_MODOS = [["planilha", "ti-file-spreadsheet", "Subir a planilha (como no ColdZap)"], ["numeros", "ti-123", "Lançar só os números"], ["nenhum", "ti-ban", "Não teve WhatsApp"]];
const W_NOTA = {
  planilha: "Ao registrar, o painel abre a tela de subir a planilha do WhatsApp, a mesma do ColdZap: data do envio, quem envia e o arquivo (o WhatsApp.xlsx). Depois, o envio, a resposta e o orçamento são marcados lead a lead, e os números do WhatsApp do disparo passam a vir da lista.",
  numeros: "Lance só os totais do WhatsApp, sem a lista de leads.",
  nenhum: "O disparo fica só com o e-mail.",
  "": "",
};
const rotuloSalvarFid = (novo, modo) => (modo === "planilha" ? (novo ? "Registrar e subir a planilha" : "Salvar e subir a planilha") : novo ? "Registrar disparo" : "Salvar alterações");
function aplicarWModo(modo) {
  const fm = $("fidForm"); if (!fm || !W_NOTA[modo]) return;
  fm.dataset.wsel = modo;
  document.querySelectorAll("[data-wmodo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.wmodo === modo ? "true" : "false"));
  const nums = $("wNumeros"); if (nums) nums.hidden = modo !== "numeros";
  const nota = $("wNota"); if (nota) nota.textContent = W_NOTA[modo];
  const rot = $("fidSalvarRot"); if (rot) rot.textContent = rotuloSalvarFid(!fm.dataset.id, modo);
}
/* Produto novo da Reativação Por produto: vira uma pasta (sem estratégia, que entra depois). Se já existir uma com o mesmo nome, usa ela. */
async function criarPasta(nome) {
  const limpo = nome.replace(/\s+/g, " ").trim();
  const ja = state.pastas.find((x) => String(x.nome || "").trim().toLowerCase() === limpo.toLowerCase()); if (ja) return ja.id;
  const slug = limpo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "produto";
  let id = "p-" + slug; let i = 2; while (state.pastas.some((x) => x.id === id)) id = `p-${slug}-${i++}`;
  const ordem = Math.max(0, ...state.pastas.map((x) => +x.ordem || 0)) + 1;
  const doc = { nome: maiuscula(limpo), ordem, criado_em: new Date().toISOString() };
  await db.collection("pastas").doc(id).set(doc);
  state.pastas.push({ id, ...doc });
  return id;
}
async function salvarFid(form) {
  if (!db || !state.podeEditar) return;
  const msg = $("formMsg"); const aviso = (t, e) => { msg.textContent = t; msg.classList.toggle("err", !!e); };
  const v = (k) => ($("f_" + k)?.value ?? "").trim();
  const n = (k) => { const x = v(k); return x === "" || isNaN(+x) ? null : Math.max(0, Math.round(+x)); };
  const pc = (k) => { const x = v(k).replace("%", "").replace(",", "."); return x === "" || isNaN(+x) ? null : Math.min(100, Math.max(0, Math.round(+x * 100) / 100)); };
  const visao = v("visao") === "necessidade" ? "necessidade" : "produto";
  if (visao === "produto" && !v("pasta")) return aviso("Escolha o produto do disparo.", true);
  if (visao === "produto" && v("pasta") === "__novo" && !v("pasta_nova")) { aviso("Escreva o nome do produto.", true); $("f_pasta_nova").focus(); return; }
  if (!v("nome")) { aviso("Dê um nome ao disparo (ex.: Disparo 2).", true); $("f_nome").focus(); return; }
  if (visao === "necessidade" && !v("segmento")) { aviso("Informe o segmento da base.", true); $("f_segmento").focus(); return; }
  if (v("periodo_inicio") && v("periodo_fim") && v("periodo_inicio") > v("periodo_fim")) { aviso("A data inicial das cotações da base está depois da data final.", true); $("f_periodo_inicio").focus(); return; }
  { const fa = faltaArvore("f_", lerArvore("f_")); if (fa) { aviso(fa, true); return; } }
  const agora = new Date().toISOString();
  const wModo = form.dataset.wsel || "numeros";
  const dados = {
    manual: true, visao, pasta: visao === "produto" ? v("pasta") : "", segmento: visao === "necessidade" ? v("segmento") : "", nome: v("nome"), data: v("data"),
    periodo_inicio: v("periodo_inicio"), periodo_fim: v("periodo_fim"), remetente: v("remetente"), carta: v("carta"), ...lerArvore("f_"), ...lerMotivo("f_"), carta_texto: v("carta_texto"), obs: v("obs"), tamanho_base: n("tamanho_base"), base_limpa_email: n("base_limpa_email"), base_link: v("base_link"),
    bm: { enviados: n("enviados"), delivered_pct: pc("delivered_pct"), opened_pct: pc("opened_pct"), clicked_pct: pc("clicked_pct"), bounced_pct: pc("bounced_pct") },
    retorno: {
      email: { respostas: n("e_respostas"), interessados: n("e_interessados"), pedidos: fidPedidos(form.dataset.id, n("e_pedidos")), sairam: n("e_sairam") },
      whatsapp: form.dataset.id && czDoFid(form.dataset.id) ? state.disparos.find((x) => x.id === form.dataset.id)?.retorno?.whatsapp || {}
        : wModo !== "numeros" ? {}
        : { total: n("w_total"), enviados: n("w_enviados"), respostas: n("w_respostas"), interessados: n("w_interessados"), pedidos: n("w_pedidos"), sairam: n("w_sairam") },
    },
    atualizado_em: agora,
  };
  const btn = $("fidSalvar"); if (btn) btn.disabled = true;
  try {
    if (visao === "produto" && dados.pasta === "__novo") dados.pasta = await criarPasta(v("pasta_nova"));
    let did = form.dataset.id;
    if (did) await db.collection("disparos").doc(did).update(dados);
    else { did = "fd-" + Date.now().toString(36); await db.collection("disparos").doc(did).set({ ...dados, criado_em: agora }); }
    const ex = state.disparos.find((x) => x.id === did);
    if (ex) Object.assign(ex, dados); else state.disparos.push({ id: did, ...dados, criado_em: agora });
    ir({ tipo: wModo === "planilha" && czPodeCriar() && !czDoFid(did) ? "fidzap" : "disparo", id: did }, true);
  } catch (e) {
    if (btn) btn.disabled = false;
    aviso(semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}
async function apagarFid(id, btn) {
  const d = state.disparos.find((x) => x.id === id); if (!d || !d.manual || !db) return;
  btn.disabled = true;
  try { await db.collection("disparos").doc(id).delete(); state.disparos = state.disparos.filter((x) => x.id !== id); ir({ tipo: "visao", id: visaoDe(d) }, true); }
  catch (e) { btn.disabled = false; const m = $("formMsg"); if (m) { m.textContent = "Não foi possível excluir agora."; m.classList.add("err"); } }
}

/* Funil do e-mail: os campos seguem a tela de Analytics do BillionMail (Success em quantidade; Delivered, Opened, Clicked e Bounced em %). */
function funilBm(d) {
  const bm = d.bm || {}; const env = +bm.enviados || 0;
  const q = (p) => (env && bm[p] != null && bm[p] !== "" ? Math.round((env * +bm[p]) / 100) : null);
  return { env, entregues: q("delivered_pct"), abertos: q("opened_pct"), cliques: q("clicked_pct"), bounces: q("bounced_pct") };
}
function funilEmail(d, me) {
  const bm = d.bm || {}; const f = funilBm(d);
  const campo = (k, pctCampo) => state.podeEditar
    ? `<span style="display:inline-flex;gap:4px;align-items:center"><input type="number" min="0" ${pctCampo ? 'max="100" step="0.01"' : 'step="1"'} inputmode="decimal" data-bm="${k}" data-disparo="${esc(d.id)}" id="bm-${k}" value="${bm[k] ?? ""}" placeholder="—" style="width:96px" aria-label="${k}">${pctCampo ? "%" : ""}</span>`
    : bm[k] != null ? `${br(bm[k])}${pctCampo ? "%" : ""}` : "—";
  const n = (x) => (x == null ? "—" : x);
  const ent = f.entregues;
  const ed = d.manual && state.podeEditar;
  const ret = (k, rot) => (ed ? `<input type="number" min="0" step="1" inputmode="numeric" data-ret="${k}" data-disparo="${esc(d.id)}" id="ret-${k}" value="${num(d.retorno?.email?.[k]) ?? ""}" placeholder="—" style="width:96px" aria-label="${rot} do e-mail">` : "");
  const linhas = [
    ["Tamanho da base", "", n(d.tamanho_base), "Leads encontrados no período"],
    ["Base limpa", "", n(d.base_limpa_email), "E-mails que foram para o disparo"],
    ["Enviados", campo("enviados"), n(f.env || null), "Send Statistics · Success"],
    ["Entregues", campo("delivered_pct", true), n(ent), "Delivered"],
    ["Abertos", campo("opened_pct", true), n(f.abertos), "Opened · é o % lido"],
    ["Cliques", campo("clicked_pct", true), n(f.cliques), "Clicked"],
    ["Bounce", campo("bounced_pct", true), n(f.bounces), "Bounced · e-mail que voltou"],
    ["Respostas", ret("respostas", "Respostas"), me.respostas, (ed ? "Respostas ao e-mail: digite o total" : d.manual ? "Lançadas em Editar disparo" : "Os leads do e-mail ficam na base, no botão de baixar") + (ent ? ` · ${br(pct(me.respostas, ent))}% dos entregues` : "")],
    ["Orçamentos", ret("pedidos", "Orçamentos"), me.pedidos, [ed ? "Digite o total, ou registre cada orçamento logo abaixo" : "", ent ? `${br(pct(me.pedidos, ent))}% dos entregues` : "", me.respostas ? `${br(pct(me.pedidos, me.respostas))}% das respostas` : ""].filter(Boolean).join(" · ") || "Orçamentos gerados pelas respostas"],
  ];
  const visual = f.env ? `<div class="painel">${funil([
    { nome: "Enviados", icone: "ti-send", v: f.env }, { nome: "Entregues", icone: "ti-mail-check", v: ent || 0 },
    { nome: "Abertos", icone: "ti-mail-opened", v: f.abertos || 0 }, { nome: "Cliques", icone: "ti-click", v: f.cliques || 0 },
    { nome: "Respostas", icone: "ti-message-circle", v: me.respostas }, { nome: "Orçamentos", icone: "ti-file-invoice", v: me.pedidos },
  ], "var(--f-fid)")}</div>` : "";
  return `<div class="pilha" style="gap:14px">${visual}<div class="tbl-wrap"><table><thead><tr><th>Etapa</th><th>Lançar</th><th>Quantidade</th><th>Onde achar / taxa</th></tr></thead><tbody>${linhas.map(([a, b, c, t]) =>
    `<tr><td><b>${a}</b></td><td class="num">${b}</td><td class="num">${c}</td><td class="note">${t}</td></tr>`).join("")}</tbody></table></div></div>`;
}

/* Respostas e orçamentos do e-mail digitados no funil (disparo lançado no painel). O total de orçamentos nunca fica
   abaixo dos orçamentos registrados no bloco "Orçamentos do e-mail". */
const fidPedidos = (id, v) => { const nDet = id ? orcsEmailDoEnvio(id).length : 0; return nDet && (v ?? 0) < nDet ? nDet : v; };
async function salvarRet(el) {
  const id = el.dataset.disparo; const d = state.disparos.find((x) => x.id === id); if (!d || !db || !state.podeEditar) return;
  const k = el.dataset.ret === "pedidos" ? "pedidos" : "respostas";
  let v = el.value === "" ? null : Math.max(0, Math.round(+el.value)); if (k === "pedidos") v = fidPedidos(id, v);
  el.disabled = true;
  try {
    await db.collection("disparos").doc(id).update({ [`retorno.email.${k}`]: v, atualizado_em: new Date().toISOString() });
    d.retorno = { ...(d.retorno || {}), email: { ...(d.retorno?.email || {}), [k]: v } };
    if (fidOrcSujo()) { el.disabled = false; el.value = v ?? ""; } else render();
  } catch (e) { el.disabled = false; el.setCustomValidity("Não foi possível salvar"); el.reportValidity(); }
}
async function salvarBm(el) {
  const id = el.dataset.disparo; const d = state.disparos.find((x) => x.id === id); if (!d || !db) return;
  const ehPct = el.dataset.bm.endsWith("_pct");
  const v = el.value === "" ? null : ehPct ? Math.min(100, Math.max(0, Math.round(+el.value * 100) / 100)) : Math.max(0, Math.round(+el.value));
  const bm = { ...(d.bm || {}), [el.dataset.bm]: v };
  el.disabled = true;
  try { await db.collection("disparos").doc(id).update({ bm }); d.bm = bm; render(); }
  catch (e) { el.disabled = false; el.setCustomValidity("Não foi possível salvar"); el.reportValidity(); }
}

/* Leads do WhatsApp do disparo com os filtros da tela (busca e resposta), por dia e empresa.
   Os do e-mail não aparecem na tela (pedido dela em 09/12): ficam na base, no botão de baixar, e continuam contando nos números. */
const fidWaDo = (id) => state.leads.filter((l) => l.disparo === id && l.canal === "whatsapp");
function fidFiltrados(id) {
  const q = state.busca.trim().toLowerCase();
  return fidWaDo(id).filter((l) => (!state.status || (l.status || "aguardando") === state.status) &&
      (!q || [l.empresa, l.nome, l.email, l.celular].some((v) => (v || "").toLowerCase().includes(q))))
    .sort((a, b) => (a.dia || "").localeCompare(b.dia || "") || (a.empresa || a.nome || "").localeCompare(b.empresa || b.nome || ""));
}
/* Seleção em massa: só os leads do WhatsApp têm envio lead a lead (o e-mail é marcado de uma vez no "Envio do e-mail"). */
const fidWhats = (ls) => ls.filter((l) => l.canal === "whatsapp").map((l) => l._id);
function barraFidSel(ls) {
  const ws = fidWhats(ls); const n = ws.filter((id) => state.fidSel.has(id)).length;
  return `<label class="check sel-todos"><input type="checkbox" id="fidSelTodos"${ws.length && n === ws.length ? " checked" : ""}> Selecionar todos do WhatsApp (${ws.length})</label>
    ${n ? `<span class="note"><b>${n}</b> selecionado(s)</span>
      <button type="button" class="btn" data-fid-sel="1"><i class="ti ti-send" aria-hidden="true"></i>Marcar como enviados</button>
      <button type="button" class="btn secundario" data-fid-sel="0"><i class="ti ti-arrow-back-up" aria-hidden="true"></i>Não enviado</button>`
      : ajuda("Marque os leads do WhatsApp na primeira coluna, ou selecione todos, para marcar o envio de uma vez. O e-mail é marcado no Envio do e-mail, no topo da página.")}`;
}
function atualizarFidSel() {
  const r = state.rota; if (r.tipo !== "disparo") return;
  const ls = fidFiltrados(r.id); const ws = fidWhats(ls); const n = ws.filter((id) => state.fidSel.has(id)).length;
  const bar = $("fidSelBar"); if (bar) bar.innerHTML = barraFidSel(ls);
  ["fidSelTh", "fidSelTodos"].forEach((k) => { const c = $(k); if (c) { c.checked = ws.length > 0 && n === ws.length; c.indeterminate = n > 0 && n < ws.length; } });
  document.querySelectorAll("[data-fidsel]").forEach((c) => { c.checked = state.fidSel.has(c.dataset.fidsel); });
}
async function aplicarFidSel(enviado) {
  const r = state.rota; if (!db || r.tipo !== "disparo") return;
  const id = r.id;
  const alvo = fidFiltrados(id).filter((l) => l.canal === "whatsapp" && state.fidSel.has(l._id) && !!l.enviado !== enviado);
  if (!alvo.length) { state.fidSel.clear(); renderLeadsSomente(); return avisar("Os leads selecionados já estavam assim."); }
  document.querySelectorAll("[data-fid-sel]").forEach((b) => { b.disabled = true; });
  const agora = new Date().toISOString();
  try {
    const lote = db.batch();
    alvo.forEach((l) => lote.update(db.collection("leads").doc(l._id), { enviado, enviado_em: enviado ? agora : "", atualizado_em: agora }));
    await lote.commit();
    alvo.forEach((l) => Object.assign(l, { enviado, enviado_em: enviado ? agora : "" }));
    const d = state.disparos.find((x) => x.id === id);
    if (d) { try { await db.collection("disparos").doc(id).update({ metricas: metricasDisparo(d) }); } catch (e) {} }
    state.fidSel.clear(); render(); avisar(`${alvo.length} lead(s) do WhatsApp marcados como ${enviado ? "enviados" : "não enviados"}.`);
  } catch (e) {
    document.querySelectorAll("[data-fid-sel]").forEach((b) => { b.disabled = false; });
    if (semPermissao(e)) { state.podeEditar = false; return avisar("Você tem acesso só de leitura a este painel.", true); }
    avisar("Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}

function blocoLeads(d) {
  if (!state.leadsOk) return `<div class="empty">A lista de leads fica visível só para quem opera os disparos.</div>`;
  const todos = fidWaDo(d.id);
  if (!todos.length) return `<div class="empty">Este disparo não tem leads do WhatsApp. Os leads do e-mail estão na base, no botão de baixar.</div>`;
  const ls = fidFiltrados(d.id); const ed = state.podeEditar; const ws = fidWhats(ls);
  const sel = ed && ws.length; const nSel = ws.filter((x) => state.fidSel.has(x)).length;
  const dis = state.podeEditar ? "" : " disabled";
  const linhas = ls.map((l) => {
    const st = l.status || "aguardando";
    return `<tr data-id="${esc(l._id)}">
      ${sel ? `<td class="sel">${l.canal === "whatsapp" ? `<input type="checkbox" data-fidsel="${esc(l._id)}" aria-label="Selecionar ${esc(l.empresa || l.nome || "lead")}"${state.fidSel.has(l._id) ? " checked" : ""}>` : ""}</td>` : ""}
      <td><div class="who"><b>${esc(l.empresa || l.nome || "Sem nome")}</b><small>${esc(l.empresa ? l.nome : "")}${l.empresa && l.nome && l.celular ? " · " : ""}${esc(l.celular || "")}</small></div></td>
      <td style="white-space:nowrap">${esc(l.dia || "")}</td>
      <td><div class="pedido" title="${esc(l.o_que_pediu || "")}">${esc(l.o_que_pediu || "")}</div><span class="note">cotou em ${fmtData(l.cotou_em)}</span></td>
      <td>${linkWa(l.numero_whatsapp, l.whatsapp_msg)}</td>
      <td><label class="check"><input type="checkbox" data-f="enviado" id="env-${esc(l._id)}"${l.enviado ? " checked" : ""}${dis}> Enviado</label></td>
      <td><select data-f="status" id="st-${esc(l._id)}" class="st-${st}" aria-label="Resposta"${dis}>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === st ? " selected" : ""}>${v}</option>`).join("")}</select></td>
      <td><label class="check"><input type="checkbox" data-f="pedido_cadastrado" id="ped-${esc(l._id)}"${l.pedido_cadastrado ? " checked" : ""}${dis}> Sim</label></td>
      <td><input type="text" class="obs" data-f="obs" id="obs-${esc(l._id)}" value="${esc(l.obs || "")}" placeholder="Anotação"${dis}></td></tr>`;
  }).join("");
  return `<details class="leads" id="leadsDet"${state.leadsAberto ? " open" : ""}><summary><span><i class="ti ti-brand-whatsapp" aria-hidden="true"></i> Leads do WhatsApp</span> <span class="note" style="font:400 13px var(--body)">${todos.length} leads · abra a conversa e marque o envio e a resposta</span></summary>
    <div class="leads-body">
      ${sel ? `<div class="selecao" id="fidSelBar">${barraFidSel(ls)}</div>` : ""}
      <div class="filters">
        <input type="search" id="busca" value="${esc(state.busca)}" placeholder="Buscar por empresa, nome ou celular" aria-label="Buscar lead">
        <select id="fStatus" aria-label="Filtrar resposta"><option value="">Todas as respostas</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${state.status === k ? " selected" : ""}>${v}</option>`).join("")}</select>
      </div>
      <div class="status-line" id="statusLine" role="status"></div>
      ${ls.length ? `<div class="tbl-wrap"><table><thead><tr>${sel ? `<th class="sel"><input type="checkbox" id="fidSelTh" aria-label="Selecionar todos os leads do WhatsApp"${nSel && nSel === ws.length ? " checked" : ""}></th>` : ""}<th>Lead</th><th>Dia</th><th>O que pediu</th><th>Mensagem</th><th>Envio</th><th>Resposta</th><th>Orçamento</th><th>Observação</th></tr></thead><tbody>${linhas}</tbody></table></div>` : `<div class="empty">Nenhum lead com esses filtros.</div>`}
    </div></details>`;
}

/* ---------- Institucional: disparos por segmento, uma linha por disparo ---------- */
function instCalc(d) {
  const bm = d.bm || {}; const env = num(bm.enviados) || 0;
  const q = (k) => (env && num(bm[k]) != null ? Math.round((env * num(bm[k])) / 100) : 0);
  return { env, entregues: q("delivered_pct"), abertos: q("opened_pct"), cliques: q("clicked_pct"), bounces: q("bounced_pct"),
    respostas: num(d.respostas) || 0, orcamentos: num(d.orcamentos) || 0, base: num(d.tamanho_base) || 0, limpa: num(d.base_limpa) || 0 };
}
function instSomar(lista) {
  const s = { n: lista.length, env: 0, entregues: 0, abertos: 0, cliques: 0, bounces: 0, respostas: 0, orcamentos: 0, base: 0, limpa: 0 };
  lista.forEach((d) => { const c = instCalc(d); Object.keys(c).forEach((k) => (s[k] += c[k])); });
  return s;
}
function instKpis(s, base) {
  return kpiGrid([
    ["Disparos", s.n, base ? (s.env ? `${s.env} e-mails enviados` : "sem números do BillionMail ainda") : `${s.limpa} e-mails na base limpa`, false, "ti-send"],
    ...(base ? [["Tamanho da base", base.tamanho, base.sub, false, "ti-users-group"],
      ["Base limpa", base.limpa, base.tamanho ? `${br(pct(base.limpa, base.tamanho))}% do tamanho da base` : "sem base no período", false, "ti-database", base.tamanho ? pct(base.limpa, base.tamanho) : null]] : []),
    ["Entregues", s.entregues, s.env ? `${br(pct(s.entregues, s.env))}% dos ${s.env} enviados` : "lance os números do BillionMail", false, "ti-mail-check", s.env ? pct(s.entregues, s.env) : null],
    ["% lido", `${br(pct(s.abertos, s.entregues))}%`, `${s.abertos} abertos`, false, "ti-mail-opened", s.entregues ? pct(s.abertos, s.entregues) : null],
    ["Cliques no link", s.cliques, `${br(pct(s.cliques, s.entregues))}% dos entregues`, false, "ti-click"],
    ["Respostas", s.respostas, `${br(pct(s.respostas, s.entregues))}% dos entregues`, false, "ti-message-circle"],
    ["Orçamentos", s.orcamentos, `${br(pct(s.orcamentos, s.respostas))}% das respostas (conversão)`, true, "ti-file-invoice"],
  ], base ? "k4" : "");
}
const instEtapas = (s) => [
  { nome: "Base limpa", icone: "ti-database", v: s.limpa }, { nome: "Entregues", icone: "ti-mail-check", v: s.entregues },
  { nome: "Abertos", icone: "ti-mail-opened", v: s.abertos }, { nome: "Cliques", icone: "ti-click", v: s.cliques },
  { nome: "Respostas", icone: "ti-message-circle", v: s.respostas }, { nome: "Orçamentos", icone: "ti-file-invoice", v: s.orcamentos },
];
const linhaInst = (s) => `<td class="num">${s.limpa}</td><td class="num">${s.entregues}</td><td class="num">${br(pct(s.abertos, s.entregues))}%</td><td class="num">${s.cliques}</td><td class="num">${s.respostas}</td><td class="num">${s.orcamentos}</td><td class="num">${br(pct(s.orcamentos, s.respostas))}%</td>`;
/* Disparos institucionais do mês escolhido, mais recentes primeiro; a busca filtra só a tabela "Disparos". */
const instDoMes = () => state.inst.filter((d) => !state.instMes || (d.data_disparo || "").startsWith(state.instMes))
  .sort((a, b) => (b.data_disparo || b.data_solicitacao || "").localeCompare(a.data_disparo || a.data_solicitacao || ""));
const instBate = (d) => bateBusca(state.instBusca, [d.segmento, d.solicitante, d.remetente, d.assunto, d.base_ab, fmtData(d.data_disparo)]);
const instContagem = (lista) => (state.instBusca.trim() ? `${lista.filter(instBate).length} de ${lista.length} disparo(s)` : `${lista.length} disparo(s)`);
function instTabelaHtml(lista) {
  const ls = lista.filter(instBate);
  if (!ls.length) return vazio("ti-search-off", "Nenhum disparo encontrado.", `Nada com “${esc(state.instBusca.trim())}”${state.instMes ? " neste mês" : ""}.`);
  return `<div class="tbl-wrap"><table><thead><tr><th>Disparo em</th><th>Segmento</th><th>Base</th><th>Solicitante</th><th class="num">Base limpa</th><th class="num">Entregues</th><th class="num">% lido</th><th class="num">Cliques</th><th class="num">Respostas</th><th class="num">Orçamentos</th><th class="num">Conversão</th></tr></thead>
      <tbody>${ls.map((d) => `<tr><td><button type="button" class="linkbtn" data-ir="inst:${esc(d.id)}">${d.data_disparo ? fmtData(d.data_disparo) : "Sem data"}</button></td><td>${esc(d.segmento || "")}</td><td><span class="tag ab">${esc(d.base_ab || "Inteira")}</span></td><td>${esc(d.solicitante || "")}</td>${linhaInst(instSomar([d]))}</tr>`).join("")}</tbody></table></div>`;
}
function renderInstLista() {
  const l = $("instLista"); if (!l) return render();
  const lista = instDoMes(); l.innerHTML = instTabelaHtml(lista);
  const c = $("instBuscaCont"); if (c) c.textContent = instContagem(lista);
}
function telaInstitucional() {
  cab("Institucional", "Cartas do Soluções Industriais para uma base escolhida por segmento, sem fornecedor específico. Cada disparo é uma linha, com o funil do BillionMail e o retorno.");
  if (!state.carregado.inst) return carregando();
  const mesesInst = mesesDe(state.inst.map((d) => d.data_disparo));
  const lista = instDoMes();
  const s = instSomar(lista);
  /* Tamanho da base do período, com a comparação com o mês anterior. */
  const mes = state.instMes; const listaAnt = mes ? state.inst.filter((d) => (d.data_disparo || "").startsWith(mesAnterior(mes))) : [];
  const prog = lista.filter((d) => d.data_disparo > hojeLocal()).length;
  const base = { tamanho: s.base, limpa: s.limpa, sub: [`${lista.length} disparo(s)${prog ? `, ${prog} programado(s)` : ""}`, vsMes(mes, s.base, listaAnt.length ? instSomar(listaAnt).base : null)].filter(Boolean).join(" · ") };
  const segs = {}; lista.forEach((d) => (segs[d.segmento || "Sem segmento"] ||= []).push(d));
  const segLinhas = Object.entries(segs).map(([seg, ds]) => [seg, ds.length, instSomar(ds)]).sort((a, b) => b[2].orcamentos - a[2].orcamentos || b[1] - a[1]);
  return `<div class="pilha">
    ${state.podeEditar ? `<div class="acoes"><button type="button" class="btn" data-ir="inst-novo"><i class="ti ti-plus" aria-hidden="true"></i>Novo disparo institucional</button></div>` : ""}
    ${state.inst.length ? periodoSel("instMes", state.instMes, mesesInst, "Mostra só os disparos com data no mês escolhido: tamanho da base, números do BillionMail, respostas, orçamentos, a tabela por segmento e a lista de disparos.") : ""}
    ${secao("h-it", "ti-chart-bar", "Resultado", state.instMes ? nomeMes(state.instMes) : "Todos os meses", instKpis(s, base))}
    ${lista.length ? `
    ${painel("h-if", "ti-filter", "Funil institucional", "Do e-mail limpo ao orçamento", funil(instEtapas(s), "var(--f-inst)"))}
    ${secao("h-seg", "ti-category", "Por segmento", "Conversão = orçamentos ÷ respostas", `<div class="tbl-wrap"><table><thead><tr><th>Segmento</th><th class="num">Disparos</th><th class="num">Base limpa</th><th class="num">Entregues</th><th class="num">% lido</th><th class="num">Cliques</th><th class="num">Respostas</th><th class="num">Orçamentos</th><th class="num">Conversão</th></tr></thead>
      <tbody>${segLinhas.map(([seg, n, t]) => `<tr><td><b>${esc(seg)}</b></td><td class="num">${n}</td>${linhaInst(t)}</tr>`).join("")}</tbody></table></div>`)}
    ${secao("h-il", "ti-list-details", "Disparos", "abra um para lançar ou corrigir os números", `${barraBusca("instBusca", state.instBusca, "Buscar por segmento, solicitante ou assunto", instContagem(lista))}<div id="instLista">${instTabelaHtml(lista)}</div>`)}`
    : vazio("ti-building", `Nenhum disparo institucional registrado${state.instMes ? " neste mês" : " ainda"}.`, state.podeEditar ? "Use “Novo disparo institucional” para lançar o primeiro: segmento, base e data. Os números do BillionMail e as respostas entram depois do envio." : "Os disparos aparecem aqui assim que forem lançados.")}
  </div>`;
}
function telaInstForm(id) {
  const novo = !id;
  const d = novo ? { base_ab: "Inteira", data_solicitacao: hoje() } : state.inst.find((x) => x.id === id);
  cab(novo ? "Novo disparo institucional" : d ? `${d.segmento || "Disparo"}${d.data_disparo ? " · " + fmtData(d.data_disparo) : ""}` : "Disparo institucional",
    novo ? "Lance o segmento, a base e a data. Os números do BillionMail e as respostas entram depois do envio." : "Ficha do disparo: base, números do BillionMail e retorno.");
  if (!d) return state.carregado.inst ? `<div class="empty">Este disparo não existe mais. <button type="button" class="linkbtn" data-ir="institucional">Voltar para a lista</button></div>` : carregando();
  const bm = d.bm || {}; const dis = state.podeEditar ? "" : " disabled";
  const f = (k, rot, tipo, val, extra = "") => `<label class="campo" for="i_${k}">${rot}<input type="${tipo}" id="i_${k}" value="${esc(val ?? "")}"${extra}${dis}></label>`;
  const segsExist = [...new Set(state.inst.map((x) => x.segmento).filter(Boolean))].sort();
  const c = instCalc(d);
  return `<form id="instForm" class="form" data-id="${esc(id || "")}" novalidate>
    <fieldset><legend>Disparo</legend><div class="campos">
      ${f("segmento", "Segmento", "text", d.segmento, ' list="segList" required autocomplete="off"')}
      <datalist id="segList">${segsExist.map((s) => `<option value="${esc(s)}"></option>`).join("")}</datalist>
      ${f("solicitante", "Solicitante", "text", d.solicitante)}
      ${f("data_solicitacao", "Data da solicitação", "date", d.data_solicitacao)}
      ${f("data_disparo", "Data do disparo", "date", d.data_disparo)}
      <label class="campo" for="i_base_ab">Base utilizada<select id="i_base_ab"${dis}>${BASE_AB.map((v) => `<option value="${v}"${(d.base_ab || "Inteira") === v ? " selected" : ""}>${v === "Inteira" ? "Inteira" : "Metade " + v}</option>`).join("")}</select></label>
      ${f("remetente", "Remetente", "text", d.remetente)}
      ${f("assunto", "Assunto do e-mail", "text", d.assunto)}
      ${f("base_link", "Base de disparo (link ou arquivo)", "text", d.base_link)}
      ${f("tamanho_base", "Tamanho da base", "number", d.tamanho_base, ' min="0" step="1" inputmode="numeric"')}
      ${f("base_limpa", "Base limpa", "number", d.base_limpa, ' min="0" step="1" inputmode="numeric"')}
    </div></fieldset>
    <fieldset><legend>Carta</legend><p class="note" style="margin:0">Classifique a carta e cole o texto como foi para o BillionMail. ${ARV_NOTA}</p><div class="campos">
      ${camposArvore("i_", d, dis)}
      <label class="campo largo" for="i_carta">Carta enviada<textarea id="i_carta" rows="8" placeholder="Cole aqui a carta, da saudação à assinatura"${dis}>${esc(d.carta || "")}</textarea></label>
      ${camposMotivo("i_", d, dis)}
    </div></fieldset>
    <fieldset><legend>BillionMail</legend><p class="note" style="margin:0">Copie da tela de Analytics: o Success em quantidade e os percentuais como aparecem (aceita vírgula).</p><div class="campos">
      ${f("enviados", "Enviados (Success)", "number", bm.enviados, ' min="0" step="1" inputmode="numeric"')}
      ${f("delivered_pct", "Delivered %", "text", bm.delivered_pct != null ? br(bm.delivered_pct) : "", ' inputmode="decimal" placeholder="ex.: 98,5"')}
      ${f("opened_pct", "Opened % (lido)", "text", bm.opened_pct != null ? br(bm.opened_pct) : "", ' inputmode="decimal"')}
      ${f("clicked_pct", "Clicked %", "text", bm.clicked_pct != null ? br(bm.clicked_pct) : "", ' inputmode="decimal"')}
      ${f("bounced_pct", "Bounced %", "text", bm.bounced_pct != null ? br(bm.bounced_pct) : "", ' inputmode="decimal"')}
    </div></fieldset>
    <fieldset><legend>Retorno</legend><div class="campos">
      ${f("respostas", "Respostas", "number", d.respostas, ' min="0" step="1" inputmode="numeric"')}
      ${f("orcamentos", "Orçamentos", "number", d.orcamentos, ' min="0" step="1" inputmode="numeric"')}
      <label class="campo largo" for="i_obs">Observação<textarea id="i_obs" rows="3"${dis}>${esc(d.obs || "")}</textarea></label>
    </div></fieldset>
    ${novo || !c.env ? "" : `<div class="resumo-funil">Entregues ${c.entregues} · Abertos ${c.abertos} (${br(pct(c.abertos, c.entregues))}% lido) · Cliques ${c.cliques} · Bounce ${c.bounces} · Conversão ${br(pct(c.orcamentos, c.respostas))}%</div>`}
    <div class="acoes">
      ${state.podeEditar ? `<button type="submit" class="btn" id="instSalvar">${novo ? "Registrar disparo" : "Salvar alterações"}</button>` : ""}
      <button type="button" class="btn secundario" data-ir="institucional">Voltar</button>
      ${!novo && state.podeEditar ? `<span id="apagarBox"><button type="button" class="btn secundario" data-apagar="${esc(id)}">Excluir disparo</button></span>` : ""}
      <span class="status-line" id="formMsg" role="status"></span>
    </div>
  </form>`;
}
async function salvarInst(form) {
  if (!db || !state.podeEditar) return;
  const msg = $("formMsg"); const aviso = (t, e) => { msg.textContent = t; msg.classList.toggle("err", !!e); };
  const v = (k) => ($("i_" + k)?.value ?? "").trim();
  const n = (k) => { const x = v(k); return x === "" || isNaN(+x) ? null : Math.max(0, Math.round(+x)); };
  const p = (k) => { const x = v(k).replace("%", "").replace(",", "."); return x === "" || isNaN(+x) ? null : Math.min(100, Math.max(0, Math.round(+x * 100) / 100)); };
  if (!v("segmento")) { aviso("Informe o segmento do disparo.", true); $("i_segmento").focus(); return; }
  { const fa = faltaArvore("i_", lerArvore("i_")); if (fa) { aviso(fa, true); return; } }
  const agora = new Date().toISOString();
  const dados = {
    segmento: v("segmento"), solicitante: v("solicitante"), data_solicitacao: v("data_solicitacao"), data_disparo: v("data_disparo"),
    base_ab: v("base_ab") || "Inteira", remetente: v("remetente"), assunto: v("assunto"), ...lerArvore("i_"), ...lerMotivo("i_"), carta: v("carta"), base_link: v("base_link"),
    tamanho_base: n("tamanho_base"), base_limpa: n("base_limpa"),
    bm: { enviados: n("enviados"), delivered_pct: p("delivered_pct"), opened_pct: p("opened_pct"), clicked_pct: p("clicked_pct"), bounced_pct: p("bounced_pct") },
    respostas: n("respostas"), orcamentos: n("orcamentos"), obs: v("obs"), atualizado_em: agora,
  };
  const btn = $("instSalvar"); if (btn) btn.disabled = true;
  try {
    if (form.dataset.id) await db.collection("institucional").doc(form.dataset.id).update(dados);
    else await db.collection("institucional").doc("in-" + Date.now().toString(36)).set({ ...dados, criado_em: agora });
    ir({ tipo: "institucional" }, true);
  } catch (e) {
    if (btn) btn.disabled = false;
    aviso(semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}
async function apagarInst(id, btn) {
  btn.disabled = true;
  try { await db.collection("institucional").doc(id).delete(); ir({ tipo: "institucional" }, true); }
  catch (e) { btn.disabled = false; const m = $("formMsg"); if (m) { m.textContent = "Não foi possível excluir agora."; m.classList.add("err"); } }
}

/* ---------- ColdZap: WhatsApp dos disparos de cold mail por fornecedor, lead a lead ---------- */
/* A Reativação usa a mesma lista (coleção "coldzap", campo fid_disparo), guardada à parte em state.czFid. */
const czListaPorId = (id) => state.cz.find((x) => x.id === id) || state.czFid.find((x) => x.id === id);
const czDoFid = (fid) => state.czFid.find((x) => x.fid_disparo === fid);
const czIr = (d) => (d.fid_disparo ? `disparo:${d.fid_disparo}` : `czd:${d.id}`);
/* Lista aberta na tela: a do ColdZap ou a do disparo da Reativação. */
const czRotaId = () => { const r = state.rota; return r.tipo === "czd" ? r.id : r.tipo === "disparo" ? czDoFid(r.id)?.id || "" : ""; };
const CZ_ZERO = { total: 0, pendentes: 0, enviados: 0, nao_existe: 0, respostas: 0, interessados: 0, sairam: 0, orcamentos: 0 };
function czCalc(ls) {
  const r = { ...CZ_ZERO, total: ls.length };
  ls.forEach((l) => {
    if (l.envio === "enviado") {
      r.enviados++;
      if (l.status && l.status !== "aguardando") r.respostas++;
      if (l.status === "interessado") r.interessados++;
      if (l.status === "saiu") r.sairam++;
    } else if (l.envio === "nao_existe") r.nao_existe++;
    else r.pendentes++;
    r.orcamentos += nOrcLead(l);
  });
  return r;
}
const czPorCliente = (ls) => { const r = {}; ls.forEach((l) => { if (l.orcamento) (l.orc_para || []).forEach((k) => { r[k] = (r[k] || 0) + nOrcLead(l); }); }); return r; };
/* Métricas que ficam guardadas na lista: as de sempre e, no disparo conjunto, os orçamentos de cada cliente. */
const czGuardar = (ls, d) => ({ ...czCalc(ls), ...(clientesDe(d).length ? { por_cliente: czPorCliente(ls) } : {}) });
function czMetricas(d) {
  if (state.czOk) return czCalc(state.czLeads.filter((l) => l.disparo === d.id));
  return { ...CZ_ZERO, ...(d.metricas || {}), total: d.metricas?.total ?? d.leads ?? 0 };
}
function czSomar(lista) { const s = { ...CZ_ZERO }; lista.forEach((m) => Object.keys(s).forEach((k) => (s[k] += m[k] || 0))); return s; }
function czKpis(m, extra) {
  return kpiGrid([
    ["Leads separados", m.total, [m.pendentes ? `${m.pendentes} ainda sem envio` : "todos tratados", extra].filter(Boolean).join(" · "), false, "ti-users", m.total ? pct(m.total - m.pendentes, m.total) : null],
    ["Enviados", m.enviados, `${br(pct(m.enviados, m.total))}% da lista`, false, "ti-send"],
    ["Número não existe", m.nao_existe, `${br(pct(m.nao_existe, m.total))}% da lista`, false, "ti-phone-off"],
    ["Responderam", m.respostas, `${br(pct(m.respostas, m.enviados))}% dos enviados`, false, "ti-message-circle"],
    ["Interessados", m.interessados, `${br(pct(m.interessados, m.enviados))}% dos enviados`, false, "ti-thumb-up"],
    ["Orçamentos", m.orcamentos, `${br(pct(m.orcamentos, m.respostas))}% das respostas`, true, "ti-file-invoice"],
  ]);
}
const czEtapas = (m) => [
  { nome: "Separados", icone: "ti-users", v: m.total }, { nome: "Enviados", icone: "ti-send", v: m.enviados },
  { nome: "Responderam", icone: "ti-message-circle", v: m.respostas }, { nome: "Interessados", icone: "ti-thumb-up", v: m.interessados },
  { nome: "Orçamentos", icone: "ti-file-invoice", v: m.orcamentos },
];
/* Situação da lista: a data ("data") é o dia do disparo. Atrasado = a data já passou e ainda há lead sem envio marcado. */
function czSituacao(d, m = czMetricas(d)) {
  const hj = hojeLocal(); const dt = String(d.data || "").slice(0, 10);
  if (m.total && !m.pendentes) return { k: "disparado", chip: `<span class="chip ok">Disparado em ${fmtData(dt)}</span>` };
  if (!dt) return { k: "sem_data", chip: `<span class="chip neutro">Sem data · ${m.pendentes} sem envio</span>` };
  if (dt > hj) return { k: "programado", chip: `<span class="chip info sem-ponto"><i class="ti ti-calendar-event" aria-hidden="true"></i>Programado para ${fmtData(dt)}</span>` };
  if (dt === hj) return { k: "hoje", chip: `<span class="chip info">Disparo hoje · ${m.pendentes} sem envio</span>` };
  return { k: "atrasado", chip: `<span class="chip bad">Atrasado · ${m.pendentes} sem envio</span>` };
}
const czProgresso = (m) => progresso([["Enviados", m.enviados, "seg-ok"], ["Número não existe", m.nao_existe, "seg-bad"], ["Sem envio", m.pendentes, "seg-neutro"]], m.total);
/* Lista do ColdZap com a busca (fornecedor, ID, produto, quem envia ou data). Com um mês escolhido, só as listas com data naquele mês;
   "Todos os meses" mostra todas. */
function czFiltradasLista() {
  const mes = state.czMes;
  const todas = state.cz.filter((d) => !mes || String(d.data || "").startsWith(mes)).sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  return { todas, ds: todas.filter((d) => bateBusca(state.czBuscaLista, [d.empresa, d.chave, d.produto, d.remetente, d.solicitante, fmtData(d.data)])) };
}
const czNome = (d) => (clientesDe(d).length ? nomeConj(clientesDe(d)) : d.empresa);
const czContagemLista = ({ todas, ds }) => { const noMes = state.czMes ? ` em ${nomeMes(state.czMes).toLowerCase()}` : "";
  return state.czBuscaLista.trim() ? `${ds.length} de ${todas.length} lista(s)${noMes}` : `${todas.length} lista(s)${noMes} · mais recentes primeiro`; };
function czListaHtml({ todas, ds }) {
  if (!todas.length && state.czMes) return vazio("ti-calendar-off", `Nenhuma lista em ${nomeMes(state.czMes).toLowerCase()}.`, "Escolha outro mês ou “Todos os meses” no Período.");
  if (!ds.length) return vazio("ti-search-off", "Nenhuma lista encontrada.", `Nada com “${esc(state.czBuscaLista.trim())}”${state.czMes ? ` em ${nomeMes(state.czMes).toLowerCase()}` : ""}. Confira o nome, busque pelo ID do cliente ou escolha “Todos os meses”.`);
  if (state.vista === "lista") return `<div class="linhas">${ds.map((d) => { const m = czMetricas(d); return fileira("cz", `czd:${esc(d.id)}`, esc(czNome(d)), `${esc(d.chave || "")}${d.produto ? " · " + esc(d.produto) : ""}`,
      czSituacao(d, m).chip,
      [[`${m.enviados}/${m.total}`, "enviados"], [`${br(pct(m.respostas, m.enviados))}%`, "resposta"], [m.orcamentos, "orçamentos"]]); }).join("")}</div>`;
  return `<div class="grid-cards">${ds.map((d) => { const m = czMetricas(d); return `<button type="button" class="card cz" data-ir="czd:${esc(d.id)}">
      <div class="top"><div><div class="nome">${esc(czNome(d))}</div><div class="sub">${esc(d.chave || "")}${d.produto ? " · " + esc(d.produto) : ""}</div></div><span class="zap-ico" aria-hidden="true"><i class="ti ti-brand-whatsapp"></i></span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${tagConj(clientesDe(d).length)}${czSituacao(d, m).chip}</div>${d.remetente ? `<div class="sub">Envia ${esc(d.remetente)}</div>` : ""}
      ${czProgresso(m)}
      <div class="stats"><div class="stat"><b>${m.enviados}/${m.total}</b><span>enviados</span></div><div class="stat"><b>${br(pct(m.respostas, m.enviados))}%</b><span>resposta</span></div><div class="stat"><b>${m.orcamentos}</b><span>orçamentos</span></div></div>
      <span class="go">Abrir lista <i class="ti ti-arrow-right" aria-hidden="true"></i></span></button>`; }).join("")}${state.czBuscaLista.trim() ? "" : czNovaCard()}</div>`;
}
function renderCzLista() {
  const l = $("czLista"); if (!l) return render();
  const fl = czFiltradasLista(); l.innerHTML = czListaHtml(fl);
  const c = $("czBuscaListaCont"); if (c) c.textContent = czContagemLista(fl);
}
function telaColdzap() {
  cab("ColdZap", "A parte da base de um cold mail por fornecedor que vai pelo WhatsApp, enviada à mão. Cada lista mostra lead a lead quem recebeu, quem respondeu e quais respostas viraram orçamento.");
  if (!state.carregado.cz) return carregando();
  const ds = [...state.cz].sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  /* Período: resultado, funil, andamento e a lista por fornecedor só com as listas do mês. */
  const mes = state.czMes; const doMes = (m) => ds.filter((d) => !m || (d.data || "").startsWith(m));
  const dsMes = doMes(mes); const tot = czSomar(dsMes.map(czMetricas));
  const antL = mes ? doMes(mesAnterior(mes)) : [];
  const extra = vsMes(mes, tot.total, antL.length ? czSomar(antL.map(czMetricas)).total : null);
  return `<div class="pilha">
    ${czPodeCriar() ? `<div class="acoes"><button type="button" class="btn" data-ir="cz-nova"><i class="ti ti-plus" aria-hidden="true"></i>Nova lista</button><span class="note">Suba a planilha com os leads do WhatsApp e o painel monta a lista.</span></div>` : ""}
    ${ds.length ? periodoSel("czMes", mes, mesesDe(ds.map((d) => d.data)), "Mostra só as listas com data no mês escolhido, inclusive na lista por fornecedor. A base de cada lista são os leads separados para o WhatsApp.") : ""}
    ${secao("h-zt", "ti-chart-bar", mes ? "Listas do período" : "Todas as listas", `${mes ? nomeMes(mes) + " · " : ""}${dsMes.length} lista(s) de WhatsApp`, czKpis(tot, extra), state.podeEditar && dsMes.length ? `<button type="button" class="btn secundario" data-claude="cz-analise"><i class="ti ti-sparkles" aria-hidden="true"></i>Analisar com IA</button>` : "")}
    <div class="grade-2">
      ${painel("h-zf", "ti-filter", "Funil do ColdZap", mes ? nomeMes(mes) : "Todas as listas", funil(czEtapas(tot), "var(--f-cz)"))}
      ${painel("h-zp", "ti-progress-check", "Andamento dos envios", `${tot.enviados + tot.nao_existe} de ${tot.total} tratados`, `<div class="cz" style="display:grid;gap:14px">${dsMes.map((d) => { const m = czMetricas(d);
        return `<div style="display:grid;gap:6px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13.5px"><button type="button" class="linkbtn" style="text-decoration:none;font-weight:600;color:var(--ink)" data-ir="czd:${esc(d.id)}">${esc(czNome(d))}</button><span class="note">${m.enviados + m.nao_existe}/${m.total}</span></div>${czProgresso(m)}</div>`; }).join("") || `<p class="note">Nenhuma lista ainda.</p>`}</div>`)}
    </div>
    ${secao("h-zl", "ti-list-details", "Listas por fornecedor", "", ds.length ? (() => { const fl = czFiltradasLista(); return `${barraBusca("czBuscaLista", state.czBuscaLista, "Buscar por fornecedor, ID do cliente ou produto", czContagemLista(fl))}<div id="czLista">${czListaHtml(fl)}</div>`; })()
      : `<div class="grid-cards">${czNovaCard()}</div>`, ds.length ? seletorVista() : "")}
  </div>`;
}
function telaCzDisparo(id) {
  const d = state.cz.find((x) => x.id === id);
  if (!d) { cab("ColdZap", ""); return state.carregado.cz ? vazio("ti-list-search", "Esta lista não existe.", `<button type="button" class="linkbtn" data-ir="coldzap">Voltar para o ColdZap</button>`) : carregando(); }
  const cli = clientesDe(d); cab(cli.length ? nomeConj(cli) : d.empresa, d.produto || "");
  const m = czMetricas(d);
  return `<div class="pilha">
    <dl class="ficha">
      ${cli.length ? `<div class="largo"><dt>Clientes</dt><dd>${cli.map((c) => `<button type="button" class="linkbtn" data-ir="cmf:${esc(cmK(c))}">${esc(c.empresa)}</button>`).join(" · ")} ${tagConj(cli.length)}</dd></div>` : `<div><dt>Fornecedor</dt><dd>${esc(d.empresa)}</dd></div>`}
      <div><dt>ID do cliente</dt><dd>${esc(d.chave || "")}</dd></div>
      <div><dt>Data do disparo</dt><dd>${fmtData(d.data)}</dd></div>
      <div><dt>Situação</dt><dd>${czSituacao(d, m).chip}</dd></div>
      <div><dt>Quem envia</dt><dd>${esc(d.remetente || "")}</dd></div>
      ${(() => { const k = normChave(d.chave); const doId = k ? state.cm.filter((x) => normChave(x.chave) === k) : [];
        /* Com mais de uma lista no mesmo ID, a base dividida é a do envio desta lista. */
        const ems = doId.length > 1 && state.cz.filter((z) => normChave(z.chave) === k).length > 1 ? [envioDaLista(d, doId)] : doId; const limpa = ems.reduce((a, x) => a + (num(x.base_limpa) || 0), 0);
        const eo = ems.reduce((a, x) => a + (num(x.orcamentos) || 0), 0);
        return ems.length ? `<div class="largo"><dt>Base dividida</dt><dd>${m.total} no WhatsApp (esta lista) · ${limpa} no e-mail (Cold mail) · ${m.total + limpa} no total</dd></div>
          <div class="largo"><dt>Orçamentos do disparo</dt><dd><b>${eo + m.orcamentos}</b> nos dois canais · ${m.orcamentos} pelo WhatsApp · ${eo} pelo e-mail · <button type="button" class="linkbtn" data-ir="cmf:${esc(k)}">${cli.length ? "Ver o disparo" : "Ver o fornecedor"}</button></dd></div>` : d.base ? `<div><dt>Base</dt><dd>${esc(d.base)}</dd></div>` : ""; })()}
      ${d.solicitante ? `<div><dt>Solicitante</dt><dd>${esc(d.solicitante)}</dd></div>` : ""}
      ${arvTrilha(d) ? `<div class="largo"><dt>Classificação da mensagem</dt><dd>${esc(arvTrilha(d))}</dd></div>` : ""}
    </dl>
    ${state.podeEditar ? `<div class="acoes"><button type="button" class="btn secundario" data-claude="cz:${esc(d.id)}"><i class="ti ti-sparkles" aria-hidden="true"></i>Pedir à IA</button><span class="note">Mensagem nova de WhatsApp ou análise desta lista, já com os dados dela.</span></div>` : ""}
    ${czPodeCriar() || (state.downloads && window.XLSX && state.czOk) ? `<div class="acoes">${czPodeCriar() ? `<button type="button" class="btn secundario" data-ir="cz-editar:${esc(d.id)}"><i class="ti ti-pencil" aria-hidden="true"></i>Editar lista ou acrescentar leads</button>` : ""}${state.downloads && window.XLSX && state.czOk ? `<button type="button" class="btn secundario" data-czbaixar="${esc(d.id)}"><i class="ti ti-file-spreadsheet" aria-hidden="true"></i>Baixar lista em Excel</button>${ajuda("A planilha traz o link de cada conversa e as marcações feitas aqui.")}<span class="note" id="czMsg"></span>` : ""}</div>` : ""}
    ${secao("h-zr", "ti-chart-bar", "Resultado", "", czKpis(m))}
    <div class="grade-2 cz">
      ${painel("h-zf", "ti-filter", "Funil da lista", "", funil(czEtapas(m), "var(--f-cz)"))}
      ${painel("h-zp", "ti-progress-check", "Andamento dos envios", `${m.enviados + m.nao_existe} de ${m.total} tratados`, czProgresso(m))}
    </div>
    <section>${blocoCzLeads(d)}</section></div>`;
}
/* Leads da lista com os filtros da tela (busca, envio e resposta), na ordem da planilha. */
function czFiltrados(id) {
  const q = state.busca.trim().toLowerCase();
  return state.czLeads.filter((l) => l.disparo === id && (!state.envio || (state.envio === "pendente" ? !l.envio : l.envio === state.envio)) && (!state.status || (l.status || "aguardando") === state.status) &&
      (!q || [l.empresa, l.nome, l.celular, l.email].some((v) => String(v || "").toLowerCase().includes(q))))
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
}
/* Seleção em massa: caixinha "Selecionar todos" no topo e uma por lead; as ações mudam o envio de todos os selecionados. */
function barraSel(ls) {
  const vis = ls.map((l) => l._id); const n = vis.filter((id) => state.czSel.has(id)).length;
  return `<label class="check sel-todos"><input type="checkbox" id="czSelTodos"${vis.length && n === vis.length ? " checked" : ""}> Selecionar todos (${vis.length})</label>
    ${n ? `<span class="note"><b>${n}</b> selecionado(s)</span>
      <button type="button" class="btn" data-cz-sel="enviado"><i class="ti ti-send" aria-hidden="true"></i>Marcar como enviados</button>
      <button type="button" class="btn secundario" data-cz-sel="nao_existe"><i class="ti ti-phone-off" aria-hidden="true"></i>Número não existe</button>
      <button type="button" class="btn secundario" data-cz-sel=""><i class="ti ti-arrow-back-up" aria-hidden="true"></i>Não enviado</button>`
      : ajuda("Marque os leads na primeira coluna, ou selecione todos, para mudar o envio de uma vez.")}`;
}
function atualizarSel() {
  const lid = czRotaId(); if (!lid) return;
  const ls = czFiltrados(lid); const vis = ls.map((l) => l._id); const n = vis.filter((id) => state.czSel.has(id)).length;
  const bar = $("czSelBar"); if (bar) bar.innerHTML = barraSel(ls);
  ["czSelTh", "czSelTodos"].forEach((k) => { const c = $(k); if (c) { c.checked = vis.length > 0 && n === vis.length; c.indeterminate = n > 0 && n < vis.length; } });
  document.querySelectorAll("[data-czsel]").forEach((c) => { c.checked = state.czSel.has(c.dataset.czsel); });
}
async function aplicarCzSel(valor, btn) {
  const id = czRotaId(); if (!db || !id) return;
  const aviso = (t, e) => { const l = $("czStatusLine"); if (l) { l.textContent = t; l.classList.toggle("err", !!e); } };
  const alvo = czFiltrados(id).filter((l) => state.czSel.has(l._id) && (l.envio || "") !== valor);
  if (!alvo.length) { state.czSel.clear(); renderCzLeads(); return aviso("Os leads selecionados já estavam assim."); }
  document.querySelectorAll("[data-cz-sel]").forEach((b) => { b.disabled = true; });
  const agora = new Date().toISOString();
  try {
    const lote = db.batch();
    alvo.forEach((l) => lote.update(db.collection("coldzap_leads").doc(l._id), { envio: valor, enviado_em: valor === "enviado" ? agora : "", atualizado_em: agora }));
    await lote.commit();
    alvo.forEach((l) => Object.assign(l, { envio: valor, enviado_em: valor === "enviado" ? agora : "" }));
    const d = czListaPorId(id); const extra = {};
    try { await db.collection("coldzap").doc(id).update({ metricas: czGuardar(state.czLeads.filter((x) => x.disparo === id), d), ...extra }); if (d) Object.assign(d, extra); } catch (e) {}
    state.czSel.clear(); render(); aviso(`${alvo.length} lead(s) marcados como "${ENVIO[valor]}".`);
  } catch (e) {
    document.querySelectorAll("[data-cz-sel]").forEach((b) => { b.disabled = false; });
    if (semPermissao(e)) { state.podeEditar = false; return aviso("Você tem acesso só de leitura a este painel.", true); }
    aviso("Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}
/* Abrir conversa no WhatsApp com a mensagem já escrita, e a mensagem para conferir (ColdZap e Reativação). */
function linkWa(numero, msg) {
  const link = numero ? `https://wa.me/${encodeURIComponent(numero)}?text=${encodeURIComponent(msg || "")}` : "";
  return `${link ? `<a class="wa" href="${esc(link)}" target="_blank" rel="noopener">Abrir conversa</a>` : `<span class="note">sem celular</span>`}${msg ? `<details class="msg"><summary>Ver mensagem</summary><div class="msg-txt">${esc(msg)}</div></details>` : ""}`;
}
function blocoCzLeads(d) {
  if (!state.czOk) return `<div class="empty" id="czLeads">A lista de leads fica visível só para quem opera os disparos.</div>`;
  const todos = state.czLeads.filter((l) => l.disparo === d.id);
  const ls = czFiltrados(d.id); const ed = state.podeEditar;
  const nSel = ls.filter((l) => state.czSel.has(l._id)).length;
  const dis = state.podeEditar ? "" : " disabled";
  const linhas = ls.map((l) => {
    const st = l.status || "aguardando"; const en = l.envio || "";
    return `<tr data-cz="${esc(l._id)}">
      ${ed ? `<td class="sel"><input type="checkbox" data-czsel="${esc(l._id)}" aria-label="Selecionar ${esc(l.empresa || l.nome || "lead")}"${state.czSel.has(l._id) ? " checked" : ""}></td>` : ""}
      <td class="num">${l.ordem || ""}</td>
      <td><div class="who"><b>${esc(l.empresa || l.nome || "Sem nome")}</b><small>${esc(l.empresa ? l.nome : "")}${l.empresa && l.nome ? " · " : ""}${esc(l.celular || "")}</small></div></td>
      <td><div class="pedido" title="${esc(l.produto_cotado || "")}${l.produto_cotado && l.o_que_pediu ? " · " : ""}${esc(l.o_que_pediu || "")}">${esc(l.produto_cotado || "")}${l.produto_cotado && l.o_que_pediu ? " · " : ""}${esc(l.o_que_pediu || "")}</div>${l.cotou_em ? `<span class="note">cotou em ${fmtData(l.cotou_em)}</span>` : ""}</td>
      <td>${linkWa(l.numero, l.mensagem)}</td>
      <td><select data-cf="envio" id="czenv-${esc(l._id)}" class="env-${en}" aria-label="Envio"${dis}>${Object.entries(ENVIO).map(([k, v]) => `<option value="${k}"${k === en ? " selected" : ""}>${v}</option>`).join("")}</select></td>
      <td><select data-cf="status" id="czst-${esc(l._id)}" class="st-${st}" aria-label="Resposta"${dis}>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === st ? " selected" : ""}>${v}</option>`).join("")}</select></td>
      <td><label class="check"><input type="checkbox" data-cf="orcamento" id="czped-${esc(l._id)}"${l.orcamento ? " checked" : ""}${dis}> Sim</label>${l.orcamento ? `<label class="orc-qtd" title="Quantos orçamentos este lead gerou">Qtd.<input type="number" min="1" step="1" inputmode="numeric" data-cf="orc_qtd" id="czqtd-${esc(l._id)}" value="${nOrcLead(l)}" aria-label="Quantidade de orçamentos deste lead"${dis}></label><input type="text" class="orc-id" data-cf="orc_id" id="czorc-${esc(l._id)}" value="${esc(l.orc_id || idDoLead(l))}" placeholder="Nº (opcional)" title="Número do orçamento, se tiver. Mais de um: separe por espaço (ex.: #81946 #81945)." aria-label="Número do orçamento, opcional (mais de um: separe por espaço)"${dis}>${clientesDe(d).length ? `<div class="orc-para" role="group" aria-label="Para quem foi o orçamento"><b>Foi para</b>${paraCaixas(clientesDe(d), l.orc_para, `data-cf="orc_para"${dis}`)}</div>` : ""}` : ""}</td>
      <td><input type="text" class="obs" data-cf="obs" id="czobs-${esc(l._id)}" value="${esc(l.obs || "")}" placeholder="Anotação"${dis}></td></tr>`;
  }).join("");
  return `<div class="bloco" id="czLeads">
    <div class="section-head" style="margin:0"><h2>Leads da lista ${ajuda("Marque o envio, a resposta e o orçamento de cada lead. O texto de \"O que cotou\" aparece inteiro ao passar o mouse.")}</h2><span class="note">${todos.length} leads</span></div>
    ${ed && ls.length ? `<div class="selecao" id="czSelBar">${barraSel(ls)}</div>` : ""}
    <div class="filters">
      <input type="search" id="czbusca" value="${esc(state.busca)}" placeholder="Buscar por empresa, nome ou celular" aria-label="Buscar lead">
      <select id="fEnvio" aria-label="Filtrar envio"><option value="">Todos os envios</option><option value="pendente"${state.envio === "pendente" ? " selected" : ""}>Não enviado</option><option value="enviado"${state.envio === "enviado" ? " selected" : ""}>Enviado</option><option value="nao_existe"${state.envio === "nao_existe" ? " selected" : ""}>Número não existe</option></select>
      <select id="fCzStatus" aria-label="Filtrar resposta"><option value="">Todas as respostas</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${state.status === k ? " selected" : ""}>${v}</option>`).join("")}</select>
    </div>
    <div class="status-line" id="czStatusLine" role="status"></div>
    ${ls.length ? `<div class="tbl-wrap"><table><thead><tr>${ed ? `<th class="sel"><input type="checkbox" id="czSelTh" aria-label="Selecionar todos os leads"${nSel && nSel === ls.length ? " checked" : ""}></th>` : ""}<th class="num">#</th><th>Lead</th><th>O que cotou</th><th>Mensagem</th><th>Envio</th><th>Resposta</th><th>Orçamento</th><th>Observação</th></tr></thead><tbody>${linhas}</tbody></table></div>` : `<div class="empty">Nenhum lead com esses filtros.</div>`}
  </div>`;
}
async function salvarCz(id, campo, valor, el) {
  if (!db) return;
  const linha = $("czStatusLine"); const aviso = (t, e) => { if (linha) { linha.textContent = t; linha.classList.toggle("err", !!e); } };
  el.disabled = true;
  try {
    const agora = new Date().toISOString();
    const extra = campo === "status" ? { respondido_em: valor === "aguardando" ? "" : agora } : campo === "envio" ? { enviado_em: valor === "enviado" ? agora : "" }
      : campo === "orcamento" ? { orcamento_em: valor ? agora : "" } : {};
    await db.collection("coldzap_leads").doc(id).update({ [campo]: valor, ...extra, atualizado_em: agora });
    const l = state.czLeads.find((x) => x._id === id); if (l) Object.assign(l, { [campo]: valor }, extra);
    aviso("Salvo.");
    if (l) { try { await db.collection("coldzap").doc(l.disparo).update({ metricas: czGuardar(state.czLeads.filter((x) => x.disparo === l.disparo), czListaPorId(l.disparo)) }); } catch (e) {} }
  } catch (e) {
    if (semPermissao(e)) { state.podeEditar = false; aviso("Você tem acesso só de leitura a este painel.", true); return; }
    aviso("Não foi possível salvar. Tente de novo em alguns segundos.", true);
  } finally { el.disabled = !state.podeEditar; }
}
async function baixarCz(id, btn) {
  const d = czListaPorId(id); btn.disabled = true;
  const ls = state.czLeads.filter((l) => l.disparo === id).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  const wb = XLSX.utils.book_new();
  aba(wb, "WhatsApp", [["Ordem", "Nome", "Empresa", "Celular", "E-mail", "O que cotou", "Data da cotação", "Por que está na lista", "Mensagem", "Abrir conversa", "Envio", "Resposta", "Orçamento", "Observação"],
    ...ls.map((l) => [l.ordem, l.nome, l.empresa, l.celular, l.email, l.produto_cotado || "", fmtData(l.cotou_em), l.o_que_pediu || "", l.mensagem || "",
      l.numero ? `https://wa.me/${l.numero}?text=${encodeURIComponent(l.mensagem || "")}` : "", ENVIO[l.envio || ""], STATUS[l.status || "aguardando"], l.orcamento ? (nOrcLead(l) > 1 ? `Sim (${nOrcLead(l)})` : "Sim") : "Não", l.obs || ""])],
    [7, 14, 28, 16, 30, 24, 14, 40, 60, 30, 18, 16, 11, 36]);
  await salvarXlsx(wb, `ColdZap - ${d?.empresa || "lista"} ${d?.chave || ""}.xlsx`.replace(/\s+\.xlsx$/, ".xlsx"), "czMsg");
  btn.disabled = false;
}

/* ---------- ColdZap: nova lista e base por planilha ----------
   Quem opera cria a lista sem depender de ninguém: preenche o fornecedor e sobe a planilha do WhatsApp (Excel ou CSV).
   O painel reconhece as colunas pelo nome (dá para trocar), limpa o celular, deixa de fora quem está sem celular ou repetido
   e grava um lead por linha, na ordem da planilha. Na edição, a planilha acrescenta leads no fim da lista. */
const czPodeCriar = () => state.podeEditar && state.czOk;
const czNovaCard = () => (czPodeCriar()
  ? `<button type="button" class="card nova pode" data-ir="cz-nova"><div class="nome"><i class="ti ti-plus" aria-hidden="true"></i>Nova lista</div><div class="sub">Suba a planilha com os leads que vão pelo WhatsApp. O painel monta a lista com o link de cada conversa.</div></button>`
  : `<div class="card nova"><div class="nome">Próximo cold mail</div><div class="sub">A lista de WhatsApp entra aqui quando a base de um cold mail é separada.</div></div>`);
/* Cada informação do lead e os nomes de coluna que o painel procura (sem acento e sem maiúscula). */
const CZ_CAMPOS = [
  ["empresa", "Empresa", ["empresa", "razao social", "cliente"]],
  ["nome", "Nome do contato", ["nome", "contato", "responsavel"]],
  ["celular", "Celular / WhatsApp", ["celular", "whatsapp", "telefone", "fone", "numero"]],
  ["link", "Link da conversa (wa.me)", ["abrir conversa", "link", "wa.me"]],
  ["mensagem", "Mensagem", ["mensagem", "texto"]],
  ["produto_cotado", "O que cotou", ["produto cotado", "o que cotou", "ultima cotacao", "produto"]],
  ["cotou_em", "Data da cotação", ["data da cotacao", "cotou em", "data", "quando"]],
  ["o_que_pediu", "Por que está na lista", ["por que esta na lista", "motivo", "o que pediu"]],
  ["pedido_original", "Pedido original", ["pedido original", "pedido"]],
  ["email", "E-mail", ["e-mail", "email"]],
];
/* Ordem da procura: o link vem antes da mensagem porque o título dele costuma citar a mensagem ("Abrir conversa (mensagem já preenchida)"). */
const CZ_PRIORIDADE = ["link", "mensagem", "cotou_em", "o_que_pediu", "pedido_original", "produto_cotado", "email", "celular", "empresa", "nome"];
function czDetectar(cab, cols) {
  const h = cab.map(semAcento); const usado = new Set(); const mapa = {};
  CZ_PRIORIDADE.forEach((campo) => {
    mapa[campo] = "";
    for (const p of CZ_CAMPOS.find((c) => c[0] === campo)[2]) {
      const i = cols.find((j) => !usado.has(j) && (p === "nome" ? h[j] === "nome" || h[j].startsWith("nome ") : h[j].includes(p)));
      if (i != null) { mapa[campo] = String(i); usado.add(i); return; }
    }
  });
  return mapa;
}
/* Celular no formato do wa.me: 55 + DDD + número. Aceita máscara, +55, zero na frente e dois números na mesma célula (fica o celular). */
function czNumero(v) {
  let achado = "";
  for (const p of String(v ?? "").split(/[\/,;|]|\s+e\s+|\s+ou\s+/i)) {
    let d = p.replace(/\D/g, "").replace(/^0+/, "");
    if (d.length === 10 || d.length === 11) d = "55" + d;
    if (/^55\d{10,11}$/.test(d)) { if (d.length === 13) return d; achado ||= d; }
  }
  return achado;
}
const czCelular = (n) => (n.length === 13 ? `(${n.slice(2, 4)}) ${n.slice(4, 9)}-${n.slice(9)}` : `(${n.slice(2, 4)}) ${n.slice(4, 8)}-${n.slice(8)}`);
function czDoLink(v) {
  const s = String(v ?? "");
  const m = s.match(/wa\.me\/\+?(\d{8,15})(?:\/?\?text=([^\s"]*))?/i) || s.match(/whatsapp\.com\/send\/?\?phone=\+?(\d{8,15})(?:&text=([^\s"&]*))?/i);
  if (!m) return { numero: "", mensagem: "" };
  let t = ""; try { t = m[2] ? decodeURIComponent(m[2]) : ""; } catch (e) { t = ""; }
  return { numero: czNumero(m[1]), mensagem: t };
}
/* Data da cotação: número de data do Excel, dd/mm/aaaa ou aaaa-mm-dd. */
function czData(v) {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = String(v ?? "").trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/))) {
    const a = m[3].length === 2 ? "20" + m[3] : m[3]; const mes = +m[2]; const dia = +m[1];
    if (a.length === 4 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) return `${a}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  return "";
}
const czPrimeiroNome = (n) => { const p = String(n || "").trim().split(/\s+/)[0] || ""; return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : ""; };
const czPreencher = (t, l) => t.replace(/\{\s*nome\s*\}/gi, czPrimeiroNome(l.nome)).replace(/\{\s*empresa\s*\}/gi, l.empresa || "").replace(/\{\s*produto\s*\}/gi, l.produto_cotado || "")
  .replace(/[ \t]+,/g, ",").replace(/,(\s*,)+/g, ",").replace(/[ \t]{2,}/g, " ");
/* Linhas da aba, com o número da linha no Excel. O link pode estar no texto, no hyperlink da célula ou numa fórmula HYPERLINK. */
function czLinhasDaFolha(ws) {
  if (!ws || !ws["!ref"]) return [];
  const r = XLSX.utils.decode_range(ws["!ref"]); const out = []; const wa = /wa\.me|whatsapp\.com/i;
  const ultC = Math.min(r.e.c, r.s.c + 59); const ultR = Math.min(r.e.r, r.s.r + 5000);
  for (let R = r.s.r; R <= ultR; R++) {
    const c = [];
    for (let C = r.s.c; C <= ultC; C++) {
      const x = ws[XLSX.utils.encode_cell({ r: R, c: C })];
      if (!x) { c.push(""); continue; }
      const v = x.v ?? ""; const fl = x.f && String(x.f).match(/HYPERLINK\(\s*"([^"]+)"/i);
      c.push(!wa.test(String(v)) && x.l?.Target && wa.test(x.l.Target) ? x.l.Target : !wa.test(String(v)) && fl && wa.test(fl[1]) ? fl[1] : v);
    }
    out.push({ n: R + 1, c });
  }
  return out;
}
function czCarregarFolha() {
  const u = state.czUp; const linhas = czLinhasDaFolha(u.wb.Sheets[u.folha]);
  const temValor = (x) => String(x ?? "").trim() !== "";
  const h = linhas.findIndex((r, i) => i < 15 && r.c.filter((x) => typeof x === "string" && x.trim() !== "").length >= 2);
  if (h < 0) { Object.assign(u, { cab: [], cols: [], linhas: [], mapa: {} }); return; }
  u.cab = linhas[h].c.map((x, i) => String(x ?? "").trim() || `Coluna ${i + 1}`);
  u.linhas = linhas.slice(h + 1).filter((r) => r.c.some(temValor));
  u.cols = u.cab.map((_, i) => i).filter((i) => temValor(linhas[h].c[i]) || u.linhas.some((r) => temValor(r.c[i])));
  u.mapa = czDetectar(u.cab, u.cols);
}
async function czLerArquivo(file) {
  if (!file) return;
  const padrao = state.czUp?.padrao || "";
  if (!window.XLSX) state.czUp = { erro: "O leitor de planilhas não carregou. Recarregue a página e tente de novo.", padrao };
  else if (file.size > 15 * 1024 * 1024) state.czUp = { erro: "A planilha passa de 15 MB. Deixe só a aba com os leads do WhatsApp e tente de novo.", padrao };
  else {
    try {
      const buf = await file.arrayBuffer(); let wb;
      if (/\.(csv|txt)$/i.test(file.name)) {
        let txt; try { txt = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { txt = new TextDecoder("windows-1252").decode(buf); }
        wb = XLSX.read(txt.replace(/^﻿/, ""), { type: "string", raw: true });
      } else wb = XLSX.read(buf, { type: "array", sheetStubs: true }); /* sheetStubs: guarda a fórmula HYPERLINK mesmo sem valor salvo */
      const folhas = wb.SheetNames;
      state.czUp = { arquivo: file.name, wb, folhas, folha: folhas.find((n) => /whats|zap/i.test(n)) || folhas[0], padrao };
      czCarregarFolha();
    } catch (e) { state.czUp = { erro: "Não consegui ler este arquivo. Salve a planilha como Excel (.xlsx) ou CSV e tente de novo.", padrao }; }
  }
  const b = $("czPrevia"); if (b) b.innerHTML = czPreviaHtml();
}
/* Leads que a planilha vai gerar com as colunas escolhidas. Ficam de fora: sem celular válido, repetidos e (na edição) quem já está na lista. */
function czMontar() {
  const u = state.czUp; if (!u || !u.linhas) return { ok: [], fora: [] };
  const r = state.rota; const listaId = r.tipo === "cz-editar" ? r.id : r.tipo === "fidzap" ? czDoFid(r.id)?.id || "" : "";
  const jaNaLista = new Set(listaId ? state.czLeads.filter((l) => l.disparo === listaId).map((l) => l.numero).filter(Boolean) : []);
  const val = (row, k) => { const i = u.mapa[k]; return i === "" || i == null ? "" : row.c[+i] ?? ""; };
  const txt = (row, k) => String(val(row, k)).replace(/\r\n?/g, "\n").trim();
  const vistos = new Set(); const ok = []; const fora = [];
  u.linhas.forEach((row) => {
    const lk = czDoLink(val(row, "link"));
    const numero = czNumero(val(row, "celular")) || lk.numero;
    const l = { linha: row.n, nome: txt(row, "nome"), empresa: txt(row, "empresa"), numero, celular: numero ? czCelular(numero) : txt(row, "celular"), email: txt(row, "email"),
      produto_cotado: txt(row, "produto_cotado"), cotou_em: czData(val(row, "cotou_em")), o_que_pediu: txt(row, "o_que_pediu"), pedido_original: txt(row, "pedido_original") };
    const daPlanilha = txt(row, "mensagem") || lk.mensagem.replace(/\r\n?/g, "\n").trim();
    l.mensagem = daPlanilha || (u.padrao.trim() ? czPreencher(u.padrao.trim(), l) : "");
    l.msgDe = daPlanilha ? "planilha" : l.mensagem ? "padrao" : "";
    if (!numero) fora.push({ ...l, motivo: txt(row, "celular") ? "celular inválido" : "sem celular" });
    else if (jaNaLista.has(numero)) fora.push({ ...l, motivo: "já está na lista" });
    else if (vistos.has(numero)) fora.push({ ...l, motivo: "número repetido na planilha" });
    else { vistos.add(numero); ok.push(l); }
  });
  return { ok, fora };
}
const czMapeados = (u) => CZ_CAMPOS.filter(([k]) => (u.mapa[k] ?? "") !== "").length;
const czSemContato = (u) => (u.mapa.celular ?? "") === "" && (u.mapa.link ?? "") === "";
function czPreviaHtml() {
  const u = state.czUp; if (!u) return "";
  if (u.erro) return `<p class="cz-alerta">${esc(u.erro)}</p>`;
  const opcoes = (sel) => `<option value="">Não usar</option>${u.cols.map((i) => `<option value="${i}"${String(i) === String(sel) ? " selected" : ""}>${esc(u.cab[i])}</option>`).join("")}`;
  const semMsg = czMontar().ok.some((l) => l.msgDe !== "planilha");
  return `<div class="cz-arq"><span class="chip ok sem-ponto"><i class="ti ti-file-check" aria-hidden="true"></i>${esc(u.arquivo)}</span>
      ${u.folhas.length > 1 ? `<label class="campo-inline" for="z_folha">Aba<select id="z_folha">${u.folhas.map((n) => `<option value="${esc(n)}"${n === u.folha ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>` : ""}
      <span class="note">${u.linhas.length} linha(s) com dados · para trocar, escolha outro arquivo</span></div>
    ${u.cab.length ? `<details class="cz-mapa"${czSemContato(u) ? " open" : ""}><summary id="czMapaSum">Colunas reconhecidas: ${czMapeados(u)} de ${CZ_CAMPOS.length} · conferir</summary>
      <p class="note">O painel ligou cada informação a uma coluna da planilha pelo nome do título. Se alguma estiver errada, troque aqui.</p>
      <div class="campos">${CZ_CAMPOS.map(([k, rot]) => `<label class="campo" for="zm_${k}">${rot}<select id="zm_${k}" data-czmap="${k}">${opcoes(u.mapa[k])}</select></label>`).join("")}</div></details>
    <details class="cz-mapa"${semMsg ? " open" : ""}><summary>Mensagem padrão (para quem está sem mensagem na planilha)</summary>
      <label class="campo largo" for="z_padrao"><span class="note">Use {nome} para o primeiro nome, {empresa} para a empresa e {produto} para o que ela cotou. Quem já tem mensagem na planilha fica com a dela.</span>
      <textarea id="z_padrao" rows="6" placeholder="Olá, {nome}, tudo bem?">${esc(u.padrao)}</textarea></label></details>` : ""}
    <div id="czResumo">${czResumoHtml()}</div>`;
}
function czResumoHtml() {
  const u = state.czUp; if (!u || u.erro) return "";
  if (!u.cab.length) return `<p class="cz-alerta">Não achei os títulos das colunas nesta aba. A primeira linha precisa ter os nomes (Nome, Empresa, Celular…).</p>`;
  if (czSemContato(u)) return `<p class="cz-alerta">Não achei a coluna do celular. Em “Colunas reconhecidas”, escolha a coluna com o celular ou com o link do WhatsApp.</p>`;
  const { ok, fora } = czMontar(); const semMsg = ok.filter((l) => !l.mensagem).length; const MAX = 60;
  const linha = (l, i) => `<tr><td class="num">${i + 1}</td><td><div class="who"><b>${esc(l.empresa || l.nome || "Sem nome")}</b>${l.empresa && l.nome ? `<small>${esc(l.nome)}</small>` : ""}</div></td>
    <td class="nowrap">${esc(l.celular)}</td><td>${esc(l.produto_cotado || "—")}${l.cotou_em ? `<small class="note"> · ${fmtData(l.cotou_em)}</small>` : ""}</td>
    <td>${l.msgDe === "planilha" ? `<span class="chip ok">Da planilha</span>` : l.msgDe === "padrao" ? `<span class="chip info">Padrão</span>` : `<span class="chip neutro">Sem mensagem</span>`}</td></tr>`;
  return `<div class="cz-resumo"><span><b>${ok.length}</b> lead(s) entram na lista</span>${fora.length ? `<span><b>${fora.length}</b> fica(m) de fora</span>` : ""}${semMsg ? `<span><b>${semMsg}</b> sem mensagem</span>` : ""}</div>
    ${ok.length > 60 ? `<p class="cz-alerta atencao">O ColdZap costuma ter de 20 a 30 leads, e esta planilha tem ${ok.length}. Confira se é só a parte da base que vai pelo WhatsApp.</p>` : ""}
    ${semMsg ? `<p class="note">Sem mensagem, o link abre a conversa em branco. Se quiser, escreva a mensagem padrão acima.</p>` : ""}
    ${ok.length ? `<div class="tbl-wrap"><table><thead><tr><th class="num">#</th><th>Lead</th><th>Celular</th><th>O que cotou</th><th>Mensagem</th></tr></thead><tbody>${ok.slice(0, MAX).map(linha).join("")}</tbody></table></div>${ok.length > MAX ? `<p class="note">Mostrando os ${MAX} primeiros de ${ok.length}.</p>` : ""}` : ""}
    ${ok[0]?.mensagem ? `<details class="msg"><summary>Ver a mensagem do 1º lead</summary><div class="msg-txt">${esc(ok[0].mensagem)}</div></details>` : ""}
    ${fora.length ? `<details class="cz-fora"${ok.length ? "" : " open"}><summary>Ficam de fora (${fora.length})</summary><ul>${fora.slice(0, 100).map((l) => `<li>Linha ${l.linha}: ${esc(l.empresa || l.nome || "sem nome")} · ${l.motivo}</li>`).join("")}</ul></details>` : ""}`;
}
function czRenderResumo() {
  const u = state.czUp; const b = $("czResumo"); if (!b) return;
  b.innerHTML = czResumoHtml(); const s = $("czMapaSum"); if (s && u?.mapa) s.textContent = `Colunas reconhecidas: ${czMapeados(u)} de ${CZ_CAMPOS.length} · conferir`;
}
function czNovoId(chave) {
  const base = "cz-" + (String(chave || "").toLowerCase().replace(/\.0$/, "").replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || Date.now().toString(36));
  let id = base; let n = 2; while (czListaPorId(id)) id = `${base}-${n++}`;
  return id;
}
/* fid = id do disparo da Reativação: a lista é o WhatsApp daquele disparo (sem fornecedor nem ID do cliente). */
function telaCzForm(id, chavePre, fid) {
  const novo = !id; const d0 = novo ? null : czListaPorId(id);
  const fd = fid ? state.disparos.find((x) => x.id === fid) : null; const pa = fd ? pastaDe(fd) : null;
  const voltar = fid ? `disparo:${esc(fid)}` : novo ? (chavePre ? `cmf:${esc(chavePre)}` : "coldzap") : `czd:${esc(id)}`;
  const volta = fid ? `<button type="button" class="linkbtn" data-ir="inicio">Voltar para a Reativação</button>` : `<button type="button" class="linkbtn" data-ir="coldzap">Voltar para o ColdZap</button>`;
  if (!state.carregado.cz || !state.carregado.czl) { cab(fid ? "Lista do WhatsApp" : "ColdZap", ""); return carregando(); }
  if (!czPodeCriar()) { cab(fid ? "Lista do WhatsApp" : "ColdZap", ""); return vazio("ti-lock", "Só quem opera os disparos cria e edita listas de WhatsApp.", volta); }
  if (fid && !fd) { cab("Lista do WhatsApp", ""); return vazio("ti-list-search", "Este disparo não existe mais.", volta); }
  if (!novo && !d0) { cab("ColdZap", ""); return vazio("ti-list-search", "Esta lista não existe.", volta); }
  const semLista = cmFornecedores().filter((f) => !f.cz || (f.clientes.length && f.czs.length < f.envios.length));
  const fo = novo && chavePre ? cmFornecedores().find((x) => x.k === chavePre) : null;
  const d = novo ? (fd ? { data: String(fd.data || ""), remetente: "" } : { empresa: fo?.empresa || "", chave: fo?.chave || "", produto: fo?.produto || "", solicitante: fo?.solicitante || "", data: "", remetente: "", base: "", ...cmArvUltima(fo) }) : d0;
  const nAtuais = novo ? 0 : state.czLeads.filter((l) => l.disparo === id).length;
  if (fd) cab(novo ? "Lista do WhatsApp" : "Editar lista do WhatsApp", novo
    ? "Suba a planilha com os leads deste disparo que vão pelo WhatsApp. O painel monta um lead por linha, com o link da conversa e a mensagem."
    : "Corrija a data e quem envia, ou acrescente leads de outra planilha. Os leads e as marcações que já estão aqui continuam.");
  else cab(novo ? "Nova lista do ColdZap" : `Editar lista · ${d.empresa}`, novo
    ? "Preencha o fornecedor e suba a planilha com os leads que vão pelo WhatsApp. O painel monta um lead por linha, com o link da conversa e a mensagem."
    : "Corrija os dados da lista ou acrescente leads de outra planilha. Os leads e as marcações que já estão aqui continuam.");
  const f = (k, rot, tipo, val, extra = "") => `<label class="campo" for="z_${k}">${rot}<input type="${tipo}" id="z_${k}" value="${esc(val ?? "")}"${extra}></label>`;
  return `<form id="czForm" class="form" data-id="${esc(id || "")}" data-fid="${esc(fid || "")}" data-voltar="${voltar}" novalidate>
    ${fd ? `<fieldset><legend>1. Disparo da Reativação</legend>
      <p class="note" style="margin:0"><b>${esc(pa?.nome || "Reativação")}${fd.segmento ? " · " + esc(fd.segmento) : ""} · ${esc(fd.nome)}</b>${fd.data ? `, disparo de ${fmtData(fd.data)}` : ""}. Os números do WhatsApp deste disparo passam a vir desta lista.</p>
      <div class="campos">${f("data", "Data do envio do WhatsApp", "date", String(d.data || "").slice(0, 10))}${f("remetente", "Quem envia", "text", d.remetente)}</div></fieldset>` : `<fieldset><legend>1. Fornecedor e disparo</legend>
      ${novo && semLista.length ? `<label class="campo largo" for="z_cm">Puxar os dados de um fornecedor do Cold mail<select id="z_cm"><option value="">Escolha o fornecedor (opcional)</option>${semLista.map((x) => `<option value="${esc(x.k)}"${fo && fo.k === x.k ? " selected" : ""}>${esc(x.empresa || "Sem nome")}${x.chave ? " · " + esc(x.chave) : ""}</option>`).join("")}</select></label>` : ""}
      <div class="campos">
      ${f("empresa", "Fornecedor", "text", String(d.empresa || "").trim(), ' required autocomplete="off"')}
      ${f("chave", "ID do cliente", "text", String(d.chave || "").replace(/\.0$/, ""), ' placeholder="ex.: 26-40549-1"')}
      ${f("produto", "Produto", "text", d.produto)}
      ${f("data", "Data do disparo do WhatsApp", "date", String(d.data || "").slice(0, 10))}
      ${f("remetente", "Quem envia", "text", d.remetente)}
      ${f("solicitante", "Solicitante", "text", d.solicitante)}
      ${camposArvore("z_", d)}
    </div><p class="note" style="margin:0">Classificação: ${ARV_NOTA} Quando você puxa um fornecedor do Cold mail, ela vem do e-mail dele; mude se a mensagem do WhatsApp tratar de outra coisa.</p><p class="note" style="margin:0">A base é contada pelo painel: os leads desta lista (WhatsApp) e a base limpa do Cold mail com o mesmo ID do cliente (e-mail).</p></fieldset>`}
    <fieldset><legend>2. ${novo ? "Planilha com os leads" : "Acrescentar leads (opcional)"}</legend>
      <p class="note" style="margin:0">${novo ? "A primeira linha da planilha precisa ter os títulos das colunas: Nome, Empresa, Celular, Mensagem… A planilha do WhatsApp que já usamos entra direto." : `A lista tem ${nAtuais} lead(s). Os da planilha entram no fim, e quem já está na lista (mesmo celular) fica de fora.`}</p>
      <label class="arquivo" id="czDrop" for="z_arquivo"><i class="ti ti-file-spreadsheet" aria-hidden="true"></i><span><b>Escolher a planilha</b> ou arrastar o arquivo para cá</span><small>Excel (.xlsx ou .xls) ou CSV</small>
        <input type="file" id="z_arquivo" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"></label>
      <div id="czPrevia" class="cz-previa">${czPreviaHtml()}</div>
    </fieldset>
    <div class="acoes">
      <button type="submit" class="btn" id="czSalvar"><i class="ti ti-device-floppy" aria-hidden="true"></i>${novo ? "Criar lista" : "Salvar alterações"}</button>
      <button type="button" class="btn secundario" data-ir="${voltar}">Voltar</button>
      ${!novo ? `<span id="czApagarBox"><button type="button" class="btn secundario" data-cz-apagar="${esc(id)}">Excluir lista</button></span>` : ""}
      <span class="status-line" id="czFormMsg" role="status"></span>
    </div>
  </form>`;
}
async function salvarCzForm(form) {
  if (!db || !czPodeCriar()) return;
  const msg = $("czFormMsg"); const aviso = (t, e) => { msg.textContent = t; msg.classList.toggle("err", !!e); };
  const v = (k) => ($("z_" + k)?.value ?? "").trim();
  const fid = form.dataset.fid || ""; const fd = fid ? state.disparos.find((x) => x.id === fid) : null;
  if (fid && !fd) { aviso("Este disparo não existe mais.", true); return; }
  if (!fid && !v("empresa")) { aviso("Informe o fornecedor.", true); $("z_empresa").focus(); return; }
  if (!fid) { const fa = faltaArvore("z_", lerArvore("z_")); if (fa) { aviso(fa, true); return; } }
  const id0 = form.dataset.id; const novo = !id0;
  if (state.czUp?.erro) { aviso("A planilha não foi lida. Escolha o arquivo de novo.", true); return; }
  if (state.czUp && czSemContato(state.czUp)) { aviso("Escolha a coluna do celular antes de salvar.", true); return; }
  const { ok } = czMontar();
  if (novo && !ok.length) { aviso(state.czUp ? "A planilha não tem nenhum lead com celular válido." : "Suba a planilha com os leads do WhatsApp.", true); return; }
  const agora = new Date().toISOString();
  const id = id0 || czNovoId(fid ? "fid-" + fid : v("chave"));
  const atuais = state.czLeads.filter((l) => l.disparo === id);
  const idsUsados = new Set(state.czLeads.map((l) => l._id));
  let ordem = atuais.reduce((a, l) => Math.max(a, +l.ordem || 0), 0);
  const novos = ok.map((l) => {
    ordem++; let lid = `${id}-${String(ordem).padStart(2, "0")}`; while (idsUsados.has(lid)) lid += "b"; idsUsados.add(lid);
    return { _id: lid, disparo: id, ordem, nome: l.nome, empresa: l.empresa, celular: l.celular, numero: l.numero, email: l.email, produto_cotado: l.produto_cotado, cotou_em: l.cotou_em,
      o_que_pediu: l.o_que_pediu, pedido_original: l.pedido_original, mensagem: l.mensagem, envio: "", status: "aguardando", orcamento: false, obs: "", enviado_em: "", respondido_em: "",
      origem: "planilha", criado_em: agora, atualizado_em: agora };
  });
  const todos = [...atuais, ...novos];
  const pa = fd ? pastaDe(fd) : null;
  const dados = fd ? { fid_disparo: fid, empresa: `Reativação · ${fd.segmento || pa?.nome || fd.nome}`, produto: pa?.nome || "", segmento: fd.segmento || "", data: v("data"), remetente: v("remetente"),
    leads: todos.length, metricas: czCalc(todos), atualizado_em: agora }
    : { empresa: v("empresa"), chave: v("chave"), produto: v("produto"), data: v("data"), remetente: v("remetente"), solicitante: v("solicitante"), ...lerArvore("z_"),
    leads: todos.length, metricas: czCalc(todos), atualizado_em: agora };
  /* Lista com o ID de um disparo conjunto: leva os mesmos clientes. */
  const conj = fd ? [] : cmFornecedores().find((x) => x.k === normChave(dados.chave))?.clientes || [];
  if (conj.length) { dados.clientes = conj.map((c) => ({ chave: c.chave, empresa: c.empresa })); dados.empresa = nomeConj(conj); }
  const btn = $("czSalvar"); if (btn) btn.disabled = true;
  aviso(novos.length ? `Gravando ${novos.length} lead(s)…` : "Salvando…");
  try {
    const listaRef = db.collection("coldzap").doc(id);
    const ops = novos.map((l) => { const { _id, ...x } = l; return [db.collection("coldzap_leads").doc(_id), x]; });
    let i = 0;
    do {
      const lote = db.batch(); ops.slice(i, i + 400).forEach(([ref, x]) => lote.set(ref, x)); i += 400;
      if (i >= ops.length) { if (novo) lote.set(listaRef, { ...dados, origem: "painel", criado_em: agora }); else lote.update(listaRef, dados); }
      await lote.commit();
    } while (i < ops.length);
    const arr = fd ? state.czFid : state.cz; const lst = arr.find((x) => x.id === id);
    if (lst) Object.assign(lst, dados); else arr.push({ id, ...dados, origem: "painel", criado_em: agora });
    novos.forEach((l) => { if (!state.czLeads.some((x) => x._id === l._id)) state.czLeads.push(l); });
    ir(fd ? { tipo: "disparo", id: fid } : { tipo: "czd", id }, true);
  } catch (e) {
    if (btn) btn.disabled = false;
    aviso(semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}
async function apagarCzLista(id, btn) {
  if (!db || !czPodeCriar()) return;
  btn.disabled = true;
  const refs = [...state.czLeads.filter((l) => l.disparo === id).map((l) => db.collection("coldzap_leads").doc(l._id)), db.collection("coldzap").doc(id)];
  try {
    for (let i = 0; i < refs.length; i += 400) { const lote = db.batch(); refs.slice(i, i + 400).forEach((r) => lote.delete(r)); await lote.commit(); }
    const z = czListaPorId(id);
    state.czLeads = state.czLeads.filter((l) => l.disparo !== id); state.cz = state.cz.filter((x) => x.id !== id); state.czFid = state.czFid.filter((x) => x.id !== id);
    ir(z?.fid_disparo ? { tipo: "disparo", id: z.fid_disparo } : { tipo: "coldzap" }, true);
  } catch (e) {
    btn.disabled = false; const m = $("czFormMsg");
    if (m) { m.textContent = semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível excluir agora."; m.classList.add("err"); }
  }
}

/* ---------- Cold mail: carta por fornecedor, pelo BillionMail ----------
   Cada documento é um envio (base inteira, metade A ou metade B) e fica na coleção "institucional" com frente: "coldmail"
   (mesmas regras de acesso: a empresa vê, quem opera edita). Os envios do mesmo fornecedor são agrupados pelo ID do cliente.
   Canais separados: aqui ficam só os números do e-mail. Os 20 a 30 leads da mesma base que vão pelo WhatsApp ficam no ColdZap. */
const normChave = (c) => String(c ?? "").replace(/\.0$/, "").trim().toLowerCase();
const temMetrica = (d) => num(d.bm?.delivered_pct) != null || num(d.bm?.opened_pct) != null || num(d.bm?.enviados) != null;
const cmEnviado = (d) => !!d.data_disparo && d.data_disparo <= hojeLocal();
function cmSituacao(d) {
  if (!d.data_disparo) return { k: "sem_data", chip: `<span class="chip neutro">E-mail sem data de disparo</span>` };
  if (d.data_disparo === hojeLocal() && !temMetrica(d)) return { k: "hoje", chip: `<span class="chip info">E-mail: disparo hoje</span>` };
  if (d.data_disparo > hojeLocal()) return { k: "programado", chip: `<span class="chip info sem-ponto"><i class="ti ti-calendar-event" aria-hidden="true"></i>E-mail programado para ${fmtData(d.data_disparo)}</span>` };
  if (!temMetrica(d)) return { k: "sem_metricas", chip: `<span class="chip neutro">E-mail enviado em ${fmtData(d.data_disparo)} · sem métricas</span>` };
  return { k: "ok", chip: `<span class="chip ok">E-mail enviado em ${fmtData(d.data_disparo)}</span>` };
}
const cmK = (d) => normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase();
/* ---------- Disparo conjunto: um disparo só para dois ou mais clientes ----------
   Quando as solicitações são de clientes do mesmo segmento, um disparo atende todos (a carta não cita o fornecedor).
   O envio (e a lista do ColdZap) guarda em "clientes" cada solicitação: { chave, empresa, produto, solicitante, data_solicitacao,
   retorno_em, orcamentos }. "empresa" leva os nomes curtos juntos (ex.: Alfa + Beta) e "chave", os IDs, por isso ele forma um grupo próprio: os números
   contam uma vez só, e cada cliente vê o disparo na página dele. O orçamento guarda em "clientes" (no ColdZap, "orc_para") os IDs
   de quem recebeu o pedido. */
const clientesDe = (d) => (Array.isArray(d?.clientes) && d.clientes.length > 1 ? d.clientes : []);
const semZero = (c) => String(c ?? "").replace(/\.0$/, "").trim();
const juntaEmpresa = (cs) => cs.map((c) => String(c.empresa || "").trim()).join(" + ");
const juntaChave = (cs) => cs.map((c) => semZero(c.chave)).join(" + ");
/* Nome curto para etiquetas e títulos: a primeira palavra; se duas forem iguais, o nome inteiro. */
function nomesCurtos(cs) {
  const p = cs.map((c) => String(c.empresa || "").trim().split(/\s+/)[0] || "Sem nome"); const rep = new Set(p.filter((x, i) => p.some((y, j) => j !== i && y.toLowerCase() === x.toLowerCase())).map((x) => x.toLowerCase()));
  return cs.map((c, i) => (rep.has(p[i].toLowerCase()) ? String(c.empresa || "").trim() : p[i]));
}
const nomeConj = (cs) => nomesCurtos(cs).join(" + ");
const tagConj = (n) => (n ? `<span class="tag conj" title="Um disparo só para ${n} clientes. Os números contam uma vez."><i class="ti ti-users" aria-hidden="true"></i>${n} clientes</span>` : "");
/* Clientes de um grupo de envios conjuntos, cada um com os envios em que entrou. */
function clientesDoGrupo(envios) {
  const g = new Map();
  envios.forEach((d) => clientesDe(d).forEach((c) => { const k = cmK(c); const x = g.get(k) || { k, envios: [] };
    Object.assign(x, { empresa: String(c.empresa || "").trim(), chave: semZero(c.chave), produto: c.produto || "", solicitante: c.solicitante || "", data_solicitacao: c.data_solicitacao || "" }); x.envios.push(d); g.set(k, x); }));
  return [...g.values()];
}
const conjDoCliente = (k) => cmFornecedores().filter((f) => f.clientes.some((c) => c.k === k));
const retornoDe = (d, k) => (k ? clientesDe(d).find((c) => cmK(c) === k)?.retorno_em : d.retorno_em) || "";
/* Clientes diferentes numa lista de grupos (o conjunto conta cada cliente dele uma vez). */
const nClientes = (fs) => new Set(fs.flatMap((f) => (f?.clientes?.length ? f.clientes.map((c) => c.k) : [f.k]))).size;
/* Com mais de uma lista do ColdZap no mesmo ID, cada lista é do envio com a data mais próxima. */
function envioDaLista(z, envios) {
  const ds = envios.filter((d) => d.data_disparo); const dz = String(z.data || "").slice(0, 10); if (!dz || !ds.length) return ds[ds.length - 1] || envios[envios.length - 1] || null;
  const dist = (d) => Math.abs(new Date(d.data_disparo) - new Date(dz)); return ds.reduce((m, d) => (dist(d) < dist(m) ? d : m));
}
const listasDoEnvio = (f, d) => (f.czs || []).filter((z) => envioDaLista(z, f.envios)?.id === d.id);
/* Para quem foi o orçamento, em nomes curtos. */
const paraQuem = (d, ks) => { const cs = clientesDe(d); if (!cs.length) return null; const n = nomesCurtos(cs); return cs.map((c, i) => ((ks || []).includes(cmK(c)) ? n[i] : null)).filter(Boolean); };
const juntaE = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1] : xs[0] || "");
/* Orçamentos de um cliente num envio conjunto. Quem opera conta pelos registros; quem só lê usa o número guardado ao salvar. */
const orcCliEmail = (k, d) => (state.podeEditar && state.orcOk ? (state.orcs || []).filter((o) => o.envio === d.id && (o.clientes || []).includes(k)).length : num(clientesDe(d).find((c) => cmK(c) === k)?.orcamentos) || 0);
const orcCliZap = (k, z) => (state.czOk ? state.czLeads.filter((l) => l.disparo === z.id && l.orcamento && (l.orc_para || []).includes(k)).reduce((b, l) => b + nOrcLead(l), 0) : num(z.metricas?.por_cliente?.[k]) || 0);
const orcDoCliente = (k, d, czs) => orcCliEmail(k, d) + czs.reduce((a, z) => a + orcCliZap(k, z), 0);
/* ---------- Disparo 1, Disparo 2…: os disparos de cada cliente ----------
   Nas listas, cada disparo do cliente é uma linha, com os números só dele. O número segue a data e é de cada cliente: o mesmo
   disparo conjunto pode ser o 2º de um e o 1º de outro. As metades A e B de um teste são um disparo só. O número não muda com o
   período escolhido. É só para mostrar: os totais do topo saem dos envios e contam o conjunto uma vez. */
function disparosDoGrupo(f) {
  const dia = (d) => Date.parse(d.data_disparo || "") || 0; const pares = paresAB(f.envios).filter(([a, b]) => Math.abs(dia(a) - dia(b)) <= 30 * 864e5);
  return [...pares, ...f.envios.filter((d) => !pares.some((x) => x.includes(d))).map((d) => [d])];
}
function disparosPorCliente() {
  const g = new Map();
  cmFornecedores().forEach((f) => disparosDoGrupo(f).forEach((envios) => { const conj = f.clientes.length > 0; const czs = envios.flatMap((d) => listasDoEnvio(f, d)); const data = envios.map((d) => d.data_disparo).filter(Boolean).sort()[0] || "";
    (conj ? f.clientes.filter((c) => envios.some((d) => c.envios.includes(d))).map((c) => c.k) : [f.k]).forEach((k) => { if (!g.has(k)) g.set(k, []); g.get(k).push({ f, kc: conj ? k : "", envios, czs, data }); }); }));
  g.forEach((ls) => ls.sort((a, b) => (a.data || "9999").localeCompare(b.data || "9999")).forEach((x, i) => { x.n = i + 1; }));
  return g;
}
/* O grupo só com os envios e as listas de um disparo. "so" guarda os envios, para o botão do retorno marcar só esse disparo. */
const recorte = ({ f, envios, czs }) => ({ ...f, envios, czs, cz: czs[0] || null, so: envios.map((d) => d.id), ultima: envios.map((d) => d.data_disparo || "").sort().pop() || "",
  programados: envios.filter((d) => cmSituacao(d).k === "programado"), semMetricas: envios.filter((d) => cmSituacao(d).k === "sem_metricas"), s: instSomar(envios.filter(cmEnviado)),
  resp: envios.reduce((a, d) => a + (num(d.respostas) || 0), 0), orc: envios.reduce((a, d) => a + (num(d.orcamentos) || 0), 0), clientes: f.clientes.map((c) => ({ ...c, envios: c.envios.filter((d) => envios.includes(d)) })) });
/* As linhas do período: o cliente com disparo mais recente vem primeiro, e os disparos dele ficam juntos, do 1º ao último. */
function linhasDisparo(mes = "", soEmail = false) {
  const noMes = (dt) => !mes || String(dt || "").startsWith(mes); const dz = (z) => String(z.data || "").slice(0, 10); const out = [];
  disparosPorCliente().forEach((ls, k) => ls.forEach((x) => {
    const envios = x.envios.filter((d) => noMes(d.data_disparo)); const czs = soEmail ? [] : x.czs.filter((z) => noMes(dz(z))); if (!envios.length && !czs.length) return;
    const ref = x.envios[x.envios.length - 1]; const c = x.kc ? clientesDe(ref).find((y) => cmK(y) === k) || {} : ref;
    out.push({ k, n: x.n, conj: !!x.kc, envios, czs, clientes: [], empresa: String(c.empresa || "").trim(), chave: semZero(c.chave), produto: c.produto || "", solicitante: c.solicitante || "",
      ultima: [...envios.map((d) => d.data_disparo || ""), ...czs.map(dz)].sort().pop() || "", partes: [{ f: recorte(x), kc: x.kc }] });
  }));
  return ordenaLinhas(out);
}
function ordenaLinhas(ls) {
  const rec = new Map(); const pos = new Map(); ls.forEach((l) => { if (!pos.has(l.k)) pos.set(l.k, pos.size); if (l.ultima > (rec.get(l.k) || "")) rec.set(l.k, l.ultima); });
  return ls.sort((a, b) => (rec.get(b.k) || "").localeCompare(rec.get(a.k) || "") || pos.get(a.k) - pos.get(b.k) || a.n - b.n);
}
const nForns = (ls) => new Set(ls.map((l) => l.k)).size;
/* Número do disparo no cliente; no conjunto, o de cada um (ex.: Alfa 2 · Beta 1). */
const numDisparo = (g, k, d) => (g.get(k) || []).find((x) => x.envios.includes(d))?.n || "";
const numsDisparo = (g, f, d) => { if (!f.clientes.length) return [`Disparo ${numDisparo(g, f.k, d)}`]; const n = nomesCurtos(f.clientes); return f.clientes.map((c, i) => `${n[i]}: Disparo ${numDisparo(g, c.k, d)}`); };
const tagNum = (tx) => `<span class="tag num">${esc(tx)}</span>`;
/* Etiqueta do disparo conjunto, com os parceiros no título. */
const tagLinha = (x) => { const cj = (x.partes || []).filter((p) => p.kc); if (!cj.length) return ""; const nomes = [...new Set(cj.flatMap((p) => { const n = nomesCurtos(p.f.clientes); return p.f.clientes.map((c, i) => (c.k === p.kc ? "" : n[i])).filter(Boolean); }))];
  return `<span class="tag conj" title="Disparo feito junto com ${esc(juntaE(nomes))}"><i class="ti ti-users" aria-hidden="true"></i>Conjunto</span>`; };
const notaConj = (xs) => (xs.some((x) => x.conj) ? `<p class="note" style="margin-top:10px"><b>Conjunto:</b> um disparo só para mais de um cliente. Ele aparece na linha de cada um, com os leads e as respostas do disparo inteiro, e conta uma vez só no total; os orçamentos são os de cada cliente.</p>` : "");
/* Retorno da linha: o que estiver sem resposta vem primeiro; senão, o do disparo mais recente. */
function retornoLinha(x) {
  const rs = (x.partes || (x.f ? [{ f: x.f, kc: "" }] : [])).map((p) => ({ ...p, r: cmRetorno(p.f, p.kc) }));
  return rs.find((p) => p.r.k === "pendente") || rs.reduce((m, p) => (!m || (p.f.ultima || "") >= (m.f.ultima || "") ? p : m), null);
}
const retornoLinhaHtml = (x, botao) => { const p = retornoLinha(x); return p ? cmRetornoHtml(p.f, botao, p.kc) : botao ? `<span class="note">—</span>` : ""; };
/* Dias úteis (segunda a sexta) depois de uma data AAAA-MM-DD. Feriados não entram na conta. */
function diasUteis(iso, n) {
  if (!iso) return ""; const [y, m, d] = iso.split("-").map(Number); const dt = new Date(y, m - 1, d);
  let falta = n; while (falta > 0) { dt.setDate(dt.getDate() + 1); const s = dt.getDay(); if (s !== 0 && s !== 6) falta--; }
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
const bounceAlto = (d) => (num(d.bm?.bounced_pct) ?? 0) > 5;
/* Saúde do envio pelas faixas do time: bounce sobre os enviados e leitura sobre os entregues. */
function saudeEnvio(d) {
  if (!temMetrica(d)) return [];
  const a = []; const b = num(d.bm?.bounced_pct); const s = instSomar([d]);
  if (b != null && b > 5) a.push({ nivel: "bad", t: `Bounce de ${br(b)}%: base suja. Limpe a base antes do próximo disparo.` });
  else if (b != null && b >= 2) a.push({ nivel: "atencao", t: `Bounce de ${br(b)}%: atenção, o ideal é ficar abaixo de 2%.` });
  if (num(d.bm?.opened_pct) != null && s.entregues && pct(s.abertos, s.entregues) < 20) a.push({ nivel: "atencao", t: `Leitura de ${br(pct(s.abertos, s.entregues))}%: abaixo de 20% costuma indicar caixa de spam ou assunto fraco.` });
  return a;
}
const saudeHtml = (d) => saudeEnvio(d).map((a) => `<p class="saude ${a.nivel}"><i class="ti ti-alert-triangle" aria-hidden="true"></i>${esc(a.t)}</p>`).join("");

/* ---------- Envios de e-mail com números, para o Estudo das cartas e o resumo do mês ----------
   Junta os envios do Cold mail, da Reativação (por produto e por segmento) e do Institucional que já têm números do BillionMail,
   num formato só. A comparação justa é pela taxa de resposta (sobre os entregues); a leitura mostra a força do assunto e os cliques
   e respostas, a força da carta. A base de comparação é a média dos envios do filtro escolhido. Só o e-mail entra (o WhatsApp não). */
const FRENTE_GANCHO = { coldmail: "Cold mail", produto: "Reativação por produto", necessidade: "Reativação por segmento", institucional: "Institucional" };
function enviosEstudo() {
  const hj = hojeLocal(); const out = [];
  const mot = (d) => ({ motivo: d.arvore_motivo || "", trechos: d.arvore_trechos || "" });
  const nums = (d) => { const c = instCalc(d); return { env: c.env, ent: c.entregues, alc: c.entregues, abertos: c.abertos, cliques: c.cliques, resp: c.respostas, orc: c.orcamentos }; };
  state.cm.filter((d) => cmEnviado(d) && temMetrica(d)).forEach((d) => out.push({ f: "coldmail", fr: "coldmail", canal: "email", arv: arvDe(d), nome: String(d.empresa || "").trim(), sub: baseNome(d), data: d.data_disparo,
    gancho: d.gancho || "", assunto: d.assunto || "", carta: d.carta || "", ...mot(d), ...nums(d), ir: `cmf:${cmK(d)}`, editar: `cm:${d.id}` }));
  state.inst.filter((d) => d.data_disparo && d.data_disparo <= hj && temMetrica(d)).forEach((d) => out.push({ f: "institucional", fr: "institucional", canal: "email", arv: arvDe(d), nome: d.segmento || "Institucional", sub: baseNome(d), data: d.data_disparo,
    gancho: d.gancho || "", assunto: d.assunto || "", carta: d.carta || "", ...mot(d), ...nums(d), ir: `inst:${d.id}`, editar: `inst:${d.id}` }));
  state.disparos.filter((d) => dataEnvio(d) && temMetrica(d)).forEach((d) => { const em = metricasDisparo(d).email; const pa = pastaDe(d);
    out.push({ f: visaoDe(d), fr: "reativacao", canal: "email", arv: arvDe(d), nome: `${pa ? pa.nome + " · " : ""}${d.nome || ""}`, sub: d.segmento || "", data: String(dataEnvio(d)).slice(0, 10),
      gancho: d.gancho || "", assunto: d.carta || "", carta: d.carta_texto || "", ...mot(d), ...nums(d), resp: em.respostas || 0, orc: em.pedidos || 0, ir: `disparo:${d.id}`, editar: d.manual ? `fid-editar:${d.id}` : "" }); });
  return out.sort((a, b) => String(b.data).localeCompare(String(a.data)));
}
/* ---------- Estudo das cartas: a árvore de cada frente (base › abordagem › tema) ----------
   Cada frente tem a sua árvore, e cada canal é lido à parte: no e-mail, a taxa de resposta é sobre os entregues (números do
   BillionMail); no WhatsApp, sobre as mensagens enviadas (listas do ColdZap e da Reativação). Os dois canais não se misturam. */
const FRENTES_ARV = { coldmail: "Cold mail", coldzap: "ColdZap", reativacao: "Reativação", institucional: "Institucional" };
const CANAIS_ARV = { email: "E-mail", whatsapp: "WhatsApp" };
function enviosArvore() {
  const hj = hojeLocal(); const out = enviosEstudo();
  state.cz.forEach((d) => { const m = czMetricas(d); const dt = String(d.data || "").slice(0, 10); if (!dt || dt > hj || !m.enviados) return;
    const em = state.cm.filter((c) => normChave(c.chave) && normChave(c.chave) === normChave(d.chave) && c.arvore_tema === d.arvore_tema && c.arvore_motivo).sort((p, q) => String(p.data_disparo).localeCompare(String(q.data_disparo))).pop();
    out.push({ f: "coldzap", fr: "coldzap", canal: "whatsapp", arv: arvDe(d), nome: String(d.empresa || "").trim(), sub: d.produto || "", data: dt, assunto: "", carta: "", motivo: em?.arvore_motivo || "",
      env: m.enviados, alc: m.enviados, resp: m.respostas, orc: m.orcamentos, ir: `czd:${d.id}`, editar: `cz-editar:${d.id}` }); });
  state.disparos.filter((d) => dataEnvio(d)).forEach((d) => { const w = metricasDisparo(d).whatsapp; if (!w.enviados) return; const pa = pastaDe(d);
    out.push({ f: visaoDe(d), fr: "reativacao", canal: "whatsapp", arv: arvDe(d), nome: `${pa ? pa.nome + " · " : ""}${d.nome || ""}`, sub: d.segmento || "", data: String(dataEnvio(d)).slice(0, 10), assunto: "", carta: "", motivo: d.arvore_motivo || "",
      env: w.enviados, alc: w.enviados, resp: w.respostas, orc: w.pedidos, ir: `disparo:${d.id}`, editar: d.manual ? `fid-editar:${d.id}` : "" }); });
  return out.sort((a, b) => String(b.data).localeCompare(String(a.data)));
}
function arvNums(lista) {
  const s = { alc: 0, resp: 0, orc: 0 }; lista.forEach((e) => Object.keys(s).forEach((k) => (s[k] += e[k] || 0)));
  return { n: lista.length, ...s, taxa: pct(s.resp, s.alc), lista };
}
const arvPoucoVolume = (x) => x.n < 3 || x.resp < 5;
const arvClassificado = (e) => !!(e.arv?.base && e.arv?.abordagem && e.arv?.tema);
const arvDoPeriodo = () => { const mes = state.gMes; return enviosArvore().filter((e) => !mes || String(e.data).startsWith(mes)); };
/* Frente e canal do estudo: sem escolha, a primeira frente com envios; o canal só aparece quando a frente tem os dois. */
function arvFiltro(todos) {
  const fr = FRENTES_ARV[state.gFrente] ? state.gFrente : Object.keys(FRENTES_ARV).find((k) => todos.some((e) => e.fr === k)) || "coldmail";
  const canais = Object.keys(CANAIS_ARV).filter((c) => todos.some((e) => e.fr === fr && e.canal === c));
  const canal = canais.includes(state.gCanal) ? state.gCanal : canais[0] || (fr === "coldzap" ? "whatsapp" : "email");
  return { fr, canal, canais };
}
function arvEnvioHtml(e) {
  const nums = e.canal === "email" ? `${e.ent} entregues · lido ${pctTxt(e.abertos, e.ent)} · cliques ${pctTxt(e.cliques, e.ent)}` : `${e.env} enviados`;
  return `<div class="g-envio"><div><button type="button" class="linkbtn" data-ir="${esc(e.ir)}">${esc(e.nome)}</button> <span class="note">${fmtData(e.data)}${e.sub ? " · " + esc(e.sub) : ""}${e.assunto ? ` · “${marcarTrechos(String(e.assunto).trim(), e.trechos)}”` : ""}</span></div>
    <span class="note">${nums} · ${e.resp} resposta(s), <b>${pctTxt(e.resp, e.alc)}</b> · ${e.orc} orçamento(s)</span>${e.motivo ? `<p class="arv-porque"><b>Por que ${esc(e.arv.tema)}:</b> ${esc(e.motivo)}${e.canal === "whatsapp" ? ` <span class="note">(pela carta do e-mail deste disparo)</span>` : ""}</p>` : ""}${e.carta ? `<details class="carta-env"><summary>Ver a carta</summary>${e.trechos ? `<p class="note" style="margin-top:8px"><mark>Destacado</mark> na carta e no assunto: o que define o tema.</p>` : ""}<div class="carta-txt">${marcarTrechos(e.carta, e.trechos)}</div></details>` : ""}</div>`;
}
/* Um ramo: nome, barra da taxa de resposta (em relação à maior taxa da frente) e números. Ramo vazio fica à vista, sem abrir. */
function arvRamo(nivel, nome, sobre, x, ref, corpo, aberto) {
  const topo = `<span class="arv-nome"><b>${esc(nome)}</b>${sobre ? `<small>${esc(sobre)}</small>` : ""}</span>`;
  if (!x.n) return `<div class="arv-ramo arv-n${nivel} arv-vazio">${topo}<span class="note">Nenhum envio ainda</span></div>`;
  const dif = Math.round((x.taxa - ref.media) * 10) / 10; const w = ref.max ? Math.max(4, Math.round((x.taxa / ref.max) * 100)) : 0;
  const chips = arvPoucoVolume(x) ? `<span class="chip neutro" title="${x.n} envio(s) e ${x.resp} resposta(s): trate como pista, não como conclusão">pouco volume</span>`
    : nivel > 1 && Math.abs(dif) >= 0.1 ? `<span class="chip ${dif > 0 ? "ok" : "neutro"}">${br(Math.abs(dif))} p.p. ${dif > 0 ? "acima" : "abaixo"} da média</span>` : "";
  return `<details class="arv-ramo arv-n${nivel}"${aberto ? " open" : ""}><summary>${topo}
    <span class="arv-barra" aria-hidden="true"><i style="width:${w}%"></i></span>
    <span class="arv-nums"><span><b>${br(x.taxa)}%</b>resposta</span><span><b>${x.n}</b>envio(s)</span><span><b>${x.resp}</b>respostas</span><span><b>${x.orc}</b>orçamentos</span></span>${chips}</summary>
    <div class="arv-filhos">${corpo}</div></details>`;
}
function telaGanchos() {
  cab("Estudo das cartas", "Cada frente tem a sua árvore: de qual base veio o envio, qual foi a abordagem e do que a carta tratou. A comparação é pela taxa de resposta.");
  if (!state.carregado.inst || !state.carregado.disparos || !state.carregado.cz) return carregando();
  const todos = enviosArvore(); const { fr, canal, canais } = arvFiltro(todos); const email = canal === "email";
  const ds = arvDoPeriodo().filter((e) => e.fr === fr && e.canal === canal);
  const com = ds.filter(arvClassificado); const sem = ds.filter((e) => !arvClassificado(e)); const tot = arvNums(ds);
  const de = (l, k, v) => l.filter((e) => e.arv[k] === v);
  const arvore = ARV_BASES.map(([b, sb]) => { const lb = de(com, "base", b);
    return { nome: b, sobre: sb, x: arvNums(lb), filhos: ARV_ABORDAGENS.map(([a, sa]) => { const la = de(lb, "abordagem", a);
      return { nome: a, sobre: sa, x: arvNums(la), filhos: ARV_TEMAS.map(([t, st]) => ({ nome: t, sobre: st, x: arvNums(de(la, "tema", t)) })).filter((z) => z.x.n).sort((p, q) => q.x.taxa - p.x.taxa || q.x.n - p.x.n) }; }) }; });
  const taxas = arvore.flatMap((b) => [b.x, ...b.filhos.flatMap((a) => [a.x, ...a.filhos.map((t) => t.x)])]).filter((x) => x.n).map((x) => x.taxa);
  const ref = { max: Math.max(0, ...taxas), media: arvNums(com).taxa };
  const htmlArvore = arvore.map((b) => arvRamo(1, b.nome, b.sobre, b.x, ref,
    b.filhos.map((a) => arvRamo(2, a.nome, a.sobre, a.x, ref,
      a.filhos.map((t) => arvRamo(3, t.nome, t.sobre, t.x, ref, `<div class="g-envios">${t.x.lista.map(arvEnvioHtml).join("")}</div>`, false)).join(""), true)).join(""), true)).join("");
  /* Por tema: todos os envios de cada tema na frente, com a taxa da Direta e da Indireta lado a lado. */
  const celula = (l) => { const x = arvNums(l); return x.n ? `${br(x.taxa)}% <small>(${x.n})</small>` : `<span class="note">—</span>`; };
  const temas = ARV_TEMAS.map(([t]) => ({ t, l: de(com, "tema", t) })).filter((z) => z.l.length).map((z) => ({ ...z, x: arvNums(z.l) })).sort((a, b) => b.x.taxa - a.x.taxa || b.x.n - a.x.n);
  const tabTemas = `<div class="tbl-wrap"><table class="arv-temas"><thead><tr><th>Tema</th><th class="num">Envios</th><th class="num">Resposta</th><th class="num">Direta</th><th class="num">Indireta</th><th class="num">Orçamentos</th></tr></thead><tbody>
    ${temas.map((z) => `<tr><td><b>${esc(z.t)}</b>${arvPoucoVolume(z.x) ? ` <span class="chip neutro">pouco volume</span>` : ""}</td><td class="num">${z.x.n}</td><td class="num"><b>${br(z.x.taxa)}%</b> <small>(${z.x.resp})</small></td><td class="num">${celula(de(z.l, "abordagem", "Direta"))}</td><td class="num">${celula(de(z.l, "abordagem", "Indireta"))}</td><td class="num">${z.x.orc}</td></tr>`).join("")}
  </tbody></table></div><p class="note" style="margin:8px 0 0">Entre parênteses: as respostas, na coluna Resposta, e os envios, nas colunas Direta e Indireta.</p>`;
  const usados = new Set(todos.filter(arvClassificado).map((e) => e.arv.tema));
  const niveis = `<div class="g-bib">${ARV_NIVEIS.map(([k, rot, lista], i) => `<div><b>${i + 1}. ${esc(rot)}</b><ul>${lista.map(([n, sb]) => `<li><span>${esc(n)}</span>${k === "tema" ? (usados.has(n) ? `<span class="chip ok">testado</span>` : `<span class="chip neutro">sem envio</span>`) : ""}<small>${esc(sb)}</small></li>`).join("")}</ul></div>`).join("")}</div>`;
  const rotSel = (id, ic, rot, opcoes) => `<label for="${id}" class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ${ic}" aria-hidden="true" style="font-size:17px"></i>${rot} <select id="${id}">${opcoes}</select></label>`;
  return `<div class="pilha">
    <div class="acoes periodo g-filtros">
      ${rotSel("gFrente", "ti-layout-columns", "Frente", Object.entries(FRENTES_ARV).map(([k, n]) => `<option value="${k}"${k === fr ? " selected" : ""}>${n}</option>`).join(""))}
      ${canais.length > 1 ? rotSel("gCanal", "ti-arrows-split", "Canal", canais.map((c) => `<option value="${c}"${c === canal ? " selected" : ""}>${CANAIS_ARV[c]}</option>`).join("")) : `<span class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ${email ? "ti-mail" : "ti-brand-whatsapp"}" aria-hidden="true" style="font-size:17px"></i>Canal: ${CANAIS_ARV[canal]}</span>`}
      ${todos.length ? rotSel("gMes", "ti-calendar-month", "Período", `<option value="">Todos os meses</option>${mesesDe(todos.map((e) => e.data)).map((m) => `<option value="${m}"${state.gMes === m ? " selected" : ""}>${nomeMes(m)}</option>`).join("")}`) : ""}
    </div>
    <div class="analise-nota"><i class="ti ti-info-circle" aria-hidden="true"></i><span>${ds.length ? `<b>${FRENTES_ARV[fr]} · ${CANAIS_ARV[canal]}:</b> ${tot.n} envio(s), ${tot.alc} ${email ? "e-mails entregues" : "mensagens enviadas"}, <b>${br(tot.taxa)}%</b> de resposta (${tot.resp}) e ${tot.orc} orçamento(s). ` : ""}Como ler: abra os ramos para descer de nível, <b>Base › Abordagem › Tema</b>. A barra compara a taxa de resposta de cada ramo com a do ramo que mais respondeu. A taxa é sobre os ${email ? "e-mails entregues" : "WhatsApps enviados"}${canais.length > 1 ? "; troque o canal para ver o outro" : ""}. Com menos de 3 envios ou de 5 respostas, trate como pista.</span></div>
    ${state.podeEditar && com.length ? `<div class="acoes"><button type="button" class="btn secundario" data-claude="ganchos"><i class="ti ti-sparkles" aria-hidden="true"></i>Pedir à IA o estudo das cartas</button><span class="note">Junta os números e as cartas de cada ramo desta frente para a IA explicar o que funcionou.</span></div>` : ""}
    ${secao("h-ga", "ti-hierarchy", "A árvore", com.length ? `${com.length} envio(s) classificado(s)` : "", com.length ? `<div class="arvore">${htmlArvore}</div>`
      : vazio("ti-hierarchy", ds.length ? "Nenhum envio classificado nesta frente." : "Nenhum envio com números nesta frente ainda.", ds.length ? "Classifique os envios abaixo (base, abordagem e tema) para eles entrarem na árvore." : email ? "Os envios entram quando o e-mail já saiu e tem os números do BillionMail." : "As listas entram quando já têm mensagens marcadas como enviadas."))}
    ${temas.length ? secao("h-gt", "ti-list-numbers", "Por tema", "Todos os envios do tema nesta frente", tabTemas) : ""}
    ${sem.length && state.podeEditar ? secao("h-gs", "ti-pencil", "Envios sem classificação", `${sem.length} envio(s) com números`, `<p class="note" style="margin:0 0 8px">Classifique estes envios (base, abordagem e tema) para eles entrarem no estudo.</p><ul class="g-sem">${sem.map((e) => `<li>${e.editar ? `<button type="button" class="linkbtn" data-ir="${esc(e.editar)}">` : ""}${fmtData(e.data)} · ${esc(e.nome)}${e.sub ? " · " + esc(e.sub) : ""}${e.editar ? "</button>" : ""}</li>`).join("")}</ul>`) : ""}
    ${secao("h-gb", "ti-books", "Os níveis da árvore", (() => { const n = ARV_TEMAS.filter(([t]) => !usados.has(t)).length; return n ? `${n} tema(s) ainda sem envio` : "Todos os temas já têm envio"; })(), niveis)}
  </div>`;
}
/* Pedido à IA: a árvore da frente e do canal escolhidos, com os números e as cartas de cada ramo. */
function pedidoGanchos() {
  const todos = enviosArvore(); const { fr, canal } = arvFiltro(todos); const mes = state.gMes; const email = canal === "email";
  const com = arvDoPeriodo().filter((e) => e.fr === fr && e.canal === canal && arvClassificado(e));
  if (!com.length) return "Ainda não há envios classificados com números nesta frente e canal. Classifique os envios (base, abordagem e tema) para fazer o estudo.";
  const m = arvNums(com);
  const linha = (e) => [`- ${fmtData(e.data)} · ${e.nome}${e.sub ? " · " + e.sub : ""}${e.assunto ? ` · assunto: "${String(e.assunto).trim()}"` : ""} · ${email ? `${e.ent} entregues · leitura ${pctTxt(e.abertos, e.ent)} · cliques ${pctTxt(e.cliques, e.ent)}` : `${e.env} enviados`} · ${e.resp} resposta(s) · ${e.orc} orçamento(s)`,
    ...(e.carta ? ["  Carta:", ...String(e.carta).split("\n").map((l) => "  " + l)] : email ? ["  Carta: não registrada no painel"] : [])].join("\n");
  const resumo = (rot, k, lista) => [rot, ...lista.map(([v]) => { const x = arvNums(com.filter((e) => e.arv[k] === v)); return x.n ? `- ${v}: ${x.n} envio(s) · resposta ${br(x.taxa)}% (${x.resp}) · ${x.orc} orçamento(s)` : `- ${v}: nenhum envio`; })];
  const ramos = [];
  ARV_BASES.forEach(([b]) => ARV_ABORDAGENS.forEach(([a]) => ARV_TEMAS.forEach(([t]) => { const l = com.filter((e) => e.arv.base === b && e.arv.abordagem === a && e.arv.tema === t); if (l.length) ramos.push({ trilha: `${b} › ${a} › ${t}`, x: arvNums(l) }); })));
  return [
    naIA("Faça um estudo das nossas cartas pela árvore de classificação do time (base › abordagem › tema), com as skills gerador-de-cold-mail e entregabilidade-cold-mail.", "Faça um estudo das nossas cartas pela árvore de classificação do time (base › abordagem › tema)."), "", ...naIA([], [IA_CONTEXTO, ""]),
    "A árvore: 1. Base: Metabase (quem já cotou) ou Enriquecida (leads novos). 2. Abordagem: Direta (o mesmo produto que o lead cotou) ou Indireta (outro produto, ligado à cotação ou ao segmento). 3. Tema: " + ARV_TEMAS.map(([t, sb]) => `${t} (${sb.replace(/\.$/, "").toLowerCase()})`).join("; ") + ".",
    `FRENTE: ${FRENTES_ARV[fr]} · CANAL: ${CANAIS_ARV[canal]} · PERÍODO: ${mes ? nomeMes(mes) : "todos os meses"}`,
    `TOTAL: ${m.n} envio(s) · resposta ${br(m.taxa)}% (${m.resp} de ${m.alc} ${email ? "entregues" : "enviados"}) · ${m.orc} orçamento(s)`, "",
    ...resumo("POR BASE", "base", ARV_BASES), "", ...resumo("POR ABORDAGEM", "abordagem", ARV_ABORDAGENS), "", ...resumo("POR TEMA", "tema", ARV_TEMAS), "",
    ...ramos.sort((p, q) => q.x.taxa - p.x.taxa).flatMap((z) => [`RAMO: ${z.trilha}`, `Resumo: ${z.x.n} envio(s) · resposta ${br(z.x.taxa)}% (${z.x.resp}) · ${z.x.orc} orçamento(s)`, ...z.x.lista.map(linha), ""]),
    "O QUE EU PRECISO",
    "1. O que a árvore mostra em cada nível (base, abordagem e tema), dizendo quando o volume é pequeno demais para concluir.",
    `2. Por que cada ramo teve esse desempenho: separe ${email ? "o assunto (leitura) e a carta (cliques e respostas)" : "a mensagem"} do que vem do produto, do fornecedor ou da base.`,
    "3. O que as cartas que mais funcionaram têm em comum (primeira linha, dor, oferta, pergunta, convite) e o que as outras não têm.",
    "4. Quais ramos repetir e quais testar a seguir, inclusive os temas e as abordagens ainda sem envio, com um plano de teste A/B para confirmar.",
  ].join("\n");
}
const baseNome = (d) => (d.base_ab === "A" || d.base_ab === "B" ? `Base ${d.base_ab}` : "Base inteira");
/* Fornecedores: envios agrupados pelo ID do cliente (ou pelo nome, se faltar o ID). */
function cmFornecedores(lista = state.cm) {
  const g = {};
  lista.forEach((d) => { const k = normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase(); (g[k] ||= { k, envios: [] }).envios.push(d); });
  return Object.values(g).map((f) => {
    f.envios.sort((a, b) => (a.data_disparo || "").localeCompare(b.data_disparo || "") || (a.base_ab || "").localeCompare(b.base_ab || ""));
    const ref = f.envios[f.envios.length - 1];
    f.empresa = String(ref.empresa || "").trim(); f.chave = String(ref.chave || "").replace(/\.0$/, "").trim(); f.produto = ref.produto || ""; f.solicitante = ref.solicitante || "";
    f.ultima = f.envios.reduce((m, d) => (d.data_disparo > m ? d.data_disparo : m), "");
    f.programados = f.envios.filter((d) => cmSituacao(d).k === "programado");
    f.semMetricas = f.envios.filter((d) => cmSituacao(d).k === "sem_metricas");
    f.s = instSomar(f.envios.filter(cmEnviado));
    f.resp = f.envios.reduce((a, d) => a + (num(d.respostas) || 0), 0); f.orc = f.envios.reduce((a, d) => a + (num(d.orcamentos) || 0), 0);
    f.czs = state.cz.filter((z) => normChave(z.chave) === f.k).sort((a, b) => String(a.data || "").localeCompare(String(b.data || ""))); f.cz = f.czs[0] || null;
    f.clientes = clientesDoGrupo(f.envios); f.nome = f.empresa;
    if (f.clientes.length) { f.nome = juntaEmpresa(f.clientes); f.empresa = nomeConj(f.clientes); f.solicitante = [...new Set(f.clientes.map((c) => c.solicitante).filter(Boolean))].join(" e "); }
    return f;
  }).sort((a, b) => (b.ultima || "").localeCompare(a.ultima || ""));
}
const cmTotais = (lista = state.cm) => { const s = instSomar(lista.filter((d) => cmEnviado(d) && temMetrica(d))); s.respostas = lista.reduce((a, d) => a + (num(d.respostas) || 0), 0); s.orcamentos = lista.reduce((a, d) => a + (num(d.orcamentos) || 0), 0); return s; };
function cmKpis(s, nForn, base) {
  const itens = [
    ["Fornecedores", nForn, `${s.n} envio(s) com números do BillionMail`, false, "ti-building-store"],
    ...(base ? [["Tamanho da base", base.tamanho, base.sub, false, "ti-users-group"],
      ["Base limpa", base.limpa, base.tamanho ? `${br(pct(base.limpa, base.tamanho))}% do tamanho · todos os envios` : "sem base no período", false, "ti-database", base.tamanho ? pct(base.limpa, base.tamanho) : null]] : []),
    ["Entregues", s.entregues, s.env ? `${br(pct(s.entregues, s.env))}% dos ${s.env} enviados` : "lance os números do BillionMail", false, "ti-mail-check", s.env ? pct(s.entregues, s.env) : null],
    ["% lido", `${br(pct(s.abertos, s.entregues))}%`, `${s.abertos} abertos`, false, "ti-mail-opened", s.entregues ? pct(s.abertos, s.entregues) : null],
    ["Cliques no link", s.cliques, `${br(pct(s.cliques, s.entregues))}% dos entregues`, false, "ti-click"],
    ["Respostas", s.respostas, "pelo e-mail", false, "ti-message-circle"],
    ["Orçamentos", s.orcamentos, `${br(pct(s.orcamentos, s.respostas))}% das respostas (conversão)`, true, "ti-file-invoice"],
  ];
  return kpiGrid(nForn == null ? itens.slice(1) : itens, base ? "k4" : "");
}
const linhaCm = (d) => { const s = instSomar([d]); const temNum = temMetrica(d); const tr = (v) => (temNum ? v : "—");
  return `<td class="num">${num(d.base_limpa) ?? "—"}</td><td class="num">${tr(s.entregues)}</td><td class="num">${tr(br(pct(s.abertos, s.entregues)) + "%")}</td><td class="num">${tr(s.cliques)}</td><td class="num">${num(d.respostas) ?? "—"}</td><td class="num">${num(d.orcamentos) ?? "—"}</td>`; };

/* Situação do fornecedor: o envio de hoje, o próximo programado, o que falta lançar ou o último enviado. */
const cmSitForn = (f) => { const hojeE = f.envios.find((d) => cmSituacao(d).k === "hoje"); return hojeE ? cmSituacao(hojeE) : f.programados.length ? cmSituacao(f.programados[0]) : f.semMetricas.length ? cmSituacao(f.semMetricas[0]) : cmSituacao(f.envios[f.envios.length - 1]); };
/* Retorno ao solicitante: o cold mail é pedido por outro time, e no fim da semana a operação responde com o disparo feito e as
   métricas. Cada envio guarda a data do retorno (retorno_em); o fornecedor fica "A responder" enquanto algum envio já feito não
   tiver retorno. Envio ainda não feito (programado ou sem data) não entra. */
const cmRetorno = (f, kc) => {
  /* Disparo conjunto: cada cliente é uma solicitação, com o retorno dela. Sem kc, o resumo de todos. */
  if (f.clientes?.length && !kc) { const rs = f.clientes.map((c) => cmRetorno(f, c.k)); const vale = rs.filter((r) => r.k !== "aguardando"); if (!vale.length) return { k: "aguardando" };
    const ok = vale.filter((r) => r.k === "ok"); return { k: ok.length < vale.length ? "pendente" : "ok", conj: true, n: ok.length, total: vale.length, falta: [], data: ok.map((r) => r.data).sort().pop() }; }
  const feitos = (kc ? f.clientes.find((c) => c.k === kc)?.envios || [] : f.envios).filter(cmEnviado); if (!feitos.length) return { k: "aguardando" };
  const falta = feitos.filter((d) => !retornoDe(d, kc)); const datas = feitos.map((d) => retornoDe(d, kc)).filter(Boolean).sort();
  return falta.length ? { k: "pendente", falta } : { k: "ok", data: datas[datas.length - 1] }; };

/* Botão (operação) ou etiqueta (leitura) do retorno. Na caixa do fornecedor é só etiqueta, porque a caixa inteira já é um botão. */
function cmRetornoHtml(f, botao, kc = "") {
  const r = cmRetorno(f, kc); if (r.k === "aguardando") return botao ? `<span class="note">Aguardando envio</span>` : "";
  const pode = botao && state.podeEditar; const emp = esc((kc && f.clientes.find((c) => c.k === kc)?.empresa) || f.empresa || "este fornecedor"); const cli = (kc ? ` data-retorno-cli="${esc(kc)}"` : "") + (f.so ? ` data-retorno-so="${esc(f.so.join(","))}"` : "");
  if (r.k === "pendente") return pode
    ? `<button type="button" class="chip pendente sem-ponto" data-retorno="${esc(f.k)}"${cli} title="Clique quando responder ao solicitante (disparo feito e métricas)" aria-label="Marcar a solicitação de ${emp} como respondida"><i class="ti ti-circle-dashed" aria-hidden="true"></i>A responder</button>`
    : `<span class="chip pendente sem-ponto"><i class="ti ti-circle-dashed" aria-hidden="true"></i>A responder</span>`;
  const quando = fmtData(r.data);
  return pode
    ? `<button type="button" class="chip ok sem-ponto" data-retorno-desfazer="${esc(f.k)}"${cli} title="Respondida em ${quando}. Clique para desmarcar" aria-label="Respondida em ${quando}. Desmarcar o retorno de ${emp}"><i class="ti ti-circle-check" aria-hidden="true"></i>Respondida ${quando.slice(0, 5)}</button>`
    : `<span class="chip ok sem-ponto" title="Respondida em ${quando}"><i class="ti ti-circle-check" aria-hidden="true"></i>Respondida ${quando.slice(0, 5)}</span>`;
}
/* Marca (hoje) os envios feitos sem retorno, ou desmarca o último retorno. Muda na tela na hora e volta atrás se o banco recusar. */
async function cmMarcarRetorno(k, marcar, kc = "", so = "") {
  if (!state.podeEditar) return;
  const f0 = cmFornecedores().find((x) => x.k === k); if (!f0) return; const ids = so ? so.split(",") : null; const f = ids ? recorte({ f: f0, envios: f0.envios.filter((d) => ids.includes(d.id)), czs: [] }) : f0;
  const r = cmRetorno(f, kc); if (r.conj) return; let alvo, valor;
  if (marcar) { if (r.k !== "pendente") return; alvo = r.falta; valor = hojeLocal(); }
  else {
    if (r.k !== "ok") return;
    if (!window.confirm(`Desmarcar o retorno de ${(kc && f.clientes.find((c) => c.k === kc)?.empresa) || f.empresa || "este fornecedor"}?\n\nA solicitação volta para "A responder".`)) return;
    alvo = f.envios.filter((d) => retornoDe(d, kc) === r.data); valor = null;
  }
  const muda = (d) => (kc ? { clientes: d.clientes.map((c) => (cmK(c) === kc ? { ...c, retorno_em: valor } : c)) } : { retorno_em: valor });
  const novo = alvo.map((d) => [d, muda(d)]); const antes = alvo.map((d) => [d, kc ? { clientes: d.clientes } : { retorno_em: d.retorno_em }]); const redesenhar = () => ($("fornLista") ? renderFornLista() : render());
  novo.forEach(([d, x]) => Object.assign(d, x)); redesenhar();
  try { const lote = db.batch(); novo.forEach(([d, x]) => lote.update(db.collection("institucional").doc(d.id), x)); await lote.commit(); }
  catch (e) {
    antes.forEach(([d, x]) => Object.assign(d, x)); redesenhar();
    const msg = semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar o retorno. Tente de novo em alguns segundos.";
    if (semPermissao(e)) state.podeEditar = false;
    window.alert(msg);
  }
}
/* ---------- O bloco da empresa ----------
   Quem tem mais de um disparo na lista vira um bloco: fechado, mostra quantos são e a situação, sem somar números; aberto, uma linha
   por disparo. Quem tem um só continua numa linha. Na busca, o bloco já vem aberto. */
const emBlocos = (ls) => { const g = new Map(); ls.forEach((l) => { if (!g.has(l.k)) g.set(l.k, []); g.get(l.k).push(l); }); return [...g.values()]; };
const blocoAberto = (k, busca) => (busca.trim() ? !state.blocosFechados.has(k) : state.blocosAbertos.has(k));
const datasLinha = (l) => [...l.envios.map((d) => d.data_disparo), ...l.czs.map((z) => String(z.data || "").slice(0, 10))].filter(Boolean).sort();
const nDisparos = (ls, tot) => { const n = tot.get(ls[0].k)?.length || ls.length; return n > ls.length ? `${ls.length} de ${n} disparos` : `${n} disparos`; };
/* Situação dos disparos do bloco. No Cold mail, avisa os que saíram e estão sem os números; no Fornecedor, os que faltam responder. */
function resumoBloco(ls, retorno) {
  const c = {}; ls.forEach((l) => { let k = l.partes ? cmSitForn(l.partes[0].f).k : (datasLinha(l)[0] || "") > hojeLocal() ? "programado" : "ok"; if (retorno && k === "sem_metricas") k = "ok"; c[k] = (c[k] || 0) + 1; });
  const pend = retorno ? ls.filter((l) => retornoLinha(l)?.r.k === "pendente").length : 0; const pl = (n, a, b) => `${n} ${n > 1 ? b : a}`;
  const prox = ls.map((l) => datasLinha(l)[0]).filter((d) => d > hojeLocal()).sort()[0]; const ult = ls.flatMap(datasLinha).sort().pop();
  return { chips: [["ok", "ok", "enviado", "enviados"], ["sem_metricas", "neutro", "sem números", "sem números"], ["hoje", "info", "hoje", "hoje"], ["programado", "info", "programado", "programados"], ["sem_data", "neutro", "sem data", "sem data"]]
    .filter(([k]) => c[k]).map(([k, cls, a, b]) => `<span class="chip ${cls}">${pl(c[k], a, b)}</span>`).join("") + (pend ? `<span class="chip pendente sem-ponto"><i class="ti ti-circle-dashed" aria-hidden="true"></i>${pend} a responder</span>` : ""),
    quando: prox ? `Próximo: ${fmtData(prox)}` : ult ? `Último: ${fmtData(ult)}` : "" };
}
/* Clique no disparo: abre a página e desce até ele. */
const irDisparo = (l) => (l.partes && l.envios.length ? `data-ir="cmf:${esc(l.partes[0].f.k)}" data-env="${esc(l.envios[0].id)}"` : `data-ir="${esc(l.ir || "cmf:" + l.k)}"`);
const celForn = (l, filho) => (filho
  ? `<div class="who"><button type="button" class="linkbtn forn" ${irDisparo(l)}>${esc(l.envios[0]?.assunto || l.produto || "Abrir o disparo")}</button>${tagLinha(l)}${l.produto ? `<small title="${esc(l.produto)}">${esc(l.produto)}</small>` : ""}</div>`
  : `<div class="who"><button type="button" class="linkbtn forn" data-ir="${esc(l.ir || "cmf:" + l.k)}">${esc(l.empresa || "Sem nome")}</button>${tagLinha(l)}<small title="${esc(l.produto || "")}">${esc(l.chave || "sem ID")}${l.produto ? " · " + esc(l.produto) : ""}</small></div>`);
const trLinha = (l, filho) => (filho ? `<tr class="clicavel filho" ${irDisparo(l)}>` : `<tr class="clicavel" data-ir="${esc(l.ir || "cmf:" + l.k)}">`);
function linhasBloco(forn, linha, busca, cols, retorno) {
  const tot = disparosPorCliente();
  return emBlocos(forn).map((ls) => { if (ls.length < 2) return linha(ls[0], false); const { k, empresa, chave } = ls[0]; const on = blocoAberto(k, busca); const r = resumoBloco(ls, retorno); const nd = nDisparos(ls, tot);
    return `<tr class="linha-emp${on ? " aberto" : ""}" data-bloco="${esc(k)}"><td class="data"><button type="button" class="bloco-btn" data-bloco="${esc(k)}" aria-expanded="${on}" aria-label="${on ? "Fechar" : "Abrir"} os disparos de ${esc(empresa)}"><i class="ti ti-chevron-right" aria-hidden="true"></i><b>${nd}</b></button></td>
      <td><div class="who"><b class="forn-nome">${esc(empresa || "Sem nome")}</b><small>${esc(chave || "sem ID")}</small></div></td>
      <td colspan="${cols}"><div class="bloco-res">${r.chips}<span class="note">${r.quando}</span><button type="button" class="linkbtn" data-ir="cmf:${esc(k)}">Ver empresa</button></div></td></tr>${on ? ls.map((l) => linha(l, true)).join("") : ""}`; }).join("");
}
/* No modo caixas, a empresa com mais de um disparo é uma caixa só, com os disparos dentro. */
function caixasBloco(forn, card, nums, retorno) {
  const tot = disparosPorCliente();
  return `<div class="grid-cards">${emBlocos(forn).map((ls) => { if (ls.length < 2) return card(ls[0]); const { k, empresa, chave } = ls[0]; const r = resumoBloco(ls, retorno);
    return `<div class="card cm bloco-card"><div class="top"><div><div class="nome">${esc(empresa || "Sem nome")}</div><div class="sub">${esc(chave || "sem ID")} · ${nDisparos(ls, tot)}</div></div><span class="ico-frente" aria-hidden="true"><i class="ti ti-stack-2"></i></span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${r.chips}</div>
      <div class="bloco-lista">${ls.map((l) => { const dt = datasLinha(l)[0]; return `<button type="button" class="bloco-item" ${irDisparo(l)}><span class="bi-top"><b>Disparo ${l.n}</b><span>${dt ? fmtData(dt) : "Sem data"}</span>${tagLinha(l)}</span><span class="bi-nums">${nums(l)}</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>`; }).join("")}</div>
      <button type="button" class="linkbtn go" data-ir="cmf:${esc(k)}">Ver empresa <i class="ti ti-arrow-right" aria-hidden="true"></i></button></div>`; }).join("")}</div>`;
}
/* A explicação do "Conjunto" só aparece quando há um à vista. */
const notaVisivel = (forn, busca) => notaConj(state.vista === "lista" ? emBlocos(forn).filter((ls) => ls.length < 2 || blocoAberto(ls[0].k, busca)).flat() : forn);
function alternarBloco(k) {
  const cm = state.rota.tipo === "coldmail"; const st = (cm ? state.cmBusca : state.fornBusca).trim() ? state.blocosFechados : state.blocosAbertos; if (st.has(k)) st.delete(k); else st.add(k);
  if (cm) renderCmLista(); else renderFornLista();
  [...document.querySelectorAll(".bloco-btn")].find((b) => b.dataset.bloco === k)?.focus({ preventScroll: true });
}
/* Disparo que ainda não saiu: o resultado é 0. O traço fica para o envio que já saiu e está sem os números. */
const cmSemEnvio = (f) => f.envios.length > 0 && f.envios.every((d) => d.data_disparo > hojeLocal());
const cmNumsItem = (f) => { const v = (c, x) => (cmSemEnvio(f) || f.envios.some((d) => num(d[c]) != null) ? x : "—"); return `${f.envios.reduce((a, d) => a + (num(d.base_limpa) || 0), 0)} leads · ${v("respostas", f.resp)} resp. · ${v("orcamentos", f.orc)} orç.`; };
const cmCardForn = (f) => { const sit = cmSitForn(f);
    return `<button type="button" class="card cm" data-ir="cmf:${esc(f.k)}">
      <div class="top"><div><div class="nome">${esc(f.empresa || "Sem nome")}</div><div class="sub">${esc(f.chave || "sem ID")}${f.produto ? " · " + esc(f.produto) : ""}</div></div><span class="ico-frente" aria-hidden="true"><i class="ti ti-mail-forward"></i></span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${tagNum(`Disparo ${f.n}`)}${tagLinha(f)}${sit.chip}<span class="chip neutro sem-ponto">${f.envios.length > 1 ? "Bases A e B" : baseNome(f.envios[0])}</span></div>
      <div class="stats"><div class="stat"><b>${f.s.limpa || f.envios.reduce((a, d) => a + (num(d.base_limpa) || 0), 0)}</b><span>base limpa</span></div><div class="stat"><b>${f.s.entregues || cmSemEnvio(f) ? br(pct(f.s.abertos, f.s.entregues)) + "%" : "—"}</b><span>lido</span></div><div class="stat"><b>${cmSemEnvio(f) || f.envios.some((d) => num(d.respostas) != null) ? f.resp : "—"}/${cmSemEnvio(f) || f.envios.some((d) => num(d.orcamentos) != null) ? f.orc : "—"}</b><span>respostas/orç.</span></div></div>
      <span class="go">Abrir fornecedor <i class="ti ti-arrow-right" aria-hidden="true"></i></span></button>`; };
/* Modo lista: uma linha por fornecedor; quem tem mais de um disparo abre em bloco. O teste A/B aparece somado; cada metade fica na ficha.
   A situação é curta porque a data já está na primeira coluna. */
const CM_CURTO = { ok: ["ok", "Enviado"], sem_metricas: ["neutro", "Sem números"], programado: ["info", "Programado"], hoje: ["info", "Disparo hoje"], sem_data: ["neutro", "Sem data"] };
/* Base do disparo: inteira, metade A, metade B (ou A e B, no teste). */
const cmBases = (f) => { const bs = f.envios.map((d) => (d.base_ab === "A" || d.base_ab === "B" ? d.base_ab : "Inteira")); return bs.map((b) => `<span class="tag ab">${b}</span>`).join(" "); };
const chipCmCurto = (k) => { const [c, t] = CM_CURTO[k] || ["neutro", k]; return `<span class="chip ${c}">${t}</span>`; };
function cmTabelaForn(forn) {
  const linha = (f, filho) => { const sit = cmSitForn(f); const zero = cmSemEnvio(f); const tem = zero || f.s.env > 0; const tr = (v) => (tem ? v : "—");
    const datas = [...new Set(f.envios.map((d) => d.data_disparo).filter(Boolean))].sort();
    const quando = datas.length > 1 ? juntaE(datas.map((x) => fmtData(x).slice(0, 5))) : datas.length ? fmtData(datas[0]) : "Sem data";
    const limpa = f.envios.reduce((a, d) => a + (num(d.base_limpa) || 0), 0);
    return `${trLinha(f, filho)}
      <td class="data"><b>Disparo ${f.n}</b><small>${quando}</small></td>
      <td>${celForn(f, filho)}</td>
      <td class="base">${cmBases(f)}</td>
      <td>${chipCmCurto(sit.k)}</td>
      <td class="num">${limpa || "—"}</td><td class="num">${tr(f.s.entregues)}</td><td class="num">${tr(br(pct(f.s.abertos, f.s.entregues)) + "%")}</td><td class="num">${tr(f.s.cliques)}</td>
      <td class="num">${zero || f.envios.some((d) => num(d.respostas) != null) ? f.resp : "—"}</td><td class="num">${zero || f.envios.some((d) => num(d.orcamentos) != null) ? f.orc : "—"}</td></tr>`; };
  return `<div class="tbl-wrap"><table class="tabela-forn"><thead><tr><th>Disparo</th><th>Fornecedor</th><th>Base</th><th>Situação</th><th class="num">Base limpa</th><th class="num">Entregues</th><th class="num">% lido</th><th class="num">Cliques</th><th class="num">Respostas</th><th class="num">Orçamentos</th></tr></thead>
    <tbody>${linhasBloco(forn, linha, state.cmBusca, 8, false)}</tbody></table></div>`;
}
/* Busca do Cold mail: fornecedor, ID do cliente, produto, solicitante, assunto ou data, sem diferença de acento ou maiúscula.
   Filtra a lista de fornecedores; os números do topo continuam sendo de todos. */
const semAcento = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const bateBusca = (q, vals) => { const x = semAcento(q); return !x || vals.some((v) => semAcento(v).includes(x)); };
const barraBusca = (id, valor, ph, contagem) => `<div class="busca-barra"><label class="busca-campo" for="${id}"><i class="ti ti-search" aria-hidden="true"></i><input type="search" id="${id}" value="${esc(valor)}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"></label><span class="note" id="${id}Cont" role="status">${contagem}</span></div>`;
/* Com um mês escolhido, a lista mostra só os envios com disparo naquele mês. "Todos os meses" mostra todos. */
function cmFiltrados() {
  const todos = linhasDisparo(state.cmMes, true).map((l) => ({ ...l, ...(({ programados, semMetricas, s }) => ({ programados, semMetricas, s }))(recorte({ f: l.partes[0].f, envios: l.envios, czs: [] })),
    resp: l.envios.reduce((a, d) => a + (num(d.respostas) || 0), 0), orc: l.envios.reduce((a, d) => a + (l.conj ? orcCliEmail(l.k, d) : num(d.orcamentos) || 0), 0) }));
  return { todos, forn: todos.filter((l) => bateBusca(state.cmBusca, [l.empresa, l.chave, l.produto, l.solicitante, `disparo ${l.n}`, ...l.envios.flatMap((d) => [d.assunto, fmtData(d.data_disparo)])])) };
}
const cmContagem = ({ todos, forn }) => { const noMes = state.cmMes ? ` em ${nomeMes(state.cmMes).toLowerCase()}` : "";
  return `${state.cmBusca.trim() ? `${nForns(forn)} de ${nForns(todos)}` : nForns(todos)} fornecedor(es)${noMes} · mais recentes primeiro`; };
/* Filtro rápido das solicitações sem retorno. Conta sobre o período escolhido. */
function cmRetornoFiltro({ todos }) {
  const n = todos.filter((x) => retornoLinha(x).r.k === "pendente").length; const on = state.cmRetorno === "pendente";
  if (!n && !on) return todos.some((x) => retornoLinha(x).r.k === "ok") ? `<span class="note retorno-ok"><i class="ti ti-circle-check" aria-hidden="true"></i>Todas as solicitações respondidas</span>` : "";
  return `<button type="button" class="filtro-retorno${on ? " on" : ""}" data-retorno-filtro aria-pressed="${on}" title="${on ? "Mostrar todos os fornecedores" : "Mostrar só as solicitações sem retorno"}"><i class="ti ti-circle-dashed" aria-hidden="true"></i>${n} a responder${on ? `<i class="ti ti-x" aria-hidden="true"></i>` : ""}</button>`;
}
function cmListaHtml({ todos, forn }) {
  if (!todos.length && state.cmMes) return vazio("ti-calendar-off", `Nenhum envio em ${nomeMes(state.cmMes).toLowerCase()}.`, "Escolha outro mês ou “Todos os meses” no Período.");
  if (!forn.length) return vazio("ti-search-off", "Nenhum fornecedor encontrado.", `Nada com “${esc(state.cmBusca.trim())}”${state.cmMes ? ` em ${nomeMes(state.cmMes).toLowerCase()}` : ""}. Confira o nome, busque pelo ID do cliente ou escolha “Todos os meses”.`);
  return (state.vista === "lista" ? cmTabelaForn(forn) : caixasBloco(forn, cmCardForn, cmNumsItem, false)) + notaVisivel(forn, state.cmBusca);
}
const cmBuscaBarra = (fl) => `<div class="busca-barra"><label class="busca-campo" for="cmBusca"><i class="ti ti-search" aria-hidden="true"></i><input type="search" id="cmBusca" value="${esc(state.cmBusca)}" placeholder="Buscar por fornecedor, ID do cliente ou produto" aria-label="Buscar fornecedor" autocomplete="off"></label><span class="note" id="cmContagem" role="status">${cmContagem(fl)}</span></div>`;
/* Redesenha só a lista e a tabela, sem tirar o cursor do campo de busca. */
function renderCmLista() {
  const l = $("cmLista"); if (!l) return render();
  const fl = cmFiltrados(); l.innerHTML = cmListaHtml(fl);
  const c = $("cmContagem"); if (c) c.textContent = cmContagem(fl);
}

/* ---------- Fornecedor: a campanha de cada fornecedor nos dois canais ----------
   O Cold mail (e-mail) e o ColdZap (WhatsApp) são a mesma solicitação de fornecedor dividida em dois canais, ligados pelo ID do
   cliente. Aqui respostas e orçamentos somam; as taxas não, porque cada canal tem a sua base (entregues no e-mail, enviadas no
   WhatsApp). Com um mês escolhido, entra o canal com data naquele mês. O retorno ao solicitante é da solicitação inteira. */
function fornCampanhas(mes = "") {
  const noMes = (dt) => !mes || String(dt || "").startsWith(mes);
  const cms = cmFornecedores(); const ks = new Set(cms.map((f) => f.k));
  const out = cms.map((f) => ({ k: f.k, f, envios: f.envios.filter((d) => noMes(d.data_disparo)), czs: f.czs.filter((z) => noMes(String(z.data || "").slice(0, 10))) }))
    .filter((c) => c.envios.length || c.czs.length);
  state.cz.filter((z) => !ks.has(normChave(z.chave)) && noMes(String(z.data || "").slice(0, 10))).forEach((z) => out.push({ k: "cz:" + z.id, f: null, envios: [], czs: [z] }));
  return out.map(fornNums).sort((a, b) => (b.ultima || "").localeCompare(a.ultima || ""));
}
function fornNums(c) {
  const feitos = c.envios.filter(cmEnviado); const s = instSomar(feitos.filter(temMetrica)); const w = c.czs.length ? czSomar(c.czs.map(czMetricas)) : null; const cz = c.czs[0] || null;
  const e = { limpa: c.envios.reduce((a, d) => a + (num(d.base_limpa) || 0), 0), entregues: s.entregues, resp: c.envios.reduce((a, d) => a + (num(d.respostas) || 0), 0), orc: c.envios.reduce((a, d) => a + (num(d.orcamentos) || 0), 0) };
  const z = w ? { total: w.total, enviados: w.enviados, resp: w.respostas, orc: w.orcamentos } : null;
  const datas = [...new Set(c.envios.map((d) => d.data_disparo).filter(Boolean))].sort(); const dzs = [...new Set(c.czs.map((x) => String(x.data || "").slice(0, 10)).filter(Boolean))].sort();
  return { ...c, e, z, datas, dzs, clientes: c.f ? c.f.clientes : [], empresa: c.f ? c.f.empresa : String(cz?.empresa || "").trim(), chave: c.f ? c.f.chave : String(cz?.chave || "").replace(/\.0$/, "").trim(),
    produto: c.f ? c.f.produto : cz?.produto || "", ultima: [...datas, ...dzs].filter(Boolean).sort().pop() || "",
    leads: e.limpa + (z ? z.total : 0), resp: e.resp + (z ? z.resp : 0), orc: e.orc + (z ? z.orc : 0), ir: c.f ? `cmf:${c.f.k}` : `czd:${cz.id}` };
}
/* A lista: uma linha por disparo de cada cliente, com os dois canais. O disparo conjunto entra na linha de cada um, com os leads e
   as respostas do disparo inteiro e só os orçamentos daquele cliente. Os totais do topo (fornKpis) somam as campanhas, então o
   conjunto conta uma vez. Lista do ColdZap sem cold mail também é um disparo. */
function fornLinhas(mes = "") {
  const ls = linhasDisparo(mes).map((l) => { const c = fornNums({ k: l.k, f: l.partes[0].f, envios: l.envios, czs: l.czs }); let { e, z } = c;
    if (l.conj) { e = { ...e, orc: l.envios.reduce((a, d) => a + orcCliEmail(l.k, d), 0) }; if (z) z = { ...z, orc: l.czs.reduce((a, x) => a + orcCliZap(l.k, x), 0) }; }
    return { ...c, ...l, e, z, orc: e.orc + (z ? z.orc : 0), ir: `cmf:${l.k}` }; });
  const ks = new Set(state.cm.map(cmK)); const soltas = new Map(); const dz = (z) => String(z.data || "").slice(0, 10);
  state.cz.filter((z) => !ks.has(normChave(z.chave))).sort((a, b) => (dz(a) || "9999").localeCompare(dz(b) || "9999")).forEach((z) => { const k = normChave(z.chave) || "cz:" + z.id; const n = (soltas.get(k) || 0) + 1; soltas.set(k, n);
    if (!mes || dz(z).startsWith(mes)) ls.push({ ...fornNums({ k, f: null, envios: [], czs: [z] }), n }); });
  return ordenaLinhas(ls);
}
/* Número com a divisão por canal embaixo (só quando há os dois canais). */
const fornDiv = (tot, e, z) => `<b>${tot}</b>${z != null ? `<small>${e} e-mail · ${z} WhatsApp</small>` : ""}`;
function fornKpis(cs, mes = "") {
  const sum = (fn) => cs.reduce((a, c) => a + fn(c), 0); const linhas = cs.length > 1 ? fornLinhas(mes) : []; const dois = nForns(linhas.filter((c) => c.envios.length && c.z));
  const eL = sum((c) => c.e.limpa), zL = sum((c) => (c.z ? c.z.total : 0)), eR = sum((c) => c.e.resp), zR = sum((c) => (c.z ? c.z.resp : 0)), eO = sum((c) => c.e.orc), zO = sum((c) => (c.z ? c.z.orc : 0));
  return kpiGrid([
    ...(cs.length > 1 ? [["Fornecedores", nForns(linhas), `${dois} com e-mail e WhatsApp`, false, "ti-building-store"]] : []),
    ["Leads nos dois canais", eL + zL, `${eL} pelo e-mail · ${zL} pelo WhatsApp`, false, "ti-users-group"],
    ["Respostas", eR + zR, `${eR} pelo e-mail · ${zR} pelo WhatsApp`, false, "ti-message-circle"],
    ["Orçamentos", eO + zO, `${eO} pelo e-mail · ${zO} pelo WhatsApp`, true, "ti-file-invoice"],
    ...(cs.length > 1 ? [] : [["Conversão", `${br(pct(eO + zO, eR + zR))}%`, "orçamentos ÷ respostas, nos dois canais", false, "ti-percentage"]]),
  ], "k4");
}
const fornCanais = (c) => `${c.envios.length ? `<span class="tag email">E-mail</span>` : ""}${c.z ? ` <span class="tag whatsapp">WhatsApp</span>` : ""}`;
const fornQuando = (c) => { const em = c.datas.length > 1 ? juntaE(c.datas.map((x) => fmtData(x).slice(0, 5))) : c.datas.length ? fmtData(c.datas[0]) : "";
  const zap = juntaE(c.dzs.map((x) => fmtData(x).slice(0, 5)));
  return `${em || (c.dzs.length ? fmtData(c.dzs[0]) : "Sem data")}${em && zap && c.dzs.join() !== c.datas.join() ? `<br>WhatsApp ${zap}` : ""}`; };
function fornTabela(cs) {
  const linha = (c, filho) => `${trLinha(c, filho)}
      <td class="data"><b>Disparo ${c.n}</b><small>${fornQuando(c)}</small></td>
      <td>${celForn(c, filho)}</td>
      <td class="base">${fornCanais(c)}</td>
      <td class="retorno">${retornoLinhaHtml(c, true)}</td>
      <td class="num div">${fornDiv(c.leads, c.e.limpa, c.envios.length && c.z ? c.z.total : null)}</td>
      <td class="num div">${fornDiv(c.resp, c.e.resp, c.envios.length && c.z ? c.z.resp : null)}</td>
      <td class="num div">${fornDiv(c.orc, c.e.orc, c.envios.length && c.z ? c.z.orc : null)}</td></tr>`;
  return `<div class="tbl-wrap"><table class="tabela-forn tabela-camp"><thead><tr><th>Disparo</th><th>Fornecedor</th><th>Canais</th><th>Retorno</th><th class="num">Leads</th><th class="num">Respostas</th><th class="num">Orçamentos</th></tr></thead>
    <tbody>${linhasBloco(cs, linha, state.fornBusca, 5, true)}</tbody></table></div>`;
}
const fornCard = (c) => `<button type="button" class="card cm" data-ir="${esc(c.ir)}">
    <div class="top"><div><div class="nome">${esc(c.empresa || "Sem nome")}</div><div class="sub">${esc(c.chave || "sem ID")}${c.produto ? " · " + esc(c.produto) : ""}</div></div><span class="ico-frente" aria-hidden="true"><i class="ti ti-building-store"></i></span></div>
    <div style="display:flex;flex-wrap:wrap;gap:6px">${tagNum(`Disparo ${c.n}`)}${tagLinha(c)}${fornCanais(c)}${retornoLinhaHtml(c, false)}</div>
    <div class="stats"><div class="stat"><b>${c.leads}</b><span>leads</span></div><div class="stat"><b>${c.resp}</b><span>respostas</span></div><div class="stat"><b>${c.orc}</b><span>orçamentos${c.envios.length && c.z ? ` (${c.e.orc} e-mail · ${c.z.orc} WhatsApp)` : ""}</span></div></div>
    <span class="go">Abrir fornecedor <i class="ti ti-arrow-right" aria-hidden="true"></i></span></button>`;
const fornBate = (c) => bateBusca(state.fornBusca, [c.empresa, c.chave, c.produto, c.solicitante, `disparo ${c.n}`, ...c.datas.map(fmtData), ...c.dzs.map(fmtData)]);
function fornFiltrados() {
  const todos = fornLinhas(state.fornMes);
  /* o filtro do retorno usa cmRetornoFiltro, que conta pelos fornecedores do Cold mail */
  return { todos, forn: todos.filter((c) => fornBate(c) && (!state.cmRetorno || retornoLinha(c)?.r.k === "pendente") && (!state.fornDois || fornTemDois(c))) };
}
/* Filtro rápido: só os disparos que foram pelos dois canais (e-mail e WhatsApp). Conta sobre o período escolhido. */
const fornTemDois = (c) => !!(c.envios.length && c.z);
function fornDoisFiltro({ todos }) {
  const n = nForns(todos.filter(fornTemDois)); const on = state.fornDois;
  if (!n && !on) return "";
  return `<button type="button" class="filtro-retorno filtro-dois${on ? " on" : ""}" data-forn-dois aria-pressed="${on}" title="${on ? "Mostrar todos os fornecedores" : "Mostrar só os disparos com e-mail e WhatsApp"}"><i class="ti ti-arrows-join" aria-hidden="true"></i>${n} com os dois canais${on ? `<i class="ti ti-x" aria-hidden="true"></i>` : ""}</button>`;
}
const fornContagem = ({ todos, forn }) => { const noMes = state.fornMes ? ` em ${nomeMes(state.fornMes).toLowerCase()}` : "";
  return `${state.fornBusca.trim() || state.cmRetorno || state.fornDois ? `${nForns(forn)} de ${nForns(todos)}` : nForns(todos)} fornecedor(es)${noMes} · mais recentes primeiro`; };
function fornListaHtml({ todos, forn }) {
  if (state.fornDois && !state.cmRetorno && todos.length && !forn.length && !state.fornBusca.trim()) return vazio("ti-arrows-join", "Nenhum disparo com os dois canais.", state.fornMes ? "Nenhum fornecedor teve e-mail e WhatsApp neste período." : "Nenhum fornecedor tem lista no ColdZap ainda.");
  if (state.cmRetorno && todos.length && !forn.length && !state.fornBusca.trim()) return vazio("ti-circle-check", "Nenhuma solicitação a responder.", "Todos os disparos já feitos tiveram retorno ao solicitante.");
  if (!todos.length && state.fornMes) return vazio("ti-calendar-off", `Nenhum disparo em ${nomeMes(state.fornMes).toLowerCase()}.`, "Escolha outro mês ou “Todos os meses” no Período.");
  if (!forn.length) return vazio("ti-search-off", "Nenhum fornecedor encontrado.", `Nada com “${esc(state.fornBusca.trim())}”. Confira o nome ou busque pelo ID do cliente.`);
  return (state.vista === "lista" ? fornTabela(forn) : caixasBloco(forn, fornCard, (c) => `${c.leads} leads · ${c.resp} resp. · ${c.orc} orç.`, true)) + notaVisivel(forn, state.fornBusca);
}
function renderFornLista() {
  const l = $("fornLista"); if (!l) return render();
  const fl = fornFiltrados(); l.innerHTML = fornListaHtml(fl);
  const c = $("fornContagem"); if (c) c.textContent = fornContagem(fl);
  const rf = $("cmRetornoFiltro"); if (rf) rf.innerHTML = cmRetornoFiltro({ todos: fl.todos.filter((x) => x.f || x.partes) });
  const df = $("fornDoisFiltro"); if (df) df.innerHTML = fornDoisFiltro(fl);
}
function telaFornecedor() {
  cab("Fornecedor", "Cartas com o produto de um fornecedor, a pedido do solicitante. Quem tem mais de um disparo aparece num bloco, com o Disparo 1, o Disparo 2… Cada disparo reúne os dois canais: o e-mail (Cold mail) e o WhatsApp (ColdZap). Aqui as respostas e os orçamentos somam; as taxas de cada canal ficam nas páginas deles.");
  if (!state.carregado.inst || !state.carregado.cz) return carregando();
  const mes = state.fornMes; const cs = fornCampanhas(mes);
  const meses = mesesDe([...state.cm.map((d) => d.data_disparo), ...state.cz.map((z) => z.data)]);
  const fl = fornFiltrados();
  return `<div class="pilha">
    <div class="acoes"><button type="button" class="btn secundario" data-ir="coldmail"><i class="ti ti-mail-forward" aria-hidden="true"></i>Cold mail</button><button type="button" class="btn secundario" data-ir="coldzap"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i>ColdZap</button>${state.podeEditar ? `<button type="button" class="btn" data-ir="cm-novo"><i class="ti ti-plus" aria-hidden="true"></i>Novo cold mail</button>` : ""}</div>
    ${periodoSel("fornMes", mes, meses, "Mostra só os disparos com data no mês escolhido. Um fornecedor com o e-mail num mês e o WhatsApp em outro aparece nos dois meses, cada vez com o canal daquele mês.")}
    ${secao("h-fnt", "ti-chart-bar", "Resultado dos disparos", `${mes ? nomeMes(mes) + " · " : ""}E-mail e WhatsApp juntos`, fornKpis(cs, mes))}
    ${secao("h-fnl", "ti-building-store", "Fornecedores", "", cs.length || mes ? `<div class="busca-barra"><label class="busca-campo" for="fornBusca"><i class="ti ti-search" aria-hidden="true"></i><input type="search" id="fornBusca" value="${esc(state.fornBusca)}" placeholder="Buscar por fornecedor, ID do cliente ou produto" aria-label="Buscar fornecedor" autocomplete="off"></label><span id="fornDoisFiltro">${fornDoisFiltro(fl)}</span><span id="cmRetornoFiltro">${cmRetornoFiltro({ todos: fl.todos.filter((x) => x.f || x.partes) })}</span><span class="note" id="fornContagem" role="status">${fornContagem(fl)}</span></div><div id="fornLista">${fornListaHtml(fl)}</div>`
      : vazio("ti-building-store", "Nenhum disparo de fornecedor ainda.", state.podeEditar ? "Use “Novo cold mail” para lançar o primeiro." : ""), cs.length ? seletorVista() : "")}
  </div>`;
}

function telaColdmail() {
  cab("Cold mail", "Cartas personalizadas por fornecedor, enviadas pelo BillionMail. Quem tem mais de um disparo aparece num bloco, com o Disparo 1, o Disparo 2…; a parte da base que vai pelo WhatsApp fica no ColdZap.");
  if (!state.carregado.inst) return carregando();
  const forn = cmFornecedores();
  /* Período: os números e o funil mostram só os envios com disparo no mês escolhido (vazio = todos os meses). */
  const mes = state.cmMes; const doMes = (m) => state.cm.filter((d) => !m || (d.data_disparo || "").startsWith(m));
  const lista = doMes(mes); const s = cmTotais(lista); const nForn = nClientes(mes ? cmFornecedores(lista) : forn);
  const mesesCm = mesesDe(state.cm.map((d) => d.data_disparo));
  const somaBase = (ls) => ({ tamanho: ls.reduce((a, d) => a + (num(d.tamanho_base) || 0), 0), limpa: ls.reduce((a, d) => a + (num(d.base_limpa) || 0), 0) });
  const b = somaBase(lista); const prog = lista.filter((d) => cmSituacao(d).k === "programado").length;
  const listaAnt = mes ? doMes(mesAnterior(mes)) : [];
  b.sub = [`${lista.length} envio(s)${prog ? `, ${prog} programado(s)` : ""}`, vsMes(mes, b.tamanho, listaAnt.length ? somaBase(listaAnt).tamanho : null)].filter(Boolean).join(" · ");
  const agenda = state.cm.filter((d) => ["hoje", "programado", "sem_metricas", "sem_data"].includes(cmSituacao(d).k))
    .sort((a, b) => (a.data_disparo || "9999").localeCompare(b.data_disparo || "9999"));
  return `<div class="pilha">
    <div class="acoes">${state.podeEditar ? `<button type="button" class="btn" data-ir="cm-novo"><i class="ti ti-plus" aria-hidden="true"></i>Novo cold mail</button>` : ""}${ajuda('Os números do BillionMail podem mudar: abra o fornecedor e use "Editar" para atualizar.')}</div>
    ${periodoSel("cmMes", mes, mesesCm, "Mostra só os envios com data de disparo no mês escolhido: números do BillionMail, respostas, orçamentos e a lista de fornecedores. A agenda continua com tudo o que está pendente.")}
    ${secao("h-cmt", "ti-chart-bar", "Resultado do e-mail", `${mes ? nomeMes(mes) + " · " : ""}Funil dos envios com números do BillionMail · o WhatsApp fica no ColdZap`, cmKpis(s, nForn, b), state.podeEditar ? `<span class="acoes-cab"><button type="button" class="btn secundario" data-claude="cm-comparar"><i class="ti ti-arrows-diff" aria-hidden="true"></i>Comparar envios</button><button type="button" class="btn secundario" data-claude="cm-analise"><i class="ti ti-sparkles" aria-hidden="true"></i>Analisar com IA</button></span>` : "")}
    <div class="grade-2">
      ${painel("h-cmf", "ti-filter", `Funil do cold mail ${ajuda("O funil conta só os envios que já têm os números do BillionMail lançados, para as taxas saírem certas. Por isso a base limpa aqui pode ser menor que a do cartão, que soma todos os envios do período.")}`, "Só o e-mail · envios com números", funil(instEtapas(s), "var(--f-cm)"))}
      ${painel("h-cma", "ti-calendar-event", "Agenda", agenda.length ? `${agenda.length} envio(s)` : "", agenda.length ? `<ul class="pendencias">${agenda.map((d) => { const k = cmSituacao(d).k;
        return `<li class="${k === "sem_metricas" ? "alerta" : ""}"><span class="pi" aria-hidden="true"><i class="ti ${k === "programado" || k === "hoje" ? "ti-calendar-event" : k === "sem_data" ? "ti-calendar-off" : "ti-chart-bar-off"}"></i></span><div><button type="button" data-ir="cmf:${esc(normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase())}">${esc(String(d.empresa || "").trim())} · ${baseNome(d)}</button><span>${k === "hoje" ? "Disparo hoje" : k === "programado" ? `Programado para ${fmtData(d.data_disparo)}` : k === "sem_data" ? "Sem data de disparo" : `Enviado em ${fmtData(d.data_disparo)}: lançar os números do BillionMail`}</span></div></li>`; }).join("")}</ul>`
        : `<p class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ti-circle-check" style="color:var(--ok);font-size:18px" aria-hidden="true"></i>Nenhum envio programado nem sem números.</p>`)}
    </div>
    ${secao("h-cml", "ti-building-store", "Fornecedores", "", forn.length ? (() => { const fl = cmFiltrados(); return `${cmBuscaBarra(fl)}<div id="cmLista">${cmListaHtml(fl)}</div>`; })()
      : vazio("ti-mail-forward", "Nenhum cold mail registrado ainda.", state.podeEditar ? "Use “Novo cold mail” para lançar o primeiro." : ""), forn.length ? seletorVista() : "")}
  </div>`;
}

/* Os disparos de um cliente, na página dele: os que foram só dele e os conjuntos, numerados, cada um com os seus números. */
function disparosTabela(k, ds) {
  const linhas = ds.map((x) => { const { f, kc, envios, czs, n } = x; const w = czs.length ? czSomar(czs.map(czMetricas)) : null; const s = instSomar(envios.filter(cmEnviado)); const saiu = envios.some(cmEnviado); const tem = !saiu || s.env > 0;
    const soma = (c) => envios.reduce((a, d) => a + (num(d[c]) || 0), 0); const datas = [...new Set(envios.map((d) => d.data_disparo).filter(Boolean))].sort(); const ab = envios.length > 1;
    const orc = kc ? envios.reduce((a, d) => a + orcCliEmail(k, d), 0) + czs.reduce((a, z) => a + orcCliZap(k, z), 0) : soma("orcamentos") + (w ? w.orcamentos : 0);
    const nomes = kc ? nomesCurtos(f.clientes).filter((_, i) => f.clientes[i].k !== k) : [];
    return `<tr${kc ? ` class="clicavel" data-ir="cmf:${esc(f.k)}"` : ""}><td class="data"><b>Disparo ${n}</b><small>${datas.length > 1 ? juntaE(datas.map((d) => fmtData(d).slice(0, 5))) : datas.length ? fmtData(datas[0]) : "Sem data"}</small></td>
      <td>${kc ? `<button type="button" class="linkbtn forn" data-ir="cmf:${esc(f.k)}">Junto com ${esc(juntaE(nomes))}</button>` : `<button type="button" class="linkbtn forn" data-rolar="env-${esc(envios[0].id)}">Só esta empresa</button>`}</td>
      <td>${envios.map((d) => `${ab ? `${esc(d.base_ab)}: ` : ""}${esc(d.assunto || "—")}`).join("<br>")}${arvTrilha(envios[0]) ? `<small>${esc(arvTrilha(envios[0]))}</small>` : ""}</td>
      <td class="num div">${fornDiv(soma("base_limpa") + (w ? w.total : 0), soma("base_limpa"), w ? w.total : null)}</td>
      <td class="num">${tem ? s.entregues : "—"}</td><td class="num">${tem ? br(pct(s.abertos, s.entregues)) + "%" : "—"}</td>
      <td class="num div quebra">${fornDiv(soma("respostas") + (w ? w.respostas : 0), soma("respostas"), w ? w.respostas : null)}</td>
      <td class="num"><b>${orc}</b></td>
      <td>${cmRetornoHtml(recorte(x), true, kc)}</td></tr>`; });
  return `<div class="tbl-wrap"><table class="tabela-conj tabela-disp"><thead><tr><th>Disparo</th><th>Para quem</th><th>Assunto e classificação</th><th class="num">Leads</th><th class="num">Entregues</th><th class="num">% lido</th><th class="num">Respostas</th><th class="num">Orçamentos</th><th>Retorno</th></tr></thead><tbody>${linhas.join("")}</tbody></table></div>
    ${ds.some((x) => x.kc) ? `<p class="note" style="margin-top:10px">No disparo feito junto com outras empresas, os leads e as respostas são do disparo inteiro e contam uma vez só no painel. A coluna Orçamentos traz só os que foram para esta empresa.</p>` : ""}`;
}
const disparosSecao = (k) => { const ds = disparosPorCliente().get(k) || []; return secao("h-cmj", "ti-list-numbers", "Disparos desta empresa", `${ds.length} disparo(s), do primeiro ao mais recente`, disparosTabela(k, ds)); };
/* Cliente que só tem disparo conjunto (nenhum envio só dele). */
function telaCmCliente(k, gs) {
  const c = gs[0].clientes.find((x) => x.k === k); /* gs vem do mais recente para o mais antigo */ cab(c.empresa, c.produto || "");
  return `<div class="pilha"><dl class="ficha">
      <div><dt>Fornecedor</dt><dd>${esc(c.empresa)}</dd></div><div><dt>ID do cliente</dt><dd>${esc(c.chave || "—")}</dd></div>
      <div><dt>Solicitante</dt><dd>${esc(c.solicitante || "—")}</dd></div><div><dt>Retorno ao solicitante</dt><dd>${retornoLinhaHtml({ partes: gs.map((g) => ({ f: g, kc: k })) }, true)}</dd></div><div><dt>Solicitado em</dt><dd>${c.data_solicitacao ? fmtData(c.data_solicitacao) : "—"}</dd></div>
      <div class="largo"><dt>Produto</dt><dd>${esc(c.produto || "—")}</dd></div></dl>
    ${disparosSecao(k)}
    <div class="analise-nota"><i class="ti ti-info-circle" aria-hidden="true"></i><span>Este cliente ainda não teve disparo só dele. Um cold mail novo com o ID ${esc(c.chave || "dele")} entra nesta página.</span></div></div>`;
}
/* Quem está no disparo conjunto: a solicitação, o retorno e os orçamentos de cada cliente. */
function conjClientes(f) {
  const total = f.envios.reduce((a, d) => a + (num(d.orcamentos) || 0), 0) + f.czs.reduce((a, z) => a + czMetricas(z).orcamentos, 0);
  const sem = state.podeEditar && state.orcOk ? f.envios.reduce((a, d) => a + Math.max(num(d.orcamentos) || 0, orcsDoEnvio(d.id).length) - orcsDoEnvio(d.id).filter((o) => (o.clientes || []).length).length, 0)
    + state.czLeads.filter((l) => l.orcamento && !(l.orc_para || []).length && f.czs.some((z) => z.id === l.disparo)).reduce((a, l) => a + nOrcLead(l), 0) : 0;
  return `<div class="tbl-wrap"><table class="tabela-conj"><thead><tr><th>Cliente</th><th>Produtos</th><th>Solicitante</th><th>Solicitado em</th><th class="num">Orçamentos</th><th>Retorno</th></tr></thead><tbody>${f.clientes.map((c) =>
    `<tr><td><button type="button" class="linkbtn forn" data-ir="cmf:${esc(c.k)}">${esc(c.empresa)}</button><small>${esc(c.chave || "sem ID")}</small></td><td class="prod">${esc(c.produto || "—")}</td><td>${esc(c.solicitante || "—")}</td><td class="data">${c.data_solicitacao ? fmtData(c.data_solicitacao) : "—"}</td>
      <td class="num"><b>${f.envios.some(cmEnviado) ? c.envios.reduce((a, d) => a + orcDoCliente(c.k, d, listasDoEnvio(f, d)), 0) : "—"}</b></td><td>${cmRetornoHtml(f, true, c.k)}</td></tr>`).join("")}</tbody></table></div>
    ${sem ? `<div class="analise-nota" style="margin-top:10px"><i class="ti ti-alert-circle" aria-hidden="true"></i><span><b>${sem} orçamento(s) sem dizer para quem foi.</b> Marque o cliente no orçamento do envio (Editar) ou no lead da lista do ColdZap.</span></div>` : ""}
    <p class="note" style="margin-top:10px">Um orçamento pode ir para mais de um cliente. Por isso a soma desta coluna pode passar do total do disparo${total ? `, que é ${total}` : ""}.</p>`;
}
function telaCmFornecedor(k) {
  const f = cmFornecedores().find((x) => x.k === k); const gs = f?.clientes.length ? [] : conjDoCliente(k);
  if (!f && gs.length) return telaCmCliente(k, gs);
  if (!f) { cab("Cold mail", ""); return state.carregado.inst ? vazio("ti-list-search", "Este fornecedor não está no cold mail.", `<button type="button" class="linkbtn" data-ir="coldmail">Voltar para o Cold mail</button>`) : carregando(); }
  const conj = f.clientes.length > 0;
  cab(f.empresa || "Fornecedor", conj ? `Disparo conjunto para ${f.clientes.length} clientes${f.produto ? ": " + f.produto : ""}` : f.produto || "");
  const tot = cmTotais(f.envios); const ref = f.envios[f.envios.length - 1]; const nums = disparosPorCliente(); const meus = conj ? [] : nums.get(f.k) || []; const soMeus = meus.filter((x) => !x.kc).length;
  const envio = (d) => { const s = instSomar([d]); const sit = cmSituacao(d); const tem = temMetrica(d);
    const rot = numsDisparo(nums, f, d);
    return `<article class="envio cm" id="env-${esc(d.id)}" aria-label="${esc(rot.join(", "))} · ${baseNome(d)}">
      <div class="envio-top"><div><b>${conj ? "" : esc(rot[0]) + " · "}${baseNome(d)}</b><span class="note">${d.data_disparo ? (sit.k === "programado" ? "Programado para " : "Disparo em ") + fmtData(d.data_disparo) : "Sem data de disparo"}${d.remetente ? " · remetente " + esc(d.remetente) : ""}</span>${conj ? `<div class="nums-disparo">${rot.map(tagNum).join("")}</div>` : ""}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${sit.chip}${!conj && cmEnviado(d) && f.envios.filter(cmEnviado).length > 1 ? (d.retorno_em ? `<span class="chip ok sem-ponto"><i class="ti ti-circle-check" aria-hidden="true"></i>Retorno ${fmtData(d.retorno_em).slice(0, 5)}</span>` : `<span class="chip pendente sem-ponto"><i class="ti ti-circle-dashed" aria-hidden="true"></i>Sem retorno</span>`) : ""}${state.podeEditar ? `<button type="button" class="btn secundario" data-orc-ir="${esc(d.id)}"><i class="ti ti-file-invoice" aria-hidden="true"></i>Registrar orçamento</button><button type="button" class="btn secundario" data-ir="cm:${esc(d.id)}"><i class="ti ti-pencil" aria-hidden="true"></i>Editar</button>` : ""}</div></div>
      <div class="mini mini-6"><div><b>${num(d.tamanho_base) ?? "—"}</b><span>Tamanho da base</span></div><div><b>${num(d.base_limpa) ?? "—"}</b><span>Base limpa</span></div>
        <div><b>${tem ? br(pct(s.entregues, s.env)) + "%" : "—"}</b><span>Entregues</span></div><div><b>${tem ? br(pct(s.abertos, s.entregues)) + "%" : "—"}</b><span>Lido</span></div>
        <div><b>${tem ? br(pct(s.cliques, s.entregues)) + "%" : "—"}</b><span>Cliques</span></div><div><b>${num(d.respostas) ?? "—"} / ${num(d.orcamentos) ?? "—"}</b><span>Respostas / orçamentos</span></div></div>
      ${sit.k === "programado" || sit.k === "hoje" ? `<p class="note">As métricas entram depois do envio, pela tela de Analytics do BillionMail.</p>` : sit.k === "sem_metricas" ? `<p class="note" style="color:var(--bad)">Já passou da data do disparo e ainda não há números do BillionMail. ${state.podeEditar ? "Use “Editar” para lançar." : ""}</p>` : ""}
      ${saudeHtml(d)}
      ${orcTabela(d.id)}
      ${d.assunto || arvTrilha(d) || d.gancho ? `<p class="note">${[d.assunto ? "Assunto: " + esc(d.assunto) : "", arvTrilha(d) ? "Classificação: " + esc(arvTrilha(d)) : d.gancho ? "Gancho: " + esc(d.gancho) : ""].filter(Boolean).join(" · ")}</p>` : ""}${d.carta ? `<details class="carta-env"><summary>Ver a carta enviada</summary><div class="carta-txt">${esc(d.carta)}</div></details>` : ""}${d.obs ? `<p class="note">Obs.: ${esc(d.obs)}</p>` : ""}</article>`; };
  const czm = f.cz ? czSomar(f.czs.map(czMetricas)) : null;
  return `<div class="pilha">
    ${conj ? secao("h-cmq", "ti-users", "Clientes deste disparo", "Uma solicitação para cada cliente", conjClientes(f)) : `<dl class="ficha">
      <div><dt>Fornecedor</dt><dd>${esc(f.empresa)}</dd></div>
      <div><dt>ID do cliente</dt><dd>${esc(f.chave || "—")}</dd></div>
      <div><dt>Solicitante</dt><dd>${esc(f.solicitante || "—")}</dd></div>
      <div><dt>Retorno ao solicitante</dt><dd>${cmRetornoHtml(f, true)}</dd></div>
      <div><dt>Solicitado em</dt><dd>${ref.data_solicitacao ? fmtData(ref.data_solicitacao) : "—"}</dd></div>
      ${ref.base_link && /^https?:\/\//.test(ref.base_link) ? `<div><dt>Base de disparo</dt><dd><a href="${esc(ref.base_link)}" target="_blank" rel="noopener">Abrir a base</a></dd></div>` : ""}
      <div class="largo"><dt>Produto</dt><dd>${esc(f.produto || "—")}</dd></div>
    </dl>`}
    ${meus.length > 1 ? disparosSecao(f.k) : ""}
    ${state.podeEditar && !conj ? `<div class="acoes"><button type="button" class="btn secundario" data-claude="forn:${esc(f.k)}"><i class="ti ti-sparkles" aria-hidden="true"></i>Pedir à IA</button><span class="note">Carta nova, follow-up${paresAB(f.envios.filter(cmEnviado)).length ? ", comparação do teste A/B" : ""} ou revisão de spam, já com os dados deste fornecedor.</span></div>` : ""}
    ${f.cz ? (() => { const c = fornNums({ k: f.k, f, envios: f.envios, czs: f.czs });
      return secao("h-cmd", "ti-arrows-join", "Resultado do disparo", "E-mail e WhatsApp juntos · as taxas de cada canal ficam abaixo", fornKpis([c]), ""); })() : ""}
    ${secao("h-cmr", "ti-chart-bar", "Resultado do e-mail", `Envios com números do BillionMail${soMeus > 1 ? ` · soma dos ${soMeus} disparos` : ""}${gs.length ? " · só o que foi feito apenas para esta empresa" : ""}`, cmKpis(tot, null))}
    ${secao("h-cmv", "ti-mail-forward", "Envios", `${f.envios.length} envio(s)`, `<div class="envios">${f.envios.map(envio).join("")}</div>
      ${state.podeEditar ? `<button type="button" class="btn secundario" style="justify-self:start;margin-top:14px" data-ir="cm-novo:${esc(f.k)}"><i class="ti ti-plus" aria-hidden="true"></i>${conj ? "Novo envio para estes clientes" : "Novo envio deste fornecedor"}</button>` : ""}`)}
    ${(conj ? f.czs.length < f.envios.length : !f.cz) && czPodeCriar() ? `<div class="analise-nota"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i><span>${conj && f.cz ? "Há envio sem lista do WhatsApp no ColdZap." : "A parte da base que vai pelo WhatsApp ainda não tem lista no ColdZap."} <button type="button" class="linkbtn" data-ir="cz-nova:${esc(f.k)}">Criar a lista do ColdZap</button></span></div>` : ""}
    ${f.cz ? (() => { const limpa = f.envios.reduce((a, d) => a + (num(d.base_limpa) || 0), 0); const datasEmail = [...new Set(f.envios.map((d) => d.data_disparo).filter(Boolean))].sort().map(fmtData).join(" e ");
      return `<section class="painel" aria-labelledby="h-cmb"><div class="section-head"><h2 id="h-cmb"><i class="ti ti-arrows-split" aria-hidden="true"></i>Base dividida em dois canais</h2><span class="note">${limpa + czm.total} leads no total · cada canal tem a sua data</span></div>
      <div class="canais-base"><div class="cm"><i class="ti ti-mail-forward" aria-hidden="true"></i><div><b>${limpa}</b><span>pelo e-mail (Cold mail)</span><small>Disparo do e-mail: ${datasEmail || "sem data"}</small></div></div>
      <div class="cz"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i><div><b>${czm.total}</b><span>pelo WhatsApp (ColdZap)</span><small>Disparo do WhatsApp: ${[...new Set(f.czs.map((z) => fmtData(z.data)).filter(Boolean))].join(" e ") || "sem data"}</small></div></div></div>
      <p class="note">Os números do WhatsApp ficam no ColdZap e não entram no resultado do e-mail. ${f.czs.map((z) => `<button type="button" class="linkbtn" data-ir="czd:${esc(z.id)}">${f.czs.length > 1 ? `Ver a lista de ${fmtData(z.data).slice(0, 5) || "sem data"}` : "Ver a lista no ColdZap"}</button>`).join(" · ")}</p></section>`; })() : ""}
  </div>`;
}

/* ---------- Orçamentos recebidos: o detalhe de cada orçamento, um por lead ----------
   Ficam na coleção "orcamentos" (campo envio = id do envio), que só operadores leem,
   porque têm nome, e-mail e telefone do comprador. O número de orçamentos do envio continua no envio. */
const ORC_CAMPOS = [["data", "Data", "date"], ["id_orcamento", "ID (orçamento)", "text"], ["produto", "Produto/Serviço", "text"], ["comprador", "Nome do Comprador", "text"],
  ["empresa", "Nome da Empresa", "text"], ["email", "E-mail", "email"], ["telefone", "Telefone", "tel"], ["regiao", "Região", "text"], ["perfil", "Tipo de Perfil", "text"], ["canal", "Canal", "canal"]];
/* Sem "situação" do orçamento (fechou, em negociação…): a venda é tratada pelo fornecedor e o painel não tem essa visão.
   O campo antigo "situacao" continua no banco, mas não aparece nem é gravado. */
/* Canal do orçamento registrado no envio: e-mail, ou WhatsApp quando o fornecedor não tem lista no ColdZap (vazio = e-mail). */
const ORC_CANAL = [["", "E-mail"], ["whatsapp", "WhatsApp"]];
const orcCanalSel = (v, extra) => `<select${extra}>${ORC_CANAL.map(([k, rot]) => `<option value="${k}"${(v || "") === k ? " selected" : ""}>${rot}</option>`).join("")}</select>`;
const orcCanalTag = (v) => (v === "whatsapp" ? `<span class="tag whatsapp">WhatsApp</span>` : `<span class="tag email">E-mail</span>`);
const orcsDoEnvio = (id) => (state.orcs || []).filter((o) => id && o.envio === id).sort((a, b) => (a.data || "").localeCompare(b.data || ""));
/* Reativação: só os orçamentos de canal E-mail do bloco contam no número do e-mail; os de canal WhatsApp contam pela Lista do WhatsApp. */
const orcsEmailDoEnvio = (id) => orcsDoEnvio(id).filter((o) => o.canal !== "whatsapp");
/* No disparo conjunto, cada orçamento diz para quais clientes o pedido foi encaminhado. */
const orcClientes = () => { const r = state.rota; return r.tipo === "cm" ? clientesDe(state.cm.find((x) => x.id === r.id)) : []; };
const paraCaixas = (cs, marcados, attr) => { const n = nomesCurtos(cs); return cs.map((c, i) => `<label class="check" title="${esc(c.empresa)}"><input type="checkbox" ${attr} value="${esc(cmK(c))}"${(marcados || []).includes(cmK(c)) ? " checked" : ""}> ${esc(n[i])}</label>`).join(""); };
const orcParaHtml = (o) => { const cs = orcClientes(); return cs.length ? `<div class="orc-para" role="group" aria-label="Para quem foi o orçamento"><b>Foi para</b>${paraCaixas(cs, o.clientes, 'data-oc-cli="1"')}</div>` : ""; };
const orcLinha = (o = {}) => `<div class="orc-linha" data-orc="${esc(o._id || "")}">${orcParaHtml(o)}<div class="campos">${ORC_CAMPOS.map(([k, rot, tipo]) =>
  tipo === "canal" ? `<label class="campo">${rot}${orcCanalSel(o[k], ` data-oc="${k}"`)}</label>`
  : `<label class="campo">${rot}<input type="${tipo}" data-oc="${k}" value="${esc(o[k] ?? "")}"${k === "perfil" ? ' list="orcPerfis"' : k === "regiao" ? ' list="orcRegioes"' : ""} autocomplete="off"></label>`).join("")}</div>
  <button type="button" class="btn secundario orc-tirar" data-orc-tirar="1"><i class="ti ti-trash" aria-hidden="true"></i>Tirar este orçamento</button></div>`;
function orcBloco(envioId, reat) {
  if (!state.podeEditar) return "";
  if (state.orcErro) return `<p class="analise-nota orc-aviso"><i class="ti ti-lock" aria-hidden="true"></i>O detalhe dos orçamentos ainda não está liberado no banco do painel. Falta publicar a regra nova do Firestore.</p>`;
  const valores = (k) => [...new Set((state.orcs || []).map((o) => String(o[k] || "").trim()).filter(Boolean))].sort();
  const pronto = !!state.carregado.orc;
  return `<div class="orc-bloco" data-envio="${esc(envioId || "")}" data-orc-pronto="${pronto ? 1 : 0}"><div class="orc-cab"><b><i class="ti ti-file-invoice" aria-hidden="true"></i>Detalhe dos orçamentos</b>
      <span class="note">Um por lead. Dica: copie a linha da planilha (Data, ID, Produto/Serviço…) e cole no campo Data, que o painel preenche os outros campos. Ao salvar, o número de Orçamentos acompanha a lista.</span>
      <span class="note">${reat ? "Canal: E-mail para o que veio pelo e-mail. Pode registrar aqui também um orçamento do WhatsApp, para guardar os detalhes: escolha o canal WhatsApp e marque o lead na Lista do WhatsApp, mais abaixo. Ele conta uma vez só. Preencha sempre o ID: é por ele que o painel reconhece o mesmo orçamento no bloco e na Lista." : "Canal: deixe E-mail. Use WhatsApp só quando o pedido veio pelo WhatsApp e o fornecedor não tem lista no ColdZap (com lista, marque o lead lá)."}</span></div>
    ${!pronto && envioId ? `<p class="note orc-carregando"><i class="ti ti-loader-2" aria-hidden="true"></i> Carregando os orçamentos deste ${reat ? "disparo" : "envio"}…</p>` : ""}
    <div id="orcLinhas" class="orc-linhas">${orcsDoEnvio(envioId).map(orcLinha).join("")}</div>
    <button type="button" class="btn secundario" style="justify-self:start" data-orc-add="1"><i class="ti ti-plus" aria-hidden="true"></i>Adicionar orçamento</button>
    <datalist id="orcPerfis">${valores("perfil").map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
    <datalist id="orcRegioes">${valores("regiao").map((v) => `<option value="${esc(v)}">`).join("")}</datalist></div>`;
}
/* Formulário do envio aberto antes de os orçamentos chegarem do banco (link direto ou página recarregada):
   quando chegam, o bloco é refeito com eles. As linhas novas que a pessoa já tinha começado continuam, no fim. */
function orcBlocoVivo() {
  const b = document.querySelector('.orc-bloco[data-orc-pronto="0"]'); if (!b || !state.carregado.orc) return;
  const novas = [...b.querySelectorAll("#orcLinhas .orc-linha")].filter((l) => !l.dataset.orc);
  const t = document.createElement("div"); t.innerHTML = orcBloco(b.dataset.envio || "", !!b.closest("#fidOrcForm")); const nb = t.firstElementChild;
  if (!nb) return b.remove();
  const ls = nb.querySelector("#orcLinhas"); if (ls) novas.forEach((l) => ls.appendChild(l));
  b.replaceWith(nb);
}
/* Tabela dos orçamentos de um envio, na tela do fornecedor (só para operadores). */
function orcTabela(envioId) {
  if (!state.podeEditar || !state.orcOk) return "";
  const ls = orcsDoEnvio(envioId); if (!ls.length) return "";
  const cel = (o, k) => { if (k === "canal") return orcCanalTag(o.canal); const v = String(o[k] ?? "").trim(); if (!v) return "—"; if (k === "data") return fmtData(v); if (k === "email") return `<a href="mailto:${esc(v)}">${esc(v)}</a>`; return esc(v); };
  const nWa = ls.filter((o) => o.canal === "whatsapp").length; const env = state.cm.find((x) => x.id === envioId); const conj = clientesDe(env).length > 0;
  return `<div class="orc-tabela"><b class="orc-titulo"><i class="ti ti-file-invoice" aria-hidden="true"></i>Orçamentos recebidos (${ls.length})${nWa ? ` · ${nWa} pelo WhatsApp` : ""}</b>
    <div class="tbl-wrap"><table><thead><tr>${conj ? "<th>Foi para</th>" : ""}${ORC_CAMPOS.map(([k, rot]) => `<th class="c-${k}">${rot}</th>`).join("")}</tr></thead>
    <tbody>${ls.map((o) => `<tr>${conj ? `<td>${paraQuem(env, o.clientes).map((n) => `<span class="tag conj">${esc(n)}</span>`).join(" ") || "—"}</td>` : ""}${ORC_CAMPOS.map(([k]) => `<td class="c-${k}">${cel(o, k)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
}
/* Lê as linhas de orçamento do formulário (ignora as vazias). */
const orcDoForm = () => [...document.querySelectorAll("#orcLinhas .orc-linha")].map((l) => {
  const o = { _id: l.dataset.orc || "" }; ORC_CAMPOS.forEach(([k]) => (o[k] = (l.querySelector(`[data-oc="${k}"]`)?.value || "").trim())); if (l.querySelector("[data-oc-cli]")) o.clientes = [...l.querySelectorAll("[data-oc-cli]:checked")].map((x) => x.value); return o;
}).filter((o) => ORC_CAMPOS.some(([k]) => o[k]));

/* ---------- Orçamentos: todos juntos numa tela só (só operadores) ----------
   E-mail: os orçamentos registrados nos envios do Cold mail (coleção "orcamentos").
   WhatsApp: os leads do ColdZap marcados com orçamento (o número fica em orc_id ou na observação).
   Reativação: os orçamentos do e-mail registrados no disparo (coleção "orcamentos", envio = id do disparo) e a lista do WhatsApp
   do disparo (mesma coleção do ColdZap, com fid_disparo). O Institucional guarda só o número de orçamentos, por isso não entra na lista. */
const diaDe = (s) => { if (!s) return ""; if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const d = new Date(s); return isNaN(d) ? String(s).slice(0, 10)
  : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const chaveCm = (d) => normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase();
/* ---------- Aviso de orçamento repetido ----------
   O mesmo pedido não pode contar duas vezes (no e-mail e no WhatsApp, ou em dois envios). Ao registrar, o painel procura
   o mesmo ID; quando um dos dois não tem ID, procura o mesmo comprador (e-mail ou celular) em outro envio ou lista.
   Mesmo comprador com IDs diferentes são orçamentos diferentes (ex.: os 7 da GR). Quem registra decide. */
const soDig = (s) => String(s ?? "").replace(/\D/g, "");
const telChave = (s) => { const d = soDig(s); return d.length >= 8 ? d.slice(-8) : ""; };
const mailChave = (s) => String(s ?? "").trim().toLowerCase();
/* Número do orçamento no lead do ColdZap: o campo próprio ou, nos mais antigos, a observação que tem só o número (ex.: "#80000"). */
/* Vários números no mesmo campo (ex.: "#81946 #81945"): cada um é um orçamento. */
const idsDe = (txt) => [...new Set(String(txt ?? "").split(/\D+/).filter(Boolean))];
const idsDoLead = (l) => { const v = idsDe(l.orc_id); return v.length ? v : /^\s*#?\s*\d{4,8}\s*$/.test(l.obs || "") ? [soDig(l.obs)] : []; };
const idDoLead = (l) => idsDoLead(l).join(" ");
/* Orçamentos do lead: a quantidade informada no campo Qtd. (orc_qtd), nunca menos que os números anotados; marcado sem nada conta 1. */
const nOrcLead = (l) => (l.orcamento ? Math.max(num(l.orc_qtd) || 1, idsDoLead(l).length) : 0);
const idtEmail = (o, envio) => { const d = state.cm.find((x) => x.id === envio); const f = d ? null : state.disparos.find((x) => x.id === envio);
  return { ref: "orc:" + (o._id || ""), grupo: "cm:" + envio, ids: idsDe(o.id_orcamento), mail: mailChave(o.email), tel: telChave(o.telefone),
    onde: `${String(d?.empresa || (f && fidOrcNome(f)) || o.fornecedor || "").trim() || "outro envio"}, ${o.canal === "whatsapp" ? "WhatsApp" : "e-mail"}${o.data ? ", " + fmtData(diaDe(o.data)) : ""}` }; };
const idtLead = (l) => { const z = czListaPorId(l.disparo); const dt = diaDe(l.orcamento_em || l.respondido_em || "");
  return { ref: "czl:" + l._id, grupo: "cz:" + l.disparo, ids: idsDoLead(l), mail: mailChave(l.email), tel: telChave(l.celular),
    onde: `${String(z?.empresa || "").trim() || "lista do ColdZap"}, WhatsApp${dt ? ", " + fmtData(dt) : ""}` }; };
function orcRepetidos(novo, outros) {
  return outros.map((x) => {
    if (x.ref === novo.ref) return null;
    if (novo.ids.length && x.ids.length) return novo.ids.some((i) => x.ids.includes(i)) ? { ...x, motivo: "mesmo ID" } : null;
    if (x.grupo === novo.grupo) return null;
    if (novo.mail && novo.mail === x.mail) return { ...x, motivo: "mesmo e-mail do comprador" };
    if (novo.tel && novo.tel === x.tel) return { ...x, motivo: "mesmo celular do comprador" };
    return null;
  }).filter(Boolean);
}
const confirmaRepetido = (itens) => window.confirm(`Pode ser orçamento repetido:\n\n${itens.map(([quem, achou]) => `• ${quem}: já está em ${achou.map((a) => `${a.onde} (${a.motivo})`).join("; ")}.`).join("\n")}\n\nSe for outro orçamento, clique em OK para salvar.\nSe for o mesmo, clique em Cancelar.`);
/* Envio do Cold mail: confere só as linhas novas ou com ID, e-mail ou telefone mudados. */
function cmRepetidos(orcs, envioId, tirar, lista = "") {
  const g = envioId || "novo";
  const daqui = orcs.map((o, j) => ({ ...idtEmail(o, g), ref: o._id ? "orc:" + o._id : "nova:" + j, onde: "outra linha deste envio" }));
  const outros = [...(state.orcs || []).filter((o) => o.envio !== envioId && !tirar.includes(o._id)).map((o) => idtEmail(o, o.envio)),
    ...(state.czOk ? state.czLeads.filter((l) => l.orcamento).map(idtLead) : []), ...daqui];
  return orcs.map((o, j) => {
    const antes = o._id && (state.orcs || []).find((x) => x._id === o._id);
    if (antes && idsDe(antes.id_orcamento).join() === idsDe(o.id_orcamento).join() && mailChave(antes.email) === mailChave(o.email) && telChave(antes.telefone) === telChave(o.telefone)) return null;
    const achou = orcRepetidos(daqui[j], lista && o.canal === "whatsapp" ? outros.filter((x) => x.grupo !== "cz:" + lista) : outros);
    return achou.length ? [o.id_orcamento ? "ID " + o.id_orcamento : o.comprador || o.email || "Orçamento sem ID", achou] : null;
  }).filter(Boolean);
}
/* Lead do ColdZap: ao marcar o orçamento ou digitar o número. */
function czSemRepetido(l, idNovo) {
  const novo = { ...idtLead(l), ids: idsDe(idNovo).length ? idsDe(idNovo) : idsDoLead(l) };
  const fid = czListaPorId(l.disparo)?.fid_disparo;
  if (fid) { const ids = novo.ids; const comoEmail = [...new Set((state.orcs || []).filter((o) => o.envio === fid && o.canal !== "whatsapp").flatMap((o) => idsDe(o.id_orcamento)).filter((i) => ids.includes(i)))];
    if (comoEmail.length) { window.alert(`${comoEmail.length > 1 ? "Os orçamentos " + comoEmail.join(", ") + " estão registrados" : "O orçamento " + comoEmail[0] + " está registrado"} como E-mail em Orçamentos do e-mail deste disparo.\n\nSe veio pelo WhatsApp, troque o Canal para WhatsApp lá e depois marque aqui. Assim ele conta uma vez só.`); return false; } }
  const outros = [...(state.orcs || []).filter((o) => !(fid && o.envio === fid && o.canal === "whatsapp")).map((o) => idtEmail(o, o.envio)), ...state.czLeads.filter((x) => x.orcamento && x._id !== l._id).map(idtLead)];
  const achou = orcRepetidos(novo, outros);
  return !achou.length || confirmaRepetido([[l.empresa || l.nome || "Este lead", achou]]);
}
function orcTodos() {
  const em = (state.orcs || []).map((o) => { const d = state.cm.find((x) => x.id === o.envio); const f = d ? null : state.disparos.find((x) => x.id === o.envio);
    const det = { id_orcamento: o.id_orcamento, produto: o.produto, comprador: o.comprador, empresa: o.empresa, email: o.email, telefone: o.telefone, regiao: o.regiao, perfil: o.perfil };
    if (f) return { id: o._id, canal: o.canal === "whatsapp" ? "whatsapp" : "email", reat: true, doEnvio: true, data: diaDe(o.data), fornecedor: fidOrcNome(f), ir: "disparo:" + f.id,
      origem: `disparo da Reativação${f.data ? " · " + fmtData(f.data) : ""}`, ...det };
    /* No Cold mail o canal é o do disparo (e-mail), como no Cold mail, na página Fornecedor e na DASH; se o comprador respondeu pelo WhatsApp, a linha avisa. */
    const respWa = d && o.canal === "whatsapp";
    return { id: o._id, canal: d || o.canal !== "whatsapp" ? "email" : "whatsapp", doEnvio: true, data: diaDe(o.data), fornecedor: clientesDe(d).length ? nomeConj(clientesDe(d)) : String(d?.empresa || o.fornecedor || "").trim(), para: paraQuem(d, o.clientes), ir: d ? "cmf:" + chaveCm(d) : "",
      origem: d ? `${baseNome(d)}${d.data_disparo ? " · disparo em " + fmtData(d.data_disparo) : ""}${respWa ? " · respondeu pelo WhatsApp" : ""}` : "", ...det }; });
  /* Mesmo orçamento no bloco do disparo e na Lista do WhatsApp: fica só a linha do bloco, que tem os detalhes. */
  const noBloco = new Set((state.orcs || []).filter((o) => state.disparos.some((f) => f.id === o.envio)).flatMap((o) => idsDe(o.id_orcamento).map((i) => o.envio + "|" + i)));
  const wa = state.czOk ? state.czLeads.filter((l) => l.orcamento).flatMap((l) => { const z = czListaPorId(l.disparo); const reat = !!z?.fid_disparo;
    const ids = idsDoLead(l);
    return Array.from({ length: nOrcLead(l) }, (_, j) => ids[j] || "").map((num, j) => [num, j]).filter(([num]) => !(reat && num && noBloco.has(z.fid_disparo + "|" + num))).map(([num, j]) => ({ id: l._id + (j ? "-" + j : ""), canal: "whatsapp", reat, data: diaDe(l.orcamento_em || l.respondido_em || l.enviado_em || z?.data), fornecedor: clientesDe(z).length ? nomeConj(clientesDe(z)) : String(z?.empresa || "").trim(), para: paraQuem(z, l.orc_para), ir: z ? czIr(z) : "",
      origem: reat ? `disparo da Reativação${z.data ? " · " + fmtData(z.data) : ""}` : z?.data ? "lista de " + fmtData(z.data) : "lista do ColdZap", id_orcamento: num, produto: z?.produto || "",
      comprador: l.nome, empresa: l.empresa, email: l.email, telefone: l.celular, regiao: "", perfil: "" })); }) : [];
  return [...em, ...wa].sort((a, b) => (b.data || "").localeCompare(a.data || "") || a.fornecedor.localeCompare(b.fornecedor));
}
const orcBate = (o) => bateBusca(state.orcBusca, [o.fornecedor, ...(o.para || []), o.id_orcamento, o.produto, o.comprador, o.empresa, o.email, o.telefone, o.regiao, o.perfil]);
/* base = período e canal (é o que os cartões contam); lista = base com a busca (é o que a tabela mostra). */
function orcFiltrados() {
  const todos = orcTodos();
  const base = todos.filter((o) => (!state.orcMes || o.data.startsWith(state.orcMes)) && (!state.orcCanal || o.canal === state.orcCanal)
    && (!state.orcFrente || (state.orcFrente === "reativacao") === !!o.reat));
  return { todos, base, lista: base.filter(orcBate) };
}
const orcContagem = ({ base, lista }) => (state.orcBusca.trim() ? `${lista.length} de ${base.length} orçamento(s)` : `${base.length} orçamento(s) · mais recentes primeiro`);
function orcListaHtml({ todos, lista }) {
  if (!todos.length) return vazio("ti-file-invoice", "Nenhum orçamento registrado ainda.", "Registre no envio do fornecedor, no Cold mail (Registrar orçamento), em Orçamentos do e-mail no disparo da Reativação, ou marque o orçamento do lead na lista do ColdZap.");
  if (!lista.length) return vazio("ti-search-off", "Nenhum orçamento com esses filtros.", "Troque o período ou o canal, ou limpe a busca.");
  const tx = (v) => esc(String(v ?? "").trim()) || "—";
  const tem = (v) => !!String(v ?? "").trim();
  return `<div class="tbl-wrap orc-todos"><table><thead><tr><th>Data e canal</th><th>Fornecedor</th><th>ID (orçamento)</th><th>Produto/Serviço</th><th>Comprador e contato</th><th>Região e perfil</th></tr></thead>
    <tbody>${lista.map((o) => `<tr>
      <td class="c-data">${o.data ? fmtData(o.data) : "—"}<span class="tag ${o.canal}">${o.canal === "email" ? "E-mail" : "WhatsApp"}</span></td>
      <td><div class="who">${o.ir ? `<button type="button" class="linkbtn" data-ir="${esc(o.ir)}">${tx(o.fornecedor)}</button>` : `<b>${tx(o.fornecedor)}</b>`}${o.para ? `<span class="para">${o.para.length ? `Foi para ${esc(juntaE(o.para))}` : "Falta dizer para quem foi"}</span>` : ""}${o.origem ? `<small>${esc(o.origem)}</small>` : ""}</div></td>
      <td class="c-nowrap">${tx(o.id_orcamento)}</td>
      <td><div class="pedido" title="${esc(String(o.produto || "").trim())}">${tx(o.produto)}</div></td>
      <td class="c-contato"><b>${tx(o.empresa || o.comprador)}</b>${tem(o.empresa) && tem(o.comprador) ? `<small>${esc(o.comprador)}</small>` : ""}${tem(o.email) ? `<a href="mailto:${esc(o.email)}" title="${esc(o.email)}">${esc(o.email)}</a>` : ""}${tem(o.telefone) ? `<small>${esc(o.telefone)}</small>` : ""}</td>
      <td class="c-reg">${tem(o.regiao) || tem(o.perfil) ? `${tx(o.regiao)}<small>${tx(o.perfil)}</small>` : "—"}</td></tr>`).join("")}</tbody></table></div>`;
}
/* Redesenha só a tabela, sem tirar o cursor do campo de busca. */
function renderOrcLista() {
  const l = $("orcLista"); if (!l) return render();
  const fl = orcFiltrados(); l.innerHTML = orcListaHtml(fl);
  const c = $("orcBuscaCont"); if (c) c.textContent = orcContagem(fl);
}
function telaOrcamentos() {
  cab("Orçamentos", "Todos os orçamentos gerados pelos disparos, do e-mail e do WhatsApp, numa lista só. Clique no fornecedor para abrir o envio de origem.");
  if (!state.podeEditar) return vazio("ti-lock", "Os orçamentos ficam visíveis só para quem opera os disparos.", "A lista tem o nome, o e-mail e o telefone do comprador. O número de orçamentos continua na Visão geral e em cada frente.");
  if (!state.carregado.inst || !state.carregado.cz || !state.carregado.orc || !state.carregado.czl) return carregando();
  const fl = orcFiltrados(); const { todos, base } = fl;
  const daBase = (v) => (base.length ? `${br(pct(v, base.length))}% dos orçamentos` : "—");
  const nEm = base.filter((o) => o.canal === "email").length; const nReat = base.filter((o) => o.reat).length;
  const nForn = new Set(base.filter((o) => !o.reat).map((o) => o.fornecedor.toLowerCase()).filter(Boolean)).size;
  const meses = mesesDe(todos.map((o) => o.data)); const ms = state.orcMes && !meses.includes(state.orcMes) ? [state.orcMes, ...meses] : meses;
  const rotulo = (id, ic, nome, opcoes) => `<label for="${id}" class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ${ic}" aria-hidden="true" style="font-size:17px"></i>${nome} <select id="${id}">${opcoes}</select></label>`;
  const opc = (lista, atual) => lista.map(([k, rot]) => `<option value="${k}"${atual === k ? " selected" : ""}>${rot}</option>`).join("");
  /* Orçamentos do e-mail que estão só no número do envio, sem o detalhe registrado (sem filtro de mês, porque não têm data). */
  const semDet = state.orcErro || state.orcMes || state.orcCanal === "whatsapp" || state.orcFrente === "reativacao" ? [] : state.cm.map((d) => ({ d, n: Math.max(0, (num(d.orcamentos) || 0) - (state.orcs || []).filter((o) => o.envio === d.id).length) })).filter((x) => x.n);
  const nSemDet = semDet.reduce((a, x) => a + x.n, 0);
  return `<div class="pilha">
    <div class="acoes periodo g-filtros">
      ${rotulo("orcMes", "ti-calendar-month", "Período", opc([["", "Todos os meses"], ...ms.map((m) => [m, nomeMes(m)])], state.orcMes))}
      ${rotulo("orcFrente", "ti-layout-grid", "Frente", opc([["", "Todas as frentes"], ["fornecedor", "Fornecedor"], ["reativacao", "Reativação"]], state.orcFrente))}
      ${rotulo("orcCanal", "ti-arrows-split", "Canal", opc([["", "Todos os canais"], ["email", "E-mail"], ["whatsapp", "WhatsApp"]], state.orcCanal))}
      ${ajuda("O canal é o do disparo que gerou o orçamento: no Cold mail, e-mail, mesmo quando o comprador respondeu pelo WhatsApp. Com a frente Fornecedor, os números batem com a página Fornecedor. O mês é o da data do orçamento. No WhatsApp, é o dia em que o orçamento foi marcado na lista (nos mais antigos, o dia da resposta). A Reativação entra pelos orçamentos registrados no disparo (e-mail) e pela lista do WhatsApp do disparo; o Institucional guarda só o número de orçamentos, por isso não aparece aqui.")}
    </div>
    ${state.orcErro ? `<p class="analise-nota"><i class="ti ti-lock" aria-hidden="true"></i><span>Os orçamentos do e-mail não carregaram. Recarregue a página; se continuar, falta liberar a regra do Firestore.</span></p>` : ""}
    ${kpiGrid([
      ["Orçamentos", base.length, (state.orcFrente === "fornecedor" ? [nForn ? `de ${nForn} fornecedor${nForn === 1 ? "" : "es"}` : ""]
        : state.orcFrente === "reativacao" ? ["dos disparos da Reativação"]
        : [base.length - nReat ? `${base.length - nReat} do Fornecedor` : "", nReat ? `${nReat} da Reativação` : ""]).filter(Boolean).join(" · ") || "—", true, "ti-file-invoice"],
      ["Pelo e-mail", nEm, daBase(nEm), false, "ti-mail"],
      ["Pelo WhatsApp", base.length - nEm, daBase(base.length - nEm), false, "ti-brand-whatsapp"],
    ])}
    ${nSemDet ? `<div class="analise-nota"><i class="ti ti-alert-circle" aria-hidden="true"></i><span><b>${nSemDet} orçamento(s) do e-mail sem o detalhe.</b> O envio tem o número, mas falta registrar o orçamento: ${semDet.map(({ d, n: q }) => `<button type="button" class="linkbtn" data-ir="cmf:${esc(chaveCm(d))}">${esc(String(d.empresa || "").trim())}${state.cm.filter((x) => chaveCm(x) === chaveCm(d)).length > 1 ? " · " + baseNome(d) : ""} (${q})</button>`).join(", ")}.</span></div>` : ""}
    ${secao("h-orl", "ti-list-details", `Lista de orçamentos ${ajuda("No WhatsApp, a lista do ColdZap não tem região e perfil, e o ID só aparece quando foi anotado no lead. Por isso essas colunas podem ficar com “—”.")}`, "",
      `${barraBusca("orcBusca", state.orcBusca, "Buscar por fornecedor, comprador, empresa, ID ou produto", orcContagem(fl))}<div id="orcLista">${orcListaHtml(fl)}</div>`)}
  </div>`;
}
/* ---------- Pedir ao Claude (fase 1) ----------
   O painel monta o pedido com os dados do fornecedor ou dos envios; a pessoa completa o que está entre
   colchetes, copia e cola no Claude (as skills de cold mail fazem o resto). Nenhum dado de lead entra no pedido. */
const pctTxt = (a, b) => (b ? br(pct(a, b)) + "%" : "—");
/* Para qual IA vai o pedido: "claude" usa as skills do time; "geral" (ChatGPT, Gemini…) leva as regras resumidas dentro do pedido.
   A escolha fica guardada neste navegador. */
let iaModo = (() => { try { return localStorage.getItem("painel.ia") === "geral" ? "geral" : "claude"; } catch (e) { return "claude"; } })();
const naIA = (claude, geral) => (iaModo === "claude" ? claude : geral);
const IA_CONTEXTO = "Contexto: cold mail B2B do Soluções Industriais, um marketplace B2B. Os e-mails saem pelo BillionMail para empresas que já cotaram algo na plataforma e oferecem o produto de um fornecedor cliente. Se você tiver o arquivo \"Regras do time · cold mail\", siga o arquivo.";
/* Regras do supervisor (17/12/2026), aprovadas em 21/12/2026: valem para o cold mail e para a Reativação. */
const IA_REGRAS_SUPERVISOR = [
  "- O motivo do contato vem numa frase natural e direta, ligada ao uso do lead. Nada de cena fantasiada, frase de efeito (\"faz mais diferença do que parece\") nem \"Pensando nisso, gostaria de apresentar…\".",
  "- Uma pergunta só, de necessidade e ligada à oferta: \"Vocês estão precisando …?\". A pergunta de estado (\"como está…?\") entra só como versão B de um teste A/B.",
];
const IA_REGRAS_CARTA = [
  "- Carta atraente e de leitura dinâmica, em blocos: uma ideia por parágrafo de 1 ou 2 linhas. Nunca texto corrido.",
  "- Parece e-mail de pessoa para pessoa, não propaganda: sem negrito, emoji, caixa alta, imagem ou botão.",
  "- Saudação: \"Olá, {{ .Subscriber.name }}. Tudo bem?\" (variável do BillionMail).",
  "- Três opções de carta, com estruturas diferentes (não a mesma carta com frases trocadas). Uma é sempre o Esqueleto revisado, abaixo. Recomende uma.",
  "- Esqueleto revisado, nesta ordem: saudação; \"Me chamo [Remetente], do Soluções Industriais.\" (sem área); \"Estou retomando o contato porque vocês já fizeram cotações em nossa plataforma.\"; o motivo, que já apresenta o fornecedor (\"Se vocês usam [X], para [Y], vale conhecer a [Fornecedor].\"); \"Ela é nossa parceira em [especialidade], com atendimento em [região], e trabalha com:\" e 3 tópicos curtos; uma frase curta de contexto (\"Assim, vocês …\"); a pergunta, isolada numa linha; \"Se sim, é só responder a este e-mail que eu faço a ponte com a [Fornecedor], sem compromisso.\"; \"Ou, se preferirem, podem falar com a gente pelo WhatsApp:\" com \"Clique aqui.\" embaixo; \"Atenciosamente,\" e a assinatura \"[Remetente] | Soluções Industriais\".",
  ...IA_REGRAS_SUPERVISOR,
  "- Variáveis, sempre com texto reserva. Se a base cotou o mesmo produto ou um ligado a ele: \"Estou retomando o contato porque vocês já {{ if .Subscriber.produto_cotado }}cotaram {{ .Subscriber.produto_cotado }}{{ else }}fizeram cotações{{ end }} em nossa plataforma.\" Se a base é por segmento, o tipo de negócio entra no motivo, por exemplo: \"Se vocês usam som {{ if .Subscriber.local }}{{ .Subscriber.local }}{{ else }}no espaço{{ end }}, …\". Cotação sem relação com o fornecedor não é citada.",
  "- Um tema por carta, só com fatos verdadeiros. Classifique a carta na árvore do time: base (Metabase, quem já cotou, ou Enriquecida, leads novos), abordagem (Direta, o mesmo produto que o lead cotou, ou Indireta, outro produto ligado à cotação ou ao segmento) e tema (" + ARV_TEMAS.map(([t]) => t).join(", ") + ").",
  "- Nunca invente números, prazos, clientes nem histórico do lead.",
  "- Assuntos curtos (até uns 50 caracteres), naturais, sem promessa nem urgência (nada de \"grátis\", \"urgente\", \"última chance\").",
];
const IA_REGRAS_FOLLOWUP = [
  "- Só para quem não respondeu. Antes de enviar, tire da lista quem respondeu, os bounces, os descadastrados e quem marcou como spam.",
  "- Follow-up 1, no 3º dia útil, em duas versões: para quem NÃO ABRIU, a mesma proposta com assunto novo e abertura reescrita, mais curta que a carta original; para quem ABRIU E NÃO RESPONDEU, uma retomada bem curta, com o mesmo assunto da carta original e uma pergunta fácil de responder.",
  "- Follow-up 2, no 7º dia útil: um texto só, curto e educado, dizendo que é o último contato sobre o assunto.",
  "- Em todos: \"Olá, {{ .Subscriber.name }}.\" na saudação, o mesmo remetente, a assinatura \"[Remetente] | Soluções Industriais\" (sem área), o nome do fornecedor e o produto de novo, uma única pergunta e outro ângulo da dor, sem repetir frases da carta.",
  "- Nunca use \"vi que você abriu meu e-mail\", \"ainda está aí?\", \"não recebi retorno\", \"Re:\" ou \"Fwd:\" falsos no assunto, preço, concorrente, anexo, imagem ou mais de um link.",
];
const IA_REGRAS_SPAM = [
  "- Precisa parecer e-mail de pessoa para pessoa: texto simples, sem imagem, botão nem formatação pesada.",
  "- No máximo um link (o do WhatsApp).",
  "- Sem palavras de gatilho de spam (\"grátis\", \"urgente\", \"última chance\", \"promoção\"), sem CAIXA ALTA e sem excesso de exclamação.",
  "- Assunto curto (até uns 50 caracteres), natural, sem promessa nem urgência falsa.",
  "- Personalização certa: {{ .Subscriber.name }} no lugar e nenhum [colchete] sobrando.",
  "- LGPD: o remetente se identifica (nome e Soluções Industriais), o motivo do contato é claro e ligado ao histórico do lead, e o link de descadastro do BillionMail está ativo no rodapé.",
  "- A carta já foi aprovada: corrija só o que afeta a entrega.",
];
function linhaEnvioClaude(d, comFornecedor) {
  const s = instSomar([d]); const tem = temMetrica(d) && cmEnviado(d);
  const partes = [d.data_disparo ? fmtData(d.data_disparo) : "sem data", ...(comFornecedor ? [String(d.empresa || "").trim(), d.produto || ""] : []), baseNome(d)];
  if (d.assunto) partes.push(`assunto: "${String(d.assunto).trim()}"`);
  if (arvTrilha(d)) partes.push(`classificação: ${arvTrilha(d)}`); else if (d.gancho) partes.push(`gancho: ${d.gancho}`);
  if (num(d.base_limpa) != null) partes.push(`base limpa ${num(d.base_limpa)}`);
  partes.push(tem ? `entregues ${pctTxt(s.entregues, s.env)} · lido ${pctTxt(s.abertos, s.entregues)} · cliques ${pctTxt(s.cliques, s.entregues)}` : d.data_disparo > hojeLocal() ? "programado" : "sem números do BillionMail ainda");
  partes.push(`${num(d.respostas) ?? 0} resposta(s) · ${num(d.orcamentos) ?? 0} orçamento(s)`);
  return "- " + partes.filter(Boolean).join(" · ");
}
function pedidoCarta(f) {
  const envios = (f.envios || []).slice().sort((a, b) => (a.data_disparo || "").localeCompare(b.data_disparo || ""));
  return [
    naIA("Escreva um cold mail com a skill gerador-de-cold-mail.", "Escreva um cold mail B2B seguindo as regras do time que estão no fim deste pedido."), "", ...naIA([], [IA_CONTEXTO, ""]),
    "SOLICITAÇÃO",
    `Fornecedor: ${f.empresa || "[preencher]"}`,
    `ID do cliente: ${f.chave || "[preencher]"}`,
    `Produto/serviço: ${f.produto || "[preencher]"}`,
    "Site do fornecedor: [cole o site]",
    "Dor principal: [Volume / Lote mínimo / Regionalização / Outra]",
    "Região atendida: [nacional ou a região]",
    "Lote mínimo: [se houver]",
    "Intenção da base: [Produto / Segmento]",
    "Remetente: [confirmar quem envia]",
    `Solicitante: ${f.solicitante || "[preencher]"}`, "",
    "HISTÓRICO DESTE FORNECEDOR NO PAINEL",
    ...(envios.length ? envios.map((d) => linhaEnvioClaude(d)) : ["Primeiro envio deste fornecedor."]), "",
    ...naIA([], ["REGRAS DO TIME (resumo)", ...IA_REGRAS_CARTA, ""]),
    "O QUE EU PRECISO",
    naIA("- As três opções de carta, com estruturas diferentes, recomendando uma. Com a escolhida, a carta pronta para o BillionMail, 2 ou 3 sugestões de assunto e o bloco \"Para o registro\", com a classificação da carta na árvore (base, abordagem e tema).", "- As três opções de carta, recomendando uma. Com a escolhida, a carta pronta para o BillionMail, 2 ou 3 sugestões de assunto e a classificação da carta na árvore (base, abordagem e tema)."),
    ...(envios.length ? ["- Varie o tema ou a abordagem e o assunto em relação aos envios anteriores."] : []),
  ].join("\n");
}
function pedidoFollowup(f, d) {
  const s = instSomar([d]); const tem = temMetrica(d);
  return [
    naIA("Monte o follow-up deste cold mail com a skill entregabilidade-cold-mail.", "Monte o follow-up deste cold mail B2B seguindo as regras do time que estão no fim deste pedido."), "", ...naIA([], [IA_CONTEXTO, ""]),
    "ENVIO",
    `Fornecedor: ${f.empresa || ""}`,
    `Produto/serviço: ${f.produto || "[preencher]"}`,
    `Disparo: ${d.data_disparo ? fmtData(d.data_disparo) : "sem data"} · ${baseNome(d)}${d.remetente ? " · remetente " + d.remetente : ""}`,
    `Assunto original: ${d.assunto ? `"${String(d.assunto).trim()}"` : "[cole o assunto]"}`,
    ...(arvTrilha(d) ? [`Classificação da carta: ${arvTrilha(d)}`] : d.gancho ? [`Gancho: ${d.gancho}`] : []),
    `Números: ${tem ? `${s.env} enviados · entregues ${pctTxt(s.entregues, s.env)} · lido ${pctTxt(s.abertos, s.entregues)} · cliques ${pctTxt(s.cliques, s.entregues)}` : "ainda sem os números do BillionMail"} · ${num(d.respostas) ?? 0} resposta(s) · ${num(d.orcamentos) ?? 0} orçamento(s)`, "",
    "CARTA ORIGINAL",
    d.carta || "[cole aqui a carta que foi enviada]", "",
    ...naIA([], ["REGRAS DO TIME (resumo)", ...IA_REGRAS_FOLLOWUP, ""]),
    "O QUE EU PRECISO",
    "- O e-mail de follow-up, curto, com 2 sugestões de assunto.",
    "- Para quem mandar (quem abriu e não respondeu, ou quem não abriu) e quando.",
  ].join("\n");
}
function pedidoSpam(f) {
  return [
    naIA("Revise o risco de spam desta carta antes do disparo, com a skill entregabilidade-cold-mail.", "Revise o risco de spam desta carta de cold mail antes do disparo, seguindo os critérios do time que estão no fim deste pedido."), "", ...naIA([], [IA_CONTEXTO, ""]),
    `Fornecedor: ${f.empresa || "[preencher]"} · Produto/serviço: ${f.produto || "[preencher]"}`,
    "Assunto previsto: [cole o assunto]",
    "Remetente: [quem envia]", "",
    "CARTA",
    "[cole aqui a carta]", "",
    ...naIA([], ["CRITÉRIOS DO TIME", ...IA_REGRAS_SPAM, ""]),
    "O QUE EU PRECISO",
    naIA("- Os pontos de risco e, se precisar, a carta corrigida.", "- O risco de spam (baixo, médio ou alto), o que está bom, os ajustes em ordem de importância e, se precisar, a carta corrigida."),
  ].join("\n");
}
function pedidoAnalise(lista, mes) {
  const s = cmTotais(lista); const ord = lista.slice().sort((a, b) => (a.data_disparo || "").localeCompare(b.data_disparo || ""));
  return [
    "Analise os resultados dos cold mails abaixo e me dê insights para os próximos disparos.", "", ...naIA([], [IA_CONTEXTO, ""]),
    `PERÍODO: ${mes ? nomeMes(mes) : "todos os meses"}`,
    `RESUMO: ${lista.length} envio(s) · ${s.n} com números do BillionMail · entregues ${pctTxt(s.entregues, s.env)} · lido ${pctTxt(s.abertos, s.entregues)} · cliques ${pctTxt(s.cliques, s.entregues)} · ${s.respostas} resposta(s) · ${s.orcamentos} orçamento(s) (${pctTxt(s.orcamentos, s.respostas)} das respostas)`, "",
    "ENVIOS (data · fornecedor · produto · base · assunto · números)",
    ...ord.map((d) => linhaEnvioClaude(d, true)), "",
    "O QUE EU PRECISO",
    "1. O que funcionou melhor (assuntos, classificação das cartas, produtos, tipo de base) e o que não funcionou.",
    "2. Padrões nos envios com mais respostas e orçamentos.",
    "3. Três recomendações práticas para os próximos disparos, incluindo o que testar num A/B.",
    "Considere que os volumes ainda são pequenos e diga quando uma conclusão precisa de mais envios.",
  ].join("\n");
}
/* Pares de teste A/B de um fornecedor: cada Base A com a Base B de data mais próxima (só envios já disparados). */
function paresAB(enviados) {
  const dia = (d) => Date.parse(d.data_disparo || "") || 0; const usados = new Set(); const bs = enviados.filter((d) => d.base_ab === "B");
  return enviados.filter((d) => d.base_ab === "A").map((a) => {
    const b = bs.filter((x) => !usados.has(x)).sort((x, y) => Math.abs(dia(x) - dia(a)) - Math.abs(dia(y) - dia(a)))[0];
    if (!b) return null; usados.add(b); return [a, b];
  }).filter(Boolean);
}
/* Um envio em bloco, para as comparações: números, assunto, classificação e a carta. */
function blocoEnvio(titulo, d, comFornecedor, nomeCarta) {
  const s = instSomar([d]); const tem = temMetrica(d); const resp = num(d.respostas) ?? 0;
  return [titulo,
    ...(comFornecedor ? [`Fornecedor: ${String(d.empresa || "").trim()}${d.produto ? " · " + d.produto : ""}`] : []),
    `Disparo: ${d.data_disparo ? fmtData(d.data_disparo) : "sem data"} · ${baseNome(d)}${num(d.base_limpa) != null ? " · base limpa " + num(d.base_limpa) : ""}${d.remetente ? " · remetente " + d.remetente : ""}`,
    `Assunto: ${d.assunto ? `"${String(d.assunto).trim()}"` : "[cole o assunto]"}`,
    `Classificação da carta: ${arvTrilha(d) || (d.gancho ? "gancho " + d.gancho : "não informada")}`,
    `Números: ${tem ? `${s.env} enviados · entregues ${pctTxt(s.entregues, s.env)} · lido ${pctTxt(s.abertos, s.entregues)} · cliques ${pctTxt(s.cliques, s.entregues)} · ` : "ainda sem os números do BillionMail · "}${resp} resposta(s)${tem ? ` (${pctTxt(resp, s.entregues)} dos entregues)` : ""} · ${num(d.orcamentos) ?? 0} orçamento(s)`,
    "Carta:", d.carta || `[cole aqui a carta ${nomeCarta}]`];
}
/* Diferença do segundo envio em relação ao primeiro, em pontos percentuais. */
function diferenca(a, b, titulo) {
  if (!temMetrica(a) || !temMetrica(b)) return [];
  const sa = instSomar([a]); const sb = instSomar([b]);
  const pp = (x, y) => { const v = Math.round((x - y) * 10) / 10; return (v > 0 ? "+" : "") + br(v) + " p.p."; };
  const ra = num(a.respostas) ?? 0; const rb = num(b.respostas) ?? 0; const oa = num(a.orcamentos) ?? 0; const ob = num(b.orcamentos) ?? 0;
  return [titulo,
    `lido ${pp(pct(sb.abertos, sb.entregues), pct(sa.abertos, sa.entregues))} · cliques ${pp(pct(sb.cliques, sb.entregues), pct(sa.cliques, sa.entregues))} · respostas ${pp(pct(rb, sb.entregues), pct(ra, sa.entregues))} (${rb} x ${ra}) · orçamentos ${ob} x ${oa}`, ""];
}
function pedidoAB(f, a, b) {
  return [
    naIA("Compare as duas versões deste teste A/B de cold mail com a skill entregabilidade-cold-mail.", "Compare as duas versões deste teste A/B de cold mail."), "", ...naIA([], [IA_CONTEXTO, ""]),
    `Fornecedor: ${f.empresa || ""}${f.chave ? " · ID " + f.chave : ""}`,
    `Produto/serviço: ${f.produto || "[preencher]"}`, "",
    ...blocoEnvio("VERSÃO A", a, false, "da versão A"), "",
    ...blocoEnvio("VERSÃO B", b, false, "da versão B"), "",
    ...diferenca(a, b, "DIFERENÇA (versão B em relação à versão A)"),
    "O QUE EU PRECISO",
    "1. Qual versão foi melhor, comparando pela taxa de resposta (abertura e cliques ajudam a explicar). Diga se a diferença é grande o bastante para confiar ou se pode ser acaso, pelo tamanho de cada metade.",
    "2. O que explica o resultado: o assunto (pesa na abertura) e a carta, ou seja, tema, primeira linha, estrutura, oferta e convite (pesam em cliques e respostas).",
    "3. Pontos de melhoria: o que uma carta fez melhor que a outra e o que a versão que perdeu tinha de bom.",
    "4. O que levar para o próximo disparo e qual deve ser o próximo teste A/B.",
  ].join("\n");
}
function pedidoComparar(lista, i, j) {
  const a = lista[i]; const b = lista[j];
  if (!a || !b) return "Escolha os dois envios nos campos acima.";
  if (a === b) return "Escolha dois envios diferentes nos campos acima.";
  return [
    naIA("Compare estes dois cold mails com a skill entregabilidade-cold-mail e me diga qual carta teve melhor desempenho e por quê.", "Compare estes dois cold mails e me diga qual carta teve melhor desempenho e por quê."), "", ...naIA([], [IA_CONTEXTO, ""]),
    ...blocoEnvio("ENVIO 1", a, true, "do envio 1"), "",
    ...blocoEnvio("ENVIO 2", b, true, "do envio 2"), "",
    ...diferenca(a, b, "DIFERENÇA (envio 2 em relação ao envio 1)"),
    "O QUE EU PRECISO",
    "1. Qual envio foi melhor, comparando pela taxa de resposta (abertura e cliques ajudam a explicar). Diga se a diferença é grande o bastante para confiar.",
    "2. Separe o que é da carta (assunto, tema, primeira linha, estrutura, convite) do que vem do produto, do fornecedor ou da base, que não são iguais nos dois envios.",
    "3. Pontos de melhoria: o que a carta com melhor desempenho fez que a outra não fez, e o que dá para reaproveitar em cartas de outros fornecedores.",
    "4. Recomendações práticas para os próximos disparos.",
  ].join("\n");
}
const rotEnvio = (d, comFornecedor) => `${d.data_disparo ? fmtData(d.data_disparo) : "Sem data"}${comFornecedor ? " · " + esc(String(d.empresa || "").trim()) : ""} · ${esc(baseNome(d))}`;
/* ColdZap: mensagem nova e análise das listas. Os pedidos levam só os números (nada de nome, empresa ou mensagem de lead). */
const IA_REGRAS_WHATS = [
  "- Mensagem de WhatsApp enviada à mão, em blocos curtos, uma ideia por bloco. Nada de texto corrido.",
  "- Ordem: saudação com o nome; a apresentação (\"Meu nome é [quem envia] e faço parte da equipe da Soluções Industriais, plataforma que conecta empresas a fornecedores industriais em todo o Brasil.\"); o que a empresa cotou, curto (\"Vi que a {empresa} procurou a gente para cotar {produto}.\"); \"Para isso, gostaria de indicar a [fornecedor]:\" seguido de 3 tópicos (o que é ou a credencial; os produtos que combinam com o lead; a abrangência ou como vende); a pergunta sobre a necessidade + \"Se sim, peço um orçamento para vocês, sem compromisso.\"; \"Como somos uma plataforma B2B, vocês podem fazer orçamentos de diversos produtos e serviços industriais em um só lugar.\"; o link https://www.solucoesindustriais.com.br/ sozinho numa linha; \"Caso surja qualquer outra necessidade, fico à disposição para ajudar.\"",
  "- Se a cotação for antiga, a necessidade provavelmente já foi resolvida: não pergunte se ainda precisam; ofereça o fornecedor como opção para a próxima vez ou para algo complementar.",
  "- Não afirme produto que o site do fornecedor não confirma. Nunca invente números nem clientes.",
  "- Tempo na frente e verbos no lugar de substantivos (\"Vi que, há 7 meses, a empresa procurou a gente para...\").",
];
function pedidoCzMensagem(d) {
  const m = czMetricas(d);
  return [
    "Escreva a mensagem de WhatsApp para os leads desta lista do ColdZap (a parte da base de um cold mail que vai pelo WhatsApp), seguindo o modelo do time abaixo.", "", ...naIA([], [IA_CONTEXTO, ""]),
    "LISTA",
    `Fornecedor: ${String(d.empresa || "").trim()}${d.chave ? " · ID " + d.chave : ""}`,
    `Produto/serviço: ${d.produto || "[preencher]"}`,
    `Quem envia: ${d.remetente || "[quem envia]"}`,
    "Site do fornecedor: [cole o site]",
    `Leads na lista: ${m.total}`, "",
    "MODELO DO TIME", ...IA_REGRAS_WHATS, "",
    "O QUE EU PRECISO",
    "- Uma mensagem modelo usando {nome}, {empresa} e {produto} onde entram os dados de cada lead (o painel troca sozinho na mensagem padrão da lista).",
    "- Uma variação da pergunta para quem cotou há mais de um ano.",
  ].join("\n");
}
const linhaCzIA = (d) => { const m = czMetricas(d); return `- ${d.data ? fmtData(String(d.data).slice(0, 10)) : "sem data"} · ${String(d.empresa || "").trim()}${d.produto ? " · " + d.produto : ""} · ${m.total} leads · ${m.enviados} enviados · ${m.nao_existe} número não existe · ${m.respostas} responderam (${pctTxt(m.respostas, m.enviados)}) · ${m.interessados} interessados · ${m.sairam} pediram para sair · ${m.orcamentos} orçamento(s)`; };
function pedidoCzAnalise(lista, oque) {
  const s = czSomar(lista.map(czMetricas));
  return [
    `Analise ${oque} e me dê insights para as próximas listas de WhatsApp.`, "", ...naIA([], [IA_CONTEXTO, ""]),
    "Contexto do ColdZap: de cada cold mail, 20 a 30 leads com celular vão pelo WhatsApp, enviado à mão, lead a lead; o restante da base vai por e-mail.", "",
    `RESUMO: ${lista.length} lista(s) · ${s.total} leads · ${s.enviados} enviados · ${s.nao_existe} número não existe (${pctTxt(s.nao_existe, s.total)}) · ${s.respostas} responderam (${pctTxt(s.respostas, s.enviados)} dos enviados) · ${s.interessados} interessados · ${s.orcamentos} orçamento(s)`, "",
    "LISTAS (data · fornecedor · produto · números)", ...lista.map(linhaCzIA), "",
    "O QUE EU PRECISO",
    "1. O que funcionou melhor e o que não funcionou (fornecedor, produto, taxa de resposta, números que não existem).",
    "2. Se a taxa de \"número não existe\" indica problema na base e o que fazer.",
    "3. Três recomendações práticas para as próximas listas e para a mensagem.",
    "Considere que os volumes são pequenos e diga quando uma conclusão precisa de mais listas.",
  ].join("\n");
}
/* Reativação: o pedido do disparo novo leva a estratégia do produto ou do segmento, os disparos anteriores
   e as regras que o time já acertou. A base e os arquivos saem do guia de Reativação da skill de cold mail. */
const IA_CONTEXTO_REAT = "Contexto: o Soluções Industriais é um marketplace B2B. A Reativação manda e-mail (pelo BillionMail) e WhatsApp para empresas que já cotaram na plataforma, mostrando outras opções do que cotaram (por produto) ou o que o segmento delas costuma comprar (por segmento). Não há um fornecedor específico: quem responde é encaminhado aos fornecedores certos.";
const IA_REGRAS_REAT = (k) => [
  "- Três opções de carta com estruturas diferentes (não a mesma carta com frases trocadas). Recomende uma, com nota de 1 a 10.",
  "- Carta em blocos curtos, uma ideia por parágrafo. Saudação \"Olá, {{ .Subscriber.name }}. Tudo bem?\"; remetente \"Me chamo [Remetente], do Soluções Industriais.\"; assinatura \"[Remetente] | Soluções Industriais\". Sempre sem área: o \"Novos Negócios\" saiu.",
  "- Diga que o lead já cotou com a gente, com {{ .Subscriber.produto_cotado }} (o último produto que ele cotou).",
  ...IA_REGRAS_SUPERVISOR,
  "- Apresente a plataforma assim: plataforma B2B em que vocês descrevem o que precisam e recebem propostas de vários fornecedores, tudo em um só lugar. Nunca cite número de produtos ou de fornecedores.",
  k === "produto"
    ? "- Por produto: liste as outras opções do mesmo produto em 3 tópicos, e o tipo que o lead cotou sai da lista. No BillionMail, cada tópico é um atributo (op1, op2 e op3), preenchido conforme o tipo cotado."
    : "- Por segmento: liste por categorias, não por produtos soltos (produtos soltos fazem a plataforma parecer limitada). Abra a lista com \"a plataforma reúne fornecedores para toda a operação, por exemplo:\" e use tópicos como \"Conservação: câmaras frias, refrigeração e cortinas de PVC\". Pode haver uma categoria para o que a base mais cota fora da estratégia.",
  "- Fechamento leve, sem pedir dados: \"Se fizer sentido avaliar […], basta responder a este e-mail, que eu encaminho aos fornecedores certos, sem compromisso.\" Depois, \"Se preferirem, também podem falar com a gente pelo WhatsApp.\", com o link na palavra WhatsApp.",
  "- Assunto curto e abrangente, sem urgência e sem \"pergunta rápida\" (já caiu no spam).",
  "- Base: cotações dos últimos 12 meses. Ficam fora quem pediu para sair, quem quer vender para nós, pessoa física, fora do segmento, e-mail inválido ou domínio sem e-mail, e quem recebeu outro disparo nos últimos 30 dias.",
  "- WhatsApp só para a classe A (conta recorrente), uns 10 leads com celular; a classe A sem celular recebe e-mail personalizado. O resto vai pelo BillionMail.",
  "- Antes de disparar: teste no Mail-Tester, com nota 9 ou mais.",
];
/* Alvos do pedido: "Outro" (produto ou segmento que o painel ainda não tem) vem primeiro; depois os produtos
   e segmentos do painel, com ou sem estratégia cadastrada. */
function alvosReativacao(k) {
  const ps = [...state.pastas].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  if (k === "produto") return [{ outro: true, rot: "Outro produto (escreva qual no pedido)" },
    ...ps.map((p) => ({ p, rot: p.nome + (p.estrategia?.length ? "" : " (sem estratégia no painel)") }))];
  const multi = ps.filter((p) => p.necessidade?.length).length > 1;
  const alvos = ps.flatMap((p) => (p.necessidade || []).map((g) => ({ p, g, seg: g.geral ? "Qualquer segmento" : g.segmento,
    rot: `${g.geral ? `Qualquer segmento (quem cotou ${p.nome.toLowerCase()})` : g.segmento}${multi ? " · " + p.nome : ""}` })));
  const igual = (x, y) => String(x || "").trim().toLowerCase() === String(y || "").trim().toLowerCase();
  const soDisparo = [...new Set(state.disparos.filter((d) => visaoDe(d) === "necessidade" && d.segmento && !alvos.some((a) => igual(a.seg, d.segmento))).map((d) => d.segmento.trim()))]
    .map((seg) => ({ seg, rot: `${seg} (sem estratégia no painel)` }));
  return [{ outro: true, rot: "Outro segmento (escreva qual no pedido)" },
    ...[...alvos.filter((a) => !a.g.geral), ...soDisparo].sort((a, b) => a.rot.localeCompare(b.rot)), ...alvos.filter((a) => a.g.geral)];
}
function linhaDisparoReat(d) {
  const m = metricasDisparo(d).geral; const p = pastaDe(d);
  const seg = d.segmento && !String(d.nome || "").includes(d.segmento) ? d.segmento + " · " : "";
  const partes = [d.data ? fmtData(d.data) : "sem data", `${p ? p.nome + " · " : ""}${seg}${d.nome || ""}`];
  if (periodoBase(d)) partes.push(`base: cotações de ${periodoBase(d)}`);
  if (d.carta) partes.push(`carta: "${String(d.carta).trim()}"`);
  if (arvTrilha(d)) partes.push(`classificação: ${arvTrilha(d)}`); else if (d.gancho) partes.push(`gancho: ${d.gancho}`);
  if (d.remetente) partes.push(`remetente: ${d.remetente}`);
  const e = num(d.base_limpa_email); const w = num(d.retorno?.whatsapp?.total);
  if (e != null || w) partes.push(`${e ?? 0} por e-mail · ${w || 0} por WhatsApp`);
  partes.push(dataEnvio(d) ? `${m.enviados} enviados · ${m.respostas} resposta(s) · ${m.pedidos} orçamento(s)` : "programado, ainda não saiu");
  return "- " + partes.join(" · ");
}
function pedidoReativacao(k, a) {
  if (!a) return "Escolha o produto ou o segmento do disparo.";
  const v = VISOES[k]; const prod = k === "produto";
  const nomeAlvo = a.outro ? (prod ? "[qual produto]" : "[qual segmento]") : prod ? a.p.nome : a.seg;
  const semEst = a.outro || (prod ? !a.p.estrategia?.length : !a.g);
  const igual = (x, y) => String(x || "").trim().toLowerCase() === String(y || "").trim().toLowerCase();
  const porData = (x, y) => (x.data || "").localeCompare(y.data || "");
  const daVisao = state.disparos.filter((d) => visaoDe(d) === k).sort(porData);
  const doAlvo = a.outro ? [] : daVisao.filter((d) => (prod ? d.pasta === a.p.id : igual(d.segmento, a.seg)));
  const ult = (a.outro ? daVisao : doAlvo).filter((d) => d.carta_texto).pop();
  const lim = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  const recentes = state.disparos.filter((d) => (d.data || "") >= lim && !doAlvo.includes(d)).sort(porData);
  const cms = [...new Map(state.cm.filter((d) => (d.data_disparo || "") >= lim && d.data_disparo <= hojeLocal())
    .sort((x, y) => (x.data_disparo || "").localeCompare(y.data_disparo || ""))
    .map((d) => [String(d.empresa || "").trim().toLowerCase(), `${String(d.empresa || "").trim()} (${fmtData(d.data_disparo)})`])).values()];
  const rems = [...new Set([...state.disparos].sort((x, y) => porData(y, x)).map((d) => d.remetente).filter(Boolean))].slice(0, 3);
  const montar = prod
    ? ["Este produto ainda não tem estratégia no painel. Antes de puxar a base:",
      "1. No catálogo do Metabase, liste os produtos da família, com quantas cotações cada um teve nos últimos 12 meses. Separe o que é o produto do que só tem o nome parecido (no Pallets, porta-pallet, paleteira e capa ficaram de fora).",
      "2. Proponha o que oferecer no formato da Estratégia: para cada tipo que o lead pode ter cotado, as outras opções do mesmo produto (tipos, materiais, medidas, compra ou locação), sem o tipo cotado. Só o que a plataforma tem.",
      "3. Espere a minha aprovação antes de seguir. No resumo final, traga a estratégia aprovada, para ela entrar no painel."]
    : ["Este segmento ainda não tem estratégia no painel. Antes de puxar a base:",
      "1. Defina a expressão para achar o segmento pelo nome da empresa e mostre exemplos de empresas que entram e de nomes que entrariam por engano.",
      "2. Levante no Metabase o que o segmento mais cotou nos últimos 24 meses, comparado com a média da plataforma (quantas vezes acima), e proponha de 3 a 4 categorias para a carta.",
      "3. Espere a minha aprovação antes de seguir. No resumo final, traga a estratégia aprovada, para ela entrar no painel."];
  const montarGeral = prod
    ? ["Este produto ainda não tem estratégia no painel. Proponha, para cada tipo que o lead pode ter cotado, as outras opções do mesmo produto (tipos, materiais, medidas, compra ou locação), sem o tipo cotado, e espere a minha aprovação antes das cartas."]
    : ["Este segmento ainda não tem estratégia no painel. Proponha de 3 a 4 categorias do que esse tipo de empresa costuma comprar para a operação e espere a minha aprovação antes das cartas."];
  const oferta = semEst ? naIA(montar, montarGeral) : prod
    ? [`Se o lead cotou ${a.p.nome.toLowerCase()}, oferecer:`, ...a.p.estrategia.map((e) => `- ${e.linha}: ${maiuscula(e.oferta)}${e.dado ? ` (${e.dado})` : ""}`), ...(a.p.estrategia_nota ? [`Nota da análise: ${a.p.estrategia_nota}`] : [])]
    : [...(a.g.itens || []).map((e) => `- ${e.linha}${e.oferta && !igual(e.oferta, e.linha) ? ": " + e.oferta : ""}${e.dado ? ` (${e.dado})` : ""}`),
      ...(a.g.nota ? [`Nota da análise: ${a.g.nota}`] : []), ...(a.g.evitar ? [`Não oferecer: ${a.g.evitar}`] : []),
      "O número com \"x\" diz quantas vezes o segmento cota o item acima da média da plataforma; \"leads\" é quantos já cotaram."];
  const anteriores = a.outro
    ? [`DISPAROS ${v.nome.toUpperCase()} JÁ FEITOS (confira se este ${prod ? "produto" : "segmento"} já teve algum)`, ...(daVisao.length ? daVisao.map(linhaDisparoReat) : ["Nenhum ainda."])]
    : [`DISPAROS ANTERIORES ${prod ? "DESTE PRODUTO" : "DESTE SEGMENTO"}`, ...(doAlvo.length ? doAlvo.map(linhaDisparoReat) : ["Primeiro disparo."])];
  return [
    naIA(`Monte um disparo de Reativação ${v.nome.toLowerCase()} · ${nomeAlvo}, com o guia de Reativação da skill de cold mail do time (references/reativacao.md).`,
      `Escreva as cartas de um disparo de Reativação ${v.nome.toLowerCase()} · ${nomeAlvo}, seguindo as regras do time que estão neste pedido.`), "",
    ...naIA([], [IA_CONTEXTO_REAT, ""]),
    "DISPARO",
    `Visão: ${v.nome}. Base: ${v.base} Oferta: ${v.oferta}`,
    `${prod ? "Produto" : "Segmento"}: ${nomeAlvo}${!prod && a.g?.geral ? ` (quem cotou ${a.p.nome.toLowerCase()})` : ""}`,
    a.outro ? `Disparo: [1º, se este ${prod ? "produto" : "segmento"} nunca teve disparo]` : `Disparo: ${doAlvo.length + 1}º ${prod ? "deste produto" : "deste segmento"}`,
    "Período da base: [cotações de … até …; o padrão é os últimos 12 meses]",
    `Remetente: [confirmar${rems.length ? "; os últimos disparos saíram de " + rems.join(", ") : ""}]`,
    "Data do envio: [preencher]",
    "Quem envia o WhatsApp: [preencher]", "",
    semEst ? "O QUE OFERECER (ainda sem estratégia no painel)" : "O QUE OFERECER (Estratégia do painel)", ...oferta, "",
    ...anteriores,
    ...(ult?.carta_texto ? ["", a.outro ? `CARTA DO ÚLTIMO DISPARO ${v.nome.toUpperCase()} (varie a estrutura; onde ela for diferente das regras do time, valem as regras)` : "CARTA DO ÚLTIMO DISPARO (para variar a estrutura e não repetir frases; onde ela for diferente das regras do time, valem as regras)", String(ult.carta_texto).trim()] : []), "",
    "OUTROS DISPAROS DOS ÚLTIMOS 30 DIAS (tire da base quem já recebeu)",
    ...(recentes.length ? recentes.map(linhaDisparoReat) : ["- Nenhum outro disparo de Reativação."]),
    ...(cms.length ? [`- Cold mail: ${cms.join(" · ")}`] : []),
    naIA("As bases da Reativação ficam no painel (Abrir a base, em cada disparo); as do cold mail, na pasta de cada fornecedor. Peça esses arquivos antes de classificar a base.",
      "As bases desses disparos ficam no painel (Abrir a base) e nas pastas de cada fornecedor."), "",
    "REGRAS DO TIME PARA A REATIVAÇÃO", ...IA_REGRAS_REAT(k), "",
    "O QUE EU PRECISO",
    ...naIA([...(semEst ? ["0. A proposta do que oferecer, para eu aprovar antes da base."] : []),
      "1. A base do Metabase limpa e classificada (A, B, C e Fora), com um resumo curto de quantos ficaram e por quê.",
      "2. As três opções de carta e, com a escolhida, o HTML para o BillionMail e 2 ou 3 assuntos.",
      "3. Os arquivos: BillionMail, WhatsApp (classe A), base completa e removidos.",
      `4. A ficha para lançar no painel: Novo disparo (com o período da base${prod && semEst ? "; em Produto, escolha Outro produto e escreva o nome" : ""}) e, no WhatsApp, Subir a planilha.`],
    [...(semEst ? ["0. A proposta do que oferecer, para eu aprovar antes das cartas."] : []), "1. As três opções de carta, recomendando uma com nota.", "2. 2 ou 3 sugestões de assunto para a escolhida.", "3. A mensagem de WhatsApp para os leads da classe A, curta e em blocos."]),
  ].join("\n");
}
let pedidoAtual = null;
function abrirClaude(ref) {
  let titulo = "Pedir à IA"; let tipos = []; let inicial = null;
  if (ref.startsWith("forn:")) {
    const f = cmFornecedores().find((x) => x.k === ref.slice(5)); if (!f) return;
    const enviados = f.envios.filter(cmEnviado).sort((a, b) => (b.data_disparo || "").localeCompare(a.data_disparo || ""));
    titulo = `Pedir à IA · ${f.empresa}`;
    tipos = [{ k: "carta", rot: "Carta nova", ic: "ti-mail-plus", gerar: () => pedidoCarta(f) }];
    if (enviados.length) tipos.push({ k: "followup", rot: "Follow-up", ic: "ti-mail-forward", envios: enviados, gerar: (i = 0) => pedidoFollowup(f, enviados[i] || enviados[0]) });
    const pares = paresAB(enviados);
    if (pares.length) tipos.push({ k: "ab", rot: "Comparar A/B", ic: "ti-arrows-diff", rotSel: "Teste", opcoes: pares.map(([a, b]) => `Base A de ${a.data_disparo ? fmtData(a.data_disparo) : "sem data"} × Base B de ${b.data_disparo ? fmtData(b.data_disparo) : "sem data"}`), gerar: (i = 0) => pedidoAB(f, ...(pares[i] || pares[0])) });
    tipos.push({ k: "spam", rot: "Revisar risco de spam", ic: "ti-shield-check", gerar: () => pedidoSpam(f) });
  } else if (ref.startsWith("cz:")) {
    const d = state.cz.find((x) => x.id === ref.slice(3)); if (!d) return;
    titulo = `Pedir à IA · ${String(d.empresa || "").trim()}`;
    tipos = [{ k: "czmsg", rot: "Mensagem nova", ic: "ti-brand-whatsapp", gerar: () => pedidoCzMensagem(d) }, { k: "czanalise", rot: "Analisar a lista", ic: "ti-chart-dots", gerar: () => pedidoCzAnalise([d], "o resultado desta lista do ColdZap") }];
  } else if (ref === "cz-analise") {
    const mes = state.czMes; const lista = state.cz.filter((d) => !mes || (d.data || "").startsWith(mes)).sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")));
    titulo = "Pedir à IA · resultados do ColdZap";
    tipos = [{ k: "czanalise", rot: mes ? `Análise de ${nomeMes(mes)}` : "Análise de todas as listas", ic: "ti-chart-dots", gerar: () => pedidoCzAnalise(lista, `os resultados das listas do ColdZap${mes ? " de " + nomeMes(mes).toLowerCase() : ""}`) }];
  } else if (ref.startsWith("reat:")) {
    const k = ref.slice(5) === "necessidade" ? "necessidade" : "produto"; const alvos = alvosReativacao(k);
    titulo = `Pedir à IA · Reativação ${VISOES[k].nome.toLowerCase()}`;
    tipos = [{ k: "reat", rot: "Disparo novo", ic: "ti-send", rotSel: k === "produto" ? "Produto" : "Segmento", opcoes: alvos.map((a) => esc(a.rot)), gerar: (i = 0) => pedidoReativacao(k, alvos[i] || alvos[0]) }];
  } else if (ref === "ganchos") {
    titulo = "Pedir à IA · estudo das cartas";
    tipos = [{ k: "ganchos", rot: "Estudo das cartas", ic: "ti-hierarchy", gerar: pedidoGanchos }];
  } else if (ref === "cm-analise" || ref === "cm-comparar") {
    const mes = state.cmMes; const lista = state.cm.filter((d) => !mes || (d.data_disparo || "").startsWith(mes));
    titulo = "Pedir à IA · resultados do Cold mail";
    tipos = [{ k: "analise", rot: mes ? `Análise de ${nomeMes(mes)}` : "Análise de todos os meses", ic: "ti-chart-dots", gerar: () => pedidoAnalise(lista, mes) }];
    const env = state.cm.filter(cmEnviado).sort((a, b) => (b.data_disparo || "").localeCompare(a.data_disparo || ""));
    const forn = (d) => normChave(d.chave) || String(d.empresa || "").trim().toLowerCase();
    /* Começa pelos dois envios mais recentes que já têm números, de fornecedores diferentes. */
    const comNum = env.map((d, i) => (temMetrica(d) ? i : -1)).filter((i) => i >= 0);
    const p1 = comNum.length ? comNum[0] : 0; const p2 = comNum.find((i) => forn(env[i]) !== forn(env[p1])) ?? env.findIndex((d, i) => i !== p1);
    if (env.length > 1) tipos.push({ k: "comparar", rot: "Comparar envios", ic: "ti-arrows-diff", duplo: true, padrao1: p1, padrao2: p2, opcoes: env.map((d) => rotEnvio(d, true) + (temMetrica(d) ? "" : " · sem números")), gerar: (i = 0, j = 1) => pedidoComparar(env, i, j) });
    if (ref === "cm-comparar") inicial = "comparar";
  } else if (ref === "form") {
    const v = (k) => ($("c_" + k)?.value ?? "").trim();
    const chave = normChave(v("chave")); const base = chave ? cmFornecedores().find((x) => x.k === chave) : null;
    const f = { empresa: v("empresa"), chave: v("chave"), produto: v("produto"), solicitante: v("solicitante"), envios: base ? base.envios : [] };
    titulo = `Pedir à IA${f.empresa ? " · " + f.empresa : ""}`;
    tipos = [{ k: "carta", rot: "Carta", ic: "ti-mail-plus", gerar: () => pedidoCarta(f) }];
  }
  if (!tipos.length) return;
  pedidoAtual = { tipos, atual: tipos.some((x) => x.k === inicial) ? inicial : tipos[0].k, envio: 0, envio2: null };
  let dlg = $("claudeDlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "claudeDlg"; dlg.className = "dlg"; document.body.appendChild(dlg); }
  dlg.innerHTML = `<div class="dlg-box">
    <div class="dlg-cab"><b><i class="ti ti-sparkles" aria-hidden="true"></i>${esc(titulo)}</b><button type="button" class="linkbtn" data-claude-fechar="1" aria-label="Fechar"><i class="ti ti-x" aria-hidden="true"></i></button></div>
    <div class="dlg-ia" role="group" aria-label="Onde você vai usar o pedido"><span class="note">Vou usar no:</span><button type="button" class="btn secundario" data-ia-modo="claude">Claude</button><button type="button" class="btn secundario" data-ia-modo="geral">ChatGPT ou outra IA</button></div>
    <p class="note" id="claudeNota"></p>
    ${tipos.length > 1 ? `<div class="dlg-tipos" role="group" aria-label="O que pedir">${tipos.map((x) => `<button type="button" class="btn secundario" data-claude-tipo="${x.k}" aria-pressed="${x.k === pedidoAtual.atual}"><i class="ti ${x.ic}" aria-hidden="true"></i>${x.rot}</button>`).join("")}</div>` : ""}
    <div id="claudeEnvioBox"></div>
    <label class="campo" for="claudeTxt">Pedido<textarea id="claudeTxt" rows="16" spellcheck="false"></textarea></label>
    <div class="acoes"><button type="button" class="btn" data-claude-copiar="abrir" id="claudeAbrir"><i class="ti ti-external-link" aria-hidden="true"></i>Copiar e abrir o Claude</button><button type="button" class="btn secundario" data-claude-copiar="so"><i class="ti ti-copy" aria-hidden="true"></i>Só copiar</button><span class="status-line" id="claudeMsg" role="status"></span></div>
    <p class="note"><i class="ti ti-lock" aria-hidden="true"></i> Dados de leads (nome, e-mail e telefone) nunca entram no pedido.</p>
  </div>`;
  preencherClaude();
  dlg.showModal();
}
function preencherClaude() {
  const tp = pedidoAtual.tipos.find((x) => x.k === pedidoAtual.atual);
  const box = $("claudeEnvioBox");
  const ops = tp.opcoes || (tp.envios || []).map((d) => `${rotEnvio(d)}${d.assunto ? " · " + esc(String(d.assunto).trim()) : ""}`);
  const sel = (id, rot, atual) => `<label class="campo" for="${id}">${rot}<select id="${id}">${ops.map((x, i) => `<option value="${i}"${i === atual ? " selected" : ""}>${x}</option>`).join("")}</select></label>`;
  if (tp.duplo && pedidoAtual.envio2 == null) { pedidoAtual.envio = tp.padrao1; pedidoAtual.envio2 = tp.padrao2; }
  if (box) box.innerHTML = tp.duplo ? `<div class="dlg-sel">${sel("claudeEnvio", "Envio 1", pedidoAtual.envio)}${sel("claudeEnvio2", "Envio 2", pedidoAtual.envio2)}</div>` : ops.length > 1 ? sel("claudeEnvio", tp.rotSel || "Envio", pedidoAtual.envio) : "";
  $("claudeTxt").value = tp.gerar(pedidoAtual.envio, pedidoAtual.envio2);
  document.querySelectorAll("[data-claude-tipo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.claudeTipo === pedidoAtual.atual ? "true" : "false"));
  document.querySelectorAll("[data-ia-modo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.iaModo === iaModo ? "true" : "false"));
  const nota = $("claudeNota"); if (nota) nota.textContent = naIA("O painel monta o pedido com os dados que já estão aqui. Complete o que estiver entre colchetes, copie e cole no Claude (as skills do time fazem o resto).",
    "O pedido já leva as regras do time resumidas. Complete o que estiver entre colchetes e cole no ChatGPT (ou em outra IA). Para cartas, use o Projeto que tem o arquivo \"Regras do time · cold mail\".");
  const ab = $("claudeAbrir"); if (ab) ab.innerHTML = `<i class="ti ti-external-link" aria-hidden="true"></i>${naIA("Copiar e abrir o Claude", "Copiar e abrir o ChatGPT")}`;
  const m = $("claudeMsg"); if (m) m.textContent = "";
}
async function copiarClaude(abrir) {
  const txt = $("claudeTxt"); const m = $("claudeMsg");
  let ok = false;
  try { await navigator.clipboard.writeText(txt.value); ok = true; } catch (e) { txt.select(); try { ok = document.execCommand("copy"); } catch (e2) { ok = false; } }
  if (m) m.textContent = ok ? (abrir ? `Copiado. No ${naIA("Claude", "ChatGPT")}, cole com Ctrl+V.` : "Copiado.") : "Não consegui copiar: selecione o texto e copie com Ctrl+C.";
  if (ok && abrir) window.open(naIA("https://claude.ai/new", "https://chatgpt.com/"), "_blank", "noopener");
}
/* Base dividida no formulário do Cold mail, contada pelo painel para não divergir:
   e-mail = base limpa deste envio (mais a outra metade, no teste A/B); WhatsApp = leads da lista do ColdZap com o mesmo ID. */
/* Outros clientes do mesmo disparo, no formulário. O primeiro cliente fica nos campos de sempre. */
const conjLinha = (c = {}) => `<div class="conj-linha"><div class="campos">${[["empresa", "Fornecedor", "text"], ["chave", "ID do cliente", "text"], ["produto", "Produto", "text"], ["solicitante", "Solicitante", "text"], ["data_solicitacao", "Data da solicitação", "date"]]
  .map(([k, rot, tipo]) => `<label class="campo">${rot}<input type="${tipo}" data-cj="${k}" value="${esc(k === "chave" ? semZero(c[k]) : c[k] ?? "")}"${k === "chave" ? ' placeholder="ex.: 26-40549-1"' : ""} autocomplete="off"${state.podeEditar ? "" : " disabled"}></label>`).join("")}</div>
  ${state.podeEditar ? `<button type="button" class="btn secundario orc-tirar" data-conj-tirar="1"><i class="ti ti-trash" aria-hidden="true"></i>Tirar este cliente</button>` : ""}</div>`;
function conjForm(d) {
  const cs = clientesDe(d);
  return `<fieldset><legend>Disparo conjunto (opcional)</legend><p class="note" style="margin:0">Use quando o mesmo disparo atende a solicitação de mais de um cliente. O cliente de cima é o primeiro; acrescente os outros aqui. Os números contam uma vez só, e cada cliente tem o retorno e os orçamentos dele.</p>
    <div id="conjLinhas" class="orc-linhas">${cs.slice(1).map(conjLinha).join("")}</div>
    ${state.podeEditar ? `<button type="button" class="btn secundario" style="justify-self:start" data-conj-add="1"><i class="ti ti-user-plus" aria-hidden="true"></i>Adicionar outro cliente</button>` : ""}
    <label class="campo largo" for="c_conj_produto" id="conjProduto"${cs.length ? "" : " hidden"}>Produto do disparo (aparece nas listas)<input type="text" id="c_conj_produto" value="${esc(cs.length ? d.produto || "" : "")}" placeholder="ex.: Para-raio, SPDA e aterramento"${state.podeEditar ? "" : " disabled"}></label></fieldset>`;
}
/* Clientes do formulário: vazio quando o disparo é de um cliente só. Guarda o retorno e os orçamentos que cada um já tinha. */
function conjDoForm() {
  const v = (k) => ($("c_" + k)?.value ?? "").trim(); const antes = clientesDe(state.cm.find((x) => x.id === ($("cmForm")?.dataset.id || "")));
  const outros = [...document.querySelectorAll("#conjLinhas .conj-linha")].map((l) => Object.fromEntries([...l.querySelectorAll("[data-cj]")].map((i) => [i.dataset.cj, i.value.trim()]))).filter((c) => Object.values(c).some(Boolean));
  if (!outros.length) return [];
  return [{ empresa: v("empresa"), chave: v("chave"), produto: v("produto"), solicitante: v("solicitante"), data_solicitacao: v("data_solicitacao") }, ...outros]
    .map((c) => { const a = antes.find((x) => cmK(x) === cmK(c)) || {}; return { ...c, retorno_em: a.retorno_em || null, orcamentos: a.orcamentos ?? 0 }; });
}
const chaveDoForm = () => { const cs = conjDoForm(); return cs.length ? juntaChave(cs) : $("c_chave")?.value; };
function cmCanaisHtml(id, chave, limpaV, ab) {
  const limpa = num(limpaV); const k = normChave(chave || "");
  const outra = k && (ab === "A" || ab === "B") ? state.cm.filter((x) => x.id !== id && normChave(x.chave) === k && x.base_ab === (ab === "A" ? "B" : "A") && num(x.base_limpa) != null) : [];
  const nOutra = outra.reduce((a, x) => a + num(x.base_limpa), 0);
  let czs = k ? state.cz.filter((z) => normChave(z.chave) === k) : []; const g = czs.length > 1 && id ? cmFornecedores().find((x) => x.k === k) : null; const eu = g?.envios.find((x) => x.id === id);
  if (eu) czs = listasDoEnvio(g, eu); /* mais de uma lista no mesmo ID: só as deste envio */
  const cz = czs.length > 0; const zap = cz ? czSomar(czs.map(czMetricas)).total : null;
  const total = limpa == null && zap == null ? null : (limpa || 0) + nOutra + (zap || 0);
  return `<div class="canais-base" id="cmCanais" aria-live="polite">
    <div class="cm"><i class="ti ti-mail-forward" aria-hidden="true"></i><div><b>${limpa ?? "—"}</b><span>Base do Cold mail (e-mail)</span><small>${limpa == null ? "Preencha a base limpa" : "Base limpa deste envio"}${outra.length ? ` · metade ${ab === "A" ? "B" : "A"}: ${nOutra}` : ""}</small></div></div>
    <div class="cz"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i><div><b>${zap ?? "—"}</b><span>Base do ColdZap (WhatsApp)</span><small>${cz ? "Leads na lista do ColdZap" : k ? "Ainda sem lista no ColdZap" : "Preencha o ID do cliente"}</small></div></div>
    <div class="tot"><i class="ti ti-users-group" aria-hidden="true"></i><div><b>${total ?? "—"}</b><span>Base total separada</span><small>${outra.length ? "As duas metades do e-mail + o WhatsApp" : "E-mail + WhatsApp"}</small></div></div>
  </div>`;
}
/* Enquanto ninguém digita o Success, o "Enviados" acompanha a base limpa. */
function cmCanaisVivo(el) {
  const e = $("c_enviados"); const form = $("cmForm"); if (!form) return;
  if (el?.id === "c_enviados") { if (e) e.dataset.auto = e.value.trim() === "" ? "1" : ""; return; }
  if (el && e && e.dataset.auto === "1") e.value = $("c_base_limpa")?.value ?? "";
  const box = $("cmCanais"); if (box) box.outerHTML = cmCanaisHtml(form.dataset.id, chaveDoForm(), $("c_base_limpa")?.value, $("c_base_ab")?.value);
}
function telaCmForm(id, chavePre) {
  const novo = !id;
  const base = chavePre ? cmFornecedores().find((x) => x.k === chavePre) : null;
  const d = novo ? { base_ab: "Inteira", data_solicitacao: hojeLocal(), empresa: base?.empresa || "", chave: base?.chave || "", produto: base?.produto || "", solicitante: base?.solicitante || "", base_link: base?.envios.slice(-1)[0]?.base_link || "",
      ...(base?.clientes.length ? { clientes: base.clientes.map(({ empresa, chave, produto, solicitante, data_solicitacao }) => ({ empresa, chave, produto, solicitante, data_solicitacao })) } : {}) }
    : state.cm.find((x) => x.id === id);
  cab(novo ? (base ? `Novo envio · ${base.empresa}` : "Novo cold mail") : d ? `${clientesDe(d).length ? nomeConj(clientesDe(d)) : String(d.empresa || "Cold mail").trim()} · ${baseNome(d)}` : "Cold mail",
    novo ? "Lance o fornecedor, a base e a data. Os números do BillionMail entram depois do envio e podem ser corrigidos quando mudarem." : "Corrija aqui os números do BillionMail sempre que mudarem.");
  if (!d) return state.carregado.inst ? `<div class="empty">Este envio não existe mais. <button type="button" class="linkbtn" data-ir="coldmail">Voltar para o Cold mail</button></div>` : carregando();
  const bm = d.bm || {}; const dis = state.podeEditar ? "" : " disabled"; const p1 = clientesDe(d)[0] || d; /* no conjunto, os campos de cima são do primeiro cliente */
  const f = (k, rot, tipo, val, extra = "") => `<label class="campo" for="c_${k}">${rot}<input type="${tipo}" id="c_${k}" value="${esc(val ?? "")}"${extra}${dis}></label>`;
  const pctv = (v) => (v != null && v !== "" ? br(v) : "");
  const voltar = !novo ? `cmf:${esc(normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase())}` : base ? `cmf:${esc(base.k)}` : "coldmail";
  return `<form id="cmForm" class="form" data-id="${esc(id || "")}" data-voltar="${voltar}" novalidate>
    ${state.podeEditar ? `<div class="acoes"><button type="button" class="btn secundario" data-claude="form"><i class="ti ti-sparkles" aria-hidden="true"></i>Pedir a carta à IA</button><span class="note">Usa o fornecedor, o ID, o produto e o solicitante preenchidos abaixo.</span></div>` : ""}
    <fieldset><legend>Fornecedor e envio</legend><div class="campos">
      ${f("empresa", "Fornecedor", "text", String(p1.empresa || "").trim(), ' required autocomplete="off"')}
      ${f("chave", "ID do cliente", "text", String(p1.chave || "").replace(/\.0$/, ""), ' placeholder="ex.: 26-40549-1"')}
      ${f("produto", "Produto", "text", p1.produto)}
      ${f("solicitante", "Solicitante", "text", p1.solicitante)}
      ${f("data_solicitacao", "Data da solicitação", "date", p1.data_solicitacao)}
      ${f("data_disparo", "Data do disparo", "date", d.data_disparo)}
      <label class="campo" for="c_base_ab">Base utilizada<select id="c_base_ab"${dis}>${BASE_AB.map((v) => `<option value="${v}"${(d.base_ab || "Inteira") === v ? " selected" : ""}>${v === "Inteira" ? "Inteira" : "Metade " + v}</option>`).join("")}</select></label>
      ${f("remetente", "Remetente", "text", d.remetente)}
      ${f("assunto", "Assunto do e-mail", "text", d.assunto)}
      ${f("base_link", "Base de disparo (link)", "text", d.base_link)}
      ${f("tamanho_base", "Tamanho da base", "number", d.tamanho_base, ' min="0" step="1" inputmode="numeric"')}
      ${f("base_limpa", "Base limpa", "number", d.base_limpa, ' min="0" step="1" inputmode="numeric"')}
    </div></fieldset>
    ${conjForm(d)}
    <fieldset><legend>Carta</legend><p class="note" style="margin:0">Classifique a carta e cole o texto como foi para o BillionMail. O painel usa nas comparações, no Estudo das cartas e nos pedidos à IA. ${ARV_NOTA}</p><div class="campos">
      ${camposArvore("c_", d, dis)}
      <label class="campo largo" for="c_carta">Carta enviada<textarea id="c_carta" rows="8" placeholder="Cole aqui a carta, da saudação à assinatura"${dis}>${esc(d.carta || "")}</textarea></label>
      ${camposMotivo("c_", d, dis)}
    </div></fieldset>
    <fieldset><legend>BillionMail</legend><p class="note" style="margin:0">A base de cada canal vem sozinha, pelo ID do cliente. O "Enviados" já vem com a base do e-mail: troque só se o Success do BillionMail for outro número. Os percentuais, copie da tela de Analytics como aparecem (aceita vírgula).</p>
      ${cmCanaisHtml(id, d.chave, d.base_limpa, d.base_ab)}<div class="campos">
      ${f("enviados", "Enviados (Success)", "number", bm.enviados ?? d.base_limpa, ` min="0" step="1" inputmode="numeric"${bm.enviados == null ? ' data-auto="1"' : ""}`)}
      ${f("delivered_pct", "Delivered % (entregues)", "text", pctv(bm.delivered_pct), ' inputmode="decimal" placeholder="ex.: 98,5"')}
      ${f("opened_pct", "Opened % (lido)", "text", pctv(bm.opened_pct), ' inputmode="decimal"')}
      ${f("clicked_pct", "Clicked % (cliques)", "text", pctv(bm.clicked_pct), ' inputmode="decimal"')}
      ${f("bounced_pct", "Bounced %", "text", pctv(bm.bounced_pct), ' inputmode="decimal"')}
    </div></fieldset>
    <fieldset><legend>Retorno do e-mail</legend><p class="note" style="margin:0">Respostas e orçamentos que vieram pelo e-mail. O WhatsApp da mesma base é marcado lead a lead no ColdZap.</p><div class="campos">
      ${f("respostas", "Respostas", "number", d.respostas, ' min="0" step="1" inputmode="numeric"')}
      ${f("orcamentos", "Orçamentos", "number", d.orcamentos, ' min="0" step="1" inputmode="numeric"')}
      <label class="campo largo" for="c_obs">Observação<textarea id="c_obs" rows="3"${dis}>${esc(d.obs || "")}</textarea></label>
    </div>${orcBloco(id)}</fieldset>
    <div class="acoes">
      ${state.podeEditar ? `<button type="submit" class="btn" id="cmSalvar">${novo ? "Registrar envio" : "Salvar alterações"}</button>` : ""}
      <button type="button" class="btn secundario" data-ir="${voltar}">Voltar</button>
      ${!novo && state.podeEditar ? `<span id="cmApagarBox"><button type="button" class="btn secundario" data-cm-apagar="${esc(id)}">Excluir envio</button></span>` : ""}
      <span class="status-line" id="cmMsg" role="status"></span>
    </div>
  </form>`;
}
async function salvarCm(form) {
  if (!db || !state.podeEditar) return;
  const msg = $("cmMsg"); const aviso = (t, e) => { msg.textContent = t; msg.classList.toggle("err", !!e); };
  const v = (k) => ($("c_" + k)?.value ?? "").trim();
  const n = (k) => { const x = v(k); return x === "" || isNaN(+x) ? null : Math.max(0, Math.round(+x)); };
  const p = (k) => { const x = v(k).replace("%", "").replace(",", "."); return x === "" || isNaN(+x) ? null : Math.min(100, Math.max(0, Math.round(+x * 100) / 100)); };
  if (!v("empresa")) { aviso("Informe o fornecedor.", true); $("c_empresa").focus(); return; }
  { const fa = faltaArvore("c_", lerArvore("c_")); if (fa) { aviso(fa, true); return; } }
  const cs = conjDoForm(); const eraConj = clientesDe(state.cm.find((x) => x.id === form.dataset.id)).length > 0;
  if (cs.some((c) => !c.empresa || !c.chave)) return aviso("No disparo conjunto, cada cliente precisa do nome e do ID. É pelo ID que o disparo aparece na página dele.", true);
  if (new Set(cs.map(cmK)).size < cs.length) return aviso("Há dois clientes com o mesmo ID no disparo conjunto.", true);
  if (cs.length && !v("conj_produto")) { $("c_conj_produto").focus(); return aviso("Informe o produto do disparo conjunto.", true); }
  const agora = new Date().toISOString();
  const metricas = p("delivered_pct") != null || p("opened_pct") != null || p("clicked_pct") != null;
  const orcs = orcDoForm(); const tirar = (form.dataset.orcTirar || "").split(",").filter(Boolean);
  if (cs.length && eraConj && orcs.some((o) => !(o.clientes || []).length)) return aviso("Marque para quem foi cada orçamento (Foi para).", true);
  cs.forEach((c) => { c.orcamentos = orcs.filter((o) => (o.clientes || []).includes(cmK(c))).length; });
  const repet = cmRepetidos(orcs, form.dataset.id || "", tirar);
  if (repet.length && !confirmaRepetido(repet)) return aviso("Nada foi salvo. Confira o orçamento que pode estar repetido.", true);
  const nOrc =orcs.length ? Math.max(n("orcamentos") ?? 0, orcs.length) : n("orcamentos");
  const dados = {
    frente: "coldmail", empresa: v("empresa"), chave: v("chave"), produto: v("produto"), solicitante: v("solicitante"),
    data_solicitacao: v("data_solicitacao"), data_disparo: v("data_disparo"), base_ab: v("base_ab") || "Inteira",
    remetente: v("remetente"), assunto: v("assunto"), ...lerArvore("c_"), ...lerMotivo("c_"), carta: v("carta"), base_link: v("base_link"), tamanho_base: n("tamanho_base"), base_limpa: n("base_limpa"),
    bm: { enviados: ($("c_enviados")?.dataset.auto === "1" ? null : n("enviados")) ?? (metricas ? n("base_limpa") : null), delivered_pct: p("delivered_pct"), opened_pct: p("opened_pct"), clicked_pct: p("clicked_pct"), bounced_pct: p("bounced_pct") },
    respostas: n("respostas"), orcamentos: nOrc, obs: v("obs"), atualizado_em: agora,
    ...(cs.length ? { clientes: cs, empresa: nomeConj(cs), chave: juntaChave(cs), produto: v("conj_produto"), solicitante: [...new Set(cs.map((c) => c.solicitante).filter(Boolean))].join(" e ") } : eraConj ? { clientes: [] } : {}),
  };
  const btn = $("cmSalvar"); if (btn) btn.disabled = true;
  try {
    const envioId = form.dataset.id || "cm-" + Date.now().toString(36);
    if (form.dataset.id) await db.collection("institucional").doc(envioId).update(dados);
    else { await db.collection("institucional").doc(envioId).set({ ...dados, criado_em: agora }); form.dataset.id = envioId; }
    const k = normChave(dados.chave) || "sem-id:" + dados.empresa.toLowerCase();
    const i = state.cm.findIndex((x) => x.id === envioId);
    if (i >= 0) Object.assign(state.cm[i], dados);
    if (orcs.length || tirar.length) {
      try {
        const lote = db.batch(); const salvos = [];
        orcs.forEach((o, j) => {
          const oid = o._id || `orc-${Date.now().toString(36)}-${j}`; const x = { frente: "coldmail", envio: envioId, chave: dados.chave, fornecedor: dados.empresa, atualizado_em: agora };
          ORC_CAMPOS.forEach(([c]) => (x[c] = o[c])); if (o.clientes) x.clientes = o.clientes; if (!o._id) x.criado_em = agora;
          lote.set(db.collection("orcamentos").doc(oid), x, { merge: true }); salvos.push({ _id: oid, ...x });
        });
        tirar.forEach((oid) => lote.delete(db.collection("orcamentos").doc(oid)));
        await lote.commit();
        state.orcs = [...state.orcs.filter((o) => !tirar.includes(o._id) && !salvos.some((s) => s._id === o._id)), ...salvos];
      } catch (e) {
        if (btn) btn.disabled = false;
        return aviso(semPermissao(e) ? "O envio foi salvo, mas o detalhe dos orçamentos não: o banco ainda não libera esse registro." : "O envio foi salvo, mas o detalhe dos orçamentos não. Tente salvar de novo.", true);
      }
    }
    ir({ tipo: "cmf", id: k }, true);
  } catch (e) {
    if (btn) btn.disabled = false;
    aviso(semPermissao(e) ? "Você tem acesso só de leitura a este painel." : "Não foi possível salvar. Tente de novo em alguns segundos.", true);
  }
}
async function apagarCm(id, btn) {
  btn.disabled = true;
  const d = state.cm.find((x) => x.id === id); const k = d ? normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase() : "";
  try { await db.collection("institucional").doc(id).delete(); state.cm = state.cm.filter((x) => x.id !== id); ir(state.cm.some((x) => (normChave(x.chave) || "sem-id:" + String(x.empresa || "").trim().toLowerCase()) === k) ? { tipo: "cmf", id: k } : { tipo: "coldmail" }); }
  catch (e) { btn.disabled = false; const m = $("cmMsg"); if (m) { m.textContent = "Não foi possível excluir agora."; m.classList.add("err"); } }
}

/* ---------- render ---------- */
function render() {
  abas(); crumbs();
  const r = state.rota;
  $("view").innerHTML =
    r.tipo === "pasta" ? telaPasta(r.id) : r.tipo === "disparo" ? telaDisparo(r.id)
    : r.tipo === "fid-novo" ? telaFidForm(null, r.id) : r.tipo === "fid-editar" ? telaFidForm(r.id)
    : r.tipo === "institucional" ? telaInstitucional() : r.tipo === "inst" ? telaInstForm(r.id) : r.tipo === "inst-novo" ? telaInstForm(null)
    : r.tipo === "coldmail" ? telaColdmail() : r.tipo === "fornecedor" ? telaFornecedor() : r.tipo === "ganchos" ? telaGanchos() : r.tipo === "orcamentos" ? telaOrcamentos() :r.tipo === "cmf" ? telaCmFornecedor(r.id) : r.tipo === "cm" ? telaCmForm(r.id) : r.tipo === "cm-novo" ? telaCmForm(null, r.id)
    : r.tipo === "coldzap" ? telaColdzap() : r.tipo === "czd" ? telaCzDisparo(r.id) : r.tipo === "cz-nova" ? telaCzForm(null, r.id) : r.tipo === "cz-editar" ? telaCzForm(r.id) : r.tipo === "fidzap" ? telaCzForm(czDoFid(r.id)?.id || null, null, r.id)
    : r.tipo === "estrategia" ? telaEstrategia() : r.tipo === "visao" ? telaVisao(r.id)
    : r.tipo === "inicio" ? telaInicio() : telaGeral();
}

/* ---------- as quatro frentes ---------- */
const FRENTES_INFO = {
  fidelizacao: { cls: "fid", ico: "ti-refresh", nome: "Reativação", sub: "Por produto e por segmento", destino: "inicio",
    para_quem: "Quem já cotou na plataforma. Por produto: quem cotou aquele produto. Por segmento: empresas de um segmento.",
    canal: "E-mail pelo BillionMail para a base e WhatsApp para os leads de maior potencial.",
    mensagem: "Por produto: as outras opções do que o lead cotou. Por segmento: produtos que o segmento costuma usar. Carta do Soluções por grupo, sem citar fornecedor.",
    quem_envia: "Growth",
    medida: "Respostas, interessados e orçamentos gerados, por canal e por visão." },
  institucional: { cls: "inst", ico: "ti-building", nome: "Institucional", sub: "Cartas por segmento", destino: "institucional",
    para_quem: "Uma base escolhida por segmento de mercado.",
    canal: "E-mail pelo BillionMail, com a base inteira ou dividida em metades A e B.",
    mensagem: "Carta institucional do Soluções, sem fornecedor específico.",
    quem_envia: "Growth, a pedido de um solicitante",
    medida: "% lido, cliques, respostas e orçamentos. Conversão = orçamentos ÷ respostas." },
  coldmail: { cls: "cm", ico: "ti-mail-forward", nome: "Cold mail", sub: "Carta por fornecedor", destino: "coldmail",
    para_quem: "Leads que já cotaram na plataforma, com a base inteira ou dividida em metades A e B.",
    canal: "E-mail pelo BillionMail. A base é dividida: 20 a 30 leads vão pelo WhatsApp (ColdZap) e o restante pelo e-mail.",
    mensagem: "Carta personalizada que cita o fornecedor e o produto dele.",
    quem_envia: "Growth, a pedido de um solicitante",
    medida: "Entregues, % lido, cliques, respostas e orçamentos do e-mail." },
  coldzap: { cls: "cz", ico: "ti-brand-whatsapp", nome: "ColdZap", sub: "WhatsApp do cold mail", destino: "coldzap",
    para_quem: "20 a 30 leads separados da base de cada cold mail por fornecedor. O restante da base recebe o e-mail (Cold mail).",
    canal: "WhatsApp, enviado à mão, lead a lead.",
    mensagem: "Mensagem personalizada sobre o produto do fornecedor.",
    quem_envia: "Maryanna",
    medida: "Enviados, números que não existem, respostas e orçamentos de cada lista." },
};
const PASSOS_PADRAO = [
  { icone: "ti-target", titulo: "Visão e oferta", texto: "Escolher a visão: por produto (outras opções do que o lead cotou) ou por segmento (o que o segmento costuma usar)." },
  { icone: "ti-database", titulo: "Base", texto: "Puxar quem cotou no período, um registro por lead, sem repetir quem já recebeu." },
  { icone: "ti-filter", titulo: "Limpeza e avaliação", texto: "Ler cada lead, tirar quem não deve receber e classificar o restante." },
  { icone: "ti-message-2", titulo: "Mensagens", texto: "E-mail com uma carta por grupo; WhatsApp personalizado para os leads de maior potencial." },
  { icone: "ti-send", titulo: "Disparo e respostas", texto: "Enviar e marcar cada resposta neste painel." },
  { icone: "ti-chart-line", titulo: "Resultado", texto: "Contar respostas, interessados e orçamentos gerados, por canal e por visão." },
];
const GLOSSARIO = [
  ["ti-send", "Enviados", "No e-mail, conta quando o disparo tem data de envio. No WhatsApp, conta lead a lead, quando o envio é marcado."],
  ["ti-mail-check", "Entregues, abertos e cliques", "Números da tela de Analytics do BillionMail. % lido = abertos ÷ entregues."],
  ["ti-message-circle", "Respostas", "Leads que responderam, marcados no painel: interessado, sem interesse ou pediu para sair."],
  ["ti-thumb-up", "Interessados", "Responderam com interesse em cotar."],
  ["ti-file-invoice", "Orçamentos gerados", "Respostas que viraram orçamento cadastrado para os fornecedores."],
  ["ti-percentage", "Conversão", "Orçamentos ÷ respostas."],
  ["ti-phone-off", "Número não existe", "No ColdZap, celular que não tem WhatsApp."],
  ["ti-database", "Tamanho da base e base limpa", "Tamanho da base: leads encontrados antes da limpeza. Base limpa: os que ficaram e receberam o e-mail."],
  ["ti-arrows-split", "Base dividida", "No cold mail, a base do fornecedor vai em parte pelo e-mail (base limpa) e em parte pelo WhatsApp (lista do ColdZap). O painel soma as duas pelo ID do cliente."],
  ["ti-alert-triangle", "Bounce", "E-mails que voltaram. Abaixo de 2% é saudável; de 2% a 5%, atenção; acima de 5%, a base está suja."],
  ["ti-hierarchy", "Árvore da carta", "A classificação de cada envio no Estudo das cartas, em 3 níveis: a base (Metabase ou Enriquecida), a abordagem (Direta ou Indireta) e o tema da carta. Os envios antigos guardam também o gancho, que era a classificação anterior."],
];
/* Guia do painel, na Estratégia: para quem está chegando, o que cada parte faz e como usar. Tópicos curtos; cada item abre com um clique. */
const GUIA_PAINEL = [
  ["Rotina dos disparos", [
    { ic: "ti-layout-dashboard", titulo: "Visão geral e pendências", serve: "O resumo das quatro frentes e o que falta fazer.", ir: "geral", rotIr: "Abrir a Visão geral", passos: [
      "Escolha o <b>Período</b> para ver um mês e comparar com o anterior.",
      "O <b>Resumo do mês</b> conta em poucas linhas de onde vieram os orçamentos, qual canal e qual e-mail responderam mais e o que precisa de atenção.",
      "<b>Pendências</b> mostra o que está atrasado: números do BillionMail para lançar, leads sem envio marcado, bounce alto.",
      "<b>Salvar em PDF</b> leva os números para uma reunião (quem tem permissão também baixa em Excel)."] },
    { ic: "ti-mail-forward", titulo: "Registrar um cold mail", serve: "Cada envio por fornecedor, do pedido ao resultado.", ir: "coldmail", rotIr: "Abrir o Cold mail", passos: [
      "<b>Novo cold mail</b>: fornecedor, ID do cliente, produto, data do disparo e a base (inteira ou metades A e B).",
      "Classifique a carta (<b>Base</b>, <b>Abordagem</b> e <b>Tema</b>) e cole a <b>Carta enviada</b>: é o que alimenta o Estudo das cartas e as comparações.",
      "Depois do envio, abra o fornecedor, clique em <b>Editar</b> e lance os números da tela de Analytics do BillionMail.",
      "Para uma nova campanha do mesmo fornecedor, use <b>Novo envio deste fornecedor</b>."] },
    { ic: "ti-arrows-split", titulo: "Base dividida: e-mail e WhatsApp", serve: "A base do fornecedor se divide entre Cold mail e ColdZap, e o painel conta as duas partes.", passos: [
      "A ligação é pelo <b>ID do cliente</b>: use o mesmo ID no envio do Cold mail e na lista do ColdZap.",
      "No envio, a parte BillionMail mostra a base do e-mail (base limpa), a do ColdZap e o total.",
      "O <b>Enviados (Success)</b> já vem com a base do e-mail. Troque só se o BillionMail mostrar outro número.",
      "Se o WhatsApp aparecer com “—”, confira se o ID está igual nos dois lados."] },
    { ic: "ti-brand-whatsapp", titulo: "Montar a lista do ColdZap", serve: "A parte da base que vai pelo WhatsApp, acompanhada lead a lead.", ir: "coldzap", rotIr: "Abrir o ColdZap", passos: [
      "<b>Nova lista</b>: puxe o fornecedor do Cold mail e suba a planilha (Excel ou CSV) com os leads.",
      "Confira a classificação da mensagem (base, abordagem e tema): ela vem do e-mail do mesmo fornecedor.",
      "O painel monta um lead por linha, com o link da conversa e a mensagem.",
      "Marque o envio (enviado ou número não existe), a resposta e se virou orçamento.",
      "Para acrescentar leads depois, use <b>Editar lista ou acrescentar leads</b>: quem já está na lista não repete."] },
    { ic: "ti-file-invoice", titulo: "Orçamentos", serve: "Registrar o orçamento gerado e ver todos juntos, do e-mail e do WhatsApp.", ir: "orcamentos", rotIr: "Abrir os Orçamentos", soOperador: true, passos: [
      "No envio do fornecedor, <b>Registrar orçamento</b>: um por lead. Dica: cole a linha da planilha no campo Data e o painel preenche o resto.",
      "No disparo da Reativação, o bloco <b>Orçamentos do e-mail</b> faz o mesmo para os orçamentos que vieram do e-mail.",
      "O <b>Canal</b> do orçamento fica em E-mail. Use WhatsApp só quando o pedido veio pelo WhatsApp e o fornecedor não tem lista no ColdZap. Com lista, marque o orçamento no lead e, se ele gerou mais de um, mude a <b>Qtd.</b> O número do orçamento é opcional (mais de um: separe por espaço).",
      "Ao salvar, o painel avisa se o mesmo ID ou o mesmo comprador já tem orçamento em outro envio ou lista. Se for outro pedido, confirme; se for o mesmo, cancele.",
      "Em <b>Painel › Orçamentos</b>, todos aparecem juntos, do e-mail e do WhatsApp, com filtro por mês e canal e busca por fornecedor ou comprador.",
      "O detalhe do orçamento só aparece para quem opera, porque tem os contatos do comprador."] },
    { ic: "ti-refresh", titulo: "Reativação e Institucional", serve: "Disparos para quem já cotou (por produto ou por segmento) e disparos por segmento.", ir: "inicio", rotIr: "Abrir a Reativação", passos: [
      "Para montar um disparo novo: na visão (<b>Por produto</b> ou <b>Por segmento</b>), clique em <b>Pedir à IA o disparo</b>, escolha o produto ou o segmento e cole o pedido no Claude. O pedido leva a estratégia, os disparos anteriores e as regras do time.",
      "Reativação: abra a visão (<b>Por produto</b> ou <b>Por segmento</b>) e o disparo. Na lista do WhatsApp, <b>Abrir conversa</b> abre o WhatsApp com a mensagem pronta; marque o envio e a resposta lead a lead. Os leads do e-mail estão na base, no botão de baixar.",
      "Nos disparos lançados no painel, o WhatsApp entra pela planilha: no <b>Novo disparo</b>, deixe <b>Subir a planilha</b> marcado e clique em <b>Registrar e subir a planilha</b> (num disparo já salvo, use <b>Subir a lista do WhatsApp</b>). A lista fica lead a lead, igual à do ColdZap, e os números do WhatsApp do disparo passam a vir dela.",
      "Na ficha do disparo, <b>Base de disparo · Abrir a base</b> mostra a base usada: o link colado no formulário ou, quando a base foi montada no painel, o Excel com os critérios e o destino de cada lead.",
      "No <b>Novo disparo</b>, informe o período da base (cotações de … até …). O formulário mostra as bases já usadas no mesmo produto ou segmento e avisa quando o período se cruza, para não mandar de novo para os mesmos leads.",
      "No <b>Funil do e-mail</b> do disparo, digite o total de respostas e de orçamentos do e-mail; logo abaixo, registre cada orçamento gerado.",
      "Institucional: <b>Novo disparo institucional</b> com o segmento, a base e os números do BillionMail.",
      "Nos dois, classifique a carta (base, abordagem e tema) e cole o texto: eles também entram no Estudo das cartas."] },
  ]],
  ["Leitura e melhoria", [
    { ic: "ti-hierarchy", titulo: "Estudo das cartas", serve: "Qual base, qual abordagem e qual tema de carta trazem mais resposta, em cada frente.", ir: "ganchos", rotIr: "Abrir o Estudo das cartas", passos: [
      "No menu <b>Painel › Estudo das cartas</b>, escolha a frente (Cold mail, ColdZap, Reativação ou Institucional), o canal e o período.",
      "A árvore abre nível por nível: <b>Base › Abordagem › Tema</b>. Cada ramo mostra a taxa de resposta, os envios, as respostas e os orçamentos; a barra compara com o ramo que mais respondeu.",
      "<b>Por tema</b> junta os envios de cada tema na frente e mostra a taxa da abordagem Direta e da Indireta lado a lado.",
      "<b>Envios sem classificação</b> lista o que falta classificar para entrar no estudo.",
      "Com pouco volume, o painel avisa: trate como pista, não como conclusão."] },
    { ic: "ti-arrows-diff", titulo: "Comparar cartas e testes A/B", serve: "Entender por que uma carta foi melhor que a outra.", passos: [
      "Teste A/B (mesmo fornecedor, base em metades A e B): no fornecedor, <b>Pedir à IA › Comparar A/B</b>.",
      "Entre fornecedores: na tela do Cold mail, <b>Comparar envios</b> e escolha os dois.",
      "A comparação vale pela taxa de resposta; abertura e cliques ajudam a explicar. Assunto, classificação e carta de cada um vão junto."] },
    { ic: "ti-alert-triangle", titulo: "Saúde do envio", serve: "O teste antes de disparar e o aviso quando a base ou a carta estão com problema.", passos: [
      "Antes de disparar, envie a carta pelo BillionMail para o endereço do <b>Mail-Tester</b> (mail-tester.com). Com nota 9 ou mais, pode disparar; abaixo de 9, corrija antes. Anote a nota na observação do disparo.",
      "Bounce abaixo de 2% é saudável; de 2% a 5%, atenção; acima de 5%, limpe a base antes do próximo disparo.",
      "Leitura abaixo de 20% costuma indicar caixa de spam ou assunto fraco.",
      "O aviso aparece no envio do fornecedor, e o bounce alto entra nas Pendências."] },
    { ic: "ti-target-arrow", titulo: "Meta do mês", serve: "Os orçamentos do mês contra um alvo.", ir: "geral", rotIr: "Abrir a Visão geral", passos: [
      "Na Visão geral, clique em <b>Definir a meta de orçamentos</b> e digite o número.",
      "A barra soma os orçamentos das quatro frentes, contados no mês do disparo.",
      "Para mudar o número, use <b>Alterar meta</b>."] },
  ]],
  ["IA e acesso", [
    { ic: "ti-sparkles", titulo: "Pedir à IA", serve: "O painel monta o pedido com os dados que já tem; você só cola na IA. Sem custo e sem login novo.", passos: [
      "Clique em <b>Pedir à IA</b> ou <b>Analisar com IA</b> e escolha o tipo: carta nova, follow-up, comparar A/B, revisar risco de spam, análise, estudo das cartas ou mensagem de WhatsApp.",
      "Em <b>Vou usar no</b>, escolha Claude ou ChatGPT (ou outra IA): o pedido se ajusta.",
      "Complete o que estiver entre [colchetes], clique em <b>Copiar e abrir</b> e cole com Ctrl+V.",
      "No ChatGPT, para cartas, use o Projeto que tem o arquivo “Regras do time · cold mail”.",
      "O pedido nunca leva nome, e-mail nem telefone de lead."] },
    { ic: "ti-lock", titulo: "Acesso", serve: "Quem opera edita; quem consulta vê tudo sem mudar nada.", passos: [
      "A entrada é pelo e-mail da empresa: <b>Receber link de acesso</b> e abra o link que chegar.",
      "O link é pessoal: não encaminhe.",
      "Os botões de criar, editar e marcar aparecem só para quem opera os disparos."] },
  ]],
];
const guiaHtml = () => `<div class="guia">${GUIA_PAINEL.map(([grupo, itens]) => `<div class="guia-grupo"><h3 class="sub-oferta">${grupo}</h3><div class="guia-itens">${itens.map((g) => `<details class="guia-item">
  <summary><span class="pi" aria-hidden="true"><i class="ti ${g.ic}"></i></span><span class="guia-tit"><b>${g.titulo}</b><small>${g.serve}</small></span><i class="ti ti-chevron-down seta" aria-hidden="true"></i></summary>
  <div class="guia-corpo"><ol>${g.passos.map((p) => `<li>${p}</li>`).join("")}</ol>${g.ir && (state.podeEditar || !g.soOperador) ? `<button type="button" class="abrir" data-ir="${g.ir}">${g.rotIr} <i class="ti ti-arrow-right" aria-hidden="true"></i></button>` : ""}</div></details>`).join("")}</div></div>`).join("")}</div>`;
/* Totais das quatro frentes. Com um mês ("2026-11"), entram só os disparos que saíram naquele mês:
   as respostas e os orçamentos contam no mês em que o disparo saiu, não no dia em que a resposta chegou. */
/* Tamanho da base do disparo da Reativação: leads encontrados antes da limpeza (tamanho_base; nos antigos, leads_base).
   Sem esse número, conta os leads do disparo (e-mail e WhatsApp). */
const tamFid = (d) => num(d.tamanho_base) ?? num(d.leads_base) ?? metricasDisparo(d).geral.total;
function totaisFrentes(mes = "") {
  const noMes = (dt) => !mes || String(dt || "").startsWith(mes);
  const ds = state.disparos.filter((d) => !mes || dataEnvio(d).startsWith(mes));
  const is = state.inst.filter((d) => noMes(d.data_disparo)); const cs = state.cm.filter((d) => noMes(d.data_disparo)); const zs = state.cz.filter((d) => noMes(d.data));
  const f = somar(ds.map((d) => metricasDisparo(d).geral)); const i = instSomar(is);
  const z = czSomar(zs.map(czMetricas)); const c = cmTotais(cs);
  const base = { f: ds.reduce((a, d) => a + (tamFid(d) || 0), 0), i: i.base, c: cs.reduce((a, d) => a + (num(d.tamanho_base) || 0), 0) };
  base.total = base.f + base.i + base.c;
  base.limpa = ds.reduce((a, d) => a + (num(d.base_limpa_email) ?? metricasDisparo(d).email.total ?? 0), 0) + i.limpa + cs.reduce((a, d) => a + (num(d.base_limpa) || 0), 0);
  return { f, i, c, z, ds, is, cs, zs, base, enviados: f.enviados + i.env + c.env + z.enviados, respostas: f.respostas + i.respostas + c.respostas + z.respostas, orcamentos: f.pedidos + i.orcamentos + c.orcamentos + z.orcamentos };
}
/* Barra de envio das frentes de e-mail (Cold mail e Institucional). O e-mail sai de uma vez: "Enviados" vem do BillionMail e
   "Aguardando envio" é a base limpa dos disparos programados. Disparo que já saiu sem os números lançados aparece à parte. */
function progressoEmail(lista, enviados) {
  const limpa = (l) => l.reduce((a, d) => a + (num(d.base_limpa) || 0), 0);
  const fila = limpa(lista.filter((d) => !cmEnviado(d))); const semNum = limpa(lista.filter((d) => cmEnviado(d) && !temMetrica(d)));
  const total = enviados + fila + semNum; if (!total) return "";
  return progresso([["Enviados", enviados, "seg-ok"], ...(semNum ? [["Falta lançar os números", semNum, "seg-aviso"]] : []), ["Aguardando envio", fila, "seg-neutro"]], total);
}
/* Meses que têm algum disparo, do mais recente para o mais antigo. */
function mesesGeral() {
  const set = new Set(); const add = (dt) => { if (dt) set.add(String(dt).slice(0, 7)); };
  state.disparos.forEach((d) => add(dataEnvio(d))); state.inst.forEach((d) => add(d.data_disparo)); state.cm.forEach((d) => add(d.data_disparo)); state.cz.forEach((d) => add(d.data));
  return [...set].sort().reverse();
}
const mesAnterior = (m) => { const [y, mm] = m.split("-").map(Number); const d = new Date(y, mm - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
/* Comparação com o mês anterior: diferença em número, com seta. */
const compara = (v, ant, nomeAnt) => { const d = v - ant;
  return `<span class="delta"><i class="ti ${d > 0 ? "ti-trending-up" : d < 0 ? "ti-trending-down" : "ti-equal"}" aria-hidden="true"></i>${d > 0 ? "+" + d : d < 0 ? d : "igual"} vs ${nomeAnt}</span>`; };
/* As quatro frentes em uma linha cada: para quem, canal e o que medimos. */
const RESUMO_FRENTES = [
  ["fidelizacao", "Leads que já cotaram na plataforma", "E-mail e WhatsApp", "Respostas, interessados e orçamentos"],
  ["institucional", "Uma base escolhida por segmento", "E-mail", "% lido, respostas e orçamentos"],
  ["coldmail", "Leads que já cotaram na plataforma", "E-mail que cita o fornecedor", "% lido, respostas e orçamentos"],
  ["coldzap", "20 a 30 leads de cada cold mail", "WhatsApp, enviado à mão", "Enviados, respostas e orçamentos"],
];
/* O que falta enviar, lançar ou conferir, calculado a partir dos dados. Alertas (números que não fecham) vêm primeiro. */
function pendencias() {
  const p = [];
  state.disparos.filter((d) => !d.manual && !d.enviado_em).forEach((d) => { const pa = pastaDe(d);
    p.push({ ic: "ti-hourglass", t: `${pa ? pa.nome + " · " : ""}${d.nome}: aguardando envio`, s: `${metricasDisparo(d).geral.total} leads preparados em ${fmtData(d.data)}`, ir: `disparo:${d.id}` }); });
  state.disparos.filter((d) => (d.manual ? !!dataEnvio(d) && !!num(d.base_limpa_email) : d.enviado_em) && !(d.bm && +d.bm.enviados)).forEach((d) =>
    p.push({ ic: "ti-mail", t: `${d.nome}: lançar os números do BillionMail`, s: "Enviados, entregues, abertos, cliques e bounce", ir: `disparo:${d.id}` }));
  [...state.cz, ...state.czFid].forEach((d) => { const m = czMetricas(d);
    const sz = czSituacao(d, m);
    if (sz.k === "atrasado") p.push({ ic: "ti-brand-whatsapp", alerta: true, t: `${d.empresa}: WhatsApp atrasado, ${m.pendentes} lead(s) sem envio`, s: `Disparo marcado para ${fmtData(d.data)}`, ir: czIr(d) });
    if (sz.k === "hoje") p.push({ ic: "ti-brand-whatsapp", t: `${d.empresa}: disparo de WhatsApp hoje, ${m.pendentes} lead(s) sem envio`, s: "Marque o envio conforme mandar", ir: czIr(d) });
    if (m.orcamentos > m.respostas) p.push({ ic: "ti-alert-triangle", alerta: true, t: `${d.empresa}: ${m.orcamentos} orçamento(s) com ${m.respostas} resposta(s) marcada(s)`, s: "Marque a resposta dos leads que viraram orçamento", ir: czIr(d) });
  });
  if (state.czOk) {
    const semEnvio = {}; state.czLeads.forEach((l) => { if (l.status && l.status !== "aguardando" && l.envio !== "enviado") semEnvio[l.disparo] = (semEnvio[l.disparo] || 0) + 1; });
    Object.entries(semEnvio).forEach(([id, n]) => { const d = czListaPorId(id);
      if (d) p.push({ ic: "ti-alert-triangle", alerta: true, t: `${d.empresa}: ${n} resposta(s) em lead sem envio marcado`, s: "Marque o envio para a resposta contar no resultado", ir: czIr(d) }); });
  }
  state.cm.filter((d) => cmSituacao(d).k === "sem_metricas").forEach((d) => p.push({ ic: "ti-mail-forward", t: `${String(d.empresa || "").trim()} (${baseNome(d).toLowerCase()}): lançar os números do BillionMail`, s: `Cold mail enviado em ${fmtData(d.data_disparo)}`, ir: `cmf:${normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase()}` }));
  const hj = hojeLocal();
  state.cm.filter((d) => cmEnviado(d) && bounceAlto(d) && hj < diasUteis(d.data_disparo, 12)).forEach((d) => p.push({ ic: "ti-alert-triangle", alerta: true, t: `${String(d.empresa || "").trim()} (${baseNome(d).toLowerCase()}): bounce de ${br(num(d.bm.bounced_pct))}%`, s: "Base suja: limpe a base antes do próximo disparo", ir: `cmf:${cmK(d)}` }));
  state.inst.filter((d) => d.data_disparo && !(d.bm && +d.bm.enviados)).forEach((d) =>
    p.push({ ic: "ti-building", t: `${d.segmento || "Institucional"}: lançar os números do BillionMail`, s: `Disparo de ${fmtData(d.data_disparo)}`, ir: `inst:${d.id}` }));
  return p.sort((a, b) => (b.alerta ? 1 : 0) - (a.alerta ? 1 : 0));
}
/* Linha do tempo: o que foi preparado e enviado, do mais recente para o mais antigo. */
function atividades() {
  const ev = [];
  state.disparos.forEach((d) => { const pa = pastaDe(d)?.nome || "Reativação";
    if (d.manual) { if (d.data) ev.push({ data: d.data, cls: "fid", t: `${pa} · ${d.nome} ${d.data > hojeLocal() ? "programado" : "enviado"}`, s: `Reativação · ${VISOES[visaoDe(d)].nome.toLowerCase()}${d.segmento ? " · " + d.segmento : ""}`, ir: `disparo:${d.id}` }); return; }
    if (d.enviado_em) ev.push({ data: d.enviado_em, cls: "fid", t: `${pa} · ${d.nome} enviado`, s: `Reativação · ${metricasDisparo(d).geral.total} leads`, ir: `disparo:${d.id}` });
    if (d.data) ev.push({ data: d.data, cls: "fid", t: `${pa} · ${d.nome} preparado`, s: `Reativação · ${metricasDisparo(d).geral.total} leads`, ir: `disparo:${d.id}` }); });
  state.cz.forEach((d) => { const m = czMetricas(d); const k = czSituacao(d, m).k;
    ev.push({ data: d.data, cls: "cz", t: `WhatsApp ${k === "disparado" ? "disparado" : k === "programado" ? "programado" : k === "hoje" ? "de hoje" : "atrasado"}: ${d.empresa}`, s: `ColdZap · ${m.total} leads${m.pendentes ? ` · ${m.pendentes} sem envio` : ""}`, ir: `czd:${d.id}` }); });
  state.cm.forEach((d) => { if (d.data_disparo) ev.push({ data: d.data_disparo, cls: "cm", t: `Cold mail ${d.data_disparo > hojeLocal() ? "programado" : "enviado"}: ${String(d.empresa || "").trim()}`, s: `Cold mail · ${baseNome(d).toLowerCase()}${num(d.base_limpa) != null ? " · " + num(d.base_limpa) + " e-mails" : ""}`, ir: `cmf:${normChave(d.chave) || "sem-id:" + String(d.empresa || "").trim().toLowerCase()}` }); });
  state.inst.forEach((d) => { const dt = d.data_disparo || d.data_solicitacao; if (dt) ev.push({ data: dt, cls: "inst", t: `${d.data_disparo ? "Disparo" : "Pedido"} institucional: ${d.segmento || "sem segmento"}`, s: `Institucional${d.solicitante ? " · " + d.solicitante : ""}`, ir: `inst:${d.id}` }); });
  return ev.filter((e) => e.data).sort((a, b) => b.data.localeCompare(a.data));
}
const linhaTempo = (ev) => ev.length ? `<ol class="linha-tempo">${ev.map((e) => `<li class="${e.cls}"><span class="quando">${fmtData(e.data).slice(0, 5)}</span><span class="ponto" aria-hidden="true"></span>
  <div class="oque"><button type="button" class="linkbtn" style="text-decoration:none;color:var(--ink);font-weight:600" data-ir="${esc(e.ir)}">${esc(e.t)}</button><span>${esc(e.s)}</span></div></li>`).join("")}</ol>` : `<p class="note">Nada registrado ainda.</p>`;

/* ---------- Visão geral ---------- */
/* Orçamentos por mês (até 6 meses com disparo), uma barra por mês dividida pelas frentes. Clicar num mês filtra a página. */
function evolucao(mesSel) {
  const ms = mesesGeral().slice(0, 6).reverse(); if (!ms.length) return "";
  const ordem = ["fidelizacao", "institucional", "coldmail", "coldzap"];
  const dados = ms.map((m) => { const t = totaisFrentes(m);
    return { m, total: t.orcamentos, resp: t.respostas, partes: [t.f.pedidos, t.i.orcamentos, t.c.orcamentos, t.z.orcamentos] }; });
  const max = Math.max(1, ...dados.map((d) => d.total));
  const rot = (m) => { const [y, mm] = m.split("-"); const n = MESES[+mm - 1]; return `${n[0].toUpperCase()}${n.slice(1, 3)}/${y.slice(2)}`; };
  const linhas = dados.map((d) => `<button type="button" class="evo-linha${mesSel === d.m ? " sel" : ""}" data-geral-mes="${d.m}" aria-pressed="${mesSel === d.m}" title="${nomeMes(d.m)}: ${d.total} orçamento(s) e ${d.resp} resposta(s). Clique para ver só este mês.">
      <span class="evo-mes">${rot(d.m)}</span>
      <span class="evo-trilho" aria-hidden="true"><span class="evo-barra" style="width:${d.total ? Math.max(1.5, (d.total / max) * 100) : 0}%">${d.partes.map((v, i) => v > 0 ? `<span class="${FRENTES_INFO[ordem[i]].cls}" style="flex:${v}"></span>` : "").join("")}</span></span>
      <span class="evo-total">${d.total}</span></button>`).join("");
  const melhor = dados.reduce((a, d) => (d.total > a.total ? d : a), dados[0]);
  return painel("h-evo", "ti-chart-bar", `Orçamentos por mês ${ajuda("Soma das quatro frentes, contada no mês do disparo. Cada cor é uma frente. Clique num mês para ver a página só com ele; clique de novo para voltar a todos.")}`,
    dados.length > 1 ? `Últimos ${dados.length} meses com disparo` : "O histórico cresce a cada mês",
    `<div class="evo"><div class="evo-linhas" role="group" aria-label="Orçamentos por mês">${linhas}</div>
      <div class="evo-rodape"><div class="evo-leg">${ordem.map((k) => `<span class="${FRENTES_INFO[k].cls}"><i aria-hidden="true"></i>${FRENTES_INFO[k].nome}</span>`).join("")}</div>
      ${melhor.total ? `<span class="note">Melhor mês: <b>${nomeMes(melhor.m)}</b>, com ${melhor.total} orçamento(s)</span>` : ""}</div></div>`);
}
/* Meta de orçamentos do mês (das quatro frentes, contados no mês do disparo). Fica em pastas/_metas. */
/* Resumo do mês: frases que o próprio painel escreve a partir dos números (sem IA, sem custo, nada sai do painel).
   Sem mês escolhido, usa o mês mais recente que já tem mensagens enviadas. */
function blocoResumo(mesSel) {
  const mes = mesSel || mesesGeral().find((m) => totaisFrentes(m).enviados > 0); if (!mes) return "";
  const t = totaisFrentes(mes); if (!t.enviados) return "";
  const ls = linhasFrentes(mes); const soma = (arr, k) => arr.reduce((a, l) => a + (l[k] || 0), 0);
  const itens = [];
  /* 1. De onde vieram os orçamentos */
  const porFrente = [["Reativação", ls[0].orc + ls[1].orc], ["Institucional", ls[2].orc], ["Cold mail", ls[3].orc], ["ColdZap", ls[4].orc]].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!porFrente.length) itens.push({ ic: "ti-file-invoice", t: "Nenhum orçamento marcado ainda nos disparos do mês." });
  else if (porFrente.length === 1) itens.push({ ic: "ti-file-invoice", t: `Todos os ${porFrente[0][1]} orçamentos vieram de <b>${porFrente[0][0]}</b>.` });
  else itens.push({ ic: "ti-file-invoice", t: `<b>${porFrente[0][0]}</b> trouxe ${porFrente[0][1]} dos ${t.orcamentos} orçamentos (${br(pct(porFrente[0][1], t.orcamentos))}%), seguido de ${porFrente.slice(1).map(([f, n]) => `${f} (${n})`).join(", ")}.` });
  /* 2. Canal: taxa de resposta sobre as mensagens enviadas */
  const em = ls.filter((l) => l.canal === "E-mail"); const wa = ls.filter((l) => l.canal === "WhatsApp");
  const eEnv = soma(em, "env"); const wEnv = soma(wa, "env");
  if (eEnv && wEnv) { const te = pct(soma(em, "resp"), eEnv); const tw = pct(soma(wa, "resp"), wEnv); const x = te ? tw / te : 0;
    itens.push({ ic: "ti-arrows-split", t: `Taxa de resposta: <b>${br(tw)}%</b> no WhatsApp e <b>${br(te)}%</b> no e-mail${x >= 1.5 ? `: a do WhatsApp foi ${br(x >= 10 ? Math.round(x) : Math.round(x * 10) / 10)}x a do e-mail` : te > tw * 1.5 ? ": o e-mail respondeu melhor" : ""}.` }); }
  /* 3. Melhor e-mail do mês e 4. tema de carta que mais respondeu (só envios com números da plataforma) */
  const doMes = enviosEstudo().filter((e) => String(e.data).startsWith(mes) && e.ent > 0);
  const bons = doMes.filter((e) => e.ent >= 100);
  if (bons.length > 1) { const b = [...bons].sort((a, z) => pct(z.resp, z.ent) - pct(a.resp, a.ent) || z.orc - a.orc)[0];
    if (b.resp) itens.push({ ic: "ti-trophy", t: `Melhor e-mail: <b>${esc(b.nome)}</b> (${[b.sub, FRENTE_GANCHO[b.f]].filter(Boolean).map(esc).join(", ")}), com ${br(pct(b.resp, b.ent))}% de resposta${b.orc ? ` e ${b.orc} orçamento(s)` : ""}.`, ir: b.ir }); }
  const com = doMes.filter((e) => e.arv?.tema);
  const gs = [...new Set(com.map((e) => e.arv.tema))].map((g) => ({ g, ...arvNums(com.filter((e) => e.arv.tema === g)) })).sort((a, b) => b.taxa - a.taxa);
  if (gs.length > 1 && gs[0].resp) itens.push({ ic: "ti-hierarchy", t: `Tema de carta com mais resposta no e-mail: <b>${esc(gs[0].g)}</b>, ${br(gs[0].taxa)}% contra ${br(gs[gs.length - 1].taxa)}% de ${esc(gs[gs.length - 1].g)}${arvPoucoVolume(gs[0]) ? " (pouco volume: trate como pista)" : ""}.`, ir: "ganchos" });
  /* 5. O que precisa de atenção: bounce alto e leitura baixa */
  const comNum = [...state.cm.map((d) => ({ d, ir: `cmf:${cmK(d)}` })), ...state.inst.map((d) => ({ d, ir: `inst:${d.id}` }))].filter((x) => String(x.d.data_disparo || "").startsWith(mes));
  const bounce = comNum.filter((x) => saudeEnvio(x.d).some((a) => a.nivel === "bad"));
  const leitura = comNum.filter((x) => saudeEnvio(x.d).some((a) => a.t.startsWith("Leitura")));
  if (bounce.length) itens.push({ ic: "ti-alert-triangle", alerta: true, t: `${bounce.length} envio(s) com bounce acima de 5%: limpe a base antes do próximo disparo.`, ir: bounce[0].ir });
  if (leitura.length) itens.push({ ic: "ti-mail-opened", alerta: true, t: `${leitura.length} envio(s) com leitura abaixo de 20%: revise o assunto e a entregabilidade.`, ir: leitura[0].ir });
  if (!bounce.length && !leitura.length && comNum.some((x) => temMetrica(x.d))) itens.push({ ic: "ti-circle-check", t: "Nenhum envio com bounce alto ou leitura baixa." });
  return painel("h-res", "ti-notes", `Resumo de ${nomeMes(mes).toLowerCase()}`, mesSel ? "Lido pelo painel a partir dos números" : "Mês mais recente com envios · lido pelo painel a partir dos números",
    `<ul class="resumo">${itens.map((x) => `<li${x.alerta ? ' class="alerta"' : ""}><i class="ti ${x.ic}" aria-hidden="true"></i><span>${x.t}${x.ir ? ` <button type="button" class="linkbtn" data-ir="${esc(x.ir)}">Ver</button>` : ""}</span></li>`).join("")}</ul>`);
}
function blocoMeta(mesSel) {
  const mes = mesSel || hojeLocal().slice(0, 7); const nome = nomeMes(mes).toLowerCase();
  const meta = num(state.metas?.orcamentos?.[mes]); const feito = totaisFrentes(mes).orcamentos;
  if (state.editMeta && state.podeEditar) return `<section class="meta-mes" aria-label="Meta do mês"><form id="metaForm" class="meta-form" data-mes="${mes}" novalidate>
    <label for="metaValor">Meta de orçamentos de ${nome}<input type="number" id="metaValor" min="1" step="1" inputmode="numeric" value="${meta ?? ""}"></label>
    <button type="submit" class="btn">Salvar meta</button><button type="button" class="btn secundario" data-meta="cancelar">Cancelar</button><span class="note" id="metaMsg" role="status"></span></form></section>`;
  if (!meta) return state.podeEditar ? `<div class="acoes"><button type="button" class="btn secundario" data-meta="editar"><i class="ti ti-target-arrow" aria-hidden="true"></i>Definir a meta de orçamentos de ${nome}</button></div>` : "";
  const atual = mes === hojeLocal().slice(0, 7); const falta = Math.max(0, meta - feito);
  const dias = atual ? new Date(+mes.slice(0, 4), +mes.slice(5), 0).getDate() - new Date().getDate() : 0;
  return `<section class="meta-mes" aria-labelledby="h-meta"><div class="meta-top"><span class="meta-rot"><i class="ti ti-target-arrow" aria-hidden="true"></i><b id="h-meta">Meta de ${nome}</b>${ajuda("Orçamentos das quatro frentes, contados no mês do disparo, como no resto da página.")}</span>
      <span class="meta-num"><b>${feito}</b> de ${meta} orçamentos · ${br(pct(feito, meta))}%</span>${state.podeEditar ? `<button type="button" class="linkbtn" data-meta="editar">Alterar meta</button>` : ""}</div>
    <div class="meta-trilho" role="progressbar" aria-label="Meta de orçamentos" aria-valuemin="0" aria-valuemax="${meta}" aria-valuenow="${feito}"><span style="width:${Math.min(100, pct(feito, meta))}%"></span></div>
    <span class="note">${falta ? `Faltam ${falta}${atual ? ` · ${dias} dia(s) até o fim do mês` : ""}` : "Meta batida!"}</span></section>`;
}
async function salvarMeta(form) {
  if (!db || !state.podeEditar) return;
  const n = Math.round(+$("metaValor").value); const mes = form.dataset.mes; const msg = $("metaMsg");
  if (!(n > 0)) { msg.textContent = "Informe um número maior que zero."; return; }
  try {
    await db.collection("pastas").doc("_metas").set({ orcamentos: { [mes]: n }, atualizado_em: new Date().toISOString() }, { merge: true });
    state.metas = { ...(state.metas || {}), orcamentos: { ...(state.metas?.orcamentos || {}), [mes]: n } }; state.editMeta = false; render();
  } catch (e) { msg.textContent = semPermissao(e) ? "Sem permissão para salvar a meta." : "Não foi possível salvar. Tente de novo."; }
}
function telaGeral() {
  cab("Visão geral", "");
  const mes = state.geralMes; const meses = mesesGeral();
  const t = totaisFrentes(mes); const { f, i, c, z } = t; const nForn = nClientes(cmFornecedores(t.cs));
  const nDisp = t.ds.length + t.is.length + t.cs.length + t.zs.length;
  const ant = mes ? totaisFrentes(mesAnterior(mes)) : null; const nomeAnt = mes ? MESES[+mesAnterior(mes).slice(5) - 1] : "";
  const nAnt = ant ? ant.ds.length + ant.is.length + ant.cs.length + ant.zs.length : 0;
  const cmp = (v, va) => (ant ? (nAnt ? compara(v, va, nomeAnt) : `<span class="delta">sem disparos em ${nomeAnt}</span>`) : "");
  const hs = (ic, l, v, s, extra = "", cls = "") => `<div class="hero-stat${cls ? " " + cls : ""}"><span class="l"><i class="ti ${ic}" aria-hidden="true"></i>${l}</span><span class="v">${v}</span><span class="s">${s}</span>${extra}</div>`;
  const pend = pendencias(); const mostra = pend.slice(0, 6);
  const mini = (itens) => `<div class="mini">${itens.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join("")}</div>`;
  const frente = (k, n, itens, extra) => { const fi = FRENTES_INFO[k]; return `<section class="frente ${fi.cls}" aria-labelledby="fr-${k}">
    <div class="frente-top"><span class="ico-frente" aria-hidden="true"><i class="ti ${fi.ico}"></i></span><div><b id="fr-${k}">${fi.nome}</b><span>${fi.sub} · ${n}</span></div></div>
    ${mini(itens)}${extra || ""}
    <button type="button" class="abrir" data-ir="${fi.destino}">Abrir ${fi.nome} <i class="ti ti-arrow-right" aria-hidden="true"></i></button></section>`; };
  return `<div class="pilha">
    <div class="acoes periodo">
      <label for="geralMes" class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ti-calendar-month" aria-hidden="true" style="font-size:17px"></i>Período <select id="geralMes"><option value="">Todos os meses</option>${meses.map((m) => `<option value="${m}"${mes === m ? " selected" : ""}>${nomeMes(m)}</option>`).join("")}</select></label>
      ${ajuda(mes ? `Disparos que saíram em ${nomeMes(mes).toLowerCase()}, comparados com ${nomeAnt}. Respostas e orçamentos contam no mês do disparo.` : "Tudo desde o primeiro disparo. Escolha um mês para ver só ele e comparar com o mês anterior.")}
      <div class="baixar-geral"><span class="note" id="geralMsg" aria-live="polite"></span>
        ${state.downloads && window.ExcelJS ? `<button type="button" class="btn secundario" data-geral-baixar title="Planilha com todas as frentes e canais${mes ? " de " + nomeMes(mes).toLowerCase() : ""}, mais a comparação mês a mês"><i class="ti ti-file-spreadsheet" aria-hidden="true"></i>Baixar dados (Excel)</button>` : ""}
        <button type="button" class="btn secundario" data-geral-pdf title="Abre a impressão do navegador: escolha Salvar como PDF"><i class="ti ti-file-type-pdf" aria-hidden="true"></i>Salvar em PDF</button></div>
    </div>
    <section class="hero" aria-labelledby="h-hero">
      <div class="hero-txt"><span class="eyebrow"><i class="ti ti-activity" aria-hidden="true"></i>Growth · disparos ao vivo${mes ? " · " + nomeMes(mes) : ""}</span>
        <h2 id="h-hero">Reativação de leads e geração de orçamentos para os fornecedores ${ajuda("Acompanhamento consolidado das quatro frentes: Reativação (leads que já cotaram), Institucional (disparos por segmento), Cold mail (carta por fornecedor) e ColdZap (WhatsApp do cold mail).")}</h2></div>
      <div class="hero-stats">
        ${hs("ti-stack-2", "Disparos e listas", nDisp, `${t.ds.length} reativação · ${t.is.length} institucional · ${t.cs.length} cold mail · ${t.zs.length} ColdZap`, cmp(nDisp, nAnt))}
        ${hs("ti-database", `Tamanho das bases ${ajuda("Leads encontrados nas bases de todos os disparos, antes da limpeza. A base limpa são os e-mails que ficaram depois da limpeza (os do WhatsApp ficam fora dela). O ColdZap sai da base do Cold mail, por isso já está dentro dela.")}`, t.base.total, `<b>${t.base.limpa}</b> e&#8209;mails na base limpa<br>${t.base.f} reativação · ${t.base.i} institucional · ${t.base.c} cold mail`, cmp(t.base.total, ant?.base.total))}
        ${hs("ti-send", "Mensagens enviadas", t.enviados, "e-mail e WhatsApp somados", cmp(t.enviados, ant?.enviados))}
        ${hs("ti-message-circle", "Respostas", t.respostas, `${br(pct(t.respostas, t.enviados))}% das enviadas`, cmp(t.respostas, ant?.respostas))}
        ${hs("ti-file-invoice", "Orçamentos gerados", t.orcamentos, t.respostas ? `${br(pct(t.orcamentos, t.respostas))}% das respostas` : "marcados nas listas", cmp(t.orcamentos, ant?.orcamentos), "destaque")}
      </div>
      <div class="hero-acoes"><button type="button" class="btn claro" data-ir="estrategia"><i class="ti ti-route" aria-hidden="true"></i>Entender a estratégia</button>${state.podeEditar ? `<button type="button" class="btn claro" data-ir="orcamentos"><i class="ti ti-file-invoice" aria-hidden="true"></i>Ver todos os orçamentos</button>` : ""}</div>
    </section>
    ${blocoMeta(mes)}
    ${blocoResumo(mes)}
    <div class="grade-2">
      ${painel("h-fc", "ti-filter", `Funil consolidado ${ajuda("Cold mail e ColdZap são canais separados da mesma campanha: a base de cada fornecedor é dividida, com 20 a 30 leads pelo WhatsApp (ColdZap) e o restante pelo e-mail (Cold mail).")}`, mes ? `As quatro frentes · ${nomeMes(mes)}` : "As quatro frentes somadas", funil([
        { nome: "Enviadas", icone: "ti-send", v: t.enviados }, { nome: "Respostas", icone: "ti-message-circle", v: t.respostas }, { nome: "Orçamentos", icone: "ti-file-invoice", v: t.orcamentos },
      ]) + `<div class="tbl-wrap"><table><thead><tr><th>Frente</th><th class="num">Enviadas</th><th class="num">Respostas</th><th class="num">Orçamentos</th></tr></thead><tbody>
        <tr><td><b>Reativação</b></td><td class="num">${f.enviados}</td><td class="num">${f.respostas}</td><td class="num">${f.pedidos}</td></tr>
        <tr><td><b>Institucional</b></td><td class="num">${i.env}</td><td class="num">${i.respostas}</td><td class="num">${i.orcamentos}</td></tr>
        <tr><td><b>Cold mail</b></td><td class="num">${c.env}</td><td class="num">${c.respostas}</td><td class="num">${c.orcamentos}</td></tr>
        <tr><td><b>ColdZap</b></td><td class="num">${z.enviados}</td><td class="num">${z.respostas}</td><td class="num">${z.orcamentos}</td></tr></tbody></table></div>`)}
      ${painel("h-pend", "ti-checklist", "Pendências", pend.length ? `${pend.length} item(ns)` : "", mostra.length ? `<ul class="pendencias">${mostra.map((x) => `<li class="${x.alerta ? "alerta" : ""}"><span class="pi" aria-hidden="true"><i class="ti ${x.ic}"></i></span><div><button type="button" data-ir="${esc(x.ir)}">${esc(x.t)}</button><span>${esc(x.s)}</span></div></li>`).join("")}</ul>${pend.length > mostra.length ? `<p class="note">E mais ${pend.length - mostra.length}.</p>` : ""}`
        : `<p class="note" style="display:flex;gap:8px;align-items:center"><i class="ti ti-circle-check" style="color:var(--ok);font-size:18px" aria-hidden="true"></i>Nada pendente agora.</p>`)}
    </div>
    ${evolucao(mes)}
    ${secao("h-fr", "ti-layout-columns", `As quatro frentes ${ajuda("Clique numa frente para ver os disparos e marcar as respostas.")}`, mes ? nomeMes(mes) : "", `<div class="frentes">
      ${frente("fidelizacao", `${t.ds.length} disparo(s)`, [["Enviados", f.enviados], ["Responderam", f.respostas], ["Interessados", f.interessados], ["Orçamentos", f.pedidos]],
        progresso([["Enviados", f.enviados, "seg-ok"], ["Aguardando envio", Math.max(0, f.total - f.enviados), "seg-neutro"]], f.total))}
      ${frente("institucional", `${t.is.length} disparo(s)`, [["Entregues", i.entregues], ["% lido", `${br(pct(i.abertos, i.entregues))}%`], ["Respostas", i.respostas], ["Orçamentos", i.orcamentos]], progressoEmail(t.is, i.env))}
      ${frente("coldmail", `${nForn} fornecedor(es)`, [["Entregues", c.entregues], ["% lido", `${br(pct(c.abertos, c.entregues))}%`], ["Respostas", c.respostas], ["Orçamentos", c.orcamentos]], progressoEmail(t.cs, c.env))}
      ${frente("coldzap", `${t.zs.length} lista(s)`, [["Enviados", z.enviados], ["Número não existe", z.nao_existe], ["Responderam", z.respostas], ["Orçamentos", z.orcamentos]], czProgresso(z))}
    </div>`)}
    <div class="grade-2 igual">
      ${painel("h-lt", "ti-timeline-event", "Linha do tempo", "Mais recentes primeiro", linhaTempo(atividades().slice(0, 8)))}
      ${painel("h-cf", "ti-route", "Como funciona", "As quatro frentes em resumo", `<ul class="resumo-frentes">${RESUMO_FRENTES.map(([k, quem, canal, medida]) => { const fi = FRENTES_INFO[k];
        return `<li class="${fi.cls}"><span class="pi" aria-hidden="true"><i class="ti ${fi.ico}"></i></span><div><button type="button" class="linkbtn" data-ir="${fi.destino}">${fi.nome}</button>
          <dl><div><dt>Para quem</dt><dd>${quem}</dd></div><div><dt>Canal</dt><dd>${canal}</dd></div><div><dt>O que medimos</dt><dd>${medida}</dd></div></dl></div></li>`; }).join("")}</ul>
        <button type="button" class="btn secundario" style="justify-self:start" data-ir="estrategia"><i class="ti ti-route" aria-hidden="true"></i>Ver a estratégia completa</button>`)}
    </div>
  </div>`;
}

/* ---------- Estratégia: tudo o que orienta os disparos em uma página ----------
   O texto da estratégia (objetivo, números do problema, passos, classes e regras) fica no banco, no documento pastas/_estrategia,
   visível só para quem entra no painel. Aqui fica só a estrutura da página e textos genéricos de reserva. */
function telaEstrategia() {
  cab("Estratégia", "Referência da estratégia de disparos: objetivo, frentes, processo, critérios de oferta e indicadores.");
  const e = state.estrategia || {}; const t = totaisFrentes();
  const comMatriz = [...state.pastas].filter((p) => p.estrategia?.length || p.necessidade?.length).sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  const partes = [["e-porque", "ti-target-arrow", "Objetivo"], ["e-frentes", "ti-layout-columns", "As quatro frentes"], ["e-visoes", "ti-arrows-split", "As duas visões"], ["e-caminho", "ti-route", "O caminho de um disparo"]];
  if (e.classes?.length) partes.push(["e-classes", "ti-users-group", "Quem recebe o quê"]);
  if (comMatriz.length) partes.push(["e-oferta", "ti-target", "O que oferecer"]);
  if (e.regras?.length) partes.push(["e-regras", "ti-checklist", "Diretrizes"]);
  partes.push(["e-painel", "ti-compass", "Como usar o painel"], ["e-numeros", "ti-book", "Como ler os números"]);
  const agora = {
    fidelizacao: [[t.f.enviados, "enviados"], [t.f.respostas, "respostas"], [t.f.pedidos, "orçamentos"]],
    institucional: [[t.i.n, "disparos"], [t.i.respostas, "respostas"], [t.i.orcamentos, "orçamentos"]],
    coldmail: [[t.c.n, "envios"], [t.c.respostas, "respostas"], [t.c.orcamentos, "orçamentos"]],
    coldzap: [[t.z.enviados, "enviados"], [t.z.respostas, "respostas"], [t.z.orcamentos, "orçamentos"]],
  };
  const linhas = [["para_quem", "Para quem"], ["canal", "Canal"], ["mensagem", "Mensagem"], ["quem_envia", "Quem envia"], ["medida", "Como medimos"]];
  const comp = Object.keys(FRENTES_INFO).map((k) => { const fi = { ...FRENTES_INFO[k], ...(e.frentes?.[k] || {}) };
    return `<article class="comp ${fi.cls}" aria-labelledby="cp-${k}"><div class="comp-top"><span class="ico-frente" aria-hidden="true"><i class="ti ${fi.ico}"></i></span><div><b id="cp-${k}">${fi.nome}</b><span>${fi.sub}</span></div></div>
      ${linhas.map(([c, l]) => `<dl style="margin:0"><dt>${l}</dt><dd>${esc(fi[c] || "")}</dd></dl>`).join("")}
      <dl class="agora" style="margin:0"><dt>Agora</dt><dd>${agora[k].map(([v, l]) => `<span><b>${v}</b> ${l}</span>`).join("")}<button type="button" class="abrir" data-ir="${fi.destino}">Abrir <i class="ti ti-arrow-right" aria-hidden="true"></i></button></dd></dl></article>`; }).join("");
  const passos = e.passos?.length ? e.passos : PASSOS_PADRAO;
  let contagem = null; let ref = "";
  if (e.classes?.length && state.leadsOk) {
    const ult = [...state.disparos].sort((a, b) => (b.data || "").localeCompare(a.data || ""))[0];
    if (ult) { contagem = { A: 0, B: 0, C: 0, FORA: +ult.fora || 0 }; state.leads.forEach((l) => { if (l.disparo === ult.id && contagem[l.classe] != null) contagem[l.classe]++; });
      ref = `${ult.nome}${pastaDe(ult) ? " de " + pastaDe(ult).nome : ""}`; }
  }
  return `<div class="pilha">
    <nav class="sumario" aria-label="Nesta página">${partes.map(([id, ic, nome]) => `<button type="button" data-rolar="${id}"><i class="ti ${ic}" aria-hidden="true"></i>${nome}</button>`).join("")}</nav>
    <section class="hero" id="e-porque" aria-labelledby="h-porque">
      <div class="hero-txt"><span class="eyebrow"><i class="ti ti-target-arrow" aria-hidden="true"></i>Objetivo</span>
        <h2 id="h-porque">${esc(e.objetivo || "Reativar a base de leads e ampliar o volume de orçamentos gerados para os fornecedores.")}</h2>
        ${e.resumo ? `<p>${esc(e.resumo)}</p>` : ""}</div>
      ${e.problema?.length ? `<div class="hero-stats">${e.problema.map((x) => `<div class="hero-stat"><span class="v">${esc(x.numero)}</span><span class="s">${esc(x.texto)}</span></div>`).join("")}</div>` : ""}
      ${e.metrica ? `<div class="hero-stat" style="grid-template-columns:auto minmax(0,1fr);column-gap:12px;align-items:start"><i class="ti ti-target" aria-hidden="true" style="font-size:22px;color:var(--ciano-claro);grid-row:span 2"></i><span class="l">Indicadores de resultado</span><span style="font-weight:600">${esc(e.metrica)}</span></div>` : ""}
    </section>
    ${secao("e-frentes", "ti-layout-columns", "As quatro frentes", "Cada frente tem um público, um canal e uma forma de medir", `<div class="comparativo">${comp}</div>`)}
    ${secao("e-visoes", "ti-arrows-split", "As duas visões da Reativação", "Todo disparo de reativação segue uma delas", `<div class="frentes">${cardVisao("produto")}${cardVisao("necessidade")}</div>`)}
    ${secao("e-caminho", "ti-route", "O caminho de um disparo", "Da escolha da visão ao resultado", `<div class="painel"><ol class="passos" style="list-style:none;margin:0;padding:0">${passos.map((p, n) => `<li class="passo"><span class="n" aria-hidden="true"><i class="ti ${p.icone || "ti-point"}"></i></span><span class="eyebrow">Passo ${n + 1}</span><h3>${esc(p.titulo)}</h3><p>${esc(p.texto)}</p></li>`).join("")}</ol></div>`)}
    ${e.classes?.length ? secao("e-classes", "ti-users-group", "Quem recebe o quê", "Todo lead é avaliado antes de qualquer mensagem" + (ref ? ` · números do ${ref}` : ""), `<div class="classes">${e.classes.map((c) => { const k = String(c.classe || "").toUpperCase(); const n = contagem ? contagem[k] : null;
      return `<div class="classe cl-${esc(k.toLowerCase())}"><div style="display:flex;gap:12px;align-items:center"><span class="letra" aria-hidden="true"${k.length > 1 ? ' style="font-size:12px"' : ""}>${esc(c.classe)}</span><div><h3>${k.length > 1 ? "" : "Classe " + esc(c.classe) + " · "}${esc(c.nome || "")}</h3>${n != null ? `<span class="qtd-cl">${n} lead(s)</span>` : ""}</div></div>
        <p class="note">${esc(c.quem || "")}</p><div class="canal-cl"><i class="ti ti-send" aria-hidden="true"></i><span>${esc(c.canal || "")}</span></div></div>`; }).join("")}</div>`) : ""}
    ${comMatriz.length ? secao("e-oferta", "ti-target", "O que oferecer", "Por produto e por segmento, em cada pasta", `<div class="pilha">${comMatriz.map((p) => `${p.estrategia?.length ? `<h3 class="sub-oferta"><i class="ti ${VISOES.produto.ico}" aria-hidden="true"></i>${esc(p.nome)} · por produto</h3>${matrizProduto(p)}` : ""}${p.necessidade?.length ? `<h3 class="sub-oferta"><i class="ti ${VISOES.necessidade.ico}" aria-hidden="true"></i>${esc(p.nome)} · por segmento</h3>${matrizNecessidade(p)}` : ""}`).join("")}</div>`) : ""}
    ${e.regras?.length ? secao("e-regras", "ti-checklist", "Diretrizes", "Aplicam-se a todos os disparos", `<div class="painel"><ul class="regras">${e.regras.map((r) => `<li><i class="ti ti-circle-check" aria-hidden="true"></i><span>${esc(r)}</span></li>`).join("")}</ul></div>`) : ""}
    ${secao("e-painel", "ti-compass", "Como usar o painel", "Para quem está chegando: o que cada parte faz e onde fica. Clique num item para ver o passo a passo", guiaHtml())}
    ${secao("e-numeros", "ti-book", "Como ler os números", "O que cada indicador do painel quer dizer", `<div class="painel"><dl class="glossario">${GLOSSARIO.map(([ic, termo, def]) => `<div><dt><i class="ti ${ic}" aria-hidden="true"></i>${termo}</dt><dd>${def}</dd></div>`).join("")}</dl></div>`)}
    ${!state.estrategia ? `<p class="note">A descrição completa da estratégia (objetivo, números do problema, classes e regras) ainda não foi cadastrada no banco.</p>` : ""}
  </div>`;
}
function manterFoco(fn) {
  const foco = document.activeElement?.id; const pos = foco && document.activeElement.selectionStart;
  fn();
  if (foco && $(foco)) { $(foco).focus(); try { if (pos != null) $(foco).setSelectionRange(pos, pos); } catch (e) {} }
}
function renderLeadsSomente() {
  const r = state.rota; if (r.tipo !== "disparo") return;
  const d = state.disparos.find((x) => x.id === r.id); const det = $("leadsDet"); if (!d || !det) return render();
  manterFoco(() => { det.outerHTML = blocoLeads(d); });
}
function renderCzLeads() {
  const lid = czRotaId(); if (!lid) return;
  const d = czListaPorId(lid); const box = $("czLeads"); if (!d || !box) return render();
  manterFoco(() => { box.outerHTML = blocoCzLeads(d); });
}
/* Dados novos chegando: não apaga o que alguém está digitando. */
function atualizar() {
  if (!iniciado) return;
  const r = state.rota; const a = document.activeElement?.id || "";
  if ((r.tipo === "inst" || r.tipo === "inst-novo") && $("instForm")) return;
  if ((r.tipo === "cm" || r.tipo === "cm-novo") && $("cmForm")) { orcBlocoVivo(); return cmCanaisVivo(null); }
  if ((r.tipo === "fid-novo" || r.tipo === "fid-editar") && $("fidForm")) return;
  if ((r.tipo === "cz-nova" || r.tipo === "cz-editar" || r.tipo === "fidzap") && $("czForm")) return;
  if (r.tipo === "disparo" && fidOrcSujo()) return orcBlocoVivo();
  if (a.startsWith("obs-") || a.startsWith("czobs-") || a.startsWith("czorc-") || a.startsWith("czqtd-")) return;
  if (a === "busca") return renderLeadsSomente();
  if (a === "czbusca") return renderCzLeads();
  if (a === "cmBusca") return renderCmLista();
  if (a === "czBuscaLista") return renderCzLista();
  if (a === "instBusca") return renderInstLista();
  if (a === "orcBusca") return renderOrcLista();
  render();
}

/* ---------- gravação (reativação) ---------- */
function avisar(txt, erro) { const s = $("statusLine"); if (s) { s.textContent = txt; s.classList.toggle("err", !!erro); } }
async function salvar(id, campo, valor, el) {
  if (!db) return;
  el.disabled = true;
  try {
    const agora = new Date().toISOString();
    const extra = campo === "status" ? { respondido_em: valor === "aguardando" ? "" : agora } : campo === "enviado" ? { enviado_em: valor ? agora : "" } : {};
    await db.collection("leads").doc(id).update({ [campo]: valor, ...extra, atualizado_em: agora });
    const lx = state.leads.find((x) => x._id === id); if (lx) Object.assign(lx, { [campo]: valor }, extra);
    avisar("Salvo.");
    const l = state.leads.find((x) => x._id === id); const d = l && state.disparos.find((x) => x.id === l.disparo);
    if (d) {
      const ls = state.leads.filter((x) => x.disparo === d.id);
      const metricas = { geral: calc(ls, d), email: calc(ls.filter((x) => x.canal === "email"), d), whatsapp: calc(ls.filter((x) => x.canal === "whatsapp"), d) };
      try { await db.collection("disparos").doc(d.id).update({ metricas }); } catch (e) {}
    }
  } catch (e) {
    if (semPermissao(e)) { state.podeEditar = false; avisar("Você tem acesso só de leitura a este painel.", true); return; }
    avisar("Não foi possível salvar. Tente de novo em alguns segundos.", true);
  } finally { el.disabled = !state.podeEditar; }
}

/* ---------- exportação ---------- */
async function baixar(id, btn) {
  const d = state.disparos.find((x) => x.id === id); const msg = $("dlMsg");
  btn.disabled = true;
  try {
    const wb = XLSX.utils.book_new();
    const base = state.bases[id];
    const crit = base?.criterios?.length ? base.criterios : [["Disparo", d.nome], ["Período da base", d.periodo_inicio ? `${fmtData(d.periodo_inicio)} a ${fmtData(d.periodo_fim)}` : d.base || ""], ["Critério", d.criterio || ""]];
    const w1 = XLSX.utils.aoa_to_sheet([["Campo", "Valor"], ...crit]); w1["!cols"] = [{ wch: 26 }, { wch: 100 }];
    XLSX.utils.book_append_sheet(wb, w1, "Critérios");
    if (base?.linhas?.length) {
      const w2 = XLSX.utils.aoa_to_sheet([["Lead ID", "Nome", "Empresa", "E-mail", "Telefone", "Produto na plataforma", "Data da cotação", "Cotações no período", "Destino", "Motivo (se ficou fora)", "O que pediu"],
        ...base.linhas.map((l) => [l.lead_id, l.nome, l.empresa, l.email, l.telefone, l.produto_site, l.cotou_em, l.cotacoes, l.destino, l.motivo, l.o_que_pediu])]);
      w2["!cols"] = [10, 20, 30, 34, 18, 24, 14, 12, 16, 36, 70].map((wch) => ({ wch }));
      XLSX.utils.book_append_sheet(wb, w2, "Base completa");
    }
    /* Disparo lançado pelo formulário não tem lista de leads: a aba de respostas sairia vazia. */
    if (!d.manual) {
      const ls = state.leads.filter((l) => l.disparo === id);
      const w3 = XLSX.utils.aoa_to_sheet([["Empresa", "Nome", "E-mail", "Canal", "Dia (WhatsApp)", "Enviado", "Resposta", "Orçamento gerado", "Observação"],
        ...ls.map((l) => [l.empresa, l.nome, l.email, l.canal === "whatsapp" ? "WhatsApp" : "E-mail", l.dia || "", (l.canal === "email" ? !!d.enviado_em : !!l.enviado) ? "Sim" : "Não",
          STATUS[l.status || "aguardando"], l.pedido_cadastrado ? "Sim" : "Não", l.obs || ""])]);
      w3["!cols"] = [30, 18, 34, 10, 14, 10, 16, 16, 40].map((wch) => ({ wch }));
      XLSX.utils.book_append_sheet(wb, w3, "Respostas");
    }
    const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const pasta = pastaDe(d)?.nome || "Disparo";
    await state.downloads.save({ filename: `${pasta} - ${d.nome} - base.xlsx`, data: new Blob([buf]) });
    if (msg) msg.textContent = "Arquivo salvo.";
  } catch (e) {
    if (msg) msg.textContent = e?.code === "declined" ? "Download cancelado." : e?.code === "rate_limited" ? "Já existe um download aguardando confirmação." : "Não foi possível gerar o arquivo agora.";
  } finally { btn.disabled = false; }
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m) => { const [y, mm] = m.split("-"); return `${MESES[+mm - 1][0].toUpperCase()}${MESES[+mm - 1].slice(1)} de ${y}`; };
function meses() {
  const set = new Set([new Date().toISOString().slice(0, 7)]);
  state.disparos.forEach((d) => { if (d.enviado_em) set.add(d.enviado_em.slice(0, 7)); if (d.data) set.add(d.data.slice(0, 7)); });
  state.leads.forEach((l) => { if (l.respondido_em) set.add(l.respondido_em.slice(0, 7)); });
  return [...set].sort().reverse();
}
const linhaM = (m) => [m.enviados, m.respostas, `${br(pct(m.respostas, m.enviados))}%`, m.interessados, `${br(pct(m.interessados, m.enviados))}%`, m.pedidos, m.sairam];
const CAB_M = ["Enviados", "Responderam", "% resposta", "Interessados", "% interesse", "Orçamentos gerados", "Pediram para sair"];
async function salvarXlsx(wb, nome, msgId) {
  const msg = $(msgId);
  try {
    await state.downloads.save({ filename: nome, data: new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })]) });
    if (msg) msg.textContent = "Arquivo salvo.";
  } catch (e) {
    if (msg) msg.textContent = e?.code === "declined" ? "Download cancelado." : e?.code === "rate_limited" ? "Já existe um download aguardando confirmação." : "Não foi possível gerar o arquivo agora.";
  }
}
function aba(wb, nome, linhas, larguras) {
  const ws = XLSX.utils.aoa_to_sheet(linhas); if (larguras) ws["!cols"] = larguras.map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws, nome);
}

async function relatorioMensal(btn) {
  const mes = $("mesRel").value; btn.disabled = true;
  const doMes = state.disparos.filter((d) => dataEnvio(d).startsWith(mes));
  const mm = doMes.map((d) => ({ d, m: metricasDisparo(d) }));
  const tot = { geral: somar(mm.map((x) => x.m.geral)), email: somar(mm.map((x) => x.m.email)), whatsapp: somar(mm.map((x) => x.m.whatsapp)) };
  const resp = state.leads.filter((l) => (l.respondido_em || "").startsWith(mes));
  const wb = XLSX.utils.book_new();
  aba(wb, "Resumo", [
    [`Relatório de reativação · ${nomeMes(mes)}`], [`Gerado em ${new Date().toLocaleDateString("pt-BR")}`], [],
    ["Disparos enviados no mês", doMes.length], ["Respostas marcadas no mês", state.leadsOk ? resp.length : "visível só para quem opera"], [],
    ["Canal", ...CAB_M], ["Total", ...linhaM(tot.geral)], ["E-mail", ...linhaM(tot.email)], ["WhatsApp", ...linhaM(tot.whatsapp)], [],
    ["Funil do e-mail (BillionMail)", "Quantidade", "Taxa"],
    ...(() => {
      const fs = doMes.map(funilBm); const s = (k) => fs.reduce((a, f) => a + (f[k] || 0), 0);
      const tb = doMes.reduce((a, d) => a + (+d.tamanho_base || 0), 0), bl = doMes.reduce((a, d) => a + (+d.base_limpa_email || 0), 0);
      const env = s("env"), ent = s("entregues"), ab = s("abertos"), cl = s("cliques"), bo = s("bounces"), re = tot.email.respostas, orc = tot.email.pedidos;
      return [["Tamanho da base", tb, ""], ["Base limpa (e-mail)", bl, ""], ["Enviados (Success)", env, ""], ["Entregues", ent, env ? `${br(pct(ent, env))}% delivered` : ""],
        ["Abertos", ab, ent ? `${br(pct(ab, ent))}% lido` : ""], ["Cliques", cl, ent ? `${br(pct(cl, ent))}% dos entregues` : ""], ["Bounce", bo, env ? `${br(pct(bo, env))}% bounced` : ""],
        ["Respostas", re, ent ? `${br(pct(re, ent))}% dos entregues` : ""], ["Orçamentos", orc, [ent ? `${br(pct(orc, ent))}% dos entregues` : "", re ? `${br(pct(orc, re))}% das respostas` : ""].filter(Boolean).join(" · ")]];
    })(), [],
    ["Visões dos disparos do mês", [...new Set(doMes.map((d) => VISOES[visaoDe(d)].nome))].join(" e ") || "—"],
  ], [44, 14, 14, 12, 14, 12, 18, 16, 16, 12]);
  aba(wb, "Por disparo", [["Pasta", "Disparo", "Visão", "Enviado em", "Canal", ...CAB_M],
    ...mm.flatMap(({ d, m }) => { const p = pastaDe(d)?.nome || "";
      const v = VISOES[visaoDe(d)].nome; const e = fmtData(dataEnvio(d));
      return [[p, d.nome, v, e, "Total", ...linhaM(m.geral)], [p, d.nome, v, e, "E-mail", ...linhaM(m.email)], [p, d.nome, v, e, "WhatsApp", ...linhaM(m.whatsapp)]]; })],
    [16, 16, 16, 12, 10, 10, 12, 10, 12, 10, 16, 14]);
  if (state.leadsOk) aba(wb, "Respostas do mês", [["Data da resposta", "Pasta", "Disparo", "Empresa", "Nome", "E-mail", "Canal", "Resposta", "Orçamento gerado", "Observação"],
    ...resp.sort((a, b) => a.respondido_em.localeCompare(b.respondido_em)).map((l) => { const d = state.disparos.find((x) => x.id === l.disparo) || {};
      return [fmtData(l.respondido_em), pastaDe(d)?.nome || "", d.nome || "", l.empresa, l.nome, l.email, l.canal === "whatsapp" ? "WhatsApp" : "E-mail", STATUS[l.status], l.pedido_cadastrado ? "Sim" : "Não", l.obs || ""]; })],
    [14, 12, 12, 30, 16, 32, 10, 16, 16, 40]);
  await salvarXlsx(wb, `Relatório de reativação - ${nomeMes(mes)}.xlsx`, "relMsg");
  btn.disabled = false;
}

/* ---------- Visão geral: baixar os dados de todas as frentes e canais (Excel) e salvar a página com os gráficos (PDF) ---------- */
/* Uma linha por frente e canal no período (mes vazio = todos os meses). Entregues, abertos e cliques só existem no e-mail. */
function linhasFrentes(mes) {
  const t = totaisFrentes(mes);
  const fe = somar(t.ds.map((d) => metricasDisparo(d).email)); const fw = somar(t.ds.map((d) => metricasDisparo(d).whatsapp));
  const bms = t.ds.map(funilBm).filter((f) => f.env);
  const sb = (k) => (bms.length ? bms.reduce((a, f) => a + (f[k] || 0), 0) : null);
  return [
    { frente: "Reativação", canal: "E-mail", n: t.ds.length, env: fe.enviados, ent: sb("entregues"), ab: sb("abertos"), cl: sb("cliques"), resp: fe.respostas, orc: fe.pedidos },
    { frente: "Reativação", canal: "WhatsApp", n: t.ds.length, env: fw.enviados, resp: fw.respostas, orc: fw.pedidos },
    { frente: "Institucional", canal: "E-mail", n: t.is.length, env: t.i.env, ent: t.i.entregues, ab: t.i.abertos, cl: t.i.cliques, resp: t.i.respostas, orc: t.i.orcamentos },
    { frente: "Cold mail", canal: "E-mail", n: t.cs.length, env: t.c.env, ent: t.c.entregues, ab: t.c.abertos, cl: t.c.cliques, resp: t.c.respostas, orc: t.c.orcamentos },
    { frente: "ColdZap", canal: "WhatsApp", n: t.zs.length, env: t.z.enviados, resp: t.z.respostas, orc: t.z.orcamentos },
  ];
}
const taxa = (a, b) => (b && a != null ? a / b : null);
const somaLinhas = (ls, frente, canal) => { const s = (k) => { const v = ls.map((l) => l[k]).filter((x) => x != null); return v.length ? v.reduce((a, x) => a + x, 0) : null; };
  return { frente, canal, n: s("n"), env: s("env"), ent: s("ent"), ab: s("ab"), cl: s("cl"), resp: s("resp"), orc: s("orc") }; };
const CAB_FRENTE = ["Frente", "Canal", "Disparos ou listas", "Enviados", "Entregues", "Abertos", "Cliques", "Respostas", "Orçamentos", "% entrega", "% abertura", "CTR", "% resposta", "% orçamento / resposta", "% orçamento / enviado"];
const valoresFrente = (l) => [l.frente, l.canal, l.n, l.env, l.ent ?? null, l.ab ?? null, l.cl ?? null, l.resp, l.orc,
  taxa(l.ent, l.env), taxa(l.ab, l.ent), taxa(l.cl, l.ent), taxa(l.resp, l.ent || l.env), taxa(l.orc, l.resp), taxa(l.orc, l.ent || l.env)];

async function baixarDadosGeral(btn) {
  const msg = $("geralMsg"); btn.disabled = true; if (msg) msg.textContent = "Gerando a planilha…";
  try {
    const mes = state.geralMes; const periodo = mes ? nomeMes(mes) : "Todos os meses";
    const meses = mesesGeral().slice().reverse();
    const wb = new ExcelJS.Workbook(); wb.creator = "Painel de Disparos · Growth";
    const AZUL = "FF012F73", CINZA = "FFEEF2F7";
    const FMT_PCT = "0.0%";
    /* cabeçalho em azul, linha congelada, filtro, larguras e % formatado */
    const tabela = (ws, linhaCab, cab, larguras, colsPct) => {
      const r = ws.getRow(linhaCab); r.values = cab; r.font = { bold: true, color: { argb: "FFFFFFFF" } }; r.alignment = { vertical: "middle", wrapText: true }; r.height = 30;
      cab.forEach((_, i) => { r.getCell(i + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }; });
      ws.views = [{ state: "frozen", ySplit: linhaCab }]; ws.autoFilter = { from: { row: linhaCab, column: 1 }, to: { row: linhaCab, column: cab.length } };
      larguras.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      (colsPct || []).forEach((c) => { ws.getColumn(c).numFmt = FMT_PCT; });
    };
    const barras = (ws, col, de, ate, cor) => { if (ate < de) return; const L = ws.getColumn(col).letter;
      try { ws.addConditionalFormatting({ ref: `${L}${de}:${L}${ate}`, rules: [{ type: "dataBar", cfvo: [{ type: "min" }, { type: "max" }], color: { argb: cor }, gradient: false }] }); } catch (e) {} };
    const titulo = (ws, txt, sub) => { ws.getCell("A1").value = txt; ws.getCell("A1").font = { bold: true, size: 14, color: { argb: AZUL } }; ws.getCell("A2").value = sub; ws.getCell("A2").font = { color: { argb: "FF5F6F86" } }; };
    const gerado = `Gerado em ${new Date().toLocaleDateString("pt-BR")} · ${periodo}`;

    /* 1. Resumo do período: cada frente e canal, e os totais por canal */
    const lf = linhasFrentes(mes);
    const tot = [somaLinhas(lf.filter((l) => l.canal === "E-mail"), "Total", "E-mail"), somaLinhas(lf.filter((l) => l.canal === "WhatsApp"), "Total", "WhatsApp"), somaLinhas(lf, "Total", "E-mail e WhatsApp")];
    tot[2].n = lf.reduce((a, l, i) => a + (i === 1 ? 0 : l.n || 0), 0); /* a Reativação conta uma vez só */
    tot[2].ent = tot[2].ab = tot[2].cl = null; /* entrega, abertura e cliques só existem no e-mail (ver a linha Total · E-mail) */
    const r1 = wb.addWorksheet("Resumo"); titulo(r1, "Painel de Disparos · resumo por frente e canal", gerado);
    tabela(r1, 4, CAB_FRENTE, [16, 12, 11, 11, 11, 11, 10, 11, 11, 10, 10, 9, 10, 13, 13], [10, 11, 12, 13, 14, 15]);
    lf.forEach((l) => r1.addRow(valoresFrente(l)));
    tot.forEach((l) => { const r = r1.addRow(valoresFrente(l)); r.font = { bold: true }; r.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CINZA } }; }); });
    barras(r1, 9, 5, 4 + lf.length, "FF7C3AED"); barras(r1, 13, 5, 4 + lf.length, "FF0D9488");
    r1.addRow([]); r1.addRow(["Como ler: e-mail e WhatsApp são canais separados (os 20 a 30 leads de cada cold mail vão pelo WhatsApp, no ColdZap). Respostas e orçamentos contam no mês do disparo."]).font = { italic: true, color: { argb: "FF5F6F86" } };

    /* 2. Canais por mês: e-mail x WhatsApp lado a lado */
    const r2 = wb.addWorksheet("Canais por mês"); titulo(r2, "E-mail x WhatsApp, mês a mês", gerado.replace(` · ${periodo}`, " · todos os meses"));
    tabela(r2, 4, ["Mês", "E-mail · enviados", "E-mail · respostas", "E-mail · orçamentos", "E-mail · % resposta", "WhatsApp · enviados", "WhatsApp · respostas", "WhatsApp · orçamentos", "WhatsApp · % resposta", "Total de orçamentos"],
      [16, 13, 13, 13, 12, 13, 13, 13, 13, 13], [5, 9]);
    meses.forEach((m) => { const ls = linhasFrentes(m); const e = somaLinhas(ls.filter((l) => l.canal === "E-mail")); const w = somaLinhas(ls.filter((l) => l.canal === "WhatsApp"));
      r2.addRow([nomeMes(m), e.env, e.resp, e.orc, taxa(e.resp, e.ent || e.env), w.env, w.resp, w.orc, taxa(w.resp, w.env), (e.orc || 0) + (w.orc || 0)]); });
    barras(r2, 10, 5, 4 + meses.length, "FF1C51A0");

    /* 3. Frentes por mês: uma linha por mês, frente e canal (boa para tabela dinâmica e gráficos) */
    const r3 = wb.addWorksheet("Frentes por mês"); titulo(r3, "Frentes por mês", "Uma linha por mês, frente e canal: use filtros, tabela dinâmica ou gráficos do Excel");
    tabela(r3, 4, ["Mês", ...CAB_FRENTE], [16, 16, 12, 11, 11, 11, 11, 10, 11, 11, 10, 10, 9, 10, 13, 13], [11, 12, 13, 14, 15, 16]);
    meses.forEach((m) => linhasFrentes(m).forEach((l) => r3.addRow([nomeMes(m), ...valoresFrente(l)])));

    /* 4. Cold mail por fornecedor (e-mail) com o WhatsApp da mesma base ao lado */
    const t = totaisFrentes(mes);
    const r4 = wb.addWorksheet("Cold mail"); titulo(r4, "Cold mail por disparo", gerado);
    tabela(r4, 4, ["Fornecedor", "ID do cliente", "Disparo", "Produto", "Último envio", "Envios", "Base limpa", "Enviados", "Entregues", "% abertura", "Cliques", "CTR", "Respostas", "Orçamentos", "% orçamento / resposta", "WhatsApp · enviados", "WhatsApp · respostas", "WhatsApp · orçamentos"],
      [30, 14, 14, 30, 12, 8, 10, 10, 10, 10, 9, 8, 10, 11, 13, 12, 12, 12], [10, 12, 15]);
    const nums = disparosPorCliente(); const forns = cmFornecedores().flatMap((f) => disparosDoGrupo(f).map((ds) => ({ ds: ds.filter((d) => t.cs.includes(d)), czs: ds.flatMap((d) => listasDoEnvio(f, d)) })).filter((x) => x.ds.length)
      .map((x) => ({ ...recorte({ f, envios: x.ds, czs: x.czs }), rotulo: numsDisparo(nums, f, x.ds[0]).join(" · ") }))).sort((a, b) => b.ultima.localeCompare(a.ultima));
    forns.forEach((f) => { const z = f.cz ? czSomar(f.czs.map(czMetricas)) : null;
      r4.addRow([f.nome, f.chave, f.rotulo, f.produto, f.ultima ? fmtData(f.ultima) : "", f.envios.length, f.s.limpa, f.s.env, f.s.entregues, taxa(f.s.abertos, f.s.entregues), f.s.cliques, taxa(f.s.cliques, f.s.entregues),
        f.resp, f.orc, taxa(f.orc, f.resp), z ? z.enviados : null, z ? z.respostas : null, z ? z.orcamentos : null]); });
    barras(r4, 14, 5, 4 + forns.length, "FF7C3AED");

    /* 5. ColdZap por lista */
    const r5 = wb.addWorksheet("ColdZap"); titulo(r5, "ColdZap (WhatsApp do cold mail) por lista", gerado);
    tabela(r5, 4, ["Fornecedor", "ID do cliente", "Produto", "Data do disparo", "Leads", "Enviados", "Número não existe", "Responderam", "Interessados", "Orçamentos", "% resposta", "% orçamento / resposta"],
      [30, 14, 30, 12, 8, 10, 12, 12, 12, 11, 10, 13], [11, 12]);
    t.zs.forEach((d) => { const m = czMetricas(d);
      r5.addRow([d.empresa, String(d.chave || "").replace(/\.0$/, ""), d.produto || "", d.data ? fmtData(d.data) : "", m.total, m.enviados, m.nao_existe, m.respostas, m.interessados, m.orcamentos, taxa(m.respostas, m.enviados), taxa(m.orcamentos, m.respostas)]); });
    barras(r5, 10, 5, 4 + t.zs.length, "FF0D9488");

    /* 6. Institucional por disparo */
    const r6 = wb.addWorksheet("Institucional"); titulo(r6, "Institucional por disparo", gerado);
    tabela(r6, 4, ["Segmento", "Data do disparo", "Base limpa", "Enviados", "Entregues", "% abertura", "Cliques", "CTR", "Respostas", "Orçamentos", "% orçamento / resposta"], [30, 13, 11, 10, 10, 10, 9, 8, 10, 11, 13], [6, 8, 11]);
    t.is.forEach((d) => { const s = instCalc(d); r6.addRow([d.segmento || d.nome || "", d.data_disparo ? fmtData(d.data_disparo) : "", s.limpa, s.env, s.entregues, taxa(s.abertos, s.entregues), s.cliques, taxa(s.cliques, s.entregues), s.respostas, s.orcamentos, taxa(s.orcamentos, s.respostas)]); });

    /* 7. Reativação por disparo e canal */
    const r7 = wb.addWorksheet("Reativação"); titulo(r7, "Reativação por disparo e canal", gerado);
    tabela(r7, 4, ["Pasta", "Disparo", "Visão", "Enviado em", "Canal", "Enviados", "Responderam", "% resposta", "Interessados", "Orçamentos", "% orçamento / resposta"], [16, 22, 16, 12, 10, 10, 12, 10, 12, 11, 13], [8, 11]);
    t.ds.forEach((d) => { const m = metricasDisparo(d); const p = pastaDe(d)?.nome || ""; const v = VISOES[visaoDe(d)]?.nome || ""; const e = dataEnvio(d) ? fmtData(dataEnvio(d)) : "";
      [["Total", m.geral], ["E-mail", m.email], ["WhatsApp", m.whatsapp]].forEach(([c, x]) => r7.addRow([p, d.nome, v, e, c, x.enviados, x.respostas, taxa(x.respostas, x.enviados), x.interessados, x.pedidos, taxa(x.pedidos, x.respostas)])); });

    const buf = await wb.xlsx.writeBuffer();
    await state.downloads.save({ filename: `Painel de Disparos - dados - ${periodo}.xlsx`, data: new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) });
    if (msg) msg.textContent = "Planilha salva.";
  } catch (e) {
    console.error(e); if (msg) msg.textContent = e?.code === "declined" ? "Download cancelado." : "Não foi possível gerar a planilha agora.";
  }
  btn.disabled = false;
}
/* PDF: usa a impressão do navegador ("Salvar como PDF"), sempre no modo claro e sem o menu e os botões. */
function salvarPdfGeral() {
  const raiz = document.documentElement; const antes = raiz.getAttribute("data-theme");
  raiz.setAttribute("data-theme", "light"); raiz.classList.add("imprimindo");
  const voltar = () => { if (antes) raiz.setAttribute("data-theme", antes); else raiz.removeAttribute("data-theme"); raiz.classList.remove("imprimindo"); };
  addEventListener("afterprint", voltar, { once: true });
  setTimeout(() => window.print(), 60);
}

/* Planilha da campanha no formato padrão do time: aba WhatsApp igual ao modelo (Dia, Nome, Empresa, Celular, O que pediu,
   Mensagem, Abrir conversa, Enviado?, Respondeu?, Orçamento?, Enviado), depois E-mail, E-mail personalizado, Campanha e Textos. */
async function baixarCampanha(id, btn) {
  const d = state.disparos.find((x) => x.id === id); const c = d.campanha || {}; const msg = $("dlMsg"); btn.disabled = true;
  const p = pastaDe(d)?.nome || "";
  try {
    const wb = new ExcelJS.Workbook();
    const larguras = (ws, ls) => ls.forEach((w, i) => { if (w) ws.getColumn(i + 1).width = w; });
    const cabecalho = (ws) => { ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; };
    const doDisparo = state.leads.filter((l) => l.disparo === id);
    if (state.leadsOk) {
      const wa = doDisparo.filter((l) => l.canal === "whatsapp").sort((a, b) => (a.dia || "").localeCompare(b.dia || ""));
      const ws = wb.addWorksheet("WhatsApp");
      ws.addRow(["Dia", "Nome", "Empresa", "Celular", "O que pediu", "Mensagem", "Abrir conversa", "Enviado?", "Respondeu?", "Orçamento?", "Enviado"]);
      cabecalho(ws); larguras(ws, [null, null, 15.6, 14.5, 27.2, 33, 18.4, 13.8, 16.6, 16.2]);
      wa.forEach((l) => {
        const texto = l.whatsapp_msg || "";
        const r = ws.addRow([l.dia || "", l.nome_whatsapp ?? l.nome ?? "", l.empresa_whatsapp || l.empresa || "", l.celular || "", l.pedido_curto || "", texto,
          { text: "Abrir conversa", hyperlink: `https://wa.me/${l.numero_whatsapp || ""}?text=${encodeURIComponent(texto)}` }, null, null, null, null]);
        r.height = 22.5;
        r.getCell(6).alignment = { wrapText: true, vertical: "top" };
        r.getCell(7).font = { color: { argb: "FF1A73E8" }, underline: true };
        r.getCell(1).dataValidation = { type: "list", allowBlank: true, formulae: ['"Dia 1,Dia 2"'] };
        [8, 9, 10].forEach((k) => { r.getCell(k).dataValidation = { type: "list", allowBlank: true, formulae: ['"Sim,Não"'] }; });
      });
      const em = wb.addWorksheet("E-mail");
      em.addRow(["Nome", "Empresa", "E-mail", "Carta", "Classe"]); cabecalho(em); larguras(em, [16, 34, 40, 26, 8]);
      doDisparo.filter((l) => l.canal === "email" && l.carta !== "E-mail personalizado").sort((a, b) => (a.carta || "").localeCompare(b.carta || ""))
        .forEach((l) => em.addRow([l.nome || "", l.empresa || "", l.email || "", l.carta || "", l.classe || ""]));
      const pers = doDisparo.filter((l) => l.carta === "E-mail personalizado");
      if (pers.length) {
        const ep = wb.addWorksheet("E-mail personalizado");
        ep.addRow(["Nome", "Empresa", "E-mail", "Assunto", "Texto", "Enviado?"]); cabecalho(ep); larguras(ep, [14, 24, 34, 40, 90, 11]);
        pers.forEach((l) => { const r = ep.addRow([l.nome || "", l.empresa || "", l.email || "", l.email_assunto || "", l.email_texto || "", null]);
          r.getCell(5).alignment = { wrapText: true, vertical: "top" }; r.getCell(6).dataValidation = { type: "list", allowBlank: true, formulae: ['"Sim,Não"'] }; });
      }
    }
    const ca = wb.addWorksheet("Campanha"); larguras(ca, [26, 110]);
    [["Campo", "Conteúdo"], ["Pasta", p], ["Disparo", d.nome], ["Carta", d.carta || ""], ["Situação", d.enviado_em ? `Enviado em ${fmtData(d.enviado_em)}` : "Preparado, aguardando envio"],
      ["Período da base", d.periodo_inicio ? `${fmtData(d.periodo_inicio)} a ${fmtData(d.periodo_fim)}` : ""], ["Leads", `${d.email || 0} por e-mail · ${d.whatsapp || 0} por WhatsApp`],
      ["Remetente do e-mail", c.remetente_email || ""], ["Quem assina o WhatsApp", c.remetente_whatsapp || ""], ["Variáveis", c.variaveis || ""]].forEach((r) => ca.addRow(r));
    ca.getRow(1).font = { bold: true };
    const tx = wb.addWorksheet("Textos"); larguras(tx, [34, 110]);
    [["Peça", "Texto"], ["Assunto do e-mail", c.assunto || ""], ["E-mail", c.email_texto || ""], ...(c.whatsapp_variantes || []).map((t, i) => [`WhatsApp · modelo ${i + 1}`, t]),
      ["WhatsApp · segunda mensagem (resposta sim)", c.segunda_mensagem || ""], ["WhatsApp · resposta ao não", c.resposta_nao || ""]]
      .forEach((r) => { const row = tx.addRow(r); row.getCell(2).alignment = { wrapText: true, vertical: "top" }; });
    tx.getRow(1).font = { bold: true };
    const buf = await wb.xlsx.writeBuffer();
    await state.downloads.save({ filename: `${p} - ${d.nome} - campanha.xlsx`, data: new Blob([buf]) });
    if (msg) msg.textContent = "Arquivo salvo.";
  } catch (e) {
    if (msg) msg.textContent = e?.code === "declined" ? "Download cancelado." : e?.code === "rate_limited" ? "Já existe um download aguardando confirmação." : "Não foi possível gerar o arquivo agora.";
  } finally { btn.disabled = false; }
}

/* ---------- versão nova ----------
   O GitHub Pages manda o navegador guardar a página por até 10 minutos. O painel compara a versão desta página
   (meta "versao", trocada pelo scripts/nova_versao.py a cada publicação) com o versao.txt publicado, buscado sem cache.
   Ao abrir: se estiver velha, recarrega na hora com "?v=" (endereço novo, sem cache). Com o painel aberto: mostra um aviso. */
const VERSAO = document.querySelector('meta[name="versao"]')?.content || "";
let versaoNova = "";
const irParaVersao = (v) => location.replace(location.pathname + "?v=" + encodeURIComponent(v) + location.hash);
async function conferirVersao(inicio) {
  if (!VERSAO || VERSAO === "0") return;
  let nova = "";
  try { const r = await fetch(`versao.txt?nc=${Date.now()}`, { cache: "no-store" }); if (r.ok) nova = (await r.text()).trim(); } catch (e) { return; }
  if (!nova || nova === VERSAO) return;
  versaoNova = nova;
  const chave = "painel-recarregou-" + nova; let ja = false;
  try { ja = sessionStorage.getItem(chave) === "1"; } catch (e) {}
  const linkDeLogin = /[?&](oobCode|mode|apiKey)=/.test(location.search);
  if (inicio && !ja && !linkDeLogin) { try { sessionStorage.setItem(chave, "1"); } catch (e) {} return irParaVersao(nova); }
  if (!$("avisoVersao")) {
    const d = document.createElement("div"); d.id = "avisoVersao"; d.className = "aviso-versao"; d.setAttribute("role", "status");
    d.innerHTML = `<i class="ti ti-sparkles" aria-hidden="true"></i><span>Saiu uma versão nova do painel.</span><button type="button" class="btn" data-atualizar>Atualizar</button>`;
    document.body.appendChild(d);
  }
}
conferirVersao(true);
setInterval(() => conferirVersao(false), 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) conferirVersao(false); });

/* ---------- modo claro e escuro (a escolha fica guardada neste navegador) ---------- */
const CHAVE_TEMA = "painel-tema";
const temaAtual = () => document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
function rotuloTema() {
  const escuro = temaAtual() === "dark";
  document.querySelectorAll("[data-tema]").forEach((b) => {
    b.innerHTML = `<i class="ti ${escuro ? "ti-sun" : "ti-moon"}" aria-hidden="true"></i><span>${escuro ? "Modo claro" : "Modo escuro"}</span>`;
    b.setAttribute("aria-label", escuro ? "Ativar modo claro" : "Ativar modo escuro");
  });
}
function trocarTema() {
  const novo = temaAtual() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", novo);
  try { localStorage.setItem(CHAVE_TEMA, novo); } catch (e) {}
  rotuloTema();
}
try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", rotuloTema); } catch (e) {}
rotuloTema();
state.vista = lerVista();

/* ---------- eventos ---------- */
document.addEventListener("click", (ev) => {
  const wm = ev.target.closest("[data-wmodo]"); if (wm) return aplicarWModo(wm.dataset.wmodo);
  const cla = ev.target.closest("[data-claude]"); if (cla) return abrirClaude(cla.dataset.claude);
  const clt = ev.target.closest("[data-claude-tipo]"); if (clt) { pedidoAtual.atual = clt.dataset.claudeTipo; pedidoAtual.envio = 0; pedidoAtual.envio2 = null; return preencherClaude(); }
  const clc = ev.target.closest("[data-claude-copiar]"); if (clc) return copiarClaude(clc.dataset.claudeCopiar === "abrir");
  const mta = ev.target.closest("[data-meta]"); if (mta) { state.editMeta = mta.dataset.meta === "editar"; return render(); }
  const iam = ev.target.closest("[data-ia-modo]"); if (iam) { iaModo = iam.dataset.iaModo === "geral" ? "geral" : "claude"; try { localStorage.setItem("painel.ia", iaModo); } catch (e) {} return preencherClaude(); }
  if (ev.target.closest("[data-claude-fechar]")) return $("claudeDlg")?.close();
  const oir = ev.target.closest("[data-orc-ir]");
  if (oir) {
    ir({ tipo: "cm", id: oir.dataset.orcIr });
    const ls = $("orcLinhas"); if (ls) ls.insertAdjacentHTML("beforeend", orcLinha());
    const alvo = document.querySelector(".orc-bloco, .orc-aviso");
    if (alvo) { alvo.scrollIntoView({ block: "start" }); window.scrollBy(0, -16); }
    ls?.lastElementChild?.querySelector("input")?.focus({ preventScroll: true });
    return;
  }
  if (ev.target.closest("[data-conj-add]")) { const ls = $("conjLinhas"); if (ls) { ls.insertAdjacentHTML("beforeend", conjLinha()); ls.lastElementChild.querySelector("input").focus(); $("conjProduto").hidden = false; } return; }
  const cjt = ev.target.closest("[data-conj-tirar]");
  if (cjt) { cjt.closest(".conj-linha").remove(); $("conjProduto").hidden = !document.querySelector("#conjLinhas .conj-linha"); return cmCanaisVivo(); }
  if (ev.target.closest("[data-orc-add]")) { const ls = $("orcLinhas"); if (ls) { ls.insertAdjacentHTML("beforeend", orcLinha()); ls.lastElementChild.querySelector("input").focus(); } if ($("fidOrcForm")) $("fidOrcForm").dataset.sujo = "1"; return; }
  const otr = ev.target.closest("[data-orc-tirar]");
  if (otr) { const l = otr.closest(".orc-linha"); const f = $("cmForm") || $("fidOrcForm"); if (l.dataset.orc && f) f.dataset.orcTirar = [f.dataset.orcTirar, l.dataset.orc].filter(Boolean).join(","); if ($("fidOrcForm")) $("fidOrcForm").dataset.sujo = "1"; l.remove(); return; }
  if (ev.target.closest("[data-tema]")) return trocarTema();
  if (ev.target.closest("[data-atualizar]")) return irParaVersao(versaoNova || VERSAO);
  const rt = ev.target.closest("[data-retorno], [data-retorno-desfazer]"); if (rt) return cmMarcarRetorno(rt.dataset.retorno || rt.dataset.retornoDesfazer, rt.dataset.retorno != null, rt.dataset.retornoCli || "", rt.dataset.retornoSo || "");
  if (ev.target.closest("[data-forn-dois]")) { state.fornDois = !state.fornDois; return renderFornLista(); }
  if (ev.target.closest("[data-retorno-filtro]")) { state.cmRetorno = state.cmRetorno ? "" : "pendente"; return renderFornLista(); }
  const vs = ev.target.closest("[data-vista]");
  if (vs) { state.vista = vs.dataset.vista === "lista" ? "lista" : "caixas"; try { localStorage.setItem(CHAVE_VISTA, state.vista); } catch (e) {} return render(); }
  const gm = ev.target.closest("[data-geral-mes]"); if (gm) { state.geralMes = state.geralMes === gm.dataset.geralMes ? "" : gm.dataset.geralMes; return render(); }
  const gb = ev.target.closest("[data-geral-baixar]"); if (gb) return baixarDadosGeral(gb);
  if (ev.target.closest("[data-geral-pdf]")) return salvarPdfGeral();
  if (ev.target.closest("[data-analise]")) {
    state.verAnalise = !state.verAnalise;
    document.querySelectorAll(".oferta-bloco").forEach((x) => x.classList.toggle("com-analise", state.verAnalise));
    document.querySelectorAll("[data-analise]").forEach((x) => { x.setAttribute("aria-pressed", state.verAnalise ? "true" : "false"); x.innerHTML = rotuloAnalise(); });
    return;
  }
  const cs = ev.target.closest("[data-cz-sel]"); if (cs) return aplicarCzSel(cs.dataset.czSel, cs);
  const fs = ev.target.closest("[data-fid-sel]"); if (fs) return aplicarFidSel(fs.dataset.fidSel === "1");
  const ee = ev.target.closest("[data-enviar-email]"); if (ee) return salvarEnvioEmail(ee.dataset.enviarEmail, ($("dataEnvio")?.value || "").trim(), ee);
  const de = ev.target.closest("[data-desmarcar-envio]");
  if (de) { $("desmarcarBox").innerHTML = `<button type="button" class="btn perigo" data-desmarcar-ok="${esc(de.dataset.desmarcarEnvio)}">Confirmar: desmarcar envio</button> <button type="button" class="btn secundario" data-desmarcar-nao="1">Manter</button>`; return; }
  if (ev.target.closest("[data-desmarcar-nao]")) return render();
  const dok = ev.target.closest("[data-desmarcar-ok]"); if (dok) return salvarEnvioEmail(dok.dataset.desmarcarOk, "", dok, true);
  const dl = ev.target.closest("[data-baixar]"); if (dl) return baixar(dl.dataset.baixar, dl);
  const cp = ev.target.closest("[data-campanha]"); if (cp) return baixarCampanha(cp.dataset.campanha, cp);
  const rl = ev.target.closest("[data-relatorio]"); if (rl) return relatorioMensal(rl);
  const zb = ev.target.closest("[data-czbaixar]"); if (zb) return baixarCz(zb.dataset.czbaixar, zb);
  const ro = ev.target.closest("[data-rolar]");
  if (ro) { const alvo = document.getElementById(ro.dataset.rolar); if (alvo) alvo.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); return; }
  const fa = ev.target.closest("[data-fid-apagar]");
  if (fa) { $("fidApagarBox").innerHTML = `<button type="button" class="btn perigo" data-fid-apagar-ok="${esc(fa.dataset.fidApagar)}">Confirmar exclusão</button> <button type="button" class="btn secundario" data-fid-apagar-nao="${esc(fa.dataset.fidApagar)}">Manter</button>`; return; }
  const fan = ev.target.closest("[data-fid-apagar-nao]");
  if (fan) { $("fidApagarBox").innerHTML = `<button type="button" class="btn secundario" data-fid-apagar="${esc(fan.dataset.fidApagarNao)}">Excluir disparo</button>`; return; }
  const fao = ev.target.closest("[data-fid-apagar-ok]"); if (fao) return apagarFid(fao.dataset.fidApagarOk, fao);
  const za = ev.target.closest("[data-cz-apagar]");
  if (za) { const n = state.czLeads.filter((l) => l.disparo === za.dataset.czApagar).length;
    $("czApagarBox").innerHTML = `<button type="button" class="btn perigo" data-cz-apagar-ok="${esc(za.dataset.czApagar)}">Confirmar: excluir a lista e os ${n} lead(s)</button> <button type="button" class="btn secundario" data-cz-apagar-nao="${esc(za.dataset.czApagar)}">Manter</button>`; return; }
  const zan = ev.target.closest("[data-cz-apagar-nao]");
  if (zan) { $("czApagarBox").innerHTML = `<button type="button" class="btn secundario" data-cz-apagar="${esc(zan.dataset.czApagarNao)}">Excluir lista</button>`; return; }
  const zao = ev.target.closest("[data-cz-apagar-ok]"); if (zao) return apagarCzLista(zao.dataset.czApagarOk, zao);
  const ca = ev.target.closest("[data-cm-apagar]");
  if (ca) { $("cmApagarBox").innerHTML = `<button type="button" class="btn perigo" data-cm-apagar-ok="${esc(ca.dataset.cmApagar)}">Confirmar exclusão</button> <button type="button" class="btn secundario" data-cm-apagar-nao="${esc(ca.dataset.cmApagar)}">Manter</button>`; return; }
  const can = ev.target.closest("[data-cm-apagar-nao]");
  if (can) { $("cmApagarBox").innerHTML = `<button type="button" class="btn secundario" data-cm-apagar="${esc(can.dataset.cmApagarNao)}">Excluir envio</button>`; return; }
  const cao = ev.target.closest("[data-cm-apagar-ok]"); if (cao) return apagarCm(cao.dataset.cmApagarOk, cao);
  const ap = ev.target.closest("[data-apagar]");
  if (ap) { $("apagarBox").innerHTML = `<button type="button" class="btn perigo" data-apagar-ok="${esc(ap.dataset.apagar)}">Confirmar exclusão</button> <button type="button" class="btn secundario" data-apagar-nao="${esc(ap.dataset.apagar)}">Manter</button>`; return; }
  const apn = ev.target.closest("[data-apagar-nao]");
  if (apn) { $("apagarBox").innerHTML = `<button type="button" class="btn secundario" data-apagar="${esc(apn.dataset.apagarNao)}">Excluir disparo</button>`; return; }
  const apok = ev.target.closest("[data-apagar-ok]"); if (apok) return apagarInst(apok.dataset.apagarOk, apok);
  const b = ev.target.closest("[data-ir]"); if (!b) { const bl = ev.target.closest("[data-bloco]"); if (bl) alternarBloco(bl.dataset.bloco); return; }
  const i = b.dataset.ir.indexOf(":");
  const env = b.dataset.env;
  ir(i < 0 ? { tipo: b.dataset.ir } : { tipo: b.dataset.ir.slice(0, i), id: b.dataset.ir.slice(i + 1) });
  const alvo = env && document.getElementById("env-" + env); if (alvo) { alvo.classList.add("destaque"); alvo.scrollIntoView({ block: "start" }); }
});
document.addEventListener("submit", (ev) => { if (ev.target.id === "instForm") { ev.preventDefault(); salvarInst(ev.target); } if (ev.target.id === "cmForm") { ev.preventDefault(); salvarCm(ev.target); } if (ev.target.id === "fidOrcForm") { ev.preventDefault(); salvarFidOrc(ev.target); } if (ev.target.id === "fidForm") { ev.preventDefault(); salvarFid(ev.target); } if (ev.target.id === "czForm") { ev.preventDefault(); salvarCzForm(ev.target); } if (ev.target.id === "metaForm") { ev.preventDefault(); salvarMeta(ev.target); } });
document.addEventListener("toggle", (ev) => { if (ev.target.id === "leadsDet") state.leadsAberto = ev.target.open;
  if (ev.target.matches?.("details.fid-orc")) state.fidOrcAberto = ev.target.open ? ev.target.dataset.disparo : ""; }, true);
document.addEventListener("paste", (ev) => {
  const inp = ev.target.closest?.(".orc-linha input"); if (!inp) return;
  const txt = (ev.clipboardData?.getData("text") || "").replace(/\r/g, "");
  if (!/[\t\n]/.test(txt.trim())) return;
  ev.preventDefault(); if ($("fidOrcForm")) $("fidOrcForm").dataset.sujo = "1";
  const ini = Math.max(0, ORC_CAMPOS.findIndex(([k]) => k === inp.dataset.oc));
  const linhas = txt.split("\n").filter((l) => l.trim() && !/^\s*data\s*\t\s*id/i.test(l));
  let linha = inp.closest(".orc-linha");
  linhas.forEach((l, n) => {
    if (n > 0) { $("orcLinhas").insertAdjacentHTML("beforeend", orcLinha()); linha = $("orcLinhas").lastElementChild; }
    l.split("\t").forEach((val, j) => { const c = ORC_CAMPOS[ini + j]; const el = c && linha.querySelector(`[data-oc="${c[0]}"]`);
      if (el) el.value = c[2] === "date" ? czData(val) || "" : c[2] === "canal" ? (/whats|zap/i.test(val) ? "whatsapp" : "") : c[2] === "select" ? el.value : val.trim(); });
  });
});
document.addEventListener("input", (ev) => {
  const fo = ev.target.closest?.("#fidOrcForm"); if (fo) fo.dataset.sujo = "1";
  if (ev.target.id === "busca") { state.busca = ev.target.value; renderLeadsSomente(); }
  if (ev.target.id === "czbusca") { state.busca = ev.target.value; renderCzLeads(); }
  if (ev.target.id === "cmBusca") { state.cmBusca = ev.target.value; state.blocosFechados.clear(); renderCmLista(); }
  if (ev.target.id === "fornBusca") { state.fornBusca = ev.target.value; state.blocosFechados.clear(); renderFornLista(); }
  if (ev.target.id === "czBuscaLista") { state.czBuscaLista = ev.target.value; renderCzLista(); }
  if (ev.target.id === "instBusca") { state.instBusca = ev.target.value; renderInstLista(); }
  if (ev.target.id === "orcBusca") { state.orcBusca = ev.target.value; renderOrcLista(); }
  if (ev.target.id === "z_padrao" && state.czUp) { state.czUp.padrao = ev.target.value; czRenderResumo(); }
  if (["c_base_limpa", "c_chave", "c_enviados", "c_base_ab"].includes(ev.target.id) || ev.target.dataset?.cj === "chave") cmCanaisVivo(ev.target);
  if (["f_visao", "f_pasta", "f_segmento", "f_periodo_inicio", "f_periodo_fim"].includes(ev.target.id)) fidBasesVivo();
});
/* Planilha do ColdZap: arrastar o arquivo para a caixa. Fora da caixa, o arquivo solto não abre no lugar do painel. */
["dragenter", "dragover"].forEach((t) => document.addEventListener(t, (ev) => {
  if (!$("czForm")) return; ev.preventDefault();
  const z = ev.target.closest?.("#czDrop"); if (z) z.classList.add("sobre"); else $("czDrop")?.classList.remove("sobre");
}));
document.addEventListener("dragleave", (ev) => { const z = ev.target.closest?.("#czDrop"); if (z && !z.contains(ev.relatedTarget)) z.classList.remove("sobre"); });
document.addEventListener("drop", (ev) => {
  if (!$("czForm")) return; ev.preventDefault(); $("czDrop")?.classList.remove("sobre");
  if (ev.target.closest?.("#czDrop")) { const f = ev.dataTransfer?.files?.[0]; if (f) czLerArquivo(f); }
});
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (["orcMes", "orcCanal", "orcFrente"].includes(el.id)) { state[el.id] = el.value; return render(); }
  if (el.id === "gMes") { state.gMes = el.value; return render(); }
  if (el.id === "gFrente") { state.gFrente = el.value; state.gCanal = ""; return render(); }
  if (el.id === "gCanal") { state.gCanal = el.value; return render(); }
  if (el.id === "claudeEnvio") { pedidoAtual.envio = +el.value || 0; return preencherClaude(); }
  if (el.id === "claudeEnvio2") { pedidoAtual.envio2 = +el.value || 0; return preencherClaude(); }
  if (el.id === "z_arquivo") { const f = el.files?.[0]; el.value = ""; return czLerArquivo(f); }
  if (el.id === "z_folha" && state.czUp?.wb) { state.czUp.folha = el.value; czCarregarFolha(); const b = $("czPrevia"); if (b) b.innerHTML = czPreviaHtml(); return; }
  if (el.dataset.czmap && state.czUp?.mapa) { state.czUp.mapa[el.dataset.czmap] = el.value; return czRenderResumo(); }
  if (el.id === "z_cm") { const fo = cmFornecedores().find((x) => x.k === el.value); if (fo) [["empresa", fo.empresa], ["chave", fo.chave], ["produto", fo.produto], ["solicitante", fo.solicitante], ...Object.entries(cmArvUltima(fo))].forEach(([k, val]) => { const i = $("z_" + k); if (i) i.value = val || ""; }); return; }
  if (el.id === "fCanal") { state.canal = el.value; return renderLeadsSomente(); }
  if (el.id === "fStatus") { state.status = el.value; return renderLeadsSomente(); }
  if (el.id === "fEnvio") { state.envio = el.value; return renderCzLeads(); }
  if (el.id === "fCzStatus") { state.status = el.value; return renderCzLeads(); }
  if (el.id === "czSelTodos" || el.id === "czSelTh") { czFiltrados(czRotaId()).forEach((l) => (el.checked ? state.czSel.add(l._id) : state.czSel.delete(l._id))); return atualizarSel(); }
  if (el.dataset.czsel) { if (el.checked) state.czSel.add(el.dataset.czsel); else state.czSel.delete(el.dataset.czsel); return atualizarSel(); }
  if (el.id === "fidSelTodos" || el.id === "fidSelTh") { fidWhats(fidFiltrados(state.rota.id)).forEach((x) => (el.checked ? state.fidSel.add(x) : state.fidSel.delete(x))); return atualizarFidSel(); }
  if (el.dataset.fidsel) { if (el.checked) state.fidSel.add(el.dataset.fidsel); else state.fidSel.delete(el.dataset.fidsel); return atualizarFidSel(); }
  if (el.id === "instMes") { state.instMes = el.value; return render(); }
  if (el.id === "cmMes") { state.cmMes = el.value; return render(); }
  if (el.id === "fornMes") { state.fornMes = el.value; return render(); }
  if (el.id === "czMes") { state.czMes = el.value; return render(); }
  if (el.id === "fidMes") { state.fidMes = el.value; return render(); }
  if (el.id === "geralMes") { state.geralMes = el.value; return render(); }
  if (el.id === "f_visao") { const c = $("campoSeg"); if (c) c.hidden = el.value !== "necessidade"; const cp = $("campoPasta"); if (cp) cp.hidden = el.value === "necessidade"; const cn = $("campoPastaNova"); if (cn) cn.hidden = el.value === "necessidade" || $("f_pasta")?.value !== "__novo"; fidBasesVivo(); return; }
  if (el.id === "f_pasta") { const cn = $("campoPastaNova"); if (cn) { cn.hidden = el.value !== "__novo"; if (!cn.hidden) $("f_pasta_nova")?.focus(); }
    const nm = $("f_nome"); if (nm && !$("fidForm")?.dataset.id && /^Disparo \d+$/.test(nm.value.trim())) nm.value = `Disparo ${state.disparos.filter((x) => visaoDe(x) === "produto" && x.pasta === el.value).length + 1}`; }
  if (["f_pasta", "f_periodo_inicio", "f_periodo_fim"].includes(el.id)) return fidBasesVivo();
  if (el.dataset.bm) return salvarBm(el);
  if (el.dataset.ret) return salvarRet(el);
  const trz = el.closest("tr[data-cz]");
  if (trz && el.dataset.cf === "orc_para") return salvarCz(trz.dataset.cz, "orc_para", [...trz.querySelectorAll('[data-cf="orc_para"]:checked')].map((x) => x.value), el);
  if (trz && el.dataset.cf && el.dataset.cf !== "obs") {
    const valor = el.type === "checkbox" ? el.checked : el.dataset.cf === "orc_id" ? el.value.trim()
      : el.dataset.cf === "orc_qtd" ? (el.value === "" ? null : Math.max(1, Math.round(+el.value) || 1)) : el.value;
    if ((el.dataset.cf === "orcamento" && valor) || (el.dataset.cf === "orc_id" && soDig(valor))) {
      const l = state.czLeads.find((x) => x._id === trz.dataset.cz);
      if (l && !czSemRepetido(l, el.dataset.cf === "orc_id" ? valor : "")) { if (el.type === "checkbox") el.checked = false; else el.value = l.orc_id || idDoLead(l); return; }
    }
    if (el.dataset.cf === "status") el.className = "st-" + valor;
    if (el.dataset.cf === "envio") el.className = "env-" + valor;
    return salvarCz(trz.dataset.cz, el.dataset.cf, valor, el).then(() => {
      const l = state.czLeads.find((x) => x._id === trz.dataset.cz); const q = trz.querySelector('[data-cf="orc_qtd"]');
      if (l && q && (el.dataset.cf === "orc_qtd" || el.dataset.cf === "orc_id")) q.value = nOrcLead(l);
    });
  }
  const tr = el.closest("tr[data-id]"); if (!tr || !el.dataset.f || el.dataset.f === "obs") return;
  const valor = el.type === "checkbox" ? el.checked : el.value;
  if (el.dataset.f === "status") el.className = "st-" + valor;
  salvar(tr.dataset.id, el.dataset.f, valor, el);
});
document.addEventListener("focusout", (ev) => {
  const el = ev.target;
  if (el.dataset?.cf === "obs") {
    const tr = el.closest("tr[data-cz]"); const l = tr && state.czLeads.find((x) => x._id === tr.dataset.cz);
    if (l && (l.obs || "") !== el.value) salvarCz(tr.dataset.cz, "obs", el.value, el);
    return;
  }
  if (el.dataset?.f !== "obs") return;
  const tr = el.closest("tr[data-id]"); const l = state.leads.find((x) => x._id === tr.dataset.id);
  if (l && (l.obs || "") !== el.value) salvar(tr.dataset.id, "obs", el.value, el);
});
window.addEventListener("popstate", (ev) => { if (!iniciado) return; prepararRota(rotaDoHash()); render(); const y = ev.state?.y || 0; requestAnimationFrame(() => window.scrollTo(0, y)); });
window.addEventListener("hashchange", () => { if (!iniciado) return; const r = rotaDoHash(); if (hashDe(r) !== hashDe(state.rota)) { state.rota = r; render(); } });

/* ---------- login e dados (Firebase) ----------
   O time entra com o e-mail da empresa (conta Microsoft): recebe um link de acesso no Outlook.
   A dona do projeto entra com a conta Google. Quem está na coleção "operadores" vê os leads e marca as
   respostas; o resto da empresa vê só os números. As mesmas regras valem no banco (firestore.rules). */
const downloadLocal = {
  save: async ({ filename, data }) => {
    const url = URL.createObjectURL(data); const a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};
const CHAVE_EMAIL = "painel-email-login";
const lerEmail = () => { try { return localStorage.getItem(CHAVE_EMAIL) || ""; } catch (e) { return ""; } };
const guardarEmail = (v) => { try { if (v) localStorage.setItem(CHAVE_EMAIL, v); else localStorage.removeItem(CHAVE_EMAIL); } catch (e) {} };
const limparUrl = () => { try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {} };
let assinaturas = []; let avisoLogin = "";
const ladoLogin = () => `<div class="login-lado">
    <div class="marca"><span class="logo-redonda" role="img" aria-label="Soluções Industriais"></span><span class="sep" aria-hidden="true"></span><div><b>Growth</b><span>Disparos</span></div></div>
    <div style="display:grid;gap:8px"><h1>Painel de Disparos · Growth</h1><p>Os disparos do Growth em um só lugar: a estratégia, os resultados de cada frente e a marcação das respostas, ao vivo.</p></div>
    <ul>
      <li><i class="ti ti-refresh" aria-hidden="true"></i><span><b>Reativação</b>Por produto e por segmento</span></li>
      <li><i class="ti ti-building" aria-hidden="true"></i><span><b>Institucional</b>Cartas por segmento</span></li>
      <li><i class="ti ti-mail-forward" aria-hidden="true"></i><span><b>Cold mail</b>Carta por fornecedor</span></li>
      <li><i class="ti ti-brand-whatsapp" aria-hidden="true"></i><span><b>ColdZap</b>WhatsApp do cold mail</span></li>
    </ul></div>`;
function telaLogin(msg, ok) {
  const dominio = String(window.DOMINIO_EMPRESA || "");
  document.body.classList.add("sem-menu");
  cab("Painel de Disparos · Growth", ""); $("abas").innerHTML = ""; $("crumbs").innerHTML = ""; $("conta").hidden = true; $("aovivo").hidden = true;
  $("view").innerHTML = `<div class="login">${ladoLogin()}
    <div class="login-form-lado">
      <div style="display:grid;gap:6px"><h2 style="font-size:20px">Entrar</h2>
      <p class="note" style="font-size:14px">Digite o seu e-mail da empresa. Você recebe um link de acesso no Outlook: abra o link neste mesmo computador e pronto.</p></div>
      <form id="formLink" class="login-form" novalidate>
        <label class="campo" for="loginEmail">E-mail da empresa<input type="email" id="loginEmail" autocomplete="email" placeholder="nome@${esc(dominio)}" value="${esc(lerEmail())}"></label>
        <button type="submit" class="btn" id="enviarLink"><i class="ti ti-mail-forward" aria-hidden="true"></i>Receber link de acesso</button>
      </form>
      ${msg ? `<p class="status-line${ok ? "" : " err"}" role="${ok ? "status" : "alert"}">${esc(msg)}</p>` : ""}
      <div class="ou">ou</div>
      <p class="note">Administração do painel: <button type="button" class="linkbtn" id="entrarGoogle">entrar com Google</button></p>
      <button type="button" class="linkbtn tema-login" data-tema aria-label="Alternar entre modo claro e escuro"></button>
    </div></div>`;
  rotuloTema();
}
function telaConfirmarEmail(msg) {
  document.body.classList.add("sem-menu");
  cab("Painel de Disparos · Growth", ""); $("abas").innerHTML = ""; $("crumbs").innerHTML = ""; $("conta").hidden = true; $("aovivo").hidden = true;
  $("view").innerHTML = `<div class="login">${ladoLogin()}
    <div class="login-form-lado">
      <div style="display:grid;gap:6px"><h2 style="font-size:20px">Confirme o seu e-mail</h2>
      <p class="note" style="font-size:14px">O link foi aberto num navegador diferente do que pediu o acesso. Digite o mesmo e-mail que recebeu o link para terminar.</p></div>
      <form id="formConfirma" class="login-form" novalidate>
        <label class="campo" for="confEmail">E-mail<input type="email" id="confEmail" autocomplete="email"></label>
        <button type="submit" class="btn">Entrar</button>
      </form>
      ${msg ? `<p class="status-line err" role="alert">${esc(msg)}</p>` : ""}
    </div></div>`;
}
function limparDados() {
  assinaturas.forEach((parar) => { try { parar(); } catch (e) {} }); assinaturas = [];
  iniciado = false;
  Object.assign(state, { pastas: [], estrategia: null, disparos: [], leads: [], bases: {}, inst: [], cm: [], cz: [], czFid: [], czLeads: [], carregado: {}, czSel: new Set(), fidSel: new Set(), leadsOk: false, czOk: false, orcs: [], orcOk: false, orcErro: false, podeEditar: false });
}
(function () {
  const cfg = window.FIREBASE_CONFIG || {};
  if (!window.firebase || !cfg.projectId) {
    $("view").innerHTML = `<div class="empty">O painel ainda não está ligado ao banco de dados. Preencha o arquivo firebase-config.js, como explica o README.</div>`;
    return;
  }
  firebase.initializeApp(cfg);
  const auth = firebase.auth(); db = firebase.firestore();
  state.downloads = downloadLocal;
  const dominio = String(window.DOMINIO_EMPRESA || "").toLowerCase();
  /* Outros domínios da empresa que podem pedir o link de acesso (contas Microsoft com o endereço padrão do tenant).
     Quem entra por eles só acessa o painel se estiver cadastrado como operador: as regras do banco continuam iguais. */
  const dominiosLink = [dominio, "solucind.onmicrosoft.com"].filter(Boolean);

  /* Login pelo link que chega no e-mail */
  let linkPendente = auth.isSignInWithEmailLink(location.href);
  const erroLink = (e) => (e && (e.code === "auth/invalid-action-code" || e.code === "auth/expired-action-code") ? "Este link já foi usado ou expirou. Peça um novo abaixo."
    : e && e.code === "auth/invalid-email" ? "Esse não é o e-mail que recebeu o link." : "Não foi possível entrar com esse link. Peça um novo abaixo.");
  async function concluirLink(email) {
    $("view").innerHTML = `<div class="empty">Entrando…</div>`;
    try { await auth.signInWithEmailLink(email, location.href); guardarEmail(email); linkPendente = false; limparUrl(); }
    catch (e) { if (e && e.code === "auth/invalid-email") return telaConfirmarEmail(erroLink(e)); linkPendente = false; limparUrl(); telaLogin(erroLink(e)); }
  }

  document.addEventListener("submit", async (ev) => {
    if (ev.target.id === "formLink") {
      ev.preventDefault();
      const email = $("loginEmail").value.trim().toLowerCase();
      if (!dominiosLink.some((d) => email.endsWith("@" + d))) return telaLogin(`Use o seu e-mail @${dominio}.`);
      const btn = $("enviarLink"); btn.disabled = true;
      try {
        await auth.sendSignInLinkToEmail(email, { url: location.origin + location.pathname, handleCodeInApp: true });
        guardarEmail(email);
        telaLogin(`Enviamos o link para ${email}. Abra o e-mail no Outlook e clique em entrar. Se não aparecer em alguns minutos, olhe a caixa de spam.`, true);
      } catch (e) {
        telaLogin(e && e.code === "auth/quota-exceeded" ? "O limite de links de acesso de hoje acabou. Tente amanhã ou fale com a responsável pelo painel."
          : e && e.code === "auth/unauthorized-continue-uri" ? "Este endereço do painel ainda não foi autorizado no Firebase. Avise a responsável pelo painel."
          : "Não foi possível enviar o link agora. Tente de novo em alguns minutos.");
      }
    }
    if (ev.target.id === "formConfirma") {
      ev.preventDefault();
      const email = $("confEmail").value.trim().toLowerCase();
      if (email) concluirLink(email);
    }
  });

  document.addEventListener("click", async (ev) => {
    if (ev.target.closest("#entrarGoogle")) {
      const prov = new firebase.auth.GoogleAuthProvider();
      prov.setCustomParameters({ prompt: "select_account" });
      try { await auth.signInWithPopup(prov); }
      catch (e) {
        if (e && (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request")) return;
        telaLogin(e && e.code === "auth/popup-blocked" ? "O navegador bloqueou a janela de login. Libere pop-ups para este site e tente de novo." : "Não foi possível entrar. Tente de novo.");
      }
    }
    if (ev.target.closest("#sair")) auth.signOut();
  });

  auth.onAuthStateChanged(async (u) => {
    limparDados();
    if (!u) {
      if (linkPendente) { const guardado = lerEmail(); return guardado ? concluirLink(guardado) : telaConfirmarEmail(); }
      const m = avisoLogin; avisoLogin = ""; return telaLogin(m);
    }
    const email = String(u.email || "").toLowerCase();
    $("view").innerHTML = `<div class="empty">Carregando o painel…</div>`;
    let operador = false;
    try { operador = (await db.collection("operadores").doc(email).get()).exists; } catch (e) { operador = false; }
    const daEmpresa = !!dominio && email.endsWith("@" + dominio) && u.emailVerified;
    if (!daEmpresa && !operador) {
      avisoLogin = `A conta ${email} não tem acesso a este painel. Entre com o seu e-mail @${dominio}.`;
      return auth.signOut();
    }
    state.podeEditar = operador;
    document.body.classList.remove("sem-menu");
    $("conta").hidden = false; $("contaEmail").textContent = email;
    $("contaPapel").textContent = operador ? "Operação · vê e marca" : "Leitura · vê os números";
    $("contaAvatar").textContent = (email.split("@")[0].match(/[a-z]/gi) || ["?"]).slice(0, 2).join("").toUpperCase();
    abas();

    const limite = setTimeout(() => { if (!iniciado) $("view").innerHTML = `<div class="empty">Os dados do painel não carregaram. Recarregue a página para tentar de novo.</div>`; }, 10000);
    const chegou = (k) => {
      state.carregado[k] = true;
      $("aovivo").hidden = false;
      $("aovivoTxt").textContent = `Ao vivo · atualizado às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
      if (!iniciado && state.carregado.pastas && state.carregado.disparos) { iniciado = true; clearTimeout(limite); state.rota = rotaDoHash(); render(); }
      else atualizar();
    };
    const ouvir = (col, ok, erro) => assinaturas.push(db.collection(col).onSnapshot(ok, erro));
    ouvir("bases", (s) => { state.bases = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); }, () => {});
    /* Documentos com id iniciado por "_" guardam configuração (ex.: _estrategia) e não são pastas de produto. */
    ouvir("pastas", (s) => {
      const docs = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      state.pastas = docs.filter((p) => !p.id.startsWith("_"));
      state.estrategia = docs.find((p) => p.id === "_estrategia") || null;
      state.metas = docs.find((p) => p.id === "_metas") || null;
      chegou("pastas");
    }, () => chegou("pastas"));
    ouvir("disparos", (s) => { state.disparos = s.docs.map((d) => ({ id: d.id, ...d.data() })); chegou("disparos"); }, () => chegou("disparos"));
    ouvir("leads", (s) => { state.leads = s.docs.map((d) => ({ _id: d.id, ...d.data() })); state.leadsOk = state.leads.length > 0; chegou("leads"); }, () => { state.leadsOk = false; chegou("leads"); });
    ouvir("institucional", (s) => { const docs = s.docs.map((d) => ({ id: d.id, ...d.data() })); state.inst = docs.filter((d) => d.frente !== "coldmail"); state.cm = docs.filter((d) => d.frente === "coldmail"); chegou("inst"); }, () => chegou("inst"));
    /* Listas com fid_disparo são o WhatsApp de um disparo da Reativação: ficam fora da frente ColdZap. */
    ouvir("coldzap", (s) => { const ts = s.docs.map((d) => ({ id: d.id, ...d.data() })); state.cz = ts.filter((d) => !d.fid_disparo); state.czFid = ts.filter((d) => d.fid_disparo); chegou("cz"); }, () => chegou("cz"));
    ouvir("orcamentos", (s) => { state.orcs = s.docs.map((d) => ({ _id: d.id, ...d.data() })); state.orcOk = true; state.orcErro = false; chegou("orc"); }, () => { state.orcOk = false; state.orcErro = true; chegou("orc"); });
    ouvir("coldzap_leads", (s) => { state.czLeads = s.docs.map((d) => ({ _id: d.id, ...d.data() })); state.czOk = true; chegou("czl"); }, () => { state.czOk = false; chegou("czl"); });
  });
})();
