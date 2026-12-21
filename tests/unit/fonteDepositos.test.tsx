import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
const sync = <T,>(v: T) => Object.assign(Promise.resolve(v), { __sync: v });
let aprovar = true;
vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({
  acesso: { email: 'caf@x.pt', papel: 'caf', nivel: 'confidencial', comunidades: ['*'] },
  temNivel: () => true, pode: () => false, mod: (m: string, n = 'ver') => m === 'dados' && (aprovar || n !== 'aprovar'),
}) }));
vi.mock('../../src/firebase', () => ({ db: {}, auth: {} }));
vi.mock('../../src/lib/db', () => ({ listarComunidades: () => sync([{ id: 'moita', nome: 'Moita', ordem: 1 }]), auditar: async () => {} }));
vi.mock('../../src/lib/depositosDb', () => ({ lerAnexoDeposito: async () => [], invalidarDeposito: async () => null }));
vi.mock('../../src/lib/lotesCaf', () => ({ listarLotesCaf: () => sync([{ id: 'depositos_2026_11_moita', origem: 'depositos', ano: 2026, mes: 11, periodo: '2026-11', comunidadeId: 'moita', total: 150, n: 2,
  registos: [
    { id: 'portal-dep-1', data: '2026-11-30', valor: 100, categoria: 'Coletas em dinheiro', pessoaRef: 'Contribuinte #A', extra: { conta: 'CGD', caixa: '11/2026' } },
    { id: '5937', data: '2026-11-02', valor: 50, categoria: 'Coletas em dinheiro', pessoaRef: 'Contribuinte #B', extra: { conta: 'CGD Santander' } },
  ] }]) }));
vi.mock('../../src/components/SyncEstado', () => ({ SyncEstado: () => null }));
vi.mock('../../src/components/ui', async (orig) => ({
  ...(await orig<typeof import('../../src/components/ui')>()),
  useCarregar: (fn: () => Promise<unknown> & { __sync?: unknown }) => ({ dados: fn().__sync, erro: null, aCarregar: false, recarregar: async () => {} }),
  useFiltros: () => ({ ano: 2026, setAno: () => {}, comunidade: 'todas', setComunidade: () => {} }),
}));

describe('Depósitos de coletas: registos feitos no portal', () => {
  it('etiqueta Portal, conta, ver anexo e marcar inválido só nos registos do portal', async () => {
    aprovar = true;
    const { default: Fonte } = await import('../../src/pages/Fonte');
    const html = renderToString(<Fonte origem="depositos" />).replace(/<!-- -->/g, '');
    expect(html.match(/>Portal</g)?.length).toBe(1);
    expect(html.match(/Ver anexo/g)?.length).toBe(1);
    expect(html.match(/Marcar inválido/g)?.length).toBe(1);
    expect(html).toContain('CGD · caixa 11/2026');
  });
  it('sem Dados Externos Aprovar: não marca inválido', async () => {
    aprovar = false;
    const { default: Fonte } = await import('../../src/pages/Fonte');
    const html = renderToString(<Fonte origem="depositos" />).replace(/<!-- -->/g, '');
    expect(html).toContain('Ver anexo');
    expect(html).not.toContain('Marcar inválido');
  });
});
