import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Estado, mensagemErro, useCarregar } from '../components/ui';
import { sendSignInLinkToEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { apagarPerfil, auditar, gravarPerfil, listarComunidades, listarPerfis } from '../lib/db';
import { urlRegresso } from './Login';
import { erroPerfil, filtrarPerfis, resumoAcessos, type FiltroPerfis } from '../lib/perfis';
import { migrarPerfil, NOME_MODULO, NOME_PERFIL, type Modulo } from '../lib/modulos';
import { hoje } from '../lib/format';
import { MASTER_EMAILS, NIVEIS, NIVEL_LABEL, PAPEL_LABEL, type Nivel, type Papel, type Perfil } from '../lib/types';

const NIVEL_DEFEITO: Record<Papel, Nivel> = { master: 'confidencial', caf: 'confidencial', tesoureiro: 'privado', leitura: 'publico', registos: 'publico' };
const novo = (): Perfil => ({ email: '', nome: '', papel: 'leitura', nivel: 'publico', comunidades: ['*'], ativo: true });

export default function Utilizadores() {
  const { acesso } = useAuth();
  const perfis = useCarregar(listarPerfis, []);
  const coms = useCarregar(listarComunidades, []);
  const [edit, setEdit] = useState<Perfil | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [enviarEmail, setEnviarEmail] = useState(true);
  const [f, setF] = useState<FiltroPerfis>({ q: '', papel: '', comunidade: '', estado: '', semNome: false });
  const lista = filtrarPerfis(perfis.dados ?? [], f);
  const comFiltro = !!(f.q?.trim() || f.papel || f.comunidade || f.estado || f.semNome);
  // Passagem para o modelo novo (perfis e módulos): o que muda em cada utilizador ainda não migrado.
  const porMigrar = (perfis.dados ?? []).filter((x) => !x.perfil).map((antes) => ({ antes, depois: migrarPerfil(antes) }));
  const [verMigracao, setVerMigracao] = useState(false);
  const nomeCom = (id: string) => (id === '*' ? 'todas' : (coms.dados ?? []).find((c) => c.id === id)?.nome ?? id);
  async function migrar() {
    if (!confirm(`Passar ${porMigrar.length} utilizadores para o modelo novo (perfis e módulos)? O perfil antigo fica guardado para a transição.`)) return;
    setMsg(null);
    try {
      for (const { depois } of porMigrar) await gravarPerfil(depois);
      await auditar(acesso!.email, 'migrar perfis', porMigrar.map(({ antes, depois }) => `${antes.email}: ${antes.papel} → ${depois.perfil}`).join('; '));
      setVerMigracao(false);
      await perfis.recarregar();
      setMsg(`${porMigrar.length} utilizadores passaram para o modelo novo.`);
    } catch (e) { setMsg(mensagemErro(e)); }
  }
  /** Envia ao utilizador o email de acesso do portal (link de entrada, em português). Não guarda nada neste dispositivo. */
  async function enviarAcesso(email: string) {
    await sendSignInLinkToEmail(auth, email, { url: urlRegresso(), handleCodeInApp: true });
    await auditar(acesso!.email, 'email de acesso enviado', email);
  }
  async function reenviar(email: string) {
    try { await enviarAcesso(email); setMsg(`Email de acesso enviado para ${email}.`); } catch (e) { setMsg(mensagemErro(e)); }
  }
  const nomes = new Map((coms.dados ?? []).map((c) => [c.id, c.nome]));

  async function guardar() {
    if (!edit) return;
    try {
      const p: Perfil = { ...edit, nome: edit.nome?.trim(), email: edit.email.trim().toLowerCase(), comunidades: edit.papel === 'caf' ? ['*'] : edit.comunidades };
      // O perfil Registos regista nas suas comunidades; CAF regista em todas: o acesso adicional não se aplica.
      if (p.papel === 'registos' || p.papel === 'caf') delete p.registos;
      // Perfil já no modelo novo: até haver a grelha de módulos, o perfil e os módulos seguem o papel escolhido aqui.
      if (p.perfil) { const m = migrarPerfil({ ...p, perfil: undefined, modulos: undefined }); p.perfil = m.perfil; p.modulos = m.modulos; p.comunidades = m.comunidades; delete p.registos; }
      if (!p.podeDelegar) delete p.podeDelegar;
      const erro = erroPerfil(p);
      if (erro) { setMsg(erro); return; }
      const eNovo = !(perfis.dados ?? []).some((x) => x.email === p.email);
      await gravarPerfil(p);
      await auditar(acesso!.email, 'utilizador', `${p.nome} <${p.email}>: ${p.papel}, ${p.nivel}, ${p.comunidades.join(',')}${p.registos ? `, + registos ${p.registos.join(',')}` : ''}${p.podeDelegar ? ', pode delegar' : ''}${p.expiraEm ? `, expira ${p.expiraEm}` : ''}, ${p.ativo ? 'ativo' : 'inativo'}`);
      let enviado = '';
      if (eNovo && p.ativo && enviarEmail) {
        try { await enviarAcesso(p.email); enviado = ` Enviámos o email de acesso para ${p.email}.`; }
        catch (e) { enviado = ` Não foi possível enviar o email de acesso (${mensagemErro(e)}); use "Enviar email de acesso" na lista.`; }
      }
      setMsg(`Utilizador ${p.email} guardado.${enviado}`);
      setEdit(null); await perfis.recarregar();
    } catch (e) { setMsg(mensagemErro(e)); }
  }
  async function remover(email: string) {
    if (!confirm(`Remover o acesso de ${email}?`)) return;
    try { await apagarPerfil(email); await auditar(acesso!.email, 'remover utilizador', email); await perfis.recarregar(); } catch (e) { setMsg(mensagemErro(e)); }
  }

  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <h1>Utilizadores</h1>
          <p className="muted">Master (fixos): {MASTER_EMAILS.join(', ')}. O CAF vê toda a organização; o tesoureiro e a leitura veem tudo ou só as comunidades escolhidas; a leitura só consulta, até ao nível definido. O perfil Registos só regista e consulta presenças das suas comunidades, sem dados financeiros; entra na app <b>portalcaf.cclx.pt/#/presencas</b> (telemóvel ou computador).</p>
        </div>
        <button onClick={() => { setEnviarEmail(true); setEdit(novo()); }}>Novo utilizador</button>
      </div>
      {msg && <div className="aviso">{msg}</div>}
      {porMigrar.length > 0 && (
        <div className="nota" style={{ marginBottom: 12 }}>
          {`${porMigrar.length} utilizadores ainda usam os perfis antigos. Passar para o modelo novo (Admin, Supervisor, Basic e módulos): `}
          <button className="link" onClick={() => setVerMigracao(!verMigracao)}>{verMigracao ? 'Esconder' : 'Ver o que muda'}</button>
          {verMigracao && <>
            <div className="tabela" style={{ marginTop: 8 }}><table>
              <thead><tr><th>Utilizador</th><th>Antes</th><th>Depois</th><th>Módulos</th><th>Comunidades</th></tr></thead>
              <tbody>{porMigrar.map(({ antes, depois }) => {
                const ganha = depois.comunidades.filter((c) => !antes.comunidades.includes(c) && !antes.comunidades.includes('*'));
                return (
                  <tr key={antes.email}>
                    <td>{antes.nome || antes.email}<div className="small muted">{antes.email}</div></td>
                    <td>{PAPEL_LABEL[antes.papel]}{antes.registos?.length ? ' + Registos' : ''}</td>
                    <td>{NOME_PERFIL[depois.perfil!]}</td>
                    <td className="small">{depois.perfil === 'admin' ? 'Todos (Aprovar)' : Object.entries(depois.modulos ?? {}).map(([m, n]) => `${NOME_MODULO[m as Modulo]} ${n === 'ver' ? 'Ver' : n === 'editar' ? 'Editar' : 'Aprovar'}`).join(', ')}</td>
                    <td className="small">{depois.comunidades.map(nomeCom).join(', ')}{ganha.length ? <div><b>{`Passa a ver também: ${ganha.map(nomeCom).join(', ')}`}</b></div> : null}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
            <div className="acoes"><button onClick={() => void migrar()}>{`Passar os ${porMigrar.length} para o modelo novo`}</button></div>
          </>}
        </div>
      )}
      <div className="filtros" role="search" aria-label="Filtrar utilizadores">
        <label>Procurar<input value={f.q} placeholder="Nome ou email" onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
        <label>Perfil
          <select value={f.papel} onChange={(e) => setF({ ...f, papel: e.target.value as FiltroPerfis['papel'] })}>
            <option value="">Todos</option>{(['caf', 'tesoureiro', 'leitura', 'registos'] as Papel[]).map((x) => <option key={x} value={x}>{PAPEL_LABEL[x]}</option>)}
          </select></label>
        <label>Comunidade
          <select value={f.comunidade} onChange={(e) => setF({ ...f, comunidade: e.target.value })}>
            <option value="">Todas</option>{(coms.dados ?? []).filter((c) => !c.especial).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select></label>
        <label>Estado
          <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value as FiltroPerfis['estado'] })}>
            <option value="">Todos</option><option value="ativos">Ativos</option><option value="inativos">Inativos</option>
          </select></label>
        <label className="linha" style={{ alignSelf: 'flex-end', gap: 6 }}><input type="checkbox" checked={!!f.semNome} onChange={(e) => setF({ ...f, semNome: e.target.checked })} />Só sem nome</label>
        {comFiltro && <button className="link" style={{ alignSelf: 'flex-end' }} onClick={() => setF({ q: '', papel: '', comunidade: '', estado: '', semNome: false })}>Limpar filtros</button>}
      </div>
      {!!perfis.dados?.length && <p className="small muted">{comFiltro ? `${lista.length} de ${perfis.dados.length} utilizadores` : `${perfis.dados.length} utilizadores`} (além dos Master)</p>}
      <Estado aCarregar={perfis.aCarregar} erro={perfis.erro} />
      <div className="tabela"><table>
        <thead><tr><th>Nome</th><th>Email</th><th>Perfil</th><th>Nível</th><th>Comunidades</th><th>Estado</th><th /></tr></thead>
        <tbody>
          {lista.map((p) => (
            <tr key={p.email}>
              <td>{p.nome?.trim() || <b>Sem nome</b>}</td><td>{p.email}</td><td>{PAPEL_LABEL[p.papel]}{p.perfil && <div className="small muted">{`Novo: ${NOME_PERFIL[p.perfil]}`}</div>}{resumoAcessos(p, hoje()).map((x) => <div key={x} className={`small${x === 'Expirado' ? '' : ' muted'}`}>{x === 'Expirado' ? <b>{x}</b> : x}</div>)}</td><td>{NIVEL_LABEL[p.nivel]}</td>
              <td>{p.comunidades.includes('*') ? 'Todas' : p.comunidades.map((c) => nomes.get(c) ?? c).join(', ')}</td>
              <td>{p.ativo ? 'Ativo' : 'Inativo'}</td>
              <td><button className="link" onClick={() => { setEnviarEmail(false); setEdit(p); }}>Editar</button> · {p.ativo && <><button className="link" onClick={() => void reenviar(p.email)} title="Envia o link de entrada no portal para este email">Enviar email de acesso</button> · </>}<button className="link" onClick={() => remover(p.email)}>Remover</button></td>
            </tr>
          ))}
          {!perfis.dados?.length && !perfis.aCarregar && <tr><td colSpan={7} className="muted">Ainda não há utilizadores além dos Master.</td></tr>}
          {!!perfis.dados?.length && !lista.length && <tr><td colSpan={7} className="muted">Nenhum utilizador com estes filtros.</td></tr>}
        </tbody>
      </table></div>
      {edit && (
        <div className="modal-fundo" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{edit.nome?.trim() || edit.email || 'Novo utilizador'}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <label className="campo">Nome *<input value={edit.nome ?? ''} autoComplete="name" onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></label>
              <label className="campo">Email *<input type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></label>
              <label className="campo">Perfil
                <select value={edit.papel} onChange={(e) => { const papel = e.target.value as Papel; setEdit({ ...edit, papel, nivel: NIVEL_DEFEITO[papel], comunidades: papel === 'caf' ? ['*'] : edit.comunidades }); }}>
                  {(['caf', 'tesoureiro', 'leitura', 'registos'] as Papel[]).map((p) => <option key={p} value={p}>{PAPEL_LABEL[p]}</option>)}
                </select>
              </label>
              {edit.papel !== 'registos' && <label className="campo">Nível máximo de privacidade
                <select value={edit.nivel} onChange={(e) => setEdit({ ...edit, nivel: e.target.value as Nivel })}>{NIVEIS.map((n) => <option key={n} value={n}>{NIVEL_LABEL[n]}</option>)}</select>
              </label>}
              <label className="campo">Estado
                <select value={edit.ativo ? '1' : '0'} onChange={(e) => setEdit({ ...edit, ativo: e.target.value === '1' })}><option value="1">Ativo</option><option value="0">Inativo</option></select>
              </label>
            </div>
            {edit.papel !== 'caf' && (
              <fieldset style={{ marginTop: 12, border: '1px solid #e6e6e6' }}>
                <legend className="small">{edit.papel === 'registos' ? 'Comunidades onde pode registar e consultar presenças' : 'Comunidades cujos dados pode ver'}</legend>
                <label className="small" style={{ marginRight: 12 }}><input type="checkbox" checked={edit.comunidades.includes('*')} onChange={(e) => setEdit({ ...edit, comunidades: e.target.checked ? ['*'] : [] })} /> <b>Ver tudo (todas as comunidades)</b></label>
                {!edit.comunidades.includes('*') && (coms.dados ?? []).filter((c) => !c.especial && (c.ativo !== false || edit.comunidades.includes(c.id))).map((c) => (
                  <label key={c.id} className="small" style={{ marginRight: 12, whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={edit.comunidades.includes(c.id)}
                      onChange={(e) => setEdit({ ...edit, comunidades: e.target.checked ? [...edit.comunidades, c.id] : edit.comunidades.filter((x) => x !== c.id) })} /> {c.nome}
                  </label>
                ))}
                <p className="muted" style={{ margin: '6px 0 0' }}>Vale para tudo o que o utilizador vê no portal, dentro do seu nível de privacidade. É imposto nas regras da base de dados, não só no ecrã.</p>
              </fieldset>
            )}
            {edit.papel !== 'caf' && edit.papel !== 'registos' && (
              <fieldset style={{ marginTop: 12, border: '1px solid #e6e6e6' }}>
                <legend className="small">Acesso adicional</legend>
                <label className="small"><input type="checkbox" checked={!!edit.registos} onChange={(e) => setEdit({ ...edit, registos: e.target.checked ? [] : undefined, ...(e.target.checked ? {} : { podeDelegar: undefined }) })} /> <b>Registos de presenças</b> (app Presenças e Registar presenças no portal)</label>
                {edit.registos && <div style={{ marginTop: 6 }}>
                  <span className="small muted" style={{ marginRight: 8 }}>Comunidades onde regista:</span>
                  {(coms.dados ?? []).filter((c) => !c.especial && (c.ativo !== false || edit.registos!.includes(c.id))).map((c) => (
                    <label key={c.id} className="small" style={{ marginRight: 12, whiteSpace: 'nowrap' }}>
                      <input type="checkbox" checked={edit.registos!.includes(c.id)}
                        onChange={(e) => setEdit({ ...edit, registos: e.target.checked ? [...edit.registos!, c.id] : edit.registos!.filter((x) => x !== c.id) })} /> {c.nome}
                    </label>
                  ))}
                </div>}
              </fieldset>
            )}
            {(edit.papel === 'registos' || (edit.papel !== 'caf' && !!edit.registos)) && !edit.delegadoPor && (
              <label className="opcao" style={{ marginTop: 10 }}><input type="checkbox" checked={!!edit.podeDelegar} onChange={(e) => setEdit({ ...edit, podeDelegar: e.target.checked || undefined })} /> Pode delegar a app Presenças (cria acessos Registos, nível Público, nas suas comunidades, com data de expiração)</label>
            )}
            {edit.delegadoPor && (
              <div className="nota" style={{ marginTop: 10 }}>
                {`Acesso delegado por ${edit.delegadoPor}${edit.delegadoEm ? ` em ${edit.delegadoEm.slice(0, 10).split('-').reverse().join('/')}` : ''}.`}
                <label className="campo" style={{ marginTop: 6, maxWidth: 220 }}>Expira em<input type="date" value={edit.expiraEm ?? ''} onChange={(e) => setEdit({ ...edit, expiraEm: e.target.value || undefined })} /></label>
              </div>
            )}
            {!(perfis.dados ?? []).some((x) => x.email === edit.email.trim().toLowerCase()) && (
              <label className="opcao" style={{ marginTop: 10 }}><input type="checkbox" checked={enviarEmail} onChange={(e) => setEnviarEmail(e.target.checked)} /> Enviar o email de acesso ao portal (link de entrada, sem senha)</label>
            )}
            <div className="acoes" style={{ marginTop: 14 }}>
              <button disabled={!edit.email.includes('@') || !edit.nome?.trim()} onClick={guardar}>Guardar</button>
              <button className="sec" onClick={() => setEdit(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
