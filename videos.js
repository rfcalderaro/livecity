// Vídeo da conversa: no máximo 10 segundos, diminuído no próprio aparelho antes de enviar. Do original só saem a imagem e o som: o local e os dados da câmera ficam de fora.
export const MAX_S = 10, PARTE = 900000, PARTES = 3; // PARTE em letras de base64, dentro do limite do firestore.rules
const LADO = 640, erro = m => new Error(m);
const TIPOS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const podeVideo = () => !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream && TIPOS.some(t => MediaRecorder.isTypeSupported(t));
const espera = (el, ev, ms = 12000) => new Promise((ok, ruim) => {
  const fim = f => () => { clearTimeout(t); el.removeEventListener(ev, bom); el.removeEventListener('error', mau); f() }, bom = fim(ok), mau = fim(() => ruim(erro('video'))), t = setTimeout(mau, ms);
  el.addEventListener(ev, bom); el.addEventListener('error', mau);
});
const tela = v => { const k = Math.min(1, LADO / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'), par = n => Math.max(2, Math.round(n * k / 2) * 2); c.width = par(v.videoWidth); c.height = par(v.videoHeight); return c };
// Abre o arquivo e tira 3 imagens (começo, meio e fim) para a capa e para o filtro
export async function abrirVideo(arq) {
  const url = URL.createObjectURL(arq), v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url }); v.setAttribute('playsinline', ''); v.className = 'oculto'; document.body.append(v);
  const fecha = () => { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url) };
  try {
    if (v.readyState < 1) await espera(v, 'loadedmetadata');
    if (!Number.isFinite(v.duration)) { const p = espera(v, 'durationchange'); v.currentTime = 1e7; await p; v.currentTime = 0 } // gravação do Chrome vem sem a duração
    if (!v.videoWidth || !(v.duration > .2)) throw erro('video');
    await v.play().catch(() => { }); v.pause(); const dur = Math.min(MAX_S, v.duration), quadros = [];
    for (const f of [.05, .5, .92]) { const p = espera(v, 'seeked'); v.currentTime = dur * f; await p; await new Promise(ok => setTimeout(ok, 60)); const c = tela(v); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); quadros.push(c) }
    return { v, url, dur, corta: v.duration > MAX_S + .3, quadros, fecha };
  } catch (e) { fecha(); throw e.message == 'video' ? e : erro('video') }
}
let som = null;
// Toca o vídeo sem som para a pessoa e grava uma cópia menor. Leva o tempo do vídeo. Precisa ser chamado por um toque, por causa do som no iPhone
export async function comprimir({ v, dur }, progresso, vivo = () => true) {
  const c = tela(v), x = c.getContext('2d'), fluxo = c.captureStream(24); let fio = null, saida = null; v.pause(); v.currentTime = 0;
  try { som ??= new (window.AudioContext || window.webkitAudioContext)(); som.resume(); v.fonte ??= som.createMediaElementSource(v); saida = som.createMediaStreamDestination(); v.fonte.connect(saida); v.muted = false; for (const t of saida.stream.getAudioTracks()) fluxo.addTrack(t) } catch (e) { console.warn(e); v.muted = true }
  const tipo = TIPOS.find(t => MediaRecorder.isTypeSupported(t)), g = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: 500000, audioBitsPerSecond: 32000 }), pedacos = [];
  g.ondataavailable = e => { if (e.data.size) pedacos.push(e.data) };
  try {
    x.drawImage(v, 0, 0, c.width, c.height); const parou = new Promise(ok => { g.onstop = ok });
    await v.play().catch(async () => { v.muted = true; await v.play() }); g.start(500);
    await new Promise((ok, ruim) => { let ult = -1, em = performance.now(); fio = setInterval(() => {
      if (!vivo()) return ruim(erro('parou')); const t = v.currentTime; if (t != ult) { ult = t; em = performance.now() } else if (!v.ended && performance.now() - em > 6000) return ruim(erro('video'));
      x.drawImage(v, 0, 0, c.width, c.height); progresso(Math.min(1, t / dur)); if (v.ended || t >= dur - .02) ok();
    }, 1000 / 24) });
    clearInterval(fio); g.stop(); await parou;
  } finally { clearInterval(fio); v.pause(); if (g.state != 'inactive') g.stop(); if (saida) v.fonte.disconnect(saida); for (const t of fluxo.getTracks()) t.stop() }
  const b = new Blob(pedacos, { type: tipo.split(';')[0] }), d = await new Promise((ok, ruim) => { const l = new FileReader(); l.onload = () => ok(l.result.slice(l.result.indexOf(',') + 1)); l.onerror = () => ruim(erro('video')); l.readAsDataURL(b) });
  if (!d.length) throw erro('video'); if (d.length > PARTE * PARTES) throw erro('grande');
  return { tipo: b.type, dur: Math.max(.3, +dur.toFixed(1)), partes: d.match(new RegExp(`.{1,${PARTE}}`, 'g')), url: URL.createObjectURL(b) };
}
export const juntar = (partes, tipo) => { const s = atob(partes.join('')), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return URL.createObjectURL(new Blob([a], { type: tipo == 'video/webm' ? tipo : 'video/mp4' })) };
