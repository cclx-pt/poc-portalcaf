# Portal CAF · CCLX

Portal de gestão financeira do **Conselho Administrativo e Financeiro (CAF)** da CCLX (NIF 592015246).
Prova de conceito (PoC) funcional, com a identidade visual CAF (preto, branco e cinzentos; Montserrat).

- **Aplicação:** https://portalcaf.cclx.pt/
- **Página pública (sem login):** https://portalcaf.cclx.pt/#/publico
- **Firebase:** projeto `cclx-caf-portal` (Firestore em `europe-west1`, plano gratuito Spark)

## O que faz

| Área | Descrição |
|---|---|
| Painel | Custos x entradas por comunidade e consolidado, por mês, com cobertura dos custos fixos |
| Entradas, Depósitos, Reembolsos, Assistência | Só recebem e apresentam os dados dos formulários Jotform, sincronizados automaticamente 4 vezes por dia (importação manual CSV/Excel como recurso, só Master e CAF) |
| Bancos e bolsa geral | Importação de extratos CGD e Santander, conciliação automática com o Jotform, ofertas sem comunidade na bolsa geral e distribuição pela assistência de adultos do mesmo mês |
| Custos fixos | Tabela por comunidade, rubrica e período (início/fim), com nível de privacidade |
| Orçamento | Proposta gerada a partir do histórico, edição, aprovação pelo CAF, versões, previsto vs real com alertas de desvio > 10% |
| Fecho mensal | O CAF fecha meses (bloqueia alterações) e publica a página pública |
| Exportação | Excel mensal para o contabilista (movimentos + resumo) |
| Administração | CRUD de comunidades, contas bancárias (com IBAN validado) e categorias; utilizadores e perfis; ligação ao Jotform; auditoria |

## Análise (fase 1)

- **Rubricas e âmbito:** cada categoria tem uma rubrica da demonstração de resultados e um âmbito, **local** (fica na comunidade) ou **geral** (custos e proveitos da igreja toda). Configura-se em Configuração → Categorias; *Adicionar categorias dos dados* traz as categorias usadas no Jotform que ainda não estão na lista.
- **Repartição dos gerais:** no recálculo dos resumos, os valores em categorias gerais saem da comunidade onde foram registados e repartem-se pelas comunidades ativas conforme a **média de jovens e adultos dos últimos 12 meses** (inclui o ano anterior). Sem assistência em nenhuma comunidade, ficam em "Gerais por repartir". A bolsa geral mantém a regra do mesmo mês. O total CCLX não muda.
- **Privacidade:** categorias confidenciais (Vencimentos, Segurança Social) entram agregadas em "Outros custos de funcionamento".
- **Páginas:** *Demonstração de resultados* (colunas por comunidade + CCLX, ou por mês; separar local/gerais; detalhe por categoria; Excel) e *Comparação entre comunidades* (autossuficiência, défice coberto, valores por pessoa, barras, quadrantes e mapa de calor).
- **Cores dos gráficos:** paleta validada para daltonismo e visão normal (`src/lib/cores.ts`): entradas em azul/verde-água, saídas em laranja/violeta/amarelo, resultado em azul (positivo) e vermelho (negativo). Só nos gráficos; tabelas e interface mantêm a identidade CAF a preto e branco. Sem animação, para a impressão do relatório.
- **Relatório custos x entradas** (Análise): por comunidade ou CCLX, ano atual vs anterior, com assistência, mês a mês, custos fixos por rubrica, pressupostos e notas; botão *Imprimir / PDF*.
- **Registar presenças** (Registos): formulário equivalente ao Jotform "CCLX : Registo de Presenças" (data, evento com tipos configuráveis, comunidade, jovens e adultos, Jump, crianças, Connect's, observações). Grava só no portal, nos mesmos lotes mensais da assistência; o Jotform nunca é alterado. A releitura completa preserva estes registos. Acesso: Master, CAF e o perfil Registos (este só nas suas comunidades). Os campos numéricos começam em branco e as datas escrevem-se em dd/mm/aaaa. **Eventos (Configuração → Assistência, ao estilo Church Metrics):** cada evento tem nome, descrição, as contagens que recolhe (jovens e adultos, Jump, crianças, Connect's e outras que se acrescentem, ex.: Online), os dias da semana (qualquer ou específicos) e o horário (dia todo ou hh:mm–hh:mm). O formulário só mostra os eventos do dia da semana escolhido e só as contagens do evento; as não recolhidas ficam a 0. Sem configuração, os eventos derivam da lista antiga (a celebração ao domingo). **Contador e rascunho:** cada contagem tem um botão de contador (ecrã inteiro com +1 grande, −1, repor, e atalhos para mudar de contagem). Com data, evento e comunidade escolhidos, o registo fica em rascunho neste dispositivo a cada clique; os rascunhos podem ser retomados ou descartados e apagam-se ao gravar. **Correções:** qualquer registo de presenças (do portal ou do Jotform) pode ser corrigido por quem pode registar, dentro das suas comunidades e no mesmo mês. O registo guarda a última alteração (`alteradoPor`, `alteradoEm`) e a auditoria guarda o que mudou (valor antigo → novo). O Jotform não é alterado; a releitura completa mantém as correções.
- **Registos** (grupo novo): *Presenças por evento* (a antiga Assistência), *Batismos* e *Conversões*. Para já, Batismos e Conversões mostram os eventos correspondentes do Registo de Presenças; o registo individual fica para uma fase seguinte.
- **Presenças por evento:** na Configuração, o Master escolhe o **tipo de celebração** (campo "Evento" do Registo de Presenças, ex.: "Celebração de Domingo"); só esse tipo conta para as médias da bolsa geral, dos gerais e por pessoa, em qualquer dia. Sem escolha, contam os registos de domingo. A página tem filtro por tipo de evento (por defeito, o tipo de celebração). Mapa de **domingos sem registo** do tipo de celebração, por comunidade (filtro do topo) e quadro de **exceções** (toda a CCLX ou uma comunidade; editável por Master e CAF).
- Desenho e plano: [`docs/superpowers/specs`](docs/superpowers/specs) e [`docs/superpowers/plans`](docs/superpowers/plans).

