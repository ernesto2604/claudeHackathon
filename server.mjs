// Servidor local: sirve la app y hace de puente con la API de Anthropic y el MCP de Nova.
// La clave y el token nunca llegan al navegador.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { generarReto, validarReto, redactarPorque, turnoSala, generarFichas, validarFichas } from './src/claude.mjs';
import * as nova from './src/nova.mjs';
import { OFRECES } from './src/taxonomy.mjs';

const PORT = Number(process.env.PORT) || 3000;
const root = new URL('./', import.meta.url);
const STORE = new URL('data/store.json', root);
const db = existsSync(STORE) ? JSON.parse(readFileSync(STORE, 'utf8')) : {};
for (const k of ['usuarios', 'retos', 'salas', 'fichas', 'invitaciones', 'invitacionesRetos', 'porques']) db[k] ??= {};
const hibridos = existsSync(new URL('data/hibridos.json', root)) ? JSON.parse(readFileSync(new URL('data/hibridos.json', root), 'utf8')).personas : [];
const idsKit = new Set([...JSON.parse(readFileSync(new URL('data/personas.json', root), 'utf8')), ...hibridos].map(p => p.id));
const guardar = () => writeFileSync(STORE, JSON.stringify(db, null, 1));
const stats = JSON.parse(readFileSync(new URL('data/stats.json', root)));

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const PUBLICOS = [/^\/$/, /^\/(app\.js|styles\.css)$/, /^\/src\/(taxonomy|matcher)\.mjs$/, /^\/data\/(personas|relaciones|stats|hibridos)\.json$/];

const ahora = () => new Date().toISOString();
const texto = (v, max = 4000) => String(v ?? '').slice(0, max);

