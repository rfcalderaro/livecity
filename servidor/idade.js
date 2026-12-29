// Servidor da verificação de idade (Cloudflare Worker). Abre a selfie na Didit, confere o resultado e grava só "verificado" no Firestore.
// Segredos, guardados na Cloudflare e nunca aqui: DIDIT_CHAVE, DIDIT_FLUXO e FIREBASE_CONTA (o arquivo .json inteiro da conta de serviço).
const MAX = 5; // selfies recusadas por conta
const base = env => ({
  site: env.SITE || 'https://rfcalderaro.github.io', app: env.APP || 'https://rfcalderaro.github.io/livecity/', didit: env.DIDIT || 'https://verification.didit.me',
  banco: env.BANCO || 'https://firestore.googleapis.com', chaves: env.CHAVES || 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', entrada: env.ENTRADA || 'https://oauth2.googleapis.com/token',
});
class Falha extends Error { constructor(status, codigo) { super(codigo); this.status = status } }
const b64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), para64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const RS = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, texto = t => new TextEncoder().encode(t), ler = t => JSON.parse(new TextDecoder().decode(b64(t)));
const conta = env => { try { const c = JSON.parse(env.FIREBASE_CONTA); if (c.project_id && c.client_email && c.private_key) return c } catch { } throw new Falha(500, 'firebase') };

// Quem está pedindo: confere a assinatura do Google no login da pessoa
let jwks = null, jwksAte = 0;
async function pessoa(req, env) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), [a, b, c] = t.split('.'), projeto = conta(env).project_id; if (!c) throw new Falha(401, 'login');
  let cab, d; try { cab = ler(a); d = ler(b) } catch { throw new Falha(401, 'login') }
  const agora = Date.now() / 1000; if (cab.alg != 'RS256' || d.aud != projeto || d.iss != 'https://securetoken.google.com/' + projeto || !(d.exp > agora) || !(d.iat <= agora + 60) || !d.sub || d.firebase?.sign_in_provider != 'google.com') throw new Falha(401, 'login');
  if (!jwks || Date.now() > jwksAte || !jwks.some(k => k.kid == cab.kid)) { const r = await fetch(base(env).chaves); if (!r.ok) throw new Falha(502, 'google'); jwks = (await r.json()).keys; jwksAte = Date.now() + 36e5 }
  const k = jwks.find(k => k.kid == cab.kid); if (!k) throw new Falha(401, 'login');
  const chave = await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e }, RS, false, ['verify']); if (!await crypto.subtle.verify(RS, chave, b64(c), texto(a + '.' + b))) throw new Falha(401, 'login');
  return d.sub;
}

// Firestore com a conta de serviço
let passe = null, passeAte = 0;
async function entrar(env) {
  if (passe && Date.now() < passeAte) return passe; const c = conta(env), t = Math.floor(Date.now() / 1000);
  const corpo = para64(texto('{"alg":"RS256","typ":"JWT"}')) + '.' + para64(texto(JSON.stringify({ iss: c.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 })));
  let chave; try { chave = await crypto.subtle.importKey('pkcs8', b64(c.private_key.replace(/-----[^-]+-----|\s/g, '')), RS, false, ['sign']) } catch { throw new Falha(500, 'firebase') }
  const r = await fetch(base(env).entrada, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: corpo + '.' + para64(await crypto.subtle.sign(RS, chave, texto(corpo))) }) });
  if (!r.ok) throw new Falha(502, 'firebase'); passe = (await r.json()).access_token; passeAte = Date.now() + 3e6; return passe;
}
const paraF = v => typeof v == 'string' ? { stringValue: v } : typeof v == 'number' ? { integerValue: String(v) } : typeof v == 'boolean' ? { booleanValue: v } : { timestampValue: v.toISOString() };
const deF = v => 'integerValue' in v ? +v.integerValue : v.stringValue ?? v.booleanValue ?? v.timestampValue;
async function banco(env, metodo, caminho, dados) {
  const r = await fetch(`${base(env).banco}/v1/projects/${conta(env).project_id}/databases/(default)/documents/${caminho}`, { method: metodo, headers: { authorization: 'Bearer ' + await entrar(env), 'content-type': 'application/json' }, ...dados ? { body: JSON.stringify({ fields: Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, paraF(v)])) }) } : {} });
  if (r.status == 404 && metodo == 'GET') return null; if (!r.ok) throw new Falha(502, 'banco'); return Object.fromEntries(Object.entries((await r.json()).fields || {}).map(([k, v]) => [k, deF(v)]));
}
const didit = (env, metodo, caminho, dados) => fetch(base(env).didit + '/v3/' + caminho, { method: metodo, headers: { 'x-api-key': (env.DIDIT_CHAVE || '').trim(), 'content-type': 'application/json' }, ...dados ? { body: JSON.stringify(dados) } : {} });
const fluxo = env => (env.DIDIT_FLUXO || '').trim();

