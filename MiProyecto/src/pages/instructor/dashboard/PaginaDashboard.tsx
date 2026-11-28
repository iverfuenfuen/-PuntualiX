import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CalendarCheck, Check, FileText, FolderOpen, House, PieChart, ShieldAlert, TriangleAlert, UsersRound, X } from 'lucide-react'
import { useSesion } from '@/app/sesionContexto'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge, Card, DataTable, EmptyState, EstadoError, KpiCard, PanelAlertas, ProgressBar, Spinner, type AlertaPanel, type Columna } from '@/components/ui'
import { resumenEvento, tituloEvento } from '@/features/bitacora/presentacion'
import { cargaSesiones, distribucion, evolucionSemanal, mesAnterior, mesDeClave, mesesDisponibles, periodoAcademico, rangoMes, type Mes } from '@/features/dashboard/presentacion'
import { DonaDesempeno, EnlacePanel, ItemEstadistica, SelectorMes } from '@/features/dashboard/PiezasDashboard'
import { obtenerDatosPeriodo, obtenerResumenInstructor, type DatosPeriodo, type ResumenInstructor } from '@/features/dashboard/servicioDashboard'
import { ETIQUETA_RIESGO, fichaEnRiesgo, hoyISO } from '@/features/fichas/presentacion'
import type { FichaResumen } from '@/features/fichas/servicioFichas'
import { META_CUMPLIMIENTO } from '@/features/instructores/presentacion'
import { useCarga } from '@/lib/useCarga'
import { porcentaje, tiempoRelativo } from '@/lib/utilidades'
import { NIVEL_POR_PRIORIDAD } from '@/types/dominio'

const GraficaRiesgoFichas = lazy(async () => ({ default: (await import('@/features/dashboard/GraficasDashboard')).GraficaRiesgoFichas }))
const GraficaTendenciaSemanal = lazy(async () => ({ default: (await import('@/features/dashboard/GraficasDashboard')).GraficaTendenciaSemanal }))

const MESES = mesesDisponibles()

/**
 * Dashboard del instructor. Copia del dashboard del administrador con los cambios del rol, en el orden de
 * VersionAntigua/HTML/Instructor/dashboard.html:
 *  1. Saludo con selector de mes y 5 indicadores (fichas asignadas, aprendices, asistencia promedio, riesgo moderado y
 *     riesgo crítico de sus aprendices).
 *  2. Desempeño de las fichas · Alertas recientes (aprendices y justificaciones pendientes) · Riesgo de deserción por ficha.
 *  3. Fichas asignadas activas · Actividad reciente.
 *  4. Estadísticas generales del mes con la tendencia de asistencia.
 * RLS limita todos los datos a las fichas del instructor.
 */
export function PaginaDashboard() {
  const { usuario } = useSesion()
  const [parametros, setParametros] = useSearchParams()
  const mes = mesDeClave(MESES.some((m) => m.clave === parametros.get('mes')) ? parametros.get('mes')! : MESES[0].clave)

  const actual = useCarga(obtenerResumenInstructor, [])
  const periodo = useCarga(() => obtenerDatosPeriodo(rangoMes(mesAnterior(mes.clave).clave).desde, rangoMes(mes.clave).hasta), [mes.clave])
  const error = actual.error ?? periodo.error

  return (
    <>
      <PageHeader
        titulo={`¡Hola, ${usuario?.nombres ?? ''}!`}
        icono={House}
        insignia={`${periodoAcademico(mes.clave)}${mes.clave === MESES[0].clave ? ' activo' : ''}`}
        descripcion="Esta es tu información general de actividad académica."
        acciones={<SelectorMes mes={mes} onCambiar={(clave) => setParametros(clave === MESES[0].clave ? {} : { mes: clave }, { replace: true })} />}
      />
      {error ? (
        <Card>
          <EstadoError
            mensaje={error}
            onReintentar={() => {
              actual.recargar()
              periodo.recargar()
            }}
          />
        </Card>
      ) : !actual.datos || !periodo.datos ? (
        <Card>
          <Spinner texto="Cargando el resumen…" />
        </Card>
      ) : (
        <Contenido actual={actual.datos} periodo={periodo.datos} mes={mes} />
      )}
    </>
  )
}

