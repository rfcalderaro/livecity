// Copia os padrões de moderacao.js para dentro do firestore.rules
import fs from 'fs'; import { PADROES } from '../moderacao.js';
const f = new URL('../firestore.rules', import.meta.url), s = fs.readFileSync(f, 'utf8');
fs.writeFileSync(f, s.replace(/(\/\/ <moderacao>)[\s\S]*?(\n *\/\/ <\/moderacao>)/, (_, a, b) => a + `\n    function limpo(t) { return ${PADROES.map(p => `!t.lower().matches('.*${p}.*')`).join(' && ')} && !t.matches('.*[\\\\n\\\\r].*'); }` + b));
