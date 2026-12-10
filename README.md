# Passa CE

Plataforma de estudos para concursos públicos do Ceará (Fortaleza e interior).

**Versão 0.1** – primeira versão funcional.

## O que já funciona
- Questões comentadas no estilo das bancas cearenses (Consulpam, IMPARH, UECE-CEV, IDECAN)
- Matérias: Língua Portuguesa, Matemática, Informática, Conhecimentos do Ceará e SUS
- **Treino** por matéria e banca, sem cronômetro, com comentário após cada resposta
- **Simulado** com tempo total, nota final e desempenho por matéria
- **Caderno de erros**: a questão volta até o aluno acertar 2 vezes seguidas
- **Contagem regressiva** para a prova
- **Desempenho** por matéria e assuntos mais fracos
- Botão **Reportar erro** em toda questão
- Pode ser instalado no celular (PWA)

## Como publicar no Render
1. No Render: **New → Web Service** → conecte o repositório `PASSACE`.
2. Configurações:
   - Runtime: **Node**
   - Build Command: *(deixe vazio)* ou `npm install`
   - Start Command: `node server.js`
3. (Opcional) Em **Environment**, para salvar os reportes no Supabase:
   - `SUPABASE_URL` = endereço do seu projeto Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = chave *service_role* (nunca coloque no código)
   - Antes, rode `supabase/schema.sql` no SQL Editor do Supabase.
4. Teste em `/api/health`.

Sem Supabase o app funciona normalmente; os reportes ficam só no log do servidor.

## Estrutura
- `server.js` – servidor Node sem dependências externas
- `public/index.html` – o app
- `data/questions.json` – banco de questões
- `supabase/schema.sql` – tabelas do banco

## Regras do banco de questões
- Toda questão tem: banca/estilo, matéria, assunto, nível, dificuldade, origem, fonte, status e comentário.
- Provas reais: só da fonte oficial (site da banca/órgão), gabarito definitivo, anuladas marcadas.
- Nunca copiar comentários de outros sites de questões.
