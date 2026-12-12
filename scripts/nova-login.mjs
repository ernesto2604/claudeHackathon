// Conecta la app con el MCP de Nova Recruiter mediante OAuth (registro dinámico + PKCE).
// Abre el navegador: inicias sesión en Nova y pulsas "Allow" tú. El token queda en .secrets/nova.json (fuera de git).
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { exec } from 'node:child_process';
import { saveToken, NOVA } from '../src/nova.mjs';

const PORT = 8787, REDIRECT = `http://localhost:${PORT}/callback`;
const b64url = b => b.toString('base64url');

const meta = await (await fetch(`${NOVA.base}/.well-known/oauth-authorization-server`)).json();
const reg = await fetch(meta.registration_endpoint, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ client_name: 'Retos de 2 horas (local)', redirect_uris: [REDIRECT], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'client_secret_post' }),
});
if (!reg.ok) throw new Error(`Registro OAuth falló: ${reg.status} ${await reg.text()}`);
const { client_id, client_secret } = await reg.json(); // Nova exige el secreto en /oauth/token

const verifier = b64url(randomBytes(32));
const state = b64url(randomBytes(16));
const url = new URL(meta.authorization_endpoint);
Object.entries({ response_type: 'code', client_id, redirect_uri: REDIRECT, code_challenge: b64url(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', state, resource: NOVA.mcp })
  .forEach(([k, v]) => url.searchParams.set(k, v));

const server = createServer(async (req, res) => {
  const q = new URL(req.url, REDIRECT).searchParams;
  if (!req.url.startsWith('/callback')) return res.end();
  try {
    if (q.get('state') !== state) throw new Error('state no coincide');
    if (q.get('error')) throw new Error(q.get('error'));
    const tok = await fetch(meta.token_endpoint, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, client_id, ...(client_secret && { client_secret }), code_verifier: verifier, resource: NOVA.mcp }),
    });
    if (!tok.ok) throw new Error(`token: ${tok.status} ${await tok.text()}`);
    saveToken({ client_id, client_secret, ...(await tok.json()) });
    res.end('Nova conectado. Puedes cerrar esta ventana.');
    console.log('Nova conectado. Token guardado en .secrets/nova.json');
  } catch (e) {
    res.end('Error: ' + e.message); console.error(e.message);
  }
  server.close();
});
server.listen(PORT, () => {
  console.log('Abre esta URL si el navegador no se abre solo:\n' + url);
  exec(`open "${url}"`);
});
