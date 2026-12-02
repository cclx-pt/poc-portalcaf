import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
const sync = <T,>(v: T) => Object.assign(Promise.resolve(v), { __sync: v });
vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ acesso: { email: 'ana@x.pt', papel: 'registos', nivel: 'publico', comunidades: ['porto', 'almada'], podeDelegar: true }, pode: () => true }) }));
vi.mock('../../src/firebase', () => ({ db: {} }));
vi.mock('../../src/lib/db', () => ({
  listarDelegacoes: () => sync([
    { email: 'rui@x.pt', nome: 'Rui', papel: 'registos', nivel: 'publico', comunidades: ['porto'], ativo: true, delegadoPor: 'ana@x.pt', expiraEm: '2099-12-31' },
    { email: 'eva@x.pt', nome: 'Eva', papel: 'registos', nivel: 'publico', comunidades: ['almada'], ativo: true, delegadoPor: 'ana@x.pt', expiraEm: '2020-01-31' },
  ]),
  criarDelegacao: async () => {}, apagarDelegacao: async () => {}, auditar: async () => {},
}));
vi.mock('../../src/components/ui', async (orig) => ({
  ...(await orig<typeof import('../../src/components/ui')>()),
  useCarregar: (fn: () => Promise<unknown> & { __sync?: unknown }) => ({ dados: fn().__sync, erro: null, aCarregar: false, recarregar: async () => {} }),
}));

describe('app Presenças › Delegações', () => {
  it('lista as delegações (comunidades, até quando, expiradas) e o botão de novo acesso', async () => {
    const { Delegacoes } = await import('../../src/presencas/Delegacoes');
    const html = renderToString(<Delegacoes comunidades={[{ id: 'porto', nome: 'Porto' }, { id: 'almada', nome: 'Almada' }]} />).replace(/<!-- -->/g, '');
    for (const t of ['Rui', 'rui@x.pt', 'Porto · Até 31/12/2099', 'Almada · Expirou a 31/01/2020', 'Eliminar acesso', 'Novo acesso']) expect(html).toContain(t);
  });
});
