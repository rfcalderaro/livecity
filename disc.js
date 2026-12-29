// Teste DISC simplificado, com perguntas próprias. Cada resposta soma 1 ponto para um perfil (escolha forçada).
// Ordem das respostas: D (Dominância), I (Influência), S (Estabilidade), C (Conformidade). A tela embaralha.
export const TIPOS = {
  D: { cor: '#e5263a', nome: 'Vermelho', perfil: 'Dominância', texto: 'Você vai direto ao ponto, gosta de desafio e decide rápido.' },
  I: { cor: '#f5b800', nome: 'Amarelo', perfil: 'Influência', texto: 'Você se conecta fácil, contagia o grupo e pensa em voz alta.' },
  S: { cor: '#18a957', nome: 'Verde', perfil: 'Estabilidade', texto: 'Você passa segurança, escuta de verdade e mantém o ritmo.' },
  C: { cor: '#1f6fff', nome: 'Azul', perfil: 'Conformidade', texto: 'Você organiza, confere os detalhes e gosta de fazer bem feito.' }
};
export const PERGUNTAS = [
  ['Num grupo novo, você costuma:', 'Tomar a frente', 'Puxar conversa', 'Ouvir primeiro', 'Observar como funciona'],
  ['Diante de um problema, você:', 'Resolve na hora', 'Chama gente para ajudar', 'Mantém a calma', 'Analisa as causas'],
  ['O que mais incomoda você?', 'Lentidão', 'Clima frio', 'Mudança brusca', 'Falta de cuidado'],
  ['Seus amigos diriam que você é:', 'Uma pessoa decidida', 'Uma pessoa animada', 'Uma pessoa leal', 'Uma pessoa caprichosa'],
  ['Para planejar uma viagem, você:', 'Define logo o destino', 'Junta a turma', 'Aceita o que for bom para todos', 'Monta o roteiro completo'],
  ['Numa discussão, você tende a:', 'Defender sua posição', 'Aliviar com bom humor', 'Buscar um acordo', 'Trazer fatos'],
  ['Você se sente melhor quando:', 'Vence um desafio', 'Recebe carinho e atenção', 'Está tudo em paz', 'Tudo saiu certo'],
  ['Ao aprender algo novo, você:', 'Já sai tentando', 'Aprende com outras pessoas', 'Vai aos poucos', 'Lê as instruções'],
  ['Num trabalho em equipe, você:', 'Cobra resultado', 'Anima o time', 'Apoia quem precisa', 'Cuida da qualidade'],
  ['Você decide com base em:', 'Resultado', 'Intuição e entusiasmo', 'Efeito nas pessoas', 'Dados e comparação'],
  ['Seu jeito de falar é:', 'Direto', 'Expressivo', 'Tranquilo', 'Preciso'],
  ['Quando os planos mudam, você:', 'Assume o controle', 'Vê o lado divertido', 'Precisa de um tempo', 'Refaz o plano'],
  ['Um elogio que você gosta de ouvir:', '"Você faz acontecer"', '"Você alegra o lugar"', '"Posso contar com você"', '"Ficou impecável"'],
  ['Sob pressão, você pode ficar:', 'Impaciente', 'Falando demais', 'Em silêncio', 'Exigente demais'],
  ['Numa festa, você:', 'Agita e organiza', 'Conversa com todo mundo', 'Fica com quem já conhece', 'Prefere uma boa conversa'],
  ['Você prefere tarefas:', 'Desafiadoras', 'Com muita gente', 'Com rotina clara', 'Com regras claras'],
  ['Numa compra importante, você:', 'Decide rápido', 'Pede opinião aos amigos', 'Fica com a marca de confiança', 'Compara tudo antes'],
  ['Quando alguém erra, você:', 'Fala na hora', 'Fala com jeito leve', 'Conversa em particular', 'Mostra como corrigir'],
  ['O que mais motiva você?', 'Autonomia', 'Reconhecimento', 'Segurança', 'Excelência'],
  ['Um medo que mais parece com você:', 'Perder o controle', 'Ser rejeitado', 'Perder a estabilidade', 'Cometer um erro']
].map(([q, ...r]) => ({ q, r: ['D', 'I', 'S', 'C'].map((t, i) => [t, r[i]]) }));
export const DESEMPATE = { q: 'Deu empate! Qual combina mais com você?', r: [['D', 'Coragem para agir'], ['I', 'Alegria de estar com gente'], ['S', 'Paciência e constância'], ['C', 'Capricho e lógica']] };
export function apurar(respostas) {
  const pontos = { D: 0, I: 0, S: 0, C: 0 }; for (const t of respostas) pontos[t]++;
  const max = Math.max(...Object.values(pontos)); return { pontos, lideres: Object.keys(pontos).filter(t => pontos[t] == max) };
}
