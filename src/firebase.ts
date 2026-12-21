import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import { configAppCheck } from './lib/appCheck';

// Configuração pública da app Web "Portal CAF" (projeto cclx-caf-portal).
// Estes valores não são segredos: a segurança está nas regras do Firestore.
const firebaseConfig = {
  apiKey: 'AIzaSyBe00tbhzMJrl9PNViPYGpl88yhPP7F03M',
  authDomain: 'cclx-caf-portal.firebaseapp.com',
  projectId: 'cclx-caf-portal',
  storageBucket: 'cclx-caf-portal.firebasestorage.app',
  messagingSenderId: '816196009574',
  appId: '1:816196009574:web:68e11f0a085f135179f7a7',
};

export const app = initializeApp(firebaseConfig);

// App Check antes de qualquer outro serviço (ver src/lib/appCheck.ts). Sem chave configurada, fica desligado.
const appCheck = configAppCheck(import.meta.env);
if (appCheck) {
  // Em desenvolvimento (localhost) o Firebase mostra na consola um token de depuração para registar no App Check.
  if (appCheck.debug) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheck.siteKey), isTokenAutoRefreshEnabled: true });
}
export const auth = getAuth(app);
// Emails do Firebase (link de acesso) em português de Portugal.
auth.languageCode = 'pt-PT';
// ignoreUndefinedProperties: campos opcionais por preencher não bloqueiam a gravação.
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
