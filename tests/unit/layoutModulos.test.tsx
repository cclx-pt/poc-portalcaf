import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { podeAcao, podeNoModulo } from '../../src/lib/modulos';
const sync = <T,>(v: T) => Object.assign(Promise.resolve(v), { __sync: v });
// Supervisor: Tesouraria Ver, Registos Editar; sem Painel, sem Dados Externos.
const acesso = { email: 's@x.pt', papel: 'tesoureiro' as const, nivel: 'privado' as const, comunidades: ['moita'], perfil: 'supervisor' as const, modulos: { tesouraria: 'ver' as const, registos: 'editar' as const } };
vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({
  acesso, sair: () => {}, temNivel: (n: string) => n !== 'confidencial',
  pode: (a: Parameters<typeof podeAcao>[1]) => podeAcao(acesso, a),
  mod: (m: Parameters<typeof podeNoModulo>[1], n: Parameters<typeof podeNoModulo>[2] = 'ver') => podeNoModulo(acesso, m, n),
}) }));
vi.mock('../../src/lib/db', () => ({ listarComunidades: () => sync([{ id: 'moita', nome: 'Moita', ordem: 1 }]) }));
vi.mock('../../src/lib/pedidos', () => ({ lerConfigPedidos: () => sync({ ativo: true }) }));
vi.mock('../../src/components/ui', async (orig) => ({
  ...(await orig<typeof import('../../src/components/ui')>()),
  useCarregar: (fn: () => Promise<unknown> & { __sync?: unknown }) => { const p = fn(); return { dados: p.__sync, erro: null, aCarregar: false, recarregar: async () => {} }; },
  useFiltros: () => ({ ano: 2026, setAno: () => {}, comunidade: 'todas', setComunidade: () => {} }),
}));

describe('menu segundo os módulos (PR 2)', () => {
  it('Supervisor com Tesouraria Ver e Registos Editar: vê Bancos e Registar, não vê Fecho, Dados, Painel nem Administração', async () => {
    const { default: Layout, primeiraRota } = await import('../../src/components/Layout');
    const em = (rota: string) => renderToString(<MemoryRouter initialEntries={[rota]}><Routes><Route element={<Layout />}><Route path={rota.slice(1)} element={<p>x</p>} /></Route></Routes></MemoryRouter>).replace(/<!-- -->/g, '');
    const html = em('/bancos');
    expect(html).toContain('title="Bancos (extratos e saldos)"');
    expect(html).toContain('title="Custos Fixos"');
    expect(html).not.toContain('title="Fecho mensal e publicação"');
    expect(html).not.toContain('title="Exportação contabilista"');
    expect(html).toContain('>Registos<');
    for (const g of ['>Painel<', '>Dados Externos<', '>Análise<', '>Administração<']) expect(html).not.toContain(g);
    expect(em('/registos/presencas/novo')).toContain('title="Registar presenças"');
    expect(html).toContain('Supervisor · nível');
    const perm = { pode: (a: Parameters<typeof podeAcao>[1]) => podeAcao(acesso, a), mod: (m: Parameters<typeof podeNoModulo>[1], n: Parameters<typeof podeNoModulo>[2] = 'ver') => podeNoModulo(acesso, m, n), temNivel: () => true };
    expect(primeiraRota(perm)).toBe('/bancos');
  });
});
