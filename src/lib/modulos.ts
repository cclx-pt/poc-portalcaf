/**
 * Acessos por perfil, módulos e níveis (desenho: docs/superpowers/specs/2026-12-02-acessos-perfis-modulos-design.md).
 * Perfis: Master (lista fixa), Admin, Supervisor, Basic. Módulos com nível Ver, Editar ou Aprovar.
 * Uma só lista de comunidades por pessoa. Configuração só para Master e Admin.
 */
import type { Papel, Perfil } from './types';

export const MODULOS = ['painel', 'dados', 'tesouraria', 'analise', 'registos', 'ferramentas', 'configuracao'] as const;
export type Modulo = (typeof MODULOS)[number];
export const NIVEIS_MODULO = ['ver', 'editar', 'aprovar'] as const;
export type NivelModulo = (typeof NIVEIS_MODULO)[number];
export type PerfilAcesso = 'admin' | 'supervisor' | 'basic';
export type MapaModulos = Partial<Record<Modulo, NivelModulo>>;

export const NOME_MODULO: Record<Modulo, string> = {
  painel: 'Painel', dados: 'Dados Externos', tesouraria: 'Tesouraria', analise: 'Análise', registos: 'Registos', ferramentas: 'Ferramentas', configuracao: 'Configuração',
};
export const NOME_PERFIL: Record<PerfilAcesso | 'master', string> = { master: 'Master', admin: 'Admin', supervisor: 'Supervisor', basic: 'Basic' };

/** Modelos que pré-preenchem a grelha de módulos (ajustam-se pessoa a pessoa). */
export const MODELOS: Record<Exclude<PerfilAcesso, 'admin'>, MapaModulos> = {
  supervisor: { painel: 'ver', dados: 'ver', analise: 'ver', tesouraria: 'ver', registos: 'editar', ferramentas: 'ver' },
  basic: { registos: 'editar' },
};

const NUM: Record<NivelModulo, number> = { ver: 1, editar: 2, aprovar: 3 };

type Base = { papel: Papel; comunidades: string[]; registos?: string[]; perfil?: PerfilAcesso; modulos?: MapaModulos };

/** Módulos que correspondem a um perfil antigo (enquanto não for migrado). */
export function modulosDe(a: Base): MapaModulos {
  const extra: MapaModulos = a.registos?.length ? { registos: 'editar' } : {};
  switch (a.papel) {
    case 'tesoureiro': return { painel: 'ver', dados: 'ver', analise: 'ver', tesouraria: 'ver', ...extra };
    case 'leitura': return { painel: 'ver', analise: 'ver', ...extra };
    case 'registos': return { registos: 'editar' };
    default: return {};
  }
}

/** Nível num módulo (null = sem acesso). Master e Admin (e o CAF antigo): tudo; Configuração só eles. */
export function nivelNoModulo(a: Base, m: Modulo): NivelModulo | null {
  if (a.papel === 'master' || a.perfil === 'admin' || (!a.perfil && a.papel === 'caf')) return 'aprovar';
  if (m === 'configuracao') return null;
  return (a.perfil ? a.modulos ?? {} : modulosDe(a))[m] ?? null;
}
export const podeNoModulo = (a: Base, m: Modulo, n: NivelModulo) => { const x = nivelNoModulo(a, m); return !!x && NUM[x] >= NUM[n]; };

/**
 * Perfil antigo → novo (mantém o papel antigo para a transição). CAF → Admin; Tesoureiro → Supervisor; Leitura e
 * Registos → Basic. O "+ Registos" (#124) passa a Registos Editar e as suas comunidades juntam-se às do perfil.
 */
export function migrarPerfil(p: Perfil): Perfil {
  if (p.perfil) return p;
  const perfil: PerfilAcesso = p.papel === 'caf' ? 'admin' : p.papel === 'tesoureiro' ? 'supervisor' : 'basic';
  const comunidades = p.comunidades.includes('*') ? ['*'] : [...new Set([...p.comunidades, ...(p.registos ?? [])])];
  const { registos: _r, ...resto } = p;
  void _r;
  return { ...resto, perfil, modulos: perfil === 'admin' ? {} : modulosDe(p), comunidades };
}