## Login

- **Google** (OAuth).
- **Email sem senha:** a pessoa indica o email e recebe um link de acesso de uso único (Firebase Email Link). Não há senhas guardadas.
- Só entra quem tiver perfil ativo (ou for Master). O email tem de estar verificado (Google e link de email já o garantem).
- Um código numérico por email exigiria uma função no servidor e um serviço de envio de email (plano Blaze); fica como evolução.

## Perfis e privacidade

| Perfil | Âmbito | Pode |
|---|---|---|
| Master (`tesouraria@cclx.pt` e a conta do Ricardo Ribeiro) | Toda a CCLX | Tudo |
| CAF | Toda a CCLX | Criar, alterar e apagar entidades e custos fixos; importar; bancos; aprovar orçamento; fechar meses; publicar |
| Tesoureiro | A sua comunidade | Só consultar |
| Leitura | Comunidades atribuídas | Consultar até ao nível definido |
| Registos | Comunidades atribuídas (ou todas) | Só a área de presenças: registar novas e consultar as das suas comunidades. Sem dados financeiros. Entra na app Presenças (`#/presencas`) |

**App de presenças no telemóvel:** `https://portalcaf.cclx.pt/#/presencas` (app Presenças., mesmo login; pede login se for preciso e volta à app). O perfil Registos entra diretamente aqui; Master e CAF também a podem usar. A versão anterior (`#/registar`) foi retirada a 02/12/2026 e os links antigos abrem a app Presenças. Os registos do perfil Registos aparecem logo no mapa de presenças e nos domingos em falta; as médias atualizam no próximo cálculo (Master "Calcular" ou sincronização), porque recalcular os resumos exige dados financeiros.

