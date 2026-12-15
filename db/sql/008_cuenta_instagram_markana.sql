-- 008_cuenta_instagram_markana.sql · solo en la base markana. D138.
-- El dueño confirmó que la cuenta de Instagram es, por ahora, @markana_cafe (antes, D02: @markanacafe).
-- 003 ya está en main, así que el cambio va aquí, igual que en D134.

update marca
   set reglas = jsonb_set(reglas, '{redes,instagram}', '"@markana_cafe"')
 where slug = 'markana';

update cuentas_sociales
   set handle = '@markana_cafe'
 where red = 'instagram' and handle = '@markanacafe';
