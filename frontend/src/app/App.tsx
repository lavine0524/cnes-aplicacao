import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ComparacaoPage } from '../pages/ComparacaoPage';
import { DashboardPage } from '../pages/DashboardPage';
import { EstabelecimentosPage } from '../pages/EstabelecimentosPage';
import { RegistrosMensaisPage } from '../pages/RegistrosMensaisPage';

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="estabelecimentos" element={<EstabelecimentosPage />} />
        <Route path="registros-mensais" element={<RegistrosMensaisPage />} />
        <Route path="comparacao" element={<ComparacaoPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
