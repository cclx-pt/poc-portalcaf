import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useCarregar, mensagemErro } from '../components/ui';
import { novaDelegacao, expirado } from '../lib/acessoRegistos';
import { apagarDelegacao, auditar, criarDelegacao, listarDelegacoes } from '../lib/db';
import { hoje } from '../lib/format';
import type { Comunidade } from '../lib/types';
import { Mensagem } from './ui';

const dataPT = (d: string) => d.split('-').reverse().join('/');

/**
 * Delegações (app Presenças): quem tem a marca "Pode delegar" dá a outra pessoa acesso à app (perfil Registos, nível
 * Público), só nas suas comunidades e até uma data. Pode ver e eliminar as que fez. As regras do Firestore impõem o mesmo.
 */
export function Delegacoes({ comunidades }: { comunidades: Pick<Comunidade, 'id' | 'nome'>[] }) {
  const { acesso } = useAuth();
  const lista = useCarregar(() => listarDelegacoes(acesso!.email), [acesso?.email]);
  const vazio = { email: '', nome: '', comunidades: comunidades.length === 1 ? [comunidades[0].id] : [] as string[], expiraEm: '' };
  const [f, setF] = useState(vazio);
  const [novo, setNovo] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const nomes = new Map(comunidades.map((c) => [c.id, c.nome]));

  async function gravar() {
    setMsg(null);
    try {
      const p = novaDelegacao(f, acesso!, hoje(), new Date().toISOString());
      setOcupado(true);
      await criarDelegacao(p);
      await auditar(acesso!.email, 'delegar acesso', `${p.nome} <${p.email}>: registos em ${p.comunidades.map((c) => nomes.get(c) ?? c).join(', ')}, até ${dataPT(p.expiraEm!)}`);
      setMsg({ tipo: 'ok', texto: `${p.nome} já tem acesso até ${dataPT(p.expiraEm!)}. Diga-lhe para abrir portalcaf.cclx.pt/#/presencas e entrar com ${p.email}.` });
      setF(vazio); setNovo(false);
      await lista.recarregar();
    } catch (e) { setMsg({ tipo: 'erro', texto: mensagemErro(e) }); } finally { setOcupado(false); }
  }
  async function eliminar(email: string, nome?: string) {
    if (!confirm(`Eliminar o acesso de ${nome || email}? Deixa de poder entrar na app.`)) return;
    setMsg(null); setOcupado(true);
    try {
      await apagarDelegacao(email);
      await auditar(acesso!.email, 'eliminar delegação', `${nome ?? ''} <${email}>`);
      await lista.recarregar();
    } catch (e) { setMsg({ tipo: 'erro', texto: mensagemErro(e) }); } finally { setOcupado(false); }
  }

  return (
    <div className="pz-lista" style={{ gap: 12 }}>
      <p className="pz-muted pz-peq">Dê acesso à app a quem ajuda nos registos: só registos de presenças, nas suas comunidades, até à data que escolher.</p>
      {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      {lista.erro && <Mensagem tipo="erro">{lista.erro}</Mensagem>}
      {(lista.dados ?? []).map((p) => (
        <div key={p.email} className="pz-registo" style={{ borderTop: '1px solid var(--pz-linha)', paddingTop: 10 }}>
          <b>{p.nome || p.email}</b>
          <p className="pz-muted pz-peq" style={{ margin: '2px 0' }}>{p.email}</p>
          <p className="pz-muted pz-peq" style={{ margin: '2px 0' }}>{`${p.comunidades.map((c) => nomes.get(c) ?? c).join(', ')} · ${p.expiraEm ? `${expirado(p, hoje()) ? 'Expirou a' : 'Até'} ${dataPT(p.expiraEm)}` : 'Sem data'}`}</p>
          <button className="pz-btn perigo" disabled={ocupado} onClick={() => void eliminar(p.email, p.nome)}>Eliminar acesso</button>
        </div>
      ))}
      {lista.dados && !lista.dados.length && !novo && <p className="pz-muted">Ainda não delegou nenhum acesso.</p>}
      {!novo ? <button className="pz-btn escuro bloco" onClick={() => { setMsg(null); setNovo(true); }}><UserPlus size={18} aria-hidden /> Novo acesso</button> : (
        <div className="pz-lista" style={{ gap: 10 }}>
          <label className="pz-campo">Nome<input value={f.nome} autoComplete="off" onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
          <label className="pz-campo">Email<input type="email" inputMode="email" value={f.email} autoComplete="off" onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          {comunidades.length > 1 && (
            <fieldset className="pz-campo" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend>Comunidades</legend>
              <div className="pz-chips">
                {comunidades.map((c) => (
                  <button key={c.id} type="button" className="pz-chip" aria-pressed={f.comunidades.includes(c.id)}
                    onClick={() => setF({ ...f, comunidades: f.comunidades.includes(c.id) ? f.comunidades.filter((x) => x !== c.id) : [...f.comunidades, c.id] })}>{c.nome}</button>
                ))}
              </div>
            </fieldset>
          )}
          <label className="pz-campo">Acesso até (inclusive)<input type="date" min={hoje()} value={f.expiraEm} onChange={(e) => setF({ ...f, expiraEm: e.target.value })} /></label>
          <button className="pz-btn prim bloco" disabled={ocupado} onClick={() => void gravar()}>{ocupado ? 'A gravar…' : 'Dar acesso'}</button>
          <button className="pz-btn claro bloco" onClick={() => { setNovo(false); setF(vazio); }}>Cancelar</button>
        </div>
      )}
    </div>
  );
}
