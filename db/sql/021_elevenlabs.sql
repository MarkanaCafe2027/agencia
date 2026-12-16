-- 021_elevenlabs.sql · en las dos bases. D169.
-- ElevenLabs para voces reales (clonadas con permiso de la persona). 006 dejó el modelo como
-- marcador; eleven_multilingual_v2 habla español y acepta voces clonadas. La clave va en el secreto
-- <base>-elevenlabs-key (07_secretos.sh), que 10_jobs.sh monta como <BASE>_ELEVENLABS_KEY en los
-- trabajos plan y rehacer. Se elige por voz en Ajustes › Voces, con el ID de la voz de ElevenLabs.

update proveedores_medios
   set modelo = 'eleven_multilingual_v2'
 where clave = 'elevenlabs' and modelo = 'MODELO_ELEVENLABS';
