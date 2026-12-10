// Passa CE – servidor sem dependências externas (Node 18+)
// Rodar: node server.js   |   Render: Start Command = node server.js
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const QUESTIONS_FILE = path.join(__dirname, 'data', 'questions.json');

// Supabase é opcional. Configure no Render (Environment):
//   SUPABASE_URL=https://xxxx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY=...   (NUNCA coloque esta chave no código)
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const HAS_DB = Boolean(SUPABASE_URL && SUPABASE_KEY);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// ---------- Questões ----------
let questions = [];
function loadQuestions() {
  try {
    questions = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf8'));
    console.log(`[passa-ce] ${questions.length} questões carregadas`);
  } catch (err) {
    console.error('[passa-ce] Erro ao ler data/questions.json:', err.message);
    questions = [];
  }
}
loadQuestions();

// ---------- Reportes de erro ----------
const memoryReports = []; // usado quando o Supabase não está configurado
const reportHits = new Map(); // limite por IP

function rateLimited(ip, max = 20, windowMs = 60 * 60 * 1000) {
  const now = Date.now();
  const hits = (reportHits.get(ip) || []).filter((t) => now - t < windowMs);
  hits.push(now);
  reportHits.set(ip, hits);
  return hits.length > max;
}

async function saveReport(report) {
  if (!HAS_DB) {
    memoryReports.push(report);
    console.log('[passa-ce] reporte (memória):', JSON.stringify(report));
    return;
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/passace_reports`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(report),
  });
  if (!res.ok) throw new Error(`Supabase respondeu ${res.status}`);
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
        reject(new Error('corpo muito grande'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  return (fwd ? String(fwd).split(',')[0] : req.socket.remoteAddress || '').trim();
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end('Proibido');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA: qualquer rota desconhecida devolve o app
      fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) return res.writeHead(404).end('Não encontrado');
        res.writeHead(200, { 'Content-Type': MIME['.html'] }).end(html);
      });
      return;
    }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=300' });
    res.end(data);
  });
}

// ---------- Rotas ----------
const REPORT_REASONS = ['gabarito_errado', 'enunciado_confuso', 'desatualizada', 'outro'];

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  try {
    if (pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, questoes: questions.length, banco: HAS_DB ? 'supabase' : 'memoria' });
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
      if (rateLimited(clientIp(req))) {
        return sendJson(res, 429, { erro: 'Você enviou muitos reportes. Tente de novo mais tarde.' });
      }
      let data;
      try {
        data = JSON.parse(await readBody(req));
      } catch {
        return sendJson(res, 400, { erro: 'Dados inválidos.' });
      }
      const questionId = String(data.question_id || '').slice(0, 40);
      const reason = REPORT_REASONS.includes(data.reason) ? data.reason : 'outro';
      const note = String(data.note || '').slice(0, 500);
      if (!questions.some((q) => q.id === questionId)) {
        return sendJson(res, 400, { erro: 'Questão não encontrada.' });
      }
      await saveReport({ question_id: questionId, reason, note, created_at: new Date().toISOString() });
      return sendJson(res, 201, { ok: true });
    }

    if (pathname.startsWith('/api/')) return sendJson(res, 404, { erro: 'Rota não encontrada.' });

    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error('[passa-ce] erro:', err);
    return sendJson(res, 500, { erro: 'Erro interno. Tente novamente.' });
  }
});

server.listen(PORT, () => {
  console.log(`[passa-ce] rodando na porta ${PORT} | banco: ${HAS_DB ? 'Supabase' : 'memória (configure SUPABASE_URL)'}`);
});
