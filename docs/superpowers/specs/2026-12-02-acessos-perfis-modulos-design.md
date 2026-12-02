# Acessos: perfis, módulos e níveis de acesso (desenho)

Data: 02/12/2026. Substitui os papéis (Master, CAF, Tesoureiro, Leitura, Registos) e os remendos do #124 (acesso adicional "+ Registos").

## Decisões do CAF (02/12/2026)
1. Níveis de acesso por módulo: **Sem acesso, Ver, Editar, Aprovar** (cada um inclui o anterior).
2. **Uma lista de comunidades por pessoa**, que vale para todos os módulos.
3. **Admin pode criar e alterar** utilizadores Supervisor e Basic.
4. **Configuração só para Admin e Master**; **Tesouraria pode ser dada a um Supervisor**.

## Modelo
Cada utilizador (`users/{email}`) tem:
- **perfil**: `admin` | `supervisor` | `basic` (Master continua a ser a lista fixa de emails);
- **modulos**: nível por módulo (`painel`, `dados`, `tesouraria`, `analise`, `registos`, `ferramentas`, `configuracao`): `ver` | `editar` | `aprovar` (sem a chave = sem acesso);
- **nivel** de privacidade dos dados (Público, Privado, Confidencial), **comunidades** (`['*']` = todas), **ativo**;
- opcional: **expiraEm** (+ `expiraEmTs` para as regras), **podeDelegar**, **delegadoPor**, **delegadoEm**.

Perfis:
| Perfil | Módulos | Gere utilizadores |
|---|---|---|
| Master | todos em Aprovar, todas as comunidades, meses fechados, segredos | todos |
| Admin | todos em Aprovar (incluindo Configuração), todas as comunidades | Supervisor e Basic |
| Supervisor | os que lhe derem; **nunca Configuração** | só por delegação (Basic) |
| Basic | os que lhe derem; nunca Configuração | não |

Modelos (pré-preenchem a grelha; ajustam-se pessoa a pessoa):
- Supervisor: Painel Ver, Dados Externos Ver, Análise Ver, Tesouraria Ver, Registos Editar, Ferramentas Ver.
- Basic: Registos Editar.

## Módulos e o que cada nível permite
| Módulo | Ver | Editar | Aprovar |
|---|---|---|---|
| Painel | Painel | (nada a editar) | (igual a Editar) |
| Dados Externos | Entradas, Contribuir, Depósitos, Reembolsos | Corrigir e importar dados, recalcular resumos | Apagar dados importados |
| Tesouraria | Bancos, Reconciliação, Custos fixos, Orçamento | Importar extratos, classificar, custos fixos, orçamento | **Validar movimentos, fechar o mês, publicar, exportar para o contabilista** |
| Análise | Demonstração, Comparação, Relatório | (igual a Ver) | (igual a Ver) |
| Registos | Presenças por evento | Registar e corrigir presenças (app e portal) | Apagar registos de presenças |
| Ferramentas | Calculadora | Gravar como custos fixos (também exige Tesouraria Editar) | (igual a Editar) |
| Configuração | (só Admin e Master) | Configuração, Peso das comunidades, Pessoas, Bugs e melhorias | (igual a Editar) |

Utilizadores e Auditoria dependem do perfil (Master e Admin), não de módulo. Reabrir meses fechados continua só do Master.

Os dados que se veem dentro de cada módulo continuam limitados pelo **nível de privacidade** e pelas **comunidades**.

## Delegação (generaliza o #124)
Quem tem **podeDelegar** (Supervisor; Admin e Master gerem em Utilizadores) cria, na app Presenças e no portal, acessos **Basic** com:
- só módulos que ele próprio tem, com nível igual ou inferior, e nunca Configuração;
- nível de privacidade igual ou inferior ao seu; comunidades dentro das suas (nunca "todas");
- data de expiração obrigatória (sem prazo máximo). Um delegado não delega.

## Regras do Firestore
- `nivelMod(n)`: ver 1, editar 2, aprovar 3. `modulo(m)`: Master e Admin 3 (Configuração: só eles); os outros pelo mapa `modulos`.
- Coleções por módulo: `lotes`/`lotes_conf` → Dados Externos (assistência → Registos); `banco_lotes`, `regras_banco`, `custos_fixos`, `orcamentos*` → Tesouraria; `fechos`, `publico*` → Tesouraria Aprovar; `resumos` → leitura com Painel ou Análise, escrita com Dados Externos ou Tesouraria Editar; `categorias`, `comunidades`, `dimensoes`, `config`, `pesos`, `contas`, `pessoas` → leitura conforme hoje, escrita Configuração (Pessoas também lida com Tesouraria Ver, para o MB Way); `users`, `acessos` → Master, Admin (Supervisor e Basic) e delegação.
- "Validar movimento" é uma alteração dentro de um extrato: as regras exigem Tesouraria Editar; o Aprovar é imposto no ecrã. Fica registado como limite conhecido.

## Transição (sem parar o portal)
1. **PR 1** (modelo, regras e migração): as regras aceitam o modelo antigo **ou** o novo; o portal calcula os módulos a partir do papel antigo enquanto o perfil não for migrado. Botão do Master "Migrar perfis" (Utilizadores) grava o modelo novo, mantendo os campos antigos.
   - CAF → Admin; Tesoureiro → Supervisor (Painel, Dados Externos, Análise, Tesouraria em Ver); Leitura → Basic (Painel e Análise em Ver); Registos → Basic (Registos Editar).
   - "+ Registos" (#124): Registos Editar; as comunidades do acesso adicional **juntam-se** às do perfil (uma só lista). O ecrã mostra antes quem muda de âmbito.
2. **PR 2**: Utilizadores com a grelha de módulos e os modelos; menu, ecrãs e ações passam a ler os módulos.
3. **PR 3**: delegação genérica (app e portal) e limpeza dos campos e regras antigos.
Depois de cada PR, publicar `firestore.rules` na consola.
