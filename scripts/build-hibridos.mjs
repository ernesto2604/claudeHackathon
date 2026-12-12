// Crea perfiles híbridos: datos de Nova (base + detalles) + intenciones de un donante del kit, adaptadas por Claude.
// Uso: node --env-file=.env scripts/build-hibridos.mjs valencia
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { SKILLS } from '../src/taxonomy.mjs';

const CIUDAD = process.argv[2] ?? 'valencia';
const D = 'data/hibridos/';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const kit = new Map(read('data/personas.json').map(p => [p.id, p]));
const rels = read('data/relaciones.json');
const base = read(`${D}base_${CIUDAD}.json`);
const cand = read(`${D}candidatos_${CIUDAD}.json`);
const det = new Map(fs.readFileSync(`${D}detalles_${CIUDAD}.jsonl`, 'utf8').trim().split('\n').map(l => { const r = JSON.parse(l); return [r.id, r]; }));
const cachePath = `${D}cache_adaptacion_${CIUDAD}.json`;
const cache = fs.existsSync(cachePath) ? read(cachePath) : {};

const FAM_AREA = { tec: 'Tecnología', fin: 'Finanzas y seguros', hos: 'Hostelería, turismo y ocio', sal: 'Salud', ind: 'Industria y energía', con: 'Construcción e inmobiliaria', agr: 'Agroalimentación', rrhh: 'Marketing y RR. HH.', dis: 'Cultura, medios y diseño', mkt: 'Marketing y RR. HH.', der: 'Derecho y consultoría' };
const FAM_REMOTO = ['tec', 'fin', 'dis', 'mkt', 'rrhh', 'der'];
const OK_DONANTE = { Junior: ['Junior', 'Intermedio'], Intermedio: ['Junior', 'Intermedio', 'Senior'], Senior: ['Intermedio', 'Senior', 'Mánager', 'Director/a', 'C-level'] };
const BUSCA_TRABAJO = ['Cambiar de trabajo', 'Preparar entrevistas con alguien de dentro', 'Volver al mercado laboral'];
const NO_HEREDAR = ['Excompañeros/as', 'Compañeros/as de trabajo ahora', 'Compañeros/as de estudios'];

// Regla acordada: palabra de nivel en el título; si no, años de Nova (<4 Junior, 4-9 Intermedio, 10+ Senior).
const nivel = h => /junior|\bjr\b|trainee/i.test(h.titulo) ? 'Junior'
  : /senior|\bsr\b|lead\b|principal|staff|director/i.test(h.titulo) ? 'Senior'
  : h.anos < 4 ? 'Junior' : h.anos < 10 ? 'Intermedio' : 'Senior';

// ---- 1. Elegir donante: nivel y objetivos coherentes, un donante por híbrido, preferencia por relaciones dentro del grupo.
function objetivosPara(h, d) {
  const nv = h.nivel;
  return d.objetivos.filter(o => !(nv === 'Junior' && ['Contratar talento', 'Levantar inversión'].includes(o)) && !(nv === 'Senior' && o === 'Encontrar mentor/a') && (h.openToWork || o !== 'Volver al mercado laboral'));
}
const relCon = (id, otros) => rels.filter(([a, b, t]) => !NO_HEREDAR.includes(t) && ((a === id && otros.has(b)) || (b === id && otros.has(a)))).length;

base.forEach(h => { h.nivel = nivel(h); });
const usados = new Set();
const asignado = new Map();
const orden = [...base].sort((a, b) => viables(a).length - viables(b).length);
function viables(h) {
  return cand[h.nombre].map((id, i) => ({ id, i, d: kit.get(id) })).filter(({ d }) => OK_DONANTE[h.nivel].includes(d.seniority) && objetivosPara(h, d).length >= 2);
}
for (const h of orden) {
  const mejores = viables(h).filter(v => !usados.has(v.id)).map(v => {
    const busca = objetivosPara(h, v.d).some(o => BUSCA_TRABAJO.includes(o));
    const s = (h.openToWork ? (busca ? 2 : -3) : (busca ? -1 : 1)) - v.i * 0.3 + 0.5 * relCon(v.id, usados);
    return { ...v, s };
  }).sort((a, b) => b.s - a.s);
  if (!mejores.length) throw new Error(`Sin donante viable para ${h.nombre} (${h.nivel})`);
  asignado.set(h.id, mejores[0].id);
  usados.add(mejores[0].id);
}

