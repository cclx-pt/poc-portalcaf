import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, collection, query, where, getDocs, Timestamp } from 'firebase/firestore';

let env: RulesTestEnvironment;

const MASTER = 'tesouraria@cclx.pt';
const CAF = 'caf@exemplo.pt';
const TES_CDR = 'tes.caldas@exemplo.pt';
const LEITOR = 'leitor@exemplo.pt';
const REG_CDR = 'registos.caldas@exemplo.pt';

function as(email: string, verified = true) {
  return env.authenticatedContext(email, { email, email_verified: verified }).firestore();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-caf',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', CAF), { papel: 'caf', nivel: 'confidencial', comunidades: ['*'], ativo: true });
    await setDoc(doc(db, 'users', TES_CDR), { papel: 'tesoureiro', nivel: 'privado', comunidades: ['caldas-da-rainha'], ativo: true });
    await setDoc(doc(db, 'users', LEITOR), { papel: 'leitura', nivel: 'publico', comunidades: ['*'], ativo: true });
    await setDoc(doc(db, 'users', REG_CDR), { papel: 'registos', nivel: 'publico', comunidades: ['caldas-da-rainha'], ativo: true });
    await setDoc(doc(db, 'lotes', 'assistencia_2026_03_caldas-da-rainha'), { origem: 'assistencia', comunidadeId: 'caldas-da-rainha', periodo: '2026-03', registos: [] });
    await setDoc(doc(db, 'lotes', 'assistencia_2026_03_almada'), { origem: 'assistencia', comunidadeId: 'almada', periodo: '2026-03', registos: [] });
    await setDoc(doc(db, 'lotes_conf', 'contribuir_2026_03_caldas-da-rainha'), { comunidadeId: 'caldas-da-rainha', periodo: '2026-03', registos: [] });
    await setDoc(doc(db, 'lotes', 'contribuir_2026_03_caldas-da-rainha'), { comunidadeId: 'caldas-da-rainha', periodo: '2026-03', registos: [] });
    await setDoc(doc(db, 'lotes', 'contribuir_2026_03_almada'), { comunidadeId: 'almada', periodo: '2026-03', registos: [] });
    await setDoc(doc(db, 'custos_fixos', 'cdr-vencimentos'), { comunidadeId: 'caldas-da-rainha', nivel: 'confidencial', rubrica: 'Vencimentos' });
    await setDoc(doc(db, 'custos_fixos', 'cdr-renda'), { comunidadeId: 'caldas-da-rainha', nivel: 'privado', rubrica: 'Renda' });
    await setDoc(doc(db, 'publico', '2026'), { site: { nome: 'CCLX', meses: [] } });
    await setDoc(doc(db, 'publico_sites', '2026'), { comunidades: [] });
    await setDoc(doc(db, 'fechos', '2026-01'), { estado: 'fechado' });
  });
});

describe('configuração da assistência', () => {
  it('utilizadores ativos leem; só o Master escolhe o tipo de celebração', async () => {
    await assertSucceeds(getDoc(doc(as(LEITOR), 'config', 'assistencia')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'config', 'assistencia')));
    await assertFails(setDoc(doc(as(CAF), 'config', 'assistencia'), { eventoCelebracao: 'X' }));
    await assertSucceeds(setDoc(doc(as(MASTER), 'config', 'assistencia'), { eventoCelebracao: 'Celebração de Domingo' }));
  });
});

describe('pessoas (dados de referência confidenciais)', () => {
  it('só Master e CAF leem e gravam', async () => {
    const p = { nome: 'Ana', telefones: ['912345678'], emails: [], manual: true, fontes: [] };
    await assertFails(getDoc(doc(as(LEITOR), 'pessoas', 'p1')));
    await assertFails(getDoc(doc(as(TES_CDR), 'pessoas', 'p1')));
    await assertFails(setDoc(doc(as(TES_CDR), 'pessoas', 'p1'), p));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'pessoas', 'p1')));
    await assertSucceeds(setDoc(doc(as(CAF), 'pessoas', 'p1'), p));
    await assertSucceeds(getDoc(doc(as(CAF), 'pessoas', 'p1')));
    await assertSucceeds(setDoc(doc(as(MASTER), 'pessoas', 'p2'), p));
  });
});

describe('peso das comunidades', () => {
  it('lê quem está ativo; grava só master e CAF', async () => {
    await assertSucceeds(getDoc(doc(as(LEITOR), 'pesos', '2026-03')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'pesos', '2026-03')));
    await assertFails(setDoc(doc(as(LEITOR), 'pesos', '2026-03'), { ano: 2026, mes: 3, pesos: {} }));
    await assertFails(setDoc(doc(as(TES_CDR), 'pesos', '2026-03'), { ano: 2026, mes: 3, pesos: {} }));
    await assertSucceeds(setDoc(doc(as(CAF), 'pesos', '2026-03'), { ano: 2026, mes: 3, pesos: { almada: 100 } }));
    await assertSucceeds(setDoc(doc(as(MASTER), 'pesos', '2026-04'), { ano: 2026, mes: 4, pesos: { almada: 100 } }));
  });
});

