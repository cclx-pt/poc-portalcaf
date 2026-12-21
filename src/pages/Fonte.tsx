import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Estado, GraficoBarras, Kpi, useCarregar, useFiltros } from '../components/ui';
import { SyncEstado } from '../components/SyncEstado';
import { ImportarIfthenpay } from '../components/ImportarIfthenpay';
import { auditar, listarComunidades } from '../lib/db';
import { eDepositoDoPortal } from '../lib/depositos';
import { invalidarDeposito, lerAnexoDeposito } from '../lib/depositosDb';
import { mensagemErro } from '../components/ui';
import { listarLotesCaf } from '../lib/lotesCaf';
import { FONTES } from '../lib/fontes';
import { eur, MESES_CURTOS, r2 } from '../lib/format';
import type { Origem } from '../lib/types';

const TEXTOS: Record<Origem, { titulo: string; intro: string; unidade: 'eur' | 'pessoas' }> = {
  contribuir: { titulo: 'Contribuir', intro: 'Contribuições registadas no formulário CCLX - CONTRIBUIR (só as com PAGO = "PAGO"). Para ver em conjunto com os depósitos de coletas, use Entradas: contribuições e depósitos.', unidade: 'eur' },
  depositos: { titulo: 'Depósitos de coletas', intro: 'Coletas em dinheiro depositadas: as registadas no portal (app Registar depósito, etiqueta Portal) e as antigas do formulário CCLX - REGISTO DE DEPÓSITOS.', unidade: 'eur' },
  despesas: { titulo: 'Reembolsos e despesas', intro: 'Despesas e reembolsos registados no formulário CCLX - REGISTO DE DESPESAS (categorias do Jotform traduzidas para as categorias CAF).', unidade: 'eur' },
  assistencia: { titulo: 'Assistência', intro: 'Presenças registadas no formulário CCLX : Registo de Presenças. A média de adultos dos últimos 12 meses serve para distribuir, cada mês, a bolsa geral e os gerais.', unidade: 'pessoas' },
};

