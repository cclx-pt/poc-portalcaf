import { describe, expect, it, vi } from 'vitest';

const listadas: string[] = [];
const gravados: { col: string; id: string; dados: Record<string, unknown> }[] = [];
vi.mock('../../src/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, col: string) => col,
  doc: (_db: unknown, col: string, id: string) => ({ col, id }),
  getDocs: async (col: string) => {
    listadas.push(col);
    const dados: Record<string, Record<string, unknown>[]> = {
      banco_lotes: [{ id: 'b1', periodo: '2026-11', registos: [{ id: 'm', categoria: '02.03 Comunicações' }] }],
      fechos: [], regras_banco: [], orcamentos: [],
    };
    return { docs: (dados[col] ?? []).map((d) => ({ id: d.id, data: () => d })) };
  },
  writeBatch: () => ({ set: (r: { col: string; id: string }, d: Record<string, unknown>) => gravados.push({ col: r.col, id: r.id, dados: d }), commit: async () => {} }),
}));
const listarCustosFixos = vi.fn(async () => [{ id: 'cf1', comunidadeId: 'almada', categoria: '02.03 Comunicações', nivel: 'privado' }]);
vi.mock('../../src/lib/db', () => ({ listarCustosFixos: (a: unknown) => listarCustosFixos(a) }));

describe('mudar o nome de uma categoria nos dados (Firestore)', () => {
  it('os custos fixos vêm da consulta por nível e comunidade (as regras não deixam listar a coleção toda)', async () => {
    const { renomearCategoriaNosDados } = await import('../../src/lib/renomearCategoriaDb');
    const acesso = { email: 'm@x.pt', papel: 'master', nivel: 'confidencial', comunidades: ['*'] } as never;
    const r = await renomearCategoriaNosDados('02.03 Comunicações', '02.03 Telecomunicações', acesso);
    expect(listadas).not.toContain('custos_fixos');
    expect(listarCustosFixos).toHaveBeenCalledWith(acesso);
    expect(r).toMatchObject({ lotesBanco: 1, custos: 1 });
    expect(gravados.find((g) => g.col === 'custos_fixos')?.dados.categoria).toBe('02.03 Telecomunicações');
  });
});
