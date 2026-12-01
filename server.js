const express = require('express');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_ANON_KEY, PORT = 3000 } = process.env;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn('Defina SUPABASE_URL e SUPABASE_ANON_KEY (veja .env.example)');
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json());
app.use(rateLimit({ windowMs: 60_000, limit: 300 }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) => res.send('ok'));

// Páginas
app.get(['/contabil', '/contabil/'], (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'contabil.html')));
app.get('/', (_req, res) => res.redirect('/contabil'));

// Config pública para o front (só a chave anon, que é pública por design)
app.get('/api/config', (_req, res) =>
  res.json({ supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY }));

// Cliente Supabase "em nome do usuário": o RLS do banco decide o que ele vê
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ erro: 'não autenticado' });
  req.db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  next();
}

app.get('/api/me', auth, async (req, res) => {
  const { data, error } = await req.db.from('perfis').select('*').maybeSingle();
  if (error) return res.status(400).json({ erro: error.message });
  res.json(data);
});

app.get('/api/visao', auth, async (req, res) => {
  const { dt_ini, dt_fim } = req.query;
  const [clientes, obrigacoes] = await Promise.all([
    req.db.from('clientes').select('id,ativo'),
    req.db.from('obrigacoes').select('id,status,vencimento')
      .gte('vencimento', dt_ini || '1900-01-01').lte('vencimento', dt_fim || '2999-12-31'),
  ]);
  if (clientes.error || obrigacoes.error)
    return res.status(400).json({ erro: (clientes.error || obrigacoes.error).message });
  const o = obrigacoes.data;
  res.json({
    clientes_ativos: clientes.data.filter(c => c.ativo).length,
    obrigacoes_total: o.length,
    obrigacoes_pendentes: o.filter(x => x.status === 'pendente').length,
    obrigacoes_atrasadas: o.filter(x => x.status === 'pendente' && x.vencimento < new Date().toISOString().slice(0, 10)).length,
    obrigacoes_entregues: o.filter(x => x.status === 'entregue').length,
  });
});

for (const tabela of ['clientes', 'obrigacoes']) {
  const ordem = tabela === 'clientes' ? 'razao_social' : 'vencimento';
  app.get(`/api/${tabela}`, auth, async (req, res) => {
    const { data, error } = await req.db.from(tabela).select('*').order(ordem).limit(1000);
    if (error) return res.status(400).json({ erro: error.message });
    res.json(data);
  });
  app.post(`/api/${tabela}`, auth, async (req, res) => {
    const { data, error } = await req.db.from(tabela).insert(req.body).select().single();
    if (error) return res.status(400).json({ erro: error.message });
    res.status(201).json(data);
  });
}

app.listen(PORT, () => console.log(`Rodando na porta ${PORT}`));

// Mantém o serviço acordado no Render (o plano grátis dorme após 15 min sem tráfego):
// a cada 30 s o servidor chama o próprio /health pela URL pública.
const SELF_URL = process.env.RENDER_EXTERNAL_URL;
if (SELF_URL) setInterval(() => fetch(`${SELF_URL}/health`).catch(() => {}), 30_000);
