import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BellRing, CircleAlert, Eye, History, Info, RotateCcw, Search, TriangleAlert } from 'lucide-react'
import { useSesion } from '@/app/sesionContexto'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge, Button, Card, CardHeader, clasesBoton, DataTable, EstadoError, Input, KpiCard, Modal, Pagination, Select, Spinner, Tabs, type Columna, type Pestana } from '@/components/ui'
import { ModalDetalleAlerta } from '@/features/alertas/ModalDetalleAlerta'
import { fechaHora, TONO_PRIORIDAD } from '@/features/alertas/presentacion'
import { listarAlertasAprendiz, listarAlertasFicha, listarUmbrales, marcarNotificacionesLeidas, type AlertaAprendiz, type AlertaFicha } from '@/features/alertas/servicioAlertas'
import { useCarga } from '@/lib/useCarga'
import { cn, porcentaje } from '@/lib/utilidades'
import { ETIQUETA_PRIORIDAD, opcionesDe, type PrioridadAlerta } from '@/types/dominio'

const POR_PAGINA = 10
type Vista = 'aprendices' | 'fichas'
/** Estados de VersionAntigua (alertasLimite.html) según la prioridad de la alerta */
const ESTADO_APRENDIZ: Record<PrioridadAlerta, string> = { alta: 'Crítico', media: 'Moderado', baja: 'Bajo' }
const OPCIONES_ESTADO = (['alta', 'media', 'baja'] as const).map((p) => ({ valor: p, etiqueta: ESTADO_APRENDIZ[p] }))
/** Textos del detalle de VersionAntigua (alertasLimite.html y alertas.html) */
const TEXTO_NIVEL: Record<PrioridadAlerta, string> = {
  alta: 'El aprendiz superó el límite de inasistencias institucional. Se requiere seguimiento académico inmediato.',
  media: 'El aprendiz se encuentra en zona de monitoreo preventivo. Se recomienda seguimiento cercano para evitar que supere el límite establecido.',
  baja: 'El aprendiz se encuentra dentro de los parámetros normales. Se mantiene en monitoreo rutinario.',
}
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * HU12.1 / HU12.3 / HU09.1 / HU09.2 / HU09.3 — Alertas del instructor. Copia de la pantalla de alertas del admin con
 * dos pestañas: "Aprendices en alerta" (VersionAntigua: Instructor/alertas/alertasLimite.html, que estaba huérfana) y
 * "Alertas de ficha" (Instructor/alertas/alertas.html). RLS limita todo a las fichas del instructor.
 */
export function PaginaAlertas() {
  const { refrescarNotificaciones } = useSesion()
  const [parametros, setParametros] = useSearchParams()
  const aprendices = useCarga(listarAlertasAprendiz, [])
  const fichas = useCarga(listarAlertasFicha, [])
  const umbrales = useCarga(listarUmbrales, [])
  const [detalleAprendiz, setDetalleAprendiz] = useState<AlertaAprendiz | null>(null)
  const [detalleFicha, setDetalleFicha] = useState<AlertaFicha | null>(null)

  // Al entrar a las alertas, la campana deja de marcar avisos pendientes
  useEffect(() => {
    void marcarNotificacionesLeidas().then(refrescarNotificaciones)
  }, [refrescarNotificaciones])

  const vista: Vista = parametros.get('vista') === 'fichas' ? 'fichas' : 'aprendices'
  const limite = umbrales.datos?.find((u) => u.prioridad === 'alta')?.porcentaje ?? null
  const listaAprendices = useMemo(() => aprendices.datos ?? [], [aprendices.datos])
  const listaFichas = useMemo(() => fichas.datos ?? [], [fichas.datos])
  const todas = [...listaAprendices, ...listaFichas]
  const porPrioridad = (p: PrioridadAlerta) => todas.filter((a) => a.prioridad === p).length

  const error = aprendices.error ?? fichas.error ?? umbrales.error
  const pestanas: Pestana<Vista>[] = [
    { id: 'aprendices', etiqueta: 'Aprendices en alerta', contador: listaAprendices.length },
    { id: 'fichas', etiqueta: 'Alertas de ficha', contador: listaFichas.length },
  ]

  return (
    <>
      <Breadcrumbs migas={[{ etiqueta: 'Inicio', ruta: '/instructor' }, { etiqueta: 'Alertas' }]} />
      <PageHeader titulo="Alertas" icono={BellRing} descripcion="Aprendices cerca del límite de inasistencias y alertas de sus fichas que requieren seguimiento." />

      {error ? (
        <Card>
          <EstadoError
            mensaje={error}
            onReintentar={() => {
              aprendices.recargar()
              fichas.recargar()
              umbrales.recargar()
            }}
          />
        </Card>
      ) : !aprendices.datos || !fichas.datos || !umbrales.datos ? (
        <Card>
          <Spinner texto="Cargando alertas…" />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard titulo="Alertas activas" valor={todas.length} icono={BellRing} tono="informacion" />
            <KpiCard titulo="Prioridad alta" valor={porPrioridad('alta')} icono={TriangleAlert} tono="critico" destacada={porPrioridad('alta') > 0} />
            <KpiCard titulo="Prioridad media" valor={porPrioridad('media')} icono={CircleAlert} tono="advertencia" />
            <KpiCard titulo="Prioridad baja" valor={porPrioridad('baja')} icono={Info} tono="oliva" />
          </div>

          <Tabs etiqueta="Tipo de alerta" pestanas={pestanas} activa={vista} onCambiar={(v) => setParametros(v === 'aprendices' ? {} : { vista: v }, { replace: true })} className="bg-fondo-tarjeta shadow-sm" />

          {vista === 'aprendices' ? (
            <ListaAprendices alertas={listaAprendices} limite={limite} onDetalle={setDetalleAprendiz} />
          ) : (
            <ListaFichas alertas={listaFichas} onDetalle={setDetalleFicha} />
          )}
        </>
      )}

      {detalleAprendiz && <ModalDetalleAprendiz alerta={detalleAprendiz} limite={limite} onCerrar={() => setDetalleAprendiz(null)} />}
      {detalleFicha && umbrales.datos && <ModalDetalleAlerta alerta={detalleFicha} umbrales={umbrales.datos} onCerrar={() => setDetalleFicha(null)} />}
    </>
  )
}

