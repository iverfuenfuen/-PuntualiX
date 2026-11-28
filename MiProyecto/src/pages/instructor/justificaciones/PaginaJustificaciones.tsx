import { useMemo, useState } from 'react'
import { Check, CircleCheck, CircleX, ClipboardList, Eye, FileCheck2, FileText, Hourglass, RotateCcw, Search, X } from 'lucide-react'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge, Button, Card, CardHeader, DataTable, EstadoError, Input, KpiCard, Pagination, Select, Spinner, type Columna } from '@/components/ui'
import { Aviso } from '@/features/auth/Aviso'
import { fechaISOaTexto } from '@/features/fichas/presentacion'
import { listarJustificaciones, urlDocumento, type Justificacion } from '@/features/justificaciones/servicioJustificaciones'
import { useCarga } from '@/lib/useCarga'
import { cn } from '@/lib/utilidades'
import { ETIQUETA_ESTADO_JUSTIFICACION, opcionesDe, TONO_ESTADO_JUSTIFICACION } from '@/types/dominio'
import { ModalRevisarJustificacion } from './ModalRevisarJustificacion'

const POR_PAGINA = 10
const ESTADOS = opcionesDe(ETIQUETA_ESTADO_JUSTIFICACION)
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * HU08.3 / HU08.4 / HU08.5 / HU11.2 / RF11 / RF12 — Justificaciones del instructor
 * (VersionAntigua: Instructor/justificaciones/justificaciones.html): resumen Pendientes / Aprobadas / Rechazadas /
 * Total registros, filtros Estado / Ficha / buscar aprendiz y la tabla # · Aprendiz · Ficha · Fecha inasistencia ·
 * Documento · Estado · Acciones (ver, aprobar, rechazar). Aprobar y rechazar piden el comentario de la decisión.
 */
