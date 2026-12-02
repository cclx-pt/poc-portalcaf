import type { Perfil } from './types';
import { expirado, podeRegistar } from './acessoRegistos';

/** Validação do registo de um utilizador: nome e email obrigatórios; fora do CAF, pelo menos uma comunidade. Null se está tudo certo. */
export function erroPerfil(p: Perfil): string | null {
  if (!p.nome?.trim()) return 'Indique o nome do utilizador.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) return 'Indique um email válido.';
  if (p.papel !== 'caf' && !p.comunidades.length) return 'Escolha "Todas" ou pelo menos uma comunidade.';
  if (p.registos && !p.registos.length) return 'Escolha as comunidades do acesso adicional "Registos de presenças".';
  if (p.podeDelegar && (p.papel === 'caf' || p.papel === 'master' || !podeRegistar(p))) return 'Só quem regista presenças (perfil Registos ou acesso adicional) pode delegar.';
  return null;
}

const dataPt = (d: string) => d.split('-').reverse().join('/');
/** Etiquetas da lista: acesso adicional, marca de delegação, quem delegou e até quando, expirado. */
export function resumoAcessos(p: Perfil, hoje: string): string[] {
  return [
    ...(p.papel !== 'registos' && p.registos?.length ? ['+ Registos'] : []),
    ...(p.podeDelegar ? ['Pode delegar'] : []),
    ...(p.delegadoPor ? [`Delegado por ${p.delegadoPor}${p.expiraEm ? ` até ${dataPt(p.expiraEm)}` : ''}`] : []),
    ...(expirado(p, hoje) ? ['Expirado'] : []),
  ];
}

export interface FiltroPerfis { q?: string; papel?: Perfil['papel'] | ''; comunidade?: string; estado?: 'ativos' | 'inativos' | ''; semNome?: boolean }
const semAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Filtros da lista de Utilizadores: texto (nome ou email), perfil, comunidade (com "todas" conta em qualquer uma), estado e sem nome. */
export function filtrarPerfis(ps: Perfil[], f: FiltroPerfis): Perfil[] {
  const q = semAcentos(f.q?.trim() ?? '');
  return ps.filter((p) => (!q || semAcentos(`${p.nome ?? ''} ${p.email}`).includes(q))
    && (!f.papel || p.papel === f.papel)
    && (!f.comunidade || p.comunidades.includes('*') || p.comunidades.includes(f.comunidade))
    && (!f.estado || (f.estado === 'ativos' ? p.ativo : !p.ativo))
    && (!f.semNome || !p.nome?.trim()));
}
