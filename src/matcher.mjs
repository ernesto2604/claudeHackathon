// Capa C: el emparejador. Código puro y determinista: misma entrada, mismo equipo.
// Claude no decide quién entra; solo redacta el porqué después (server.mjs /api/porque).
import { SENIORITY, CUBRE, plain } from './taxonomy.mjs';

export const PESOS_INICIALES = { rol: 30, complementariedad: 20, motivacion: 15, conexion: 15, reciprocidad: 20 };

// Índice de relaciones: vecinos por persona y datos de cada par.
export function indexRelaciones(relaciones) {
  const vecinos = new Map(), par = new Map();
  for (const [a, b, tipo, cercania, confianza] of relaciones) {
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!vecinos.has(x)) vecinos.set(x, new Set());
      vecinos.get(x).add(y);
    }
    par.set(a < b ? a + b : b + a, { tipo, cercania, confianza });
  }
  return { vecinos, par };
}

export function relacionEntre(idx, a, b) {
  const directa = idx.par.get(a < b ? a + b : b + a);
  if (directa) return { estado: 'conocidos', ...directa };
  const va = idx.vecinos.get(a) || new Set(), vb = idx.vecinos.get(b) || new Set();
  const comunes = [...va].filter(x => vb.has(x));
  return { estado: 'nueva', comunes };
}

const skillIds = p => new Set(p.skills.map(s => s.id));

// Filtros duros. Devuelve null si pasa, o el motivo si no.
export function filtroDuro(p, rol, reto, opts = {}) {
  const ids = skillIds(p);
  if (!rol.imprescindibles.some(s => ids.has(s))) return 'no tiene ninguna habilidad imprescindible del rol';
  if (!reto.remoto && p.ciudad !== reto.ciudad && !p.remoto) return `está en ${p.ciudad || 'sin ciudad'} y el reto es presencial en ${reto.ciudad}`;
  if (p.horas < 2) return 'dedica menos de 2 h al mes a su red (P16)';
  if (opts.soloAceptan !== false && !p.acepta) return 'no aceptó participar (P19)';
  return null;
}

export function encajeRol(p, rol) {
  const ids = skillIds(p);
  const cubre = l => l.length ? l.filter(s => ids.has(s)).length / l.length : 1;
  const d = Math.abs(SENIORITY.indexOf(p.seniority) - SENIORITY.indexOf(rol.nivel));
  const nivel = rol.nivel && SENIORITY.includes(p.seniority) ? Math.max(0, 1 - d / 3) : 0.5;
  return 0.6 * cubre(rol.imprescindibles) + 0.25 * cubre(rol.deseables) + 0.15 * nivel;
}

export function motivacion(p, reto, otrosRoles = []) {
  const ofrece = reto.ofrece || [];
  const comunes = ofrece.filter(o => p.objetivos.includes(o));
  let m = Math.min(1, comunes.length / Math.min(2, ofrece.length || 1)) * 0.8;
  // P11: si lo que busca menciona algún rol con el que trabajará, suma.
  const busca = plain(p.busca);
  const menciona = otrosRoles.find(r => plain(r.titulo).split(/\W+/).some(w => w.length > 4 && busca.includes(w)));
  if (menciona) m += 0.2;
  return { valor: Math.min(1, m), comunes, menciona: menciona?.titulo || null };
}

function complementariedad(miembros, reto) {
  const todas = [...new Set(reto.roles.flatMap(r => r.imprescindibles))];
  const union = new Set(miembros.flatMap(m => m.persona.skills.map(s => s.id)));
  const cobertura = todas.length ? todas.filter(s => union.has(s)).length / todas.length : 1;
  const areas = new Set(miembros.map(m => m.persona.area)).size / miembros.length;
  return 0.6 * cobertura + 0.4 * areas;
}

// Lo que `a` puede ofrecer (P22) y `b` busca (P10), según la correspondencia CUBRE.
export function lesOfrece(a, b) {
  const out = [];
  for (const o of a.puedeAyudar || []) {
    const cubre = (CUBRE[o] || []).filter(n => (b.objetivos || []).includes(n));
    if (cubre.length) out.push({ ofrece: o, cubre });
  }
  return out;
}

// Reciprocidad: de lo que busca cada miembro (P10) y que alguna oferta (P22) podría cubrir, qué parte
// cubren sus compañeros. Media entre miembros. Los objetivos que ninguna oferta cubre no cuentan.
const CUBRIBLES = new Set(Object.values(CUBRE).flat());
function reciprocidad(miembros) {
  const partes = [];
  for (const b of miembros) {
    const metas = (b.persona.objetivos || []).filter(o => CUBRIBLES.has(o));
    if (!metas.length) continue;
    const cubiertas = new Set(miembros.filter(a => a !== b).flatMap(a => lesOfrece(a.persona, b.persona).flatMap(x => x.cubre)));
    partes.push(metas.filter(o => cubiertas.has(o)).length / metas.length);
  }
  return partes.length ? partes.reduce((x, y) => x + y, 0) / partes.length : 0;
}

