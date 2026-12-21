# Registo de depósitos no portal (desenho)

Data: 21/12/2026. Aprovado pelo CAF em 21/12/2026 ("sim avança com isso").

## Porquê
Descontinuar o formulário Jotform "CCLX - REGISTO DE DEPÓSITOS" (240082801669356). Os depósitos passam a ser registados no próprio Portal CAF; depois de estar a funcionar, o CAF desliga o formulário no Jotform (não se apaga nada no Jotform).

## O que o CAF confirmou
- Os pressupostos do Jotform mantêm-se: comunidade, conta (CGD ou Santander), data do talão, valor, mês/ano da folha de caixa, anexo do talão e da folha de caixa, descrição opcional; nome e email de quem regista.
- Desenho aprovado: ecrã "Registar depósito" na app do telemóvel (#/presencas), para quem tem **Dados Externos Editar**, nas suas comunidades; nome e email vêm da conta; anexo obrigatório; lista dos depósitos que a pessoa registou, com correção enquanto o mês estiver aberto; no portal, Depósitos mostra os registos novos ao lado dos antigos, com o anexo, e quem tem **Dados Externos Aprovar** pode marcar um registo como inválido.

## Abordagens consideradas
1. **Gravar nos lotes de depósitos que já existem (escolhida).** Cada depósito é um registo com id `portal-…` no lote do mês e da comunidade (`lotes` sem dados pessoais, `lotes_conf` com nome e email). A sincronização do Jotform já preserva os registos `portal-…`; Reconciliação, resumos e Fonte continuam iguais.
2. Coleção nova só para depósitos. Obrigaria a juntar duas fontes em todos os ecrãs e cálculos que usam depósitos. Rejeitada.
3. Continuar no Jotform com um formulário melhorado. Contraria o objetivo (descontinuar o Jotform).

## Desenho
- **Quem:** módulo **Depósitos** Editar (decisão de 21/12/2026; Dados Externos Editar vale o mesmo até à limpeza do PR 3) e nível Privado ou mais (Master e Admin incluídos). Endereço: `#/registar-deposito` (o `#/depositos` já é o ecrã Depósitos de coletas do portal). Comunidades: as da pessoa, sem a Geral.
- **Campos:** Comunidade; Conta (CGD | Santander); Data do talão (dd/mm/aaaa, não futura); Valor (> 0, 2 casas); Mês/Ano da folha de caixa (MM/AAAA, lista); Anexos (fotografia ou imagem do talão e da folha de caixa, 1 a 3 imagens, obrigatório); Descrição (opcional).
- **Registo gravado** (mês = mês da data do talão; meses fechados recusados):
  - `lotes/depositos_AAAA_MM_<comunidade>`: `{ id: 'portal-dep-…', data, valor, categoria: 'Coletas em dinheiro', pessoaRef, extra: { conta, caixa, registadoEm } }`.
  - `lotes_conf/…` (mesmo id): o mesmo com `pessoa` (nome da conta) e `email`. A descrição fica nos dois níveis (o ecrã pede para não escrever nomes), para quem regista poder corrigir o registo confidencial sem o ler. A pessoa que regista pode não ter nível Confidencial: a escrita usa `arrayUnion` e `increment`, sem ler o lote confidencial.
- **Anexos:** o plano gratuito do Firebase não guarda ficheiros. As imagens são reduzidas no telemóvel (JPEG, lado maior 1600 px) e guardadas em `depositos_anexos/{idDoRegisto}` (até ~900 KB no total). PDF não é aceite nesta versão.
- **Correção:** só quem registou, enquanto o mês estiver aberto e o registo não tiver sido marcado inválido. Muda o registo nos dois lotes (no confidencial com `arrayRemove` do registo anterior e `arrayUnion` do novo).
- **Inválido:** no portal (Depósitos), quem tem Dados Externos Aprovar e nível Confidencial marca "Inválido": o registo sai dos dois lotes (deixa de contar, como "Registo Inválido" no Jotform) e fica na auditoria com todos os dados; o anexo fica guardado.
- **Regras do Firestore:** nova coleção `depositos_anexos` (criar: pode escrever na comunidade e mês aberto; ler: ativo, nível Privado ou mais, comunidade no âmbito; apagar: Dados Externos Aprovar). Publicar à parte.
- **Auditoria:** registar, corrigir e marcar inválido ficam na auditoria.

## Fora desta versão
- PDF nos anexos; notificações por email (precisam do plano pago).
- Migrar os anexos dos 801 registos antigos (continuam no Jotform).

## Limites conhecidos
- Se o CAF corrigir no portal um registo destes depois de criado, a correção pela própria pessoa deixa de ser possível (o registo confidencial já não é igual ao que ela gravou).
