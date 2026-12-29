# LiveCity

Rede social no mapa: veja quem está por perto e peça amizade com um toque.

- `index.html`, `estilo.css`, `app.js`: o app, sem etapa de build. Caminhos relativos e fonte local, para poder ser empacotado para iOS e Android (por exemplo, com Capacitor).
- `disc.js`: teste DISC simplificado, com perguntas próprias. O resultado é gravado uma vez só em `disc/{uid}`.
- `redes.js`: redes sociais do perfil (guarda só o nome de usuário).
- `firebase-config.js`: projeto do Firebase (login Google e Firestore).
- `firestore.rules`: regras de acesso. Ao mudar, é preciso colar no console do Firebase.
- `vendor/`: Leaflet 1.9.4, Firebase 13.5.1 (empacotado com esbuild só com as funções usadas) e a fonte Figtree.

Rubis: saldo em `carteiras/{uid}`. As regras conferem cada missão e cada gasto, sem servidor próprio. Um Drop só é criado junto com o gasto de 1 rubi.

Drops (`placas/{id}`): frase de até 30 letras no mapa por 1 hora, com mensagem ou chat em grupo. Três denúncias escondem o Drop. A lista de palavras proibidas fica em `moderacao.js`; ao mudar, rode `node ferramentas/regras.mjs` e cole as regras de novo no console.

Lugares (`lugares.js`): sugere check-in em mercado, academia, shopping etc. com dados do OpenStreetMap (Overpass). Só a região vai na busca; visitas, casa e trabalho ficam no aparelho.

Modo Maps (`lugares-mapa.js`): mini ícones dos lugares da área da tela, com o mapa perto. Campo Grande usa `dados/lugares` (Overture Maps Foundation, overturemaps.org; `ferramentas/lugares-mapa.py` gera). Fora dali, o OpenStreetMap. Tocar abre o painel do Google Maps (endereço de incorporar sem chave; na versão de loja, usar a Maps Embed API oficial).

Rede social: `perfis` (nome, foto, frase), `posts` (mural; `ve` lista quem pode ler, e o id começa com o tempo invertido para os novos virem primeiro sem índice), `conversas` (só entre amigos), `comunidades` e `participa`. O laço entre amigos fica em `amizades/{par}.laco` e só vale com o aceite dos dois. Mensagens não têm criptografia de ponta a ponta: quem administra o projeto no Firebase consegue ler.

Moradores de IA (`moradores.js`): vinte personagens de teste, sempre com selo. Quem não é amigo só aparece a até 1 km do centro do mapa, como qualquer desconhecido. A posição sai da hora e da agenda, no próprio aparelho, sem servidor. Trabalham e passeiam em lugares reais (`REAIS`), sem ligação com os negócios; as casas são inventadas. `ferramentas/ruas.py` gera os caminhos (dados © OpenStreetMap, via Overture Maps).

Privacidade: a pessoa começa invisível. Em "Só amigos", amigos veem o ponto exato. Em "Todos", qualquer pessoa com login vê o ponto exato (decisão de 29/12/2026); quem usava "Todos" antes continua com a área aproximada até confirmar. Ao voltar para invisível, a posição é apagada.

O primeiro protótipo, em forma de jogo, está no histórico do git.

## Avatar

`avatar.js` desenha o avatar em SVG a partir de um código de nove letras. O código fica no campo `foto`, com um prefixo próprio, e a imagem é feita no aparelho: nada é enviado nem baixado.
 O básico é grátis; os outros itens custam 1 ou 2 rubis e ficam em `itens`, na carteira. O servidor confere a compra, mas ainda não confere se o avatar usado só tem itens comprados: fazer isso antes de vender rubis.

## Marcar lugares

`opcoes-lugar.js` tem a lista de lugares que a pessoa marca à mão; ela também pode escrever outro. Tudo fica só no aparelho.

## Comunidades por perto

Uma comunidade pode guardar a região (~2 km) onde foi criada, e a lista sugere primeiro as mais próximas. A lista e a busca usam as 100 maiores; com mais que isso, será preciso uma busca no servidor.

## Fotos no mural

A foto é reduzida no aparelho, passa pelo filtro `vendor/nsfw` (NSFWJS, licença MIT, roda no próprio aparelho) e fica em `posts/{id}/midia/foto`, no Firestore, porque o plano grátis não tem armazenamento de arquivos. O filtro pode ser burlado por quem altera o app; antes de abrir para muita gente, conferir também no servidor. As fotos dos moradores de IA são ilustrações de `cenas.js`.

## Movimentos, SOS, estrelas e achar o celular

`passos/{uid}`: chegadas, saídas, check-ins, bateria (só Android) e SOS. A pessoa liga e escolhe família ou todos os amigos. Só percebe com o app aberto. `aparelhos`: última posição de cada aparelho, só para a própria conta. `estrelas/{uid}`: nível 1 a 4, comprado com rubis (sobe pagando a diferença), e 5, do criador, que só `criador/unico` libera (criado uma vez, com código). Míticos (4) em "Todos" aparecem de qualquer distância.

Status (`st`), prazo (`ate`), e quantidade de mapa descoberto (`q`) vão junto com a posição. O servidor deixa de entregar `exato` depois de `ate`. Esconder casa ou trabalho é feito no aparelho: a até 200 m do lugar, a posição é apagada e não é enviada.

Mural: publicação para "Todos" pode guardar a região (~2 km, `lat`/`lng`) e aparece em "Perto de mim" (filtro no aparelho sobre as 40 mais recentes; com muita gente, trocar por consulta por região). Foto no mapa: `pt`, ponto exato, por 24 horas; depois o app do autor apaga o campo. Medalhas e dias seguidos ficam só no aparelho.

"Quem topa?": `placas` do tipo `topa`, com `hora` (até 24 h), `vagas` e `vao` (cada um só entra ou sai por si). A conversa abre para quem topou. Prefeito: `visitas/{uid}_{lugar}` conta no máximo um dia por dia, privada; `prefeitos/{lugar}` é público, e só muda de dono com mais dias. É opcional; desligar apaga tudo. Saúde, igreja, escola, casa e trabalho não entram.