export function PaginaJustificaciones() {
  const justificaciones = useCarga(listarJustificaciones, [])
  const [filtro, setFiltro] = useState({ estado: '', ficha: '', q: '' })
  const [pagina, setPagina] = useState(1)
  const [revisando, setRevisando] = useState<Justificacion | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const hayFiltros = Object.values(filtro).some(Boolean)

  const todas = useMemo(() => justificaciones.datos ?? [], [justificaciones.datos])
  const fichas = useMemo(
    () => [...new Map(todas.map((j) => [j.ficha.id, j.ficha.numero])).entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, numero]) => ({ valor: String(id), etiqueta: numero })),
    [todas],
  )
  const filtradas = useMemo(() => {
    const texto = normalizar(filtro.q.trim())
    return todas.filter(
      (j) =>
        (!filtro.estado || j.estado === filtro.estado) &&
        (!filtro.ficha || String(j.ficha.id) === filtro.ficha) &&
        (!texto || normalizar(`${j.aprendiz.nombres} ${j.aprendiz.apellidos}`).includes(texto)),
    )
  }, [todas, filtro])

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA))
  const actual = Math.min(pagina, totalPaginas)
  const visibles = filtradas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA)
  const cuenta = (e: Justificacion['estado']) => todas.filter((j) => j.estado === e).length

  function cambiar(clave: keyof typeof filtro, valor: string) {
    setFiltro((f) => ({ ...f, [clave]: valor }))
    setPagina(1)
  }

  async function abrirDocumento(j: Justificacion) {
    setError(null)
    const r = await urlDocumento(j.documentoPath)
    if (!r.ok) return setError(r.mensaje)
    window.open(r.datos, '_blank', 'noopener')
  }

  const columnas: Columna<Justificacion>[] = [
    { clave: 'n', encabezado: '#', celda: (j) => <span className="text-texto-secundario">{filtradas.indexOf(j) + 1}</span> },
    { clave: 'aprendiz', encabezado: 'Aprendiz', celda: (j) => <span className="font-semibold text-texto-principal">{`${j.aprendiz.nombres} ${j.aprendiz.apellidos}`}</span> },
    { clave: 'ficha', encabezado: 'Ficha', celda: (j) => j.ficha.numero },
    { clave: 'fecha', encabezado: 'Fecha inasistencia', ocultarEnMovil: true, celda: (j) => <span className="whitespace-nowrap">{fechaISOaTexto(j.fechaInasistencia)}</span> },
    {
      clave: 'documento',
      encabezado: 'Documento',
      celda: (j) => (
        <Button variante="fantasma" tamano="sm" icono={<FileText className="size-4" aria-hidden />} onClick={() => abrirDocumento(j)} aria-label={`Ver documento de ${j.aprendiz.nombres}`}>
          PDF
        </Button>
      ),
    },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (j) => (
        <Badge tono={TONO_ESTADO_JUSTIFICACION[j.estado]} punto conBorde>
          {ETIQUETA_ESTADO_JUSTIFICACION[j.estado]}
        </Badge>
      ),
    },
    {
      clave: 'acciones',
      encabezado: 'Acciones',
      alineacion: 'derecha',
      celda: (j) => {
        const nombre = `${j.aprendiz.nombres} ${j.aprendiz.apellidos}`
        return (
          <div className="flex justify-end gap-1">
            <Button variante="fantasma" tamano="sm" onClick={() => setRevisando(j)} aria-label={`Ver justificación de ${nombre}`} title="Ver justificación">
              <Eye className="size-4" aria-hidden />
            </Button>
            {j.estado === 'pendiente' && (
              <>
                <Button variante="fantasma" tamano="sm" onClick={() => setRevisando(j)} aria-label={`Aprobar justificación de ${nombre}`} title="Aprobar justificación">
                  <Check className="size-4 text-confirmacion" aria-hidden />
                </Button>
                <Button variante="fantasma" tamano="sm" onClick={() => setRevisando(j)} aria-label={`Rechazar justificación de ${nombre}`} title="Rechazar justificación">
                  <X className="size-4 text-alerta-critica" aria-hidden />
                </Button>
              </>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <>
      <Breadcrumbs migas={[{ etiqueta: 'Inicio', ruta: '/instructor' }, { etiqueta: 'Justificaciones' }]} />
      <PageHeader titulo="Justificaciones" icono={FileCheck2} descripcion="Revisión de las justificaciones de inasistencia presentadas por los aprendices de sus fichas." />
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {justificaciones.error ? (
        <Card>
          <EstadoError mensaje={justificaciones.error} onReintentar={justificaciones.recargar} />
        </Card>
      ) : !justificaciones.datos ? (
        <Card>
          <Spinner texto="Cargando justificaciones…" />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard titulo="Pendientes" valor={cuenta('pendiente')} icono={Hourglass} tono="advertencia" destacada={cuenta('pendiente') > 0} />
            <KpiCard titulo="Aprobadas" valor={cuenta('aprobada')} icono={CircleCheck} tono="exito" />
            <KpiCard titulo="Rechazadas" valor={cuenta('rechazada')} icono={CircleX} tono="critico" />
            <KpiCard titulo="Total registros" valor={todas.length} icono={ClipboardList} tono="informacion" />
          </div>

          <Card>
            <CardHeader titulo="Justificaciones pendientes" descripcion="Revisa y gestiona las justificaciones de inasistencia" />
            <div className="grid gap-3 border-y border-borde bg-fondo-seccion-alterna/60 px-5 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1fr_1fr_minmax(220px,2fr)_auto]">
              <Select etiqueta="Estado" etiquetaOculta placeholder="Estado: todos" opciones={ESTADOS} value={filtro.estado} onChange={(e) => cambiar('estado', e.target.value)} />
              <Select etiqueta="Ficha" etiquetaOculta placeholder="Ficha: todas" opciones={fichas} value={filtro.ficha} onChange={(e) => cambiar('ficha', e.target.value)} />
              <Input
                etiqueta="Buscar aprendiz"
                etiquetaOculta
                type="search"
                placeholder="Buscar aprendiz…"
                iconoIzquierda={<Search className="size-4" />}
                value={filtro.q}
                onChange={(e) => cambiar('q', e.target.value)}
              />
              <Button
                variante="secundario"
                className={cn(!hayFiltros && 'invisible')}
                icono={<RotateCcw className="size-4" aria-hidden />}
                onClick={() => {
                  setFiltro({ estado: '', ficha: '', q: '' })
                  setPagina(1)
                }}
                aria-hidden={!hayFiltros}
                tabIndex={hayFiltros ? 0 : -1}
              >
                Limpiar filtros
              </Button>
            </div>
            <DataTable
              titulo="Justificaciones de inasistencia"
              columnas={columnas}
              filas={visibles}
              claveFila={(j) => j.id}
              mensajeVacio={todas.length === 0 ? 'Aún no hay justificaciones presentadas en sus fichas.' : 'Ninguna justificación coincide con los filtros aplicados.'}
            />
            {filtradas.length > 0 && (
              <div className="border-t border-borde">
                <Pagination pagina={actual} totalRegistros={filtradas.length} porPagina={POR_PAGINA} onCambiar={setPagina} nombreRegistros="registros" />
              </div>
            )}
          </Card>
        </>
      )}

      {revisando && (
        <ModalRevisarJustificacion
          justificacion={revisando}
          onCerrar={() => setRevisando(null)}
          onRevisada={(mensaje) => {
            setRevisando(null)
            setAviso(mensaje)
            justificaciones.recargar()
          }}
        />
      )}
    </>
  )
}
