import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useCarregar } from '../components/ui';
import { domingoPorRegistar } from '../lib/depositos';
import { listarMeusDepositos } from '../lib/depositosDb';
import { dataPT, hoje } from '../lib/format';

/** "Não há depósito" para um domingo, guardado neste dispositivo. */
const CHAVE = 'caf.deposito.semDeposito';
const lerDispensa = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };

/**
 * De segunda a quarta, a quem tem Dados Externos Editar e ainda não registou um depósito desde domingo:
 * "Tem algum depósito do culto de domingo, dd/mm, por registar?" (aviso só dentro das apps; o portal não envia emails).
 */
export function AvisoDeposito({ estilo, hojeISO, semRegistar }: { estilo: 'pz' | 'portal'; hojeISO?: string; semRegistar?: boolean }) {
  const { acesso, mod, temNivel } = useAuth();
  const dia = hojeISO ?? hoje();
  const ativo = !!acesso && (mod('depositos', 'editar') || mod('dados', 'editar')) && temNivel('privado');
  const meus = useCarregar(() => (ativo ? listarMeusDepositos(acesso!, Number(dia.slice(0, 4))) : Promise.resolve([])), [ativo, acesso?.email, dia]);
  const [dispensa, setDispensa] = useState(lerDispensa);
  if (!ativo || meus.aCarregar || meus.erro) return null;
  const domingo = domingoPorRegistar(dia, (meus.dados ?? []).map((m) => m.registo), dispensa);
  if (!domingo) return null;
  const naoHa = () => { try { localStorage.setItem(CHAVE, domingo); } catch { /* sem armazenamento: esconde só agora */ } setDispensa(domingo); };
  const texto = `Tem algum depósito do culto de domingo, ${dataPT(domingo).slice(0, 5)}, por registar?`;
  if (estilo === 'pz') {
    return (
      <div className="pz-msg info" role="status" style={{ flexDirection: 'column', gap: 8 }}>
        <b>{texto}</b>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!semRegistar && <a className="pz-btn escuro" href="#/registar-deposito">Registar depósito</a>}
          <button className="pz-btn claro" onClick={naoHa}>Não há depósito</button>
        </div>
      </div>
    );
  }
  return (
    <div className="aviso" role="status">
      <b>{texto}</b>{' '}
      <a href="#/registar-deposito">Registar depósito</a> · <button className="link" onClick={naoHa}>Não há depósito</button>
    </div>
  );
}
