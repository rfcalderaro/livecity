// Português ou inglês. O texto em português é a chave; a tradução fica em ingles.js, baixado só por quem usa inglês.
// Na primeira vez segue o idioma do aparelho. Trocar de idioma recarrega o app.
// '?l=en' ou '?l=pt' no endereço: escolha feita na página de links
const salvo = (() => { try { const l = /[?&]l=(pt|en)\b/.exec(globalThis.location?.search || '')?.[1]; if (l) localStorage.setItem('lc_lingua', l); return localStorage.getItem('lc_lingua') } catch { } })();
export const LINGUA = salvo == 'en' || salvo == 'pt' ? salvo : /^pt/i.test(globalThis.navigator?.language || 'pt') ? 'pt' : 'en';
export const EN = LINGUA == 'en', LOC = EN ? 'en-GB' : 'pt-BR', HL = EN ? 'en' : 'pt-BR';
const D = EN ? (await import('./ingles.js?v=125')).default : {};
const monta = (t, v) => t.replace(/\{(\d)\}/g, (_, i) => v[i]);
// T('texto') ou T`texto com ${valor}`
export const T = (s, ...v) => { const k = typeof s == 'string' ? s : s.reduce((a, x, i) => a + '{' + (i - 1) + '}' + x); return monta(Object.hasOwn(D, k) ? D[k] : k, v) };
// Textos que ficam gravados em português (movimentos, status, trabalho, rotina das IAs) e são traduzidos só na hora de mostrar
const REGRAS = [[/^Fez check-in: (.+)$/, m => 'Checked in: ' + TD(m[1])], [/^Trabalhando (?:na|no|em) (?!casa$)(.+)$/, m => 'Working at ' + m[1]], [/^Chegou (?:na|no|em) (.+)$/, m => 'Arrived at ' + m[1]], [/^Está (?:na|no|em) (.+)$/, m => 'Is at ' + m[1]], [/^Indo para a casa da (.+)$/, m => `Heading to ${m[1]}'s place`], [/^Indo para (?:[ao] )?(.+)$/, m => 'Heading to ' + m[1]]];
const COM = /^(.+?)( com (?:a Lívia e o Caio|a Lívia e a Nina|o Caio e a Nina|o Kauã|a mãe))?$/;
export function TD(s) {
  if (!EN || !s) return s; if (Object.hasOwn(D, s)) return D[s]; const t = s.replace('obra da Rua Luiz Barata', 'the Rua Luiz Barata construction site');
  for (const m of t.matchAll(/(?<=^| )[Nn][ao] /g)) { const [, onde, com = ''] = COM.exec(t.slice(m.index + 3)) || []; const k = t.slice(0, m.index) + '@' + com; if (/^(?:the )?[A-ZÀ-Ú]/.test(onde || '') && Object.hasOwn(D, k)) return D[k].replace('@', () => 'at ' + onde) }
  for (const [r, f] of REGRAS) { const m = r.exec(t); if (m) return f(m) } return s;
}
// Textos fixos do index.html
export function traduzPagina() {
  if (!EN) return; document.documentElement.lang = 'en';
  for (const e of document.querySelectorAll('#abre,#app *,#app')) { const a = e.getAttribute('aria-label'); if (a) e.setAttribute('aria-label', T(a)); for (const n of e.childNodes) if (n.nodeType == 3 && n.data.trim()) n.data = T(n.data.trim()) }
}