function Contenido({ actual, periodo, mes }: { actual: ResumenInstructor; periodo: DatosPeriodo; mes: Mes }) {
  const [hoy] = useState(hoyISO)
  const activas = actual.fichas.filter((f) => f.estado === 'activa')
  const calculo = useMemo(
    () => ({
      cumplimiento: cargaSesiones(periodo.sesiones, mes.clave, hoy),
      dist: distribucion(periodo.asistencias, mes.clave),
      semanas: evolucionSemanal(periodo.asistencias, mes.clave, hoy),
    }),
    [periodo, mes.clave, hoy],
  )

  const conRegistros = activas.filter((f) => f.porcentajeAsistencia != null)
  const asistenciaPromedio = conRegistros.length ? conRegistros.reduce((t, f) => t + (f.porcentajeAsistencia ?? 0), 0) / conRegistros.length : null
  const aprendices = activas.reduce((t, f) => t + f.aprendicesActivos, 0)
  const moderados = actual.alertasAprendiz.filter((a) => a.prioridad === 'media').length
  const criticos = actual.alertasAprendiz.filter((a) => a.prioridad === 'alta').length

  // VersionAntigua "Alertas recientes": riesgo de aprendices y justificaciones pendientes de revisión
  const recientes: AlertaPanel[] = [
    ...actual.alertasAprendiz
      .filter((a) => a.prioridad !== 'baja')
      .sort((x, y) => y.creadaEn.localeCompare(x.creadaEn))
      .slice(0, actual.justificacionesPendientes ? 2 : 3)
      .map((a) => ({
        id: `a${a.id}`,
        nivel: NIVEL_POR_PRIORIDAD[a.prioridad],
        titulo: a.prioridad === 'alta' ? 'Riesgo crítico alcanzado' : 'Cerca del límite establecido',
        descripcion: `${a.prioridad === 'alta' ? 'El aprendiz supera el límite de inasistencia' : 'El aprendiz se acerca al límite establecido'}: ${a.aprendiz.nombres} ${a.aprendiz.apellidos} · Ficha ${a.ficha.numero} (${porcentaje(a.porcentajeInasistencia)}).`,
        fecha: a.creadaEn,
      })),
    ...(actual.justificacionesPendientes
      ? [
          {
            id: 'justificaciones',
            nivel: 'advertencia' as const,
            titulo: 'Justificación pendiente',
            descripcion: `Requiere revisión de ${actual.justificacionesPendientes === 1 ? 'una justificación enviada' : `${actual.justificacionesPendientes} justificaciones enviadas`}.`,
          },
        ]
      : []),
  ]

  const riesgo = activas
    .filter(fichaEnRiesgo)
    .sort((a, b) => (b.porcentajeInasistencia ?? 0) - (a.porcentajeInasistencia ?? 0))
    .slice(0, 8)
    .map((f) => ({ ficha: f.numero, inasistencia: f.porcentajeInasistencia ?? 0, riesgo: f.nivelRiesgo as 'media' | 'alta' }))

  const columnas: Columna<FichaResumen>[] = [
    {
      clave: 'ficha',
      encabezado: 'Ficha',
      celda: (f) => (
        <Link to={`/instructor/fichas/${f.id}`} className="font-semibold text-primario hover:underline">
          {f.numero}
        </Link>
      ),
    },
    { clave: 'programa', encabezado: 'Programa', ocultarEnMovil: true, celda: (f) => <span className="line-clamp-2 max-w-xs">{f.programa}</span> },
    { clave: 'aprendices', encabezado: 'Aprendices', alineacion: 'centro', celda: (f) => f.aprendicesActivos },
    {
      clave: 'asistencia',
      encabezado: 'Asistencia promedio',
      celda: (f) =>
        f.porcentajeAsistencia == null ? (
          <span className="text-xs text-texto-secundario">Sin registros</span>
        ) : (
          <ProgressBar className="min-w-32" valor={f.porcentajeAsistencia} etiqueta={`Asistencia promedio de la ficha ${f.numero}`} />
        ),
    },
    {
      clave: 'riesgo',
      encabezado: 'Tipo de riesgo',
      celda: (f) =>
        f.nivelRiesgo ? (
          <Badge tono={ETIQUETA_RIESGO[f.nivelRiesgo].tono} conBorde>
            {ETIQUETA_RIESGO[f.nivelRiesgo].texto}
          </Badge>
        ) : (
          <Badge tono={f.totalRegistros ? 'exito' : 'neutro'} conBorde>
            {f.totalRegistros ? 'Bajo' : 'Sin registros'}
          </Badge>
        ),
    },
  ]

  const inasistenciasMes = calculo.dist.justificadas + calculo.dist.sinJustificar

  return (
    <>
      {/* Fila 1 — Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <KpiCard titulo="Fichas asignadas" valor={activas.length} icono={FolderOpen} tono="informacion" ruta="/instructor/fichas" pie="Fichas asignadas activas" />
        <KpiCard titulo="Aprendices" valor={aprendices} icono={UsersRound} tono="primario" ruta="/instructor/fichas" pie="Aprendices en fichas" />
        <KpiCard titulo="Asistencia promedio" valor={porcentaje(asistenciaPromedio)} icono={PieChart} tono="exito" ruta="/instructor/asistencia" pie="Promedio general" />
        <KpiCard titulo="Riesgo moderado" valor={moderados} icono={TriangleAlert} tono="advertencia" ruta="/instructor/alertas" pie="Nivel actual" />
        <KpiCard titulo="Riesgo crítico" valor={criticos} icono={ShieldAlert} tono="critico" destacada={criticos > 0} ruta="/instructor/alertas" pie="Nivel actual" />
      </div>

      {/* Fila 2 — Desempeño de las fichas / Alertas recientes / Riesgo de deserción por ficha */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="flex flex-col p-5">
          <h2 className="mb-4 text-base font-semibold sm:text-lg">Desempeño de las fichas</h2>
          <DonaDesempeno totales={actual.totales} />
          <EnlacePanel ruta="/instructor/asistencia">Ver asistencia</EnlacePanel>
        </Card>
        <PanelAlertas titulo="Alertas recientes" alertas={recientes} rutaVerTodas="/instructor/alertas" />
        <Card className="flex flex-col p-5">
          <h2 className="mb-4 text-base font-semibold sm:text-lg">Riesgo de deserción por ficha</h2>
          {riesgo.length === 0 ? (
            <EmptyState titulo="Sin fichas en riesgo" descripcion="Ninguna de sus fichas activas alcanza el riesgo moderado o alto." compacto />
          ) : (
            <>
              <Suspense fallback={<Spinner />}>
                <GraficaRiesgoFichas datos={riesgo} />
              </Suspense>
              <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-texto-apoyo">
                <li className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-advertencia" aria-hidden /> {ETIQUETA_RIESGO.media.texto}
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-alerta-critica" aria-hidden /> {ETIQUETA_RIESGO.alta.texto}
                </li>
              </ul>
            </>
          )}
          <EnlacePanel ruta="/instructor/fichas">Ver fichas</EnlacePanel>
        </Card>
      </div>

      {/* Fila 3 — Fichas asignadas activas / Actividad reciente */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="flex flex-col">
          <h2 className="px-5 pt-5 pb-4 text-base font-semibold sm:px-6 sm:text-lg">Fichas asignadas activas</h2>
          <DataTable titulo="Fichas asignadas activas" columnas={columnas} filas={activas.slice(0, 7)} claveFila={(f) => f.id} mensajeVacio="No tiene fichas activas asignadas." />
          <div className="px-5 pb-5 sm:px-6">
            <EnlacePanel ruta="/instructor/fichas">Ver todas las fichas</EnlacePanel>
          </div>
        </Card>
        <Card className="flex flex-col p-5">
          <h2 className="mb-4 text-base font-semibold sm:text-lg">Actividad reciente</h2>
          {actual.actividad.length === 0 ? (
            <EmptyState titulo="Sin actividad" descripcion="Aún no hay actividad registrada a su nombre." compacto />
          ) : (
            <ol className="space-y-4">
              {actual.actividad.map((e) => (
                <li key={e.id} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primario/10 text-primario" aria-hidden>
                    <FileText className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-texto-principal">{tituloEvento(e)}</p>
                    <p className="truncate text-sm text-texto-apoyo">{resumenEvento(e)}</p>
                  </div>
                  <time dateTime={e.fecha} className="shrink-0 text-xs text-texto-secundario">
                    {tiempoRelativo(e.fecha)}
                  </time>
                </li>
              ))}
            </ol>
          )}
          <EnlacePanel ruta="/instructor/bitacora">Ver historial completo</EnlacePanel>
        </Card>
      </div>

      {/* Fila 4 — Estadísticas generales del mes */}
      <Card className="p-5">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold sm:text-lg">Estadísticas generales</h2>
          <span className="rounded-lg bg-fondo-seccion-alterna px-3 py-1 text-sm font-semibold text-texto-apoyo">{mes.etiqueta}</span>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <ul className="space-y-2 text-sm">
            <ItemEstadistica icono={<CalendarCheck className="size-4" />} tono="text-primario bg-primario/10" etiqueta="Sesiones programadas" valor={calculo.cumplimiento.planificadas} />
            <ItemEstadistica icono={<Check className="size-4" />} tono="text-confirmacion bg-confirmacion/10" etiqueta="Asistencias" valor={calculo.dist.presentes} />
            <ItemEstadistica icono={<X className="size-4" />} tono="text-alerta-critica bg-alerta-critica/10" etiqueta="Inasistencias" valor={inasistenciasMes} />
            <ItemEstadistica icono={<Check className="size-4" />} tono="text-texto-principal bg-advertencia/20" etiqueta="Justificadas" valor={calculo.dist.justificadas} />
            <ItemEstadistica icono={<X className="size-4" />} tono="text-alerta-critica bg-alerta-critica/10" etiqueta="Sin justificar" valor={calculo.dist.sinJustificar} />
          </ul>
          <div>
            <h3 className="text-sm font-semibold text-texto-principal">Tendencia de asistencia</h3>
            {calculo.semanas.every((s) => s.registros === 0) ? (
              <EmptyState titulo="Sin registros" descripcion={`No hay asistencias registradas en ${mes.corto}.`} compacto />
            ) : (
              <>
                <Suspense fallback={<Spinner />}>
                  <GraficaTendenciaSemanal datos={calculo.semanas} meta={META_CUMPLIMIENTO} />
                </Suspense>
                <p className="mt-2 flex items-center gap-2 text-xs text-texto-secundario">
                  <span className="h-0 w-4 border-t-2 border-dashed border-texto-secundario" aria-hidden /> Meta SENA: {META_CUMPLIMIENTO} %
                </p>
              </>
            )}
          </div>
        </div>
        <EnlacePanel ruta="/instructor/reportes">Ver estadísticas completas</EnlacePanel>
      </Card>
    </>
  )
}
