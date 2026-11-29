import type { Metadata } from 'next';
import { Suspense } from 'react';
import NavegacionAdmin from '@/components/admin/NavegacionAdmin';

export const metadata: Metadata = {
  title: 'Administración',
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><Suspense fallback={null}><NavegacionAdmin /></Suspense>{children}</>;
}
