import { supabase } from '@/lib/supabase'
import { traducirErrorBD, type Resultado } from '@/lib/resultado'
import type { EstadoJustificacion } from '@/types/dominio'

/**
 * Servicio de Justificaciones del instructor (CU08: HU08.3–HU08.5, HU11.2, RF11, RF12).
 * La BD hace cumplir las reglas: RLS limita a las fichas del instructor; el trigger fn_validar_justificacion fija
 * quién y cuándo revisó; fn_justificacion_cambio_estado guarda el historial, cambia la asistencia (justificada /
 * ausente) y notifica al aprendiz (HU09.4).
 */

export interface Justificacion {
  id: number
  estado: EstadoJustificacion
  documentoPath: string
  comentario: string | null
  observacionRevision: string | null
  creadaEn: string
  revisadaEn: string | null
  aprendiz: { id: string; nombres: string; apellidos: string }
  fechaInasistencia: string
  competencia: string
  ficha: { id: number; numero: string; programa: string }
}

export interface CambioJustificacion {
  id: number
  estadoAnterior: EstadoJustificacion | null
  estadoNuevo: EstadoJustificacion
  observacion: string | null
  cambiadoPor: string | null
  fecha: string
}

const BLOQUE = 1000

type FilaJustificacion = {
  id: number
  estado: EstadoJustificacion
  documento_path: string
  comentario: string | null
  observacion_revision: string | null
  created_at: string
  revisado_en: string | null
  aprendiz: { id: string; nombres: string; apellidos: string } | null
  asistencias: {
    sesiones: { fecha: string; ficha_id: number; competencias: { nombre: string } | null; fichas: { numero: string; programas: { nombre: string } | null } | null } | null
  } | null
}

/** HU08.3 — Justificaciones de las fichas a cargo del instructor (las más recientes primero) */
export async function listarJustificaciones(): Promise<Resultado<Justificacion[]>> {
  const filas: FilaJustificacion[] = []
  for (let inicio = 0; ; inicio += BLOQUE) {
    const { data, error } = await supabase
      .from('justificaciones')
      .select(
        'id, estado, documento_path, comentario, observacion_revision, created_at, revisado_en, aprendiz:perfiles!justificaciones_aprendiz_id_fkey(id, nombres, apellidos), asistencias(sesiones(fecha, ficha_id, competencias(nombre), fichas(numero, programas(nombre))))',
      )
      .order('created_at', { ascending: false })
      .range(inicio, inicio + BLOQUE - 1)
    if (error) return { ok: false, mensaje: traducirErrorBD(error) }
    filas.push(...(data as unknown as FilaJustificacion[]))
    if (data.length < BLOQUE) break
  }
  return {
    ok: true,
    datos: filas.map((j) => {
      const s = j.asistencias?.sesiones
      return {
        id: j.id,
        estado: j.estado,
        documentoPath: j.documento_path,
        comentario: j.comentario,
        observacionRevision: j.observacion_revision,
        creadaEn: j.created_at,
        revisadaEn: j.revisado_en,
        aprendiz: j.aprendiz ?? { id: '', nombres: '', apellidos: '' },
        fechaInasistencia: s?.fecha ?? '',
        competencia: s?.competencias?.nombre ?? '—',
        ficha: { id: s?.ficha_id ?? 0, numero: s?.fichas?.numero ?? '', programa: s?.fichas?.programas?.nombre ?? '' },
      }
    }),
  }
}

/** Enlace temporal (5 minutos) al soporte en el bucket privado "justificaciones" */
export async function urlDocumento(path: string): Promise<Resultado<string>> {
  const { data, error } = await supabase.storage.from('justificaciones').createSignedUrl(path, 300)
  if (error || !data?.signedUrl) return { ok: false, mensaje: 'El documento no está disponible. Es posible que el archivo no se haya cargado.' }
  return { ok: true, datos: data.signedUrl }
}

/** HU11.2 / RF12 — Historial de cambios de estado de la justificación */
export async function historialJustificacion(id: number): Promise<Resultado<CambioJustificacion[]>> {
  const { data, error } = await supabase
    .from('justificacion_historial')
    .select('id, estado_anterior, estado_nuevo, observacion, created_at, perfiles(nombres, apellidos)')
    .eq('justificacion_id', id)
    .order('created_at')
  if (error) return { ok: false, mensaje: traducirErrorBD(error) }
  type Fila = { id: number; estado_anterior: EstadoJustificacion | null; estado_nuevo: EstadoJustificacion; observacion: string | null; created_at: string; perfiles: { nombres: string; apellidos: string } | null }
  return {
    ok: true,
    datos: (data as unknown as Fila[]).map((h) => ({
      id: h.id,
      estadoAnterior: h.estado_anterior,
      estadoNuevo: h.estado_nuevo,
      observacion: h.observacion,
      cambiadoPor: h.perfiles ? `${h.perfiles.nombres} ${h.perfiles.apellidos}` : null,
      fecha: h.created_at,
    })),
  }
}

/** HU08.4 / HU08.5 — Aprueba o rechaza con el comentario de la decisión. El trigger hace el resto. */
export async function revisarJustificacion(id: number, estado: Exclude<EstadoJustificacion, 'pendiente'>, observacion: string): Promise<Resultado> {
  const { error } = await supabase
    .from('justificaciones')
    .update({ estado, observacion_revision: observacion.trim() || null })
    .eq('id', id)
  if (error) return { ok: false, mensaje: traducirErrorBD(error) }
  return { ok: true, datos: undefined }
}
