// Passa CE – camada de dados.
// Produção: PostgreSQL (Supabase) via variável DATABASE_URL no Render.
// Desenvolvimento: memória (PASSACE_DEV_MEMORY=1), perde tudo ao reiniciar.
'use strict';

const crypto = require('crypto');

let pool = null;
let mode = 'nenhum';
const mem = { users: new Map(), byEmail: new Map(), sessions: new Map(), progress: new Map(), reports: [] };

const SESSION_DAYS = 90;

const SCHEMA = `
create table if not exists passace_users (
  id text primary key,
  nome text not null,
  email text not null unique,
  senha_hash text not null,
  criado_em timestamptz not null default now()
);
create table if not exists passace_sessions (
  token_hash text primary key,
  user_id text not null references passace_users(id) on delete cascade,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null
);
create index if not exists passace_sessions_user_idx on passace_sessions(user_id);
create table if not exists passace_progress (
  user_id text primary key references passace_users(id) on delete cascade,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);
create table if not exists passace_reports (
  id bigint generated always as identity primary key,
  question_id text not null,
  reason text not null,
  note text,
  created_at timestamptz not null default now(),
  resolved boolean not null default false
);
alter table passace_reports add column if not exists user_id text;
alter table passace_users enable row level security;
alter table passace_sessions enable row level security;
alter table passace_progress enable row level security;
alter table passace_reports enable row level security;
`;

async function init() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
    });
    await pool.query(SCHEMA);
    mode = 'postgres';
    setInterval(() => {
      pool.query('delete from passace_sessions where expira_em < now()').catch(() => {});
    }, 6 * 60 * 60 * 1000).unref();
  } else if (process.env.PASSACE_DEV_MEMORY === '1') {
    mode = 'memoria';
  }
  return mode;
}

const getMode = () => mode;
const canLogin = () => mode === 'postgres' || mode === 'memoria';
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---------- Usuários ----------
async function createUser({ nome, email, senhaHash }) {
  const id = 'u_' + crypto.randomBytes(12).toString('hex');
  if (mode === 'postgres') {
    try {
      await pool.query('insert into passace_users (id, nome, email, senha_hash) values ($1,$2,$3,$4)', [id, nome, email, senhaHash]);
    } catch (err) {
      if (err.code === '23505') throw Object.assign(new Error('email existe'), { code: 'EMAIL_EXISTS' });
      throw err;
    }
  } else {
    if (mem.byEmail.has(email)) throw Object.assign(new Error('email existe'), { code: 'EMAIL_EXISTS' });
    const u = { id, nome, email, senha_hash: senhaHash };
    mem.users.set(id, u);
    mem.byEmail.set(email, u);
  }
  return { id, nome, email };
}

async function findUserByEmail(email) {
  if (mode === 'postgres') {
    const r = await pool.query('select id, nome, email, senha_hash from passace_users where email = $1', [email]);
    return r.rows[0] || null;
  }
  return mem.byEmail.get(email) || null;
}

async function deleteUser(id) {
  if (mode === 'postgres') {
    await pool.query('delete from passace_users where id = $1', [id]); // sessões e progresso caem em cascata
    return;
  }
  const u = mem.users.get(id);
  if (u) mem.byEmail.delete(u.email);
  mem.users.delete(id);
  mem.progress.delete(id);
  for (const [k, s] of mem.sessions) if (s.user_id === id) mem.sessions.delete(k);
}

// ---------- Sessões ----------
async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + SESSION_DAYS * 86400000);
  if (mode === 'postgres') {
    await pool.query('insert into passace_sessions (token_hash, user_id, expira_em) values ($1,$2,$3)', [sha256(token), userId, expira]);
  } else {
    mem.sessions.set(sha256(token), { user_id: userId, expira_em: expira });
  }
  return token;
}

async function getSessionUser(token) {
  if (!token || token.length > 100) return null;
  const th = sha256(token);
  if (mode === 'postgres') {
    const r = await pool.query(
      `select u.id, u.nome, u.email from passace_sessions s join passace_users u on u.id = s.user_id
       where s.token_hash = $1 and s.expira_em > now()`, [th]);
    return r.rows[0] || null;
  }
  const s = mem.sessions.get(th);
  if (!s || s.expira_em < new Date()) return null;
  const u = mem.users.get(s.user_id);
  return u ? { id: u.id, nome: u.nome, email: u.email } : null;
}

async function deleteSession(token) {
  if (!token) return;
  if (mode === 'postgres') await pool.query('delete from passace_sessions where token_hash = $1', [sha256(token)]);
  else mem.sessions.delete(sha256(token));
}

// ---------- Progresso ----------
async function getProgress(userId) {
  if (mode === 'postgres') {
    const r = await pool.query('select dados from passace_progress where user_id = $1', [userId]);
    return r.rows[0] ? r.rows[0].dados : null;
  }
  return mem.progress.get(userId) || null;
}

async function saveProgress(userId, dados) {
  if (mode === 'postgres') {
    await pool.query(
      `insert into passace_progress (user_id, dados, atualizado_em) values ($1, $2, now())
       on conflict (user_id) do update set dados = excluded.dados, atualizado_em = now()`,
      [userId, JSON.stringify(dados)]);
    return;
  }
  mem.progress.set(userId, dados);
}

// ---------- Reportes ----------
async function saveReport(r) {
  if (mode === 'postgres') {
    await pool.query('insert into passace_reports (question_id, reason, note, user_id) values ($1,$2,$3,$4)',
      [r.question_id, r.reason, r.note, r.user_id || null]);
    return;
  }
  mem.reports.push(r);
  console.log('[passa-ce] reporte (sem banco):', JSON.stringify(r));
}

module.exports = {
  init, getMode, canLogin,
  createUser, findUserByEmail, deleteUser,
  createSession, getSessionUser, deleteSession,
  getProgress, saveProgress, saveReport,
};
