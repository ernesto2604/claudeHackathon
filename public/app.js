import { SKILLS, OBJETIVOS, OFRECES, SENIORITY, skillLabel } from '/src/taxonomy.mjs';
import { indexRelaciones, relacionEntre, formarEquipo, encajeUsuario, lesOfrece, PESOS_INICIALES } from '/src/matcher.mjs';
{
const $ = s => document.querySelector(s);
const main = $('#main');
const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = x => Math.round((x || 0) * 100);
const barra = (nombre, v, acc) => `<div class="fila"><span>${e(nombre)}</span><div class="bar${acc ? ' acc' : ''}"><i style="width:${pct(v)}%"></i></div><output>${pct(v)}</output></div>`;
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

const S = { personas: [], idx: null, stats: null, db: null, estado: null, pesos: (g => g && 'reciprocidad' in g ? g : { ...PESOS_INICIALES })(store.get('pesos')), soloAceptan: true, porque: {}, nova: {} };

async function api(path, body, method = body ? 'POST' : 'GET') {
  // Sin límite, una llamada colgada deja el círculo girando para siempre.
  const r = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(120_000) })
    .catch(err => { throw new Error(err.name === 'TimeoutError' ? 'Tardó más de 2 minutos. Revisa la terminal del servidor y vuelve a intentarlo.' : err.message); });
  const j = await r.json().catch(() => ({ error: `Respuesta no válida (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}
const refrescarDb = async () => { S.db = await api('/api/db'); };
const usuario = () => S.db?.usuarios[store.get('usuario')] || null;
const persona = id => S.personas.find(p => p.id === id) || S.db.usuarios[id];
const pool = () => [...S.personas, ...Object.values(S.db.usuarios)];

// Botón que muestra el tiempo real de espera mientras Claude o Nova responden.
async function conEspera(btn, zona, texto, fn) {
  if (btn) btn.disabled = true;
  const t0 = Date.now();
  zona.innerHTML = `<p class="espera">${e(texto)} <span>0 s</span></p>`;
  const tick = setInterval(() => { const s = zona.querySelector('.espera span'); if (s) s.textContent = Math.round((Date.now() - t0) / 1000) + ' s'; }, 500);
  try { return await fn(); }
  catch (err) { zona.innerHTML = `<p class="error" role="alert">${e(err.message)}</p>`; throw err; }
  finally { clearInterval(tick); if (btn) btn.disabled = false; }
}

// ---------------- Inicio ----------------
function vistaInicio() {
  const s = S.stats;
  const pasos = [
    ['La empresa describe un perfil', 'Rol, habilidades y nivel. No propone el tema.'],
    ['Claude crea el reto', 'Caso inventado de 2 horas, con una tarea por habilidad pedida.'],
    ['El código forma el equipo', `Encaje, motivación y conexión nueva según ${s.relaciones} relaciones del kit.`],
    ['Sala y ficha', 'Claude facilita. Cada persona se lleva una ficha con evidencia citada, privada por defecto.'],
  ];
  main.innerHTML = `
  <section class="hero">
    <p class="eyebrow">Hackathon Claude Community × Nova</p>
    <h1>Conocer gente <em>haciendo algo juntos</em></h1>
    <p class="lead">Nadie conecta de verdad con un mensaje en frío. Una empresa describe el perfil que busca, Claude inventa un reto de 2 horas y un algoritmo explicable junta a personas que no se conocen y se complementan.</p>
    <div class="roles">
      <a class="rol-card" href="#persona"><b>Soy profesional</b><span>Resuelve retos con gente nueva y llévate una ficha con evidencia de lo que hiciste.</span><i aria-hidden="true">→</i></a>
      <a class="rol-card" href="#empresa"><b>Soy empresa</b><span>Describe el perfil que buscas y mira cómo trabaja antes de contratar.</span><i aria-hidden="true">→</i></a>
    </div>
  </section>
  <section aria-labelledby="pq"><h2 id="pq" class="sec">El problema, con datos del kit</h2>
    <div class="kpis">
      <div class="kpi"><b>${s.buscanTrabajarJuntos}<small>/${s.personas}</small></b><span>buscan clientes, socios o cofundador (P10): cosas que se consiguen trabajando juntos</span></div>
      <div class="kpi"><b>${s.redBaja}<small>/${s.personas}</small></b><span>puntúan su red con 1 o 2 sobre 5 (P14)</span></div>
      <div class="kpi"><b>${s.confianza.No}<small>/${s.relaciones}</small></b><span>relaciones en las que no se atreverían a pedir un favor</span></div>
      <div class="kpi"><b>${s.pagarian}<small>/${s.personas}</small></b><span>pagarían algo de su bolsillo (P18)</span></div>
    </div>
  </section>
  <section aria-labelledby="co"><h2 id="co" class="sec">Cómo funciona</h2>
    <ol class="pasos">${pasos.map(([t, d]) => `<li><h3>${e(t)}</h3><p>${e(d)}</p></li>`).join('')}</ol>
  </section>
  <p class="marca nota">Datos: ${s.personas} personas, ${s.etapas} etapas laborales, ${s.empresas} empresas y ${s.relaciones} relaciones (${s.cercania['Débil']} débiles, ${s.cercania.Media} medias, ${s.cercania.Fuerte} fuerte), recalculadas al cargar el kit. Las habilidades se infieren del texto (${s.conSkills} de ${s.personas} tienen al menos una).</p>`;
}

// ---------------- Empresa ----------------
const DEMO = { empresa: 'Fintech de pagos (ejemplo)', rol: 'Senior Backend Engineer para pagos en tiempo real', imprescindibles: ['backend', 'cloud'], deseables: ['datos', 'pagos'], nivel: 'Senior', sector: 'Fintech / pagos', ciudad: 'Madrid', remoto: true };
const casillas = (name, sel) => SKILLS.map(s => `<label class="chip"><input type="checkbox" name="${name}" value="${s.id}" ${sel.includes(s.id) ? 'checked' : ''}>${e(s.label)}</label>`).join('');

function vistaEmpresa() {
  const retos = Object.values(S.db.retos).sort((a, b) => b.creado.localeCompare(a.creado));
  main.innerHTML = `<div class="cab"><h1>Retos creados</h1><a class="btn pri" href="#nuevo">+ Nuevo reto</a></div>
  ${retos.length ? `<ul class="lista">${retos.map(r => `<li><a href="#reto-${e(r.id)}"><b>${e(r.titulo)}</b></a> <span class="ficticio">Caso ficticio</span><div class="marca">${e(r.perfil.empresa)} · ${e(r.perfil.rol)} · ${r.roles.length} roles · ${e(new Date(r.creado).toLocaleDateString('es-ES'))}</div></li>`).join('')}</ul>` : '<p class="panel">Todavía no has creado ningún reto. <a href="#nuevo">Crea el primero</a>.</p>'}`;
}

function vistaNuevo() {
  const p = store.get('perfilEmpresa') || DEMO;
  main.innerHTML = `
  <h1>Describe el perfil que buscas</h1>
  <p class="marca">No escribes el reto: lo crea Claude a partir de este perfil y siempre es un caso ficticio.</p>
  <form id="fEmp" class="panel form">
    <fieldset><legend>1 · El puesto</legend>
      <div class="g2">
        <div><label for="emp">Empresa</label><input id="emp" name="empresa" value="${e(p.empresa)}"></div>
        <div><label for="rol">Rol que buscas</label><input id="rol" name="rol" required value="${e(p.rol)}"></div>
        <div><label for="niv">Nivel</label><select id="niv" name="nivel">${SENIORITY.map(s => `<option ${s === p.nivel ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div><label for="sec">Sector</label><input id="sec" name="sector" value="${e(p.sector)}"></div>
        <div><label for="ciu">Ciudad</label><input id="ciu" name="ciudad" value="${e(p.ciudad)}"></div>
        <div class="alinea"><label class="check"><input type="checkbox" name="remoto" ${p.remoto ? 'checked' : ''}> El reto puede hacerse en remoto</label></div>
      </div>
    </fieldset>
    <fieldset><legend>2 · Habilidades imprescindibles <span class="cuenta" id="cImp"></span></legend>
      <p class="marca">Cada una tendrá al menos una tarea en el reto y filtra a los candidatos.</p>
      <div class="chips" id="chImp">${casillas('imprescindibles', p.imprescindibles)}</div>
    </fieldset>
    <fieldset><legend>3 · Habilidades deseables <span class="cuenta" id="cDes"></span></legend>
      <div class="chips" id="chDes">${casillas('deseables', p.deseables)}</div>
    </fieldset>
    <div class="acciones"><button class="btn pri grande" id="gen">Generar reto con Claude</button><span class="marca">Tarda unos 15 s.</span></div>
    <div id="genZona"></div>
  </form>
`;
  // Una habilidad imprescindible no puede ser también deseable; los contadores se mantienen al día.
  const sync = () => {
    const imp = [...document.querySelectorAll('#chImp input:checked')].map(i => i.value);
    document.querySelectorAll('#chDes input').forEach(i => { const off = imp.includes(i.value); i.disabled = off; if (off) i.checked = false; i.closest('label').classList.toggle('off', off); });
    $('#cImp').textContent = imp.length ? `(${imp.length})` : '';
    $('#cDes').textContent = document.querySelectorAll('#chDes input:checked').length ? `(${document.querySelectorAll('#chDes input:checked').length})` : '';
  };
  $('#fEmp').addEventListener('change', sync); sync();
  $('#fEmp').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const perfil = { empresa: f.get('empresa'), rol: f.get('rol'), nivel: f.get('nivel'), sector: f.get('sector'), ciudad: f.get('ciudad'), remoto: f.get('remoto') === 'on', imprescindibles: f.getAll('imprescindibles'), deseables: f.getAll('deseables').filter(s => !f.getAll('imprescindibles').includes(s)) };
    store.set('perfilEmpresa', perfil);
    const reto = await conEspera($('#gen'), $('#genZona'), 'Claude está creando el reto…', () => api('/api/retos', perfil));
    await refrescarDb();
    location.hash = 'reto-' + reto.id;
  });
}

function bloqueReto(r) {
  const pedidas = [...r.perfil.imprescindibles, ...r.perfil.deseables];
  const bl = (t, c) => `<section class="bl"><h4>${t}</h4>${c}</section>`;
  const okRoles = r.roles.length >= 2 && r.roles.length <= 4;
  return `
  <div class="cab"><h1>${e(r.titulo)}</h1></div>
  <div class="chips meta"><span class="ficticio">Caso ficticio creado por Claude</span><span class="chip">${e(r.perfil.empresa)}</span><span class="chip">${e(r.perfil.rol)}</span><span class="chip">${r.remoto ? 'Remoto' : e(r.ciudad)}</span><span class="chip">${r.roles.length} roles · 2 h</span></div>
  <div class="g2 reto">
    <div class="panel">
      <p class="contexto">${e(r.contexto)}</p>
      ${bl('Objetivo', `<p>${e(r.objetivo)}</p>`)}
      ${bl('Entregable', `<p>${e(r.entregable)}</p>`)}
      ${bl('Restricciones', `<ul>${r.restricciones.map(x => `<li>${e(x)}</li>`).join('')}</ul>`)}
      ${bl('Ambigüedad para discutir', `<p>${e(r.ambiguedad)}</p>`)}
      ${bl('Qué se lleva quien lo resuelve', `<div class="chips">${r.ofrece.map(o => `<span class="chip">${e(o)}</span>`).join('')}</div>`)}
    </div>
    <div class="col">
      <div class="panel"><h3>Roles</h3>
        ${r.roles.map(x => `<div class="rolc"><b>${e(x.titulo)}</b> <span class="marca">· ${e(x.nivel)}</span><p class="marca">${e(x.responsabilidad)}</p><div class="chips">${x.imprescindibles.map(s => `<span class="chip acc">${e(skillLabel(s))}</span>`).join('')}${x.deseables.map(s => `<span class="chip">${e(skillLabel(s))}</span>`).join('')}</div></div>`).join('')}
      </div>
      <div class="panel"><h3>Tareas en 2 horas</h3>
        <ol class="tareas">${[...r.tareas].sort((a, b) => a.minuto - b.minuto).map(t => `<li><time>min ${t.minuto}</time><div><b>${e(t.titulo)}</b> · ${e(t.rol)}<br><span class="marca">${e(t.descripcion)} · pone a prueba: ${e(skillLabel(t.habilidad))}</span></div></li>`).join('')}</ol>
      </div>
      <details class="panel"><summary>Comprobación hecha por código · ${pedidas.every(s => r.tareas.some(t => t.habilidad === s)) && okRoles ? 'todo cubierto' : 'hay avisos'}</summary>
        <div class="chips">${pedidas.map(s => r.tareas.some(t => t.habilidad === s) ? `<span class="chip ok">Con tarea: ${e(skillLabel(s))}</span>` : `<span class="chip warn">Sin tarea: ${e(skillLabel(s))}</span>`).join('')}
        <span class="chip ${okRoles ? 'ok' : 'warn'}">${r.roles.length} roles (2-4)</span></div>
        ${r.validacion?.intentos > 1 ? `<p class="marca">El primer intento no pasó la comprobación; Claude lo corrigió en el segundo.</p>` : ''}
        <p class="marca">Generado con ${e(r.uso?.modelo || '')}.</p>
      </details>
    </div>
  </div>`;
}

// Etiqueta de origen. «Perfil del kit» = trayectoria real anonimizada del kit de Nova (nombre y empresas inventados,
// respuestas simuladas según el propio kit). No puede responder: en la sala lo interpreta Claude.
const TIP_KIT = 'Parte de la trayectoria real de una persona, anonimizada en el kit de Nova. El nombre y las empresas son inventados y sus respuestas están simuladas. En la sala lo interpreta Claude.';
const TIP_HIB = 'Perfil de demo: puesto, empresa, años y habilidades de un perfil anonimizado de Nova; objetivos, ofertas y textos de una persona simulada del kit, adaptados por Claude. En la sala lo interpreta Claude.';
const etiquetaPersona = p => p.real ? '<span class="chip ok">Usuario registrado</span>' : p.origen === 'hibrido' ? `<span class="chip sim" title="${e(TIP_HIB)}">Perfil híbrido · Nova + kit</span>` : `<span class="chip sim" title="${e(TIP_KIT)}">Perfil del kit · trayectoria real anonimizada</span>`;

// Qué se dan entre sí dos personas (P22 de uno cubre P10 del otro).
function intercambioChips(yo, otro) {
  const recibo = lesOfrece(otro, yo), doy = lesOfrece(yo, otro);
  const chip = (txt, acc) => `<span class="chip${acc ? ' acc' : ''}">${e(txt)}</span>`;
  return `<span class="chips">${recibo.map(x => chip(`Te ofrece: ${x.ofrece} (buscas: ${x.cubre.join(', ')})`, true)).join('')}${doy.map(x => chip(`Tú le ofreces: ${x.ofrece}`)).join('')}${recibo.length || doy.length ? '' : '<span class="marca">Sin intercambio directo entre vosotros</span>'}</span>`;
}

function hechosEquipo(r, eq) {
  return eq.miembros.map(m => ({
    id: m.persona.id, nombre: m.persona.nombre, simulado: !m.persona.real, rol: m.rol.titulo, rolActual: m.persona.rol,
    habilidadesQueCubre: m.persona.skills.filter(s => [...m.rol.imprescindibles, ...m.rol.deseables].includes(s.id)).map(s => `${skillLabel(s.id)} (inferido de ${s.fuente})`),
    // "Conocer gente en mi ciudad" solo cuenta si alguien del equipo vive en su ciudad.
    objetivosQueCumple: m.motiv.comunes.filter(o => o !== 'Conocer gente en mi ciudad' || eq.miembros.some(x => x !== m && x.persona.ciudad === m.persona.ciudad)),
    ciudad: m.persona.ciudad, busca: m.persona.busca, ofrece: m.persona.puedeAyudar || [], objetivos: m.persona.objetivos,
    intercambios: eq.miembros.filter(o => o !== m).map(o => ({ con: o.persona.nombre, teOfrece: lesOfrece(o.persona, m.persona), tuLeOfreces: lesOfrece(m.persona, o.persona) })),
    relaciones: eq.miembros.filter(o => o !== m).map(o => {
      const rel = relacionEntre(S.idx, m.persona.id, o.persona.id);
      return { con: o.persona.nombre, estado: rel.estado, ...(rel.estado === 'conocidos' ? { tipo: rel.tipo, cercania: rel.cercania } : { contactoEnComun: rel.comunes.map(id => persona(id)?.nombre).filter(Boolean) }) };
    }),
  }));
}

function relChip(eq, a, b) {
  const p = eq.pares.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  if (!p) return '';
  if (p.estado === 'conocidos') return `<span class="chip warn">Ya conoce a ${e(persona(a === p.a ? p.b : p.a).nombre)} (${e(p.tipo)}, ${e(p.cercania)})</span>`;
  const otro = persona(a === p.a ? p.b : p.a).nombre;
  return p.comunes.length ? `<span class="chip acc">Conexión nueva con ${e(otro)} · contacto en común: ${e(p.comunes.map(id => persona(id)?.nombre).join(', '))}</span>` : `<span class="chip acc">Conexión nueva con ${e(otro)}</span>`;
}

// Vista de la empresa: solo el reto que Claude ha creado a partir de su perfil. Nada del emparejador.
function vistaReto(id) {
  const r = S.db.retos[id];
  if (!r) return (main.innerHTML = '<p class="error">Reto no encontrado.</p>');
  // Perfiles más afines por rol: mismo cálculo del emparejador (encaje con el rol y motivación), solo quienes aceptaron participar.
  const porRol = formarEquipo(r, pool(), S.idx, S.pesos, { soloAceptan: true, k: 5 }).porRol;
  const invs = Object.values(S.db.invitacionesRetos).filter(i => i.retoId === r.id);
  const ESTADO_CORTO = { pendiente: 'Invitado · esperando', aceptada: 'Aceptó', rechazada: 'Rechazó', simulada: 'Invitación simulada' };
  const ESTADO = { pendiente: 'Invitación enviada · esperando respuesta', aceptada: 'Aceptó la invitación', rechazada: 'Rechazó la invitación', simulada: 'Invitación simulada · perfil del kit, no puede responder' };
  const iniciales = n => n.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  const tarjeta = (c, rol, i) => {
    const p = c.persona, inv = invs.find(x => x.personaId === p.id);
    const cubre = p.skills.filter(s => [...rol.imprescindibles, ...rol.deseables].includes(s.id));
    const falta = rol.imprescindibles.filter(s => !p.skills.some(x => x.id === s));
    return `<li class="cand">
      <div class="cand-cab"><span class="av" aria-hidden="true">${e(iniciales(p.nombre))}</span>
        <div><b>${e(p.nombre)}</b>${i === 0 ? ' <span class="mejor">Mejor encaje</span>' : ''}<div class="marca">${e(p.rol)}</div></div>
        <div class="pctg" title="Encaje con el rol"><b>${pct(c.encaje)}</b><small>%</small></div></div>
      <div class="marca">${e(p.ciudad)}${p.remoto ? ' · remoto' : ''} · ${e(p.seniority)} · ${p.real ? 'usuario registrado' : p.origen === 'hibrido' ? '<span title="' + e(TIP_HIB) + '">perfil híbrido</span>' : '<span title="' + e(TIP_KIT) + '">perfil del kit</span>'}</div>
      <div class="chips">${cubre.map(s => `<span class="chip acc">${e(skillLabel(s.id))}</span>`).join('')}${falta.map(s => `<span class="chip warn">Falta ${e(skillLabel(s))}</span>`).join('')}</div>
      ${barra('Motivación', c.motiv.valor)}
      ${c.motiv.comunes.length ? `<p class="marca">Busca: ${c.motiv.comunes.map(e).join(' · ')}</p>` : ''}
      <div class="cand-pie">${inv ? `<span class="chip ${inv.estado === 'aceptada' ? 'ok' : inv.estado === 'rechazada' ? 'warn' : ''}" title="${e(ESTADO[inv.estado] || '')}">${e(ESTADO_CORTO[inv.estado] || inv.estado)}</span>` : `<button class="btn" type="button" data-inv="${e(p.id)}" data-rol="${e(rol.id)}">Invitar</button>`}</div>
    </li>`;
  };
  main.innerHTML = bloqueReto(r) + `
  <h2 style="margin-top:40px">Perfiles recomendados</h2>
  <p class="marca">Los más afines a cada rol según el kit. Solo ves rol, ciudad, nivel y habilidades; el resto es privado. La invitación es personal: la persona la ve en su pantalla y decide si participa.</p>
  <div id="recs">${porRol.map(({ rol, candidatos, totalCandidatos }) => `<section class="rec">
    <div class="cab"><h3>${e(rol.titulo)} <span class="marca">· ${e(rol.nivel)}</span></h3><span class="marca">${totalCandidatos ?? candidatos.length} candidatos cumplen los filtros · se muestran ${candidatos.length}</span></div>
    ${candidatos.length ? `<ul class="cands">${candidatos.map((c, i) => tarjeta(c, rol, i)).join('')}</ul>` : '<p class="panel marca">Nadie del kit cumple los filtros de este rol. El Laboratorio permite buscar candidatos externos en Nova.</p>'}
  </section>`).join('')}</div>
  <div class="acciones"><a class="btn" href="#empresa">Volver a mis retos</a><button class="btn pri" id="verFichas" type="button">Ver fichas visibles de este reto</button></div>`;
  $('#verFichas').addEventListener('click', () => { store.set('dirReto', r.id); location.hash = 'directorio'; });
  $('#recs').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-inv]'); if (!b) return;
    b.disabled = true;
    try { await api('/api/invitaciones', { retoId: r.id, rolId: b.dataset.rol, personaId: b.dataset.inv }); await refrescarDb(); vistaReto(id); }
    catch (err) { b.textContent = err.message; b.disabled = false; }
  });
}

