-- Passa CE – tabelas no Supabase (rodar no SQL Editor do Supabase)

-- Reportes de erro enviados pelos alunos
create table if not exists passace_reports (
  id bigint generated always as identity primary key,
  question_id text not null,
  reason text not null check (reason in ('gabarito_errado','enunciado_confuso','desatualizada','outro')),
  note text,
  created_at timestamptz not null default now(),
  resolved boolean not null default false
);

-- Banco de questões (próxima etapa: migrar data/questions.json para cá)
create table if not exists passace_questions (
  id text primary key,
  banca_estilo text not null,
  materia text not null,
  assunto text not null,
  nivel text not null check (nivel in ('fundamental','medio','superior')),
  dificuldade text not null check (dificuldade in ('facil','media','dificil')),
  origem text not null check (origem in ('prova_real','criada_ia')),
  fonte text not null,
  status text not null default 'revisao_pendente' check (status in ('revisada','revisao_pendente','reportada')),
  enunciado text not null,
  alternativas jsonb not null,
  correta smallint not null,
  comentario text not null,
  anulada boolean not null default false,
  reportes integer not null default 0,
  created_at timestamptz not null default now()
);

-- Segurança: o app acessa só pelo servidor (service role). Bloqueia acesso público direto.
alter table passace_reports enable row level security;
alter table passace_questions enable row level security;
