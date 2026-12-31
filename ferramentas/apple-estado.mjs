// Só leitura: diz em que pé está a análise do app no App Store Connect. Não muda nada e nunca mostra a chave.
import { createPrivateKey, sign } from 'node:crypto';
const { APPLE_CHAVE, APPLE_CHAVE_ID, APPLE_EMISSOR } = process.env, b = x => Buffer.from(JSON.stringify(x)).toString('base64url'), t = Math.floor(Date.now() / 1000);
const c = b({ alg: 'ES256', kid: APPLE_CHAVE_ID.trim(), typ: 'JWT' }) + '.' + b({ iss: APPLE_EMISSOR.trim(), iat: t, exp: t + 600, aud: 'appstoreconnect-v1' });
const f = c + '.' + sign('sha256', Buffer.from(c), { key: createPrivateKey(APPLE_CHAVE.trim() + '\n'), dsaEncoding: 'ieee-p1363' }).toString('base64url');
const api = async u => { const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + u, { headers: { Authorization: 'Bearer ' + f } }), j = await r.json().catch(() => ({})); if (!r.ok) throw Error(`Apple respondeu ${r.status} em ${u.split('?')[0]}`); return j.data };
const A = 'apps/6854197466/';
for (const v of await api(A + 'appStoreVersions?limit=5')) console.log(`::notice title=Versão ${v.attributes.versionString}::${v.attributes.appVersionState || v.attributes.appStoreState}, lançamento ${v.attributes.releaseType}`);
for (const r of await api('reviewSubmissions?filter[app]=6854197466&limit=5')) console.log(`::notice title=Envio para análise::${r.attributes.state}, enviado em ${r.attributes.submittedDate || '-'}`);
