(async () => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cfg = await (await fetch('/api/config')).json();
  const sb = supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  let secAtual = 'visao', dados = {};

  async function api(path) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(path, { headers: { Authorization: 'Bearer ' + session.access_token } });
    if (!r.ok) throw new Error((await r.json()).erro || r.status);
    return r.json();
  }
  function periodo() {
    const h = new Date(), p = $('#sel-periodo').value, f = d => d.toISOString().slice(0, 10);
    if (p === 'ano') return [`${h.getFullYear()}-01-01`, `${h.getFullYear()}-12-31`];
    const m = p === 'mes_anterior' ? h.getMonth() - 1 : h.getMonth();
    return [f(new Date(h.getFullYear(), m, 1)), f(new Date(h.getFullYear(), m + 1, 0))];
  }
  const tabela = (cols, linhas) => `<table><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${
    linhas.map(l => `<tr>${cols.map(c => `<td>${c[2] ? c[2](l[c[0]]) : esc(l[c[0]])}</td>`).join('')}</tr>`).join('') ||
    `<tr><td colspan="${cols.length}">Sem registros.</td></tr>`}</tbody></table>`;

  const render = {
    async visao() {
      const [a, b] = periodo(), d = await api(`/api/visao?dt_ini=${a}&dt_fim=${b}`);
      dados.visao = [d];
      const c = (v, l, cls = '') => `<div class="card"><div class="v ${cls}">${v}</div><div class="l">${l}</div></div>`;
      $('#sec-visao').innerHTML = `<div class="cards">${c(d.clientes_ativos, 'Clientes ativos')}${c(d.obrigacoes_total, 'Obrigações no período')}${c(d.obrigacoes_pendentes, 'Pendentes')}${c(d.obrigacoes_atrasadas, 'Atrasadas', 'red')}${c(d.obrigacoes_entregues, 'Entregues')}</div>`;
    },
    async clientes() {
      dados.clientes = await api('/api/clientes');
      $('#sec-clientes').innerHTML = tabela([['razao_social', 'Razão social'], ['cnpj', 'CNPJ'], ['regime', 'Regime'], ['honorario', 'Honorário'], ['ativo', 'Ativo', v => v ? 'Sim' : 'Não']], dados.clientes);
    },
    async obrigacoes() {
      dados.obrigacoes = await api('/api/obrigacoes');
      $('#sec-obrigacoes').innerHTML = tabela([['nome', 'Obrigação'], ['cliente_id', 'Cliente'], ['vencimento', 'Vencimento'], ['status', 'Status', v => `<span class="tag ${esc(v)}">${esc(v)}</span>`]], dados.obrigacoes);
    },
  };
  const titulos = { visao: 'Visão Geral', clientes: 'Clientes', obrigacoes: 'Obrigações' };

  async function abrir(sec) {
    secAtual = sec;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.sec === sec));
    document.querySelectorAll('.sec').forEach(s => s.classList.toggle('ativa', s.id === 'sec-' + sec));
    $('#titulo').textContent = titulos[sec];
    try { await render[sec](); } catch (e) { $('#sec-' + sec).innerHTML = `<p class="login-err">${esc(e.message)}</p>`; }
  }
  async function entrar() {
    $('#login-screen').style.display = 'none'; $('#app').style.display = 'flex';
    try { const p = await api('/api/me'); $('#usuario').textContent = `${p.nome} · ${p.papel}`; } catch {}
    abrir(secAtual);
  }

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithPassword({ email: $('#inp-email').value, password: $('#inp-senha').value });
    if (error) $('#login-err').textContent = 'E-mail ou senha inválidos.'; else entrar();
  });
  $('#nav').addEventListener('click', e => e.target.dataset.sec && abrir(e.target.dataset.sec));
  $('#sel-periodo').addEventListener('change', () => abrir(secAtual));
  $('#btn-atualizar').addEventListener('click', () => abrir(secAtual));
  $('#btn-csv').addEventListener('click', () => exportarCSV(dados[secAtual], secAtual));
  $('#btn-sair').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });

  const { data: { session } } = await sb.auth.getSession();
  if (session) entrar();
})();
