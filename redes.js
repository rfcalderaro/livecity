// Redes sociais do perfil: guarda só o nome de usuário e monta o link aqui.
export const REDES = {
  instagram: ['Instagram', 'https://www.instagram.com/'], tiktok: ['TikTok', 'https://www.tiktok.com/@'], facebook: ['Facebook', 'https://www.facebook.com/'],
  x: ['X', 'https://x.com/'], youtube: ['YouTube', 'https://www.youtube.com/@'], linkedin: ['LinkedIn', 'https://www.linkedin.com/in/']
};
export const OK = /^[A-Za-z0-9._-]{1,60}$/;
// Aceita "@nome", "nome" ou o link colado do perfil. Devolve '' se vazio e null se não der para entender.
export function usuario(rede, texto) {
  let t = String(texto).trim(); if (!t) return '';
  if (/[/?]/.test(t)) {
    const dominio = { x: '(?:x|twitter)' }[rede] || rede, m = t.match(new RegExp('^(?:https?://)?(?:[\\w-]+[.])*' + dominio + '[.]com(?:[.]br)?/(.*)$', 'i')); if (!m) return null;
    const id = rede == 'facebook' && m[1].match(/^profile[.]php[?](?:.*&)?id=(\d+)/); t = id ? id[1] : m[1].replace(/^in\//, '').split(/[/?#]/)[0];
  }
  t = t.replace(/^@/, ''); return OK.test(t) ? t : null;
}