/** "Aprendices en seguimiento" (alertasLimite.html): Aprendiz · Ficha · Programa · Inasistencia · Límite · Estado */
function ListaAprendices({ alertas, limite, onDetalle }: { alertas: AlertaAprendiz[]; limite: number | null; onDetalle: (a: AlertaAprendiz) => void }) {
  const [filtro, setFiltro] = useState({ ficha: '', estado: '', q: '' })
  const [pagina, setPagina] = useState(1)
  const hayFiltros = Object.values(filtro).some(Boolean)
  const fichas = [...new Map(alertas.map((a) => [a.ficha.id, a.ficha.numero])).entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => ({ valor: String(id), etiqueta: n }))
  const texto = normalizar(filtro.q.trim())
  const filtradas = alertas.filter(
    (a) =>
      (!filtro.ficha || String(a.ficha.id) === filtro.ficha) &&
      (!filtro.estado || a.prioridad === filtro.estado) &&
      (!texto || normalizar(`${a.aprendiz.nombres} ${a.aprendiz.apellidos}`).includes(texto)),
  )
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA))
  const actual = Math.min(pagina, totalPaginas)
  const cambiar = (clave: keyof typeof filtro, valor: string) => (setFiltro((f) => ({ ...f, [clave]: valor })), setPagina(1))

  const columnas: Columna<AlertaAprendiz>[] = [
    { clave: 'aprendiz', encabezado: 'Aprendiz', celda: (a) => <span className="font-semibold text-texto-principal">{`${a.aprendiz.nombres} ${a.aprendiz.apellidos}`}</span> },
    { clave: 'ficha', encabezado: 'Ficha', celda: (a) => a.ficha.numero },
    { clave: 'programa', encabezado: 'Programa', ocultarEnMovil: true, celda: (a) => a.ficha.programa },
    { clave: 'inasistencia', encabezado: 'Inasistencia', alineacion: 'centro', celda: (a) => <span className="font-semibold">{porcentaje(a.porcentajeInasistencia)}</span> },
    { clave: 'limite', encabezado: 'Límite', alineacion: 'centro', ocultarEnMovil: true, celda: () => porcentaje(limite) },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (a) => (
        <Badge tono={TONO_PRIORIDAD[a.prioridad]} conBorde>
          {ESTADO_APRENDIZ[a.prioridad]}
        </Badge>
      ),
    },
    {
      clave: 'acciones',
      encabezado: 'Acciones',
      alineacion: 'centro',
      celda: (a) => (
        <Button variante="fantasma" tamano="sm" onClick={() => onDetalle(a)} aria-label={`Ver detalle de ${a.aprendiz.nombres} ${a.aprendiz.apellidos}`}>
          <Eye className="size-4" aria-hidden />
        </Button>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader titulo="Aprendices en seguimiento" descripcion="Aprendices cuyo porcentaje de inasistencia se acerca al límite configurado" />
      <div className="grid gap-3 border-y border-borde bg-fondo-seccion-alterna/60 px-5 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1fr_1fr_minmax(220px,2fr)_auto]">
        <Select etiqueta="Ficha" etiquetaOculta placeholder="Ficha: todas" opciones={fichas} value={filtro.ficha} onChange={(e) => cambiar('ficha', e.target.value)} />
        <Select etiqueta="Estado" etiquetaOculta placeholder="Estado: todos" opciones={OPCIONES_ESTADO} value={filtro.estado} onChange={(e) => cambiar('estado', e.target.value)} />
        <Input etiqueta="Buscar por nombre" etiquetaOculta type="search" placeholder="Buscar por nombre…" iconoIzquierda={<Search className="size-4" />} value={filtro.q} onChange={(e) => cambiar('q', e.target.value)} />
        <Button
          variante="secundario"
          className={cn(!hayFiltros && 'invisible')}
          icono={<RotateCcw className="size-4" aria-hidden />}
          onClick={() => (setFiltro({ ficha: '', estado: '', q: '' }), setPagina(1))}
          aria-hidden={!hayFiltros}
          tabIndex={hayFiltros ? 0 : -1}
        >
          Limpiar filtros
        </Button>
      </div>
      <DataTable
        titulo="Aprendices en seguimiento"
        columnas={columnas}
        filas={filtradas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA)}
        claveFila={(a) => `${a.aprendiz.id}|${a.ficha.id}`}
        claseFila={(a) => (a.prioridad === 'alta' ? 'bg-alerta-critica/5' : undefined)}
        mensajeVacio={hayFiltros ? 'Ningún aprendiz coincide con los filtros aplicados.' : 'No hay aprendices en alerta: todos están dentro de los umbrales configurados.'}
      />
      {filtradas.length > 0 && (
        <div className="border-t border-borde">
          <Pagination pagina={actual} totalRegistros={filtradas.length} porPagina={POR_PAGINA} onCambiar={setPagina} nombreRegistros="aprendices" />
        </div>
      )}
    </Card>
  )
}

