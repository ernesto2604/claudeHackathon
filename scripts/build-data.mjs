// Capa A: lee el kit (sin modificarlo) y escribe data/personas.json, data/relaciones.json y data/stats.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inferSkills, plain } from '../src/taxonomy.mjs';

const KIT = new URL('../../kit_hackathon_networking/json/', import.meta.url);
const OUT = new URL('../data/', import.meta.url);
const load = f => JSON.parse(readFileSync(new URL(f, KIT), 'utf8'));

const resp = load('respuestas.json');
const hist = load('historial_laboral.json');
const rels = load('relaciones.json');
const list = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);

const personas = resp.map(r => {
  const etapas = hist.filter(h => h.persona_id === r.id).sort((a, b) => a.orden - b.orden);
  const skills = inferSkills([
    { nombre: `su rol actual («${r.rol_actual}»)`, texto: r.rol_actual },
    { nombre: 'su trayectoria', texto: r.trayectoria },
    { nombre: 'lo que puede mentorizar (P22)', texto: r.p22_tema_mentoria },
    { nombre: 'su historial laboral', texto: etapas.map(e => `${e.puesto} ${e.descripcion}`).join(' ') },
    { nombre: 'su situación (P2)', texto: r.p02_situacion_detalle },
  ]);
  return {
    id: r.id, nombre: r.nombre_ficticio, ciudad: r.ciudad, area: r.area, sector: r.sector,
    rol: r.rol_actual, seniority: r.seniority, anos: r.anos_experiencia_total, situacion: r.p01_situacion_laboral,
    remoto: /remoto/.test(plain(r.rol_actual + ' ' + r.trayectoria + ' ' + r.p02_situacion_detalle)),
    objetivos: list(r.p10_objetivos), busca: r.p11_conexiones_que_buscas, frustracion: r.p12_mayor_frustracion,
    horas: Number(r.p16_horas_mes_networking) || 0, acepta: r.p19_acepta_entrevista === 'Sí',
    puedeAyudar: list(r.p22_puede_ayudar), mentoria: r.p22_tema_mentoria, trayectoria: r.trayectoria,
    etapas: etapas.map(e => `${e.puesto} en ${e.empresa} (${e.inicio}–${e.actual === 'Sí' ? 'hoy' : e.fin})`),
    skills,
  };
});

const relaciones = rels.map(x => [x.persona_a, x.persona_b, x.tipo_relacion, x.cercania, x.confianza_para_pedir_ayuda]);

// Cifras del kit, recalculadas aquí para no fiarse de las del prompt.
const has = (r, o) => list(r.p10_objetivos).includes(o);
const juntos = r => ['Conseguir clientes', 'Encontrar proveedores o partners', 'Encontrar cofundador/a o socios'].some(o => has(r, o));
const indep = r => ['Autónomo/a o freelance', 'Fundador/a o socio/a'].includes(r.p01_situacion_laboral);
const count = f => resp.filter(f).length;
const stats = {
  personas: resp.length, etapas: hist.length, empresas: load('empresas.json').length, relaciones: rels.length,
  cercania: Object.fromEntries(['Débil', 'Media', 'Fuerte'].map(c => [c, rels.filter(x => x.cercania === c).length])),
  confianza: Object.fromEntries(['No', 'Quizá', 'Sí'].map(c => [c, rels.filter(x => x.confianza_para_pedir_ayuda === c).length])),
  buscanTrabajarJuntos: count(juntos), independientes: count(indep), independientesQueLoBuscan: count(r => indep(r) && juntos(r)),
  pagarian: count(r => r.p18_pagaria.startsWith('Sí')), redBaja: count(r => Number(r.p14_satisfaccion_red) <= 2),
  buscanMentor: count(r => has(r, 'Encontrar mentor/a')), aceptanEntrevista: count(r => r.p19_acepta_entrevista === 'Sí'),
  conSkills: personas.filter(p => p.skills.length).length,
  sinContactosEnKit: personas.filter(p => !rels.some(x => x.persona_a === p.id || x.persona_b === p.id)).length,
};

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('personas.json', OUT), JSON.stringify(personas));
writeFileSync(new URL('relaciones.json', OUT), JSON.stringify(relaciones));
writeFileSync(new URL('stats.json', OUT), JSON.stringify(stats, null, 2));
console.log(stats);