// ---------------- Laboratorio (herramienta interna: no es vista de profesional ni de empresa) ----------------
function vistaLab(id) {
  const retos = Object.values(S.db.retos).sort((a, b) => b.creado.localeCompare(a.creado));
  const r = S.db.retos[id];
  const aviso = '<p class="marca"><b>Laboratorio.</b> Herramienta interna para validar el emparejador y probar Nova. No la ve ningún profesional ni ninguna empresa.</p>';
  if (!r) {
    main.innerHTML = `<h1>Laboratorio</h1>${aviso}
    ${retos.length ? `<ul class="lista">${retos.map(x => `<li><a href="#laboratorio-${e(x.id)}"><b>${e(x.titulo)}</b></a> <span class="ficticio">Caso ficticio</span><div class="marca">${e(x.perfil.empresa)} · ${e(x.perfil.rol)} · ${x.roles.length} roles</div></li>`).join('')}</ul>` : '<p class="panel">Todavía no hay retos. Crea uno desde <a href="#empresa">Empresa</a>.</p>'}`;
    return;
  }
  main.innerHTML = `<div class="cab"><h1>Laboratorio · ${e(r.titulo)}</h1><a class="btn" href="#laboratorio">Todos los retos</a></div>${aviso}
  <h2 style="margin-top:24px">Equipo propuesto</h2>
  <p class="marca">Lo calcula el código del navegador con los pesos de abajo. Claude no elige a nadie: solo redacta el porqué.</p>
  <div class="g2">
    <div class="panel" id="pesos"></div>
    <div class="panel" id="equipo"></div>
  </div>
  <h2 style="margin-top:32px">Candidatos externos en Nova</h2>
  <p class="marca">Búsqueda en vivo en Nova Recruiter (staging). Los perfiles están anonimizados. «Preparar invitación» no envía nada a nadie.</p>
  <div class="panel" id="nova"></div>`;
  pintarPesos(r); pintarEquipo(r); pintarNova(r);
}

