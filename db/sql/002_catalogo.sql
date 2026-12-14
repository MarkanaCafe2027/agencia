-- 002_catalogo.sql · igual en las dos bases. Paso 3 del plan.
--
-- PENDIENTE (prompt de Chrome de B3): los model_id son los provisionales del plan.
-- Confírmalos con el catálogo de OpenCode Go (https://opencode.ai/inference/go/v1/models)
-- y completa ruta_api y tipo_api ('openai' o 'anthropic') de cada modelo.
-- Si cambia un model_id, cámbialo también en 003_marca_*.sql.

insert into modelos_ia (model_id, nombre, acepta_imagenes, ruta_api, tipo_api) values
  ('kimi-k3.1-pro',       'Kimi K3.1 Pro',       false, null, 'openai'),
  ('kimi-k3',             'Kimi K3',             false, null, 'openai'),
  ('glm-5.3',             'GLM-5.3',             false, null, 'openai'),
  ('deepseek-v4.1-flash', 'DeepSeek V4.1 Flash', false, null, 'openai'),
  ('deepseek-v4-pro',     'DeepSeek V4 Pro',     false, null, 'openai'),
  ('minimax-m3',          'MiniMax M3',          false, null, 'openai'),
  ('claude-haiku-5.5',    'Claude Haiku 5.5',    true,  null, 'openai'),
  ('qwen4-max',           'Qwen4 Max',           false, null, 'openai'),
  ('gemini-4-argon',      'Gemini 4 Argon',      true,  null, 'openai'),
  ('gpt-6-luna',          'GPT-6 Luna',          true,  null, 'openai');

-- Son 10 agentes (CLAUDE.md, corrección 2)
insert into agentes (clave, nombre, rol) values
  ('director',        'Director',             'orquestador'),
  ('investigador',    'Investigador',         'especialista'),
  ('estratega',       'Estratega de canales', 'especialista'),
  ('copywriter',      'Copywriter',           'especialista'),
  ('director_arte',   'Director de arte',     'especialista'),
  ('productor_video', 'Productor de video',   'especialista'),
  ('productor_audio', 'Productor de audio',   'especialista'),
  ('editor_video',    'Editor de video',      'especialista'),
  ('community',       'Community manager',    'especialista'),
  ('analista',        'Analista',             'especialista');

-- Asigna modelo principal, respaldo y temperatura a un agente (una fila por agente).
create or replace function asignar_modelo(p_agente text, p_modelo text, p_respaldo text, p_temp numeric)
returns void language sql as $$
  insert into agente_config (agente_id, modelo_id, modelo_respaldo_id, temperatura)
  select a.id, mp.id, mr.id, p_temp
  from agentes a, modelos_ia mp, modelos_ia mr
  where a.clave = p_agente and mp.model_id = p_modelo and mr.model_id = p_respaldo
  on conflict (agente_id) do update
    set modelo_id = excluded.modelo_id, modelo_respaldo_id = excluded.modelo_respaldo_id,
        temperatura = excluded.temperatura, actualizado_en = now();
$$;
