// Prepara a conta da Apple para o envio: cadastra o identificador do app e liga notificações e "Entrar com a Apple". Depois diz se a ficha do app já existe no App Store Connect.
// Usa a chave da API que está nos segredos do GitHub (APPLE_CHAVE, APPLE_CHAVE_ID, APPLE_EMISSOR). Nunca mostra a chave.
import { createPrivateKey, sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';
const { APPLE_CHAVE, APPLE_CHAVE_ID, APPLE_EMISSOR, GITHUB_OUTPUT } = process.env, ID = 'br.livecity.app';
if (!APPLE_CHAVE || !APPLE_CHAVE_ID || !APPLE_EMISSOR) throw Error('Faltam os segredos APPLE_CHAVE, APPLE_CHAVE_ID e APPLE_EMISSOR no GitHub.');
const b = x => Buffer.from(typeof x == 'string' ? x : JSON.stringify(x)).toString('base64url'), agora = Math.floor(Date.now() / 1000);
const corpo = b({ alg: 'ES256', kid: APPLE_CHAVE_ID.trim(), typ: 'JWT' }) + '.' + b({ iss: APPLE_EMISSOR.trim(), iat: agora, exp: agora + 900, aud: 'appstoreconnect-v1' });
const ficha = corpo + '.' + sign('sha256', Buffer.from(corpo), { key: createPrivateKey(APPLE_CHAVE.trim() + '\n'), dsaEncoding: 'ieee-p1363' }).toString('base64url');
const api = async (caminho, data) => {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + caminho, { method: data ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + ficha, 'Content-Type': 'application/json' }, body: data && JSON.stringify({ data }) }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(`Apple respondeu ${r.status} em ${caminho.split('?')[0]}: ${(j.errors || []).map(e => e.detail || e.title).join(' / ')}`); return j.data;
};
let app = (await api('bundleIds?limit=200&filter[identifier]=' + ID)).find(x => x.attributes.identifier == ID);
if (!app) { app = await api('bundleIds', { type: 'bundleIds', attributes: { identifier: ID, name: 'LiveCity', platform: 'IOS' } }); console.log('Identificador cadastrado: ' + ID) }
const tem = (await api(`bundleIds/${app.id}/bundleIdCapabilities`)).map(x => x.attributes.capabilityType);
for (const [tipo, settings] of [['PUSH_NOTIFICATIONS'], ['APPLE_ID_AUTH', [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }]]]) if (!tem.includes(tipo)) {
  await api('bundleIdCapabilities', { type: 'bundleIdCapabilities', attributes: { capabilityType: tipo, ...settings ? { settings } : {} }, relationships: { bundleId: { data: { type: 'bundleIds', id: app.id } } } }); console.log('Ligado: ' + tipo);
}
const fichaLoja = (await api('apps?filter[bundleId]=' + ID)).some(x => x.attributes.bundleId == ID), equipe = app.attributes.seedId;
console.log(`::notice title=Apple::identificador pronto, ficha na App Store: ${fichaLoja ? 'sim' : 'ainda não'}`);
if (!/^[A-Z0-9]{10}$/.test(equipe || '')) throw Error('Não achei o código da equipe.');
if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `ficha=${fichaLoja ? 'sim' : 'nao'}\nequipe=${equipe}\n`);
