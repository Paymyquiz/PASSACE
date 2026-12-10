// Passa CE – servidor (Node 18+). Única dependência: pg (só usada quando há DATABASE_URL).
// Rodar: node server.js   |   Render: Start Command = node server.js
// Variáveis no Render (Environment): DATABASE_URL = conexão do Supabase (NUNCA no código)
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const QUESTIONS_FILE = path.join(__dirname, 'data', 'questions.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

// ---------- Questões ----------
let questions = [];
let questionIds = new Set();
function loadQuestions() {
  try {
    questions = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf8'));
    questionIds = new Set(questions.map((q) => q.id));
    console.log(`[passa-ce] ${questions.length} questões carregadas`);
  } catch (err) {
    console.error('[passa-ce] Erro ao ler data/questions.json:', err.message);
    questions = [];
  }
}
loadQuestions();

// ---------- Limites por IP ----------
const buckets = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now();
  if (buckets.size > 20000) buckets.clear(); // teto de memória contra IPs inventados
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  hits.push(now);
  buckets.set(key, hits);
  return hits.length > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, hits] of buckets) if (!hits.some((t) => now - t < 3600000)) buckets.delete(k);
}, 600000).unref();

// ---------- Senhas (scrypt, embutido no Node) ----------
// No máximo 4 cálculos de senha ao mesmo tempo (cada um usa ~16 MB e dezenas de ms)
let scryptRunning = 0;
const scryptQueue = [];
function withScryptSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = () => {
      scryptRunning++;
      fn().then(resolve, reject).finally(() => {
        scryptRunning--;
        const next = scryptQueue.shift();
        if (next) next();
      });
    };
    if (scryptRunning < 4) run();
    else if (scryptQueue.length < 100) scryptQueue.push(run);
    else reject(Object.assign(new Error('ocupado'), { status: 503 }));
  });
}
function hashPassword(senha) {
  return withScryptSlot(() => new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(senha, salt, 64, (err, key) => (err ? reject(err) : resolve(`scrypt$${salt.toString('hex')}$${key.toString('hex')}`)));
  }));
}
function verifyPassword(senha, stored) {
  return withScryptSlot(() => new Promise((resolve) => {
    const [alg, saltHex, hashHex] = String(stored || '').split('$');
    if (alg !== 'scrypt' || !saltHex || !hashHex) return resolve(false);
    crypto.scrypt(senha, Buffer.from(saltHex, 'hex'), 64, (err, key) => {
      if (err) return resolve(false);
      const expected = Buffer.from(hashHex, 'hex');
      resolve(expected.length === key.length && crypto.timingSafeEqual(expected, key));
    });
  }));
}
const DUMMY_HASH = 'scrypt$' + '00'.repeat(16) + '$' + '00'.repeat(64);

// ---------- Validação ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const cleanEmail = (v) => String(v || '').trim().toLowerCase().slice(0, 120);
const cleanNome = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 60);

function sanitizeProgress(raw) {
  const out = { stats: {}, caderno: {}, prova: null, rev: {}, dia: {}, meta: 20, trilha: '' };
  if (!raw || typeof raw !== 'object') return out;
  const nat = (n) => Math.max(0, Math.min(100000, Math.floor(Number(n) || 0)));
  if (raw.stats && typeof raw.stats === 'object') {
    for (const [id, s] of Object.entries(raw.stats)) {
      if (!questionIds.has(id) || !s || typeof s !== 'object') continue;
      out.stats[id] = { a: nat(s.a), e: nat(s.e) };
    }
  }
  if (raw.caderno && typeof raw.caderno === 'object') {
    for (const [id, v] of Object.entries(raw.caderno)) if (questionIds.has(id)) out.caderno[id] = Math.min(5, nat(v));
  }
  if (raw.prova && typeof raw.prova === 'object') {
    const data = String(raw.prova.data || '');
    out.prova = { nome: String(raw.prova.nome || '').slice(0, 80), data: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : '' };
  }
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d));
  if (raw.rev && typeof raw.rev === 'object') {
    for (const [id, v] of Object.entries(raw.rev)) {
      if (questionIds.has(id) && v && typeof v === 'object' && isDate(v.d)) out.rev[id] = { n: Math.min(3, nat(v.n)), d: v.d };
    }
  }
  if (raw.dia && typeof raw.dia === 'object') {
    for (const [d, n] of Object.entries(raw.dia).sort().slice(-120)) if (isDate(d)) out.dia[d] = Math.min(5000, nat(n));
  }
  const meta = nat(raw.meta);
  if (meta >= 5 && meta <= 200) out.meta = meta;
  if (typeof raw.trilha === 'string' && /^[a-z]{0,12}$/.test(raw.trilha)) out.trilha = raw.trilha;
  return out;
}

