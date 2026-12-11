# PROJETO – Passa CE

> Leia este arquivo inteiro antes de começar qualquer trabalho. Atualize-o quando terminar.

## O que é
App de estudos para **concursos públicos do Ceará** (Fortaleza e interior). Foco em quem faz prova de prefeitura e órgão estadual, nível médio principalmente.

- No ar: https://passa-ce.onrender.com
- Código: este repositório (Paymyquiz/PASSACE), deploy no Render (serviço `passa-ce`)
- Dono: Ciaro (decide tudo; trabalha pelo tablet)

## Papéis
| Quem | Papel |
|---|---|
| **Claude** | Desenvolvedor principal do Passa CE. Revisor do Pay My Quiz. |
| **Gemini** | Desenvolvedor principal do Pay My Quiz. Pode revisar o Passa CE quando pedido. |
| **ChatGPT** | Segunda opinião (ideias, textos de divulgação, questão polêmica). Não mexe no código. |

Uma IA constrói, outra revisa. **Nunca duas IAs editando o mesmo app ao mesmo tempo.**

## Regras que não mudam
1. **Sempre partir da versão do GitHub.** Nunca de uma cópia antiga, para não apagar trabalho de outro.
2. **Nenhuma chave ou senha no código.** Tudo em variável de ambiente no Render.
3. **Sem dinheiro de verdade em moeda virtual, sem saque, sem aposta.** O Passa CE é estudo sério.
4. **Questões:**
   - Toda questão tem: `banca_estilo`, `materia`, `assunto`, `nivel`, `dificuldade`, `origem`, `fonte`, `status`, `enunciado`, 4 `alternativas`, `correta` (0-3), `comentario`.
   - Só fatos com certeza absoluta; nada que muda com o tempo (população, ocupantes de cargos, valores).
   - Nunca copiar comentários ou questões de concorrentes (Qconcursos, Tec, Gran, Estratégia).
   - Prova real: só da fonte oficial, gabarito **definitivo**, anuladas marcadas, fonte citada.
   - Toda leva nova passa por **revisão independente** (quem revisa não escreveu) antes de entrar no app.
5. Estudo solo **sem cronômetro por questão**. Simulado com tempo total (3 min/questão).
6. Explicar tudo ao dono em português simples.

## Estado atual – v0.8 (10/12/2026)
- **1.068 questões** (v0.8 somou 170 "no molde" de provas oficiais, com `prova_ref` e `cobrado_em`; matérias novas Legislação de Trânsito e Assistência Social (SUAS)).
- **Catálogo de provas** em `public/provas.json` (34 provas oficiais: 26 UECE-CEV, 7 IMPARH, 1 URCA), só links para sites oficiais + raio-x de assuntos. Aba "Provas anteriores" com busca, filtro por banca, raio-x e "Treinar no molde". **Decisão: não transcrevemos provas reais (direitos das bancas e textos de autores); só link oficial + questões inéditas sobre o que caiu.**
- Contagem v0.6 –> 898 questões: Português 108, Pedagogia 82, Ceará 78, Informática 77, Matemática 71, Direito Constitucional 61, SUS 58, Direito Administrativo 44, ACS/ACE 40, Legislação do Ceará 40, Raciocínio Lógico 40, Legislação de Fortaleza 39, Administração Pública 38, Arquivologia 30, Direitos Humanos 28, Direito Penal 26, Ética 24, Processo Penal 14
- 12 bancas (estilo): Consulpam 176, IMPARH 124, FGV 94, UECE-CEV 88, IDECAN 79, FCC 59, IDIB 57, Cebraspe 55, Instituto AOCP 53, IBFC 44, CCV-UFC 35, Instituto Objetiva 34
- ⚠️ Emendas recentes já consideradas: EC 138/2025 (acumulação de professor), EC 139/2026, EC 140/2026 (ACS/ACE), EC 141/2026 (jornada 40h, em transição – não fazer questão sobre isso até a transição acabar), EC 142/2026. CP/CPP: Leis 15.397/2026, 15.438/2026, 15.358/2026, 15.272/2025 – questões de penal não cobram penas de furto/roubo/estelionato nem arts. 28, 38, 310, 312 do CPP.
- ⚠️ Legislação de Fortaleza conferida em cópias oficiais atualizadas até 2021 (Estatuto 6.794/1990 e Lei Orgânica); LC 382/2023 (licença-paternidade) não foi lida. Professor precisa conferir antes de vender.
- Constituição do Ceará conferida contra as emendas até a EC 136/2026; Estatuto 9.826/1974 na compilação INESP 2025.
- Treino com comentário, simulado com nota por matéria, caderno de erros (sai após 2 acertos seguidos), contagem regressiva, desempenho por matéria/assunto, reportar erro, alternativas embaralhadas, PWA
- **v0.5: login opcional** (nome, e-mail, senha com scrypt) + progresso sincronizado na nuvem (tabelas `passace_users`, `passace_sessions`, `passace_progress`, `passace_reports` no mesmo Supabase do Pay My Quiz, com RLS). Sem conta, progresso fica só no aparelho.
- Login só liga quando existir `DATABASE_URL` no Render (serviço passa-ce). Sem ela, o app funciona e a conta aparece como "em breve".
- PWA instalável: ícones PNG (192/512/maskable), service worker (abre e treina sem internet), página `/privacidade.html` (LGPD)
- Todas as questões com `status: revisao_pendente` (revisadas por IA, falta revisão humana)

