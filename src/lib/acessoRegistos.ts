/**
 * Acessos adicionais e delegação (decisão do CAF, 02/12/2026).
 * - Cada pessoa tem um perfil principal (decide o nível e os dados financeiros) e pode ter o acesso adicional
 *   "Registos de presenças", com as suas comunidades (`registos`).
 * - Quem regista presenças e tem a marca `podeDelegar` pode delegar o acesso à app Presenças: perfil Registos, nível
 *   Público, comunidades dentro das suas e uma data de expiração (sem prazo máximo). Um delegado não pode delegar.
 * - O Admin delega sempre, sem precisar da marca (21/12/2026).
 * As regras do Firestore impõem o mesmo (firestore.rules).
 */
import type { Papel, Perfil } from './types';
import type { MapaModulos, PerfilAcesso } from './modulos';

type Base = { papel: Papel; comunidades: string[]; registos?: string[]; podeDelegar?: boolean; delegadoPor?: string; perfil?: PerfilAcesso; modulos?: MapaModulos };

/** Comunidades onde pode registar presenças: Master e CAF todas; perfil Registos as suas; os outros as do acesso adicional. */
export function comunidadesDeRegisto(a: Base): string[] {
  if (a.papel === 'master' || a.papel === 'caf' || a.perfil === 'admin') return ['*'];
  // Modelo novo: Registos em Editar (ou mais) regista nas comunidades da pessoa (uma só lista).
  if (a.perfil) return a.modulos?.registos === 'editar' || a.modulos?.registos === 'aprovar' ? a.comunidades : [];
  if (a.papel === 'registos') return a.comunidades;
  return a.registos ?? [];
}
export const podeRegistar = (a: Base) => comunidadesDeRegisto(a).length > 0;
/**
 * Pode delegar: nunca um delegado nem o Master. O Admin delega sempre, sem a marca; os outros precisam da marca e de
 * registar presenças (o CAF antigo, sem o perfil Admin, não delega).
 */
export const podeDelegar = (a: Base) => {
  if (a.delegadoPor || a.papel === 'master') return false;
  if (a.perfil === 'admin') return true;
  return !!a.podeDelegar && a.papel !== 'caf' && podeRegistar(a);
};
/** Expirado a partir do dia seguinte à data de expiração (AAAA-MM-DD). */
export const expirado = (p: { expiraEm?: string }, hoje: string) => !!p.expiraEm && p.expiraEm < hoje;

export interface PedidoDelegacao { email: string; nome: string; comunidades: string[]; expiraEm: string }

/** Perfil de uma pessoa delegada. Lança um erro com a mensagem para o ecrã quando algo não está certo. */
export function novaDelegacao(d: PedidoDelegacao, eu: Base & { email: string }, hoje: string, agora: string): Perfil {
  if (!podeDelegar(eu)) throw new Error('Não pode delegar acessos.');
  const email = d.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Indique um email válido.');
  if (email === eu.email.toLowerCase()) throw new Error('Não pode delegar a si próprio.');
  const nome = d.nome.replace(/\s+/g, ' ').trim();
  if (!nome) throw new Error('Indique o nome.');
  const minhas = comunidadesDeRegisto(eu);
  if (!d.comunidades.length || d.comunidades.includes('*') || !(minhas.includes('*') || d.comunidades.every((c) => minhas.includes(c)))) throw new Error('Escolha pelo menos uma comunidade, entre as suas.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.expiraEm) || d.expiraEm < hoje) throw new Error('Indique a data de expiração (hoje ou depois).');
  return { email, nome, papel: 'registos', nivel: 'publico', comunidades: [...d.comunidades], ativo: true, delegadoPor: eu.email.toLowerCase(), delegadoEm: agora, expiraEm: d.expiraEm };
}
