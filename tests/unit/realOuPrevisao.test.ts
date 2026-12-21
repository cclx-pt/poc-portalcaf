import { describe, expect, it } from 'vitest';
import { categoriasDoPlano } from '../../src/lib/plano';
import { calcularResumos, calcularResumosComReais } from '../../src/lib/resumos';
import type { BancoLote, CustoFixo } from '../../src/lib/types';

// Decisão do CAF (21/12/2026): um custo fixo nunca conta duas vezes. Ou conta o pagamento real (banco) ou a previsão.
const cats = categoriasDoPlano();
const renda: CustoFixo = { id: 'renda', comunidadeId: 'almada', rubrica: 'Renda', categoria: '02.01 Rendas e condomínios', valorMensal: 2300, ano: 2026, inicio: '2026-01', fim: '2026-12', nivel: 'privado' };
const luz: CustoFixo = { id: 'luz', comunidadeId: 'almada', rubrica: 'Luz', categoria: '02.02 Energia e água', valorMensal: 100, ano: 2026, inicio: '2026-01', fim: '2026-12', nivel: 'privado' };
const novembro: BancoLote = {
  id: 'cgd_2026_11', contaId: 'cgd', ano: 2026, mes: 11, periodo: '2026-11', atualizadoEm: '', atualizadoPor: '',
  registos: [{ id: 'r11', data: '2026-11-11', descricao: 'RENDA CCLX ALMADA', valor: -2300, categoria: '02.01 Rendas e condomínios', comunidadeId: 'almada', contabilizar: true, estado: 'validado' }],
};
const dados = (regraFechados: boolean) => ({
  ano: 2026, comunidades: [{ id: 'almada', nome: 'Almada', ordem: 1 }], contribuir: [], depositos: [], despesas: [], assistencia: [],
  banco: [novembro], custosFixos: [renda, luz], mesesFechados: new Set<string>(), regraFechados, hoje: '2026-12-21', categorias: cats, assistenciaAnterior: [],
});

describe('valores reais: ou conta o pagamento real ou a previsão do custo fixo, nunca os dois', () => {
  it('no mês com a renda paga no banco, a previsão da renda não conta; a da luz (sem pagamento) conta', () => {
    const nov = calcularResumos(dados(false))[0].meses[10];
    expect(nov.despesas).toBe(2300);
    expect(nov.custosFixos).toBe(100);
    expect(nov.saidas).toBe(2400);
  });
  it('nos meses sem pagamento no banco, conta a previsão', () => {
    const out = calcularResumos(dados(false))[0].meses[9];
    expect(out.despesas).toBe(0);
    expect(out.custosFixos).toBe(2400);
  });
  it('a previsão do ano (KPI de custos fixos anuais) não muda', () => {
    expect(calcularResumos(dados(false))[0].meses[10].cfPrevisto).toBe(2400);
  });
  it('no Painel em "valores reais", novembro tem a renda uma só vez', () => {
    const r = calcularResumosComReais(dados(true))[0];
    expect(r.mesesReais![10].saidas).toBe(2400);
    // Regra oficial com o mês aberto: só a previsão (o banco conta quando o mês fechar).
    expect(r.meses[10].despesas).toBe(0);
    expect(r.meses[10].custosFixos).toBe(2400);
  });
});
