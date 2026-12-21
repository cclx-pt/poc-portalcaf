/**
 * Gravação dos depósitos registados no portal (desenho: docs/superpowers/specs/2026-12-21-depositos-nativos-design.md).
 * `lotes` (sem dados pessoais): transação, para não perder registos feitos ao mesmo tempo.
 * `lotes_conf` (com nome e email): arrayUnion/arrayRemove e increment, porque quem regista pode não ter nível Confidencial
 * (pode escrever, mas não ler esse lote).
 */
import { arrayRemove, arrayUnion, deleteDoc, doc, getDoc, increment, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { listarLotes, type Acesso } from './db';
import { eDepositoDoPortal } from './depositos';
import { pseudonimo } from './fontes';
import { r2 } from './format';
import type { Lote, Registo } from './types';

export interface DepositoGravado { priv: Registo; conf: Registo; loteId: string; periodo: string; comunidadeId: string }

const base = (d: DepositoGravado, quem: string) => ({
  id: d.loteId, origem: 'depositos' as const, ano: Number(d.periodo.slice(0, 4)), mes: Number(d.periodo.slice(5, 7)),
  periodo: d.periodo, comunidadeId: d.comunidadeId, atualizadoEm: new Date().toISOString(), atualizadoPor: quem,
});
const comTotais = (l: Omit<Lote, 'total' | 'n'> & Partial<Lote>): Lote => ({ ...l, total: r2(l.registos.reduce((s, r) => s + r.valor, 0)), n: l.registos.length } as Lote);
const registosDe = (dados: unknown): Registo[] => {
  if (dados == null) return [];
  const r = (dados as Lote).registos;
  if (!Array.isArray(r)) throw new Error('Lote de depósitos com um formato inesperado.');
  return r;
};

/** Acrescenta o registo privado ao lote (cria-o se preciso) e o confidencial ao lote confidencial. */
async function acrescentar(d: DepositoGravado, quem: string) {
  const ref = doc(db, 'lotes', d.loteId);
  await runTransaction(db, async (t) => {
    const s = await t.get(ref);
    const registos = [...registosDe(s.exists() ? s.data() : null).filter((r) => r.id !== d.priv.id), d.priv].sort((a, b) => a.data.localeCompare(b.data));
    t.set(ref, comTotais({ ...(s.exists() ? (s.data() as Lote) : {}), ...base(d, quem), registos }));
  });
  await setDoc(doc(db, 'lotes_conf', d.loteId), { ...base(d, quem), registos: arrayUnion(d.conf), total: increment(d.conf.valor), n: increment(1) }, { merge: true });
}

/** Tira o registo do lote privado (pelo id) e do confidencial (pelo registo exato). */
async function retirar(d: DepositoGravado, quem: string) {
  const ref = doc(db, 'lotes', d.loteId);
  await runTransaction(db, async (t) => {
    const s = await t.get(ref);
    if (!s.exists()) return;
    t.set(ref, comTotais({ ...(s.data() as Lote), atualizadoEm: new Date().toISOString(), atualizadoPor: quem, registos: registosDe(s.data()).filter((r) => r.id !== d.priv.id) }));
  });
  await updateDoc(doc(db, 'lotes_conf', d.loteId), { registos: arrayRemove(d.conf), total: increment(-d.conf.valor), n: increment(-1), atualizadoEm: new Date().toISOString(), atualizadoPor: quem });
}

/** Regista um depósito: primeiro o anexo; se os lotes falharem (ex.: mês fechado), o anexo é retirado. */
export async function registarDeposito(d: DepositoGravado, anexos: string[], quem: string): Promise<void> {
  const refAnexo = doc(db, 'depositos_anexos', d.priv.id);
  await setDoc(refAnexo, { comunidadeId: d.comunidadeId, periodo: d.periodo, imagens: anexos, criadoPor: quem, criadoEm: new Date().toISOString() });
  try {
    await acrescentar(d, quem);
  } catch (e) {
    try { await deleteDoc(refAnexo); } catch { /* fica órfão; não conta em nada */ }
    throw e;
  }
}

/**
 * Corrige um depósito do próprio (pode mudar de mês ou de comunidade). Primeiro grava o novo; só depois tira o antigo,
 * para que um mês fechado no destino não faça perder o registo.
 */
export async function corrigirDeposito(antes: DepositoGravado, depois: DepositoGravado, quem: string): Promise<void> {
  if (antes.loteId !== depois.loteId) {
    await acrescentar(depois, quem);
    await retirar(antes, quem);
    return;
  }
  // Mesmo lote: o privado troca-se pelo id; o confidencial tira o antigo e junta o novo.
  await runTransaction(db, async (t) => {
    const ref = doc(db, 'lotes', depois.loteId);
    const s = await t.get(ref);
    const registos = registosDe(s.exists() ? s.data() : null).map((r) => (r.id === depois.priv.id ? depois.priv : r)).sort((a, b) => a.data.localeCompare(b.data));
    t.set(ref, comTotais({ ...(s.data() as Lote), ...base(depois, quem), registos }));
  });
  const refC = doc(db, 'lotes_conf', depois.loteId);
  await updateDoc(refC, { registos: arrayRemove(antes.conf), total: increment(-antes.conf.valor), n: increment(-1) });
  await updateDoc(refC, { registos: arrayUnion(depois.conf), total: increment(depois.conf.valor), n: increment(1), atualizadoEm: new Date().toISOString(), atualizadoPor: quem });
}

/** Depósitos do portal registados por esta pessoa no ano (mais recentes primeiro). */
export async function listarMeusDepositos(a: Acesso, ano: number): Promise<{ lote: Lote; registo: Registo }[]> {
  const ref = await pseudonimo({ id: '', data: '', valor: 0, categoria: '', email: a.email });
  const lotes = await listarLotes(a, 'depositos', ano);
  return lotes.flatMap((lote) => (lote.registos ?? []).filter((r) => eDepositoDoPortal(r) && r.pessoaRef === ref).map((registo) => ({ lote, registo })))
    .sort((x, y) => y.registo.data.localeCompare(x.registo.data) || String(y.registo.extra?.registadoEm ?? '').localeCompare(String(x.registo.extra?.registadoEm ?? '')));
}

export async function lerAnexoDeposito(id: string): Promise<string[]> {
  const s = await getDoc(doc(db, 'depositos_anexos', id));
  return s.exists() ? ((s.data() as { imagens?: string[] }).imagens ?? []) : [];
}

/** Marca um depósito do portal como inválido: sai dos dois lotes. Exige nível Confidencial. Devolve o registo confidencial. */
export async function invalidarDeposito(loteId: string, id: string, quem = ''): Promise<Registo | null> {
  const [p, c] = await Promise.all([getDoc(doc(db, 'lotes', loteId)), getDoc(doc(db, 'lotes_conf', loteId))]);
  if (!p.exists()) return null;
  const conf = c.exists() ? registosDe(c.data()).find((r) => r.id === id) ?? null : null;
  const agora = { atualizadoEm: new Date().toISOString(), atualizadoPor: quem };
  await setDoc(doc(db, 'lotes', loteId), comTotais({ ...(p.data() as Lote), ...agora, registos: registosDe(p.data()).filter((r) => r.id !== id) }));
  if (c.exists()) await setDoc(doc(db, 'lotes_conf', loteId), comTotais({ ...(c.data() as Lote), ...agora, registos: registosDe(c.data()).filter((r) => r.id !== id) }));
  return conf;
}
