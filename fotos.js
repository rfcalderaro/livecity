// Fotos do mural: diminui no aparelho (o que também tira o local e os dados da câmera) e confere se não é imprópria antes de enviar.
const LADO = 1080, MAX = 380000; // MAX em letras do data:, dentro do limite do firestore.rules
export const FOTO_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const abre = arq => new Promise((ok, ruim) => { const u = URL.createObjectURL(arq), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i) }; i.onerror = () => { URL.revokeObjectURL(u); ruim(new Error('imagem')) }; i.src = u });
// Na conversa a foto vai inteira e maior, para um print do computador continuar legível
export async function preparar(arq, inteira) {
  const i = await abre(arq), w = i.naturalWidth, h = i.naturalHeight, r = inteira ? Math.min(4, Math.max(.25, w / h)) : Math.min(1.91, Math.max(.8, w / h)); // fora de 4:5 a 1,91:1, corta o excesso como no Instagram
  const cw = Math.min(w, h * r), ch = cw / r; let lado = inteira ? 1600 : LADO;
  for (let q = .82; ; q -= .12) {
    if (q < .4) { q = .7; lado *= .75 } const k = Math.min(1, lado / Math.max(cw, ch)), c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', q); if (d.length <= MAX) return { d, r: +(c.width / c.height).toFixed(3), c };
  }
}
// Quadrado pequeno, do meio da foto, para a comunidade. Cabe no limite do firestore.rules
export function miniatura(o) {
  const l = Math.min(o.width, o.height), c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d').drawImage(o, (o.width - l) / 2, (o.height - l) / 2, l, l, 0, 0, 160, 160);
  for (let q = .8; ; q -= .1) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 24000 || q < .3) return d }
}
let modelo = null;
const script = u => new Promise((ok, ruim) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); ruim(new Error('filtro')) }; document.head.append(s) });
const filtro = () => modelo ??= (async () => { for (const f of ['model.min.js', 'group1-shard1of1.min.js', 'nsfwjs.min.js']) await script('vendor/nsfw/' + f); return window.nsfwjs.load('MobileNetV2') })().catch(e => { modelo = null; throw e });
// O filtro roda no próprio aparelho: a foto só sai daqui depois de aprovada
export const barrada = async c => julgar(await (await filtro()).classify(c));
export const julgar = l => { const v = Object.fromEntries(l.map(x => [x.className, x.probability])); return (v.Porn || 0) + (v.Hentai || 0) > .5 || (v.Porn || 0) + (v.Hentai || 0) + (v.Sexy || 0) > .85 && (v.Porn || 0) > .2 };
export const emUrl = d => { const b = atob(d.slice(23)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return URL.createObjectURL(new Blob([a], { type: 'image/jpeg' })) };