export default function Fonte({ origem }: { origem: Origem }) {
  const { acesso, temNivel, pode, mod } = useAuth();
  const [anexo, setAnexo] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  // Depósitos registados no portal: marcar inválido tira-os dos dois lotes (precisa de ler o confidencial).
  const podeInvalidar = origem === 'depositos' && (mod('depositos', 'aprovar') || mod('dados', 'aprovar')) && temNivel('confidencial');
  const [ifthenpay, setIfthenpay] = useState(false);
  const { ano, comunidade } = useFiltros();
  const [verPessoais, setVerPessoais] = useState(false);
  const conf = verPessoais && temNivel('confidencial') && origem !== 'assistencia';
  const lotes = useCarregar(() => listarLotesCaf(acesso!, origem, ano, conf), [origem, ano, conf, acesso?.email]);
  const coms = useCarregar(listarComunidades, []);
  const nomes = new Map((coms.dados ?? []).map((c) => [c.id, c.nome]));
  const t = TEXTOS[origem];
  async function invalidar(loteId: string, id: string) {
    if (!confirm('Marcar este depósito como inválido? Deixa de contar nos totais; fica na auditoria com todos os dados.')) return;
    setMsg(null);
    try {
      const r = await invalidarDeposito(loteId, id, acesso!.email);
      await auditar(acesso!.email, 'depósito inválido', `${id} (${loteId}): ${r ? `${r.data} · ${r.valor} € · ${String(r.extra?.conta ?? '')} · caixa ${String(r.extra?.caixa ?? '')} · ${r.pessoa ?? ''} <${r.email ?? ''}>` : 'registo não encontrado'}`);
      await lotes.recarregar();
      setMsg('Depósito marcado como inválido.');
    } catch (e) { setMsg(mensagemErro(e)); }
  }
  const fmt = (v: number) => (t.unidade === 'eur' ? eur(v) : v.toLocaleString('pt-PT'));

  const sel = (lotes.dados ?? []).filter((l) => comunidade === 'todas' || l.comunidadeId === comunidade);
  const registos = sel.flatMap((l) => l.registos.map((r) => ({ ...r, comunidadeId: l.comunidadeId, loteId: l.id }))).sort((a, b) => b.data.localeCompare(a.data));
  const porMes = Array.from({ length: 12 }, (_, i) => {
    const ls = sel.filter((l) => l.mes === i + 1);
    const total = r2(ls.reduce((s, l) => s + l.total, 0));
    const n = ls.reduce((s, l) => s + l.n, 0);
    return { rotulo: MESES_CURTOS[i], Total: origem === 'assistencia' ? (n ? r2(total / n) : 0) : total, n };
  });
  const total = r2(sel.reduce((s, l) => s + l.total, 0));
  const n = sel.reduce((s, l) => s + l.n, 0);
  const porCat = registos.reduce<Record<string, number>>((acc, r) => { acc[r.categoria] = r2((acc[r.categoria] ?? 0) + r.valor); return acc; }, {});

  return (
    <>
      {msg && <div className="aviso">{msg}</div>}
      <div className="linha" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <h1>{t.titulo} {ano}</h1>
          <p className="muted">{t.intro}{origem === 'depositos' ? ' Para registar um depósito, use a app Registar depósito (portalcaf.cclx.pt/#/registar-deposito).' : ' O processo é feito no Jotform; aqui só se recebe e apresenta.'}</p>
          <SyncEstado />
        </div>
        {origem === 'contribuir' && pode('importar') && (
          <div className="acoes"><button className="sec" onClick={() => setIfthenpay(true)}>Importar pagamentos IFTHENPAY</button></div>
        )}
      </div>
      {temNivel('confidencial') && origem !== 'assistencia' && (
        <label className="small" style={{ display: 'block', marginBottom: 12 }}>
          <input type="checkbox" checked={verPessoais} onChange={(e) => setVerPessoais(e.target.checked)} /> Mostrar dados pessoais (nível confidencial)
        </label>
      )}
      <Estado aCarregar={lotes.aCarregar} erro={lotes.erro} vazio={!sel.length} />
      {!!sel.length && <>
        <div className="cards">
          {origem === 'assistencia'
            ? <Kpi titulo="Média de adultos por registo" valor={n ? r2(total / n).toLocaleString('pt-PT') : '—'} sub={`${n} registos`} />
            : <Kpi titulo="Total" valor={eur(total)} sub={`${n} registos`} />}
          <Kpi titulo="Comunidades" valor={String(new Set(sel.map((l) => l.comunidadeId)).size)} />
          <Kpi titulo="Último registo" valor={registos[0]?.data.split('-').reverse().join('/') ?? '—'} />
        </div>
        <div className="card sec">
          <h2>{origem === 'assistencia' ? 'Média de adultos por mês' : 'Total por mês'}</h2>
          <GraficoBarras dados={porMes} series={[{ key: 'Total', nome: origem === 'assistencia' ? 'Média de adultos' : 'Total (€)', cor: origem === 'despesas' ? 'saidas2' : 'entradas' }]} altura={240} />
        </div>
        {origem !== 'assistencia' && (
          <div className="sec">
            <h2>Por categoria</h2>
            <div className="tabela"><table>
              <thead><tr><th>Categoria</th><th className="num">Total</th></tr></thead>
              <tbody>{Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{fmt(v)}</td></tr>)}</tbody>
            </table></div>
          </div>
        )}
        <div className="sec">
          <h2>Registos ({registos.length > 500 ? 'últimos 500 de ' : ''}{registos.length})</h2>
          <div className="tabela"><table>
            <thead><tr>
              <th>Data</th><th>Comunidade</th><th>{origem === 'assistencia' ? 'Evento' : 'Categoria'}</th>
              {origem !== 'assistencia' && <th>{conf ? 'Pessoa' : 'Pseudónimo'}</th>}
              {conf && <th>Contacto</th>}
              <th className="num">{origem === 'assistencia' ? 'Adultos' : 'Valor'}</th>
            </tr></thead>
            <tbody>{registos.slice(0, 500).map((r) => (
              <tr key={r.comunidadeId + r.id}>
                <td>{r.data.split('-').reverse().join('/')}</td>
                <td>{nomes.get(r.comunidadeId) ?? r.comunidadeId}</td>
                <td>{origem === 'assistencia' ? r.evento ?? '' : r.categoria}{r.evento && origem !== 'assistencia' ? ` · ${r.evento}` : ''}{r.extra?.categoriaJotform != null && <div className="small muted" title="Valor no Jotform, traduzido em Configuração › Jotform e sincronização">Jotform: {String(r.extra.categoriaJotform)}</div>}
                  {origem === 'depositos' && eDepositoDoPortal(r) && <div className="small">
                    <span className="etiqueta">Portal</span> {`${String(r.extra?.conta ?? '')} · caixa ${String(r.extra?.caixa ?? '')}`}{r.descricao ? ` · ${r.descricao}` : ''}{' '}
                    <button className="link" onClick={() => void lerAnexoDeposito(r.id).then(setAnexo).catch((e) => setMsg(mensagemErro(e)))}>Ver anexo</button>
                    {podeInvalidar && <> · <button className="link" onClick={() => void invalidar(r.loteId, r.id)}>Marcar inválido</button></>}
                  </div>}</td>
                {origem !== 'assistencia' && <td>{conf ? r.pessoa ?? '' : r.pessoaRef ?? ''}</td>}
                {conf && <td className="small">{[r.nif && `NIF ${r.nif}`, r.email, r.telefone, r.iban].filter(Boolean).join(' · ')}</td>}
                <td className="num">{fmt(r.valor)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      </>}
      <p className="muted">Campos usados: {FONTES[origem].campos.map((c) => c.label).join(', ')}.</p>
      {anexo && (
        <div className="modal-fundo" onClick={() => setAnexo(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Anexo do depósito</h2>
            {anexo.length ? anexo.map((a, i) => <img key={i} src={a} alt={`Anexo ${i + 1}`} style={{ maxWidth: '100%', marginBottom: 8 }} />) : <p className="muted">Sem anexo.</p>}
            <div className="acoes"><button className="sec" onClick={() => setAnexo(null)}>Fechar</button></div>
          </div>
        </div>
      )}
      {ifthenpay && <ImportarIfthenpay onFechar={() => setIfthenpay(false)} onFeito={() => void lotes.recarregar()} />}
    </>
  );
}
