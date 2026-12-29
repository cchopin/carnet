#!/bin/zsh
# Produit l'APK Android à publier : compile, aligne, signe, puis vérifie la signature.
# Usage, depuis la racine du dépôt : src-tauri/android/produire.sh
#
# Il faut le JDK 21 et le kit Android (NDK compris), la clé de signature de Carnet hors du dépôt,
# et son mot de passe dans le Trousseau, au nom « carnet-signature-android ».
# Une autre clé empêcherait toute mise à jour : Android la refuse.
set -euo pipefail

EMPREINTE=bde8430aca25f64f4fdbb9c1f53d420d641fa69eb2470c4395d9e2705b5df904
CLE=${CARNET_CLE_ANDROID:-$HOME/Library/Application Support/Carnet signature/carnet-android.p12}

cd "${0:A:h}/../.."
export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}
export ANDROID_HOME=${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}
export NDK_HOME=${NDK_HOME:-$(print -r -- $ANDROID_HOME/ndk/*(/On[1]))}
outils=$(print -r -- $ANDROID_HOME/build-tools/*(/On[1]))
version=$(/usr/bin/plutil -extract version raw src-tauri/tauri.android.conf.json)
sortie=src-tauri/gen/android/app/build/outputs/apk/universal/release
apk=$sortie/Carnet-$version-android-arm64.apk
[[ -f $CLE ]] || { echo "Clé de signature introuvable : $CLE" >&2; exit 1; }

npx tauri android build --apk --target aarch64 --features git-integre --ci

rm -f "$apk"
"$outils/zipalign" -P 16 4 "$sortie/app-universal-release-unsigned.apk" "$apk"
# Le mot de passe passe par l'environnement : il n'apparaît pas dans la liste des processus.
CARNET_MOT_DE_PASSE=$(security find-generic-password -s carnet-signature-android -a carnet -w) \
  "$outils/apksigner" sign --ks "$CLE" --ks-key-alias carnet --ks-pass env:CARNET_MOT_DE_PASSE "$apk"
"$outils/apksigner" verify --print-certs "$apk" | grep -q "SHA-256 digest: $EMPREINTE" ||
  { rm -f "$apk"; echo "L'APK n'est pas signé par la clé de Carnet." >&2; exit 1; }
echo "Prêt : $apk"
