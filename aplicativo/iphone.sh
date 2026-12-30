#!/bin/bash
# Monta o app do iPhone e envia ao TestFlight. Serve para qualquer Mac na nuvem (Codemagic: codemagic.yaml). Rodar dentro de aplicativo/.
# Precisa de APPLE_CHAVE, APPLE_CHAVE_ID e APPLE_EMISSOR no ambiente, guardados como segredo. A chave nunca é mostrada.
set -euo pipefail
export GITHUB_SHA="${GITHUB_SHA:-${CM_COMMIT:-local}}" GITHUB_RUN_NUMBER=$(( ($(date +%s) - 1767225600) / 60 )) # número da montagem: minutos desde 2026, sempre crescente
: > /tmp/conta; GITHUB_OUTPUT=/tmp/conta node apple.mjs
grep -q '^ficha=sim$' /tmp/conta || { echo 'Falta a ficha do app no App Store Connect.'; exit 1; }
export EQUIPE=$(sed -n 's/^equipe=//p' /tmp/conta)
npm ci --no-audit --no-fund
node preparar.mjs www; npx cap add ios; node preparar.mjs ios
xcodebuild -version
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath /tmp/App.xcarchive CODE_SIGNING_ALLOWED=NO DEVELOPMENT_TEAM="$EQUIPE" archive > /tmp/xcode.log 2>&1 || { grep -E 'error:|FAILED' /tmp/xcode.log | head -40; exit 1; }
# O arquivo sai sem assinatura: as permissões (avisos e Entrar com a Apple) entram aqui, e o envio assina de verdade
python3 - <<'PY'
import os, plistlib
e = os.environ['EQUIPE']; b = 'br.livecity.app'
plistlib.dump({'application-identifier': f'{e}.{b}', 'com.apple.developer.team-identifier': e, 'aps-environment': 'production', 'com.apple.developer.applesignin': ['Default'], 'get-task-allow': False}, open('/tmp/app.entitlements', 'wb'))
p = '/tmp/App.xcarchive/Info.plist'; d = plistlib.load(open(p, 'rb')); d['ApplicationProperties']['Team'] = e; plistlib.dump(d, open(p, 'wb'))
plistlib.dump({'method': 'app-store-connect', 'destination': 'upload', 'signingStyle': 'automatic', 'teamID': e, 'manageAppVersionAndBuildNumber': False, 'uploadSymbols': True}, open('/tmp/envio.plist', 'wb'))
PY
codesign --force --sign - --entitlements /tmp/app.entitlements --generate-entitlement-der /tmp/App.xcarchive/Products/Applications/App.app
umask 077; K=$(mktemp -d)/chave.p8; trap 'rm -f "$K"' EXIT; printf '%s\n' "$APPLE_CHAVE" > "$K"
xcodebuild -exportArchive -archivePath /tmp/App.xcarchive -exportOptionsPlist /tmp/envio.plist -exportPath /tmp/saida -allowProvisioningUpdates -authenticationKeyPath "$K" -authenticationKeyID "$APPLE_CHAVE_ID" -authenticationKeyIssuerID "$APPLE_EMISSOR" 2>&1 | tail -40
echo "Enviado ao TestFlight, montagem $GITHUB_RUN_NUMBER"