// Junta o que veio do aparelho com o que está no servidor sem perder respostas:
// contadores e questões por dia ficam com o maior valor; caderno, revisão, meta e prova vêm do aparelho (estado mais recente).
function mergeProgress(server, client) {
  const out = { stats: { ...(server?.stats || {}) }, caderno: client.caderno, prova: client.prova || server?.prova || null,
    rev: client.rev, dia: { ...(server?.dia || {}) }, meta: client.meta, trilha: client.trilha || server?.trilha || '' };
  for (const [d, n] of Object.entries(client.dia)) out.dia[d] = Math.max(out.dia[d] || 0, n);
  for (const [id, s] of Object.entries(client.stats)) {
    const o = out.stats[id] || { a: 0, e: 0 };
    out.stats[id] = { a: Math.max(o.a, s.a), e: Math.max(o.e, s.e) };
  }
  return out;
}

// ---------- Utilidades HTTP ----------
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > limit) {
        reject(Object.assign(new Error('corpo muito grande'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}
async function readJson(req, limit) {
  try {
    return JSON.parse(await readBody(req, limit));
  } catch (err) {
    if (err.status === 413) throw err;
    throw Object.assign(new Error('json inválido'), { status: 400 });
  }
}

function clientIp(req) {
  // O proxy do Render acrescenta o IP real no FIM do X-Forwarded-For; o começo pode ser inventado pelo cliente.
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) {
    const parts = String(fwd).split(',').map((x) => x.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return (req.socket.remoteAddress || '').trim();
}
function bearer(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  return m ? m[1].trim() : '';
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  } catch {
    res.writeHead(400).end('Endereço inválido');
    return;
  }
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403).end('Proibido');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA: qualquer rota desconhecida devolve o app
      fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) return res.writeHead(404).end('Não encontrado');
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }).end(html);
      });
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    // HTML e service worker sempre conferem versão nova; o resto pode ficar 5 min em cache
    const cache = ext === '.html' || rel === 'sw.js' ? 'no-cache' : 'public, max-age=300';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
    res.end(data);
  });
}

const LOGIN_OFF = 'O login ainda está sendo ativado. Seu progresso continua salvo neste aparelho.';
const publicUser = (u) => ({ nome: u.nome, email: u.email });

// ---------- Rotas ----------
const REPORT_REASONS = ['gabarito_errado', 'enunciado_confuso', 'desatualizada', 'outro'];