const rutas = {
  'GET /api/estado': async () => ({ claude: !!process.env.ANTHROPIC_API_KEY, modelo: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5', nova: nova.estado(), stats }),
  'GET /api/db': async () => db,

  'POST /api/usuarios': async b => {
    const id = b.id && db.usuarios[b.id] ? b.id : 'U-' + randomUUID().slice(0, 6);
    const u = {
      id, real: true, nombre: texto(b.nombre, 60), ciudad: texto(b.ciudad, 60), remoto: !!b.remoto, area: texto(b.area, 60), rol: texto(b.rol, 80),
      seniority: texto(b.seniority, 20), objetivos: (b.objetivos || []).map(o => texto(o, 60)), busca: texto(b.busca, 400),
      horas: Number(b.horas) || 0, acepta: !!b.acepta,
      puedeAyudar: (b.puedeAyudar || []).filter(o => OFRECES.includes(o)), mentoria: texto(b.mentoria, 300), skills: (b.skills || []).map(s => ({ id: texto(s, 30), fuente: 'lo que declaraste' })), creado: db.usuarios[id]?.creado || ahora(),
    };
    if (!u.nombre || !u.acepta) throw Object.assign(new Error('Falta el nombre o el consentimiento'), { status: 400 });
    if (!u.puedeAyudar.length) throw Object.assign(new Error('Elige al menos una cosa que puedas ofrecer'), { status: 400 });
    db.usuarios[id] = u; guardar(); return u;
  },

  'POST /api/retos': async b => {
    const perfil = {
      empresa: texto(b.empresa, 80), rol: texto(b.rol, 120), imprescindibles: b.imprescindibles || [], deseables: b.deseables || [],
      nivel: texto(b.nivel, 20), sector: texto(b.sector, 80), ciudad: texto(b.ciudad, 60), remoto: !!b.remoto,
    };
    if (!perfil.rol || !perfil.imprescindibles.length) throw Object.assign(new Error('Indica el rol y al menos una habilidad imprescindible'), { status: 400 });
    let r = await generarReto(perfil), errores = validarReto(r.data, perfil), intentos = 1;
    if (errores.length) { r = await generarReto(perfil, errores.join('; ')); errores = validarReto(r.data, perfil); intentos = 2; }
    const reto = {
      ...r.data, id: 'T-' + randomUUID().slice(0, 6), ficticio: true, perfil, ciudad: perfil.ciudad, remoto: perfil.remoto, creado: ahora(),
      roles: r.data.roles.map((x, i) => ({ ...x, id: 'r' + (i + 1) })), validacion: { errores, intentos }, uso: r.uso,
    };
    reto.tareas = reto.tareas.map(t => ({ ...t, rolId: reto.roles.find(x => x.titulo === t.rol)?.id }));
    db.retos[reto.id] = reto; guardar(); return reto;
  },

  'POST /api/porque': async b => {
    const reto = db.retos[b.retoId];
    if (!reto) throw Object.assign(new Error('Reto no encontrado'), { status: 404 });
    // Misma explicación para el mismo reto y el mismo equipo: se guarda y no se vuelve a pagar a Claude.
    const clave = createHash('sha1').update(reto.id + JSON.stringify(b.hechos)).digest('hex').slice(0, 16);
    if (db.porques[clave]) return { ...db.porques[clave], cacheado: true };
    const r = await redactarPorque(reto, b.hechos);
    db.porques[clave] = { ...r.data, uso: r.uso }; guardar();
    return db.porques[clave];
  },

  'POST /api/salas': async b => {
    const reto = db.retos[b.retoId];
    if (!reto) throw Object.assign(new Error('Reto no encontrado'), { status: 404 });
    const sala = { id: 'S-' + randomUUID().slice(0, 6), retoId: reto.id, equipo: b.equipo, historial: [], inicio: ahora(), entregable: '', cerrada: false };
    db.salas[sala.id] = sala; guardar(); return sala;
  },

  'POST /api/salas/:id/mensaje': async (b, id) => {
    const sala = db.salas[id];
    if (!sala || sala.cerrada) throw Object.assign(new Error('Sala no disponible'), { status: 404 });
    const nuevo = m => { const x = { id: 'm' + (sala.historial.length + 1), hora: ahora(), ...m }; sala.historial.push(x); return x; };
    const enviados = [];
    if (b.texto) enviados.push(nuevo({ autor: texto(b.autor, 20), texto: texto(b.texto, 2000) }));
    if (b.entregable !== undefined) sala.entregable = texto(b.entregable, 8000);
    const r = await turnoSala(db.retos[sala.retoId], sala.equipo, sala.historial);
    for (const m of r.data.mensajes) enviados.push(nuevo({ autor: m.autor, texto: m.texto, ia: true }));
    guardar(); return { mensajes: enviados, uso: r.uso };
  },

  'POST /api/salas/:id/cerrar': async (b, id) => {
    const sala = db.salas[id];
    if (!sala) throw Object.assign(new Error('Sala no encontrada'), { status: 404 });
    if (b.entregable !== undefined) sala.entregable = texto(b.entregable, 8000);
    const reto = db.retos[sala.retoId];
    const r = await generarFichas(reto, sala.equipo, sala.historial, sala.entregable);
    const descartadas = validarFichas(r.data.fichas, sala.historial);
    const fichas = r.data.fichas.map(f => {
      const m = sala.equipo.find(x => x.id === f.id);
      return { ...f, fichaId: 'F-' + randomUUID().slice(0, 6), salaId: id, retoId: reto.id, retoTitulo: reto.titulo, nombre: m.nombre, rol: m.rolTitulo, simulado: m.simulado, visible: false, creada: ahora() };
    });
    for (const f of fichas) db.fichas[f.fichaId] = f;
    sala.cerrada = true; guardar();
    return { fichas, descartadas, uso: r.uso };
  },

  'PATCH /api/fichas/:id': async (b, id) => {
    const f = db.fichas[id];
    if (!f) throw Object.assign(new Error('Ficha no encontrada'), { status: 404 });
    f.visible = !!b.visible; guardar(); return f;
  },

  // Confirmación opcional de una frase de la ficha por un compañero real de esa sala (como las validaciones de LinkedIn).
  // Claves: h0, h1… (qué hizo), s0, s1… (habilidades), c (qué complementó). Vuelve a pulsar para quitarla.
  'POST /api/fichas/:id/confirmar': async (b, id) => {
    const f = db.fichas[id];
    if (!f) throw Object.assign(new Error('Ficha no encontrada'), { status: 404 });
    const sala = db.salas[f.salaId];
    const por = texto(b.por, 40), claim = texto(b.claim, 10);
    const m = claim.match(/^(?:([hs])(\d+)|(c))$/), tipo = m?.[1] || m?.[3], n = Number(m?.[2]);
    const valida = (tipo === 'h' && n < f.hizo.length) || (tipo === 's' && n < f.habilidades.length) || tipo === 'c';
    if (!valida) throw Object.assign(new Error('Frase no válida'), { status: 400 });
    if (f.simulado) throw Object.assign(new Error('Las fichas de personas ficticias no se confirman'), { status: 400 });
    if (por === f.id) throw Object.assign(new Error('No puedes confirmar tu propia ficha'), { status: 400 });
    if (!db.usuarios[por] || !sala?.equipo.some(m => m.id === por && !m.simulado)) throw Object.assign(new Error('Solo confirman compañeros reales de ese reto'), { status: 403 });
    const c = (f.confirmaciones ??= {});
    const lista = (c[claim] ??= []);
    c[claim] = lista.includes(por) ? lista.filter(x => x !== por) : [...lista, por];
    if (!c[claim].length) delete c[claim];
    guardar(); return f;
  },

  // La empresa invita a un perfil a un rol del reto. Un usuario real la ve en su pantalla y responde;
  // una persona ficticia del kit no puede responder, así que queda como invitación simulada.
  'POST /api/invitaciones': async b => {
    const reto = db.retos[b.retoId];
    if (!reto) throw Object.assign(new Error('Reto no encontrado'), { status: 404 });
    const rol = reto.roles.find(r => r.id === b.rolId);
    if (!rol) throw Object.assign(new Error('Rol no encontrado en el reto'), { status: 400 });
    const real = !!db.usuarios[b.personaId];
    if (!real && !idsKit.has(b.personaId)) throw Object.assign(new Error('Persona no encontrada'), { status: 404 });
    const previa = Object.values(db.invitacionesRetos).find(i => i.retoId === reto.id && i.personaId === b.personaId);
    if (previa) return previa;
    const inv = { id: 'V-' + randomUUID().slice(0, 6), retoId: reto.id, retoTitulo: reto.titulo, empresa: reto.perfil.empresa, rolId: rol.id, rolTitulo: rol.titulo, personaId: b.personaId, real, estado: real ? 'pendiente' : 'simulada', creada: ahora() };
    db.invitacionesRetos[inv.id] = inv; guardar(); return inv;
  },

  'PATCH /api/invitaciones/:id': async (b, id) => {
    const inv = db.invitacionesRetos[id];
    if (!inv) throw Object.assign(new Error('Invitación no encontrada'), { status: 404 });
    if (!inv.real || inv.estado !== 'pendiente') throw Object.assign(new Error('Esta invitación ya no se puede responder'), { status: 400 });
    if (!['aceptada', 'rechazada'].includes(b.estado)) throw Object.assign(new Error('Estado no válido'), { status: 400 });
    inv.estado = b.estado; inv.respondida = ahora(); guardar(); return inv;
  },

  'GET /api/nova/creditos': async () => nova.llamar('credits_get'),
  'POST /api/nova/buscar': async b => {
    const mensaje = texto(b.mensaje, 500);
    if (!mensaje) throw Object.assign(new Error('Falta la descripción de la búsqueda'), { status: 400 });
    return nova.buscarExternos(mensaje, Math.min(Number(b.limite) || 8, 20));
  },
  // "Invitar" solo deja constancia local. No se envía nada a nadie.
  'POST /api/nova/invitar': async b => {
    const inv = { id: 'I-' + randomUUID().slice(0, 6), perfilId: texto(b.perfilId, 200), nombre: texto(b.nombre, 60), retoId: texto(b.retoId, 20), rol: texto(b.rol, 80), estado: 'preparada, no enviada', creada: ahora() };
    db.invitaciones[inv.id] = inv; guardar(); return inv;
  },
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type }); res.end(Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body)); };
  if (url.pathname.startsWith('/api/')) {
    const partes = url.pathname.split('/');
    const clave = Object.keys(rutas).find(k => {
      const [m, p] = k.split(' '); const pp = p.split('/');
      return m === req.method && pp.length === partes.length && pp.every((s, i) => s.startsWith(':') || s === partes[i]);
    });
    if (!clave) return send(404, { error: 'Ruta no encontrada' });
    const id = clave.split(' ')[1].split('/').findIndex(s => s.startsWith(':'));
    try {
      let raw = ''; for await (const c of req) raw += c;
      const body = raw ? JSON.parse(raw) : {};
      send(200, await rutas[clave](body, id > 0 ? decodeURIComponent(partes[id]) : undefined));
    } catch (e) {
      console.error(clave, e.message);
      send(e.status || 502, { error: e.message });
    }
    return;
  }
  if (!PUBLICOS.some(r => r.test(url.pathname))) return send(404, 'No encontrado', 'text/plain');
  const file = url.pathname === '/' ? 'public/index.html' : url.pathname.startsWith('/src/') || url.pathname.startsWith('/data/') ? url.pathname.slice(1) : 'public' + url.pathname;
  send(200, readFileSync(new URL(file, root)), TIPOS[extname(file)] || 'application/octet-stream');
}).listen(PORT, '127.0.0.1', () => console.log(`Retos de 2 horas en http://localhost:${PORT}`));
