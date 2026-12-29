// O que muda quando o LiveCity roda como app de Android ou iPhone (Capacitor). No navegador, NATIVO é falso e nada aqui é usado.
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
  atual = C.nativeCallback('BackgroundGeolocation', 'addWatcher', { backgroundTitle: 'LiveCity', backgroundMessage: 'Sua localização está ligada. Desligue em "Quem pode ver você".', requestPermissions: true, stale: false, distanceFilter: 10 }, (l, e) => {
    if (minhaVez != vez) return; if (e) return falhou(e.code == 'NOT_AUTHORIZED' ? 1 : 2); if (l) chegou({ latitude: l.latitude, longitude: l.longitude, accuracy: l.accuracy });
  });
}
export function parar() { vez++; const id = atual; atual = null; if (id) Promise.resolve(id).then(i => C.nativePromise('BackgroundGeolocation', 'removeWatcher', { id: i })).catch(() => { }) }
export const ajustes = () => C.nativePromise('BackgroundGeolocation', 'openSettings', {}).catch(() => { });
