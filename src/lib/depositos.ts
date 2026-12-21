/**
 * Registo de depósitos de coletas no portal (substitui o formulário Jotform "CCLX - REGISTO DE DEPÓSITOS").
 * Desenho: docs/superpowers/specs/2026-12-21-depositos-nativos-design.md
 * Cada depósito é um registo "portal-dep-…" no lote de depósitos do mês do talão e da comunidade:
 * sem dados pessoais em `lotes`; nome e email só em `lotes_conf`.
 */
import { parseNumero, r2 } from './format';
import { pseudonimo } from './fontes';
import type { Registo } from './types';

export type Conta = 'CGD' | 'Santander';
export const CONTAS: Conta[] = ['CGD', 'Santander'];
export const CATEGORIA_DEPOSITO = 'Coletas em dinheiro';
export const ID_DEPOSITO = 'portal-dep-';
export const eDepositoDoPortal = (r: Pick<Registo, 'id'>) => r.id.startsWith(ID_DEPOSITO);

export interface EntradaDeposito { comunidadeId: string; conta: Conta | ''; data: string; valor: string; caixa: string; descricao: string }

/** Mensagem do primeiro erro (pela ordem do formulário) ou null. */
export function validarDeposito(e: EntradaDeposito, hoje: string, comunidades: string[]): string | null {
  if (!e.comunidadeId || !comunidades.includes(e.comunidadeId)) return 'Escolha a comunidade.';
  if (!e.conta || !CONTAS.includes(e.conta)) return 'Escolha a conta do depósito (CGD ou Santander).';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data)) return 'Indique a data do talão.';
  if (e.data > hoje) return 'A data do talão não pode ser futura.';
  const v = parseNumero(e.valor);
  if (!Number.isFinite(v) || v <= 0) return 'Indique o valor depositado (maior que zero).';
  if (!/^(0[1-9]|1[0-2])\/\d{4}$/.test(e.caixa)) return 'Escolha o mês da folha de caixa.';
  return null;
}

/** Meses da folha de caixa (MM/AAAA): do mês seguinte ao atual para trás, até janeiro do ano anterior. */
export function opcoesCaixa(hoje: string): string[] {
  const ano = Number(hoje.slice(0, 4));
  let a = ano, m = Number(hoje.slice(5, 7)) + 1;
  if (m > 12) { m = 1; a++; }
  const out: string[] = [];
  while (a > ano - 1 || (a === ano - 1 && m >= 1)) {
    out.push(`${String(m).padStart(2, '0')}/${a}`);
    if (--m < 1) { m = 12; a--; }
    if (a < ano - 1) break;
  }
  return out;
}

/** Registos privado e confidencial de um depósito, e o lote onde vão (mês da data do talão). */
export async function registosDeposito(e: EntradaDeposito, eu: { email: string; nome?: string }, id: string, agora: string) {
  const pessoa = eu.nome?.trim() || eu.email;
  const pessoaRef = await pseudonimo({ id, data: e.data, valor: 0, categoria: '', email: eu.email });
  // A descrição fica nos dois níveis (o ecrã pede para não escrever nomes): assim quem regista consegue corrigir
  // o registo confidencial sem o poder ler (arrayRemove precisa do registo exato).
  const descricao = e.descricao.trim();
  const priv: Registo = {
    id, data: e.data, valor: r2(parseNumero(e.valor)), categoria: CATEGORIA_DEPOSITO, ...(descricao ? { descricao } : {}),
    ...(pessoaRef ? { pessoaRef } : {}), extra: { conta: e.conta, caixa: e.caixa, registadoEm: agora },
  };
  const conf: Registo = { ...priv, pessoa, email: eu.email };
  const periodo = e.data.slice(0, 7);
  return { priv, conf, periodo, loteId: `depositos_${e.data.slice(0, 4)}_${e.data.slice(5, 7)}_${e.comunidadeId}` };
}

/** Formulário a partir de um registo (para corrigir). */
export function entradaDeRegisto(r: Registo, comunidadeId: string): EntradaDeposito {
  return {
    comunidadeId, conta: (String(r.extra?.conta ?? '') as Conta) || '', data: r.data, valor: r.valor.toFixed(2).replace('.', ','),
    caixa: String(r.extra?.caixa ?? ''), descricao: r.descricao ?? '',
  };
}

/** Registo confidencial de um registo privado do portal, para quem o registou (o mesmo objeto que foi gravado). */
export const confDe = (priv: Registo, eu: { email: string; nome?: string }): Registo => ({ ...priv, pessoa: eu.nome?.trim() || eu.email, email: eu.email });

/** Último domingo até `hoje` (o próprio dia, se for domingo), AAAA-MM-DD. */
export function ultimoDomingo(hoje: string): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/**
 * Aviso "tem algum depósito por registar?": de segunda a quarta, devolve o último domingo se a pessoa ainda não
 * registou nenhum depósito com data desde esse domingo e não disse "não há depósito" para ele (`dispensado`); senão null.
 */
export function domingoPorRegistar(hoje: string, meus: Pick<Registo, 'data'>[], dispensado?: string | null): string | null {
  const dia = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  if (dia < 1 || dia > 3) return null;
  const domingo = ultimoDomingo(hoje);
  if (dispensado === domingo || meus.some((r) => r.data >= domingo)) return null;
  return domingo;
}
