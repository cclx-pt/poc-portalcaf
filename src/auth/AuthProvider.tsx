import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../firebase';
import { lerPerfil, type Acesso } from '../lib/db';
import { MASTER_EMAILS, nivelNum, type Nivel, type Papel } from '../lib/types';
import { expirado, podeRegistar } from '../lib/acessoRegistos';
import { hoje } from '../lib/format';

interface Estado {
  carregando: boolean;
  user: User | null;
  acesso: Acesso | null;
  motivo?: 'sem-perfil' | 'inativo' | 'nao-verificado' | 'expirado';
  sair: () => Promise<void>;
  pode: (acao: Acao) => boolean;
  temNivel: (n: Nivel) => boolean;
}

export type Acao = 'importar' | 'bancos' | 'aprovar' | 'configurar' | 'utilizadores' | 'publicar' | 'auditoria' | 'exportar' | 'custos' | 'registar' | 'recalcular';

const PERMISSOES: Record<Acao, Papel[]> = {
  importar: ['master', 'caf'],
  registar: ['master', 'caf', 'registos'], // e quem tem o acesso adicional "Registos de presenças" (ver pode)
  custos: ['master', 'caf'],
  bancos: ['master', 'caf'],
  aprovar: ['master', 'caf'],
  publicar: ['master', 'caf'],
  recalcular: ['master', 'caf'], // resumos, distribuições e pesos; fica sempre na auditoria
  auditoria: ['master', 'caf'],
  exportar: ['master', 'caf'],
  configurar: ['master', 'caf'],
  utilizadores: ['master'],
};

const Ctx = createContext<Estado | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  const [motivo, setMotivo] = useState<Estado['motivo']>();
  const [carregando, setCarregando] = useState(true);

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setCarregando(true);
    setUser(u);
    setAcesso(null);
    setMotivo(undefined);
    if (u?.email) {
      const email = u.email.toLowerCase();
      if (!u.emailVerified) setMotivo('nao-verificado');
      else if (MASTER_EMAILS.includes(email)) {
        let nome: string | undefined;
        try { nome = (await lerPerfil(email))?.nome?.trim() || undefined; } catch { /* Master sem perfil gravado */ }
        setAcesso({ email, papel: 'master', nivel: 'confidencial', comunidades: ['*'], ...(nome ? { nome } : {}) });
      }
      else {
        try {
          const p = await lerPerfil(email);
          if (!p) setMotivo('sem-perfil');
          else if (!p.ativo) setMotivo('inativo');
          else if (expirado(p, hoje())) setMotivo('expirado');
          else setAcesso({
            email, papel: p.papel, nivel: p.nivel, comunidades: p.comunidades?.length ? p.comunidades : [], ...(p.nome?.trim() ? { nome: p.nome.trim() } : {}),
            ...(p.registos?.length ? { registos: p.registos } : {}), ...(p.podeDelegar ? { podeDelegar: true } : {}),
            ...(p.perfil ? { perfil: p.perfil, modulos: p.modulos ?? {} } : {}),
            ...(p.delegadoPor ? { delegadoPor: p.delegadoPor } : {}), ...(p.expiraEm ? { expiraEm: p.expiraEm } : {}),
          });
        } catch {
          setMotivo('sem-perfil');
        }
      }
    }
    setCarregando(false);
  }), []);

  const valor = useMemo<Estado>(() => ({
    carregando, user, acesso, motivo,
    sair: () => signOut(auth),
    pode: (acao) => !!acesso && (PERMISSOES[acao].includes(acesso.papel) || (acao === 'registar' && podeRegistar(acesso))),
    temNivel: (n) => !!acesso && nivelNum(acesso.nivel) >= nivelNum(n),
  }), [carregando, user, acesso, motivo]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}
