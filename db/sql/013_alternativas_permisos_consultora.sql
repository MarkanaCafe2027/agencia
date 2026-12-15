-- 013_alternativas_permisos_consultora.sql · solo en la base consultora. Permisos de 013_alternativas.sql.
-- Las columnas nuevas de piezas ya entran en los permisos de la tabla (004). El panel marca en
-- error el feedback cuyo rehacer no pudo lanzar (D143).
grant update (estado) on feedback to panel_consultora;