describe('exceções de assistência', () => {
  it('qualquer utilizador ativo lê; só Master e CAF escrevem', async () => {
    await assertSucceeds(getDoc(doc(as(LEITOR), 'assistencia_excecoes', '2026-12-27_cclx')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'assistencia_excecoes', '2026-12-27_cclx')));
    await assertFails(setDoc(doc(as(TES_CDR), 'assistencia_excecoes', '2026-12-27_cclx'), { data: '2026-12-27', ambito: 'cclx' }));
    await assertSucceeds(setDoc(doc(as(CAF), 'assistencia_excecoes', '2026-12-27_cclx'), { data: '2026-12-27', ambito: 'cclx' }));
    await assertSucceeds(setDoc(doc(as(MASTER), 'assistencia_excecoes', '2026-12-20_almada'), { data: '2026-12-20', ambito: 'almada' }));
  });
});

describe('página pública', () => {
  it('qualquer pessoa lê o resumo público do site (CCLX)', async () => {
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'publico', '2026')));
  });
  it('as contas por comunidade só se leem com login', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'publico_sites', '2026')));
    await assertSucceeds(getDoc(doc(as(LEITOR), 'publico_sites', '2026')));
    await assertFails(setDoc(doc(as(LEITOR), 'publico_sites', '2026'), { comunidades: [] }));
    await assertSucceeds(setDoc(doc(as(CAF), 'publico_sites', '2026'), { comunidades: [] }));
  });
  it('sem login não lê dados privados', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'lotes', 'contribuir_2026_03_almada')));
  });
});

describe('master', () => {
  it('master fixo lê dados confidenciais sem perfil criado', async () => {
    await assertSucceeds(getDoc(doc(as(MASTER), 'lotes_conf', 'contribuir_2026_03_caldas-da-rainha')));
  });
  it('email não verificado não é master', async () => {
    await assertFails(getDoc(doc(as(MASTER, false), 'lotes_conf', 'contribuir_2026_03_caldas-da-rainha')));
  });
  it('só o master gere utilizadores', async () => {
    await assertSucceeds(setDoc(doc(as(MASTER), 'users', 'novo@exemplo.pt'), { papel: 'leitura' }));
    await assertFails(setDoc(doc(as(CAF), 'users', 'novo@exemplo.pt'), { papel: 'master' }));
  });
  it('master altera mês fechado', async () => {
    await assertSucceeds(setDoc(doc(as(MASTER), 'lotes', 'x'), { comunidadeId: 'almada', periodo: '2026-01', registos: [] }));
  });
});

describe('CAF', () => {
  it('lê confidencial de todas as comunidades', async () => {
    await assertSucceeds(getDoc(doc(as(CAF), 'lotes_conf', 'contribuir_2026_03_caldas-da-rainha')));
    await assertSucceeds(getDoc(doc(as(CAF), 'custos_fixos', 'cdr-vencimentos')));
  });
  it('não altera mês fechado', async () => {
    await assertFails(setDoc(doc(as(CAF), 'lotes', 'y'), { comunidadeId: 'almada', periodo: '2026-01', registos: [] }));
  });
  it('cria, altera e apaga entidades', async () => {
    await assertSucceeds(setDoc(doc(as(CAF), 'comunidades', 'nova'), { nome: 'Nova', ordem: 9, ativo: true }));
    await assertSucceeds(setDoc(doc(as(CAF), 'contas', 'cgd-principal'), { nome: 'CGD', iban: 'PT50000201231234567890154' }));
    await assertSucceeds(setDoc(doc(as(CAF), 'categorias', 'saida-x'), { nome: 'X', tipo: 'saida', nivel: 'privado' }));
    await assertSucceeds(setDoc(doc(as(CAF), 'custos_fixos', 'cdr-renda'), { comunidadeId: 'caldas-da-rainha', nivel: 'privado', rubrica: 'Renda' }));
  });
  it('fecha meses e publica', async () => {
    await assertSucceeds(setDoc(doc(as(CAF), 'fechos', '2026-02'), { estado: 'fechado' }));
    await assertSucceeds(setDoc(doc(as(CAF), 'publico', '2026'), { comunidades: [] }));
  });
});

