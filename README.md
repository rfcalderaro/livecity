# LiveCity

Protótipo de um RPG em que o bairro real evolui com as ações dos moradores.

- `index.html`, `estilo.css`, `jogo.js`: o jogo, sem etapa de build. Caminhos relativos e fonte local, para poder ser empacotado como app iOS e Android (por exemplo, com Capacitor).
- `app.webmanifest` e `icone-*.png`: nome e ícone ao adicionar à tela de início.

O progresso fica só no aparelho. Moradores, comércios, sub-bairros e números são fictícios.

## Mapa ao vivo

`vivo.js` mostra as ruas (OpenStreetMap) e a posição pelo GPS. Com login Google (Firebase), duas pessoas ligadas por convite se veem no mapa. A posição só sai do aparelho quando a pessoa liga o compartilhamento, e é apagada quando ela desliga. As regras de acesso ficam em `firestore.rules` e precisam ser coladas no console do Firebase. A configuração do projeto vai em `firebase-config.js`.

`vendor/` traz Leaflet 1.9.4 e Firebase 13.5.1 (empacotado com esbuild só com as funções usadas).