function pintarPesos(r) {
  const nombres = { rol: 'Encaje con el rol', complementariedad: 'Complementariedad', motivacion: 'Motivación (P10, P11)', conexion: 'Conexión nueva', reciprocidad: 'Reciprocidad (P22 ↔ P10)' };
  $('#pesos').innerHTML = `<h3>Pesos del emparejador</h3>
    ${Object.keys(nombres).map(k => `<label for="w-${k}">${nombres[k]}: <output id="o-${k}">${S.pesos[k]}</output></label><input type="range" id="w-${k}" min="0" max="60" value="${S.pesos[k]}">`).join('')}
    <label class="check"><input type="checkbox" id="acepta" ${S.soloAceptan ? 'checked' : ''}> Solo personas que aceptaron participar (P19 = Sí)</label>
    <div class="acciones"><button class="btn" id="reset" type="button">Volver a 30 / 20 / 15 / 15 / 20</button></div>
    <p class="marca">Filtros duros: al menos una habilidad imprescindible del rol, misma ciudad o remoto, 2 h o más al mes para su red (P16) y aceptación (P19).</p>`;
  for (const k of Object.keys(nombres)) $('#w-' + k).addEventListener('input', ev => { S.pesos[k] = Number(ev.target.value); $('#o-' + k).textContent = S.pesos[k]; store.set('pesos', S.pesos); pintarEquipo(r); });
  $('#acepta').addEventListener('change', ev => { S.soloAceptan = ev.target.checked; pintarEquipo(r); });
  $('#reset').addEventListener('click', () => { S.pesos = { ...PESOS_INICIALES }; store.set('pesos', S.pesos); pintarPesos(r); pintarEquipo(r); });
}

