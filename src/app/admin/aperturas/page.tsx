import CalendarioAperturasAdmin from '../components/CalendarioAperturasAdmin';
import { notFound } from 'next/navigation';

export default function AperturasPage() {
  if (process.env.NEXT_PUBLIC_APP_ENV?.trim().toLowerCase() !== 'test') notFound();
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-serif text-3xl font-bold text-primary-dark">Aperturas</h1>
      <CalendarioAperturasAdmin />
    </main>
  );
}
