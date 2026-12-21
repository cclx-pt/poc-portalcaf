import { useMemo, useState } from 'react';
import { Camera, Check, Image as ImageIcon, Trash2 } from 'lucide-react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '../presencas/presencas.css';
import { useAuth } from '../auth/AuthProvider';
import { LogoBanco } from '../components/LogoBanco';
import { mensagemErro, useCarregar } from '../components/ui';
import { auditar, listarComunidades, listarFechos } from '../lib/db';
import { CONTAS, confDe, entradaDeRegisto, opcoesCaixa, registosDeposito, validarDeposito, ID_DEPOSITO, type EntradaDeposito } from '../lib/depositos';
import { corrigirDeposito, lerAnexoDeposito, listarMeusDepositos, registarDeposito, type DepositoGravado } from '../lib/depositosDb';
import { cabeNoLimite, reduzirImagem } from '../lib/imagens';
import { comunidadesDoUtilizador } from '../lib/presencas';
import { dataPT, eur, hoje, parseNumero } from '../lib/format';
import type { Comunidade, Lote, Registo } from '../lib/types';
import { LoginPresencas } from '../presencas/LoginPresencas';
import { EstadoPz, Mensagem, Painel } from '../presencas/ui';
import { AvisoDeposito } from './AvisoDeposito';

