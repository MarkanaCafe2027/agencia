-- 016_modelos_google.sql · Solo productos de Google para los medios (D154, D155). Corre en las dos bases.
-- IDs y precios revisados en la consola de Vertex AI el 15/12/2026 (prompt «modelos de Google»).
-- Los interruptores siguen apagados: se encienden en Ajustes › Medios o con 14_referencias.sh.

-- ── 0. Costo por unidad con 8 decimales: con numeric(8,4) los 0,00003 USD por carácter de Chirp 3 HD
--      quedaban en 0 y el gasto de voz no sumaba ──
alter table proveedores_medios alter column costo_unidad_usd type numeric(12,8);
update proveedores_medios set costo_unidad_usd = 0.00003 where clave = 'google_tts_chirp3';

-- ── 1. Imagen: Imagen 3 y 4 se retiraron el 30/06/2026; Google manda a Gemini 2.5 Flash Image ──
-- Se cobra por tokens (1290 de salida por imagen, unos 0,039 USD): se guarda como costo por imagen.
insert into proveedores_medios (clave, nombre, tipo, modelo, secreto, costo_unidad_usd) values
  ('vertex_gemini_imagen', 'Gemini 2.5 Flash Image (Vertex AI)', 'imagen', 'gemini-2.5-flash-image', null, 0.039);

update proveedores_medios
   set modelo = 'imagen-3.0-capability-001', costo_unidad_usd = 0.04, activo = false
 where clave = 'vertex_imagen';

update medios_config
   set proveedor_id = (select id from proveedores_medios where clave = 'vertex_gemini_imagen'), respaldo_id = null
 where tipo = 'imagen';

-- ── 2. Video: Veo 3.1 sin audio (el audio lo pone el Editor), 0,20 USD por segundo ──
update proveedores_medios
   set nombre = 'Vertex AI Veo 3.1', modelo = 'veo-3.1-generate-001', costo_unidad_usd = 0.20
 where clave = 'vertex_veo';

-- ── 3. Música: Lyria 2, 0,06 USD por pista de hasta 32,8 s (solo en la región global) ──
update proveedores_medios set modelo = 'lyria-002', costo_unidad_usd = 0.06 where clave = 'vertex_lyria';

-- ── 4. Voz: Chirp 3 HD tiene voces es-US; Gemini-TTS no (solo es-ES, y es-419 en vista previa) ──
-- Chirp 3 HD no usa modelName: el modelo va en el nombre de la voz (es-US-Chirp3-HD-…).
update proveedores_medios set modelo = 'chirp-3-hd' where clave = 'google_tts_chirp3';
update proveedores_medios set modelo = 'gemini-2.5-flash-tts', activo = false where clave = 'google_tts_gemini';

update medios_config
   set proveedor_id = (select id from proveedores_medios where clave = 'google_tts_chirp3'), respaldo_id = null
 where tipo = 'voz';

-- Voces iniciales, solo si siguen con las de ejemplo de 006; se cambian en Ajustes › Voces.
update voces v
   set proveedor_id = (select id from proveedores_medios where clave = 'google_tts_chirp3'),
       idioma = 'es-US',
       voz_id = case v.clave when 'narradora' then 'es-US-Chirp3-HD-Kore'
                             when 'barista' then 'es-US-Chirp3-HD-Puck'
                             else 'es-US-Chirp3-HD-Leda' end
 where v.voz_id in ('VOZ_1', 'VOZ_2', 'VOZ_3');
