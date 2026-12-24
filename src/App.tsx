import { ClaimDialogProvider } from './components/ui/ClaimDialog';
import { SeoManager } from './components/layout/SeoManager';
import { Layout } from './components/layout/Layout';
import { HomePage } from './pages/HomePage';
import { RewardsPage } from './pages/RewardsPage';
import { CategoryPage } from './pages/CategoryPage';
import { ItemPage } from './pages/ItemPage';
import { ServersPage } from './pages/ServersPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { Route, Routes } from 'react-router-dom';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="rewards" element={<RewardsPage />} />
        <Route path="category/:category" element={<CategoryPage />} />
        <Route path="item/:slug" element={<ItemPage />} />
        <Route path="servers" element={<ServersPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Shared application tree for both the client (BrowserRouter) and prerender (StaticRouter). */
export function App() {
  return (
    <ClaimDialogProvider>
      <SeoManager />
      <AppRoutes />
    </ClaimDialogProvider>
  );
}
