import type { FiltroRegistros } from '@/lib/fase9/lecturaOperativa';

export default function FiltroRegistrosAdmin({ filtro, cambiar }: {
  filtro: FiltroRegistros;
  cambiar: (filtro: FiltroRegistros) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      Mostrar familias
      <select value={filtro} onChange={(evento) => cambiar(evento.target.value as FiltroRegistros)}
        className="mt-1 block max-w-full rounded-md border border-gray-300 bg-white px-3 py-2">
        <option value="comerciales">Comerciales</option>
        <option value="pruebas">Registros de prueba</option>
        <option value="todos">Todas</option>
      </select>
    </label>
  );
}