Níveis: **Público** (sem login, só totais de meses fechados, grupos com menos de 3 registos escondidos, vencimentos dentro de "Custos de funcionamento"), **Privado** (detalhe com pseudónimos, sem nomes/NIF/email/IBAN), **Confidencial** (tudo).
A privacidade é imposta nas [regras do Firestore](firestore.rules), testadas em [tests/rules](tests/rules).

## Modelo de dados (Firestore)

- `users/{email}`: perfil (papel, nível, comunidades, ativo). Os Master estão fixos nas regras.
- `comunidades`, `contas`, `categorias`: configuração. O Barreiro termina a 31/10/2026; desde 01/11/2026 os registos do Barreiro contam para a Moita.
- `lotes_conf/{origem_ano_mes_comunidade}`: registos Jotform com dados pessoais (confidencial).
- `lotes/{...}`: os mesmos registos sem dados pessoais (privado). Lotes mensais em vez de um documento por registo, para caber no plano gratuito.
- `banco_lotes/{conta_ano_mes}`: movimentos bancários e a sua classificação (master e CAF).
- `custos_fixos`, `resumos/{ano_comunidade}`, `publico/{ano}`, `orcamentos/{ano}`, `orcamentos_versoes`, `fechos/{AAAA-MM}`, `auditoria`.

**Regras de cálculo.** Entradas = Contribuir + coletas depositadas + transferências bancárias atribuídas + quota da bolsa geral.
Saídas = custos fixos (tabela, meses decorridos) + despesas e reembolsos do Jotform + débitos bancários marcados para contabilizar.
Movimentos bancários conciliados com o Jotform não contam duas vezes.

## Sincronização automática com o Jotform

[`scripts/sync-jotform.ts`](scripts/sync-jotform.ts) corre no GitHub Actions ([sync-jotform.yml](.github/workflows/sync-jotform.yml)) às 05:23, 11:23, 17:23 e 23:23 UTC, e também à mão (Actions → *Sincronização automática Jotform* → *Run workflow*). Não precisa do plano Blaze.

- **Só dados novos (incremental):** cada sincronização pede ao Jotform apenas as submissões criadas depois da última integrada (marcador por formulário em `estado/sync`) e acrescenta-as aos lotes mensais, sem duplicar (chave = ID da submissão) e sem reescrever o que já existe. Meses fechados nunca são alterados. Só os anos com dados novos são recalculados.
- **Entradas só pagas:** do CONTRIBUIR só contam as submissões com o campo PAGO = "PAGO" (sincronização e importação por ficheiro). Os últimos 30 dias do CONTRIBUIR são sempre relidos, para apanhar contribuições que passam a PAGO depois de submetidas. Se o campo PAGO não for encontrado, nada é integrado e a sincronização dá erro.
- **Sincronização forçada:** o Master pode correr a mesma sincronização na hora, no portal (Configuração → *Sincronizar agora*). Usa o mesmo motor ([`src/lib/sync.ts`](src/lib/sync.ts)).
- **Sem sobreposições:** enquanto uma sincronização corre, outra não arranca (bloqueio de 20 minutos em `estado/sync`).
- **Modo completo (Reler tudo):** à mão, no portal (Configuração → *Reler tudo*, que pede a **data de referência**, proposta 01/01/2015) ou no GitHub (Run workflow → modo *completo*, campo *desde*). Relê tudo a partir dessa data e substitui os lotes dos meses abertos, o que também remove submissões apagadas no Jotform e registos anteriores à data. As submissões editadas no Jotform depois de integradas só são atualizadas neste modo.

1. Lê os 4 formulários desde 01/01/2025 (só leitura).
2. Grava lotes mensais por comunidade (confidencial e privado), sem tocar em meses fechados, e remove lotes de submissões apagadas.
3. Recalcula resumos e página pública.
4. Regista o resultado em `estado/sync` (visível no portal) e na auditoria.

A chave da API Jotform é lida do Firestore (`segredos/jotform`, guardada pelo Master em Configuração).

**Configuração (uma vez):** criar uma conta de serviço só com acesso ao Firestore e guardar a sua chave JSON no segredo do repositório `FIREBASE_SERVICE_ACCOUNT`:

