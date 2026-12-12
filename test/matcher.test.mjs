import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexRelaciones, relacionEntre, formarEquipo, encajeUsuario, filtroDuro, lesOfrece } from '../src/matcher.mjs';

const personas = JSON.parse(readFileSync(new URL('../data/personas.json', import.meta.url)));
const relaciones = JSON.parse(readFileSync(new URL('../data/relaciones.json', import.meta.url)));
const idx = indexRelaciones(relaciones);

const reto = {
  ciudad: 'Madrid', remoto: true, ofrece: ['Cambiar de trabajo', 'Aprender de gente de mi sector'],
  roles: [
    { id: 'r1', titulo: 'Backend', nivel: 'Senior', imprescindibles: ['backend'], deseables: ['cloud'] },
    { id: 'r2', titulo: 'Producto', nivel: 'Senior', imprescindibles: ['producto'], deseables: ['pagos'] },
    { id: 'r3', titulo: 'Datos', nivel: 'Intermedio', imprescindibles: ['datos'], deseables: [] },
  ],
};

test('usa las 415 relaciones del kit', () => {
  assert.equal(relaciones.length, 415);
  const [a, b] = relaciones[0];
  assert.equal(relacionEntre(idx, a, b).estado, 'conocidos');
});

test('forma un equipo sin repetir personas y determinista', () => {
  const e1 = formarEquipo(reto, personas, idx);
  const e2 = formarEquipo(reto, personas, idx);
  assert.equal(e1.miembros.length, 3);
  assert.equal(new Set(e1.miembros.map(m => m.persona.id)).size, 3);
  assert.deepEqual(e1.miembros.map(m => m.persona.id), e2.miembros.map(m => m.persona.id));
  for (const k of ['rol', 'complementariedad', 'motivacion', 'conexion', 'reciprocidad']) assert.ok(e1.desglose[k] >= 0 && e1.desglose[k] <= 1);
  for (const m of e1.miembros) assert.equal(filtroDuro(m.persona, m.rol, reto), null);
});

test('los pesos cambian el resultado de forma coherente', () => {
  const soloConexion = formarEquipo(reto, personas, idx, { rol: 0, complementariedad: 0, motivacion: 0, conexion: 1 });
  assert.equal(soloConexion.puntuacion, soloConexion.desglose.conexion);
});

test('rol sin candidatos queda como hueco (para Nova)', () => {
  const r = { ...reto, roles: [...reto.roles, { id: 'r4', titulo: 'Seguridad', nivel: 'Senior', imprescindibles: ['seguridad'], deseables: [] }], remoto: false };
  const e = formarEquipo(r, personas, idx);
  assert.ok(e.huecos.some(h => h.id === 'r4'));
});

test('usuario real fijado en su rol y lo que le falta', () => {
  const u = { id: 'U-test', ciudad: 'Madrid', remoto: false, area: 'Tecnología', seniority: 'Senior', horas: 4, acepta: true, objetivos: ['Cambiar de trabajo'], busca: 'gente de producto', skills: [{ id: 'backend' }] };
  const fila = encajeUsuario(u, reto);
  assert.equal(fila.rol.id, 'r1');
  const e = formarEquipo(reto, [...personas, u], idx, undefined, { fijos: { r1: u.id } });
  assert.equal(e.miembros.find(m => m.rol.id === 'r1').persona.id, 'U-test');
  assert.deepEqual(encajeUsuario(u, { ...reto, roles: [reto.roles[1]] }).faltan, ['producto']);
});

test('reciprocidad: lo que uno ofrece (P22) cubre lo que otro busca (P10)', () => {
  const a = { puedeAyudar: ['Dar trabajo o encargos'], objetivos: [] };
  const b = { puedeAyudar: [], objetivos: ['Conseguir clientes'] };
  assert.deepEqual(lesOfrece(a, b), [{ ofrece: 'Dar trabajo o encargos', cubre: ['Conseguir clientes'] }]);
  assert.deepEqual(lesOfrece(b, a), []);
  const solo = formarEquipo(reto, personas, idx, { reciprocidad: 1 });
  assert.equal(solo.puntuacion, solo.desglose.reciprocidad);
});
