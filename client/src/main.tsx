import '@fontsource/barlow/400';
import '@fontsource/barlow/600';
import '@fontsource/big-shoulders-display/800';
import '@fontsource/noto-sans/400';
import '@fontsource/noto-sans/600';
import '@fontsource/noto-sans/800';
import 'flag-icons/css/flag-icons.min.css';
import './styles/tokens.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { App } from './app/App.tsx';
import { createQueryClient } from './app/queryClient.ts';

const AdminApp = lazy(() => import('./features/admin/AdminApp.tsx'));

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <BrowserRouter>
        <Suspense>
          <Routes>
            <Route path="/admin/*" element={<AdminApp />} />
            <Route path="*" element={<App />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
