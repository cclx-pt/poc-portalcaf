import { describe, expect, it } from 'vitest';
import { confDe, eDepositoDoPortal, entradaDeRegisto, opcoesCaixa, registosDeposito, validarDeposito, type EntradaDeposito } from '../../src/lib/depositos';

const HOJE = '2026-12-21';
const ok: EntradaDeposito = { comunidadeId: 'moita', conta: 'CGD', data: '2026-11-30', valor: '125,50', caixa: '11/2026', descricao: '' };
const coms = ['moita', 'almada'];

describe('registo de depósitos: validação', () => {
  it('tudo certo, com valor escrito com vírgula', () => {
    expect(validarDeposito(ok, HOJE, coms)).toBeNull();
  });
  it('comunidade obrigatória e dentro das da pessoa', () => {
    expect(validarDeposito({ ...ok, comunidadeId: '' }, HOJE, coms)).toMatch(/comunidade/i);
    expect(validarDeposito({ ...ok, comunidadeId: 'porto' }, HOJE, coms)).toMatch(/comunidade/i);
  });
  it('conta obrigatória', () => {
    expect(validarDeposito({ ...ok, conta: '' }, HOJE, coms)).toMatch(/conta/i);
  });
  it('data do talão obrigatória e não futura', () => {
    expect(validarDeposito({ ...ok, data: '' }, HOJE, coms)).toMatch(/data/i);
    expect(validarDeposito({ ...ok, data: '2026-12-22' }, HOJE, coms)).toMatch(/futura/i);
  });
  it('valor maior que zero', () => {
    expect(validarDeposito({ ...ok, valor: '0' }, HOJE, coms)).toMatch(/valor/i);
    expect(validarDeposito({ ...ok, valor: 'abc' }, HOJE, coms)).toMatch(/valor/i);
    expect(validarDeposito({ ...ok, valor: '' }, HOJE, coms)).toMatch(/valor/i);
  });
  it('mês da folha de caixa em MM/AAAA', () => {
    expect(validarDeposito({ ...ok, caixa: '' }, HOJE, coms)).toMatch(/folha de caixa/i);
    expect(validarDeposito({ ...ok, caixa: 'Nov 26' }, HOJE, coms)).toMatch(/folha de caixa/i);
  });
});

describe('registo de depósitos: meses da folha de caixa', () => {
  it('do mês seguinte para trás até janeiro do ano anterior', () => {
    const o = opcoesCaixa(HOJE);
    expect(o[0]).toBe('01/2027');
    expect(o[1]).toBe('12/2026');
    expect(o).toContain('01/2025');
    expect(o).not.toContain('12/2024');
  });
});

describe('registo de depósitos: registos gravados', () => {
  const eu = { email: 'ana@exemplo.pt', nome: 'Ana Silva' };
  it('lote do mês do talão, sem dados pessoais no privado', async () => {
    const r = await registosDeposito(ok, eu, 'portal-dep-x1', '2026-12-21T10:00:00.000Z');
    expect(r.loteId).toBe('depositos_2026_11_moita');
    expect(r.periodo).toBe('2026-11');
    expect(r.priv).toMatchObject({ id: 'portal-dep-x1', data: '2026-11-30', valor: 125.5, categoria: 'Coletas em dinheiro' });
    expect(r.priv.extra).toEqual({ conta: 'CGD', caixa: '11/2026', registadoEm: '2026-12-21T10:00:00.000Z' });
    expect(r.priv).not.toHaveProperty('pessoa');
    expect(r.priv).not.toHaveProperty('email');
    expect(r.priv.pessoaRef).toBeTruthy();
    expect(r.conf).toMatchObject({ pessoa: 'Ana Silva', email: 'ana@exemplo.pt', pessoaRef: r.priv.pessoaRef });
    expect(r.conf).not.toHaveProperty('descricao');
  });
  it('descrição nos dois níveis, quando preenchida; o confidencial reconstrói-se a partir do privado', async () => {
    const r = await registosDeposito({ ...ok, descricao: '  Culto de domingo ' }, eu, 'portal-dep-x2', 'agora');
    expect(r.conf.descricao).toBe('Culto de domingo');
    expect(r.priv.descricao).toBe('Culto de domingo');
    expect(confDe(r.priv, eu)).toEqual(r.conf);
  });
  it('ids do portal e volta ao formulário para corrigir', async () => {
    const r = await registosDeposito(ok, eu, 'portal-dep-x3', 'agora');
    expect(eDepositoDoPortal(r.priv)).toBe(true);
    expect(eDepositoDoPortal({ id: '5937' })).toBe(false);
    expect(entradaDeRegisto(r.conf, 'moita')).toEqual({ ...ok, valor: '125,50' });
  });
});

describe('aviso: depósito por registar depois de domingo', async () => {
  const { ultimoDomingo, domingoPorRegistar } = await import('../../src/lib/depositos');
  const dep = (data: string) => ({ id: 'portal-dep-1', data, valor: 10, categoria: 'Coletas em dinheiro' });
  it('último domingo (o próprio dia, se for domingo)', () => {
    expect(ultimoDomingo('2026-12-21')).toBe('2026-12-20'); // segunda
    expect(ultimoDomingo('2026-12-20')).toBe('2026-12-20'); // domingo
    expect(ultimoDomingo('2026-12-26')).toBe('2026-12-20'); // sábado
    expect(ultimoDomingo('2027-01-01')).toBe('2026-12-27'); // muda de ano
  });
  it('de segunda a quarta, sem depósito desde domingo: devolve o domingo', () => {
    expect(domingoPorRegistar('2026-12-21', [])).toBe('2026-12-20');
    expect(domingoPorRegistar('2026-12-23', [dep('2026-12-13')])).toBe('2026-12-20');
  });
  it('não avisa de quinta a domingo', () => {
    expect(domingoPorRegistar('2026-12-24', [])).toBeNull();
    expect(domingoPorRegistar('2026-12-20', [])).toBeNull();
  });
  it('não avisa se já registou um depósito com data desde domingo, ou se disse "não há depósito"', () => {
    expect(domingoPorRegistar('2026-12-21', [dep('2026-12-21')])).toBeNull();
    expect(domingoPorRegistar('2026-12-21', [dep('2026-12-20')])).toBeNull();
    expect(domingoPorRegistar('2026-12-21', [], '2026-12-20')).toBeNull();
    expect(domingoPorRegistar('2026-12-21', [], '2026-12-13')).toBe('2026-12-20');
  });
});