async function handleApi(req, res, url) {
  const { pathname } = url;
  const ip = clientIp(req);

  if (pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, questoes: questions.length, banco: db.getMode(), login: db.canLogin() });
  }

  if (pathname === '/api/questions' && req.method === 'GET') {
    const materia = url.searchParams.get('materia');
    const banca = url.searchParams.get('banca');
    let list = questions;
    if (materia) list = list.filter((q) => q.materia === materia);
    if (banca) list = list.filter((q) => q.banca_estilo === banca);
    return sendJson(res, 200, list);
  }

  if (pathname === '/api/report' && req.method === 'POST') {
    if (rateLimited('report:' + ip, 20, 3600000)) return sendJson(res, 429, { erro: 'Você enviou muitos reportes. Tente de novo mais tarde.' });
    const data = await readJson(req);
    const questionId = String(data.question_id || '').slice(0, 40);
    const reason = REPORT_REASONS.includes(data.reason) ? data.reason : 'outro';
    const note = String(data.note || '').slice(0, 500);
    if (!questionIds.has(questionId)) return sendJson(res, 400, { erro: 'Questão não encontrada.' });
    const user = db.canLogin() ? await db.getSessionUser(bearer(req)) : null;
    await db.saveReport({ question_id: questionId, reason, note, user_id: user ? user.id : null });
    return sendJson(res, 201, { ok: true });
  }

  // ----- Conta -----
  if (pathname.startsWith('/api/auth/') || pathname === '/api/me' || pathname === '/api/progress' || pathname === '/api/account/delete') {
    if (!db.canLogin()) return sendJson(res, 503, { erro: LOGIN_OFF });
  }

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    if (rateLimited('reg:' + ip, 10, 3600000) || rateLimited('reg:global', 300, 3600000)) return sendJson(res, 429, { erro: 'Muitas contas criadas agora. Tente mais tarde.' });
    const data = await readJson(req);
    const nome = cleanNome(data.nome);
    const email = cleanEmail(data.email);
    const senha = String(data.senha || '');
    if (nome.length < 2) return sendJson(res, 400, { erro: 'Digite seu nome.' });
    if (!EMAIL_RE.test(email)) return sendJson(res, 400, { erro: 'Digite um e-mail válido.' });
    if (senha.length < 8 || senha.length > 128) return sendJson(res, 400, { erro: 'A senha precisa ter pelo menos 8 caracteres.' });
    let user;
    try {
      user = await db.createUser({ nome, email, senhaHash: await hashPassword(senha) });
    } catch (err) {
      if (err.code === 'EMAIL_EXISTS') return sendJson(res, 409, { erro: 'Este e-mail já tem conta. Toque em "Entrar".' });
      throw err;
    }
    const token = await db.createSession(user.id);
    return sendJson(res, 201, { token, user: publicUser(user), progresso: null });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    if (rateLimited('login:' + ip, 20, 15 * 60000)) return sendJson(res, 429, { erro: 'Muitas tentativas. Espere 15 minutos.' });
    const data = await readJson(req);
    const email = cleanEmail(data.email);
    const senha = String(data.senha || '').slice(0, 128);
    // Limite por e-mail, independente do IP: no máximo 10 senhas erradas a cada 15 minutos
    const failKey = 'fail:' + email;
    const fails = (buckets.get(failKey) || []).filter((t) => Date.now() - t < 15 * 60000);
    if (fails.length >= 10) return sendJson(res, 429, { erro: 'Muitas tentativas nesta conta. Espere 15 minutos.' });
    const user = EMAIL_RE.test(email) ? await db.findUserByEmail(email) : null;
    const ok = await verifyPassword(senha, user ? user.senha_hash : DUMMY_HASH);
    if (!user || !ok) {
      rateLimited(failKey, 10, 15 * 60000);
      return sendJson(res, 401, { erro: 'E-mail ou senha incorretos.' });
    }
    const token = await db.createSession(user.id);
    return sendJson(res, 200, { token, user: publicUser(user), progresso: await db.getProgress(user.id) });
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    await db.deleteSession(bearer(req));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/me' && req.method === 'GET') {
    const user = await db.getSessionUser(bearer(req));
    if (!user) return sendJson(res, 401, { erro: 'Sessão expirada. Entre de novo.' });
    return sendJson(res, 200, { user: publicUser(user), progresso: await db.getProgress(user.id) });
  }

  if (pathname === '/api/progress' && req.method === 'PUT') {
    const user = await db.getSessionUser(bearer(req));
    if (!user) return sendJson(res, 401, { erro: 'Sessão expirada. Entre de novo.' });
    if (rateLimited('prog:' + user.id, 120, 3600000)) return sendJson(res, 429, { erro: 'Sincronização muito frequente.' });
    const client = sanitizeProgress(await readJson(req, 500_000));
    const merged = mergeProgress(await db.getProgress(user.id), client);
    await db.saveProgress(user.id, merged);
    return sendJson(res, 200, { ok: true, progresso: merged });
  }

  if (pathname === '/api/account/delete' && req.method === 'POST') {
    const user = await db.getSessionUser(bearer(req));
    if (!user) return sendJson(res, 401, { erro: 'Sessão expirada. Entre de novo.' });
    if (rateLimited('del:' + ip, 10, 3600000)) return sendJson(res, 429, { erro: 'Muitas tentativas. Tente mais tarde.' });
    const data = await readJson(req);
    const full = await db.findUserByEmail(user.email);
    if (!full || !(await verifyPassword(String(data.senha || ''), full.senha_hash))) return sendJson(res, 403, { erro: 'Senha incorreta.' });
    await db.deleteUser(user.id);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { erro: 'Rota não encontrada.' });
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost'); // o Host do cliente não é usado (e pode vir inválido)
  } catch {
    res.writeHead(400).end('Endereço inválido');
    return;
  }
  res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(req, res, url.pathname);
  } catch (err) {
    if (err.status === 400) return sendJson(res, 400, { erro: 'Dados inválidos.' });
    if (err.status === 413) return sendJson(res, 413, { erro: 'Dados grandes demais.' });
    if (err.status === 503) return sendJson(res, 503, { erro: 'Servidor ocupado. Tente de novo em instantes.' });
    console.error('[passa-ce] erro:', err);
    return sendJson(res, 500, { erro: 'Erro interno. Tente novamente.' });
  }
});

// Segunda proteção: nenhum erro solto derruba o servidor
process.on('unhandledRejection', (err) => console.error('[passa-ce] promessa sem tratamento:', err && err.message));

db.init()
  .catch((err) => console.error('[passa-ce] banco indisponível, login desligado:', err.message))
  .finally(() => {
    server.listen(PORT, () => {
      console.log(`[passa-ce] rodando na porta ${PORT} | banco: ${db.getMode()} | login: ${db.canLogin() ? 'ligado' : 'desligado (falta DATABASE_URL)'}`);
    });
  });
