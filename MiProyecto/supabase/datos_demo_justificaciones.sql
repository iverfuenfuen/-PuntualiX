-- =====================================================================
-- PuntualiX — Datos de DEMOSTRACIÓN: justificaciones de inasistencia (Etapa 6c)
-- Para probar la pantalla Justificaciones del instructor antes del módulo Aprendiz (Etapa 7).
-- NO es una migración y no cambia el esquema. No usar en producción.
--
-- Uso: Supabase > SQL Editor > pegar todo > Run. Requisito: haber cargado datos_demo_fichas.sql.
-- Es seguro ejecutarlo dos veces: si ya existen justificaciones demo, no hace nada.
--
-- Qué crea: 12 justificaciones sobre inasistencias reales de las fichas demo 2901102, 2901101 y 2901203
-- (Carlos Pérez es líder o instructor en ellas): 6 pendientes, 4 aprobadas y 2 rechazadas, con su historial.
-- Los triggers hacen lo mismo que en la app: las aprobadas pasan la asistencia a "justificada" y se notifica al
-- aprendiz.
--
-- Soporte: todas apuntan al archivo  demo/soporte-demo.pdf  del bucket "justificaciones". Para que el botón
-- "PDF" lo abra, sube un PDF cualquiera en Storage > justificaciones > carpeta "demo" con ese nombre.
--
-- Para BORRARLAS: delete from public.justificaciones where documento_path = 'demo/soporte-demo.pdf';
-- (las asistencias aprobadas quedan "justificadas").
-- =====================================================================

do $$
begin
  if exists (select 1 from public.justificaciones where documento_path = 'demo/soporte-demo.pdf') then
    raise notice 'Las justificaciones demo ya existen: no se hizo ningún cambio.';
    return;
  end if;
  if not exists (select 1 from public.fichas where numero = '2901102') then
    raise exception 'Primero cargue datos_demo_fichas.sql (falta la ficha 2901102).';
  end if;

  -- 4 inasistencias por ficha, de aprendices distintos (la más reciente de cada uno)
  create temp table tmp_just (orden int, asistencia_id bigint, aprendiz_id uuid) on commit drop;
  insert into tmp_just
  select row_number() over (order by f.numero, x.fecha desc), x.asistencia_id, x.aprendiz_id
  from public.fichas f
  cross join lateral (
    select distinct on (a.aprendiz_id) a.id as asistencia_id, a.aprendiz_id, s.fecha
    from public.asistencias a
    join public.sesiones s on s.id = a.sesion_id
    where s.ficha_id = f.id and a.estado = 'ausente'
      and not exists (select 1 from public.justificaciones j where j.asistencia_id = a.id)
    order by a.aprendiz_id, s.fecha desc
    limit 4
  ) x
  where f.numero in ('2901102', '2901101', '2901203');

  insert into public.justificaciones (asistencia_id, aprendiz_id, documento_path, comentario)
  select t.asistencia_id, t.aprendiz_id, 'demo/soporte-demo.pdf',
         (array['Cita médica en la EPS', 'Calamidad doméstica', 'Incapacidad médica de dos días', 'Trámite de documento de identidad',
                'Citación judicial', 'Enfermedad de un familiar'])[1 + t.orden % 6]
  from tmp_just t;

  -- Revisión de algunas (los triggers guardan el historial, cambian la asistencia y notifican)
  update public.justificaciones j
  set estado = v.estado::public.estado_justificacion, observacion_revision = v.obs
  from tmp_just t
  join (values
    (1, 'aprobada', 'Soporte válido.'),
    (2, 'rechazada', 'El documento no corresponde a la fecha de la inasistencia.'),
    (5, 'aprobada', 'Incapacidad verificada.'),
    (6, 'aprobada', null),
    (9, 'rechazada', 'El soporte no es legible; preséntelo de nuevo en formato PDF.'),
    (10, 'aprobada', 'Soporte válido.')
  ) as v(orden, estado, obs) on v.orden = t.orden
  where j.asistencia_id = t.asistencia_id;

  raise notice 'Justificaciones demo creadas: %', (select count(*) from public.justificaciones where documento_path = 'demo/soporte-demo.pdf');
end;
$$;
