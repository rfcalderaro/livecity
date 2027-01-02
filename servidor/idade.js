// Servidor do LiveCity (Cloudflare Worker). Duas tarefas: verificação de idade (abre a selfie na Didit, confere o resultado e grava só "verificado" no Firestore)
// e notificações do app (confere no banco se o fato aconteceu mesmo e avisa os celulares de quem pode saber).
// Segredos, guardados na Cloudflare e nunca aqui: DIDIT_CHAVE, DIDIT_FLUXO, FIREBASE_CONTA (o arquivo .json inteiro da conta de serviço) e MP_TOKEN (Access Token de produção do Mercado Pago, para vender rubis).
const MAX = 5; // selfies recusadas por conta
const base = env => ({
  site: env.SITE || 'https://rfcalderaro.github.io', app: env.APP || 'https://rfcalderaro.github.io/livecity/', didit: env.DIDIT || 'https://verification.didit.me',
  banco: env.BANCO || 'https://firestore.googleapis.com', chaves: env.CHAVES || 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', fcm: env.FCM || 'https://fcm.googleapis.com', play: env.PLAY || 'https://androidpublisher.googleapis.com', entrada: env.ENTRADA || 'https://oauth2.googleapis.com/token', mp: env.MP || 'https://api.mercadopago.com',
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
  const agora = Date.now() / 1000; if (cab.alg != 'RS256' || d.aud != projeto || d.iss != 'https://securetoken.google.com/' + projeto || !(d.exp > agora) || !(d.iat <= agora + 60) || !d.sub || !['google.com', 'apple.com'].includes(d.firebase?.sign_in_provider)) throw new Falha(401, 'login');
  if (!jwks || Date.now() > jwksAte || !jwks.some(k => k.kid == cab.kid)) { const r = await fetch(base(env).chaves); if (!r.ok) throw new Falha(502, 'google'); jwks = (await r.json()).keys; jwksAte = Date.now() + 36e5 }
  const k = jwks.find(k => k.kid == cab.kid); if (!k) throw new Falha(401, 'login');
  const chave = await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e }, RS, false, ['verify']); if (!await crypto.subtle.verify(RS, chave, b64(c), texto(a + '.' + b))) throw new Falha(401, 'login');
  return d.sub;
}

