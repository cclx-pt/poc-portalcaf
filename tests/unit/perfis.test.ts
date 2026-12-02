import { describe, expect, it } from 'vitest';
import { erroPerfil } from '../../src/lib/perfis';
import type { Perfil } from '../../src/lib/types';

const p = (x: Partial<Perfil>): Perfil => ({ email: 'ana@cclx.pt', nome: 'Ana Silva', papel: 'leitura', nivel: 'publico', comunidades: ['*'], ativo: true, ...x });

describe('registo de utilizadores (ADM-02)', () => {
  it('o nome é obrigatório', () => {
    expect(erroPerfil(p({}))).toBeNull();
    expect(erroPerfil(p({ nome: undefined }))).toMatch(/nome/i);
    expect(erroPerfil(p({ nome: '   ' }))).toMatch(/nome/i);
  });
  it('email válido e, fora do CAF, pelo menos uma comunidade', () => {
    expect(erroPerfil(p({ email: 'ana' }))).toMatch(/email/i);
    expect(erroPerfil(p({ comunidades: [] }))).toMatch(/comunidade/);
    expect(erroPerfil(p({ papel: 'caf', comunidades: [] }))).toBeNull();
  });
});

describe('Utilizadores no modelo novo (PR 2)', async () => {
  const { filtrarPerfis, resumoModulos } = await import('../../src/lib/perfis');
  it('Supervisor e Basic precisam de pelo menos um módulo; o Admin não', () => {
    expect(erroPerfil(p({ perfil: 'basic', modulos: {} }))).toMatch(/módulo/);
    expect(erroPerfil(p({ perfil: 'basic', modulos: { analise: 'ver' } }))).toBeNull();
    expect(erroPerfil(p({ perfil: 'admin', papel: 'caf', modulos: {} }))).toBeNull();
  });
  it('a Configuração nunca se dá a Supervisor nem Basic', () => {
    expect(erroPerfil(p({ perfil: 'supervisor', modulos: { configuracao: 'editar' } }))).toMatch(/Configuração/);
  });
  it('filtro por perfil novo; "antigo" mostra quem ainda não passou', () => {
    const ps = [p({ email: 'a@x.pt', perfil: 'supervisor', modulos: { painel: 'ver' } }), p({ email: 'b@x.pt' }), p({ email: 'c@x.pt', perfil: 'admin', papel: 'caf', modulos: {} })];
    expect(filtrarPerfis(ps, { perfil: 'supervisor' }).map((x) => x.email)).toEqual(['a@x.pt']);
    expect(filtrarPerfis(ps, { perfil: 'antigo' }).map((x) => x.email)).toEqual(['b@x.pt']);
  });
  it('resumo dos módulos para a lista', () => {
    expect(resumoModulos(p({ perfil: 'admin', papel: 'caf', modulos: {} }))).toBe('Todos os módulos (Aprovar)');
    expect(resumoModulos(p({ perfil: 'basic', modulos: { registos: 'editar', painel: 'ver' } }))).toBe('Painel Ver, Registos Editar');
    expect(resumoModulos(p({}))).toBe('');
  });
});
