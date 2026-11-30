import { AdminGate } from '@/components/admin-gate';
import { Sidebar } from '@/components/sidebar';

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1 px-8 py-7">
        <AdminGate>{children}</AdminGate>
      </main>
    </div>
  );
}
