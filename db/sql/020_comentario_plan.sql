-- 020_comentario_plan.sql · en las dos bases. D167.
-- Lo que el dueño espera del plan, escrito al pulsar «Generar plan» (opcional, hasta 1000
-- caracteres). El Director lo recibe con el pedido del esqueleto. El plan automático del lunes
-- no lo lleva. Los permisos de 004 cubren la columna nueva (el panel inserta la ejecución).

alter table ejecuciones
  add column if not exists comentario text
  check (comentario is null or char_length(comentario) between 1 and 1000);