/** "Listado de alertas" (alertas.html): Prioridad · Descripción · Ficha · Instructor líder · Fecha de generación */
function ListaFichas({ alertas, onDetalle }: { alertas: AlertaFicha[]; onDetalle: (a: AlertaFicha) => void }) {
  const [filtro, setFiltro] = useState({ prioridad: '', ficha: '', desde: '', hasta: '', q: '' })
  const [pagina, setPagina] = useState(1)
  const hayFiltros = Object.values(filtro).some(Boolean)
  const fichas = [...new Map(alertas.map((a) => [a.ficha.id, a.ficha.numero])).entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => ({ valor: String(id), etiqueta: n }))
  const filtradas = alertas.filter((a) => {
    const dia = a.creadaEn.slice(0, 10)
    return (
      (!filtro.prioridad || a.prioridad === filtro.prioridad) &&
      (!filtro.ficha || String(a.ficha.id) === filtro.ficha) &&
      (!filtro.desde || dia >= filtro.desde) &&
      (!filtro.hasta || dia <= filtro.hasta) &&
      (!filtro.q.trim() || a.ficha.numero.includes(filtro.q.trim()))
    )
  })
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA))
  const actual = Math.min(pagina, totalPaginas)
  const cambiar = (clave: keyof typeof filtro, valor: string) => (setFiltro((f) => ({ ...f, [clave]: valor })), setPagina(1))

  const columnas: Columna<AlertaFicha>[] = [
    {
      clave: 'prioridad',
      encabezado: 'Prioridad',
      celda: (a) => (
        <Badge tono={TONO_PRIORIDAD[a.prioridad]} conBorde>
          {ETIQUETA_PRIORIDAD[a.prioridad]}
        </Badge>
      ),
    },
    { clave: 'descripcion', encabezado: 'Descripción', celda: (a) => <p className="max-w-md text-texto-apoyo">{a.descripcion}</p> },
    {
      clave: 'ficha',
      encabezado: 'Ficha',
      celda: (a) => (
        <Link to={`/instructor/fichas/${a.ficha.id}`} className="font-semibold text-primario hover:underline">
          {a.ficha.numero}
        </Link>
      ),
    },
    { clave: 'lider', encabezado: 'Instructor líder', ocultarEnMovil: true, celda: (a) => a.ficha.instructorLider ?? <span className="font-semibold text-alerta-critica">Sin instructor líder asignado</span> },
    { clave: 'fecha', encabezado: 'Fecha de generación', ocultarEnMovil: true, celda: (a) => <span className="whitespace-nowrap">{fechaHora(a.creadaEn)}</span> },
    {
      clave: 'acciones',
      encabezado: 'Acciones',
      alineacion: 'centro',
      celda: (a) => (
        <Button variante="fantasma" tamano="sm" onClick={() => onDetalle(a)} aria-label={`Ver detalle de la alerta de la ficha ${a.ficha.numero}`}>
          <Eye className="size-4" aria-hidden />
        </Button>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader titulo="Listado de alertas" descripcion="Alertas de inasistencias por ficha que requieren seguimiento" />
      <div className="grid gap-3 border-y border-borde bg-fondo-seccion-alterna/60 px-5 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 2xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
        <Select etiqueta="Prioridad" placeholder="Todas" opciones={opcionesDe(ETIQUETA_PRIORIDAD)} value={filtro.prioridad} onChange={(e) => cambiar('prioridad', e.target.value)} />
        <Select etiqueta="Ficha" placeholder="Todas" opciones={fichas} value={filtro.ficha} onChange={(e) => cambiar('ficha', e.target.value)} />
        <Input etiqueta="Desde" type="date" max={filtro.hasta || undefined} value={filtro.desde} onChange={(e) => cambiar('desde', e.target.value)} />
        <Input etiqueta="Hasta" type="date" min={filtro.desde || undefined} value={filtro.hasta} onChange={(e) => cambiar('hasta', e.target.value)} />
        <Input etiqueta="Buscar por ficha" type="search" inputMode="numeric" placeholder="Número de ficha" iconoIzquierda={<Search className="size-4" />} value={filtro.q} onChange={(e) => cambiar('q', e.target.value)} />
        <Button
          variante="secundario"
          className={cn('self-end', !hayFiltros && 'invisible')}
          icono={<RotateCcw className="size-4" aria-hidden />}
          onClick={() => (setFiltro({ prioridad: '', ficha: '', desde: '', hasta: '', q: '' }), setPagina(1))}
          aria-hidden={!hayFiltros}
          tabIndex={hayFiltros ? 0 : -1}
        >
          Limpiar filtros
        </Button>
      </div>
      <DataTable
        titulo="Listado de alertas"
        columnas={columnas}
        filas={filtradas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA)}
        claveFila={(a) => a.id}
        claseFila={(a) => (a.prioridad === 'alta' ? 'bg-alerta-critica/5' : undefined)}
        mensajeVacio={hayFiltros ? 'Ninguna alerta coincide con los filtros aplicados.' : 'No hay alertas activas en sus fichas.'}
      />
      {filtradas.length > 0 && (
        <div className="border-t border-borde">
          <Pagination pagina={actual} totalRegistros={filtradas.length} porPagina={POR_PAGINA} onCambiar={setPagina} nombreRegistros="alertas" />
        </div>
      )}
    </Card>
  )
}

