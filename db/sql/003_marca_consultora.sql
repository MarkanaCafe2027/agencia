-- 003_marca_consultora.sql · solo en la base consultora. Paso 3 del plan.
-- La consultora queda preparada pero apagada (Paso 14).

-- reglas.activa = false: el panel la muestra como "Apagada" y solo deja abrir Ajustes
-- (docs/decisiones.md, D31). Se enciende en el Paso 14.
insert into marca (slug, nombre, color_hex, reglas)
values ('consultora', 'Consultora de TI', '#1F4E79', '{"activa": false}');

select asignar_modelo('director',        'kimi-k3.1-pro',    'glm-5.3',             0.2);
select asignar_modelo('investigador',    'deepseek-v4-pro',  'deepseek-v4.1-flash', 0.3);
select asignar_modelo('estratega',       'glm-5.3',          'kimi-k3',             0.3);
select asignar_modelo('copywriter',      'kimi-k3.1-pro',    'claude-haiku-5.5',    0.8);
select asignar_modelo('director_arte',   'gemini-4-argon',   'glm-5.3',             0.7);
select asignar_modelo('productor_video', 'minimax-m3',       'glm-5.3',             0.7);
select asignar_modelo('productor_audio', 'claude-haiku-5.5', 'gpt-6-luna',          0.6);
select asignar_modelo('editor_video',    'glm-5.3',          'kimi-k3',             0.2);
select asignar_modelo('community',       'claude-haiku-5.5', 'gpt-6-luna',          0.5);
select asignar_modelo('analista',        'glm-5.3',          'deepseek-v4.1-flash', 0.1);
