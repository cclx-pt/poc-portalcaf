# Registo de depósitos no portal: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** página no telemóvel (#/registar-deposito) para registar depósitos de coletas no portal, que substitui o formulário Jotform "CCLX - REGISTO DE DEPÓSITOS".

**Architecture:** cada depósito é um registo `portal-dep-…` nos lotes de depósitos que já existem (`lotes` sem dados pessoais, `lotes_conf` com nome e email); a sincronização do Jotform já preserva ids `portal-…`. Anexos reduzidos no browser e guardados em `depositos_anexos`. A app segue o estilo da app Presenças (classes `pz-`).

**Tech Stack:** React + TypeScript + Vite, Firebase Auth e Firestore (plano Spark), Vitest, testes de regras no CI.

**Spec:** `docs/superpowers/specs/2026-12-21-depositos-nativos-design.md`

## Global Constraints
- pt-PT; datas dd/mm/aaaa no ecrã, AAAA-MM-DD gravado; € com 2 casas; sem o travessão meia-risca (U+2013).
- Sem dados pessoais em `lotes`; nome, email e descrição só em `lotes_conf`.
- Quem regista: `mod('dados','editar')`; comunidades `comunidadesDoUtilizador(todas, acesso.comunidades)` (sem a Geral).
- Meses fechados recusados (regra `periodOpen`).
- Categoria fixa "Coletas em dinheiro". Conta: `'CGD' | 'Santander'`. Caixa: `MM/AAAA`.
- Anexos: 1 a 3 imagens, JPEG, lado maior 1600 px, total ≤ 900 000 caracteres de data URL. Sem PDF.
- Não apagar nada no Jotform; perguntar antes de cada Squash and merge.

## Review Focus
1. Mês do talão fechado: a gravação falha com mensagem clara e nada fica meio gravado (anexo sem registo).
2. Duas pessoas a registar no mesmo lote ao mesmo tempo: nenhum registo se perde (transação no `lotes`, `arrayUnion` no `lotes_conf`).
3. Fotografia grande do telemóvel (12 MP): é reduzida e cabe; se mesmo assim passar o limite, mensagem clara.
4. Valor escrito com vírgula ("125,50"): aceite como 125.50.
5. Correção que muda a data para outro mês ou comunidade: sai do lote antigo e entra no novo.

---

### Task 1: regras puras dos depósitos

**Files:** Create `src/lib/depositos.ts`; Test `tests/unit/depositos.test.ts`

**Interfaces — Produces:**
- `type Conta = 'CGD' | 'Santander'`
- `interface EntradaDeposito { comunidadeId: string; conta: Conta | ''; data: string; valor: string; caixa: string; descricao: string }`
- `validarDeposito(e: EntradaDeposito, hoje: string, comunidades: string[]): string | null` (mensagem pt-PT ou null)
- `opcoesCaixa(hoje: string): string[]` (MM/AAAA, do mês seguinte ao atual para trás até janeiro do ano anterior)
- `registosDeposito(e, eu: { email: string; nome?: string }, id: string, agora: string): Promise<{ priv: Registo; conf: Registo; loteId: string; periodo: string }>`
- `ID_DEPOSITO = 'portal-dep-'`, `eDepositoDoPortal(r: Pick<Registo,'id'>): boolean`
- `entradaDeRegisto(r: Registo, comunidadeId: string): EntradaDeposito`

- [ ] **Step 1: testes**
  - `validarDeposito`: sem comunidade → /comunidade/; comunidade fora da lista → /comunidade/; sem conta → /conta/; data futura → /futura/; data vazia → /data/; valor "0" e "abc" → /valor/; "125,50" aceite; caixa fora de `^\d{2}\/\d{4}$` → /folha de caixa/; tudo certo → null.
  - `opcoesCaixa('2026-12-21')[0] === '01/2027'` e contém `'01/2025'`, não contém `'12/2024'`.
  - `registosDeposito`: `loteId === 'depositos_2026_11_moita'` para data 2026-11-30; `priv.valor === 125.5`; `priv.categoria === 'Coletas em dinheiro'`; `priv.extra` = `{ conta: 'CGD', caixa: '11/2026', registadoEm: agora }`; `priv` sem `pessoa`, `email`, `descricao`; `conf.pessoa === eu.nome`, `conf.email === eu.email`, `conf.descricao` só quando não vazia; `priv.pessoaRef === conf.pessoaRef` e definido.
