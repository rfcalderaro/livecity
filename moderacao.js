// Filtro de palavras obscenas. Os mesmos padrões vão para o firestore.rules (rode: node ferramentas/regras.mjs),
// então o servidor recusa o texto mesmo que alguém contorne o app.
// "*" no fim aceita qualquer continuação (caralh* pega "caralho"). Sem "*", só a palavra inteira.
const PALAVRAS = 'cu cus cuzao cuzoes cuzinho puta putas puto putos putinh* putaria* putona caralh* porra* foda foder* fode fodase fodas fodid* fudid* fuder* merda* bosta* buceta* boceta* bucet* xota xoxota* piroca* piroqu* punhet* boquet* siririca* arrombad* vagabund* vadia vadias viado* viadinh* corno cornos fdp vsf vtnc pqp tnc krl crl pnc nudes porno* sexo sexual gozad* gozar suruba* estupr* pedofil* nazis* hitler fuck* shit shits shitty bitch* pussy dick cock cunt* whore* porn nigg* rape'.split(' ');
const LETRA = { a: '[aáàâãä4@]', e: '[eéèêë3]', i: '[iíìîï1!]', o: '[oóòôõö0]', u: '[uúùûüv]', c: '[cçk]', s: '[s5$z]', z: '[zs]', k: '[kc]' };
const uma = w => [...w.replace('*', '')].map(l => (LETRA[l] || l) + '+').join('[._*-]?') + (w.endsWith('*') ? '' : '(?:$|[^a-z0-9à-ÿ])');
// Em partes, porque o Firestore aceita no máximo 4096 caracteres por padrão.
export const PADROES = [0, 1, 2].map(n => '(?:^|[^a-z0-9à-ÿ])(?:' + PALAVRAS.filter((_, i) => i % 3 === n).map(uma).join('|') + ')');
const RUINS = PADROES.map(p => new RegExp(p)), LINK = /https?:|www[.]|[.](?:com|net|org|br|me|ly|gg)(?:$|[^a-z])/;
export const improprio = t => RUINS.some(r => r.test(String(t).toLowerCase()));
export const temLink = t => LINK.test(String(t).toLowerCase());
