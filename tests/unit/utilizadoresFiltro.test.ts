import { describe, expect, it } from 'vitest';
import { filtrarPerfis } from '../../src/lib/perfis';
import type { Perfil } from '../../src/lib/types';

const p = (x: Partial<Perfil> & { email: string }): Perfil => ({ nome: '', papel: 'leitura', nivel: 'publico', comunidades: ['*'], ativo: true, ...x });
const ps = [
  p({ email: 'ana@x.pt', nome: 'Ana Sílva', papel: 'tesoureiro', comunidades: ['almada'] }),
  p({ email: 'rui@x.pt', nome: 'Rui', papel: 'registos', comunidades: ['porto', 'almada'], ativo: false }),
  p({ email: 'caf@x.pt', nome: 'Conselho', papel: 'caf', comunidades: ['*'] }),
  p({ email: 'semnome@x.pt' }),
];
const emails = (f: Parameters<typeof filtrarPerfis>[1]) => filtrarPerfis(ps, f).map((x) => x.email);

describe('Utilizadores: filtros', () => {
  it('procura no nome e no email, sem maiúsculas nem acentos', () => {
    expect(emails({ q: 'silva' })).toEqual(['ana@x.pt']);
    expect(emails({ q: 'RUI@' })).toEqual(['rui@x.pt']);
  });
  it('por perfil, estado e comunidade (quem tem "todas" aparece em qualquer comunidade)', () => {
    expect(emails({ papel: 'registos' })).toEqual(['rui@x.pt']);
    expect(emails({ estado: 'inativos' })).toEqual(['rui@x.pt']);
    expect(emails({ estado: 'ativos' })).toEqual(['ana@x.pt', 'caf@x.pt', 'semnome@x.pt']);
    expect(emails({ comunidade: 'almada' })).toEqual(['ana@x.pt', 'rui@x.pt', 'caf@x.pt', 'semnome@x.pt']);
    expect(emails({ comunidade: 'porto', papel: 'tesoureiro' })).toEqual([]);
  });
  it('só os que não têm nome', () => {
    expect(emails({ semNome: true })).toEqual(['semnome@x.pt']);
  });
  it('sem filtros devolve todos', () => {
    expect(emails({})).toHaveLength(4);
  });
});
