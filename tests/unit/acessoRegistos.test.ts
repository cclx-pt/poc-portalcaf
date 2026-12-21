import { describe, expect, it } from 'vitest';
import { comunidadesDeRegisto, expirado, novaDelegacao, podeDelegar, podeRegistar } from '../../src/lib/acessoRegistos';

describe('acessos adicionais: registos de presenças', () => {
  it('quem pode registar e em que comunidades', () => {
    expect(comunidadesDeRegisto({ papel: 'master', comunidades: ['*'] })).toEqual(['*']);
    expect(comunidadesDeRegisto({ papel: 'caf', comunidades: ['*'] })).toEqual(['*']);
    expect(comunidadesDeRegisto({ papel: 'registos', comunidades: ['porto'] })).toEqual(['porto']);
    expect(comunidadesDeRegisto({ papel: 'tesoureiro', comunidades: ['moita'], registos: ['moita', 'barreiro'] })).toEqual(['moita', 'barreiro']);
    expect(comunidadesDeRegisto({ papel: 'tesoureiro', comunidades: ['moita'] })).toEqual([]);
    expect(podeRegistar({ papel: 'leitura', comunidades: ['*'], registos: ['porto'] })).toBe(true);
    expect(podeRegistar({ papel: 'leitura', comunidades: ['*'] })).toBe(false);
  });
  it('quem pode delegar: com a marca, com registos, e nunca um delegado', () => {
    expect(podeDelegar({ papel: 'registos', comunidades: ['porto'], podeDelegar: true })).toBe(true);
    expect(podeDelegar({ papel: 'tesoureiro', comunidades: ['moita'], registos: ['moita'], podeDelegar: true })).toBe(true);
    expect(podeDelegar({ papel: 'tesoureiro', comunidades: ['moita'], podeDelegar: true })).toBe(false);
    expect(podeDelegar({ papel: 'registos', comunidades: ['porto'] })).toBe(false);
    expect(podeDelegar({ papel: 'registos', comunidades: ['porto'], podeDelegar: true, delegadoPor: 'a@x.pt' })).toBe(false);
  });
  it('Admin delega sempre, sem a marca; Master e CAF antigo não', () => {
    const admin = { papel: 'caf' as const, perfil: 'admin' as const, comunidades: ['*'], modulos: {} };
    expect(podeDelegar(admin)).toBe(true);
    expect(podeDelegar({ ...admin, podeDelegar: true })).toBe(true);
    expect(podeDelegar({ papel: 'caf', comunidades: ['*'] })).toBe(false);
    expect(podeDelegar({ papel: 'master', comunidades: ['*'] })).toBe(false);
    const eu = { ...admin, email: 'admin@x.pt' };
    expect(novaDelegacao({ email: 'rui@x.pt', nome: 'Rui', comunidades: ['moita'], expiraEm: '2027-01-31' }, eu, '2026-12-21', 't').delegadoPor).toBe('admin@x.pt');
  });
  it('acesso expirado: a partir do dia seguinte à data de expiração', () => {
    expect(expirado({ expiraEm: '2026-12-10' }, '2026-12-10')).toBe(false);
    expect(expirado({ expiraEm: '2026-12-10' }, '2026-12-11')).toBe(true);
    expect(expirado({}, '2030-01-01')).toBe(false);
  });
});

describe('delegação', () => {
  const eu = { email: 'ana@x.pt', papel: 'registos' as const, comunidades: ['porto', 'almada'], podeDelegar: true };
  const base = { email: ' Rui@X.pt ', nome: ' Rui Costa ', comunidades: ['porto'], expiraEm: '2027-01-31' };
  it('cria um perfil Registos, nível público, ativo, com quem delegou e a data de expiração', () => {
    expect(novaDelegacao(base, eu, '2026-12-02', '2026-12-02T10:00:00Z')).toEqual({
      email: 'rui@x.pt', nome: 'Rui Costa', papel: 'registos', nivel: 'publico', comunidades: ['porto'], ativo: true,
      delegadoPor: 'ana@x.pt', delegadoEm: '2026-12-02T10:00:00Z', expiraEm: '2027-01-31',
    });
  });
  it('valida: email, nome, comunidades suas, data hoje ou depois, não a si próprio, só quem pode delegar', () => {
    expect(() => novaDelegacao({ ...base, email: 'rui' }, eu, '2026-12-02', 't')).toThrow(/email/);
    expect(() => novaDelegacao({ ...base, nome: ' ' }, eu, '2026-12-02', 't')).toThrow(/nome/);
    expect(() => novaDelegacao({ ...base, comunidades: [] }, eu, '2026-12-02', 't')).toThrow(/comunidade/);
    expect(() => novaDelegacao({ ...base, comunidades: ['moita'] }, eu, '2026-12-02', 't')).toThrow(/comunidade/);
    expect(() => novaDelegacao({ ...base, expiraEm: '2026-12-01' }, eu, '2026-12-02', 't')).toThrow(/data/);
    expect(() => novaDelegacao({ ...base, expiraEm: '' }, eu, '2026-12-02', 't')).toThrow(/data/);
    expect(() => novaDelegacao({ ...base, email: 'ana@x.pt' }, eu, '2026-12-02', 't')).toThrow(/si/);
    expect(() => novaDelegacao(base, { ...eu, podeDelegar: false }, '2026-12-02', 't')).toThrow(/delegar/);
    expect(novaDelegacao({ ...base, expiraEm: '2026-12-02' }, eu, '2026-12-02', 't').expiraEm).toBe('2026-12-02');
  });
  it('quem tem todas as comunidades pode delegar em qualquer uma (mas nunca "todas")', () => {
    const todas = { ...eu, comunidades: ['*'] };
    expect(novaDelegacao({ ...base, comunidades: ['moita'] }, todas, '2026-12-02', 't').comunidades).toEqual(['moita']);
    expect(() => novaDelegacao({ ...base, comunidades: ['*'] }, todas, '2026-12-02', 't')).toThrow(/comunidade/);
  });
});

describe('modelo novo (perfis e módulos)', () => {
  it('Registos em Editar regista nas comunidades da pessoa; Admin em todas; sem o módulo, em nenhuma', () => {
    expect(comunidadesDeRegisto({ papel: 'tesoureiro', comunidades: ['moita', 'barreiro'], perfil: 'supervisor', modulos: { registos: 'editar' } })).toEqual(['moita', 'barreiro']);
    expect(comunidadesDeRegisto({ papel: 'tesoureiro', comunidades: ['moita'], perfil: 'supervisor', modulos: { tesouraria: 'editar' } })).toEqual([]);
    expect(comunidadesDeRegisto({ papel: 'caf', comunidades: ['*'], perfil: 'admin' })).toEqual(['*']);
    expect(podeDelegar({ papel: 'tesoureiro', comunidades: ['moita'], perfil: 'supervisor', modulos: { registos: 'editar' }, podeDelegar: true })).toBe(true);
  });
});