describe('tesoureiro de Caldas da Rainha', () => {
  it('lê dados privados só da sua comunidade', async () => {
    await assertSucceeds(getDoc(doc(as(TES_CDR), 'lotes', 'contribuir_2026_03_caldas-da-rainha')));
    await assertFails(getDoc(doc(as(TES_CDR), 'lotes', 'contribuir_2026_03_almada')));
  });
  it('consulta filtrada pela sua comunidade funciona', async () => {
    const q = query(collection(as(TES_CDR), 'lotes'), where('comunidadeId', 'in', ['caldas-da-rainha']));
    await assertSucceeds(getDocs(q));
  });
  it('não lê dados confidenciais nem vencimentos', async () => {
    await assertFails(getDoc(doc(as(TES_CDR), 'lotes_conf', 'contribuir_2026_03_caldas-da-rainha')));
    await assertFails(getDoc(doc(as(TES_CDR), 'custos_fixos', 'cdr-vencimentos')));
    await assertSucceeds(getDoc(doc(as(TES_CDR), 'custos_fixos', 'cdr-renda')));
  });
  it('consulta custos fixos só até ao seu nível', async () => {
    const db = as(TES_CDR);
    await assertSucceeds(getDocs(query(collection(db, 'custos_fixos'), where('nivel', 'in', ['publico', 'privado']), where('comunidadeId', 'in', ['caldas-da-rainha']))));
    await assertFails(getDocs(query(collection(db, 'custos_fixos'), where('nivel', 'in', ['publico', 'privado', 'confidencial']), where('comunidadeId', 'in', ['caldas-da-rainha']))));
  });
  it('só consulta: não importa nem altera dados', async () => {
    await assertFails(setDoc(doc(as(TES_CDR), 'lotes', 'z'), { comunidadeId: 'caldas-da-rainha', periodo: '2026-04', registos: [] }));
    await assertFails(setDoc(doc(as(TES_CDR), 'lotes_conf', 'z'), { comunidadeId: 'caldas-da-rainha', periodo: '2026-04', registos: [] }));
  });
  it('lê o estado da sincronização; só o Master o escreve (sincronização forçada)', async () => {
    await assertSucceeds(getDoc(doc(as(TES_CDR), 'estado', 'sync')));
    await assertSucceeds(setDoc(doc(as(MASTER), 'estado', 'sync'), { ok: true }));
    await assertFails(setDoc(doc(as(CAF), 'estado', 'sync'), { ok: true }));
    await assertFails(setDoc(doc(as(TES_CDR), 'estado', 'sync'), { ok: true }));
  });
  it('não altera entidades nem custos fixos', async () => {
    await assertFails(setDoc(doc(as(TES_CDR), 'comunidades', 'nova'), { nome: 'Nova' }));
    await assertFails(setDoc(doc(as(TES_CDR), 'categorias', 'saida-x'), { nome: 'X' }));
    await assertFails(setDoc(doc(as(TES_CDR), 'custos_fixos', 'cdr-renda'), { comunidadeId: 'caldas-da-rainha', nivel: 'privado', rubrica: 'Renda' }));
    await assertFails(getDoc(doc(as(TES_CDR), 'contas', 'cgd-principal')));
  });
  it('não vê bancos nem publica', async () => {
    await assertFails(getDoc(doc(as(TES_CDR), 'banco_lotes', 'qualquer')));
    await assertFails(setDoc(doc(as(TES_CDR), 'publico', '2026'), { comunidades: [] }));
  });
});

describe('leitura (nível público)', () => {
  it('não lê dados privados', async () => {
    await assertFails(getDoc(doc(as(LEITOR), 'lotes', 'contribuir_2026_03_almada')));
  });
  it('não escreve', async () => {
    await assertFails(setDoc(doc(as(LEITOR), 'lotes', 'k'), { comunidadeId: 'almada', periodo: '2026-04', registos: [] }));
  });
});

describe('desconhecido', () => {
  it('utilizador sem perfil não lê nada privado', async () => {
    await assertFails(getDoc(doc(as('estranho@exemplo.pt'), 'lotes', 'contribuir_2026_03_almada')));
    await assertFails(getDoc(doc(as('estranho@exemplo.pt'), 'comunidades', 'almada')));
  });
  it('auditoria só aceita o próprio email', async () => {
    await assertFails(setDoc(doc(as(CAF), 'auditoria', 'a1'), { quem: 'outro@exemplo.pt', acao: 'x' }));
    await assertSucceeds(setDoc(doc(as(CAF), 'auditoria', 'a2'), { quem: CAF, acao: 'x' }));
  });
});