// ---- 2. Claude adapta los textos libres al perfil de Nova.
const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const client = new Anthropic();
const str = { type: 'string' };
const SCHEMA = { type: 'object', additionalProperties: false, required: ['sector', 'trayectoria', 'busca', 'frustracion', 'mentoria', 'ajustes'], properties: { sector: str, trayectoria: str, busca: str, frustracion: str, mentoria: str, ajustes: { type: 'array', items: str } } };
const SYSTEM = `Adaptas las intenciones de una persona simulada (el donante) a un perfil anonimizado real de Nova, para que el perfil resultante sea coherente.
Reglas:
- Conserva la intención del donante, pero cambia ciudad, circunstancias personales y sector para que cuadren con el perfil de Nova.
- Primera persona y español natural para "busca", "frustracion" y "mentoria". "trayectoria" va en tercera persona.
- Usa SOLO datos del perfil de Nova (puestos, empresas, lugares, estudios, habilidades). No inventes empresas, cifras, títulos ni lugares.
- No menciones al donante, su nombre ni su ciudad. La ciudad de residencia es la del perfil de Nova.
- "busca": a quién o qué busca conocer, 1-2 frases, coherente con los objetivos finales. No hables de buscar empleo si los objetivos no lo incluyen.
- "frustracion": una queja concreta sobre el networking o las redes profesionales, ligada a su situación real, 1-2 frases.
- "mentoria": sobre qué podría orientar a otros, apoyada solo en sus habilidades y experiencia reales de Nova, máximo 120 caracteres.
- "sector": etiqueta corta (máx. 50 caracteres) según su empresa y puesto actuales.
- "trayectoria": 2-3 frases con su recorrido según Nova.
- "ajustes": lista breve de lo que cambiaste respecto al donante.
Si el nivel es Senior no hables de primer empleo ni de empezar de cero en la profesión. Si es Junior no hables de dirigir equipos grandes.`;

const ciudadesKit = [...new Set([...kit.values()].map(p => p.ciudad))].filter(c => norm(c) !== norm(base[0].ciudad));
function chequear(h, d, objs, out) {
  const e = [];
  if (out.busca.length < 25 || out.busca.length > 280) e.push(`busca debe tener 25-280 caracteres (tenía ${out.busca.length})`);
  if (out.frustracion.length < 25 || out.frustracion.length > 280) e.push(`frustracion debe tener 25-280 caracteres (tenía ${out.frustracion.length})`);
  if (out.mentoria.length < 10 || out.mentoria.length > 140) e.push('mentoria debe tener 10-140 caracteres');
  if (out.sector.length < 3 || out.sector.length > 60) e.push(`sector debe tener 3-60 caracteres (tenía ${out.sector.length})`);
  if (out.trayectoria.length < 60 || out.trayectoria.length > 600) e.push('trayectoria debe tener 60-600 caracteres');
  const t = norm([out.busca, out.frustracion, out.mentoria, out.trayectoria].join(' '));
  const dx = det.get(h.id);
  const propio = norm(JSON.stringify([h, dx.experiencias.map(x => x.lugar), dx.estudios.map(x => x.centro)]));
  for (const c of ciudadesKit) if (new RegExp(`\\b${norm(c)}\\b`).test(t) && !propio.includes(norm(c))) e.push(`menciona la ciudad ajena ${c}`);
  if (t.includes(norm(d.nombre.split(' ')[0]))) e.push('menciona el nombre del donante');
  if (h.nivel !== 'Junior' && /primer (empleo|trabajo)|sin experiencia|recien (graduad|titulad)|empezar de cero/.test(t)) e.push('habla de primer empleo o de empezar de cero pero no es Junior');
  if (!objs.includes('Encontrar mentor/a') && /\bmentor(a|es|as)?\b|mentoriz/.test(norm(out.busca + ' ' + out.frustracion))) e.push('habla de buscar mentor pero «Encontrar mentor/a» no está en sus objetivos');
  if (/pasados los \d\d|a mis \d\d|a los \d\d (anos )?de edad|\d\d anos de edad/.test(t)) e.push('menciona una edad');
  if (!objs.some(o => BUSCA_TRABAJO.includes(o)) && /(busco|buscando|quiero|necesito) (un |una )?(nuevo |nueva )?(trabajo|empleo|puesto)|cambiar de (trabajo|empleo)|entrevista/.test(t)) e.push('habla de buscar empleo y sus objetivos no lo incluyen');
  return e;
}

async function adaptar(h) {
  const id = asignado.get(h.id), d = kit.get(id), dx = det.get(h.id), objs = objetivosPara(h, d);
  const clave = `${h.id}|${id}`;
  if (cache[clave] && !chequear(h, d, objs, cache[clave]).length) return cache[clave];
  const datos = {
    nova: { titulo: h.titulo, headline: h.headline, ciudad: h.ciudad, anos: h.anos, nivel: h.nivel, empresaActual: h.empresa, abiertoATrabajar: h.openToWork,
      habilidades: dx.skills.slice(0, 14), idiomas: dx.idiomas.map(i => `${i.idioma} (${i.nivel})`),
      experiencias: dx.experiencias.slice(0, 5).map(x => `${x.titulo} en ${x.empresa} (${x.desde}–${x.hasta ?? 'hoy'})${x.lugar ? `, ${x.lugar}` : ''}`),
      estudios: dx.estudios.slice(0, 3).map(x => [x.titulo, x.campo, x.centro].filter(Boolean).join(', ')) },
    donante: { busca: d.busca, frustracion: d.frustracion, mentoria: d.mentoria, objetivosFinales: objs, puedeAyudar: d.puedeAyudar },
  };
  let aviso = '';
  for (let intento = 0; intento < 4; intento++) {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 4000, system: SYSTEM,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: JSON.stringify(datos, null, 1) + (aviso ? `\n\nTu intento anterior falló: ${aviso}. Corrígelo.` : '') }],
    });
    if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') throw new Error(`${h.nombre}: ${res.stop_reason}`);
    const out = JSON.parse(res.content.filter(b => b.type === 'text').map(b => b.text).join(''));
    const errores = chequear(h, d, objs, out);
    if (!errores.length) { cache[clave] = out; fs.writeFileSync(cachePath, JSON.stringify(cache, null, 1)); return out; }
    aviso = errores.join('; ');
    console.error(`  reintento ${h.nombre}: ${aviso}`);
  }
  throw new Error(`${h.nombre}: Claude no pasó la validación: ${aviso}`);
}

