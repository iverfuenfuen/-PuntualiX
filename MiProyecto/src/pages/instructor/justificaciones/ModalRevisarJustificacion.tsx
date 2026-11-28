import { useState } from 'react'
import { Check, FileText, X } from 'lucide-react'
import { Badge, Button, EstadoError, Modal, Spinner, Textarea } from '@/components/ui'
import { Aviso } from '@/features/auth/Aviso'
import { fechaISOaTexto } from '@/features/fichas/presentacion'
import { esquemaRevision } from '@/features/justificaciones/esquemas'
import { historialJustificacion, revisarJustificacion, urlDocumento, type Justificacion } from '@/features/justificaciones/servicioJustificaciones'
import { useCarga } from '@/lib/useCarga'
import { ETIQUETA_ESTADO_JUSTIFICACION, TONO_ESTADO_JUSTIFICACION } from '@/types/dominio'

interface Props {
  justificacion: Justificacion
  onCerrar: () => void
  onRevisada: (mensaje: string) => void
}

const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' }).format(new Date(iso))

/**
 * HU08.3 / HU08.4 / HU08.5 / HU11.2 — Revisar una justificación: datos de la inasistencia, soporte, comentario de la
 * decisión (obligatorio al rechazar) e historial de estados. Se monta solo al abrirse.
 */
export function ModalRevisarJustificacion({ justificacion: j, onCerrar, onRevisada }: Props) {
  const historial = useCarga(() => historialJustificacion(j.id), [j.id])
  const [observacion, setObservacion] = useState('')
  const [errorCampo, setErrorCampo] = useState<string | null>(null)
  const [errorServidor, setErrorServidor] = useState<string | null>(null)
  const [enviando, setEnviando] = useState<'aprobada' | 'rechazada' | null>(null)
  const pendiente = j.estado === 'pendiente'
  const nombre = `${j.aprendiz.nombres} ${j.aprendiz.apellidos}`

  async function abrirDocumento() {
    setErrorServidor(null)
    const r = await urlDocumento(j.documentoPath)
    if (!r.ok) return setErrorServidor(r.mensaje)
    window.open(r.datos, '_blank', 'noopener')
  }

  async function decidir(decision: 'aprobada' | 'rechazada') {
    const v = esquemaRevision.safeParse({ decision, observacion })
    if (!v.success) return setErrorCampo(v.error.issues[0]?.message ?? 'Revise el comentario.')
    setErrorCampo(null)
    setErrorServidor(null)
    setEnviando(decision)
    const r = await revisarJustificacion(j.id, decision, v.data.observacion)
    setEnviando(null)
    if (!r.ok) return setErrorServidor(r.mensaje)
    onRevisada(`La justificación de ${nombre} quedó ${decision === 'aprobada' ? 'aprobada: la inasistencia pasa a justificada' : 'rechazada'}. Se notificó al aprendiz.`)
  }

  const datos: Array<[string, string]> = [
    ['Aprendiz', nombre],
    ['Ficha', `${j.ficha.numero} — ${j.ficha.programa}`],
    ['Competencia', j.competencia],
    ['Fecha de la inasistencia', fechaISOaTexto(j.fechaInasistencia)],
    ['Presentada el', fechaHora(j.creadaEn)],
  ]

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      tamano="lg"
      codigo="HU08.3 · HU08.4 · HU08.5"
      titulo="Revisar justificación"
      descripcion={`Justificación de inasistencia de ${nombre}.`}
      pie={
        pendiente ? (
          <>
            <Button variante="secundario" onClick={onCerrar} disabled={!!enviando}>
              Cancelar
            </Button>
            <Button variante="peligro" icono={<X className="size-4" aria-hidden />} cargando={enviando === 'rechazada'} disabled={!!enviando} onClick={() => decidir('rechazada')}>
              Rechazar
            </Button>
            <Button icono={<Check className="size-4" aria-hidden />} cargando={enviando === 'aprobada'} disabled={!!enviando} onClick={() => decidir('aprobada')}>
              Aprobar
            </Button>
          </>
        ) : (
          <Button variante="secundario" onClick={onCerrar}>
            Cerrar
          </Button>
        )
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2">
          <span className="text-sm text-texto-secundario">Estado:</span>
          <Badge tono={TONO_ESTADO_JUSTIFICACION[j.estado]} punto conBorde>
            {ETIQUETA_ESTADO_JUSTIFICACION[j.estado]}
          </Badge>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta}>
              <dt className="text-xs text-texto-secundario">{etiqueta}</dt>
              <dd className="font-semibold text-texto-principal">{valor}</dd>
            </div>
          ))}
        </dl>
        <div className="space-y-2 rounded-xl border border-borde bg-fondo-seccion-alterna p-4">
          <p className="text-xs font-semibold tracking-wide text-texto-secundario uppercase">Comentario del aprendiz</p>
          <p className="text-sm text-texto-apoyo">{j.comentario || 'Sin comentario.'}</p>
          <Button variante="secundario" tamano="sm" icono={<FileText className="size-4" aria-hidden />} onClick={abrirDocumento}>
            Ver documento (PDF)
          </Button>
        </div>

        {errorServidor && <Aviso tipo="error">{errorServidor}</Aviso>}

        {pendiente ? (
          <Textarea
            etiqueta="Comentario de la decisión"
            ayuda="Obligatorio al rechazar. El aprendiz lo verá en la notificación."
            maxLength={500}
            rows={3}
            value={observacion}
            onChange={(e) => {
              setObservacion(e.target.value)
              setErrorCampo(null)
            }}
            error={errorCampo ?? undefined}
          />
        ) : (
          j.observacionRevision && (
            <div>
              <p className="text-xs text-texto-secundario">Comentario de la decisión</p>
              <p className="text-sm text-texto-principal">{j.observacionRevision}</p>
            </div>
          )
        )}

        <section aria-label="Historial de estados" className="space-y-2">
          <h3 className="text-sm font-semibold">Historial de estados</h3>
          {historial.error ? (
            <EstadoError mensaje={historial.error} onReintentar={historial.recargar} />
          ) : !historial.datos ? (
            <Spinner texto="Cargando historial…" />
          ) : (
            <ol className="space-y-2 border-l-2 border-borde pl-4">
              {historial.datos.map((h) => (
                <li key={h.id} className="text-sm">
                  <p className="font-semibold text-texto-principal">
                    {h.estadoAnterior ? `${ETIQUETA_ESTADO_JUSTIFICACION[h.estadoAnterior]} → ` : 'Registrada: '}
                    {ETIQUETA_ESTADO_JUSTIFICACION[h.estadoNuevo]}
                  </p>
                  <p className="text-xs text-texto-secundario">
                    {fechaHora(h.fecha)}
                    {h.cambiadoPor ? ` · ${h.cambiadoPor}` : ''}
                  </p>
                  {h.observacion && <p className="text-xs text-texto-apoyo">{h.observacion}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </Modal>
  )
}