/** "Detalle de aprendiz" (alertasLimite.html): programa, inasistencia, límite, estado, sesiones totales e inasistencias */
function ModalDetalleAprendiz({ alerta: a, limite, onCerrar }: { alerta: AlertaAprendiz; limite: number | null; onCerrar: () => void }) {
  const datos: Array<[string, string]> = [
    ['Programa', a.ficha.programa],
    ['Inasistencia actual', porcentaje(a.porcentajeInasistencia, 2)],
    ['Límite configurado', porcentaje(limite)],
    ['Estado', `Riesgo ${ESTADO_APRENDIZ[a.prioridad].toLowerCase()}`],
    ['Sesiones totales', String(a.sesionesTotales)],
    ['Inasistencias', `${a.inasistencias} sesiones`],
  ]
  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      codigo={`${a.aprendiz.nombres} ${a.aprendiz.apellidos} · Ficha ${a.ficha.numero}`}
      titulo="Detalle de aprendiz"
      pie={
        <>
          <Link to={`/instructor/fichas/${a.ficha.id}/aprendices/${a.aprendiz.id}`} className={clasesBoton('secundario')}>
            <History className="size-4" aria-hidden /> Ver historial
          </Link>
          <Button variante="secundario" onClick={onCerrar}>
            Cerrar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <dl className="divide-y divide-borde rounded-xl border border-borde text-sm">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="text-texto-secundario">{etiqueta}</dt>
              <dd className="font-semibold text-texto-principal sm:text-right">{valor}</dd>
            </div>
          ))}
        </dl>
        <p className="rounded-xl border border-borde bg-fondo-seccion-alterna p-4 text-sm text-texto-apoyo">{TEXTO_NIVEL[a.prioridad]}</p>
      </div>
    </Modal>
  )
}