// Firestore com a conta de serviço
let passe = null, passeAte = 0;
async function entrar(env) {
  if (passe && Date.now() < passeAte) return passe; const c = conta(env), t = Math.floor(Date.now() / 1000);
  const corpo = para64(texto('{"alg":"RS256","typ":"JWT"}')) + '.' + para64(texto(JSON.stringify({ iss: c.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 })));
  let chave; try { chave = await crypto.subtle.importKey('pkcs8', b64(c.private_key.replace(/-----[^-]+-----|\s/g, '')), RS, false, ['sign']) } catch { throw new Falha(500, 'firebase') }
  const r = await fetch(base(env).entrada, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: corpo + '.' + para64(await crypto.subtle.sign(RS, chave, texto(corpo))) }) });
  if (!r.ok) throw new Falha(502, 'firebase'); passe = (await r.json()).access_token; passeAte = Date.now() + 3e6; return passe;
}
const paraF = v => typeof v == 'string' ? { stringValue: v } : typeof v == 'number' ? { integerValue: String(v) } : typeof v == 'boolean' ? { booleanValue: v } : { timestampValue: v.toISOString() };
const deF = v => 'nullValue' in v ? null : 'integerValue' in v ? +v.integerValue : v.stringValue ?? v.booleanValue ?? v.timestampValue;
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
// ---- Notificações. Os celulares de cada conta ficam em avisos/{uid}, que só este servidor lê
const DE = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, DE(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(DE) : 'doubleValue' in v ? v.doubleValue : deF(v);
const raiz = env => `projects/${conta(env).project_id}/databases/(default)/documents`, abre = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, DE(v)]));
async function cru(env, sufixo, corpo) {
  const r = await fetch(`${base(env).banco}/v1/${raiz(env)}${sufixo}`, { method: 'POST', headers: { authorization: 'Bearer ' + await entrar(env), 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  if (!r.ok) throw new Falha(502, 'banco'); return r.json();
}
async function docs(env, ...caminhos) { // lê vários de uma vez, na ordem pedida; null se não existir
  const achou = new Map((await cru(env, ':batchGet', { documents: caminhos.map(c => raiz(env) + '/' + c) })).filter(x => x.found).map(x => [x.found.name.split('/documents/')[1], abre(x.found)])); return caminhos.map(c => achou.get(c) || null);
}
const json = (t, vazio) => { try { return JSON.parse(t) ?? vazio } catch { return vazio } }, UID = /^[\w-]{5,128}$/, TOKEN = /^[\w:.-]{20,4096}$/;
const AMIGOS = ['drop', 'status', 'mural']; // vão para todos os amigos
const TIPOS = ['msg', 'pedido', 'casa', 'drop', 'perto', 'membro', 'status', 'mural'], MAX_AP = 5, MAX_ENVIOS = 35; // o plano grátis da Cloudflare aceita 50 chamadas por pedido
async function ligar(uid, env, x) {
  if (!TOKEN.test(x.token || '')) throw new Falha(400, 'token'); const [d] = await docs(env, 'avisos/' + uid);
  const q = Object.fromEntries(TIPOS.map(k => [k, k == 'perto' ? x.quer?.[k] === true : x.quer?.[k] !== false])), ap = [{ t: x.token, l: x.lingua == 'en' ? 'en' : 'pt', q, ...x.som === true ? { s: 1 } : {} }, ...json(d?.ap, []).filter(a => a.t != x.token)].slice(0, MAX_AP); // cada aparelho tem as suas escolhas
  await banco(env, 'PATCH', 'avisos/' + uid, { ap: JSON.stringify(ap), q: JSON.stringify(q), ult: d?.ult || '{}' }); return { r: 'ok', som: true };
}
// Som da gota. No Android vale para quem tem a montagem com o som (s); no iPhone, sem o arquivo no app, toca o som normal
const canalDe = (a, c) => a.s && c != 'quieto' ? c == 'sos' ? 'gota_sos' : 'gota' : c, somDe = sos => ({ sound: sos ? 'gota_sos.wav' : 'gota.wav' });
async function desligar(uid, env, x) {
  const [d] = await docs(env, 'avisos/' + uid); if (!d) return { r: 'ok' }; const ap = x.tudo === true ? [] : json(d.ap, []).filter(a => a.t != x.token);
  if (ap.length) await banco(env, 'PATCH', 'avisos/' + uid, { ...d, ap: JSON.stringify(ap) }); else await banco(env, 'DELETE', 'avisos/' + uid); return { r: 'ok' };
}
const TXT = {
  pt: { msg: 'Mandou uma mensagem', pedido: 'Pediu sua amizade', casa: 'Chegou em casa', drop: 'Fez um Drop: ', perto: 'Tem gente nova perto de você', membro: 'Acabou de entrar no LiveCity', status: 'Mudou o status: ', mural: 'Publicou no mural: ', sos: ['SOS de ', 'Precisa de ajuda. Toque para ver onde está'] },
  en: { msg: 'Sent you a message', pedido: 'Sent you a friend request', casa: 'Got home', drop: 'Left a Drop: ', perto: 'There is someone new near you', membro: 'Just joined LiveCity', status: 'Changed their status: ', mural: 'Posted on the wall: ', sos: ['SOS from ', 'Needs help. Tap to see where they are'] },
};
// O texto das mensagens ainda não lidas, até 4, para ler direto no aviso. No Android e na web o aviso novo troca o anterior, então leva todas; no iPhone eles se juntam sozinhos
const corta = (t, n) => { const l = [...String(t || '').replace(/\s+/g, ' ').trim()]; return l.length > n ? l.slice(0, n - 1).join('') + '…' : l.join('') };
const fala = (m, en) => { const s = corta(m.texto, m.n), so = ['📷', '🎬'].includes(s); return m.vid ? '🎬 ' + (so || !s ? en ? 'Video' : 'Vídeo' : s) : m.img ? '📷 ' + (so || !s ? en ? 'Photo' : 'Foto' : s) : s };
async function ultimas(env, uid, para, em) {
  const par = [uid, para].sort().join('_'), [c] = await docs(env, 'conversas/' + par), lida = +new Date(c?.lida?.[para] || 0);
  const l = (await cru(env, `/conversas/${par}:runQuery`, { structuredQuery: { from: [{ collectionId: 'msgs' }], orderBy: [{ field: { fieldPath: 'em' }, direction: 'DESCENDING' }], limit: 6 } })).filter(y => y.document).map(y => abre(y.document));
  return l.filter(m => m.de == uid && +new Date(m.em) > lida && +new Date(m.em) > em - 864e5).slice(0, 4).map((m, i) => ({ ...m, n: i ? 90 : 220 })).filter(m => fala(m)).reverse();
}
async function avisar(uid, env, x) {
  const agora = Date.now(), novo = (t, min) => { const m = +new Date(t); return m > agora - min * 6e4 ? m : 0 }; let para = [], em = 0, frase = ''; if (x.tipo == 'casaf') x.tipo = 'casa'; let chave = x.tipo; // casaf: pedido de quem usa a visibilidade personalizada; versões antigas deste servidor recusam, para não avisar quem ficou de fora
  // Nada do que o app diz é aceito sem conferir: o fato precisa estar no banco e ser recente
  if (x.tipo == 'msg' || x.tipo == 'pedido') {
    if (!UID.test(x.para || '') || x.para == uid) throw new Falha(400, 'para'); const par = [uid, x.para].sort().join('_'), [a, c, b] = await docs(env, 'amizades/' + par, 'conversas/' + par, 'boasvindas/unico');
    if (x.tipo == 'msg') em = (a?.status == 'aceita' || a?.status != 'bloqueada' && [uid, x.para].includes(b?.uid)) && c?.de == uid && !(new Date(c.lida?.[x.para] || 0) >= new Date(c.ult)) ? novo(c.ult, 5) : 0; else em = a?.status == 'pendente' && a.de == uid ? novo(a.em, 5) : 0;
    para = [x.para]; chave += x.para;
  } else if (x.tipo == 'casa' || x.tipo == 'sos' || AMIGOS.includes(x.tipo)) {
    if (['drop', 'mural'].includes(x.tipo) && !/^[A-Za-z0-9]{6,40}$/.test(x.para || '')) throw new Falha(400, 'para');
    const [s, f] = await docs(env, x.tipo == 'drop' ? 'placas/' + x.para : x.tipo == 'mural' ? 'posts/' + x.para : x.tipo == 'status' ? 'exato/' + uid : 'passos/' + uid, 'quemve/' + uid); if (!s) return { r: 0 };
    if (x.tipo == 'mural') { em = s.de == uid && !s.denuncias?.length ? novo(s.em, 5) : 0; frase = [...String(s.texto || '')].slice(0, 60).join('') } else if (x.tipo == 'status') { em = s.st ? novo(s.em, 5) : 0; frase = [...String(s.st || '')].slice(0, 40).join(''); chave += frase } else if (x.tipo == 'drop') { em = s.de == uid && !s.denuncias?.length ? novo(s.em, 5) : 0; frase = String(s.titulo || '').slice(0, 30) } else if (x.tipo == 'sos') em = s.sos ? novo(s.sos.em, 5) : 0; else { const [, t, txt] = /^(\d{12,14})\|(.*)$/.exec(s.l?.[0] || '') || []; em = txt == 'Chegou em casa' ? novo(+t, 15) : 0 }
    if (!em) return { r: 0 };
    const l = (await cru(env, ':runQuery', { structuredQuery: { from: [{ collectionId: 'amizades' }], where: { fieldFilter: { field: { fieldPath: 'membros' }, op: 'ARRAY_CONTAINS', value: { stringValue: uid } } }, limit: 300 } })).filter(y => y.document).map(y => abre(y.document)).filter(a => a.status == 'aceita');
    const fam = a => a.laco?.ok === true && ['familia', 'casamento', 'namoro'].includes(a.laco.tipo); para = l.filter(a => AMIGOS.includes(x.tipo) || s.para == 'amigos' || fam(a)).sort((a, b) => fam(b) - fam(a)).map(a => a.membros.find(m => m != uid)).filter(u => x.tipo != 'mural' || (s.ve || []).some(v => v == 'todos' || v == u)).filter(u => ['sos', 'mural'].includes(x.tipo) || !f?.on || f.novos != (f.l || []).includes(u)).slice(0, 100);
  } else if (x.tipo == 'membro') { // conta nova: avisa só o criador do app
    const [c, k] = await docs(env, 'cadastro/' + uid, 'criador/unico'); em = c?.nasc > 0 && k?.uid && k.uid != uid ? novo(c.em, 40) : 0; para = [k?.uid];
  } else if (x.tipo == 'perto') { // gente nova: avisa quem está a até 5 km e ligou este aviso, no máximo uma vez a cada 20 horas para cada um
    const [c, p] = await docs(env, 'cadastro/' + uid, 'publico/' + uid); em = c?.nasc > 0 && p ? novo(c.em, 40) : 0; if (!em) return { r: 0 };
    const km = q => Math.hypot((q.lat - p.lat) * 111, (q.lng - p.lng) * 111 * Math.cos(p.lat * Math.PI / 180));
    para = (await cru(env, ':runQuery', { structuredQuery: { from: [{ collectionId: 'publico' }], orderBy: [{ field: { fieldPath: 'em' }, direction: 'DESCENDING' }], limit: 150 } })).filter(y => y.document).map(y => ({ u: y.document.name.split('/').pop(), ...abre(y.document) })).filter(q => q.u != uid && km(q) <= 5).sort((a, b) => km(a) - km(b)).map(q => q.u).slice(0, 40);
  } else throw new Falha(400, 'tipo');
  if (!em || !para.length) return { r: 0 };
  const [eu, perfil, ...deles] = await docs(env, 'avisos/' + uid, 'perfis/' + uid, ...para.map(u => 'avisos/' + u)), ult = json(eu?.ult, {});
  // O mesmo fato só avisa uma vez. O SOS atualiza a posição sem parar, então vale um intervalo de 2 minutos
  if (x.tipo == 'sos' ? agora - (ult.sos || 0) < 12e4 : ult[chave] >= em) return { r: 0 };
  if (x.tipo == 'status') { if (agora - (ult[chave] || 0) < 144e5 || agora - (ult.stt || 0) < 12e4) return { r: 0 }; ult.stt = agora } // o mesmo status não repete em 4 horas, e trocar sem parar não enche o celular de ninguém
  ult[chave] = x.tipo == 'sos' ? agora : em; await banco(env, 'PATCH', 'avisos/' + uid, { ap: eu?.ap || '[]', q: eu?.q || '{}', ult: JSON.stringify(Object.fromEntries(Object.entries(ult).sort((a, b) => b[1] - a[1]).slice(0, 40))) });
  const nome = String(perfil?.nome || 'LiveCity').slice(0, 16), h = new Date(agora - 108e5).getUTCHours(), quieto = (h >= 22 || h < 7) && ['pedido', 'casa', 'drop', 'perto', 'membro', 'status', 'mural'].includes(x.tipo), canal = x.tipo == 'sos' ? 'sos' : quieto ? 'quieto' : 'avisos';
  const perto = x.tipo == 'perto', cabem = perto ? new Set(para.filter((u, i) => deles[i] && agora - (json(deles[i].ult, {}).vizinho || 0) > 72e6 && json(deles[i].ap, []).some(a => a.q?.perto === true)).slice(0, 12)) : null;
  // Conversa arquivada não toca: a escolha fica com o que a pessoa já viu, em vistos/{uid}
  const mudos = new Set(x.tipo == 'msg' ? (await docs(env, ...para.map(u => 'vistos/' + u))).flatMap((d, i) => json(d?.d, {}).st?.['@' + uid]?.[0] == 'a' ? [para[i]] : []) : []);
  const falas = x.tipo == 'msg' ? await ultimas(env, uid, x.para, em).catch(() => []) : []; // sem o texto, o aviso sai como "Mandou uma mensagem"
  const envios = deles.flatMap((d, i) => d && !mudos.has(para[i]) && (!perto || cabem.has(para[i])) ? json(d.ap, []).filter(a => x.tipo == 'sos' || (perto ? a.q?.perto === true : (a.q || json(d.q, {}))[x.tipo] !== false)).map(a => ({ ...a, u: para[i], d })) : []).slice(0, perto ? 18 : MAX_ENVIOS), mortos = []; let r = 0;
  if (perto) for (const u of cabem) { const d = deles[para.indexOf(u)]; d.ult = JSON.stringify({ ...json(d.ult, {}), vizinho: agora }); await banco(env, 'PATCH', 'avisos/' + u, { ap: d.ap, q: d.q || '{}', ult: d.ult }).catch(() => { }) }
  await Promise.all(envios.map(async a => {
    const t = TXT[a.l] || TXT.pt, ls = falas.map(m => fala(m, a.l == 'en')), q = await push(env, { token: a.t, notification: x.tipo == 'sos' ? { title: t.sos[0] + nome, body: t.sos[1] } : { title: perto ? 'LiveCity' : nome, body: x.tipo == 'mural' && !frase ? a.l == 'en' ? 'Posted a photo on the wall' : 'Publicou uma foto no mural' : ls.length ? ls.join('\n') : t[x.tipo] + frase }, data: { tipo: x.tipo, de: uid }, android: { priority: quieto ? 'NORMAL' : 'HIGH', ttl: ['casa', 'drop', 'perto'].includes(x.tipo) ? '3600s' : '86400s', notification: { channel_id: canalDe(a, canal), tag: x.tipo + uid, icon: 'aviso', color: '#2FC26F' } }, webpush: { headers: { TTL: ['casa', 'drop', 'perto'].includes(x.tipo) ? '3600' : '86400', Urgency: quieto ? 'normal' : 'high' } }, apns: { payload: { aps: { ...quieto ? {} : somDe(x.tipo == 'sos'), 'thread-id': x.tipo + uid, ...ls.length ? { alert: { title: nome, body: ls.at(-1) } } : {} } } } }).catch(() => null);
    if (q?.ok) r++; else if (q?.status == 404) mortos.push(a); // aparelho que desinstalou o app
  }));
  for (const u of [...new Set(mortos.map(a => a.u))].slice(0, 3)) { const a = mortos.find(a => a.u == u); await banco(env, 'PATCH', 'avisos/' + u, { ap: JSON.stringify(json(a.d.ap, []).filter(y => !mortos.some(m => m.t == y.t))), q: a.d.q || '{}', ult: a.d.ult || '{}' }).catch(() => { }) }
  return { r };
}
// Aviso de teste para o próprio aparelho. Confere com o Google na hora e envia 8 segundos depois, para dar tempo de sair do app
async function teste(uid, env, x, ctx) {
  const [d] = await docs(env, 'avisos/' + uid), a = json(d?.ap, []).find(a => a.t == x.token), ult = json(d?.ult, {}), agora = Date.now(); if (!a) throw new Falha(409, 'sem registro');
  if (agora - (ult.teste || 0) < 15e3) throw new Falha(429, 'espere');
  const m = { token: a.t, notification: { title: 'LiveCity', body: a.l == 'en' ? 'Notifications are working' : 'As notificações estão funcionando' }, data: { tipo: 'teste', de: uid }, android: { priority: 'HIGH', ttl: '600s', notification: { channel_id: canalDe(a, 'avisos'), tag: 'teste', icon: 'aviso', color: '#2FC26F' } }, webpush: { headers: { TTL: '600', Urgency: 'high' } }, apns: { payload: { aps: somDe() } } };
  const r = await push(env, m, true); if (!r.ok) { const e = (await r.json().catch(() => null))?.error; throw new Falha(424, `google ${r.status} ${e?.details?.find(y => y.errorCode)?.errorCode || e?.status || ''}`.trim()) }
  await banco(env, 'PATCH', 'avisos/' + uid, { ...d, ult: JSON.stringify({ ...ult, teste: agora }) });
  ctx?.waitUntil(new Promise(ok => setTimeout(ok, 8000)).then(() => push(env, m)).catch(() => { })); return { r: 'ok' };
}
const push = async (env, message, so) => fetch(`${base(env).fcm}/v1/projects/${conta(env).project_id}/messages:send`, { method: 'POST', headers: { authorization: 'Bearer ' + await entrar(env), 'content-type': 'application/json' }, body: JSON.stringify({ message, ...so ? { validate_only: true } : {} }) });

// ---- Aviso da virada: um agendamento da Cloudflare (Cron, 50-55 2 1 1 *, ou seja, 23:50 a 23:55 de Brasília) manda para todos os aparelhos que ligaram notificações.
// Vai em levas de 40 por minuto; a conta fica gravada antes de cada leva, então ninguém recebe duas vezes
const VIRADA = [Date.UTC(2027, 0, 1, 2, 49), Date.UTC(2027, 0, 1, 3, 0)], LEVA = 40;
const TXTV = { pt: ['Faltam 10 minutos! 🎆', 'Faça check-in onde você vai virar o ano e ganhe 5 rubis.'], en: ['10 minutes to go! 🎆', 'Check in where you are ringing in the new year and get 5 rubies.'] };
async function aparelhos(env) {
  const l = (await cru(env, ':runQuery', { structuredQuery: { from: [{ collectionId: 'avisos' }], limit: 1000 } })).filter(y => y.document).flatMap(y => json(abre(y.document).ap, []));
  return [...new Map(l.filter(a => TOKEN.test(a.t || '')).map(a => [a.t, a])).values()].sort((a, b) => a.t < b.t ? -1 : 1);
}
async function avisoVirada(env, agora) {
  if (agora < VIRADA[0] || agora > VIRADA[1]) return; const n = (await banco(env, 'GET', 'config/virada'))?.n || 0, l = (await aparelhos(env)).slice(n, n + LEVA); if (!l.length) return;
  await banco(env, 'PATCH', 'config/virada', { n: n + l.length });
  await Promise.all(l.map(a => { const [title, body] = TXTV[a.l] || TXTV.pt; return push(env, { token: a.t, notification: { title, body }, data: { tipo: 'virada', de: 'livecity' }, android: { priority: 'HIGH', ttl: '2400s', notification: { channel_id: canalDe(a, 'avisos'), tag: 'virada', icon: 'aviso', color: '#2FC26F' } }, webpush: { headers: { TTL: '2400', Urgency: 'high' } }, apns: { headers: { 'apns-expiration': String(Math.floor(agora / 1000) + 2400) }, payload: { aps: { ...somDe(), 'thread-id': 'virada' } } } }).catch(e => console.warn(e)) }));
}

// ---- Venda de rubis no site, pelo Mercado Pago (Pix ou cartão). Preço e quantidade valem só daqui; o app não escolhe quanto recebe. Valor em centavos.
// O crédito só entra depois de perguntar ao Mercado Pago se aquele pagamento foi aprovado, e uma vez só: pagamentos/{id} é criado junto com o crédito.
const PACOTES = { r10: [10, 998], r50: [50, 4499], r100: [100, 8999], r500: [500, 39999] };
const mpT = env => (env.MP_TOKEN || '').trim();
const mp = (env, metodo, caminho, dados, idem) => fetch(base(env).mp + caminho, { method: metodo, headers: { authorization: 'Bearer ' + mpT(env), 'content-type': 'application/json', ...idem ? { 'x-idempotency-key': idem } : {} }, ...dados ? { body: JSON.stringify(dados) } : {} });
const pacotes = async (uid, env, x) => ({ pacotes: mpT(env) ? Object.entries(PACOTES).map(([id, [n, v]]) => ({ id, n, v })) : [], loja: x.loja == 'apple' || x.loja == 'google' && await playOk(env), conta: x.loja ? await marca(uid) : '' });
async function comprar(uid, env, x, ctx, origem) {
  const pc = Object.hasOwn(PACOTES, x.p) && PACOTES[x.p]; if (!pc) throw new Falha(400, 'pacote'); if (!mpT(env)) throw new Falha(503, 'desligado');
  const [cad, cart] = await docs(env, 'cadastro/' + uid, 'carteiras/' + uid); if (!(cad?.nasc > 0) || cad.menor || !cart) throw new Falha(400, 'cadastro');
  const id = crypto.randomUUID().replace(/-/g, ''), volta = base(env).app + '?compra=' + id, [n, v] = pc;
  await banco(env, 'PATCH', 'compras/' + id, { uid, pacote: x.p, n, v, status: 'aberta', em: new Date() });
  const r = await mp(env, 'POST', '/checkout/preferences', { items: [{ id: x.p, title: n + ' rubis no LiveCity', quantity: 1, unit_price: v / 100, currency_id: 'BRL', category_id: 'virtual_goods' }], external_reference: id, notification_url: origem + '/mp?source_news=webhooks', back_urls: { success: volta, pending: volta, failure: volta }, auto_return: 'approved', statement_descriptor: 'LIVECITY', payment_methods: { excluded_payment_types: [{ id: 'ticket' }], installments: 1 } }, id);
  if (!r.ok) { console.error('mercado pago', r.status, (await r.text()).slice(0, 300)); throw new Falha(502, 'mercadopago') } const s = await r.json(); if (!/^https:\/\/[\w.-]*mercadopago\.com(\.br)?\//.test(s.init_point)) throw new Falha(502, 'mercadopago');
  return { id, url: s.init_point };
}
// Confere um pagamento e acerta a carteira: aprovado soma, devolvido ou contestado tira
async function acertar(env, p) {
  const ref = String(p.external_reference || ''), pid = String(p.id || ''); if (!/^[0-9a-f]{32}$/.test(ref) || !/^\d{1,30}$/.test(pid)) return 'nada';
  const [c, pago, volta] = await docs(env, 'compras/' + ref, 'pagamentos/' + pid, 'estornos/' + pid); if (!c) return 'nada';
  if (p.live_mode !== true && !env.TESTE) return 'nada';
  const nome = k => raiz(env) + '/' + k, campos = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, paraF(v)])), mexer = (col, n, status) => cru(env, ':commit', { writes: [
    { update: { name: nome(col + '/' + pid), fields: campos({ compra: ref, uid: c.uid, n: c.n, v: c.v, em: new Date() }) }, currentDocument: { exists: false } },
    { transform: { document: nome('carteiras/' + c.uid), fieldTransforms: [{ fieldPath: 'saldo', increment: { integerValue: String(n) } }] }, currentDocument: { exists: true } },
    { update: { name: nome('compras/' + ref), fields: campos({ status, pago: pid }) }, updateMask: { fieldPaths: ['status', 'pago'] } }] });
  if (p.status == 'approved') { if (pago) return 'paga'; if (p.currency_id != 'BRL' || Math.round(p.transaction_amount * 100) != c.v) return 'nada'; try { await mexer('pagamentos', c.n, 'paga') } catch (e) { if (!(await docs(env, 'pagamentos/' + pid))[0]) throw e } return 'paga' } // dois avisos juntos: só um entra
  if (['refunded', 'charged_back'].includes(p.status)) { if (pago && !volta) await mexer('estornos', -c.n, 'devolvida'); return 'devolvida' }
  return ['rejected', 'cancelled'].includes(p.status) ? 'recusada' : 'esperando';
}
async function verCompra(uid, env, x) {
  if (!/^[0-9a-f]{32}$/.test(x.id || '')) throw new Falha(400, 'compra'); const [c] = await docs(env, 'compras/' + x.id); if (!c || c.uid != uid) throw new Falha(404, 'compra'); if (c.status != 'aberta') return { r: c.status, n: c.n };
  const q = await mp(env, 'GET', '/v1/payments/search?sort=date_created&criteria=desc&external_reference=' + x.id); if (!q.ok) throw new Falha(502, 'mercadopago');
  const l = ((await q.json()).results || []).filter(p => p.external_reference == x.id), p = l.find(p => p.status == 'approved') || l[0]; return { r: p ? await acertar(env, p) : 'esperando', n: c.n };
}
// Aviso do Mercado Pago. O conteúdo não vale nada sozinho: serve só para saber qual pagamento perguntar a eles
async function avisoMp(req, env) {
  const q = new URL(req.url).searchParams, t = await req.text(), x = t.length < 6000 ? json(t, {}) : {}, id = String(x.data?.id || q.get('data.id') || ''); if (!mpT(env) || (x.type || q.get('type')) != 'payment' || !/^\d{1,30}$/.test(id)) return;
  const r = await mp(env, 'GET', '/v1/payments/' + id); if (r.status == 404) return; if (!r.ok) throw new Falha(502, 'mercadopago'); await acertar(env, await r.json());
}

// ---- Rubis comprados dentro dos apps: a Apple e o Google cobram, e aqui se confere a compra antes de creditar. Cada compra vale uma vez, só para a conta que comprou
const APP = 'br.livecity.app', LOJA = { rubis_10: 10, rubis_50: 50, rubis_100: 100, rubis_500: 500 };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), sha = async t => hex(await crypto.subtle.digest('SHA-256', typeof t == 'string' ? texto(t) : t));
// A compra feita no app leva este código, e assim ninguém usa a compra de outra pessoa
const marca = async uid => (await sha('livecity:' + uid)).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, '$1-$2-$3-$4-$5');
async function creditar(env, id, uid, n, de, vaga) {
  const [ja, cart] = await docs(env, 'pagamentos/' + id, 'carteiras/' + uid); if (ja) return ja.uid == uid ? { r: 'ja', n } : { r: 'outra' }; if (!cart) throw new Falha(400, 'cadastro');
  try { await mexerLoja(env, 'pagamentos', id, uid, n, de, vaga) } catch (e) { const [d] = await docs(env, 'pagamentos/' + id); if (d?.uid != uid) throw e; return { r: 'ja', n } } return { r: 'paga', n };
}
async function mexerLoja(env, col, id, uid, n, de, vaga) {
  const nome = k => raiz(env) + '/' + k, campos = Object.fromEntries(Object.entries({ compra: de, uid, n: Math.abs(n), em: new Date() }).map(([k, v]) => [k, paraF(v)]));
  await cru(env, ':commit', { writes: [{ update: { name: nome(`${col}/${id}`), fields: campos }, currentDocument: { exists: false } }, ...vaga ? [{ update: { name: nome(vaga), fields: { uid: paraF(uid), em: paraF(new Date()) } }, currentDocument: { exists: false } }] : [], { transform: { document: nome('carteiras/' + uid), fieldTransforms: [{ fieldPath: 'saldo', increment: { integerValue: String(n) } }] }, currentDocument: { exists: true } }] });
}
async function devolver(env, id, de) { const [p, v] = await docs(env, 'pagamentos/' + id, 'estornos/' + id); if (p && !v) await mexerLoja(env, 'estornos', id, p.uid, -p.n, de) }
// Compra de teste não custa nada: vale para o criador e, para os outros, só 3 vezes (é assim que a Apple e o Google experimentam a compra antes de aprovar o app; só quem o criador convida para testar consegue fazer)
async function credTeste(env, id, uid, n) {
  const [c, ja, ...v] = await docs(env, 'criador/unico', 'pagamentos/' + id, ...[1, 2, 3].map(i => `pagamentos/teste_${uid}_${i}`)); if (ja || c?.uid == uid) return creditar(env, id, uid, n, 'teste');
  const i = v.findIndex(x => !x); return i < 0 ? { r: 'teste' } : creditar(env, id, uid, n, 'teste', `pagamentos/teste_${uid}_${i + 1}`);
}