function pintarEquipo(r) {
  const eq = formarEquipo(r, pool(), S.idx, S.pesos, { soloAceptan: S.soloAceptan });
  S.equipoActual = eq;
  if (!eq.miembros.length) return ($('#equipo').innerHTML = '<p class="error">Ningún rol tiene candidatos con estos filtros. Prueba a quitar el filtro P19 o busca en Nova.</p>');
  $('#equipo').innerHTML = `
    <div class="cab"><h3>Puntuación del equipo</h3><span class="total">${pct(eq.puntuacion)}</span></div>
    ${barra('Encaje con el rol', eq.desglose.rol)}${barra('Complementariedad', eq.desglose.complementariedad)}${barra('Motivación', eq.desglose.motivacion)}${barra('Conexión nueva', eq.desglose.conexion, true)}${barra('Reciprocidad', eq.desglose.reciprocidad, true)}
    ${eq.miembros.map(m => `<div class="miembro">
      <div class="cab"><b>${e(m.persona.nombre)} · ${e(m.rol.titulo)}</b>${etiquetaPersona(m.persona)}</div>
      <div class="marca">${e(m.persona.id)} · ${e(m.persona.rol)} · ${e(m.persona.ciudad)} · ${e(m.persona.seniority)}</div>
      ${barra('Encaje rol', m.encaje)}${barra('Motivación', m.motiv.valor)}
      <div class="chips">${eq.miembros.filter(o => o !== m).map(o => relChip(eq, m.persona.id, o.persona.id)).join('')}</div>
      <div class="chips">${eq.miembros.filter(o => o !== m).flatMap(o => lesOfrece(m.persona, o.persona).map(x => `<span class="chip ok">Da a ${e(o.persona.nombre)}: ${e(x.ofrece)}</span>`)).join('') || '<span class="marca">No cubre lo que buscan sus compañeros</span>'}</div>
      <p class="evid" id="pq-${e(m.persona.id)}">${S.porque[r.id + m.persona.id] ? e(S.porque[r.id + m.persona.id].porQue) : ''}</p>
    </div>`).join('')}
    ${eq.huecos.map(h => `<p class="error">Sin candidatos en el kit para «${e(h.titulo)}»: busca en Nova abajo.</p>`).join('')}
    <div class="acciones"><button class="btn pri" id="porque" type="button">Claude redacta el porqué</button></div><div id="pqZona"></div>`;
  $('#porque').addEventListener('click', async () => {
    const res = await conEspera($('#porque'), $('#pqZona'), 'Claude redacta el porqué…', () => api('/api/porque', { retoId: r.id, hechos: hechosEquipo(r, eq) }));
    for (const p of res.personas) S.porque[r.id + p.id] = p;
    pintarEquipo(r);
    $('#pqZona').innerHTML = `<p><b>${e(res.resumen)}</b></p><p class="marca">Redactado por ${e(res.uso.modelo)} a partir de los hechos calculados.</p>`;
  });
}