- [ ] **Step 2:** `npx vitest run tests/unit/depositos.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar; `pessoaRef` com `pseudonimo` de `fontes.ts`; número com `parseNumero` de `fontes.ts` (ou `format.ts` se aí estiver).
- [ ] **Step 4:** testes → PASS.
- [ ] **Step 5:** commit.

### Task 2: redução das imagens

**Files:** Create `src/lib/imagens.ts`; Test `tests/unit/imagens.test.ts`

**Interfaces — Produces:** `escala(l: number, a: number, max = 1600): { l: number; a: number }`; `cabeNoLimite(urls: string[], limite = 900_000): boolean`; `reduzirImagem(f: File, max = 1600, qualidade = 0.7): Promise<string>` (canvas + `toDataURL('image/jpeg')`; sem teste unitário, verificada no browser).

- [ ] Steps: testes de `escala` (4000×3000 → 1600×1200; 800×600 inalterado; 3000×4000 → 1200×1600) e `cabeNoLimite`; FAIL; implementar; PASS; commit.

### Task 3: gravação no Firestore

**Files:** Modify `src/lib/db.ts`; Test `tests/unit/depositosDb.test.ts` (mocks de `firebase/firestore` como em `tests/unit/acessos.test.ts`)

**Interfaces — Consumes:** Task 1. **Produces:**
- `registarDeposito(r: { priv: Registo; conf: Registo; loteId: string; periodo: string; comunidadeId: string }, anexos: string[], quem: string): Promise<void>`: 1) anexo `depositos_anexos/{id}` `{ comunidadeId, periodo, imagens, criadoPor, criadoEm }`; 2) transação em `lotes/{loteId}` (cria o lote se não existe; acrescenta; `total` e `n` recalculados); 3) `setDoc(lotes_conf/{loteId}, { id, origem:'depositos', ano, mes, periodo, comunidadeId, atualizadoEm, atualizadoPor, registos: arrayUnion(conf), total: increment(valor), n: increment(1) }, { merge: true })`. Se 2) ou 3) falhar, apaga o anexo criado (best effort) e volta a lançar.
- `corrigirDeposito(antes: { loteId; priv; conf }, depois: mesmo tipo + comunidadeId, quem)`: transação tira de um lote e põe no outro (ou no mesmo); no `lotes_conf` `arrayRemove(antesConf)` + `increment(-valor)` e `arrayUnion(depoisConf)` + `increment(valor)`.
- `listarMeusDepositos(a: Acesso, ano: number, ref: string): Promise<{ lote: Lote; registo: Registo }[]>`: `listarLotes(a,'depositos',ano)` filtrado por `eDepositoDoPortal` e `pessoaRef === ref`, mais recente primeiro.
- `lerAnexoDeposito(id: string): Promise<string[]>`.
- `invalidarDeposito(loteId: string, id: string, quem: string): Promise<Registo | null>`: lê os dois lotes, tira o registo dos dois, devolve o registo confidencial para a auditoria.

- [ ] Steps: testes (registo novo cria o lote com `total`/`n` certos; segundo registo acrescenta; correção que muda de mês tira do lote antigo e põe no novo; listar devolve só os meus `portal-dep-`); FAIL; implementar; PASS; commit.

### Task 4: regras do Firestore

**Files:** Modify `firestore.rules`; Test `tests/rules/firestore.rules.test.ts`

- [ ] Regra `match /depositos_anexos/{id}`: `allow create: if canWriteCommunity(request.resource.data.comunidadeId) && periodOpen(request.resource.data.periodo)`; `allow read: if isActive() && myNivel() >= 1 && inScope(resource.data.comunidadeId)`; `allow delete: if (canWriteCommunity(resource.data.comunidadeId) && resource.data.criadoPor == myEmail()) || podeMod('dados','aprovar')`.
- [ ] Testes: Supervisor com Dados Editar cria anexo na sua comunidade e não noutra; Basic sem Dados não cria; leitura com nível Público recusada; lotes_conf `set merge` com `arrayUnion` por Dados Editar nível Privado aceite.
- [ ] Commit. Os testes de regras correm só no CI.

### Task 5: app Depósitos (#/registar-deposito)

**Files:** Create `src/depositos/DepositosApp.tsx`; Modify `src/App.tsx` (rota lazy `/depositos/*`), `src/presencas/LoginPresencas.tsx` (prop `marca = 'Presenças.'`), `src/components/Layout.tsx` (item "Registar depósito" no grupo Dados Externos, `ver: (p) => p.mod('dados','editar')`, link externo para `#/depositos`), `src/presencas/PresencasApp.tsx` (botão "Registar depósitos" no painel Perfil quando `mod('dados','editar')`); Test `tests/unit/depositosPagina.test.tsx`

**Interfaces — Consumes:** Tasks 1 a 3.

- Ecrã com cabeçalho "Depósitos." e dois separadores: **Registar** e **Os meus**.
- Registar: campos na ordem Comunidade, Conta (dois botões CGD / Santander), Data do talão, Valor (€), Mês/Ano da folha de caixa (lista `opcoesCaixa`), Anexos (input `accept="image/*" capture="environment" multiple`, miniaturas, remover), Descrição. Botão "Registar depósito". Sucesso: "Depósito de 125,50 € registado (Moita, CGD, 30/11/2026)."
- Os meus: lista do ano (data, comunidade, conta, valor, "Ver anexo"); "Corrigir" quando o mês está aberto.
- Sem `mod('dados','editar')`: "Não tem acesso ao registo de depósitos."
- Auditoria: `auditar(email, 'depósito registado' | 'depósito corrigido', resumo sem dados pessoais)`.
- [ ] Testes (render com mocks, como `delegacoesPagina.test.tsx`): mostra os campos pela ordem; sem acesso mostra o aviso; valor inválido mostra o erro. FAIL → implementar → PASS → commit.

### Task 6: Depósitos no portal (anexo e inválido)

**Files:** Modify `src/pages/Fonte.tsx`; Test acrescentar a `tests/unit/paginas.test.tsx` se já testa Fonte, senão `tests/unit/fonteDepositos.test.tsx`

- Na origem `depositos`, registos `portal-dep-…` mostram a etiqueta "Portal" e o link "Ver anexo" (janela com as imagens).
- Com `mod('dados','aprovar') && temNivel('confidencial')`: "Marcar inválido" pede confirmação, chama `invalidarDeposito` e audita `depósito inválido` com data, valor, comunidade, conta.
- [ ] Testes, FAIL, implementar, PASS, commit.

### Task 7: documentação e verificação final
- [ ] `docs/MEMORIA.md`: entrada do PR (inclui "publicar firestore.rules"); manual curto em `docs/` não é preciso.
- [ ] `npx tsc -b`, `npx vitest run tests/unit`, `npm run build` verdes; PR; CI verde; perguntar antes do Squash and merge.
