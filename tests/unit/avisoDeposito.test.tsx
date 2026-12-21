import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
const sync = <T,>(v: T) => Object.assign(Promise.resolve(v), { __sync: v });
let comDados = true;
let meus: { registo: { data: string } }[] = [];
vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({
  acesso: { email: 'ana@x.pt', papel: 'tesoureiro', nivel: 'privado', comunidades: ['moita'] },
  mod: (m: string, n = 'ver') => comDados && m === 'dados' && n !== 'aprovar', temNivel: (n: string) => n !== 'confidencial',
}) }));
vi.mock('../../src/firebase', () => ({ db: {}, auth: {} }));
vi.mock('../../src/lib/depositosDb', () => ({ listarMeusDepositos: () => sync(meus) }));
vi.mock('../../src/components/ui', async (orig) => ({
  ...(await orig<typeof import('../../src/components/ui')>()),
  useCarregar: (fn: () => Promise<unknown> & { __sync?: unknown }) => ({ dados: fn().__sync, erro: null, aCarregar: false, recarregar: async () => {} }),
}));

describe('aviso de depósito por registar', () => {
  const ver = async (hoje: string, estilo: 'pz' | 'portal' = 'pz') => {
    const { AvisoDeposito } = await import('../../src/depositos/AvisoDeposito');
    return renderToString(<AvisoDeposito estilo={estilo} hojeISO={hoje} />).replace(/<!-- -->/g, '');
  };
  it('segunda-feira sem depósito: pergunta pelo domingo, com Registar e Não há depósito', async () => {
    comDados = true; meus = [];
    const html = await ver('2026-12-21');
    expect(html).toContain('Tem algum depósito do culto de domingo, 20/12, por registar?');
    expect(html).toContain('href="#/registar-deposito"');
    expect(html).toContain('Não há depósito');
  });
  it('não aparece com depósito registado desde domingo, à quinta, nem sem Dados Externos Editar', async () => {
    comDados = true; meus = [{ registo: { data: '2026-12-21' } }];
    expect(await ver('2026-12-21')).toBe('');
    meus = [];
    expect(await ver('2026-12-24')).toBe('');
    comDados = false;
    expect(await ver('2026-12-21')).toBe('');
  });
});