function pintarNova(r) {
  const eq = S.equipoActual;
  const debil = r.roles.map(rol => ({ rol, m: eq.miembros.find(x => x.rol.id === rol.id) })).sort((a, b) => (a.m?.encaje ?? -1) - (b.m?.encaje ?? -1))[0].rol;
  const msg = `${debil.titulo}, nivel ${debil.nivel}, ${r.remoto ? 'en España (remoto)' : 'en ' + r.ciudad}, con ${debil.imprescindibles.map(skillLabel).join(' y ')}`;
  $('#nova').innerHTML = `<p>Rol con menos cobertura en el kit: <b>${e(debil.titulo)}</b>.</p>
    <label for="novaMsg">Búsqueda (lenguaje natural, la interpreta el agente de Nova)</label><input id="novaMsg" value="${e(msg)}">
    <div class="acciones"><button class="btn pri" id="novaBtn" type="button">Buscar en Nova (gasta 1 ejecución)</button></div><div id="novaRes">${S.nova[r.id] || ''}</div>`;
  $('#novaBtn').addEventListener('click', async () => {
    const res = await conEspera($('#novaBtn'), $('#novaRes'), 'Nova está buscando…', () => api('/api/nova/buscar', { mensaje: $('#novaMsg').value, limite: 8 }));
    S.nova[r.id] = `<p class="marca">${e(res.explicacion)} · búsqueda ${e(res.searchId)} · ${e(res.total)} resultados en total; se muestran ${res.perfiles.length}.</p>
      <ul class="lista">${res.perfiles.map(p => `<li><div class="cab"><b>${e(p.nombre)} · ${e(p.titulo)}</b><span class="chip">${e(p.match)} % match Nova</span></div>
        <div class="marca">${e(p.ciudad)} · ${e(p.anos)} años · ${e(p.ultimo)}${p.abierto ? ' · abierto a oportunidades' : ''}</div>
        <button class="btn" type="button" data-inv="${e(p.id)}" data-nom="${e(p.nombre)}">Preparar invitación (no se envía)</button></li>`).join('')}</ul>`;
    $('#novaRes').innerHTML = S.nova[r.id];
  });
  $('#novaRes').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-inv]'); if (!b) return;
    b.disabled = true;
    try { await api('/api/nova/invitar', { perfilId: b.dataset.inv, nombre: b.dataset.nom, retoId: r.id, rol: debil.titulo }); b.textContent = 'Invitación preparada · no enviada'; }
    catch (err) { b.textContent = err.message; b.disabled = false; }
  });
}

// ---------------- Profesional ----------------
function vistaPersona() {
  const u = usuario();
  if (!u || location.hash === '#perfil') return vistaRegistro(u);
  const retos = Object.values(S.db.retos).map(r => ({ r, f: encajeUsuario(u, r) })).sort((a, b) => (!!a.f.motivo - !!b.f.motivo) || (b.f.encaje + 0.5 * b.f.motiv.valor) - (a.f.encaje + 0.5 * a.f.motiv.valor));
  const fichas = Object.values(S.db.fichas).filter(f => f.id === u.id);
  const invs = Object.values(S.db.invitacionesRetos).filter(i => i.personaId === u.id).sort((a, b) => b.creada.localeCompare(a.creada));
  const ESTADO = { pendiente: '', aceptada: 'Aceptada', rechazada: 'Rechazada' };
  main.innerHTML = `
  <div class="cab"><h1>Hola, ${e(u.nombre)}</h1><a class="btn" href="#perfil">Editar perfil</a></div>
  <p class="marca">${e(u.rol)} · ${e(u.ciudad)}${u.remoto ? ' · remoto' : ''} · ${u.skills.map(s => e(skillLabel(s.id))).join(', ')}</p>
  ${(u.puedeAyudar || []).length ? '' : '<p class="error" role="alert">Falta lo que puedes ofrecer. Sin eso el emparejador no sabe qué aportas a los demás. <a href="#perfil">Completar mi perfil</a></p>'}
  ${invs.length ? `<h2 style="margin-top:20px">Te han invitado</h2><p class="marca">Una empresa te ha recomendado para un reto. Tú decides si participas.</p>
  <ul class="lista" id="invs">${invs.map(i => `<li>
    <div class="cab"><b>${e(i.retoTitulo)}</b><span class="ficticio">Caso ficticio</span></div>
    <p class="marca">De ${e(i.empresa)} · para el rol «${e(i.rolTitulo)}»</p>
    ${i.estado === 'pendiente' ? `<div class="acciones"><button class="btn pri" type="button" data-resp="aceptada" data-id="${e(i.id)}">Aceptar</button><button class="btn" type="button" data-resp="rechazada" data-id="${e(i.id)}">Rechazar</button></div>`
    : `<p class="evid">${e(ESTADO[i.estado] || i.estado)}</p>${i.estado === 'aceptada' ? `<a class="btn" href="#mi-${e(i.retoId)}">Ver el reto</a>` : ''}`}
  </li>`).join('')}</ul>` : ''}
  <h2>Tus retos, ordenados por encaje</h2>
  ${retos.length ? `<ul class="lista">${retos.map(({ r, f }) => `<li>
    <div class="cab"><a href="#mi-${e(r.id)}"><b>${e(r.titulo)}</b></a><span class="ficticio">Caso ficticio</span></div>
    ${f.motivo ? `<p class="marca">El más cercano para ti es «${e(f.rol.titulo)}», pero ${e(f.motivo)}.${f.faltan.length ? ' Te falta: ' + f.faltan.map(s => e(skillLabel(s))).join(', ') + '.' : ''}</p>`
    : `<p class="marca">Tu rol: <b>${e(f.rol.titulo)}</b>${f.faltan.length ? ' · te falta ' + f.faltan.map(s => e(skillLabel(s))).join(', ') : ''}</p>${barra('Encaje', f.encaje)}${barra('Motivación', f.motiv.valor)}`}
  </li>`).join('')}</ul>` : '<p class="panel">Todavía no hay retos. Crea uno desde <a href="#empresa">Empresa</a>.</p>'}
  ${fichas.length ? `<h2 style="margin-top:28px">Tus fichas</h2><ul class="lista">${fichas.map(f => `<li><a href="#fichas-${e(f.salaId)}">${e(f.retoTitulo)}</a> · ${f.visible ? 'visible para empresas' : 'privada'}</li>`).join('')}</ul>` : ''}`;
  $('#invs')?.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-resp]'); if (!b) return;
    b.disabled = true;
    try { await api('/api/invitaciones/' + b.dataset.id, { estado: b.dataset.resp }, 'PATCH'); await refrescarDb(); vistaPersona(); }
    catch (err) { b.textContent = err.message; b.disabled = false; }
  });
}

