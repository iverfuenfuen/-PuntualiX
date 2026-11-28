import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { EmptyState } from '@/components/ui'
import { cn, porcentaje } from '@/lib/utilidades'
import { mesesDisponibles, type Mes } from './presentacion'

/**
 * Piezas compartidas por los dashboards del administrador y del instructor (VersionAntigua: dashboard.html de cada
 * rol): selector de mes, dona "Desempeño de las fichas", ítems de "Estadísticas generales" y enlaces de las tarjetas.
 */

const MESES = mesesDisponibles()

/** Totales de asistencia por estado ("Desempeño de las fichas") */
export type TotalesAsistencia = Record<'presente' | 'justificada' | 'ausente', number>

/** Selector de mes (VersionAntigua "Agosto 2026 ▾"; Prototipo: botón con calendario sobre el banner verde) */
export function SelectorMes({ mes, onCambiar }: { mes: Mes; onCambiar: (clave: string) => void }) {
  return (
    <label className="relative flex items-center">
      <span className="sr-only">Mes del resumen</span>
      <CalendarDays className="pointer-events-none absolute left-3 size-4 text-white" aria-hidden />
      <select
        value={mes.clave}
        onChange={(e) => onCambiar(e.target.value)}
        className="h-10 appearance-none rounded-lg border border-white/20 bg-white/10 pr-9 pl-9 font-titulos text-sm font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {MESES.map((m) => (
          <option key={m.clave} value={m.clave} className="text-texto-principal">
            {m.etiqueta}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-white" aria-hidden />
    </label>
  )
}

export function EnlacePanel({ ruta, children }: { ruta: string; children: ReactNode }) {
  return (
    <Link to={ruta} className="mt-auto block pt-4 text-center text-sm font-semibold text-primario hover:underline">
      {children}
    </Link>
  )
}

export function ItemEstadistica({ icono, tono, etiqueta, valor }: { icono: ReactNode; tono: string; etiqueta: string; valor: number }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border border-borde px-3 py-2.5">
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', tono)} aria-hidden>
        {icono}
      </span>
      <span className="flex-1 text-texto-apoyo">{etiqueta}</span>
      <span className="font-titulos text-base font-bold text-texto-principal">{valor.toLocaleString('es-CO')}</span>
    </li>
  )
}

/** VersionAntigua "Desempeño de las fichas": dona con el promedio general, justificado, inasistencia y total de registros */
export function DonaDesempeno({ totales }: { totales: TotalesAsistencia }) {
  const total = totales.presente + totales.justificada + totales.ausente
  if (total === 0) return <EmptyState titulo="Sin registros" descripcion="Aún no hay asistencias registradas." compacto />
  const pct = (n: number) => (n * 100) / total
  const p1 = pct(totales.presente)
  const p2 = p1 + pct(totales.justificada)
  return (
    <div className="flex flex-1 flex-col items-center gap-4">
      <div
        className="relative size-40 rounded-full"
        style={{ background: `conic-gradient(var(--color-confirmacion) 0% ${p1}%, var(--color-advertencia) ${p1}% ${p2}%, var(--color-alerta-critica) ${p2}% 100%)` }}
        role="img"
        aria-label={`Desempeño de las fichas: cumplimiento ${porcentaje(p1)}, justificado ${porcentaje(pct(totales.justificada))}, inasistencia ${porcentaje(pct(totales.ausente))}`}
      >
        <div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-fondo-tarjeta">
          <span className="font-titulos text-3xl font-bold text-texto-principal">{porcentaje(p1)}</span>
          <span className="text-xs text-texto-secundario">Promedio general</span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-texto-apoyo">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-advertencia" aria-hidden /> Justificado {porcentaje(pct(totales.justificada))}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-alerta-critica" aria-hidden /> Inasistencia {porcentaje(pct(totales.ausente))}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-confirmacion" aria-hidden /> Cumplimiento
        </li>
      </ul>
      <p className="text-sm text-texto-secundario">
        Total registros: <strong className="text-texto-principal">{total.toLocaleString('es-CO')}</strong>
      </p>
    </div>
  )
}
