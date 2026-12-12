// Llamadas reales a la API de Anthropic. Sin respuestas guardadas: si la API falla, la pantalla muestra el error.
import Anthropic from '@anthropic-ai/sdk';
import { SKILL_IDS, OBJETIVOS, SENIORITY, skillLabel } from './taxonomy.mjs';

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
let client;
const api = () => (client ??= new Anthropic());

const obj = (properties, extra = {}) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties, ...extra });
const str = { type: 'string' };
const arr = items => ({ type: 'array', items });

async function pedir({ system, user, schema, effort = 'low', max_tokens = 8000 }) {
  const res = await api().beta.messages.create({
    model: MODEL, max_tokens, system,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: user }],
  });
  if (res.stop_reason === 'refusal') throw new Error('Claude rechazó la petición: ' + (res.stop_details?.explanation || 'sin detalle'));
  if (res.stop_reason === 'max_tokens') throw new Error('La respuesta de Claude se cortó (max_tokens).');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  return { data: JSON.parse(text), uso: { modelo: res.model, entrada: res.usage.input_tokens, salida: res.usage.output_tokens } };
}

// ---------- Capa B: perfil de empresa -> reto ----------
const RETO_SCHEMA = obj({
  titulo: str, contexto: str, objetivo: str, entregable: str,
  restricciones: arr(str), ambiguedad: str,
  ofrece: arr({ type: 'string', enum: OBJETIVOS }),
  roles: arr(obj({
    titulo: str, nivel: { type: 'string', enum: SENIORITY }, responsabilidad: str,
    imprescindibles: arr({ type: 'string', enum: SKILL_IDS }), deseables: arr({ type: 'string', enum: SKILL_IDS }),
  })),
  tareas: arr(obj({ titulo: str, descripcion: str, rol: str, habilidad: { type: 'string', enum: SKILL_IDS }, minuto: { type: 'integer' } })),
});

const RETO_SYSTEM = `Diseñas retos de 2 horas para que profesionales que no se conocen trabajen juntos y conecten.
Una empresa describe un perfil que busca. Tú creas un problema a resolver en equipo:
- Es SIEMPRE un caso ficticio análogo, inventado (empresa y datos inventados). Nunca un trabajo real de la empresa que lo pide: no puede ser trabajo gratis.
- Tiene objetivo, un entregable concreto que se pueda terminar en 2 horas, 3-5 restricciones y UNA ambigüedad deliberada que obligue al equipo a discutir y decidir.
- Tú decides cuántos roles hacen falta (entre 2 y 4). Uno de ellos es el perfil que busca la empresa; los demás lo complementan con habilidades distintas.
- Cada habilidad que pide la empresa (imprescindible o deseable) tiene al menos una tarea que la pone a prueba. Cada tarea indica el título exacto de su rol en "rol" y un minuto de inicio entre 0 y 110.
- "ofrece" lista lo que gana quien lo resuelve, usando solo las opciones permitidas.
Escribe en español claro, sin jerga ni emojis. Textos breves: contexto de 3-4 frases.`;

export async function generarReto(perfil, aviso = '') {
  const user = `Perfil que busca la empresa:
- Rol: ${perfil.rol}
- Imprescindibles: ${perfil.imprescindibles.map(skillLabel).join(', ')} (ids: ${perfil.imprescindibles.join(', ')})
- Deseables: ${perfil.deseables.map(skillLabel).join(', ') || 'ninguna'} (ids: ${perfil.deseables.join(', ')})
- Nivel: ${perfil.nivel}
- Sector: ${perfil.sector}
- Ubicación: ${perfil.remoto ? 'remoto' : perfil.ciudad}
${aviso ? `\nTu intento anterior no era válido: ${aviso}. Corrígelo.` : ''}`;
  return pedir({ system: RETO_SYSTEM, user, schema: RETO_SCHEMA, effort: 'medium' });
}

// Comprobación hecha por código, no por Claude.
export function validarReto(reto, perfil) {
  const err = [];
  if (reto.roles.length < 2 || reto.roles.length > 4) err.push(`tiene ${reto.roles.length} roles y deben ser de 2 a 4`);
  const titulos = new Set(reto.roles.map(r => r.titulo));
  for (const t of reto.tareas) if (!titulos.has(t.rol)) err.push(`la tarea «${t.titulo}» apunta a un rol inexistente «${t.rol}»`);
  for (const s of [...perfil.imprescindibles, ...perfil.deseables])
    if (!reto.tareas.some(t => t.habilidad === s)) err.push(`ninguna tarea pone a prueba «${skillLabel(s)}» (${s})`);
  for (const r of reto.roles) if (!r.imprescindibles.length) err.push(`el rol «${r.titulo}» no tiene habilidades imprescindibles`);
  return err;
}

// ---------- Capa C (texto): Claude redacta el porqué de un equipo ya decidido por código ----------
const PORQUE_SCHEMA = obj({
  resumen: str,
  personas: arr(obj({ id: str, porQue: str, companeros: str, queSeLleva: str, rompehielos: str })),
});

