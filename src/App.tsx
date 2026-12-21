import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, type Acao } from './auth/AuthProvider';
import { FiltrosProvider } from './components/ui';
import { SaidaSemGravarProvider } from './components/SaidaSemGravar';
import Layout, { primeiraRota } from './components/Layout';
import { soDepositos, soPresencas, type Modulo } from './lib/modulos';
import Login from './pages/Login';
import Publico from './pages/Publico';
import Painel from './pages/Painel';
import Fonte from './pages/Fonte';
import EntradasConjunto from './pages/EntradasConjunto';
import Assistencia from './pages/Assistencia';
import DemonstracaoResultados from './pages/DemonstracaoResultados';
import RegistoEvento from './pages/RegistoEvento';
import RegistarPresencas from './pages/RegistarPresencas';
import RegistosEmFalta from './pages/RegistosEmFalta';
import Comparacao from './pages/Comparacao';
import Relatorio from './pages/Relatorio';
import Bancos from './pages/Bancos';
import Reconciliacao from './pages/Reconciliacao';
import CustosFixos from './pages/CustosFixos';
import Orcamento from './pages/Orcamento';
import Fecho from './pages/Fecho';
import Exportacao from './pages/Exportacao';
import Configuracao from './pages/Configuracao';
import Utilizadores from './pages/Utilizadores';
import Auditoria from './pages/Auditoria';
import Pedidos from './pages/Pedidos';
import Pesos from './pages/Pesos';
import Calculadora from './pages/Calculadora';
import Pessoas from './pages/Pessoas';
import { lazy, Suspense, type ReactElement } from 'react';

/** App Presenças. (v2), carregada só quando se abre #/presencas. */
const PresencasApp = lazy(() => import('./presencas/PresencasApp'));
/** App Depósitos. (registo de depósitos no telemóvel, substitui o Jotform), carregada só quando se abre #/registar-deposito. */
const DepositosApp = lazy(() => import('./depositos/DepositosApp'));

function Protegido() {
  const { carregando, acesso } = useAuth();
  if (carregando) return <div className="login"><p className="muted">A carregar…</p></div>;
  if (!acesso) return <Login />;
  // Quem só tem o módulo Registos usa só a app Presenças (#/presencas).
  if (soPresencas(acesso)) return <Navigate to="/presencas" replace />;
  // Quem só tem o módulo Depósitos usa só a app Registar depósito.
  if (soDepositos(acesso)) return <Navigate to="/registar-deposito" replace />;
  return <FiltrosProvider><Layout /></FiltrosProvider>;
}

function Se({ acao, m, ms, nivel, children }: { acao?: Acao; m?: Modulo; ms?: Modulo[]; nivel?: 'privado' | 'confidencial'; children: ReactElement }) {
  const { pode, mod, temNivel } = useAuth();
  if ((acao && !pode(acao)) || (m && !mod(m)) || (ms && !ms.some((x) => mod(x))) || (nivel && !temNivel(nivel))) return <div className="aviso">Sem permissão para esta área.</div>;
  return children;
}

/** Início: o Painel, ou a primeira página do menu para quem não tem o módulo Painel. */
function Inicio() {
  const { pode, mod, temNivel } = useAuth();
  if (mod('painel')) return <Painel />;
  const rota = primeiraRota({ pode, mod, temNivel });
  return rota && rota !== '/' ? <Navigate to={rota} replace /> : <div className="aviso">Ainda não tem acesso a nenhum módulo do portal. Fale com o CAF.</div>;
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
      <SaidaSemGravarProvider>
        <Routes>
          <Route path="/publico" element={<Publico />} />
          {/* A versão anterior (#/registar) foi retirada (02/12/2026): os links antigos abrem a app Presenças. */}
          <Route path="/registar/*" element={<Navigate to="/presencas" replace />} />
          <Route path="/presencas/*" element={<Suspense fallback={<div className="login"><p className="muted">A carregar…</p></div>}><PresencasApp /></Suspense>} />
          <Route path="/registar-deposito/*" element={<Suspense fallback={<div className="login"><p className="muted">A carregar…</p></div>}><DepositosApp /></Suspense>} />
          <Route element={<Protegido />}>
            <Route index element={<Inicio />} />
            <Route path="entradas" element={<Se m="dados" nivel="privado"><Fonte key="c" origem="contribuir" /></Se>} />
            <Route path="depositos" element={<Se ms={['dados', 'depositos']} nivel="privado"><Fonte key="d" origem="depositos" /></Se>} />
            <Route path="reembolsos" element={<Se m="dados" nivel="privado"><Fonte key="r" origem="despesas" /></Se>} />
            <Route path="registos/presencas" element={<Se m="registos" nivel="privado"><Assistencia /></Se>} />
            <Route path="registos/presencas/novo" element={<Se acao="registar"><RegistarPresencas /></Se>} />
            <Route path="registos/presencas/em-falta" element={<Se acao="registar"><RegistosEmFalta /></Se>} />
            <Route path="registos/batismos" element={<Se m="registos" nivel="privado"><RegistoEvento key="b" registo="batismos" /></Se>} />
            <Route path="registos/conversoes" element={<Se m="registos" nivel="privado"><RegistoEvento key="c2" registo="conversoes" /></Se>} />
            <Route path="entradas-conjunto" element={<Se m="dados" nivel="privado"><EntradasConjunto /></Se>} />
            <Route path="assistencia" element={<Navigate to="/registos/presencas" replace />} />
            <Route path="analise/resultados" element={<Se m="analise" nivel="privado"><DemonstracaoResultados /></Se>} />
            <Route path="analise/comparacao" element={<Se m="analise" nivel="privado"><Comparacao /></Se>} />
            <Route path="analise/relatorio" element={<Se m="analise" nivel="privado"><Relatorio /></Se>} />
            <Route path="bancos" element={<Se m="tesouraria" nivel="privado"><Bancos /></Se>} />
            <Route path="reconciliacao" element={<Se m="tesouraria" nivel="privado"><Reconciliacao /></Se>} />
            <Route path="custos-fixos" element={<Se m="tesouraria" nivel="privado"><CustosFixos /></Se>} />
            <Route path="orcamento" element={<Se m="tesouraria" nivel="privado"><Orcamento /></Se>} />
            <Route path="fecho" element={<Se acao="publicar"><Fecho /></Se>} />
            <Route path="exportacao" element={<Se acao="exportar"><Exportacao /></Se>} />
            <Route path="ferramentas/calculadora" element={<Se m="ferramentas" nivel="privado"><Calculadora /></Se>} />
            <Route path="configuracao" element={<Se acao="configurar"><Configuracao /></Se>} />
            <Route path="utilizadores" element={<Se acao="utilizadores"><Utilizadores /></Se>} />
            <Route path="auditoria" element={<Se acao="auditoria"><Auditoria /></Se>} />
            <Route path="pedidos" element={<Se acao="configurar"><Pedidos /></Se>} />
            <Route path="pesos" element={<Se acao="configurar"><Pesos /></Se>} />
            <Route path="pessoas" element={<Se acao="configurar"><Pessoas /></Se>} />
            <Route path="integracoes/jotform" element={<Navigate to="/configuracao" state={{ aba: 'jotform' }} replace />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Route>
        </Routes>
      </SaidaSemGravarProvider>
      </HashRouter>
    </AuthProvider>
  );
}
