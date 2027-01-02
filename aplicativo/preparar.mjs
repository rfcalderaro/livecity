// Monta o app a partir do site. Uso: node preparar.mjs www (copia o site) | node preparar.mjs android (ajusta o projeto gerado pelo Capacitor) | node preparar.mjs loja (depois do android, para a Google Play) | node preparar.mjs ios (ajusta o projeto do iPhone)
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
  // som dos avisos: a gota, e a gota repetida no SOS
  for (const n of ['gota', 'gota_sos']) { mkdirSync(join(res, 'raw'), { recursive: true }); cpSync(join(AQUI, `som/${n}.wav`), join(res, `raw/${n}.wav`)) }
  poe(join(res, 'values/loja.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <bool name="loja">false</bool>\n</resources>\n');
} else if (process.argv[2] == 'loja') {
  // versão da Google Play: sem o pedido direto de bateria sem limite; quem atualiza a parte nativa é a loja
  const main = join(AQUI, 'android/app/src/main');
  troca(join(main, 'AndroidManifest.xml'), '    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />\n', '');
  troca(join(main, 'res/values/loja.xml'), 'false', 'true');
} else if (process.argv[2] == 'ios') {
  const raiz = join(AQUI, 'ios/App'), app = join(raiz, 'App'), pbx = join(raiz, 'App.xcodeproj/project.pbxproj'), plist = join(app, 'Info.plist');
  const todas = (arq, de, para) => { const t = readFileSync(arq, 'utf8'); if (!t.includes(de)) throw Error(`não achei "${de}" em ${arq}`); writeFileSync(arq, t.replaceAll(de, para)) };
  // arquivo novo dentro do app: entra na lista do Xcode
  const recurso = (nome, tipo, n) => { const a = `11FEC17F000000000000A${n}00`, b = `11FEC17F000000000000B${n}00`;
    troca(pbx, '/* End PBXBuildFile section */', `\t\t${b} /* ${nome} in Resources */ = {isa = PBXBuildFile; fileRef = ${a} /* ${nome} */; };\n/* End PBXBuildFile section */`);
    troca(pbx, '/* End PBXFileReference section */', `\t\t${a} /* ${nome} */ = {isa = PBXFileReference; lastKnownFileType = ${tipo}; path = "${nome}"; sourceTree = "<group>"; };\n/* End PBXFileReference section */`);
    troca(pbx, '\t\t\t\t504EC3131FED79650016851F /* Info.plist */,', `\t\t\t\t504EC3131FED79650016851F /* Info.plist */,\n\t\t\t\t${a} /* ${nome} */,`);
    troca(pbx, '\t\t\t\t504EC3121FED79650016851F /* LaunchScreen.storyboard in Resources */,', `\t\t\t\t504EC3121FED79650016851F /* LaunchScreen.storyboard in Resources */,\n\t\t\t\t${b} /* ${nome} in Resources */,`) };
  // por que o app pede cada coisa: a Apple exige o motivo real, e o texto aparece na pergunta do iPhone
  const motivos = {
    NSLocationWhenInUseUsageDescription: ['Para mostrar no mapa onde você está e quem está por perto. Você escolhe quem vê e pode ficar invisível.', 'To show where you are on the map and who is nearby. You choose who sees you and can go invisible.'],
    NSLocationAlwaysAndWhenInUseUsageDescription: ['Para sua família e seus amigos verem você no mapa, receberem seu SOS e saberem que você chegou, mesmo com o app fora da tela. Você pode desligar quando quiser.', 'So your family and friends can see you on the map, get your SOS and know you arrived, even when the app is not on screen. You can turn it off at any time.'],
    NSCameraUsageDescription: ['Para tirar fotos, gravar vídeos e ler o QR code de cupons e de amigos.', 'To take photos, record videos and scan coupon and friend QR codes.'],
    NSMicrophoneUsageDescription: ['Para gravar o som dos vídeos que você envia nas mensagens.', 'To record the sound of the videos you send in messages.'],
    NSPhotoLibraryUsageDescription: ['Para você escolher as fotos e os vídeos que quer enviar.', 'So you can choose the photos and videos you want to send.'],
  };
  const chaves = Object.entries(motivos).map(([k, [pt]]) => `\t<key>${k}</key>\n\t<string>${pt}</string>\n`).join('');
  troca(plist, '\t<key>LSRequiresIPhoneOS</key>', `${chaves}\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>location</string>\n\t\t<string>remote-notification</string>\n\t</array>\n\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n\t<key>LSRequiresIPhoneOS</key>`);
  troca(plist, '<string>$(PRODUCT_NAME)</string>', '<string>LiveCity</string>'); // o nome que o iPhone mostra ao abrir o login do Google
  troca(plist, '<string>armv7</string>', '<string>arm64</string>');
  troca(plist, '<string>en</string>', '<string>pt-BR</string>');
  troca(plist, '\t\t<string>UIInterfaceOrientationPortrait</string>\n\t\t<string>UIInterfaceOrientationLandscapeLeft</string>\n\t\t<string>UIInterfaceOrientationLandscapeRight</string>\n', '\t\t<string>UIInterfaceOrientationPortrait</string>\n');
  poe(join(app, 'InfoPlist.xcstrings'), JSON.stringify({ sourceLanguage: 'pt-BR', version: '1.0', strings: Object.fromEntries(Object.entries(motivos).map(([k, [pt, en]]) => [k, { extractionState: 'manual', localizations: Object.fromEntries([['pt-BR', pt], ['en', en]].map(([l, value]) => [l, { stringUnit: { state: 'translated', value } }])) }])) }, null, 2));
  recurso('InfoPlist.xcstrings', 'text.json.xcstrings', 1);
  // som dos avisos: a gota, e a gota repetida no SOS
  for (const [i, n] of ['gota.wav', 'gota_sos.wav'].entries()) { cpSync(join(AQUI, 'som', n), join(app, n)); recurso(n, 'audio.wav', 3 + i) }
  // só iPhone por enquanto; cada montagem tem um número maior
  todas(pbx, 'TARGETED_DEVICE_FAMILY = "1,2"', 'TARGETED_DEVICE_FAMILY = 1'); todas(pbx, 'CURRENT_PROJECT_VERSION = 1;', `CURRENT_PROJECT_VERSION = ${process.env.GITHUB_RUN_NUMBER || 1};`); todas(pbx, 'MARKETING_VERSION = 1.0;', 'MARKETING_VERSION = 1.1;'); // 1.1: rubis à venda pela Apple
  troca(pbx, 'developmentRegion = en;', 'developmentRegion = "pt-BR";'); troca(pbx, '\t\t\t\ten,\n\t\t\t\tBase,', '\t\t\t\ten,\n\t\t\t\t"pt-BR",\n\t\t\t\tBase,');
  // notificações: o iPhone entrega o endereço do aparelho ao Firebase
  troca(join(app, 'AppDelegate.swift'), 'import Capacitor\n', 'import Capacitor\nimport FirebaseMessagingPlugin\nimport UserNotifications\n');
  // toque na notificação: com o app fechado, o iPhone entrega o toque antes de o Capacitor estar pronto e ele se perderia. Fica guardado para o site ler (plugin Preferences, chave "toque")
  troca(join(app, 'AppDelegate.swift'), 'class AppDelegate: NSObject', `final class Toques: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Toques()
    private weak var seguinte: UNUserNotificationCenterDelegate?

    func entrar() {
        let centro = UNUserNotificationCenter.current()
        if centro.delegate === self { return }
        seguinte = centro.delegate
        centro.delegate = self
    }

    func guardar(_ resposta: UNNotificationResponse) {
        let dados = resposta.notification.request.content.userInfo
        guard resposta.actionIdentifier == UNNotificationDefaultActionIdentifier, let tipo = dados["tipo"] as? String else { return }
        let toque: [String: Any] = ["tipo": tipo, "de": dados["de"] as? String ?? "", "em": Int(Date().timeIntervalSince1970 * 1000)]
        guard let json = try? JSONSerialization.data(withJSONObject: toque) else { return }
        UserDefaults.standard.set(String(data: json, encoding: .utf8), forKey: "CapacitorStorage.toque")
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        if seguinte?.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler) == nil { completionHandler([]) }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        guardar(response)
        if seguinte?.userNotificationCenter?(center, didReceive: response, withCompletionHandler: completionHandler) == nil { completionHandler() }
    }
}

class AppDelegate: NSObject`);
  troca(join(app, 'AppDelegate.swift'), '        return true\n', `        Toques.shared.entrar()
        // o Capacitor assume os avisos ao abrir; aqui voltamos para a frente e repassamos tudo a ele
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in Toques.shared.entrar() }
        return true\n`);
  troca(join(app, 'AppDelegate.swift'), '        let configuration = UISceneConfiguration', '        if let resposta = options.notificationResponse { Toques.shared.guardar(resposta) }\n        let configuration = UISceneConfiguration');
  troca(join(app, 'AppDelegate.swift'), '    func application(\n        _ application: UIApplication,\n        configurationForConnecting', `    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        FirebaseMessagingPlugin.handleRemoteNotificationReceived(userInfo, completionHandler: completionHandler)
    }

    func application(\n        _ application: UIApplication,\n        configurationForConnecting`);
  // ícone e abertura com a gota
  const arte = join(app, 'Assets.xcassets'); cpSync(join(AQUI, 'arte/icone.png'), join(arte, 'AppIcon.appiconset/AppIcon-512@2x.png'));
  for (const n of ['', '-1', '-2']) cpSync(join(AQUI, 'arte/abertura.png'), join(arte, `Splash.imageset/splash-2732x2732${n}.png`));
  // login: a Apple só vale no iPhone, então entra só aqui
  const cap = join(app, 'capacitor.config.json'), c = JSON.parse(readFileSync(cap, 'utf8')); c.plugins.FirebaseAuthentication.providers = ['google.com', 'apple.com']; writeFileSync(cap, JSON.stringify(c, null, 2));
  const g = join(AQUI, 'GoogleService-Info.plist');
  if (existsSync(g)) {
    cpSync(g, join(app, 'GoogleService-Info.plist')); recurso('GoogleService-Info.plist', 'text.plist.xml', 2);
    const volta = /<key>REVERSED_CLIENT_ID<\/key>\s*<string>([^<]+)<\/string>/.exec(readFileSync(g, 'utf8'))?.[1]; if (!volta) throw Error('GoogleService-Info.plist sem REVERSED_CLIENT_ID');
    troca(plist, '\t<key>LSRequiresIPhoneOS</key>', `\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>${volta}</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>\n\t<key>LSRequiresIPhoneOS</key>`);
  } else console.log('Sem GoogleService-Info.plist: login e notificações do iPhone ainda não funcionam.');
} else throw Error('use: www, android, loja ou ios');
