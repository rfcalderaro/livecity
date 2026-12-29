# LiveCity

Rede social no mapa: veja quem está por perto e peça amizade com um toque.

- `index.html`, `estilo.css`, `app.js`: o app, sem etapa de build. Caminhos relativos e fonte local, para poder ser empacotado para iOS e Android (por exemplo, com Capacitor).
- `disc.js`: teste DISC simplificado, com perguntas próprias. O resultado é gravado uma vez só em `disc/{uid}`.
- `redes.js`: redes sociais do perfil (guarda só o nome de usuário).
- `firebase-config.js`: projeto do Firebase (login Google e Firestore).
- `firestore.rules`: regras de acesso. Ao mudar, é preciso colar no console do Firebase.
- `vendor/`: Leaflet 1.9.4, Firebase 13.5.1 (empacotado com esbuild só com as funções usadas) e a fonte Figtree.

Privacidade: a pessoa começa invisível. Em "Só amigos", amigos veem o ponto exato. Em "Todos", quem fez login vê a área aproximada (cerca de 500 m), e amigos veem o ponto exato. Ao voltar para invisível, a posição é apagada.

O primeiro protótipo, em forma de jogo, está no histórico do git.