function conexion(miembros, idx) {
  const pares = [];
  for (let i = 0; i < miembros.length; i++) for (let j = i + 1; j < miembros.length; j++) {
    const a = miembros[i].persona.id, b = miembros[j].persona.id;
    const r = relacionEntre(idx, a, b);
    pares.push({ a, b, ...r, valor: r.estado === 'conocidos' ? 0 : r.comunes.length ? 1 : 0.75 });
  }
  return { valor: pares.length ? pares.reduce((s, p) => s + p.valor, 0) / pares.length : 1, pares };
}

// Forma el mejor equipo: candidatos filtrados por rol, top-K por rol y búsqueda exhaustiva de combinaciones.
export function formarEquipo(reto, personas, idx, pesos = PESOS_INICIALES, opts = {}) {
  const K = opts.k ?? 6;
  const fijos = opts.fijos || {}; // { rolId: personaId } para meter a un usuario real en su rol
  const total = Object.keys(PESOS_INICIALES).reduce((a, k) => a + (pesos[k] ?? 0), 0) || 1;
  const w = Object.fromEntries(Object.keys(PESOS_INICIALES).map(k => [k, (pesos[k] ?? 0) / total]));

  const porRol = reto.roles.map(rol => {
    const otros = reto.roles.filter(r => r.id !== rol.id);
    const evalua = p => ({ persona: p, rol, encaje: encajeRol(p, rol), motiv: motivacion(p, reto, otros) });
    if (fijos[rol.id]) return { rol, candidatos: [evalua(personas.find(p => p.id === fijos[rol.id]))], descartados: [] };
    const descartados = [], candidatos = [];
    for (const p of personas) {
      if (Object.values(fijos).includes(p.id)) continue;
      const motivo = filtroDuro(p, rol, reto, opts);
      if (motivo) { if (p.skills.some(s => rol.imprescindibles.includes(s.id))) descartados.push({ persona: p, motivo }); continue; }
      candidatos.push(evalua(p));
    }
    const ind = c => w.rol * c.encaje + w.motivacion * c.motiv.valor;
    candidatos.sort((a, b) => ind(b) - ind(a) || a.persona.id.localeCompare(b.persona.id));
    return { rol, candidatos: candidatos.slice(0, K), totalCandidatos: candidatos.length, descartados };
  });

  let mejor = null;
  const huecos = porRol.filter(r => !r.candidatos.length).map(r => r.rol);
  const conCand = porRol.filter(r => r.candidatos.length);
  const combina = (i, elegidos) => {
    if (i === conCand.length) {
      if (!elegidos.length) return;
      const rol = elegidos.reduce((s, m) => s + m.encaje, 0) / elegidos.length;
      const mot = elegidos.reduce((s, m) => s + m.motiv.valor, 0) / elegidos.length;
      const comp = complementariedad(elegidos, reto);
      const con = conexion(elegidos, idx);
      const desglose = { rol, complementariedad: comp, motivacion: mot, conexion: con.valor, reciprocidad: reciprocidad(elegidos) };
      const puntuacion = Object.keys(w).reduce((s, k) => s + w[k] * desglose[k], 0);
      if (!mejor || puntuacion > mejor.puntuacion + 1e-9) mejor = { miembros: [...elegidos], desglose, puntuacion, pares: con.pares };
      return;
    }
    for (const c of conCand[i].candidatos) {
      if (elegidos.some(e => e.persona.id === c.persona.id)) continue;
      elegidos.push(c); combina(i + 1, elegidos); elegidos.pop();
    }
  };
  combina(0, []);
  return { ...(mejor || { miembros: [], desglose: null, puntuacion: 0, pares: [] }), huecos, porRol, pesos: w };
}

// Para la pantalla del usuario: su mejor rol en un reto, o lo que le falta.
export function encajeUsuario(usuario, reto, opts = {}) {
  const otrosDe = rol => reto.roles.filter(r => r.id !== rol.id);
  const filas = reto.roles.map(rol => {
    const motivo = filtroDuro(usuario, rol, reto, { ...opts, soloAceptan: false });
    const ids = skillIds(usuario);
    const faltan = rol.imprescindibles.filter(s => !ids.has(s));
    return { rol, motivo, faltan, encaje: encajeRol(usuario, rol), motiv: motivacion(usuario, reto, otrosDe(rol)) };
  });
  filas.sort((a, b) => (!!a.motivo - !!b.motivo) || (b.encaje + 0.5 * b.motiv.valor) - (a.encaje + 0.5 * a.motiv.valor));
  return filas[0];
}
