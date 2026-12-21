import { beforeEach, describe, expect, it, vi } from 'vitest';

// Firestore em memória: só o que a gravação dos depósitos usa.
const docs = new Map<string, Record<string, unknown>>();
type Sentinela = { __op: 'union' | 'remove' | 'inc'; v: unknown[] | number };
const eSent = (x: unknown): x is Sentinela => !!x && typeof x === 'object' && '__op' in (x as object);
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function aplicar(ant: Record<string, unknown> | undefined, novo: Record<string, unknown>, merge: boolean) {
  const out: Record<string, unknown> = merge ? { ...(ant ?? {}) } : {};
  for (const [k, v] of Object.entries(novo)) {
    if (!eSent(v)) { out[k] = v; continue; }
    const atual = out[k];
    if (v.__op === 'inc') out[k] = Number(atual ?? 0) + (v.v as number);
    else if (v.__op === 'union') out[k] = [...((atual as unknown[]) ?? []), ...(v.v as unknown[]).filter((x) => !((atual as unknown[]) ?? []).some((y) => igual(x, y)))];
    else out[k] = ((atual as unknown[]) ?? []).filter((y) => !(v.v as unknown[]).some((x) => igual(x, y)));
  }
  return out;
}
vi.mock('../../src/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, col: string, id: string) => `${col}/${id}`,
  getDoc: async (ref: string) => ({ exists: () => docs.has(ref), data: () => docs.get(ref) }),
  setDoc: async (ref: string, v: Record<string, unknown>, o?: { merge?: boolean }) => { docs.set(ref, aplicar(docs.get(ref), v, !!o?.merge)); },
  updateDoc: async (ref: string, v: Record<string, unknown>) => { if (!docs.has(ref)) throw new Error('sem documento'); docs.set(ref, aplicar(docs.get(ref), v, true)); },
  deleteDoc: async (ref: string) => { docs.delete(ref); },
  runTransaction: async (_db: unknown, fn: (t: unknown) => Promise<unknown>) => fn({
    get: async (ref: string) => ({ exists: () => docs.has(ref), data: () => docs.get(ref) }),
    set: (ref: string, v: Record<string, unknown>) => { docs.set(ref, aplicar(undefined, v, false)); },
    delete: (ref: string) => { docs.delete(ref); },
  }),
  arrayUnion: (...v: unknown[]) => ({ __op: 'union', v }),
  arrayRemove: (...v: unknown[]) => ({ __op: 'remove', v }),
  increment: (v: number) => ({ __op: 'inc', v }),
}));
const lotesPriv = () => [...docs.entries()].filter(([k]) => k.startsWith('lotes/')).map(([, v]) => v);
vi.mock('../../src/lib/db', () => ({ listarLotes: async () => lotesPriv() }));

import { corrigirDeposito, invalidarDeposito, lerAnexoDeposito, listarMeusDepositos, registarDeposito } from '../../src/lib/depositosDb';
import { registosDeposito, type EntradaDeposito } from '../../src/lib/depositos';

const eu = { email: 'ana@exemplo.pt', nome: 'Ana Silva' };
const base: EntradaDeposito = { comunidadeId: 'moita', conta: 'CGD', data: '2026-11-30', valor: '100', caixa: '11/2026', descricao: 'Culto' };
const novo = async (id: string, e: Partial<EntradaDeposito> = {}) => {
  const ent = { ...base, ...e };
  return { ...(await registosDeposito(ent, eu, id, 'agora')), comunidadeId: ent.comunidadeId };
};

