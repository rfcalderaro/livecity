// Monta o app a partir do site. Uso: node preparar.mjs www (copia o site) | node preparar.mjs android (ajusta o projeto gerado pelo Capacitor) | node preparar.mjs loja (depois do android, para a Google Play)
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const AQUI = dirname(fileURLToPath(import.meta.url)), SITE = join(AQUI, '..');
const troca = (arq, de, para) => { const t = readFileSync(arq, 'utf8'); if (!t.includes(de)) throw Error(`não achei "${de}" em ${arq}`); writeFileSync(arq, t.replace(de, para)) };
const poe = (arq, t) => { mkdirSync(dirname(arq), { recursive: true }); writeFileSync(arq, t) };
if (process.argv[2] == 'www') {
  const www = join(AQUI, 'www'); rmSync(www, { recursive: true, force: true }); mkdirSync(www);
  for (const n of readdirSync(SITE)) if (/\.(js|css|html|png)$/.test(n) || ['vendor', 'dados'].includes(n)) cpSync(join(SITE, n), join(www, n), { recursive: true });
  // identifica esta montagem, para o app saber se há uma mais nova
  poe(join(www, 'montagem.json'), JSON.stringify({ id: (process.env.GITHUB_SHA || 'local').slice(0, 10), v: +/app\.js\?v=(\d+)/.exec(readFileSync(join(SITE, 'index.html'), 'utf8'))[1] }));
} else if (process.argv[2] == 'android') {
  const app = join(AQUI, 'android/app'), main = join(app, 'src/main'), res = join(main, 'res'), gota = 'M110 168C67 124 43 97 43 63a67 67 0 0 1 134 0c0 34-24 61-67 105Z';
  // login do Google dentro do app
  troca(join(AQUI, 'android/variables.gradle'), 'ext {', 'ext {\n    rgcfaIncludeGoogle = true');
  // sem cópia dos dados do app na nuvem do aparelho; permissão para o aviso fixo da localização
  troca(join(main, 'AndroidManifest.xml'), 'android:allowBackup="true"', 'android:allowBackup="false"');
  troca(join(main, 'AndroidManifest.xml'), '    <uses-permission android:name="android.permission.INTERNET" />', '    <uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />');
  // o aviso local entra com um pedido de alarme exato que o app não usa
  troca(join(main, 'AndroidManifest.xml'), '<manifest xmlns:android="http://schemas.android.com/apk/res/android"', '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools"');
  troca(join(main, 'AndroidManifest.xml'), '    <uses-permission android:name="android.permission.INTERNET" />', '    <uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />');
  // câmera para ler o QR dos cupons; aparelho sem câmera também instala
  troca(join(main, 'AndroidManifest.xml'), '    <uses-permission android:name="android.permission.INTERNET" />', '    <uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />');
  // pedir bateria sem limite e abrir as telas de ajuste
  troca(join(main, 'AndroidManifest.xml'), '    <uses-permission android:name="android.permission.INTERNET" />', '    <uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />');
  const pac = join(main, 'java/br/livecity/app'); cpSync(join(AQUI, 'Celular.java'), join(pac, 'Celular.java'));
  poe(join(pac, 'MainActivity.java'), 'package br.livecity.app;\n\nimport android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {\n\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(Celular.class);\n        super.onCreate(savedInstanceState);\n    }\n}\n');
  // ícone, abertura e aviso com a gota
  const vetor = (cor, risco, esc, x, y, lado) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${lado}dp" android:height="${lado}dp" android:viewportWidth="${lado}" android:viewportHeight="${lado}">\n  <group android:scaleX="${esc}" android:scaleY="${esc}" android:translateX="${x}" android:translateY="${y}">\n    <path android:fillColor="${cor}" android:pathData="${gota}"/>${risco ? '\n    <path android:strokeColor="#2FC26F" android:strokeWidth="13" android:strokeLineCap="round" android:pathData="M71 63a39 39 0 0 1 39-39"/>' : ''}\n  </group>\n</vector>\n`;
  poe(join(res, 'drawable/gota.xml'), vetor('#FFFFFF', true, .3, 21, 29.4, 108));
  poe(join(res, 'drawable/aviso.xml'), vetor('#FFFFFF', false, .125, -1.75, 1.75, 24));
  poe(join(res, 'values/livecity.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="fundo">#101113</color>\n  <string name="capacitor_background_geolocation_notification_channel_name">Localização ligada</string>\n  <string name="capacitor_background_geolocation_notification_icon">drawable/aviso</string>\n  <string name="capacitor_background_geolocation_notification_color">#2FC26F</string>\n</resources>\n');
  for (const n of ['ic_launcher', 'ic_launcher_round']) poe(join(res, `mipmap-anydpi-v26/${n}.xml`), '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n  <background android:drawable="@color/fundo"/>\n  <foreground android:drawable="@drawable/gota"/>\n  <monochrome android:drawable="@drawable/gota"/>\n</adaptive-icon>\n');
  troca(join(res, 'values/styles.xml'), '<item name="android:background">@drawable/splash</item>', '<item name="windowSplashScreenBackground">@color/fundo</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/gota</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>');
  // versão: cada montagem tem um número maior, para o celular aceitar a atualização
  const n = process.env.GITHUB_RUN_NUMBER || '1'; troca(join(app, 'build.gradle'), 'versionCode 1', 'versionCode ' + n); troca(join(app, 'build.gradle'), 'versionName "1.0"', `versionName "1.0.${n}"`);
  const g = join(AQUI, 'google-services.json'); if (existsSync(g)) cpSync(g, join(app, 'google-services.json')); else console.log('Sem google-services.json: o login do Google ainda não funciona.');
  poe(join(res, 'values/loja.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <bool name="loja">false</bool>\n</resources>\n');
} else if (process.argv[2] == 'loja') {
  // versão da Google Play: sem o pedido direto de bateria sem limite; quem atualiza a parte nativa é a loja
  const main = join(AQUI, 'android/app/src/main');
  troca(join(main, 'AndroidManifest.xml'), '    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />\n', '');
  troca(join(main, 'res/values/loja.xml'), 'false', 'true');
} else throw Error('use: www, android ou loja');
