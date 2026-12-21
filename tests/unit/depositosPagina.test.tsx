import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
const sync = <T,>(v: T) => Object.assign(Promise.resolve(v), { __sync: v });
let comDados = true;
let modulo = 'dados';
vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({
  carregando: false, sair: async () => {},
  acesso: { email: 'ana@x.pt', nome: 'Ana', papel: 'tesoureiro', nivel: 'privado', comunidades: ['moita', 'almada'] },
  mod: (m: string, n = 'ver') => comDados && m === modulo && (n === 'ver' || n === 'editar'),
  temNivel: (n: string) => n !== 'confidencial', pode: () => false,
}) }));
vi.mock('../../src/firebase', () => ({ db: {}, auth: {} }));
vi.mock('../../src/lib/db', () => ({
  listarComunidades: () => sync([{ id: 'moita', nome: 'Moita', ordem: 1 }, { id: 'almada', nome: 'Almada', ordem: 2 }, { id: 'bolsa-geral', nome: 'Geral', ordem: 99, especial: true }]),
  listarFechos: () => sync([]), auditar: async () => {},
}));
vi.mock('../../src/lib/depositosDb', () => ({ listarMeusDepositos: () => sync([]), registarDeposito: async () => {}, corrigirDeposito: async () => {}, lerAnexoDeposito: async () => [] }));
vi.mock('../../src/components/ui', async (orig) => ({
  ...(await orig<typeof import('../../src/components/ui')>()),
  useCarregar: (fn: () => Promise<unknown> & { __sync?: unknown }) => ({ dados: fn().__sync, erro: null, aCarregar: false, recarregar: async () => {} }),
}));

describe('app Depósitos (#/registar-deposito)', () => {
  it('formulário com os campos pela ordem do Jotform, sem a Geral', async () => {
    comDados = true;
    const { default: DepositosApp } = await import('../../src/depositos/DepositosApp');
    const html = renderToString(<MemoryRouter initialEntries={['/registar-deposito']}><DepositosApp /></MemoryRouter>).replace(/<!-- -->/g, '');
    const ordem = ['Comunidade', 'Conta', 'Data do talão', 'Valor depositado', 'Mês/Ano da folha de caixa', 'Talão e folha de caixa', 'Descrição'].map((t) => html.indexOf(t));
    expect(ordem.every((p) => p > -1)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    for (const t of ['Depósitos.', 'Moita', 'Almada', 'CGD', 'Santander', 'Registar depósito', 'Os meus']) expect(html).toContain(t);
    expect(html).not.toContain('>Geral<');
    expect(html).toContain('bancos/cgd.png');
    expect(html).toContain('bancos/santander.png');
    expect(html).toContain('Tirar fotografia');
    expect(html).toContain('capture="environment"');
    expect(html).toContain('Escolher da galeria');
  });
  it('com o módulo Depósitos em Editar (sem Dados Externos) também regista', async () => {
    comDados = true; modulo = 'depositos';
    const { default: DepositosApp } = await import('../../src/depositos/DepositosApp');
    const html = renderToString(<MemoryRouter initialEntries={['/registar-deposito']}><DepositosApp /></MemoryRouter>).replace(/<!-- -->/g, '');
    expect(html).toContain('Registar depósito');
    modulo = 'dados';
  });
  it('sem Dados Externos Editar: aviso, sem formulário', async () => {
    comDados = false;
    const { default: DepositosApp } = await import('../../src/depositos/DepositosApp');
    const html = renderToString(<MemoryRouter initialEntries={['/registar-deposito']}><DepositosApp /></MemoryRouter>).replace(/<!-- -->/g, '');
    expect(html).toContain('Não tem acesso ao registo de depósitos');
    expect(html).not.toContain('Registar depósito');
  });
});
