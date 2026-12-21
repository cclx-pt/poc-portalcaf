import { describe, expect, it } from 'vitest';
import { cabeNoLimite, escala } from '../../src/lib/imagens';

describe('anexos: redução das imagens', () => {
  it('reduz o lado maior a 1600 px, mantendo a proporção', () => {
    expect(escala(4000, 3000)).toEqual({ l: 1600, a: 1200 });
    expect(escala(3000, 4000)).toEqual({ l: 1200, a: 1600 });
    expect(escala(800, 600)).toEqual({ l: 800, a: 600 });
  });
  it('limite total dos anexos', () => {
    expect(cabeNoLimite(['a'.repeat(400_000), 'b'.repeat(400_000)])).toBe(true);
    expect(cabeNoLimite(['a'.repeat(500_000), 'b'.repeat(500_000)])).toBe(false);
  });
});