// Apple: a compra vem assinada. Confere os certificados até a raiz da Apple, sem precisar de chave nenhuma
const RAIZ = '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179'; // Apple Root CA - G3, publicada em support.apple.com/149945
function der(b, i = 0) { let n = b[i + 1], j = i + 2; if (n > 127) { let k = n & 127; for (n = 0; k--;) n = n * 256 + b[j++] } if (!(j + n <= b.length)) throw Error('der'); return { t: b[i], c: b.subarray(j, j + n), tudo: b.subarray(i, j + n), fim: j + n } }
const filhos = b => { const l = []; for (let i = 0; i < b.length;) { const x = der(b, i); l.push(x); i = x.fim } return l };
const dataDer = x => { const t = new TextDecoder().decode(x.c), a = x.t == 23 ? (t < '5' ? '20' : '19') + t : t; return Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8), +a.slice(8, 10), +a.slice(10, 12), +a.slice(12, 14)) };
function certificado(b) {
  const [tbs, alg, ass] = filhos(der(b).c), f = filhos(tbs.c).filter(x => x.t != 0xa0), ext = f.find(x => x.t == 0xa3), curva = hex(filhos(filhos(f[5].c)[0].c)[1].c);
  return { tbs: tbs.tudo, hash: { '2a8648ce3d040302': 'SHA-256', '2a8648ce3d040303': 'SHA-384' }[hex(filhos(alg.c)[0].c)], ass: ass.c.subarray(1), emissor: hex(f[2].c), dono: hex(f[4].c), de: dataDer(filhos(f[3].c)[0]), ate: dataDer(filhos(f[3].c)[1]), chave: f[5].tudo, curva: { '2a8648ce3d030107': 'P-256', '2b81040022': 'P-384' }[curva], ext: ext ? filhos(filhos(ext.c)[0].c).map(e => hex(filhos(e.c)[0].c)) : [] };
}
const chaveEC = c => crypto.subtle.importKey('spki', c.chave, { name: 'ECDSA', namedCurve: c.curva }, false, ['verify']);
async function assinou(pai, filho) {
  const t = pai.curva == 'P-384' ? 48 : 32, rs = filhos(der(filho.ass).c).map(x => { const v = x.c[0] ? x.c : x.c.subarray(1), o = new Uint8Array(t); if (v.length > t) throw Error('rs'); o.set(v, t - v.length); return o }), a = new Uint8Array(2 * t); a.set(rs[0]); a.set(rs[1], t);
  return !!filho.hash && filho.emissor == pai.dono && crypto.subtle.verify({ name: 'ECDSA', hash: filho.hash }, await chaveEC(pai), a, filho.tbs);
}
async function daApple(env, jws) {
  try {
    const [a, b, c] = String(jws).split('.'), cab = ler(a), d = ler(b), x5 = (cab.x5c || []).map(b64); if (cab.alg != 'ES256' || x5.length != 3 || await sha(x5[2]) != (env.RAIZ || RAIZ)) return null;
    const [folha, meio, raizA] = x5.map(certificado), t = +d.signedDate; if (!(t > 0) || [folha, meio, raizA].some(k => t < k.de || t > k.ate)) return null;
    if (!folha.ext.includes('2a864886f76364060b01') || !meio.ext.includes('2a864886f76364060201')) return null; // só os certificados que a Apple usa para compras
    if (!await assinou(raizA, meio) || !await assinou(meio, folha)) return null;
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await chaveEC(folha), b64(c), texto(a + '.' + b)) ? d : null;
  } catch (e) { console.warn('apple', e.message); return null }
}
async function compraApple(uid, env, x) {
  const d = await daApple(env, x.jws); if (!d) throw new Falha(400, 'assinatura'); const n = Object.hasOwn(LOJA, d.productId) && LOJA[d.productId], id = String(d.transactionId || '');
  if (d.bundleId != APP || !n || d.type != 'Consumable' || !/^\d{1,30}$/.test(id) || !['Production', 'Sandbox'].includes(d.environment)) throw new Falha(400, 'compra');
  if (d.appAccountToken && d.appAccountToken.toLowerCase() != await marca(uid)) return { r: 'outra' }; if (d.revocationDate) return { r: 'devolvida' };
  const q = n * Math.min(10, Math.max(1, d.quantity | 0)); return d.environment == 'Production' ? creditar(env, 'a' + id, uid, q, 'apple') : credTeste(env, 's' + id, uid, q);
}
// Aviso da Apple: só interessa a devolução do dinheiro
async function avisoApple(req, env) {
  const t = await req.text(), d = t.length < 60000 ? await daApple(env, json(t, {}).signedPayload) : null; if (!d || d.notificationType != 'REFUND' || d.data?.bundleId != APP) return;
  const c = await daApple(env, d.data.signedTransactionInfo); if (c?.bundleId == APP && /^\d{1,30}$/.test(c.transactionId)) await devolver(env, (c.environment == 'Production' ? 'a' : 's') + c.transactionId, 'apple');
}
// Google: pergunta direto à Google Play se a compra foi paga
const play = async (env, caminho) => fetch(`${base(env).play}/androidpublisher/v3/applications/${APP}/${caminho}`, { headers: { authorization: 'Bearer ' + await entrar(env) } });
let playEm = 0; async function playOk(env) { if (Date.now() - playEm < 36e5) return true; try { const r = await play(env, 'purchases/voidedpurchases?maxResults=1'); if (r.ok) playEm = Date.now(); return r.ok } catch { return false } }
const idG = async token => 'g' + (await sha(token)).slice(0, 40);
async function compraGoogle(uid, env, x, ctx) {
  if (!/^[\w.-]{20,1500}$/.test(x.token || '')) throw new Falha(400, 'compra'); const r = await play(env, 'purchases/productsv2/tokens/' + x.token); if ([400, 404, 410].includes(r.status)) throw new Falha(400, 'compra'); if (!r.ok) throw new Falha(502, 'google ' + r.status);
  const d = await r.json(), l = d.productLineItem || [], st = d.purchaseStateContext?.purchaseState; if (st == 'PENDING') return { r: 'esperando' }; if (st != 'PURCHASED') return { r: 'devolvida' };
  if (d.obfuscatedExternalAccountId && d.obfuscatedExternalAccountId.toLowerCase() != await marca(uid)) return { r: 'outra' };
  if (!l.length || l.some(i => !Object.hasOwn(LOJA, i.productId))) throw new Falha(400, 'compra'); const n = l.reduce((s, i) => s + LOJA[i.productId] * Math.min(10, Math.max(1, i.productOfferDetails?.quantity | 0)), 0), id = await idG(x.token);
  ctx?.waitUntil(devolvidasG(env).catch(e => console.warn(e))); return d.testPurchaseContext ? credTeste(env, id, uid, n) : creditar(env, id, uid, n, 'google');
}
// Dinheiro devolvido pelo Google nos últimos 30 dias: olha no máximo uma vez por hora
let devG = 0; async function devolvidasG(env) { if (Date.now() - devG < 36e5) return; devG = Date.now(); const r = await play(env, 'purchases/voidedpurchases?maxResults=100'); if (!r.ok) return; for (const v of ((await r.json()).voidedPurchases || []).slice(0, 12)) if (v.purchaseToken) await devolver(env, await idG(v.purchaseToken), 'google') }

