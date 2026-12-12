// Genera data/hibridos/LISTA_<CIUDAD>.md legible a partir de <ciudad>.json. Uso: node scripts/lista-hibridos.mjs valencia
import fs from 'node:fs';
import { skillLabel } from '../src/taxonomy.mjs';
const ciudad = process.argv[2] ?? 'valencia';
const d = JSON.parse(fs.readFileSync(`data/hibridos/${ciudad}.json`, 'utf8'));
const H = Object.fromEntries(d.hibridos.map(h => [h.id, h.nombre]));
const o = [`# ${d.hibridos.length} perfiles híbridos de ${ciudad}\n`, 'Datos de Nova (puesto, empresa, años, estudios, habilidades) + intenciones simuladas del kit, adaptadas por Claude. Perfiles ficticios para la demo; no publicar fuera de esta carpeta.\n',
  '| ID | Nombre | Puesto y empresa | Nivel | Situación | Busca (objetivos) | Ofrece | Habilidades |', '|---|---|---|---|---|---|---|---|',
  ...d.hibridos.map(h => `| ${h.id} | ${h.nombre} | ${h.rol} · ${h.nova.empresaActual} | ${h.seniority} · ${h.anos} a | ${h.situacion} | ${h.objetivos.join('; ')} | ${h.puedeAyudar.join('; ')} | ${h.skills.map(s => skillLabel(s.id)).join(', ')} |`),
  '\n## Detalle por perfil\n',
  ...d.hibridos.map(h => `### ${h.id} · ${h.nombre} — ${h.rol}\n- **Empresa y años:** ${h.nova.empresaActual} · ${h.anos} años · ${h.seniority}${h.remoto ? ' · remoto' : ''}${h.nova.abiertoATrabajar ? ' · abierto a trabajar' : ''}\n- **Sector:** ${h.sector}\n- **Busca conocer:** ${h.busca}\n- **Frustración:** ${h.frustracion}\n- **Mentoría:** ${h.mentoria}\n- **Horas al mes:** ${h.horas}\n- **Donante del kit:** ${h.donante}\n`),
  '## Relaciones\n\n**Heredadas del kit (vía donante):**',
  ...d.relaciones.map(r => `- ${H[r.a]} ↔ ${H[r.b]}: ${r.tipo} · cercanía ${r.cercania} · pediría un favor: ${r.confianza}`),
  '\n**Inferidas (misma empresa en Nova, no consta que se conozcan):**',
  ...d.relacionesInferidas.map(r => `- ${H[r.a]} ↔ ${H[r.b]}: ${r.empresa}`)];
fs.writeFileSync(`data/hibridos/LISTA_${ciudad.toUpperCase()}.md`, o.join('\n') + '\n');