describe('depósitos no Firestore', () => {
  beforeEach(() => docs.clear());

  it('registo novo: cria o lote privado e o confidencial, com total e número, e guarda o anexo', async () => {
    await registarDeposito(await novo('portal-dep-1'), ['data:image/jpeg;base64,AAA'], eu.email);
    const p = docs.get('lotes/depositos_2026_11_moita')!;
    expect(p).toMatchObject({ origem: 'depositos', ano: 2026, mes: 11, periodo: '2026-11', comunidadeId: 'moita', total: 100, n: 1 });
    expect((p.registos as { pessoa?: string }[])[0].pessoa).toBeUndefined();
    const c = docs.get('lotes_conf/depositos_2026_11_moita')!;
    expect(c).toMatchObject({ total: 100, n: 1, comunidadeId: 'moita', periodo: '2026-11' });
    expect((c.registos as { pessoa?: string }[])[0].pessoa).toBe('Ana Silva');
    expect(await lerAnexoDeposito('portal-dep-1')).toEqual(['data:image/jpeg;base64,AAA']);
  });

  it('segundo registo no mesmo lote acrescenta (não substitui)', async () => {
    await registarDeposito(await novo('portal-dep-1'), ['x'], eu.email);
    await registarDeposito(await novo('portal-dep-2', { valor: '50,25' }), ['y'], eu.email);
    expect(docs.get('lotes/depositos_2026_11_moita')).toMatchObject({ total: 150.25, n: 2 });
    expect(docs.get('lotes_conf/depositos_2026_11_moita')).toMatchObject({ total: 150.25, n: 2 });
  });

  it('se o lote falhar (ex.: mês fechado), o anexo não fica guardado', async () => {
    const r = await novo('portal-dep-3');
    docs.set('lotes/depositos_2026_11_moita', { registos: 'estragado' } as unknown as Record<string, unknown>);
    await expect(registarDeposito(r, ['x'], eu.email)).rejects.toThrow();
    expect(docs.has('depositos_anexos/portal-dep-3')).toBe(false);
  });

  it('correção que muda de mês sai do lote antigo e entra no novo, nos dois níveis', async () => {
    const antes = await novo('portal-dep-1');
    await registarDeposito(antes, ['x'], eu.email);
    const depois = await novo('portal-dep-1', { data: '2026-12-01', valor: '80' });
    await corrigirDeposito(antes, depois, eu.email);
    expect(docs.get('lotes/depositos_2026_11_moita')).toMatchObject({ total: 0, n: 0, registos: [] });
    expect(docs.get('lotes/depositos_2026_12_moita')).toMatchObject({ total: 80, n: 1 });
    expect(docs.get('lotes_conf/depositos_2026_11_moita')).toMatchObject({ total: 0, n: 0, registos: [] });
    expect(docs.get('lotes_conf/depositos_2026_12_moita')).toMatchObject({ total: 80, n: 1 });
  });

  it('correção no mesmo lote troca o registo sem duplicar', async () => {
    const antes = await novo('portal-dep-1');
    await registarDeposito(antes, ['x'], eu.email);
    await corrigirDeposito(antes, await novo('portal-dep-1', { valor: '120' }), eu.email);
    expect(docs.get('lotes/depositos_2026_11_moita')).toMatchObject({ total: 120, n: 1 });
    expect(docs.get('lotes_conf/depositos_2026_11_moita')).toMatchObject({ total: 120, n: 1 });
  });

  it('correção para um mês fechado falha sem tirar o registo do mês original', async () => {
    const antes = await novo('portal-dep-1');
    await registarDeposito(antes, ['x'], eu.email);
    docs.set('lotes/depositos_2026_12_moita', { registos: 'fechado' } as unknown as Record<string, unknown>);
    await expect(corrigirDeposito(antes, await novo('portal-dep-1', { data: '2026-12-01' }), eu.email)).rejects.toThrow();
    expect(docs.get('lotes/depositos_2026_11_moita')).toMatchObject({ total: 100, n: 1 });
  });

  it('os meus depósitos: só os do portal registados por mim', async () => {
    await registarDeposito(await novo('portal-dep-1'), ['x'], eu.email);
    const outro = await registosDeposito(base, { email: 'rui@exemplo.pt', nome: 'Rui' }, 'portal-dep-9', 'agora');
    await registarDeposito({ ...outro, comunidadeId: 'moita' }, ['z'], 'rui@exemplo.pt');
    const meus = await listarMeusDepositos({ email: eu.email, papel: 'leitura', nivel: 'privado', comunidades: ['moita'] }, 2026);
    expect(meus.map((m) => m.registo.id)).toEqual(['portal-dep-1']);
  });

  it('inválido: sai dos dois lotes e devolve o registo confidencial', async () => {
    await registarDeposito(await novo('portal-dep-1'), ['x'], eu.email);
    const r = await invalidarDeposito('depositos_2026_11_moita', 'portal-dep-1');
    expect(r?.pessoa).toBe('Ana Silva');
    expect(docs.get('lotes/depositos_2026_11_moita')).toMatchObject({ total: 0, n: 0 });
    expect(docs.get('lotes_conf/depositos_2026_11_moita')).toMatchObject({ total: 0, n: 0 });
  });
});