const MAX_ANEXOS = 3;
const vazia = (comunidadeId = ''): EntradaDeposito => ({ comunidadeId, conta: '', data: hoje(), valor: '', caixa: '', descricao: '' });
const novoId = () => `${ID_DEPOSITO}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Depósitos. (portalcaf.cclx.pt/#/registar-deposito): registo de depósitos de coletas no telemóvel.
 * Substitui o formulário Jotform "CCLX - REGISTO DE DEPÓSITOS" (desenho: docs/superpowers/specs/2026-12-21-depositos-nativos-design.md).
 */
export default function DepositosApp() {
  const { carregando, acesso, mod, temNivel } = useAuth();
  if (carregando) return <div className="pz"><div className="pz-login"><div className="pz-marca"><b>Depósitos.</b></div><p className="pz-muted" role="status">A carregar…</p></div></div>;
  if (!acesso) return <div className="pz"><LoginPresencas marca="Depósitos." /></div>;
  if (!(mod('depositos', 'editar') || mod('dados', 'editar')) || !temNivel('privado')) {
    return (
      <div className="pz"><div className="pz-login">
        <div className="pz-marca"><b>Depósitos.</b><span className="pz-muted pz-peq">CCLX</span></div>
        <div className="pz-login-caixa">
          <h1>Sem acesso</h1>
          <p className="pz-muted">Não tem acesso ao registo de depósitos. Peça ao CAF o módulo Depósitos em Editar.</p>
          <a className="pz-btn claro bloco" href="#/">Abrir o portal CAF</a>
        </div>
      </div></div>
    );
  }
  return <div className="pz"><Shell /></div>;
}

function Shell() {
  const { acesso } = useAuth();
  const todas = useCarregar(listarComunidades, []);
  const comunidades = useMemo(() => comunidadesDoUtilizador(todas.dados ?? [], acesso?.comunidades ?? []), [todas.dados, acesso?.comunidades]);
  const [aba, setAba] = useState<'registar' | 'meus'>('registar');
  return (
    <div className="pz-app">
      <header className="pz-topo">
        <div className="pz-marca"><b>Depósitos.</b><span className="pz-muted pz-peq">CCLX · {acesso?.nome || acesso?.email}</span></div>
      </header>
      <main className="pz-conteudo" id="conteudo" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <AvisoDeposito estilo="pz" semRegistar />
        <div className="pz-segmentos" role="group" aria-label="Separadores">
          <button className="pz-chip" aria-pressed={aba === 'registar'} onClick={() => setAba('registar')}>Registar depósito</button>
          <button className="pz-chip" aria-pressed={aba === 'meus'} onClick={() => setAba('meus')}>Os meus</button>
        </div>
        {todas.aCarregar || todas.erro ? <EstadoPz aCarregar={todas.aCarregar} erro={todas.erro} />
          : !comunidades.length ? <div className="pz-vazio"><h2>Sem comunidades atribuídas</h2><p>Peça ao CAF acesso a uma comunidade.</p></div>
          : aba === 'registar' ? <Formulario comunidades={comunidades} />
          : <OsMeus comunidades={comunidades} />}
        <a className="pz-link" style={{ alignSelf: 'center' }} href="#/">Abrir o portal CAF</a>
      </main>
    </div>
  );
}

/** Formulário de um depósito novo ou de uma correção (sem anexos novos na correção). */
function Formulario({ comunidades, edicao, aoFechar }: { comunidades: Comunidade[]; edicao?: { lote: Lote; registo: Registo }; aoFechar?: () => void }) {
  const { acesso } = useAuth();
  const [e, setE] = useState<EntradaDeposito>(() => (edicao ? entradaDeRegisto(edicao.registo, edicao.lote.comunidadeId) : vazia(comunidades.length === 1 ? comunidades[0].id : '')));
  const [anexos, setAnexos] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const caixas = useMemo(() => opcoesCaixa(hoje()), []);
  const nome = (id: string) => comunidades.find((c) => c.id === id)?.nome ?? id;

  async function juntarFotos(files: FileList | null) {
    if (!files?.length) return;
    setMsg(null);
    try {
      const novas = await Promise.all([...files].slice(0, MAX_ANEXOS - anexos.length).map((f) => reduzirImagem(f)));
      const todas = [...anexos, ...novas];
      if (!cabeNoLimite(todas)) { setMsg({ tipo: 'erro', texto: 'As fotografias são grandes demais. Tire-as de mais perto ou junte menos imagens.' }); return; }
      setAnexos(todas);
    } catch (err) { setMsg({ tipo: 'erro', texto: mensagemErro(err) }); }
  }

  async function gravar() {
    if (!acesso) return;
    const erro = validarDeposito(e, hoje(), comunidades.map((c) => c.id)) ?? (!edicao && !anexos.length ? 'Junte a fotografia do talão (e da folha de caixa).' : null);
    if (erro) { setMsg({ tipo: 'erro', texto: erro }); return; }
    setOcupado(true); setMsg(null);
    try {
      const eu = { email: acesso.email, nome: acesso.nome };
      const agora = new Date().toISOString();
      const id = edicao?.registo.id ?? novoId();
      const r = await registosDeposito(e, eu, id, edicao ? String(edicao.registo.extra?.registadoEm ?? agora) : agora);
      const depois: DepositoGravado = { ...r, comunidadeId: e.comunidadeId };
      const resumo = `${dataPT(e.data)} · ${nome(e.comunidadeId)} · ${e.conta} · ${eur(parseNumero(e.valor))} · caixa ${e.caixa}`;
      if (edicao) {
        const antes: DepositoGravado = { priv: edicao.registo, conf: confDe(edicao.registo, eu), loteId: edicao.lote.id, periodo: edicao.lote.periodo, comunidadeId: edicao.lote.comunidadeId };
        await corrigirDeposito(antes, depois, acesso.email);
        await auditar(acesso.email, 'depósito corrigido', `${id}: ${resumo}`);
        aoFechar?.();
        return;
      }
      await registarDeposito(depois, anexos, acesso.email);
      await auditar(acesso.email, 'depósito registado', `${id}: ${resumo}`);
      setFeito(`Depósito de ${eur(r.priv.valor)} registado (${nome(e.comunidadeId)}, ${e.conta}, ${dataPT(e.data)}).`);
      setE(vazia(comunidades.length === 1 ? comunidades[0].id : e.comunidadeId)); setAnexos([]);
    } catch (err) {
      const t = mensagemErro(err);
      setMsg({ tipo: 'erro', texto: /permiss/i.test(t) ? `${t} Se o mês do talão já está fechado, fale com o CAF.` : t });
    } finally { setOcupado(false); }
  }

  if (feito) {
    return (
      <div className="pz-sucesso" role="status">
        <div className="pz-sucesso-ico"><Check size={40} strokeWidth={3} aria-hidden /></div>
        <h1>Depósito registado!</h1>
        <p style={{ fontWeight: 600 }}>{feito}</p>
        <button className="pz-btn prim bloco" onClick={() => setFeito(null)}>Registar outro depósito</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {edicao && <h1>Corrigir depósito</h1>}
      {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      <fieldset className="pz-campo" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ padding: 0, marginBottom: 6 }}>Comunidade</legend>
        <div className="pz-chips">{comunidades.map((c) => <button type="button" key={c.id} className="pz-chip" aria-pressed={e.comunidadeId === c.id} onClick={() => setE({ ...e, comunidadeId: c.id })}>{c.nome}</button>)}</div>
      </fieldset>
      <fieldset className="pz-campo" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ padding: 0, marginBottom: 6 }}>Conta do depósito</legend>
        <div className="pz-chips">{CONTAS.map((c) => (
          <button type="button" key={c} className="pz-chip" aria-label={c} title={c} aria-pressed={e.conta === c} onClick={() => setE({ ...e, conta: c })}
            style={{ padding: '6px 14px', minHeight: 52 }}>
            <LogoBanco banco={c === 'CGD' ? 'cgd' : 'santander'} tamanho={40} />
          </button>
        ))}</div>
      </fieldset>
      <label className="pz-campo">Data do talão<input type="date" value={e.data} max={hoje()} onChange={(ev) => setE({ ...e, data: ev.target.value })} /></label>
      <label className="pz-campo">Valor depositado (€)<input inputMode="decimal" placeholder="0,00" value={e.valor} onChange={(ev) => setE({ ...e, valor: ev.target.value })} />
        <span className="pz-ajuda">O valor que está no talão de depósito.</span></label>
      <label className="pz-campo">Mês/Ano da folha de caixa
        <select value={e.caixa} onChange={(ev) => setE({ ...e, caixa: ev.target.value })}>
          <option value="">Escolha o mês</option>{caixas.map((c) => <option key={c} value={c}>{c}</option>)}
        </select></label>
      {!edicao && (
        <div className="pz-campo">
          <span>Talão e folha de caixa (fotografias)</span>
          {anexos.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {anexos.map((a, i) => (
              <div key={i} style={{ position: 'relative' }}>
                <img src={a} alt={`Anexo ${i + 1}`} style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 8 }} />
                <button type="button" className="pz-link" aria-label={`Retirar o anexo ${i + 1}`} onClick={() => setAnexos(anexos.filter((_, k) => k !== i))}><Trash2 size={16} aria-hidden /></button>
              </div>
            ))}
          </div>}
          {anexos.length < MAX_ANEXOS && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {/* Câmara: abre logo a câmara traseira do telemóvel. Galeria: escolhe fotografias já tiradas. */}
              <label className="pz-btn escuro" style={{ cursor: 'pointer' }}>
                <Camera size={18} aria-hidden /> Tirar fotografia
                <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={(ev) => { void juntarFotos(ev.target.files); ev.target.value = ''; }} />
              </label>
              <label className="pz-btn claro" style={{ cursor: 'pointer' }}>
                <ImageIcon size={18} aria-hidden /> Escolher da galeria
                <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(ev) => { void juntarFotos(ev.target.files); ev.target.value = ''; }} />
              </label>
            </div>
          )}
          <span className="pz-ajuda">Até {MAX_ANEXOS} fotografias. PDF não é aceite.</span>
        </div>
      )}
      <label className="pz-campo">Descrição (opcional)<input value={e.descricao} onChange={(ev) => setE({ ...e, descricao: ev.target.value })} />
        <span className="pz-ajuda">Ex.: culto de domingo. Não escreva nomes de pessoas.</span></label>
      <div className="pz-acoes-fixas">
        <button className="pz-btn escuro bloco" disabled={ocupado} onClick={() => void gravar()}>{ocupado ? 'A gravar…' : edicao ? 'Guardar correção' : 'Registar depósito'}</button>
        {edicao && <button className="pz-btn claro bloco" onClick={aoFechar}>Cancelar</button>}
      </div>
    </div>
  );
}

/** Depósitos que a pessoa registou no portal neste ano; corrigir enquanto o mês estiver aberto. */
function OsMeus({ comunidades }: { comunidades: Comunidade[] }) {
  const { acesso } = useAuth();
  const ano = Number(hoje().slice(0, 4));
  const meus = useCarregar(() => listarMeusDepositos(acesso!, ano), [acesso?.email, ano]);
  const fechos = useCarregar(listarFechos, []);
  const fechados = new Set((fechos.dados ?? []).filter((f) => f.estado === 'fechado').map((f) => f.periodo));
  const [corrigir, setCorrigir] = useState<{ lote: Lote; registo: Registo } | null>(null);
  const [anexo, setAnexo] = useState<string[] | null>(null);
  const nome = (id: string) => comunidades.find((c) => c.id === id)?.nome ?? id;
  if (corrigir) return <Formulario comunidades={comunidades} edicao={corrigir} aoFechar={() => { setCorrigir(null); void meus.recarregar(); }} />;
  if (meus.aCarregar || meus.erro) return <EstadoPz aCarregar={meus.aCarregar} erro={meus.erro} />;
  const lista = meus.dados ?? [];
  return (
    <div className="pz-lista">
      {!lista.length && <p className="pz-muted">Ainda não registou depósitos no portal em {ano}.</p>}
      {lista.map(({ lote, registo: r }) => (
        <div key={r.id} className="pz-cartao">
          <b>{eur(r.valor)}</b> · {dataPT(r.data)}
          <div className="pz-meta">{nome(lote.comunidadeId)} · {String(r.extra?.conta ?? '')} · caixa {String(r.extra?.caixa ?? '')}{r.descricao ? ` · ${r.descricao}` : ''}</div>
          <div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
            <button className="pz-link" onClick={() => void lerAnexoDeposito(r.id).then(setAnexo)}>Ver anexo</button>
            {fechados.has(lote.periodo) ? <span className="pz-meta">Mês fechado</span> : <button className="pz-link" onClick={() => setCorrigir({ lote, registo: r })}>Corrigir</button>}
          </div>
        </div>
      ))}
      {anexo && (
        <Painel titulo="Anexo do depósito" aoFechar={() => setAnexo(null)}>
          {anexo.length ? anexo.map((a, i) => <img key={i} src={a} alt={`Anexo ${i + 1}`} style={{ width: '100%', borderRadius: 8, marginBottom: 8 }} />) : <p className="pz-muted">Sem anexo.</p>}
        </Painel>
      )}
    </div>
  );
}
