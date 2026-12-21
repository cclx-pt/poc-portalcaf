/**
 * Acessos por perfil, módulos e níveis (desenho: docs/superpowers/specs/2026-12-02-acessos-perfis-modulos-design.md).
 * Perfis: Master (lista fixa), Admin, Supervisor, Basic. Módulos com nível Ver, Editar ou Aprovar.
 * Uma só lista de comunidades por pessoa. Configuração só para Master e Admin.
 */
import type { Papel, Perfil } from './types';

export const MODULOS = ['painel', 'dados', 'depositos', 'tesouraria', 'analise', 'registos', 'ferramentas', 'configuracao'] as const;
export type Modulo = (typeof MODULOS)[number];
export const NIVEIS_MODULO = ['ver', 'editar', 'aprovar'] as const;
export type NivelModulo = (typeof NIVEIS_MODULO)[number];
export type PerfilAcesso = 'admin' | 'supervisor' | 'basic';
export type MapaModulos = Partial<Record<Modulo, NivelModulo>>;

export const NOME_MODULO: Record<Modulo, string> = {
  painel: 'Painel', dados: 'Dados Externos', depositos: 'Depósitos', tesouraria: 'Tesouraria', analise: 'Análise', registos: 'Registos', ferramentas: 'Ferramentas', configuracao: 'Configuração',
};
export const NOME_PERFIL: Record<PerfilAcesso | 'master', string> = { master: 'Master', admin: 'Admin', supervisor: 'Supervisor', basic: 'Basic' };

/** Modelos que pré-preenchem a grelha de módulos (ajustam-se pessoa a pessoa). */
export const MODELOS: Record<Exclude<PerfilAcesso, 'admin'>, MapaModulos> = {
  supervisor: { painel: 'ver', dados: 'ver', depositos: 'ver', analise: 'ver', tesouraria: 'ver', registos: 'editar', ferramentas: 'ver' },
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

/** Ações do portal (botões e áreas) e o módulo e nível de que dependem. */
export type Acao = 'importar' | 'bancos' | 'aprovar' | 'configurar' | 'utilizadores' | 'publicar' | 'auditoria' | 'exportar' | 'custos' | 'registar' | 'recalcular';
const ACOES: Record<Exclude<Acao, 'utilizadores' | 'auditoria' | 'recalcular'>, [Modulo, NivelModulo]> = {
  importar: ['dados', 'editar'],
  registar: ['registos', 'editar'],
  custos: ['tesouraria', 'editar'],
  bancos: ['tesouraria', 'editar'],
  aprovar: ['tesouraria', 'aprovar'],
  publicar: ['tesouraria', 'aprovar'],
  exportar: ['tesouraria', 'aprovar'],
  configurar: ['configuracao', 'editar'],
};

/** Pode fazer a ação? Utilizadores: Master e Admin; Auditoria: Master, Admin e o CAF antigo; recalcular resumos: Dados Externos ou Tesouraria Editar. */
export function podeAcao(a: Base, acao: Acao): boolean {
  if (acao === 'utilizadores') return a.papel === 'master' || a.perfil === 'admin';
  if (acao === 'auditoria') return a.papel === 'master' || a.perfil === 'admin' || (!a.perfil && a.papel === 'caf');
  if (acao === 'recalcular') return podeNoModulo(a, 'dados', 'editar') || podeNoModulo(a, 'tesouraria', 'editar');
  const [m, n] = ACOES[acao];
  // Perfil antigo com o acesso adicional "+ Registos" (#124): modulosDe já lhe dá Registos Editar.
  return podeNoModulo(a, m, n);
}

/** Papel antigo guardado com o perfil novo, para as regras da transição (sai no PR 3). */
export function papelCompat(perfil: PerfilAcesso, modulos: MapaModulos): Papel {
  if (perfil === 'admin') return 'caf';
  if (perfil === 'supervisor') return 'tesoureiro';
  const outros = MODULOS.filter((m) => m !== 'registos' && modulos[m]);
  return !outros.length && (modulos.registos === 'editar' || modulos.registos === 'aprovar') ? 'registos' : 'leitura';
}

/** Só tem a app Presenças: o único módulo é Registos (Editar ou mais). */
export function soPresencas(a: Base): boolean {
  if (a.papel === 'master' || a.perfil === 'admin' || (!a.perfil && a.papel === 'caf')) return false;
  const mapa = a.perfil ? a.modulos ?? {} : modulosDe(a);
  return MODULOS.every((m) => m === 'registos' || m === 'depositos' || !mapa[m]) && podeNoModulo(a, 'registos', 'editar');
}

/** Nome do perfil para mostrar: o novo quando existe, senão o antigo. */
export function rotuloPerfil(a: Base): string {
  if (a.papel === 'master') return NOME_PERFIL.master;
  if (a.perfil) return NOME_PERFIL[a.perfil];
  return { caf: 'CAF', tesoureiro: 'Tesoureiro', leitura: 'Leitura', registos: 'Registos', master: 'Master' }[a.papel];
}

/** Muda o perfil e aplica o modelo à grelha. Admin: todas as comunidades e nível Confidencial. */
export function comModelo(p: Perfil, perfil: PerfilAcesso): Perfil {
  const modulos: MapaModulos = perfil === 'admin' ? {} : { ...MODELOS[perfil] };
  return {
    ...p, perfil, modulos, papel: papelCompat(perfil, modulos),
    ...(perfil === 'admin' ? { comunidades: ['*'], nivel: 'confidencial' as const } : {}),
  };
}

/** Depósitos: módulo próprio (21/12/2026); Dados Externos dá o mesmo nível até à limpeza do PR 3. */
export const podeDepositos = (a: Base, n: NivelModulo) => podeNoModulo(a, 'depositos', n) || podeNoModulo(a, 'dados', n);

/** Só tem a app Registar depósito: o único módulo é Depósitos (Editar ou mais). */
export function soDepositos(a: Base): boolean {
  if (!a.perfil || a.perfil === 'admin') return false;
  const mapa = a.modulos ?? {};
  return MODULOS.every((m) => m === 'depositos' || !mapa[m]) && podeNoModulo(a, 'depositos', 'editar');
}
