import { RestaurantGate } from '@/components/gate';
import { PanelInbox } from '@/components/inbox';
import { Sidebar } from '@/components/sidebar';
import { RestaurantProvider } from '@/lib/restaurant';

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <RestaurantProvider>
      <PanelInbox>
        <div className="flex min-h-screen flex-col lg:flex-row">
          <Sidebar />
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-7">
            <RestaurantGate>{children}</RestaurantGate>
          </main>
        </div>
      </PanelInbox>
    </RestaurantProvider>
  );
}
