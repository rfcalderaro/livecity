// O que muda quando o LiveCity roda como app de Android ou iPhone (Capacitor). No navegador, NATIVO é falso e só a parte de notificações é usada.
import { T } from './idioma.js?v=42';
const C = globalThis.Capacitor;
export const NATIVO = !!C?.isNativePlatform?.();
// O Google não aceita login por janela dentro de um app: a conta é escolhida na tela do próprio celular
export async function tokenGoogle() {
  const r = await C.nativePromise('FirebaseAuthentication', 'signInWithGoogle', { skipNativeAuth: true });
  if (!r?.credential?.idToken) throw Error('sem token'); return r.credential.idToken;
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
const FM = (m, o = {}) => C.nativePromise('FirebaseMessaging', m, o);
export const pedidoHttp = async (url, token, dados) => { const r = await C.nativePromise('CapacitorHttp', 'request', { method: 'POST', url, headers: { 'Content-Type': 'text/plain', Authorization: 'Bearer ' + token }, connectTimeout: 15000, readTimeout: 15000, data: JSON.stringify(dados) }); return r.status };
export const podeAvisar = async pedir => { if (!NATIVO) return (pedir && Notification.permission == 'default' ? await Notification.requestPermission() : Notification.permission) == 'granted'; let r = (await FM('checkPermissions')).receive; if (pedir && r != 'granted' && r != 'denied') r = (await FM('requestPermissions')).receive; return r == 'granted' };
export async function aparelhoAvisos(cfg) {
  if (!NATIVO) { await navigator.serviceWorker.register('avisos-sw.js'); return (await import('./vendor/firebase-avisos.js')).pegar(cfg, await navigator.serviceWorker.ready) }
  await FM('createChannel', { id: 'sos', name: T('SOS da família'), importance: 5, vibration: true, visibility: 1 }); await FM('createChannel', { id: 'avisos', name: T('Mensagens e avisos'), importance: 4, vibration: true, visibility: 0 }); await FM('createChannel', { id: 'quieto', name: T('Avisos da noite, sem som'), importance: 2, visibility: 0 });
  return (await FM('getToken')).token;
}
export const esquecerAvisos = async () => { try { NATIVO ? await FM('deleteToken') : await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe() } catch (e) { console.warn(e) } };
export const aoTocar = fn => !NATIVO ? navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.toque?.tipo) fn(e.data.toque) }) : C.nativeCallback('FirebaseMessaging', 'addListener', { eventName: 'notificationActionPerformed' }, e => { const d = e?.notification?.data; if (d?.tipo) fn(d) });
