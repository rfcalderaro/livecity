// O que muda quando o LiveCity roda como app de Android ou iPhone (Capacitor). No navegador, NATIVO é falso e só a parte de notificações é usada.
import { T } from './idioma.js?v=123';
const C = globalThis.Capacitor;
export const NATIVO = !!C?.isNativePlatform?.(), IOS = NATIVO && C.getPlatform() == 'ios';
// O Google não aceita login por janela dentro de um app: a conta é escolhida na tela do próprio celular
export async function tokenGoogle() {
  const r = await C.nativePromise('FirebaseAuthentication', 'signInWithGoogle', { skipNativeAuth: true });
  if (!r?.credential?.idToken) throw Error('sem token'); return r.credential.idToken;
}
// Entrar com a Apple, exigido por ela em apps que têm login do Google. Provedor ativo no Firebase desde 30/12
export const APPLE = true;
export async function tokenApple() {
  const r = await C.nativePromise('FirebaseAuthentication', 'signInWithApple', { skipNativeAuth: true }), c = r?.credential;
  if (!c?.idToken || !c.nonce) throw Error('sem token'); codigoApple = c.authorizationCode || ''; return { idToken: c.idToken, rawNonce: c.nonce };
}
let codigoApple = ''; // vale poucos minutos: serve para desfazer a ligação com a Apple ao apagar a conta, como ela exige
export async function soltarApple(chave, idToken) {
  if (!codigoApple) return; const r = await C.nativePromise('CapacitorHttp', 'request', { method: 'POST', url: 'https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key=' + chave, headers: { 'Content-Type': 'application/json' }, connectTimeout: 15000, readTimeout: 15000, data: { providerId: 'apple.com', tokenType: 'CODE', token: codigoApple, idToken } });
  codigoApple = ''; if (r.status != 200) throw Error('Apple ' + r.status);
}
export const sairGoogle = () => C.nativePromise('FirebaseAuthentication', 'signOut', {}).catch(() => { });
// Localização com o app em segundo plano. O Android mostra um aviso fixo enquanto ela estiver ligada
let vez = 0, atual = null;
export function seguir(chegou, falhou) {
  parar(); const minhaVez = ++vez;
  atual = C.nativeCallback('BackgroundGeolocation', 'addWatcher', { backgroundTitle: 'LiveCity', backgroundMessage: T('Sua localização está ligada. Desligue em "Quem pode ver você".'), requestPermissions: true, stale: false, distanceFilter: 10 }, (l, e) => {
    if (minhaVez != vez) return; if (e) return falhou(e.code == 'NOT_AUTHORIZED' ? 1 : 2); if (l) chegou({ latitude: l.latitude, longitude: l.longitude, accuracy: l.accuracy });
  });
}
export function parar() { vez++; const id = atual; atual = null; if (id) Promise.resolve(id).then(i => C.nativePromise('BackgroundGeolocation', 'removeWatcher', { id: i })).catch(() => { }) }
export const ajustes = () => C.nativePromise('BackgroundGeolocation', 'openSettings', {}).catch(() => { });
// Com o app em segundo plano, o Android segura a rede da página depois de 5 minutos. A posição então vai pela rede do próprio celular, pela API REST do Firestore, com as mesmas regras de acesso
const campo = v => v === null ? { nullValue: null } : typeof v == 'boolean' ? { booleanValue: v } : typeof v == 'number' ? Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(campo) } } : typeof v == 'object' ? { mapValue: { fields: campos(v) } } : { stringValue: String(v) };
const campos = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, campo(v)]));
export async function gravarFora(projeto, caminho, dados, ehAgora, token) {
  const horas = [], limpo = (o, pre) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => ehAgora(v) ? (horas.push(pre + k), []) : [[k, v && typeof v == 'object' && !Array.isArray(v) && !(v instanceof Date) ? limpo(v, pre + k + '.') : v]]));
  const base = `projects/${projeto}/databases/(default)/documents`, update = { name: `${base}/${caminho}`, fields: campos(limpo(dados, '')) };
  const r = await C.nativePromise('CapacitorHttp', 'request', { method: 'POST', url: `https://firestore.googleapis.com/v1/${base}:commit`, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, connectTimeout: 15000, readTimeout: 15000, data: { writes: [{ update, updateTransforms: horas.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })) }] } });
  if (r.status != 200) throw Object.assign(Error('Firestore ' + r.status), { code: r.status == 403 ? 'permission-denied' : 'unavailable' });
}
// ---- Notificações. No navegador chegam pelo avisos-sw.js; no iPhone, só com o LiveCity na Tela de Início
export const semAvisos = () => NATIVO || 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? '' : /iPhone|iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'instalar' : 'velho';
// Ajustes do celular para os avisos chegarem com o app fechado (aplicativo/Celular.java)
export const celular = m => C.nativePromise('Celular', m, {});
const LN = (m, o = {}) => C.nativePromise('LocalNotifications', m, o);
const FM = (m, o = {}) => C.nativePromise('FirebaseMessaging', m, o);
export const pedidoHttp = async (url, token, dados) => { const r = await C.nativePromise('CapacitorHttp', 'request', { method: 'POST', url, headers: { 'Content-Type': 'text/plain', Authorization: 'Bearer ' + token }, connectTimeout: 15000, readTimeout: 15000, data: JSON.stringify(dados) }); return r };
export const podeAvisar = async pedir => { if (!NATIVO) return (pedir && Notification.permission == 'default' ? await Notification.requestPermission() : Notification.permission) == 'granted'; let r = (await FM('checkPermissions')).receive; if (pedir && r != 'granted' && r != 'denied') r = (await FM('requestPermissions')).receive; return r == 'granted' && (await LN('areEnabled')).value !== false }; // o Xiaomi pode deixar os avisos desligados mesmo com a permissão dada
let gota = false; export const temGota = () => gota;
export async function aparelhoAvisos(cfg, servidorGota) {
  if (!NATIVO) { await navigator.serviceWorker.register('avisos-sw.js'); return (await import('./vendor/firebase-avisos.js')).pegar(cfg, await navigator.serviceWorker.ready) }
  // Canais só existem no Android, e o som de um canal não muda depois de criado: a gota precisou de canais novos. Os antigos ficam até o servidor saber que este aparelho tem a gota
  if (!IOS) {
    gota = !!(await celular('estado').catch(() => null))?.som; const canal = o => FM('createChannel', { vibration: true, ...o }), sos = { name: T('SOS da família'), importance: 5, visibility: 1 }, av = { name: T('Mensagens e avisos'), importance: 4, visibility: 0 };
    if (gota) { await canal({ id: 'gota_sos', sound: 'gota_sos', ...sos }); await canal({ id: 'gota', sound: 'gota', ...av }) }
    if (gota && servidorGota) for (const id of ['sos', 'avisos']) await FM('deleteChannel', { id }).catch(() => { }); else { await canal({ id: 'sos', ...sos }); await canal({ id: 'avisos', ...av }) }
    await canal({ id: 'quieto', name: T('Avisos da noite, sem som'), importance: 2, vibration: false, visibility: 0 });
  }
  return (await FM('getToken')).token;
}
export const esquecerAvisos = async () => { try { NATIVO ? await FM('deleteToken') : await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe() } catch (e) { console.warn(e) } };
// Com o app aberto, o Android entrega o aviso ao app em vez de mostrar. O app então mostra, menos se a pessoa já está vendo o assunto
// Fecha as notificações que já estão na tela e que a pessoa já viu em outro aparelho. A etiqueta é o tipo seguido de quem causou
const mostrados = new Map(), etiqueta = t => { const m = /^(msg|pedido|drop|membro|status|mural)(.+)$/.exec(t || ''); return m && { tipo: m[1], de: m[2] } };
export async function fecharAvisos(visto) {
  if (!NATIVO) { for (const n of await (await navigator.serviceWorker?.getRegistration())?.getNotifications?.() || []) if (n.data?.tipo && visto(n.data)) n.close(); return }
  const l = ((await FM('getDeliveredNotifications'))?.notifications || []).filter(n => { const d = etiqueta(n.tag) || (IOS && n.data?.tipo ? n.data : mostrados.get(+n.id)); return d && visto(d) }); if (!l.length) return; if (IOS) return void await FM('removeDeliveredNotifications', { notifications: l });
  const f = l.filter(n => n.tag), loc = l.filter(n => !n.tag).map(n => +n.id); if (f.length) await FM('removeDeliveredNotifications', { notifications: f }); if (loc.length) await LN('cancel', { notifications: loc.map(id => ({ id })) });
}
export const aoChegar = vendo => C.nativeCallback('FirebaseMessaging', 'addListener', { eventName: 'notificationReceived' }, e => {
  const n = e?.notification, d = n?.data || {}; if (!n?.title || vendo(d)) return; const h = new Date(Date.now() - 108e5).getUTCHours(), quieto = (h >= 22 || h < 7) && ['pedido', 'casa', 'drop', 'perto', 'membro', 'status', 'mural'].includes(d.tipo); let id = 7; for (const c of d.tipo + (d.de || '')) id = (id * 31 + c.charCodeAt(0)) % 2147483647;
  mostrados.set(id, { tipo: d.tipo, de: d.de }); LN('schedule', { notifications: [{ id, title: n.title, body: n.body || '', channelId: d.tipo == 'sos' ? gota ? 'gota_sos' : 'sos' : quieto ? 'quieto' : gota ? 'gota' : 'avisos', smallIcon: 'aviso', iconColor: '#2FC26F', isExactNotification: false, extra: { tipo: d.tipo, de: d.de } }] }).catch(x => console.warn(x));
});
// Aviso criado pelo próprio app, sem servidor
export const avisoLocal = (title, body, extra) => LN('schedule', { notifications: [{ id: 990 + Math.floor(Math.random() * 9e6), title, body, channelId: 'quieto', smallIcon: 'aviso', iconColor: '#2FC26F', isExactNotification: false, extra }] }).catch(e => console.warn(e));
// No iPhone, o toque também fica guardado pela parte nativa: vale quando o app estava fechado e o aviso do plugin não chega (aplicativo/preparar.mjs)
const PF = (m, o) => C.nativePromise('Preferences', m, o); let tocouEm = 0;
export const toqueGuardado = async fn => { if (!IOS) return; try { const v = (await PF('get', { key: 'toque' })).value; if (!v) return; await PF('remove', { key: 'toque' }); const d = JSON.parse(v); if (d.tipo && d.em > tocouEm + 1500 && Date.now() - d.em < 60000) { tocouEm = d.em; fn(d) } } catch { } }; // montagens antigas não têm este plugin
export const aoTocar = fn => !NATIVO ? navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.toque?.tipo) fn(e.data.toque) }) : C.nativeCallback('FirebaseMessaging', 'addListener', { eventName: 'notificationActionPerformed' }, e => { const d = e?.notification?.data; if (d?.tipo && Date.now() - tocouEm > 1500) { tocouEm = Date.now(); fn(d) } }) && C.nativeCallback('LocalNotifications', 'addListener', { eventName: 'localNotificationActionPerformed' }, e => { const d = e?.notification?.extra; if (d?.tipo) fn(d) });
// ---- Rubis comprados no app. Montagens antigas não têm este plugin: nelas LOJA fica vazio e nada aparece. A compra só é encerrada depois que o servidor credita; até lá, a loja a devolve em comprasAbertas
export const LOJA = NATIVO && C.PluginHeaders?.some(h => h.name == 'NativePurchases') ? IOS ? 'apple' : 'google' : '';
const NP = (m, o = {}) => C.nativePromise('NativePurchases', m, o);
export const produtosLoja = async ids => (await NP('getProducts', { productIdentifiers: ids, productType: 'inapp' })).products || [];
export const comprarLoja = (id, conta) => NP('purchaseProduct', { productIdentifier: id, productType: 'inapp', quantity: 1, isConsumable: true, autoAcknowledgePurchases: false, appAccountToken: conta });
export const comprasAbertas = async () => ((await NP('getUnfinishedTransactions')).transactions || []).filter(t => /^rubis_/.test(t.productIdentifier));
export const encerrarCompra = t => IOS ? NP('finishTransaction', { transactionId: t.transactionId }) : NP('consumePurchase', { purchaseToken: t.purchaseToken });
// ---- Atualização do app. O site novo é baixado em segundo plano, conferido pelo SHA-256 e entra na próxima abertura; se não abrir direito, o app volta sozinho para a versão que veio nele
const LU = (m, o = {}) => C.nativePromise('LiveUpdate', m, o), RELEASES = 'https://github.com/rfcalderaro/livecity/releases/';
export const appPronto = () => LU('ready').catch(() => { });
export const montagem = async () => (await fetch('montagem.json')).json();
export async function buscarVersao() {
  const r = await C.nativePromise('CapacitorHttp', 'request', { method: 'GET', url: RELEASES + 'download/site/site.json?' + Date.now(), connectTimeout: 15000, readTimeout: 15000 }); if (r.status != 200) throw Error('versão ' + r.status);
  const n = typeof r.data == 'string' ? JSON.parse(r.data) : r.data, eu = await montagem(); if (!/^[a-f0-9]{10}$/.test(n.id) || !/^[a-f0-9]{64}$/.test(n.sha256) || !String(n.url).startsWith(RELEASES + 'download/site/')) throw Error('versão inválida');
  if (n.id == eu.id || n.v < eu.v) return { tipo: 'atual', v: eu.v }; if (+(await LU('getVersionCode')).versionCode < ((IOS ? n.minimoIos : n.minimo) || 0)) return { tipo: 'apk', v: n.v, loja: await naLoja() };
  if ((await LU('getBlockedBundles')).bundleIds?.includes(n.id)) return { tipo: 'atual', v: eu.v };
  if (!(await LU('getDownloadedBundles')).bundleIds?.includes(n.id)) await LU('downloadBundle', { url: n.url, bundleId: n.id, checksum: n.sha256 });
  await LU('setNextBundle', { bundleId: n.id }); return { tipo: 'pronta', v: n.v };
}
export const reabrir = async () => { const id = atual; parar(); if (id) await Promise.race([id, new Promise(ok => setTimeout(ok, 1500))]).then(() => new Promise(ok => setTimeout(ok, 300))).catch(() => { }); await LU('reload') };
const naLoja = async () => !!(await celular('estado').catch(() => null))?.loja; // instalado pela Google Play: quem atualiza o app é ela
export const baixarApp = async () => { location.href = IOS ? 'https://apps.apple.com/app/id6854197466' : await naLoja() ? 'https://play.google.com/store/apps/details?id=br.livecity.app' : RELEASES + 'latest/download/LiveCity.apk' };
