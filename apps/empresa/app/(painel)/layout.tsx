import { CompanyGate } from '@/components/gate';
import { Sidebar } from '@/components/sidebar';
import { CompanyProvider } from '@/lib/company';

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <CompanyProvider>
      <div className="flex min-h-screen flex-col lg:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-7">
          <CompanyGate>{children}</CompanyGate>
        </main>
      </div>
    </CompanyProvider>
  );
}