function vistaRegistro(u) {
  const v = u || { nombre: '', ciudad: 'Madrid', remoto: true, area: 'Tecnología', rol: '', seniority: 'Intermedio', skills: [], objetivos: [], busca: '', horas: 4, acepta: false, puedeAyudar: [], mentoria: '' };
  main.innerHTML = `
  <h1>${u ? 'Tu perfil' : 'Crea tu perfil'}</h1>
  <p class="marca">El mismo esquema que el kit, en corto. Antes del reto, tus compañeros ven tu nombre, rol y ciudad. Después, tu ficha solo si tú la haces visible.</p>
  <form id="fReg" class="panel">
    <div class="g2">
      <div><label for="n">Nombre</label><input id="n" name="nombre" required value="${e(v.nombre)}"></div>
      <div><label for="r">Rol actual</label><input id="r" name="rol" required value="${e(v.rol)}"></div>
      <div><label for="c">Ciudad</label><input id="c" name="ciudad" value="${e(v.ciudad)}"></div>
      <div><label for="a">Área</label><input id="a" name="area" value="${e(v.area)}"></div>
      <div><label for="s">Nivel</label><select id="s" name="seniority">${SENIORITY.map(x => `<option ${x === v.seniority ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div><label for="h">Horas al mes que dedicas a tu red</label><input id="h" name="horas" type="number" min="0" max="40" value="${e(v.horas)}"></div>
    </div>
    <label class="check"><input type="checkbox" name="remoto" ${v.remoto ? 'checked' : ''}> Puedo participar en remoto</label>
    <label>Tus habilidades (3 a 6)</label><div class="chips">${SKILLS.map(s => `<label class="chip"><input type="checkbox" name="skills" value="${s.id}" ${v.skills.some(x => x.id === s.id) ? 'checked' : ''}>${e(s.label)}</label>`).join('')}</div>
    <label>Qué buscas (P10)</label><div class="chips">${OBJETIVOS.map(o => `<label class="chip"><input type="checkbox" name="objetivos" value="${e(o)}" ${v.objetivos.includes(o) ? 'checked' : ''}>${e(o)}</label>`).join('')}</div>
    <label for="b">Qué conexiones buscas (P11)</label><textarea id="b" name="busca">${e(v.busca)}</textarea>
    <label>Qué puedes ofrecer a otras personas (P22)</label><div class="chips">${OFRECES.map(o => `<label class="chip"><input type="checkbox" name="puedeAyudar" value="${e(o)}" ${(v.puedeAyudar || []).includes(o) ? 'checked' : ''}>${e(o)}</label>`).join('')}</div>
    <p class="marca">El emparejador junta a quien ofrece algo con quien lo busca. Elige al menos una.</p>
    <label for="m">Si mentorizas, ¿en qué? (P22b)</label><textarea id="m" name="mentoria">${e(v.mentoria || '')}</textarea>
    <label class="check"><input type="checkbox" name="acepta" required ${v.acepta ? 'checked' : ''}> Acepto participar en retos de 2 horas y que el emparejador use estos datos.</label>
    <div class="acciones"><button class="btn pri" id="gReg">Guardar y ver mis retos</button></div><div id="regZona"></div>
  </form>`;
  $('#fReg').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    if (f.getAll('skills').length < 3 || f.getAll('skills').length > 6) return ($('#regZona').innerHTML = '<p class="error" role="alert">Elige de 3 a 6 habilidades.</p>');
    if (!f.getAll('puedeAyudar').length) return ($('#regZona').innerHTML = '<p class="error" role="alert">Elige al menos una cosa que puedas ofrecer.</p>');
    const body = { id: u?.id, nombre: f.get('nombre'), rol: f.get('rol'), ciudad: f.get('ciudad'), area: f.get('area'), seniority: f.get('seniority'), horas: f.get('horas'), remoto: f.get('remoto') === 'on', skills: f.getAll('skills'), objetivos: f.getAll('objetivos'), busca: f.get('busca'), puedeAyudar: f.getAll('puedeAyudar'), mentoria: f.get('mentoria'), acepta: f.get('acepta') === 'on' };
    const nuevo = await conEspera($('#gReg'), $('#regZona'), 'Guardando…', () => api('/api/usuarios', body));
    store.set('usuario', nuevo.id); await refrescarDb();
    if (location.hash === '#persona') ruta(); else location.hash = 'persona'; // mismo hash no dispara hashchange
  });
}

// La pantalla clave: por qué tú, quiénes son tus compañeros y qué te llevas.
function vistaMiReto(id) {
  const u = usuario(), r = S.db.retos[id];
  if (!u || !r) return (location.hash = 'persona');
  const f = encajeUsuario(u, r);
  if (f.motivo) {
    main.innerHTML = `<h1>${e(r.titulo)}</h1><p class="panel">Todavía no encajas en este reto: ${e(f.motivo)}.${f.faltan.length ? ` Para el rol «${e(f.rol.titulo)}» te falta ${f.faltan.map(s => e(skillLabel(s))).join(', ')}.` : ''}</p><a class="btn" href="#persona">Volver a tus retos</a>`;
    return;
  }
  const eq = formarEquipo(r, pool(), S.idx, S.pesos, { fijos: { [f.rol.id]: u.id }, soloAceptan: S.soloAceptan });
  const yo = eq.miembros.find(m => m.persona.id === u.id);
  const otros = eq.miembros.filter(m => m !== yo);
  const pq = S.porque[r.id + u.id];
  main.innerHTML = `
  <div class="cab"><h1>${e(r.titulo)}</h1><span class="ficticio">Caso ficticio</span></div>
  <p class="marca">Tu rol: <b>${e(yo.rol.titulo)}</b> · ${eq.miembros.length} personas · unas 2 horas · ${r.remoto ? 'remoto' : e(r.ciudad)}</p>
  <div class="tres">
    <div class="panel"><h3>Por qué tú</h3>
      <p>${pq ? e(pq.porQue) : 'Cubres: ' + u.skills.filter(s => [...yo.rol.imprescindibles, ...yo.rol.deseables].includes(s.id)).map(s => e(skillLabel(s.id))).join(', ') + '.'}</p>
      ${barra('Encaje con el rol', yo.encaje)}</div>
    <div class="panel"><h3>Tus compañeros</h3>
      ${otros.map(o => `<p><b>${e(o.persona.nombre)}</b> · ${e(o.rol.titulo)} ${etiquetaPersona(o.persona)}<br><span class="marca">${e(o.persona.rol)}, ${e(o.persona.ciudad)}</span><br>${relChip(eq, u.id, o.persona.id)}<br>${intercambioChips(u, o.persona)}</p>`).join('')}
      ${pq ? `<p class="evid">${e(pq.companeros)}</p>` : ''}</div>
    <div class="panel"><h3>Qué te llevas</h3>
      <p>${pq ? e(pq.queSeLleva) : 'Coincide con lo que buscas: ' + (hechosEquipo(r, eq).find(h => h.id === u.id).objetivosQueCumple.map(e).join(', ') || 'nada de lo que marcaste en P10') + '.'}</p>
      ${pq ? `<p class="evid"><b>Para romper el hielo:</b> ${e(pq.rompehielos)}</p>` : ''}</div>
  </div>
  <div id="pqZona"></div>
  <div class="acciones"><button class="btn pri" id="entrar">Entrar a la sala</button><a class="btn" href="#persona">Volver</a></div>`;
  if (!pq) (async () => {
    // La explicación se guarda en el servidor: la primera vez tarda unos segundos, las siguientes es inmediata.
    try {
      const res = await conEspera(null, $('#pqZona'), 'Claude redacta tu explicación…', () => api('/api/porque', { retoId: r.id, hechos: hechosEquipo(r, eq) }));
      for (const p of res.personas) S.porque[r.id + p.id] = p;
      if (location.hash === '#mi-' + id) vistaMiReto(id);
    } catch {
      // conEspera ya mostró el error; se ofrece reintentar sin recargar la página.
      const z = $('#pqZona');
      if (z && location.hash === '#mi-' + id) { z.insertAdjacentHTML('beforeend', '<button class="btn" id="reint" type="button">Reintentar</button>'); $('#reint').addEventListener('click', () => vistaMiReto(id)); }
    }
  })();
  $('#entrar').addEventListener('click', async () => {
    const equipo = eq.miembros.map(m => ({ id: m.persona.id, nombre: m.persona.nombre, rolTitulo: m.rol.titulo, simulado: !m.persona.real,
      ficha: m.persona.real ? undefined : { rol: m.persona.rol, seniority: m.persona.seniority, ciudad: m.persona.ciudad, trayectoria: m.persona.trayectoria, objetivos: m.persona.objetivos, busca: m.persona.busca, frustracion: m.persona.frustracion, mentoria: m.persona.mentoria } }));
    const sala = await conEspera($('#entrar'), $('#pqZona'), 'Abriendo la sala…', () => api('/api/salas', { retoId: r.id, equipo }));
    await refrescarDb(); location.hash = 'sala-' + sala.id;
  });
}

// ---------------- Sala ----------------
function vistaSala(id) {
  const sala = S.db.salas[id], r = sala && S.db.retos[sala.retoId], u = usuario();
  if (!sala || !u) return (location.hash = 'persona');
  if (sala.cerrada) return (location.hash = 'fichas-' + id);
  const nombre = a => a === 'facilitador' ? 'Claude · facilitador' : (sala.equipo.find(m => m.id === a)?.nombre || a) + (sala.equipo.find(m => m.id === a)?.simulado ? ' · perfil del kit, lo interpreta Claude' : '');
  const msgHtml = m => `<div class="msg ${m.autor === u.id ? 'yo' : m.autor === 'facilitador' ? 'fac' : ''}" id="${e(m.id)}"><small>${e(nombre(m.autor))} · ${e(m.id)}</small>${e(m.texto)}</div>`;
  main.innerHTML = `
  <div class="cab"><h1>${e(r.titulo)}</h1><span class="reloj" id="reloj"></span></div>
  <p class="marca">Sala con ${sala.equipo.length} personas: ${sala.equipo.map(m => `${e(m.nombre)} (${e(m.rolTitulo)}${m.simulado ? ', perfil del kit interpretado por Claude' : ''})`).join(', ')}. Claude facilita y da voz a los compañeros simulados.</p>
  <div class="g2">
    <div class="panel">
      <div class="chat" id="chat" aria-live="polite">${sala.historial.map(msgHtml).join('') || '<p class="marca">Preséntate y di por dónde empezarías.</p>'}</div>
      <form id="fMsg"><label for="txt">Tu mensaje</label><textarea id="txt" required placeholder="Escribe al equipo…"></textarea>
      <div class="acciones"><button class="btn pri" id="env">Enviar</button></div></form><div id="salaZona"></div>
    </div>
    <div class="panel">
      <p><b>Objetivo.</b> ${e(r.objetivo)}</p><p><b>Entregable.</b> ${e(r.entregable)}</p><p><b>Ambigüedad.</b> ${e(r.ambiguedad)}</p>
      <ol class="tareas">${[...r.tareas].sort((a, b) => a.minuto - b.minuto).map(t => `<li><time>min ${t.minuto}</time><div>${e(t.titulo)} · ${e(t.rol)}</div></li>`).join('')}</ol>
      <label for="ent">Entregable del equipo</label><textarea id="ent" style="min-height:160px">${e(sala.entregable)}</textarea>
      <div class="acciones"><button class="btn" id="cerrar" type="button">Terminar y generar fichas</button></div><div id="cierreZona"></div>
    </div>
  </div>`;
  const chat = $('#chat'); chat.scrollTop = chat.scrollHeight;
  const fin = new Date(sala.inicio).getTime() + 2 * 3600e3;
  const reloj = () => { const s = Math.max(0, Math.round((fin - Date.now()) / 1000)); const el = $('#reloj'); if (el) el.textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; else clearInterval(S.relojId); };
  clearInterval(S.relojId); reloj(); S.relojId = setInterval(reloj, 1000);
  $('#fMsg').addEventListener('submit', async ev => {
    ev.preventDefault();
    const texto = $('#txt').value.trim(); if (!texto) return;
    const res = await conEspera($('#env'), $('#salaZona'), 'El equipo responde…', () => api(`/api/salas/${id}/mensaje`, { autor: u.id, texto, entregable: $('#ent').value }));
    $('#salaZona').innerHTML = ''; $('#txt').value = '';
    if (!sala.historial.length) chat.innerHTML = '';
    sala.historial.push(...res.mensajes);
    chat.insertAdjacentHTML('beforeend', res.mensajes.map(msgHtml).join('')); chat.scrollTop = chat.scrollHeight;
  });
  $('#cerrar').addEventListener('click', async () => {
    await conEspera($('#cerrar'), $('#cierreZona'), 'Claude escribe las fichas con evidencia…', () => api(`/api/salas/${id}/cerrar`, { entregable: $('#ent').value }));
    await refrescarDb(); location.hash = 'fichas-' + id;
  });
}

// ---------------- Fichas y directorio ----------------
// Confirmación opcional de compañeros (como las validaciones de LinkedIn): suma, no es requisito.
// `viewer` es el id de quien mira la ficha; solo un compañero real de esa sala puede confirmar.
function fichaHtml(f, sala, editable, viewer) {
  const cita = id => (id === 'entregable' ? sala?.entregable : sala?.historial.find(m => m.id === id)?.texto) || id;
  const reales = (sala?.equipo || []).filter(m => !m.simulado && m.id !== f.id);
  const conf = f.confirmaciones || {};
  const puede = !f.simulado && viewer && reales.some(m => m.id === viewer);
  const marca = claim => {
    if (f.simulado || !reales.length) return '';
    const n = (conf[claim] || []).length, yo = (conf[claim] || []).includes(viewer);
    return `<span class="conf">${n ? `<span class="chip ok">Confirmado por ${n} de ${reales.length}</span>` : ''}${puede ? `<button class="btn" type="button" data-conf="${e(f.fichaId)}" data-claim="${e(claim)}" aria-pressed="${yo}">${yo ? 'Quitar mi confirmación' : 'Confirmo'}</button>` : ''}</span>`;
  };
  const quienes = new Set(Object.values(conf).flat());
  const resumen = f.simulado ? '' : !reales.length ? '<p class="marca">Sin compañeros reales en este reto: nadie puede confirmarla.</p>'
    : `<p class="marca">${quienes.size ? `Confirmaciones de ${quienes.size} de ${reales.length} compañeros reales (opcional)` : 'Sin confirmar todavía (la confirmación de compañeros es opcional)'}</p>`;
  return `<div class="panel">
    <div class="cab"><h3>${e(f.nombre)} · ${e(f.rol)}</h3>${f.simulado ? '<span class="ficticio">Ficha de ejemplo · perfil del kit interpretado por Claude</span>' : `<span class="chip ${f.visible ? 'ok' : ''}">${f.visible ? 'Visible para empresas' : 'Privada'}</span>`}</div>
    <p class="marca">Reto: ${e(f.retoTitulo)} (caso ficticio)</p>${resumen}
    <p><b>Qué hizo</b></p>${f.hizo.length ? f.hizo.map((h, i) => `<p>${e(h.accion)} ${marca('h' + i)}</p>${h.mensajes.map(id => `<p class="evid">${e(id)}: «${e(cita(id).slice(0, 180))}»</p>`).join('')}`).join('') : '<p class="marca">Sin evidencia suficiente en la conversación.</p>'}
    <p><b>Habilidades que se vieron</b></p>${f.habilidades.map((h, i) => `<p><span class="chip">${e(skillLabel(h.habilidad))}</span> «${e(h.cita)}» <span class="marca">(${h.mensajes.map(e).join(', ')})</span> ${marca('s' + i)}</p>`).join('') || '<p class="marca">Ninguna con evidencia.</p>'}
    <p><b>Qué complementó</b></p><p>${e(f.complemento)} ${marca('c')}</p>
    ${editable ? `<label class="check"><input type="checkbox" data-vis="${e(f.fichaId)}" ${f.visible ? 'checked' : ''}> Hacer mi ficha visible para empresas</label>` : ''}
  </div>`;
}

function vistaFichas(salaId) {
  const sala = S.db.salas[salaId], u = usuario();
  const fichas = Object.values(S.db.fichas).filter(f => f.salaId === salaId);
  main.innerHTML = `<h1>Fichas del reto</h1><p class="marca">Solo evidencia citada de la conversación. Sin puntuaciones por persona. La evidencia que no existe o que no es de esa persona se descarta por código.</p>
    <div class="grid" id="gridFichas">${fichas.map(f => fichaHtml(f, sala, u && f.id === u.id, u?.id)).join('')}</div>`;
  $('#gridFichas').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-conf]'); if (!b) return;
    b.disabled = true;
    try { await api(`/api/fichas/${b.dataset.conf}/confirmar`, { por: u.id, claim: b.dataset.claim }); await refrescarDb(); vistaFichas(salaId); }
    catch (err) { b.textContent = err.message; b.disabled = false; }
  });
  main.addEventListener('change', async ev => {
    const id = ev.target.dataset?.vis; if (!id) return;
    await api('/api/fichas/' + id, { visible: ev.target.checked }, 'PATCH'); await refrescarDb(); vistaFichas(salaId);
  }, { once: true });
}

function vistaDirectorio() {
  const retos = Object.values(S.db.retos);
  const sel = store.get('dirReto') || '', ejemplos = !!store.get('dirEjemplos');
  const fichas = Object.values(S.db.fichas).filter(f => (f.visible || (ejemplos && f.simulado)) && (!sel || f.retoId === sel));
  main.innerHTML = `<h1>Directorio para empresas</h1>
  <p class="marca">Solo aparecen las fichas que su dueño hizo visibles. Las de ejemplo son perfiles del kit interpretados por Claude, no personas que hayan hecho el reto.</p>
  <div class="panel"><label for="fr">Ha resuelto el reto</label><select id="fr"><option value="">Cualquiera</option>${retos.map(r => `<option value="${e(r.id)}" ${r.id === sel ? 'selected' : ''}>${e(r.titulo)}</option>`).join('')}</select>
  <label class="check"><input type="checkbox" id="ej" ${ejemplos ? 'checked' : ''}> Incluir fichas de ejemplo (perfiles del kit interpretados por Claude)</label></div>
  <div class="grid" style="margin-top:16px">${fichas.map(f => fichaHtml(f, S.db.salas[f.salaId], false)).join('') || '<p class="panel">No hay fichas visibles con este filtro.</p>'}</div>`;
  $('#fr').addEventListener('change', ev => { store.set('dirReto', ev.target.value); vistaDirectorio(); });
  $('#ej').addEventListener('change', ev => { store.set('dirEjemplos', ev.target.checked); vistaDirectorio(); });
}

// ---------------- Router ----------------
// Qué rol corresponde a cada pantalla. El laboratorio no pertenece a ninguno.
const ROL_DE = { empresa: 'empresa', nuevo: 'empresa', reto: 'empresa', directorio: 'empresa', persona: 'profesional', perfil: 'profesional', mi: 'profesional', sala: 'profesional', fichas: 'profesional' };
const MENUS = { profesional: [['persona', 'Mis retos']], empresa: [['empresa', 'Mis retos'],['directorio', 'Directorio']] };
const SECCION_DE = { empresa: 'empresa', nuevo: 'empresa', reto: 'empresa', directorio: 'directorio', persona: 'persona', perfil: 'persona', mi: 'persona', sala: 'persona', fichas: 'persona', laboratorio: 'laboratorio', inicio: 'inicio' };

function pintarNav(vista) {
  const rol = store.get('rol');
  // En la portada no hay menú: se elige rol en las tarjetas. En el resto, menú del rol + cambiar de rol.
  const items = vista === 'inicio' || !MENUS[rol] ? [] : [...MENUS[rol], ['inicio', 'Cambiar de rol']];
  const actual = SECCION_DE[vista];
  $('#nav').innerHTML = items.map(([href, t]) => `<a href="#${href}"${actual === href ? ' aria-current="page"' : ''}>${e(t)}</a>`).join('');
  const lab = $('#lab'); if (actual === 'laboratorio') lab.setAttribute('aria-current', 'page'); else lab.removeAttribute('aria-current');
}

function ruta() {
  const h = location.hash.slice(1) || 'inicio';
  const [, v, id] = h.match(/^(inicio|empresa|nuevo|persona|perfil|directorio|reto|mi|sala|fichas|laboratorio)-?(.*)$/) || [];
  const vista = v || 'inicio';
  if (ROL_DE[vista]) store.set('rol', ROL_DE[vista]);
  pintarNav(vista);
  try {
    ({ inicio: vistaInicio, empresa: vistaEmpresa, nuevo: vistaNuevo, persona: vistaPersona, perfil: vistaPersona, directorio: vistaDirectorio, laboratorio: () => vistaLab(id), reto: () => vistaReto(id), mi: () => vistaMiReto(id), sala: () => vistaSala(id), fichas: () => vistaFichas(id) }[vista] || vistaInicio)();
  } catch (err) { main.innerHTML = `<p class="error">${e(err.message)}</p>`; console.error(err); }
  window.scrollTo(0, 0);
}

// El pool son solo los híbridos (los más parecidos a los datos de producción). Las cifras de la portada siguen siendo las del kit.
const [hib, estado] = await Promise.all([fetch('/data/hibridos.json').then(r => r.json()), api('/api/estado'), refrescarDb()]);
Object.assign(S, { personas: hib.personas, idx: indexRelaciones(hib.relaciones), stats: estado.stats, estado });
$('#estado').innerHTML = `<span class="pt ${estado.claude ? 'on' : ''}"></span>Claude <span class="pt ${estado.nova.conectado ? 'on' : ''}"></span>Nova`;
$('#estado').title = `Claude: ${estado.claude ? estado.modelo : 'sin clave'} · Nova: ${estado.nova.conectado ? 'conectado' : 'sin conectar'}`;
addEventListener('hashchange', ruta);
ruta();
}
