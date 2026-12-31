// Lugares que a pessoa pode marcar à mão. A marca fica só no aparelho dela, por isso a lista pode ter de tudo.
import { TD } from './idioma.js?v=110';
export const OPCOES = {
  'Dia a dia': ['Casa', 'Trabalho', 'Casa de amigo', 'Casa da família', 'Casa do meu amor', 'Escola ou faculdade', 'Curso', 'Creche', 'Biblioteca', 'Coworking', 'Reunião'],
  'Compras': ['Mercado', 'Padaria', 'Farmácia', 'Shopping', 'Feira', 'Açougue', 'Hortifruti', 'Loja de roupas', 'Loja de calçados', 'Loja de eletrônicos', 'Loja de móveis', 'Material de construção', 'Papelaria', 'Livraria', 'Pet shop', 'Ótica', 'Banca de jornal', 'Loja de presentes', 'Floricultura', 'Camelódromo'],
  'Comer e beber': ['Restaurante ou bar', 'Lanchonete', 'Pizzaria', 'Hamburgueria', 'Churrascaria', 'Café', 'Sorveteria', 'Açaí', 'Doceria', 'Food truck', 'Boteco', 'Praça de alimentação'],
  'Esporte e saúde': ['Academia', 'Crossfit', 'Pilates ou yoga', 'Quadra ou campo', 'Piscina', 'Luta ou dança', 'Pista de corrida', 'Ciclovia', 'Hospital', 'Posto de saúde', 'Consultório', 'Dentista', 'Laboratório', 'Fisioterapia', 'Terapia', 'Veterinário'],
  'Beleza e serviços': ['Salão de beleza', 'Barbearia', 'Manicure', 'Estética ou spa', 'Tatuagem', 'Banco', 'Lotérica', 'Correios', 'Cartório', 'Oficina', 'Lava a jato', 'Posto de gasolina', 'Lavanderia', 'Costureira', 'Assistência técnica', 'Órgão público', 'Delegacia'],
  'Lazer': ['Parque ou praça', 'Praia', 'Cachoeira ou trilha', 'Cinema', 'Teatro', 'Museu', 'Show', 'Festa', 'Balada', 'Estádio', 'Clube', 'Sítio ou chácara', 'Karaokê', 'Sinuca ou boliche', 'Jogos', 'Parque de diversões', 'Zoológico', 'Churrasco'],
  'Fé e comunidade': ['Igreja', 'Templo', 'Terreiro', 'Centro espírita', 'Sinagoga', 'Mesquita', 'Trabalho voluntário', 'Associação de moradores', 'Cemitério'],
  'Viagem e transporte': ['Estação de trem', 'Metrô', 'Ponto de ônibus', 'Rodoviária', 'Aeroporto', 'Barca ou porto', 'Estacionamento', 'Hotel ou pousada', 'Ponto turístico', 'Pedágio ou estrada']
};
const simples = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const achar = b => { const q = simples(b); return Object.entries(OPCOES).map(([g, l]) => [g, l.filter(o => [o, g, TD(o), TD(g)].some(x => simples(x).includes(q)))]).filter(([, l]) => l.length) };
export const existe = b => Object.values(OPCOES).flat().some(o => simples(o) == simples(b) || simples(TD(o)) == simples(b));
