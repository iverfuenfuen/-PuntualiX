import { z } from 'zod'

/** HU08.5 — Comentario de la decisión: obligatorio al rechazar (máximo de justificaciones.observacion_revision) */
export const esquemaRevision = z
  .object({
    decision: z.enum(['aprobada', 'rechazada']),
    observacion: z.string().trim().max(500, 'Máximo 500 caracteres.'),
  })
  .refine((v) => v.decision !== 'rechazada' || v.observacion.length >= 5, {
    path: ['observacion'],
    message: 'Explique el motivo del rechazo (al menos 5 caracteres).',
  })

export type FormularioRevision = z.infer<typeof esquemaRevision>