// Abrir o endereço do servidor no navegador mostra o que já está certo, sem mostrar segredo nenhum
async function situacao(env) {
  const l = [], diz = (ok, t) => l.push((ok ? '✅ ' : '❌ ') + t);
  try { await banco(env, 'GET', 'config/idade'); diz(1, 'Firebase ligado') } catch (e) { diz(0, 'FIREBASE_CONTA: cole o arquivo .json inteiro') }
  // Um aparelho que não existe, só para validar: com a permissão certa, o Google reclama do aparelho (400 ou 404); sem ela, recusa (401 ou 403)
  try { const r = await push(env, { token: 'teste' }, true); diz([400, 404].includes(r.status), 'Notificações' + ([400, 404].includes(r.status) ? ' ligadas' : `: o Firebase recusou (${r.status})`)) } catch { diz(0, 'Notificações: sem acesso ao Firebase') }
  diz(1, 'Som da gota nos avisos');
  // Um fluxo que não existe: com a chave certa, a Didit reclama do fluxo (400); com a errada, recusa a chave (401 ou 403). Nada é criado.
  try { const r = env.DIDIT_CHAVE && await didit(env, 'POST', 'session/', { workflow_id: crypto.randomUUID(), vendor_data: 'teste' }), ok = r && r.status == 400; diz(ok, ok ? 'Didit ligada' : 'DIDIT_CHAVE: confira a chave da API' + (r ? ` (${r.status})` : '')) } catch { diz(0, 'A Didit não respondeu') }
  diz(/^[0-9a-f-]{36}$/i.test(fluxo(env)), /^[0-9a-f-]{36}$/i.test(fluxo(env)) ? 'Fluxo informado' : 'DIDIT_FLUXO: cole o Workflow ID'); 
  try { const r = mpT(env) && await mp(env, 'GET', '/users/me'), ok = r && r.ok && (env.TESTE || !mpT(env).startsWith('TEST-')); diz(ok, ok ? 'Mercado Pago ligado: rubis à venda no site' : 'MP_TOKEN: cole o Access Token de produção do Mercado Pago' + (r ? ` (${r.status})` : '')) } catch { diz(0, 'O Mercado Pago não respondeu') }
  diz(await playOk(env), await playOk(env) ? 'Google Play ligada: rubis à venda no Android' : 'Google Play: falta dar acesso à conta de serviço no Play Console (só para vender rubis no Android)');
  if (Date.now() < VIRADA[1]) try { diz(1, `Aviso da virada pronto: vai para ${(await aparelhos(env)).length} aparelhos às 23:50, se o agendamento estiver ligado na Cloudflare`) } catch { diz(0, 'Aviso da virada: não consegui ler os aparelhos') }
  return 'LiveCity, servidor\n\n' + l.join('\n') + '\n';
}
export default {
  async scheduled(ev, env, ctx) { ctx.waitUntil(avisoVirada(env, ev.scheduledTime)) },
  async fetch(req, env, ctx) {
    const h = { 'access-control-allow-origin': base(env).site, 'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'POST', 'cache-control': 'no-store', vary: 'origin' }, u = new URL(req.url).pathname;
    if (req.method == 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method == 'GET' && u == '/') return new Response(await situacao(env), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    if (req.method == 'POST' && u == '/mp') try { await avisoMp(req, env); return new Response('ok') } catch (e) { console.error(e); return new Response('', { status: 500 }) } // com erro, o Mercado Pago avisa de novo
    if (req.method == 'POST' && u == '/apple') try { await avisoApple(req, env); return new Response('ok') } catch (e) { console.error(e); return new Response('', { status: 500 }) }
    const fn = req.method == 'POST' && { '/iniciar': iniciar, '/conferir': conferir, '/ligar': ligar, '/desligar': desligar, '/avisar': avisar, '/teste': teste, '/rubis': pacotes, '/rubis/comprar': comprar, '/rubis/ver': verCompra, '/rubis/apple': compraApple, '/rubis/google': compraGoogle }[u]; if (!fn) return new Response('', { status: 404, headers: h });
    try { const t = await req.text(), x = t.length < (u == '/rubis/apple' ? 30000 : 6000) ? json(t, {}) : {}; return Response.json(await fn(await pessoa(req, env), env, x, ctx, new URL(req.url).origin), { headers: h }) } catch (e) { if (!(e instanceof Falha)) console.error(e); return Response.json({ erro: e instanceof Falha ? e.message : 'servidor' }, { status: e.status || 500, headers: h }) }
  },
};