const pool = [...base]; const textos = new Map();
await Promise.all(Array.from({ length: 4 }, async () => { while (pool.length) { const h = pool.shift(); textos.set(h.id, await adaptar(h)); console.error('ok', h.nombre); } }));

// ---- 3. Armar perfiles con el mismo esquema que personas.json.
const skillIds = txt => { const n = norm(txt); return SKILLS.filter(s => s.re.test(n)).map(s => ({ id: s.id, fuente: 'su perfil de Nova' })); };
const fecha = f => f ?? 'hoy';
const hibridos = base.map((h, n) => {
  const d = kit.get(asignado.get(h.id)), dx = det.get(h.id), t = textos.get(h.id), objs = objetivosPara(h, d);
  const etapas = [...dx.experiencias].sort((a, b) => b.desde.localeCompare(a.desde)).slice(0, 8).map(x => `${x.titulo} en ${x.empresa} (${x.desde}–${fecha(x.hasta)})`);
  const actuales = dx.experiencias.filter(x => !x.hasta);
  const autonomo = /aut[oó]nomo|freelance|self-employed/i.test([h.empresa, h.titulo, ...actuales.map(x => x.tipo)].join(' '));
  const situacion = autonomo ? 'Autónomo/a o freelance' : (h.openToWork || objs.some(o => BUSCA_TRABAJO.includes(o))) ? 'Empleado/a y buscando cambio' : 'Empleado/a por cuenta ajena';
  return {
    id: `H-${CIUDAD.slice(0, 3).toUpperCase()}-${String(n + 1).padStart(2, '0')}`, origen: 'hibrido', etiqueta: 'Datos de Nova + intenciones simuladas del kit',
    nombre: h.nombre, ciudad: h.ciudad, area: FAM_AREA[h.fam], sector: t.sector, rol: h.titulo, seniority: h.nivel, anos: h.anos, situacion,
    remoto: d.remoto && FAM_REMOTO.includes(h.fam), objetivos: objs, busca: t.busca, frustracion: t.frustracion, horas: d.horas, acepta: d.acepta,
    puedeAyudar: d.puedeAyudar.filter(o => o !== 'Invertir o asesorar a startups' || h.nivel === 'Senior'), mentoria: t.mentoria,
    trayectoria: t.trayectoria, etapas, skills: skillIds([h.titulo, ...dx.skills].join(' | ')),
    skillsNova: dx.skills, idiomas: dx.idiomas, experiencias: dx.experiencias, estudios: dx.estudios,
    nova: { profileId: h.id, empresaActual: h.empresa, abiertoATrabajar: h.openToWork, aviso: dx.aviso ?? null },
    donante: d.id, ajustes: t.ajustes,
  };
});

// ---- 4. Relaciones: heredadas por donante (solo tipos que no dependen de historial laboral o de estudios) y, aparte, coincidencias de empresa en Nova.
const porDonante = new Map(hibridos.map(h => [h.donante, h.id]));
const relaciones = rels.filter(([a, b, tipo]) => !NO_HEREDAR.includes(tipo) && porDonante.has(a) && porDonante.has(b))
  .map(([a, b, tipo, cercania, confianza]) => ({ a: porDonante.get(a), b: porDonante.get(b), tipo, cercania, confianza, via: [a, b] }));
const solapa = (x, y) => x.desde <= (y.hasta ?? '9999') && y.desde <= (x.hasta ?? '9999');
const inferidas = [];
for (let i = 0; i < hibridos.length; i++) for (let j = i + 1; j < hibridos.length; j++)
  for (const x of hibridos[i].experiencias) for (const y of hibridos[j].experiencias)
    if (norm(x.empresa) === norm(y.empresa) && solapa(x, y) && !inferidas.some(r => r.a === hibridos[i].id && r.b === hibridos[j].id && r.empresa === x.empresa)) inferidas.push({ a: hibridos[i].id, b: hibridos[j].id, empresa: x.empresa, nota: 'coincidieron en la misma empresa según Nova; no consta que se conozcan' });

fs.writeFileSync(`${D}${CIUDAD}.json`, JSON.stringify({ generado: new Date().toISOString(), modelo: MODEL, etiqueta: 'Datos de Nova + intenciones simuladas del kit', hibridos, relaciones, relacionesInferidas: inferidas }, null, 1));
console.log(JSON.stringify({ hibridos: hibridos.length, relacionesHeredadas: relaciones.length, coincidenciasEmpresa: inferidas.length }));
