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
    expect(MODELOS.supervisor).toEqual({ painel: 'ver', dados: 'ver', depositos: 'ver', analise: 'ver', tesouraria: 'ver', registos: 'editar', ferramentas: 'ver' });
    expect(MODELOS.basic).toEqual({ registos: 'editar' });
    expect(modulosDe({ papel: 'leitura', comunidades: ['*'] })).toEqual({ painel: 'ver', analise: 'ver' });
  });
});

describe('PR 2: ações, menu e grelha a partir dos módulos', async () => {
  const { podeAcao, papelCompat, soPresencas, rotuloPerfil, comModelo } = await import('../../src/lib/modulos');
  const sup = { papel: 'tesoureiro' as const, comunidades: ['moita'], perfil: 'supervisor' as const, modulos: { tesouraria: 'editar' as const, dados: 'ver' as const } };
  it('ações seguem o nível no módulo', () => {
    expect(podeAcao(sup, 'custos')).toBe(true);
    expect(podeAcao(sup, 'bancos')).toBe(true);
    expect(podeAcao(sup, 'aprovar')).toBe(false);
    expect(podeAcao(sup, 'publicar')).toBe(false);
    expect(podeAcao(sup, 'exportar')).toBe(false);
    expect(podeAcao(sup, 'importar')).toBe(false);
    expect(podeAcao(sup, 'recalcular')).toBe(true);
    expect(podeAcao(sup, 'configurar')).toBe(false);
    expect(podeAcao(sup, 'utilizadores')).toBe(false);
    expect(podeAcao(sup, 'registar')).toBe(false);
    expect(podeAcao({ ...sup, modulos: { tesouraria: 'aprovar' } }, 'publicar')).toBe(true);
    expect(podeAcao({ ...sup, modulos: { dados: 'editar' } }, 'importar')).toBe(true);
    expect(podeAcao({ ...sup, modulos: { registos: 'editar' } }, 'registar')).toBe(true);
  });
  it('Admin e Master: tudo; Utilizadores e Auditoria pelo perfil; o CAF antigo mantém o que tinha', () => {
    const admin = { papel: 'caf' as const, comunidades: ['*'], perfil: 'admin' as const, modulos: {} };
    for (const a of ['configurar', 'utilizadores', 'auditoria', 'publicar', 'registar'] as const) expect(podeAcao(admin, a)).toBe(true);
    expect(podeAcao({ papel: 'master', comunidades: ['*'] }, 'utilizadores')).toBe(true);
    expect(podeAcao({ papel: 'caf', comunidades: ['*'] }, 'auditoria')).toBe(true);
    expect(podeAcao({ papel: 'caf', comunidades: ['*'] }, 'utilizadores')).toBe(false);
    expect(podeAcao(sup, 'auditoria')).toBe(false);
  });
  it('perfil antigo com o acesso adicional "+ Registos" continua a registar', () => {
    expect(podeAcao({ papel: 'leitura', comunidades: ['moita'], registos: ['moita'] }, 'registar')).toBe(true);
    expect(podeAcao({ papel: 'tesoureiro', comunidades: ['moita'] }, 'custos')).toBe(false);
  });
  it('papel guardado para as regras antigas: Admin = CAF; Supervisor = Tesoureiro; Basic só com Registos = Registos', () => {
    expect(papelCompat('admin', {})).toBe('caf');
    expect(papelCompat('supervisor', { registos: 'editar' })).toBe('tesoureiro');
    expect(papelCompat('basic', { registos: 'editar' })).toBe('registos');
    expect(papelCompat('basic', { registos: 'ver' })).toBe('leitura');
    expect(papelCompat('basic', { registos: 'editar', analise: 'ver' })).toBe('leitura');
  });
  it('só a app Presenças quando o único módulo é Registos (Editar)', () => {
    expect(soPresencas({ papel: 'registos', comunidades: ['porto'] })).toBe(true);
    expect(soPresencas({ papel: 'registos', comunidades: ['porto'], perfil: 'basic', modulos: { registos: 'editar' } })).toBe(true);
    expect(soPresencas({ papel: 'leitura', comunidades: ['porto'], perfil: 'basic', modulos: { registos: 'editar', painel: 'ver' } })).toBe(false);
    expect(soPresencas({ papel: 'caf', comunidades: ['*'], perfil: 'admin', modulos: {} })).toBe(false);
  });
  it('rótulo do perfil: o novo quando existe, senão o antigo', () => {
    expect(rotuloPerfil({ papel: 'tesoureiro', comunidades: [], perfil: 'supervisor' })).toBe('Supervisor');
    expect(rotuloPerfil({ papel: 'tesoureiro', comunidades: [] })).toBe('Tesoureiro');
    expect(rotuloPerfil({ papel: 'master', comunidades: [] })).toBe('Master');
  });
  it('mudar o perfil aplica o modelo e acerta o papel e as comunidades do Admin', () => {
    const b = p({ papel: 'leitura', comunidades: ['moita'], perfil: 'basic', modulos: { analise: 'ver' } });
    expect(comModelo(b, 'supervisor')).toMatchObject({ perfil: 'supervisor', papel: 'tesoureiro', modulos: MODELOS.supervisor, comunidades: ['moita'] });
    expect(comModelo(b, 'admin')).toMatchObject({ perfil: 'admin', papel: 'caf', modulos: {}, comunidades: ['*'], nivel: 'confidencial' });
    expect(comModelo(b, 'basic')).toMatchObject({ perfil: 'basic', papel: 'registos', modulos: { registos: 'editar' } });
  });
});

describe('módulo Depósitos (21/12/2026)', async () => {
  const m = await import('../../src/lib/modulos');
  const basic = (modulos: Record<string, string>) => ({ papel: 'leitura' as const, comunidades: ['moita'], perfil: 'basic' as const, modulos: modulos as never });
  it('existe na grelha, com o nome e no modelo Supervisor em Ver', () => {
    expect(m.MODULOS).toContain('depositos');
    expect(m.NOME_MODULO.depositos).toBe('Depósitos');
    expect(m.MODELOS.supervisor.depositos).toBe('ver');
  });
  it('quem só tem Depósitos (e Registos) usa as apps do telemóvel', () => {
    expect(m.soDepositos(basic({ depositos: 'editar' }))).toBe(true);
    expect(m.soDepositos(basic({ depositos: 'editar', analise: 'ver' }))).toBe(false);
    expect(m.soDepositos(basic({ depositos: 'ver' }))).toBe(false);
    expect(m.soPresencas(basic({ registos: 'editar', depositos: 'editar' }))).toBe(true);
    expect(m.soPresencas(basic({ depositos: 'editar' }))).toBe(false);
  });
  it('registar depósitos: módulo Depósitos Editar, ou Dados Externos Editar enquanto durar a transição', () => {
    expect(m.podeDepositos(basic({ depositos: 'editar' }), 'editar')).toBe(true);
    expect(m.podeDepositos(basic({ dados: 'editar' }), 'editar')).toBe(true);
    expect(m.podeDepositos(basic({ depositos: 'ver' }), 'editar')).toBe(false);
    expect(m.podeDepositos(basic({ depositos: 'aprovar' }), 'aprovar')).toBe(true);
  });
});
