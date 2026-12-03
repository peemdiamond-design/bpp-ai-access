import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { RequestPage } from './pages/Request';
import { StatusPage } from './pages/Status';
import { GuidePage } from './pages/Guide';
import { AdminPage } from './pages/Admin';
import { TransparencyPage } from './pages/Transparency';
import './styles.css';

function NotFound() {
  return (
    <div className="wrap section narrow center">
      <h1>ไม่พบหน้าที่ต้องการ</h1>
      <p><Link to="/">กลับหน้าหลัก</Link></p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="request" element={<RequestPage />} />
            <Route path="status" element={<StatusPage />} />
            <Route path="guide" element={<GuidePage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="transparency" element={<TransparencyPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