describe('registos (presenças da sua comunidade)', () => {
  const ass = (c: string, p = '2026-04') => ({ origem: 'assistencia', comunidadeId: c, periodo: p, registos: [] });
  it('lê presenças da sua comunidade, não de outras', async () => {
    await assertSucceeds(getDoc(doc(as(REG_CDR), 'lotes', 'assistencia_2026_03_caldas-da-rainha')));
    await assertFails(getDoc(doc(as(REG_CDR), 'lotes', 'assistencia_2026_03_almada')));
    await assertSucceeds(getDocs(query(collection(as(REG_CDR), 'lotes'), where('origem', '==', 'assistencia'), where('comunidadeId', 'in', ['caldas-da-rainha']))));
  });
  it('lê um lote ainda inexistente (para criar o primeiro registo do mês)', async () => {
    await assertSucceeds(getDoc(doc(as(REG_CDR), 'lotes', 'assistencia_2026_04_caldas-da-rainha')));
  });
  it('não lê dados financeiros nem resumos', async () => {
    await assertFails(getDoc(doc(as(REG_CDR), 'lotes', 'contribuir_2026_03_caldas-da-rainha')));
    await assertFails(getDoc(doc(as(REG_CDR), 'lotes_conf', 'contribuir_2026_03_caldas-da-rainha')));
    await assertFails(getDoc(doc(as(REG_CDR), 'custos_fixos', 'cdr-renda')));
    await assertFails(getDoc(doc(as(REG_CDR), 'banco_lotes', 'qualquer')));
  });
  it('regista presenças só na sua comunidade e em meses abertos', async () => {
    await assertSucceeds(setDoc(doc(as(REG_CDR), 'lotes', 'assistencia_2026_04_caldas-da-rainha'), ass('caldas-da-rainha')));
    await assertFails(setDoc(doc(as(REG_CDR), 'lotes', 'assistencia_2026_04_almada'), ass('almada')));
    await assertFails(setDoc(doc(as(REG_CDR), 'lotes', 'assistencia_2026_01_caldas-da-rainha'), ass('caldas-da-rainha', '2026-01')));
  });
  it('não escreve outras origens nem transforma lotes financeiros', async () => {
    await assertFails(setDoc(doc(as(REG_CDR), 'lotes', 'contribuir_2026_04_caldas-da-rainha'), { origem: 'contribuir', comunidadeId: 'caldas-da-rainha', periodo: '2026-04', registos: [] }));
    await assertFails(setDoc(doc(as(REG_CDR), 'lotes', 'contribuir_2026_03_caldas-da-rainha'), ass('caldas-da-rainha', '2026-03')));
    await assertFails(setDoc(doc(as(REG_CDR), 'resumos', '2026_caldas-da-rainha'), { meses: [] }));
  });
});

describe('bugs e melhorias', () => {
  const pedido = (email: string, extra: Record<string, unknown> = {}) => ({
    tipo: 'bug', titulo: 'Botão não grava', descricao: 'Ao clicar em gravar nada acontece.', ecra: 'TES-02', ecraNome: 'Reconciliação',
    caminho: '/reconciliacao', estado: 'novo', criadoPor: email, criadoEm: '2026-11-20T14:00:00Z', ...extra,
  });

  it('qualquer utilizador ativo regista em seu nome, como novo', async () => {
    await assertSucceeds(setDoc(doc(as(REG_CDR), 'pedidos', 'p1'), pedido(REG_CDR)));
    await assertSucceeds(setDoc(doc(as(LEITOR), 'pedidos', 'p2'), pedido(LEITOR, { tipo: 'melhoria' })));
    await assertFails(setDoc(doc(as(LEITOR), 'pedidos', 'p3'), pedido(CAF)));
    await assertFails(setDoc(doc(as(LEITOR), 'pedidos', 'p4'), pedido(LEITOR, { estado: 'resolvido' })));
    await assertFails(setDoc(doc(as(LEITOR), 'pedidos', 'p5'), pedido(LEITOR, { tipo: 'outro' })));
    // Ninguém cria um pedido já com plano aprovado (a automação implementaria um plano não revisto).
    await assertFails(setDoc(doc(as(LEITOR), 'pedidos', 'p9'), pedido(LEITOR, { plano: 'x', planoEstado: 'aprovado' })));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'pedidos', 'p6'), pedido('x@y.pt')));
  });

  it('com o registo desligado ninguém regista; só Master e CAF ligam e desligam', async () => {
    await assertFails(setDoc(doc(as(TES_CDR), 'config', 'pedidos'), { ativo: false }));
    await assertSucceeds(setDoc(doc(as(CAF), 'config', 'pedidos'), { ativo: false }));
    await assertFails(setDoc(doc(as(LEITOR), 'pedidos', 'p7'), pedido(LEITOR)));
    await assertSucceeds(setDoc(doc(as(MASTER), 'config', 'pedidos'), { ativo: true }));
    await assertSucceeds(setDoc(doc(as(LEITOR), 'pedidos', 'p7'), pedido(LEITOR)));
  });

  it('cada um lê os seus; Master e CAF leem todos e gerem estado, prioridade e nota', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'pedidos', 'p8'), pedido(LEITOR));
    });
    await assertSucceeds(getDoc(doc(as(LEITOR), 'pedidos', 'p8')));
    await assertFails(getDoc(doc(as(TES_CDR), 'pedidos', 'p8')));
    await assertSucceeds(getDoc(doc(as(CAF), 'pedidos', 'p8')));
    await assertFails(setDoc(doc(as(LEITOR), 'pedidos', 'p8'), pedido(LEITOR, { estado: 'resolvido' })));
    const { updateDoc, deleteDoc } = await import('firebase/firestore');
    await assertSucceeds(updateDoc(doc(as(CAF), 'pedidos', 'p8'), { estado: 'em-curso', prioridade: 'alta', atualizadoPor: CAF }));
    await assertFails(updateDoc(doc(as(CAF), 'pedidos', 'p8'), { titulo: 'Outro' }));
    await assertFails(deleteDoc(doc(as(LEITOR), 'pedidos', 'p8')));
    await assertSucceeds(deleteDoc(doc(as(MASTER), 'pedidos', 'p8')));
  });
});

