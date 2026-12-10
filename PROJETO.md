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

## Estado atual – v0.3 (10/12/2026)
- 375 questões: Português 60, Ceará 58, Matemática/RLM 53, Informática 42, ACS/ACE 40, Conhecimentos Pedagógicos 40, Direito Constitucional 22, SUS 18, Direito Administrativo 18, Administração Pública 16, Ética 8
- 12 bancas (estilo): Consulpam, IMPARH, UECE-CEV, IDECAN, IDIB, FGV, FCC, Instituto AOCP, Instituto Objetiva, Cebraspe, CCV-UFC, IBFC
- Treino com comentário, simulado com nota por matéria, caderno de erros (sai após 2 acertos seguidos), contagem regressiva, desempenho por matéria/assunto, reportar erro, alternativas embaralhadas, PWA
- Progresso do aluno salvo só no aparelho (localStorage)
- Reportes de erro vão só para o log do servidor (Supabase ainda não ligado)
- Todas as questões com `status: revisao_pendente` (revisadas por IA, falta revisão humana)

## Próximas tarefas (em ordem)
- [ ] **Revisão humana**: um professor confere as 375 questões antes de cobrar
- [ ] **Ligar o Supabase**: rodar `supabase/schema.sql`, configurar `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no Render, mover as questões para a tabela `passace_questions`
- [ ] **Login** (e-mail + senha) para o progresso não se perder ao trocar de aparelho
- [ ] **Tela de admin** (senha em variável de ambiente): ver reportes, corrigir/aprovar/apagar questões; questão com 3+ reportes sai do sorteio
- [ ] **Chegar a 600+ questões**: mais Ética, Adm. Pública, SUS, Direito; Raciocínio Lógico separado; Legislação de Fortaleza/Ceará (com fonte oficial)
- [ ] **Filtro por cargo/nível** (fundamental, médio, superior)
- [ ] **Salas de estudo por cidade** com ranking (diferencial para viralizar no WhatsApp)
- [ ] **Pagamento**: Pacote do Concurso (R$ 19,90–29,90) via Pix; depois plano para cursinhos (R$ 150–300/mês)
- [ ] Sair do plano grátis do Render antes de vender (servidor dorme após 15 min)

## Problemas conhecidos
- A atualização automática do Render não dispara com push no GitHub. Até o dono reconectar o repositório no Render (Settings → Repository, via conta do GitHub), o deploy é disparado manualmente.

## Histórico
- **v0.3** – +200 questões revisadas (8 correções, 0 removidas): ACS/ACE, Pedagogia, Direito Const./Adm., Ética; bancas FGV, Cebraspe, Instituto AOCP, IBFC
- **v0.2** – 132 questões novas revisadas, 4 bancas novas, Administração Pública, alternativas embaralhadas, treino por banca
- **v0.1** – primeira versão: 43 questões, treino, simulado, caderno de erros, contagem regressiva
