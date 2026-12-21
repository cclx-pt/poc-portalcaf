import { describe, expect, it } from 'vitest';
import { configAppCheck } from '../../src/lib/appCheck';

describe('App Check: configuração a partir do ambiente', () => {
  it('sem chave do site, o App Check fica desligado (o site continua a funcionar)', () => {
    expect(configAppCheck({})).toBeNull();
    expect(configAppCheck({ VITE_APPCHECK_SITE_KEY: '  ' })).toBeNull();
  });
  it('com a chave, liga o App Check com renovação automática', () => {
    expect(configAppCheck({ VITE_APPCHECK_SITE_KEY: ' chave-publica ' })).toEqual({ siteKey: 'chave-publica', debug: false });
  });
  it('em desenvolvimento usa o token de depuração', () => {
    expect(configAppCheck({ VITE_APPCHECK_SITE_KEY: 'k', DEV: true })).toEqual({ siteKey: 'k', debug: true });
  });
});
