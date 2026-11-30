import { Outlet, ScrollRestoration } from 'react-router-dom';
import { Header, StudentBottomNav } from '@/components/Header';
import { Footer } from '@/components/Footer';

export function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col overflow-x-clip w-full">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <StudentBottomNav />
      <ScrollRestoration />
    </div>
  );
}
