-- 011_contexto_y_feedback_permisos_markana.sql · solo en la base markana. Permisos de 011 (Paso 9).
grant select on distritos_objetivo, fechas_clave, tendencias, temas_vetados, feedback, preferencias_marca
  to worker_markana, panel_markana;
-- Worker: guarda tendencias, procesa el feedback y propone preferencias.
grant insert, update on tendencias, feedback, preferencias_marca to worker_markana;
-- Panel: Ajustes › Público, Calendario, Temas vetados y Preferencias; guarda tu feedback.
grant insert, update, delete on distritos_objetivo, fechas_clave, temas_vetados, preferencias_marca to panel_markana;
grant insert on feedback to panel_markana;
grant update (usar) on tendencias to panel_markana;