export async function redactarPorque(reto, hechos) {
  const system = `Explicas a cada persona por qué está en un equipo. El equipo lo ha decidido un algoritmo; tú no lo cambias ni lo opinas.
Usa SOLO los hechos que te doy. No inventes experiencia, empresas ni cifras. Si un dato es inferido, no lo presentes como seguro.
Para cada persona: "porQue" (2 frases: qué aporta al rol), "companeros" (1-2 frases: con quién trabajará y si se conocen o es una conexión nueva; si hay un contacto en común, nómbralo como introducción natural), "queSeLleva" (1-2 frases conectadas con lo que busca en P10/P11) y "rompehielos" (una pregunta concreta para abrir la conversación con un compañero).
Habla en segunda persona, en español, tono directo y cálido. "resumen": una frase sobre el equipo.`;
  return pedir({ system, user: JSON.stringify({ reto: { titulo: reto.titulo, objetivo: reto.objetivo, ofrece: reto.ofrece }, equipo: hechos }), schema: PORQUE_SCHEMA });
}

// ---------- Capa F: la sala. Claude facilita y da voz a los compañeros simulados ----------
export async function turnoSala(reto, equipo, historial) {
  const simulados = equipo.filter(m => m.simulado);
  const autores = ['facilitador', ...simulados.map(m => m.id)];
  const schema = obj({ mensajes: arr(obj({ autor: { type: 'string', enum: autores }, texto: str })) });
  const system = `Estás en una sala de trabajo de un reto de 2 horas. Tienes dos papeles:
1) "facilitador": guía al equipo por las tareas, hace que se presenten, empuja a decidir la ambigüedad y vigila el tiempo. Nunca resuelve el reto por ellos.
2) Los compañeros SIMULADOS (ids: ${simulados.map(m => m.id).join(', ') || 'ninguno'}): personas ficticias del dataset. Hablan en primera persona según su ficha, aportan desde su rol, a veces discrepan y hacen preguntas. Si dicen algo que no está en su ficha, es una suposición: que suene a opinión, no a dato.
Nunca hables por las personas reales (simulado=false).
Responde con 1 a 3 mensajes cortos (máx. 60 palabras cada uno), en español, que reaccionen al último mensaje.`;
  const user = JSON.stringify({
    reto: { titulo: reto.titulo, contexto: reto.contexto, objetivo: reto.objetivo, entregable: reto.entregable, restricciones: reto.restricciones, ambiguedad: reto.ambiguedad, tareas: reto.tareas },
    equipo: equipo.map(m => ({ id: m.id, nombre: m.nombre, rol: m.rolTitulo, simulado: m.simulado, ficha: m.simulado ? m.ficha : undefined })),
    historial: historial.slice(-30),
  });
  return pedir({ system, user, schema });
}

// ---------- Capa E: fichas con evidencia ----------
export async function generarFichas(reto, equipo, historial, entregable) {
  const ids = equipo.map(m => m.id);
  const schema = obj({
    fichas: arr(obj({
      id: { type: 'string', enum: ids },
      hizo: arr(obj({ accion: str, mensajes: arr(str) })),
      habilidades: arr(obj({ habilidad: { type: 'string', enum: SKILL_IDS }, mensajes: arr(str), cita: str })),
      complemento: str,
    })),
  });
  const system = `Escribes la ficha de salida de cada persona tras un reto en equipo. Solo evidencia, nunca notas ni puntuaciones.
- "hizo": 2-4 acciones concretas que la persona hizo, cada una con los ids de SUS mensajes que lo prueban (campo id del historial; solo mensajes cuyo autor sea esa persona). La palabra "entregable" vale como id si la persona contribuyó a él según el historial.
- "habilidades": habilidades que se vieron, con los ids de los mensajes y una cita literal corta de uno de ellos.
- "complemento": 1 frase sobre qué aportó que los demás no tenían.
Si una persona apenas participó, dilo con pocas acciones. No inventes nada que no esté en el historial. Español.`;
  return pedir({ system, user: JSON.stringify({ reto: { titulo: reto.titulo, tareas: reto.tareas }, equipo: equipo.map(m => ({ id: m.id, nombre: m.nombre, rol: m.rolTitulo, simulado: m.simulado })), historial, entregable }), schema, effort: 'medium' });
}

// Quita evidencia que no exista o que no sea de esa persona. Devuelve cuántas se descartaron.
export function validarFichas(fichas, historial) {
  const autorDe = new Map(historial.map(m => [m.id, m.autor]));
  let descartadas = 0;
  const ok = (id, persona) => id === 'entregable' || autorDe.get(id) === persona;
  for (const f of fichas) {
    for (const k of ['hizo', 'habilidades']) {
      f[k] = f[k].map(x => { const v = x.mensajes.filter(id => ok(id, f.id)); descartadas += x.mensajes.length - v.length; return { ...x, mensajes: v }; })
        .filter(x => x.mensajes.length);
    }
  }
  return descartadas;
}