## Próximas tarefas (em ordem)
- [ ] **Diferenciais (análise de concorrentes, 10/12/2026)**: ✅ 1–3 feitos na v0.7. 1) Trilhas por concurso (PM-CE, SEDUC-CE, Prefeitura de Fortaleza, ACS/ACE); 2) Revisão do dia com repetição espaçada (1, 3, 7 dias) do caderno de erros; 3) Meta diária + sequência de dias; 4) Simulado semanal pelos pontos fracos; 5) Provas reais do Ceará (IMPARH/UECE-CEV) com gabarito definitivo. Posicionamento: grátis sem limite diário + comentário em todas + foco no Ceará + leve/offline.
- [ ] **Revisão humana**: um professor confere as 653 questões (prioridade: Legislação de Fortaleza e do Ceará) antes de cobrar
- [ ] **Ligar o Supabase**: rodar `supabase/schema.sql`, configurar `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no Render, mover as questões para a tabela `passace_questions`
- [x] **Login** (e-mail + senha) com sincronização – v0.5
- [ ] **Recuperar senha por e-mail** (precisa de serviço de e-mail, ex.: Resend, com chave em variável de ambiente)
- [ ] **APK / Play Store** via PWABuilder (TWA). Depois de gerar, colocar o `assetlinks.json` em `public/.well-known/` para tirar a barra de endereço
- [ ] Contato do responsável (e-mail) na página de privacidade — obrigatório para a Play Store
- [ ] **Tela de admin** (senha em variável de ambiente): ver reportes, corrigir/aprovar/apagar questões; questão com 3+ reportes sai do sorteio
- [ ] **Chegar a 1.000 questões**: mais Ética, Direito, Matemática; cargos de Enfermagem/Técnico, Guarda Municipal, Professor por disciplina
- [ ] **Filtro por cargo/nível** (fundamental, médio, superior)
- [ ] **Salas de estudo por cidade** com ranking (diferencial para viralizar no WhatsApp)
- [ ] **Pagamento**: Pacote do Concurso (R$ 19,90–29,90) via Pix; depois plano para cursinhos (R$ 150–300/mês)
- [ ] Sair do plano grátis do Render antes de vender (servidor dorme após 15 min)

## Problemas conhecidos
- A atualização automática do Render não dispara com push no GitHub. Até o dono reconectar o repositório no Render (Settings → Repository, via conta do GitHub), o deploy é disparado manualmente.

## Histórico
- **v0.8** – Provas anteriores (34 provas oficiais com raio-x), +170 questões no molde (5 removidas, 11 corrigidas na revisão), Legislação de Trânsito, Assistência Social (SUAS), trilhas Trânsito e Assistência Social. EC 142/2026 mudou o art. 144 (polícias municipais): não fazer questão de guarda municipal × art. 144 sem conferir.
- **v0.7** – Trilhas por concurso (8 trilhas: PM, Polícia Civil, Professor, Fortaleza, Estado, interior, ACS/ACE, Saúde), Revisão do dia (erros voltam em 1, 3 e 7 dias; campo `rev`), meta diária + sequência 🔥 (campos `dia`, `meta`), simulado da trilha. Tudo sincroniza com a conta.
- **Provas reais (planejado)**: o dono manda PDF da prova + gabarito definitivo pelo chat; transcrição literal, anuladas marcadas, `origem: prova_oficial`. Consultar advogado sobre direitos das bancas antes de cobrar.
- **v0.6** – +245 questões revisadas (1 removida, 6 corrigidas); matérias novas: Direito Penal, Processo Penal, Direitos Humanos; comentários de adm-105 e acs-211 atualizados pelas ECs 138/2025 e 140/2026
- **v0.5** – Login opcional + sincronização entre aparelhos, excluir conta (LGPD), PWA instalável (ícones, offline, privacidade)
- **v0.4** – +278 questões revisadas (Legislação do Ceará e de Fortaleza com pesquisa no texto oficial, Raciocínio Lógico, Arquivologia, SUS, Adm. Pública, Português, Informática, Ceará, Pedagogia). 2 removidas na revisão, ~20 corrigidas.
- **v0.3** – +200 questões revisadas (8 correções, 0 removidas): ACS/ACE, Pedagogia, Direito Const./Adm., Ética; bancas FGV, Cebraspe, Instituto AOCP, IBFC
- **v0.2** – 132 questões novas revisadas, 4 bancas novas, Administração Pública, alternativas embaralhadas, treino por banca
- **v0.1** – primeira versão: 43 questões, treino, simulado, caderno de erros, contagem regressiva