describe('automação dos bugs e melhorias', () => {
  const base = { tipo: 'bug', titulo: 'Botão não grava', descricao: 'Ao clicar nada acontece.', ecra: 'TES-02', ecraNome: 'R', caminho: '/r', estado: 'novo', criadoPor: LEITOR, criadoEm: '2026-11-20T14:00:00Z' };
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'pedidos', 'q1'), { ...base, plano: 'Mudar X', planoEm: '2026-11-21T02:00:00Z', planoEstado: 'proposto' });
    });
  });

  it('só o Master aprova ou rejeita um plano proposto', async () => {
    const { updateDoc } = await import('firebase/firestore');
    await assertFails(updateDoc(doc(as(CAF), 'pedidos', 'q1'), { planoEstado: 'aprovado' }));
    await assertFails(updateDoc(doc(as(MASTER), 'pedidos', 'q1'), { planoEstado: 'pr-aberto' }));
    await assertFails(updateDoc(doc(as(MASTER), 'pedidos', 'q1'), { plano: 'Outro plano' }));
    await assertSucceeds(updateDoc(doc(as(MASTER), 'pedidos', 'q1'), { planoEstado: 'aprovado', planoDecididoPor: MASTER, planoDecididoEm: '2026-11-21T09:00:00Z' }));
    await assertFails(updateDoc(doc(as(MASTER), 'pedidos', 'q1'), { planoEstado: 'rejeitado' }));
  });

  it('só o Master pede nova análise; o CAF só liga e desliga o registo', async () => {
    const { updateDoc } = await import('firebase/firestore');
    await assertFails(updateDoc(doc(as(CAF), 'pedidos', 'q1'), { analisarAgoraEm: '2026-11-21T10:00:00Z' }));
    await assertSucceeds(updateDoc(doc(as(MASTER), 'pedidos', 'q1'), { analisarAgoraEm: '2026-11-21T10:00:00Z' }));
    await assertSucceeds(setDoc(doc(as(CAF), 'config', 'pedidos'), { ativo: true, alteradoPor: CAF }, { merge: true }));
    await assertFails(setDoc(doc(as(CAF), 'config', 'pedidos'), { analisarAgoraEm: '2026-11-21T10:00:00Z' }, { merge: true }));
    await assertSucceeds(setDoc(doc(as(MASTER), 'config', 'pedidos'), { analisarAgoraEm: '2026-11-21T10:00:00Z' }, { merge: true }));
  });
});

describe('índice de acessos do login', () => {
  it('sem login lê uma entrada mas não lista; só o Master escreve', async () => {
    const { collection, getDocs } = await import('firebase/firestore');
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'acessos', 'abc'), { ativo: true }); });
    const anon = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, 'acessos', 'abc')));
    await assertSucceeds(getDoc(doc(anon, 'acessos', 'nao-existe')));
    await assertFails(getDocs(collection(anon, 'acessos')));
    await assertFails(setDoc(doc(anon, 'acessos', 'x'), { ativo: true }));
    await assertFails(setDoc(doc(as(CAF), 'acessos', 'x'), { ativo: true }));
    await assertSucceeds(setDoc(doc(as(MASTER), 'acessos', 'x'), { ativo: true }));
    await assertSucceeds(getDocs(collection(as(MASTER), 'acessos')));
  });
});