1. Google Cloud Console → projeto `cclx-caf-portal` → IAM e administrador → Contas de serviço → Criar conta de serviço (`caf-sync`), com a função **Utilizador do Cloud Datastore** (`roles/datastore.user`).
2. Na conta criada → Chaves → Adicionar chave → JSON (descarrega um ficheiro).
3. GitHub → `cclx-pt/poc-portalcaf` → Settings → Secrets and variables → Actions → New repository secret: nome `FIREBASE_SERVICE_ACCOUNT`, valor = conteúdo do ficheiro JSON. Depois apagar o ficheiro do computador.

Alternativa sem chave (mais segura, mais passos): Workload Identity Federation entre o GitHub e o Google Cloud.

## Desenvolvimento

```bash
npm ci
npm run dev          # http://localhost:5173/
npm test             # lógica: importação, resumos, extratos
npm run test:rules   # regras de segurança no emulador (precisa de Java)
npm run build
```

Publicação: cada push para `main` publica no GitHub Pages ([pages.yml](.github/workflows/pages.yml)).
As regras do Firestore publicam-se com `npx firebase deploy --only firestore:rules` (ou colando `firestore.rules` na consola).

## Primeiros passos

1. Entrar com a conta Master (Google).
2. **Configuração → Inicializar dados de referência** (comunidades, contas, categorias, custos fixos reais de Caldas da Rainha).
3. Importar as exportações Jotform (Entradas, Depósitos, Reembolsos, Assistência) ou configurar a chave da API Jotform e sincronizar.
4. **Painel → Recalcular resumos.** Depois, em **Fecho mensal**, fechar os meses revistos e publicar.
5. Em **Utilizadores**, dar acesso ao CAF, aos tesoureiros (uma comunidade cada) e aos leitores.

## Decisões tomadas no PoC

- Só o Master e o CAF alteram entidades (comunidades, contas, categorias) e custos fixos. Entidades com dados associados não se apagam: desativam-se (`ativo = false`) e deixam de aparecer nas listas de escolha, mantendo o histórico. A verificação de dados associados é feita na aplicação; as regras limitam quem pode apagar.
- A chave da API Jotform fica no Firestore (só o Master e a sincronização automática a leem).
- Importação automática pelo GitHub Actions; os tesoureiros só consultam.

- Plano gratuito (Spark): sem Cloud Functions. Os cálculos e a anonimização correm no browser de quem importa; as regras garantem que cada perfil só lê o seu nível.
- Alojamento no GitHub Pages (sem credenciais no GitHub) em vez do Firebase Hosting.
- Lotes mensais por comunidade (um documento por mês, origem e comunidade) para respeitar os limites de escrita do plano gratuito.
- Importar um ficheiro substitui os meses que ele contém; usar sempre meses completos.
- Pseudónimos: SHA-256 do NIF/email/nome com um sal fixo (estável entre importações).
- Contas SNC-ESNL das categorias ficam vazias até serem definidas com o contabilista.
- Segurança Social de 2025 em Caldas da Rainha assumida igual à de 2026 (113,05 €).

## Decisões críticas pendentes

1. **Chave da API Jotform (evolução):** decidido manter no Firestore. Quando houver plano Blaze, pode passar para o Secret Manager.
2. **Plano Blaze:** necessário para sincronização automática, cópias de segurança agendadas e cálculos no servidor (dados confidenciais deixam de passar pelo browser).
3. **Propriedade do projeto Firebase:** adicionar `tesouraria@cclx.pt` como Owner (hoje está numa conta pessoal).
4. **Sal dos pseudónimos:** mover para um segredo no servidor (com o sal público, um pseudónimo pode ser confirmado por quem já conhece o NIF/email).
5. **Formato para o contabilista** e **mapa de contas SNC-ESNL** por categoria.
6. **Retenção de dados (RGPD)** e acordos de tratamento de dados com a Jotform e a Google.
7. **Verificação em dois passos** para Master e CAF (Identity Platform).
8. **Login por código numérico** (OTP por email) em vez de link: requer função no servidor e serviço de email.
