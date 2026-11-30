'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from '@motofreela/auth';
import { getSupabase } from '@/lib/supabase';

export function Providers({ children }: { children: ReactNode }) {
  return <AuthProvider client={getSupabase()}>{children}</AuthProvider>;
}
