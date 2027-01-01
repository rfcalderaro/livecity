// Teste DISC simplificado, com perguntas próprias. Cada resposta soma 1 ponto para um perfil (escolha forçada).
// Ordem das respostas: D (Dominância), I (Influência), S (Estabilidade), C (Conformidade). A tela embaralha.
import { T } from './idioma.js?v=116';
export const TIPOS = {
  D: { cor: '#e5263a', nome: T('Vermelho'), perfil: T('Dominância'), texto: T('Você vai direto ao ponto, gosta de desafio e decide rápido.') },
  I: { cor: '#f5b800', nome: T('Amarelo'), perfil: T('Influência'), texto: T('Você se conecta fácil, contagia o grupo e pensa em voz alta.') },
  S: { cor: '#18a957', nome: T('Verde'), perfil: T('Estabilidade'), texto: T('Você passa segurança, escuta de verdade e mantém o ritmo.') },
  C: { cor: '#1f6fff', nome: T('Azul'), perfil: T('Conformidade'), texto: T('Você organiza, confere os detalhes e gosta de fazer bem feito.') }
};
export const PERGUNTAS = [
  [T('Num grupo novo, você costuma:'), T('Tomar a frente'), T('Puxar conversa'), T('Ouvir primeiro'), T('Observar como funciona')],
  [T('Diante de um problema, você:'), T('Resolve na hora'), T('Chama gente para ajudar'), T('Mantém a calma'), T('Analisa as causas')],
  [T('O que mais incomoda você?'), T('Lentidão'), T('Clima frio'), T('Mudança brusca'), T('Falta de cuidado')],
  [T('Seus amigos diriam que você é:'), T('Uma pessoa decidida'), T('Uma pessoa animada'), T('Uma pessoa leal'), T('Uma pessoa caprichosa')],
  [T('Para planejar uma viagem, você:'), T('Define logo o destino'), T('Junta a turma'), T('Aceita o que for bom para todos'), T('Monta o roteiro completo')],
  [T('Numa discussão, você tende a:'), T('Defender sua posição'), T('Aliviar com bom humor'), T('Buscar um acordo'), T('Trazer fatos')],
  [T('Você se sente melhor quando:'), T('Vence um desafio'), T('Recebe carinho e atenção'), T('Está tudo em paz'), T('Tudo saiu certo')],
  [T('Ao aprender algo novo, você:'), T('Já sai tentando'), T('Aprende com outras pessoas'), T('Vai aos poucos'), T('Lê as instruções')],
  [T('Num trabalho em equipe, você:'), T('Cobra resultado'), T('Anima o time'), T('Apoia quem precisa'), T('Cuida da qualidade')],
  [T('Você decide com base em:'), T('Resultado'), T('Intuição e entusiasmo'), T('Efeito nas pessoas'), T('Dados e comparação')],
  [T('Seu jeito de falar é:'), T('Direto'), T('Expressivo'), T('Tranquilo'), T('Preciso')],
  [T('Quando os planos mudam, você:'), T('Assume o controle'), T('Vê o lado divertido'), T('Precisa de um tempo'), T('Refaz o plano')],
  [T('Um elogio que você gosta de ouvir:'), T('"Você faz acontecer"'), T('"Você alegra o lugar"'), T('"Posso contar com você"'), T('"Ficou impecável"')],
  [T('Sob pressão, você pode ficar:'), T('Impaciente'), T('Falando demais'), T('Em silêncio'), T('Exigente demais')],
  [T('Numa festa, você:'), T('Agita e organiza'), T('Conversa com todo mundo'), T('Fica com quem já conhece'), T('Prefere uma boa conversa')],
  [T('Você prefere tarefas:'), T('Desafiadoras'), T('Com muita gente'), T('Com rotina clara'), T('Com regras claras')],
  [T('Numa compra importante, você:'), T('Decide rápido'), T('Pede opinião aos amigos'), T('Fica com a marca de confiança'), T('Compara tudo antes')],
  [T('Quando alguém erra, você:'), T('Fala na hora'), T('Fala com jeito leve'), T('Conversa em particular'), T('Mostra como corrigir')],
  [T('O que mais motiva você?'), T('Autonomia'), T('Reconhecimento'), T('Segurança'), T('Excelência')],
  [T('Um medo que mais parece com você:'), T('Perder o controle'), T('Ser rejeitado'), T('Perder a estabilidade'), T('Cometer um erro')]
].map(([q, ...r]) => ({ q, r: ['D', 'I', 'S', 'C'].map((t, i) => [t, r[i]]) }));
export const DESEMPATE = { q: T('Deu empate! Qual combina mais com você?'), r: [['D', T('Coragem para agir')], ['I', T('Alegria de estar com gente')], ['S', T('Paciência e constância')], ['C', T('Capricho e lógica')]] };
export function apurar(respostas) {
  const pontos = { D: 0, I: 0, S: 0, C: 0 }; for (const t of respostas) pontos[t]++;
  const max = Math.max(...Object.values(pontos)); return { pontos, lideres: Object.keys(pontos).filter(t => pontos[t] == max) };
}