async function conferir(uid, env) {
  if (await banco(env, 'GET', 'verificado/' + uid)) return { r: 'ok' };
  const v = await banco(env, 'GET', 'verificacoes/' + uid) || { sessao: '', recusas: 0 }, restam = MAX - v.recusas; if (!v.sessao) return { r: restam > 0 ? 'nada' : 'limite', restam };
  const q = await didit(env, 'GET', `session/${v.sessao}/decision/`); if (q.status == 404) return { r: 'nada', restam }; if (!q.ok) throw new Falha(502, 'didit'); const d = await q.json();
  if (d.vendor_data != uid || d.workflow_id != fluxo(env)) return { r: 'nada', restam };
  if (d.status == 'In Review') return { r: 'analise', restam };
  const apagar = () => didit(env, 'DELETE', `session/${v.sessao}/delete/`).catch(() => { }); // selfie e documento não ficam guardados
  const recusar = async () => { await banco(env, 'PATCH', 'verificacoes/' + uid, { sessao: '', recusas: v.recusas + 1 }); await apagar(); return { r: restam > 1 ? 'recusada' : 'limite', restam: restam - 1 } };
  if (d.status == 'Approved') {
    if (d.environment == 'sandbox' && !env.TESTE) throw new Falha(500, 'sandbox');
    // Não basta "aprovado": precisa ter havido selfie de pessoa viva e idade de 18 ou mais, estimada ou no documento
    const vivo = (d.liveness_checks || []).filter(x => x.status == 'Approved'), idade = x => typeof x.age_estimation == 'object' ? x.age_estimation?.age_estimation : x.age_estimation;
    // Se houve documento, vale a idade dele; só com a selfie, exige uma folga (21), porque a estimativa pode errar
    const docs = d.id_verifications || [], maior = docs.length ? docs.some(x => x.status == 'Approved') && docs.every(x => x.status != 'Approved' || x.age >= 18) : vivo.some(x => idade(x) >= 21); if (!vivo.length) throw new Falha(500, 'fluxo');
    if (!maior) return recusar();
    await banco(env, 'PATCH', 'verificado/' + uid, { em: new Date() }); await banco(env, 'PATCH', 'config/idade', { exige: true }); await banco(env, 'PATCH', 'verificacoes/' + uid, { sessao: '', recusas: v.recusas }); await apagar(); return { r: 'ok' };
  }
  if (d.status == 'Declined') return recusar();
  return { r: 'nada', restam };
}
async function iniciar(uid, env) {
  const c = await conferir(uid, env); if (['ok', 'analise', 'limite', 'recusada'].includes(c.r)) return c;
  if (!((await banco(env, 'GET', 'cadastro/' + uid))?.nasc > 0)) throw new Falha(400, 'cadastro');
  const r = await didit(env, 'POST', 'session/', { workflow_id: fluxo(env), vendor_data: uid, callback: base(env).app + '?selfie=1', callback_method: 'both', language: 'pt-BR' });
  if (!r.ok) throw new Falha(502, r.status == 400 && /credit/i.test(await r.text()) ? 'creditos' : 'didit'); const s = await r.json(); if (!/^https:\/\//.test(s.url)) throw new Falha(502, 'didit');
  await banco(env, 'PATCH', 'verificacoes/' + uid, { sessao: s.session_id, recusas: MAX - c.restam }); return { r: 'aberta', url: s.url };
}
// Abrir o endereço do servidor no navegador mostra o que já está certo, sem mostrar segredo nenhum
async function situacao(env) {
  const l = [], diz = (ok, t) => l.push((ok ? '✅ ' : '❌ ') + t);
  try { await banco(env, 'GET', 'config/idade'); diz(1, 'Firebase ligado') } catch (e) { diz(0, 'FIREBASE_CONTA: cole o arquivo .json inteiro') }
  // Um fluxo que não existe: com a chave certa, a Didit reclama do fluxo (400); com a errada, recusa a chave (401 ou 403). Nada é criado.
  try { const r = env.DIDIT_CHAVE && await didit(env, 'POST', 'session/', { workflow_id: crypto.randomUUID(), vendor_data: 'teste' }), ok = r && r.status == 400; diz(ok, ok ? 'Didit ligada' : 'DIDIT_CHAVE: confira a chave da API' + (r ? ` (${r.status})` : '')) } catch { diz(0, 'A Didit não respondeu') }
  diz(/^[0-9a-f-]{36}$/i.test(fluxo(env)), /^[0-9a-f-]{36}$/i.test(fluxo(env)) ? 'Fluxo informado' : 'DIDIT_FLUXO: cole o Workflow ID'); return 'LiveCity, verificação de idade\n\n' + l.join('\n') + '\n';
}
export default {
  async fetch(req, env) {
    const h = { 'access-control-allow-origin': base(env).site, 'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'POST', 'cache-control': 'no-store', vary: 'origin' }, u = new URL(req.url).pathname;
    if (req.method == 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method == 'GET' && u == '/') return new Response(await situacao(env), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    const fn = req.method == 'POST' && { '/iniciar': iniciar, '/conferir': conferir }[u]; if (!fn) return new Response('', { status: 404, headers: h });
    try { return Response.json(await fn(await pessoa(req, env), env), { headers: h }) } catch (e) { if (!(e instanceof Falha)) console.error(e); return Response.json({ erro: e instanceof Falha ? e.message : 'servidor' }, { status: e.status || 500, headers: h }) }
  },
};
