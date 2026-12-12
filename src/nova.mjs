// Capa D: cliente mínimo del MCP de Nova Recruiter (JSON-RPC sobre HTTP).
// Solo lectura: lista blanca de herramientas. Nada que envíe mensajes, revele contactos o toque ATS/CRM.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

export const NOVA = { base: 'https://staging-parallax.preview.novatalent.com', mcp: 'https://staging-parallax.preview.novatalent.com/recruiter/mcp' };
const PERMITIDAS = new Set(['credits_get', 'agent_search_criteria', 'search_update', 'search_execute', 'search_results', 'search_get', 'profile_details']);
const FILE = new URL('../.secrets/nova.json', import.meta.url);

export function saveToken(t) {
  mkdirSync(new URL('./', FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify({ ...t, expires_at: Date.now() + (t.expires_in || 3600) * 1000 }), { mode: 0o600 });
}
const loadToken = () => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return null; } };

async function token() {
  const t = loadToken();
  if (!t) throw new Error('Nova no está conectado: ejecuta «npm run nova-login».');
  if (Date.now() < t.expires_at - 60_000 || !t.refresh_token) return t.access_token;
  const meta = await (await fetch(`${NOVA.base}/.well-known/oauth-authorization-server`)).json();
  const r = await fetch(meta.token_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: t.client_id, ...(t.client_secret && { client_secret: t.client_secret }), resource: NOVA.mcp }),
  });
  if (!r.ok) throw new Error('El token de Nova caducó: ejecuta «npm run nova-login» de nuevo.');
  const nuevo = await r.json();
  saveToken({ client_id: t.client_id, client_secret: t.client_secret, refresh_token: t.refresh_token, ...nuevo });
  return nuevo.access_token;
}

let sesion = null, nextId = 1;
async function rpc(method, params, notify = false) {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${await token()}`, 'mcp-protocol-version': '2025-06-18' };
  if (sesion) headers['mcp-session-id'] = sesion;
  const id = notify ? undefined : nextId++;
  const r = await fetch(NOVA.mcp, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(notify ? {} : { id }) }) });
  if (r.headers.get('mcp-session-id')) sesion = r.headers.get('mcp-session-id');
  if (r.status === 404 && sesion) { sesion = null; throw new Error('sesion'); }
  if (!r.ok && r.status !== 202) throw new Error(`Nova MCP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  if (notify) return;
  const body = await r.text();
  // La respuesta puede venir como JSON o como SSE ("data: {...}").
  const msgs = r.headers.get('content-type')?.includes('event-stream')
    ? body.split('\n').filter(l => l.startsWith('data:')).map(l => JSON.parse(l.slice(5)))
    : [JSON.parse(body)];
  const m = msgs.find(x => x.id === id);
  if (!m) throw new Error('Nova MCP: respuesta sin id');
  if (m.error) throw new Error(`Nova MCP: ${m.error.message}`);
  return m.result;
}

async function asegurarSesion() {
  if (sesion) return;
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'retos-2-horas', version: '0.1.0' } });
  await rpc('notifications/initialized', {}, true);
}

export async function llamar(nombre, args = {}) {
  if (!PERMITIDAS.has(nombre)) throw new Error(`Herramienta de Nova no permitida: ${nombre}`);
  for (let intento = 0; intento < 2; intento++) {
    try {
      await asegurarSesion();
      const res = await rpc('tools/call', { name: nombre, arguments: args });
      const text = res.content?.filter(c => c.type === 'text').map(c => c.text).join('') ?? '';
      if (res.isError) throw new Error(`Nova ${nombre}: ${text.slice(0, 300)}`);
      try { return JSON.parse(text); } catch { return text; }
    } catch (e) {
      if (e.message !== 'sesion' || intento) throw e;
    }
  }
}

export const estado = () => ({ conectado: !!loadToken() });

// Flujo confirmado en una llamada real: agent_search_criteria -> search_update -> search_execute.
// agent_search_criteria devuelve locations como texto; search_update las pide como {value}.
export async function buscarExternos(mensaje, limite = 8) {
  const borrador = await llamar('agent_search_criteria', { message: mensaje });
  const c = structuredClone(borrador.criteria || {});
  c.general ??= {};
  if (Array.isArray(c.general.locations)) c.general.locations = c.general.locations.map(l => typeof l === 'string' ? { value: l } : l);
  delete c.general.searchName;
  for (const k of ['roles', 'companies', 'languages', 'educations']) c[k] ??= {};
  await llamar('search_update', { searchId: borrador.searchId, title: borrador.criteria?.general?.searchName || mensaje.slice(0, 60), searchCriteria: c });
  const res = await llamar('search_execute', { searchId: borrador.searchId, limit: limite });
  return {
    searchId: borrador.searchId, total: res.search?.totalResults ?? res.totalCount, explicacion: borrador.message,
    // Solo los campos anonimizados que usamos; sin URLs de LinkedIn.
    perfiles: (res.data || []).map(p => ({
      id: p.profileId, nombre: p.fullName, titulo: p.title, headline: p.headline, ciudad: p.location, anos: p.totalYearsOfExperience,
      ultimo: p.latestExperience ? `${p.latestExperience.title} · ${p.latestExperience.company}` : '', match: p.matchPercentage,
      abierto: !!(p.isOpenToOpportunities || p.isOpenToWork), isNova: p.isNova,
    })).sort((a, b) => (b.match ?? 0) - (a.match ?? 0)),
  };
}
