import { describe, expect, it } from 'vitest';
import { MODELOS, migrarPerfil, modulosDe, nivelNoModulo, podeNoModulo } from '../../src/lib/modulos';
import type { Perfil } from '../../src/lib/types';

const p = (x: Partial<Perfil>): Perfil => ({ email: 'a@x.pt', nome: 'A', papel: 'leitura', nivel: 'publico', comunidades: ['*'], ativo: true, ...x });

describe('perfis e módulos: migração do modelo antigo', () => {
  it('CAF passa a Admin; Tesoureiro a Supervisor; Leitura e Registos a Basic', () => {
    expect(migrarPerfil(p({ papel: 'caf' }))).toMatchObject({ perfil: 'admin', modulos: {} });
    expect(migrarPerfil(p({ papel: 'tesoureiro', comunidades: ['moita'] }))).toMatchObject({ perfil: 'supervisor', comunidades: ['moita'],
      modulos: { painel: 'ver', dados: 'ver', analise: 'ver', tesouraria: 'ver' } });
    expect(migrarPerfil(p({ papel: 'leitura' }))).toMatchObject({ perfil: 'basic', modulos: { painel: 'ver', analise: 'ver' } });
    expect(migrarPerfil(p({ papel: 'registos', comunidades: ['porto'] }))).toMatchObject({ perfil: 'basic', modulos: { registos: 'editar' } });
  });
  it('"+ Registos" (#124): Registos Editar e as comunidades juntam-se numa só lista', () => {
    const m = migrarPerfil(p({ papel: 'tesoureiro', comunidades: ['moita'], registos: ['moita', 'barreiro'], podeDelegar: true }));
    expect(m.modulos.registos).toBe('editar');
    expect(m.comunidades).toEqual(['moita', 'barreiro']);
    expect(m.podeDelegar).toBe(true);
    expect(m.registos).toBeUndefined();
    expect(migrarPerfil(p({ papel: 'leitura', comunidades: ['*'], registos: ['porto'] })).comunidades).toEqual(['*']);
  });
  it('mantém o papel antigo (transição) e não mexe num perfil já migrado', () => {
    expect(migrarPerfil(p({ papel: 'tesoureiro' })).papel).toBe('tesoureiro');
    const ja = p({ papel: 'tesoureiro', perfil: 'supervisor', modulos: { tesouraria: 'aprovar' } });
    expect(migrarPerfil(ja)).toBe(ja);
  });
});

describe('nível em cada módulo', () => {
  it('Master e Admin: tudo; Configuração só eles; os outros pelo mapa; sem perfil novo, deriva do papel antigo', () => {
    expect(nivelNoModulo({ papel: 'master', comunidades: ['*'] }, 'configuracao')).toBe('aprovar');
    expect(nivelNoModulo({ papel: 'caf', comunidades: ['*'], perfil: 'admin' }, 'tesouraria')).toBe('aprovar');
    const sup = { papel: 'tesoureiro' as const, comunidades: ['moita'], perfil: 'supervisor' as const, modulos: { tesouraria: 'editar' as const, configuracao: 'aprovar' as const } };
    expect(nivelNoModulo(sup, 'tesouraria')).toBe('editar');
    expect(nivelNoModulo(sup, 'configuracao')).toBeNull();
    expect(nivelNoModulo(sup, 'registos')).toBeNull();
    expect(nivelNoModulo({ papel: 'registos', comunidades: ['porto'] }, 'registos')).toBe('editar');
    expect(podeNoModulo(sup, 'tesouraria', 'ver')).toBe(true);
    expect(podeNoModulo(sup, 'tesouraria', 'aprovar')).toBe(false);
  });
  it('modelos por perfil e módulos de um perfil antigo', () => {
    expect(MODELOS.supervisor).toEqual({ painel: 'ver', dados: 'ver', analise: 'ver', tesouraria: 'ver', registos: 'editar', ferramentas: 'ver' });
    expect(MODELOS.basic).toEqual({ registos: 'editar' });
    expect(modulosDe({ papel: 'leitura', comunidades: ['*'] })).toEqual({ painel: 'ver', analise: 'ver' });
  });
});
