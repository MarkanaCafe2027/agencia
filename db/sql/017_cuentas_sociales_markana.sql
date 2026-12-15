-- 017_cuentas_sociales_markana.sql · solo en la base markana (D156).
-- Ningún script registraba las redes: el plan original (Paso 7.1, punto 4) lo dejaba como un insert
-- a mano, así que en la nube cuentas_sociales estaba vacía y el plan no tenía a qué red ir.
-- Instagram (@markana_cafe, D138) y Facebook publican solas al aprobar (publica_auto). Los ids de
-- Meta llegan por IG_USER_ID y FB_PAGE_ID (10_jobs.sh), y los tokens por Secret Manager.
-- Solo se agregan si la red no tiene ninguna cuenta: no pisa lo que ya cargaste.

insert into cuentas_sociales (red, handle, secreto, publica_auto)
select v.red, v.handle, v.secreto, true
  from (values ('instagram', '@markana_cafe', 'markana-instagram'),
               ('facebook', 'Markana Café', 'markana-facebook')) as v(red, handle, secreto)
 where not exists (select 1 from cuentas_sociales c where c.red = v.red);