describe('acessos adicionais e delegação (02/12/2026)', () => {
  const TES_MOITA = 'tes.moita@exemplo.pt';
  const DELEGA = 'delega.porto@exemplo.pt';
  const DELEGADO = 'delegado@exemplo.pt';
  const ass = (c: string, p = '2026-04') => ({ origem: 'assistencia', comunidadeId: c, periodo: p, registos: [] });
  const futuro = () => Timestamp.fromMillis(Date.now() + 7 * 864e5);
  const delegacao = (x: Record<string, unknown> = {}) => ({
    email: DELEGADO, nome: 'Rui', papel: 'registos', nivel: 'publico', comunidades: ['porto'], ativo: true,
    delegadoPor: DELEGA, delegadoEm: '2026-12-02T10:00:00Z', expiraEm: '2026-12-31', expiraEmTs: futuro(), ...x,
  });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', TES_MOITA), { papel: 'tesoureiro', nivel: 'privado', comunidades: ['moita'], registos: ['moita', 'barreiro'], podeDelegar: true, ativo: true });
      await setDoc(doc(db, 'users', DELEGA), { papel: 'registos', nivel: 'publico', comunidades: ['porto', 'almada'], podeDelegar: true, ativo: true });
      await setDoc(doc(db, 'lotes', 'assistencia_2026_03_barreiro'), ass('barreiro', '2026-03'));
    });
  });

  it('tesoureiro com o acesso adicional regista presenças nas comunidades do acesso, e só presenças', async () => {
    await assertSucceeds(setDoc(doc(as(TES_MOITA), 'lotes', 'assistencia_2026_04_barreiro'), ass('barreiro')));
    await assertSucceeds(getDoc(doc(as(TES_MOITA), 'lotes', 'assistencia_2026_03_barreiro')));
    await assertSucceeds(getDocs(query(collection(as(TES_MOITA), 'lotes'), where('origem', '==', 'assistencia'), where('comunidadeId', 'in', ['moita', 'barreiro']))));
    await assertFails(setDoc(doc(as(TES_MOITA), 'lotes', 'assistencia_2026_04_porto'), ass('porto')));
    await assertFails(setDoc(doc(as(TES_MOITA), 'lotes', 'contribuir_2026_04_barreiro'), { origem: 'contribuir', comunidadeId: 'barreiro', periodo: '2026-04', registos: [] }));
    await assertFails(setDoc(doc(as(TES_CDR), 'lotes', 'assistencia_2026_04_caldas-da-rainha'), ass('caldas-da-rainha')));
  });

  it('quem pode delegar cria um delegado Registos/Público nas suas comunidades, com expiração', async () => {
    await assertSucceeds(setDoc(doc(as(DELEGA), 'users', DELEGADO), delegacao()));
    await assertSucceeds(setDoc(doc(as(DELEGA), 'acessos', 'hash-delegado'), { ativo: true, delegadoPor: DELEGA }));
    await assertSucceeds(getDocs(query(collection(as(DELEGA), 'users'), where('delegadoPor', '==', DELEGA))));
  });

  it('a delegação não pode dar mais do que Registos/Público nas comunidades de quem delega', async () => {
    const d = as(DELEGA);
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ papel: 'tesoureiro' })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ nivel: 'privado' })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ comunidades: ['moita'] })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ comunidades: ['*'] })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ podeDelegar: true })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ delegadoPor: 'outro@x.pt' })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ expiraEmTs: Timestamp.fromMillis(Date.now() - 864e5) })));
    await assertFails(setDoc(doc(d, 'users', DELEGADO), delegacao({ registos: ['porto'] })));
    await assertFails(setDoc(doc(d, 'users', CAF), delegacao({ email: CAF })));
  });

  it('sem a marca podeDelegar, ou sendo delegado, não delega; só apaga as suas delegações', async () => {
    await assertFails(setDoc(doc(as(REG_CDR), 'users', DELEGADO), delegacao({ delegadoPor: REG_CDR, comunidades: ['caldas-da-rainha'] })));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', DELEGADO), { ...delegacao(), podeDelegar: true });
    });
    await assertFails(setDoc(doc(as(DELEGADO), 'users', 'outro@exemplo.pt'), delegacao({ email: 'outro@exemplo.pt', delegadoPor: DELEGADO })));
    const { deleteDoc } = await import('firebase/firestore');
    await assertFails(deleteDoc(doc(as(TES_MOITA), 'users', DELEGADO)));
    await assertFails(deleteDoc(doc(as(DELEGA), 'users', REG_CDR)));
    await assertSucceeds(deleteDoc(doc(as(DELEGA), 'users', DELEGADO)));
  });

  it('um acesso expirado deixa de valer', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', DELEGADO), delegacao({ expiraEmTs: Timestamp.fromMillis(Date.now() - 1000) }));
    });
    await assertFails(setDoc(doc(as(DELEGADO), 'lotes', 'assistencia_2026_04_porto'), ass('porto')));
    await assertFails(getDoc(doc(as(DELEGADO), 'config', 'assistencia')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', DELEGADO), delegacao());
    });
    await assertSucceeds(setDoc(doc(as(DELEGADO), 'lotes', 'assistencia_2026_04_porto'), ass('porto')));
  });
});

