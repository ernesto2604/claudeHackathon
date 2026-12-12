# Retos de 2 horas

Profesionales que no se conocen se conectan **haciendo algo juntos**. Una empresa describe el perfil que busca, Claude crea un caso ficticio de 2 horas, un emparejador explicable forma el equipo con los datos del kit, y al acabar cada persona recibe una ficha con evidencia de lo que hizo.

Hackathon Claude Community × Nova, Madrid, 11-13 de diciembre de 2026.

## Arrancar

```bash
npm install
cp .env.example .env      # pega tu ANTHROPIC_API_KEY
npm run nova-login        # OAuth con Nova Recruiter: inicias sesión y pulsas Allow
npm start                 # http://localhost:3000
```

`npm test` ejecuta los tests del emparejador. `npm run datos` regenera `data/` desde el kit (no lo modifica).

## Cómo funciona

| Capa | Qué hace | Dónde |
|---|---|---|
| A. Datos | Lee el kit, infiere habilidades del texto (el kit no tiene ese campo) y recalcula las cifras | `scripts/build-data.mjs`, `src/taxonomy.mjs` |
| B. Reto | Claude (Sonnet 5.5, salida JSON con esquema) crea el caso; el código comprueba 2-4 roles y una tarea por habilidad pedida, y si falla le pide a Claude que lo corrija una vez | `src/claude.mjs`, `POST /api/retos` |
| C. Emparejador | Código puro y determinista: filtros duros, puntuación con pesos ajustables (35/25/20/20) y las 415 relaciones (conexión nueva, contacto común a dos saltos). Claude solo redacta el porqué | `src/matcher.mjs`, `test/` |
| D. Nova | Cliente MCP propio con OAuth. Lista blanca de herramientas de solo lectura; «invitar» no envía nada | `src/nova.mjs`, `scripts/nova-login.mjs` |
| E. Ficha | Claude cita ids de mensajes; el código descarta la evidencia que no existe o que no es de esa persona. Privada por defecto | `generarFichas`, `validarFichas` |
| F. Sala | Chat con Claude como facilitador, que además da voz a los compañeros simulados (marcados) | `POST /api/salas/:id/mensaje` |
| G. Directorio | Fichas visibles con el filtro «ha resuelto el reto X» | `public/app.js` |

## Qué es ficticio o simulado

- Las 200 personas del kit son ficticias. En la sala, los compañeros del kit los interpreta Claude y aparecen como «simulado».
- Cada reto es un caso inventado y lleva la etiqueta «Caso ficticio».
- Las habilidades del kit son **inferidas** por expresiones regulares y cada una indica su fuente.
- Los perfiles de Nova vienen anonimizados del entorno de staging. No se guardan URLs de LinkedIn.
- Las cifras de la portada salen del kit, que el propio README del kit describe como «un punto de partida, no una validación».

## Seguridad

- La clave de Anthropic y el token de Nova solo los usa el servidor (`.env`, `.secrets/`). Ninguno de los dos llega al navegador ni a git.
- Herramientas de Nova permitidas: `credits_get`, `agent_search_criteria`, `search_update`, `search_execute`, `search_results`, `search_get` y `profile_details`. Ninguna envía mensajes, revela contactos ni toca ATS o CRM.
