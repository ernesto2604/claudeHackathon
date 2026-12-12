// Junta los híbridos de data/hibridos/<ciudad>.json en data/hibridos.json, que la app suma al kit.
// Uso: node scripts/cargar-hibridos.mjs
import fs from 'node:fs';
const personas = [], relaciones = [];
for (const f of fs.readdirSync('data/hibridos').filter(f => /^[a-z]+\.json$/.test(f) && !f.startsWith('base_') && !f.startsWith('candidatos_'))) {
  const d = JSON.parse(fs.readFileSync(`data/hibridos/${f}`, 'utf8'));
  for (const { experiencias, estudios, idiomas, ...h } of d.hibridos) personas.push(h);
  for (const r of d.relaciones) relaciones.push([r.a, r.b, r.tipo, r.cercania, r.confianza]);
}
fs.writeFileSync('data/hibridos.json', JSON.stringify({ personas, relaciones }));
console.log(`${personas.length} híbridos, ${relaciones.length} relaciones heredadas`);