describe('modelo novo: perfis e módulos (02/12/2026)', () => {
  const ADMIN = 'admin@exemplo.pt';
  const SUP = 'sup.moita@exemplo.pt';
  const SUP_VER = 'sup.ver@exemplo.pt';
  const BASIC = 'basic.porto@exemplo.pt';
  const DEP = 'dep.moita@exemplo.pt';
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', ADMIN), { email: ADMIN, papel: 'caf', perfil: 'admin', modulos: {}, nivel: 'confidencial', comunidades: ['*'], ativo: true });
      await setDoc(doc(db, 'users', SUP), { email: SUP, papel: 'tesoureiro', perfil: 'supervisor', nivel: 'privado', comunidades: ['moita'], ativo: true,
        modulos: { tesouraria: 'aprovar', dados: 'editar', registos: 'editar', configuracao: 'aprovar' } });
      await setDoc(doc(db, 'users', SUP_VER), { email: SUP_VER, papel: 'tesoureiro', perfil: 'supervisor', nivel: 'privado', comunidades: ['moita'], ativo: true, modulos: { tesouraria: 'ver' } });
      await setDoc(doc(db, 'users', BASIC), { email: BASIC, papel: 'registos', perfil: 'basic', nivel: 'publico', comunidades: ['porto'], ativo: true, modulos: { registos: 'editar' } });
      await setDoc(doc(db, 'users', DEP), { email: DEP, papel: 'leitura', perfil: 'basic', nivel: 'privado', comunidades: ['moita'], ativo: true, modulos: { depositos: 'editar' } });
    });
  });

  it('Admin conta como CAF (configuração, bancos) e gere Supervisor e Basic, mas não Admin nem CAF', async () => {
    const a = as(ADMIN);
    await assertSucceeds(setDoc(doc(a, 'categorias', 'x'), { nome: 'X' }));
    await assertSucceeds(getDocs(collection(a, 'banco_lotes')));
    await assertSucceeds(setDoc(doc(a, 'users', 'novo@exemplo.pt'), { email: 'novo@exemplo.pt', papel: 'leitura', perfil: 'basic', modulos: { painel: 'ver' }, nivel: 'publico', comunidades: ['almada'], ativo: true }));
    await assertFails(setDoc(doc(a, 'users', 'outro.admin@exemplo.pt'), { email: 'outro.admin@exemplo.pt', papel: 'caf', perfil: 'admin', nivel: 'confidencial', comunidades: ['*'], ativo: true }));
    await assertFails(setDoc(doc(a, 'users', CAF), { email: CAF, papel: 'leitura', perfil: 'basic', nivel: 'publico', comunidades: ['*'], ativo: true }));
    await assertSucceeds(setDoc(doc(a, 'acessos', 'hash-novo'), { ativo: true }));
    const { deleteDoc } = await import('firebase/firestore');
    await assertSucceeds(deleteDoc(doc(a, 'users', BASIC)));
  });

  it('Admin delega a app Presenças sem a marca podeDelegar: cria, vê e apaga as suas delegações', async () => {
    const a = as(ADMIN);
    const d = { email: 'ajuda@exemplo.pt', nome: 'Ajuda', papel: 'registos', nivel: 'publico', comunidades: ['moita'], ativo: true,
      delegadoPor: ADMIN, delegadoEm: '2026-12-21T10:00:00Z', expiraEm: '2026-12-31', expiraEmTs: Timestamp.fromMillis(Date.now() + 7 * 864e5) };
    await assertSucceeds(setDoc(doc(a, 'users', 'ajuda@exemplo.pt'), d));
    await assertSucceeds(getDocs(query(collection(a, 'users'), where('delegadoPor', '==', ADMIN))));
    await assertFails(setDoc(doc(a, 'users', 'ajuda2@exemplo.pt'), { ...d, email: 'ajuda2@exemplo.pt', comunidades: ['*'] }));
    const { deleteDoc } = await import('firebase/firestore');
    await assertSucceeds(deleteDoc(doc(a, 'users', 'ajuda@exemplo.pt')));
  });

  it('Supervisor: Tesouraria Aprovar e Dados Externos Editar nas suas comunidades; nunca Configuração', async () => {
    const s = as(SUP);
    await assertSucceeds(setDoc(doc(s, 'banco_lotes', 'b-2026-05'), { periodo: '2026-05', registos: [] }));
    await assertSucceeds(setDoc(doc(s, 'custos_fixos', 'moita-renda'), { comunidadeId: 'moita', nivel: 'privado', rubrica: 'Renda' }));
    await assertFails(setDoc(doc(s, 'custos_fixos', 'cdr-renda2'), { comunidadeId: 'caldas-da-rainha', nivel: 'privado', rubrica: 'Renda' }));
    await assertFails(setDoc(doc(s, 'custos_fixos', 'moita-venc'), { comunidadeId: 'moita', nivel: 'confidencial', rubrica: 'Vencimentos' }));
    await assertSucceeds(setDoc(doc(s, 'fechos', '2026-09'), { estado: 'fechado' }));
    await assertSucceeds(setDoc(doc(s, 'lotes', 'contribuir_2026_05_moita'), { origem: 'contribuir', comunidadeId: 'moita', periodo: '2026-05', registos: [] }));
    await assertFails(setDoc(doc(s, 'lotes', 'contribuir_2026_05_almada'), { origem: 'contribuir', comunidadeId: 'almada', periodo: '2026-05', registos: [] }));
    await assertSucceeds(setDoc(doc(s, 'lotes', 'assistencia_2026_05_moita'), { origem: 'assistencia', comunidadeId: 'moita', periodo: '2026-05', registos: [] }));
    await assertFails(setDoc(doc(s, 'categorias', 'y'), { nome: 'Y' }));
    await assertFails(setDoc(doc(s, 'users', 'z@exemplo.pt'), { email: 'z@exemplo.pt', papel: 'leitura', perfil: 'basic', nivel: 'publico', comunidades: ['moita'], ativo: true }));
  });

  it('módulo Depósitos Editar: grava lotes de depósitos e anexos só na sua comunidade; nada mais dos dados externos', async () => {
    const { arrayUnion, increment } = await import('firebase/firestore');
    const d = as(DEP);
    const lote = (origem: string, c = 'moita') => ({ id: `${origem}_2026_11_${c}`, origem, ano: 2026, mes: 11, periodo: '2026-11', comunidadeId: c, total: 10, n: 1,
      registos: [{ id: 'portal-dep-1', data: '2026-11-30', valor: 10, categoria: 'Coletas em dinheiro' }] });
    await assertSucceeds(setDoc(doc(d, 'lotes', 'depositos_2026_11_moita'), lote('depositos')));
    await assertFails(setDoc(doc(d, 'lotes', 'depositos_2026_11_almada'), lote('depositos', 'almada')));
    await assertFails(setDoc(doc(d, 'lotes', 'contribuir_2026_11_moita'), lote('contribuir')));
    await assertSucceeds(setDoc(doc(d, 'lotes_conf', 'depositos_2026_11_moita'), { id: 'depositos_2026_11_moita', origem: 'depositos', ano: 2026, mes: 11, periodo: '2026-11', comunidadeId: 'moita',
      registos: arrayUnion({ id: 'portal-dep-1', pessoa: 'D', email: DEP }), total: increment(10), n: increment(1) }, { merge: true }));
    await assertSucceeds(setDoc(doc(d, 'depositos_anexos', 'portal-dep-1'), { comunidadeId: 'moita', periodo: '2026-11', imagens: ['x'], criadoPor: DEP, criadoEm: 'agora' }));
    await assertFails(setDoc(doc(as(SUP_VER), 'depositos_anexos', 'portal-dep-2'), { comunidadeId: 'moita', periodo: '2026-11', imagens: ['x'], criadoPor: SUP_VER, criadoEm: 'agora' }));
  });

  it('Depósitos no portal: Dados Editar grava o anexo e o lote confidencial sem o ler; os outros não', async () => {
    const { arrayUnion, increment } = await import('firebase/firestore');
    const s = as(SUP);
    const anexo = (quem: string, c = 'moita') => ({ comunidadeId: c, periodo: '2026-11', imagens: ['data:image/jpeg;base64,AA'], criadoPor: quem, criadoEm: 'agora' });
    await assertSucceeds(setDoc(doc(s, 'depositos_anexos', 'portal-dep-1'), anexo(SUP)));
    await assertFails(setDoc(doc(s, 'depositos_anexos', 'portal-dep-2'), anexo(SUP, 'almada')));
    await assertFails(setDoc(doc(s, 'depositos_anexos', 'portal-dep-3'), anexo('outro@exemplo.pt')));
    await assertSucceeds(getDoc(doc(s, 'depositos_anexos', 'portal-dep-1')));
    await assertFails(setDoc(doc(as(BASIC), 'depositos_anexos', 'portal-dep-4'), anexo(BASIC, 'porto')));
    await assertFails(getDoc(doc(as(BASIC), 'depositos_anexos', 'portal-dep-1')));
    const reg = { id: 'portal-dep-1', data: '2026-11-30', valor: 10, categoria: 'Coletas em dinheiro', pessoa: 'Sup', email: SUP };
    await assertSucceeds(setDoc(doc(s, 'lotes_conf', 'depositos_2026_11_moita'), { id: 'depositos_2026_11_moita', origem: 'depositos', ano: 2026, mes: 11, periodo: '2026-11', comunidadeId: 'moita',
      registos: arrayUnion(reg), total: increment(10), n: increment(1) }, { merge: true }));
    await assertFails(getDoc(doc(s, 'lotes_conf', 'depositos_2026_11_moita')));
    await assertSucceeds(getDoc(doc(s, 'lotes', 'depositos_2026_10_moita')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'lotes', 'depositos_2026_10_moita')));
  });

  it('Supervisor só com Tesouraria Ver lê os bancos mas não escreve nem fecha', async () => {
    const s = as(SUP_VER);
    await assertSucceeds(getDocs(collection(s, 'banco_lotes')));
    await assertFails(setDoc(doc(s, 'banco_lotes', 'b-2026-06'), { periodo: '2026-06', registos: [] }));
    await assertFails(setDoc(doc(s, 'fechos', '2026-06'), { estado: 'fechado' }));
    await assertFails(setDoc(doc(s, 'lotes', 'assistencia_2026_06_moita'), { origem: 'assistencia', comunidadeId: 'moita', periodo: '2026-06', registos: [] }));
  });

  it('Basic com Registos Editar regista só presenças nas suas comunidades', async () => {
    const b = as(BASIC);
    await assertSucceeds(setDoc(doc(b, 'lotes', 'assistencia_2026_06_porto'), { origem: 'assistencia', comunidadeId: 'porto', periodo: '2026-06', registos: [] }));
    await assertFails(setDoc(doc(b, 'lotes', 'assistencia_2026_06_almada'), { origem: 'assistencia', comunidadeId: 'almada', periodo: '2026-06', registos: [] }));
    await assertFails(getDocs(collection(b, 'banco_lotes')));
  });
});
