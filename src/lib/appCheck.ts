/**
 * Firebase App Check (21/12/2026): a base de dados só aceita pedidos feitos pelo próprio Portal CAF, o que bloqueia
 * scripts e ferramentas fora do site. Usa o reCAPTCHA Enterprise (invisível para quem usa o portal).
 * A chave do site é pública (vai no código do browser); vem da variável VITE_APPCHECK_SITE_KEY, definida no
 * GitHub (Settings › Secrets and variables › Actions › Variables › APPCHECK_SITE_KEY). Sem chave, o App Check
 * fica desligado e o portal funciona como antes. Em desenvolvimento usa o token de depuração do Firebase.
 */
export interface ConfigAppCheck { siteKey: string; debug: boolean }

export function configAppCheck(env: { VITE_APPCHECK_SITE_KEY?: string; DEV?: boolean }): ConfigAppCheck | null {
  const siteKey = (env.VITE_APPCHECK_SITE_KEY ?? '').trim();
  if (!siteKey) return null;
  return { siteKey, debug: !!env.DEV };
}
