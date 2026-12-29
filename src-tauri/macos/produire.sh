#!/bin/zsh
# Produit l'archive macOS à publier : compile, signe, fait notariser par Apple, puis archive.
# Usage, depuis la racine du dépôt : src-tauri/macos/produire.sh
#
# Il faut dans le Trousseau un certificat « Developer ID Application » de cette équipe et un profil
# de notarisation, créé par : xcrun notarytool store-credentials carnet
set -euo pipefail

EQUIPE=B33LW5DXTG # la même que dans `maj.rs`, qui refuse toute autre signature
PROFIL=carnet

cd "${0:A:h}/../.."
version=$(/usr/bin/plutil -extract version raw src-tauri/tauri.conf.json)
sortie=src-tauri/target/release/bundle/macos
application=$sortie/Carnet.app
archive=$sortie/Carnet-$version-macos-arm64.zip

identite=$(security find-identity -v -p codesigning | sed -n "s/.*\"\(Developer ID Application: .* ($EQUIPE)\)\".*/\1/p" | head -1)
[[ -n $identite ]] || { echo "Certificat Developer ID de l'équipe $EQUIPE introuvable dans le Trousseau." >&2; exit 1; }

APPLE_SIGNING_IDENTITY=$identite npm run tauri build -- --bundles app
codesign --verify --deep --strict "$application"

# Apple reçoit une archive provisoire : celle à publier est refaite une fois le ticket agrafé.
rm -f "$archive"
provisoire=$(mktemp -d)
trap 'rm -rf "$provisoire"' EXIT
ditto -c -k --keepParent "$application" "$provisoire/Carnet.zip"
# `notarytool` peut finir sans erreur sur un refus : c'est `stapler` qui échoue alors, faute de ticket.
xcrun notarytool submit "$provisoire/Carnet.zip" --keychain-profile "$PROFIL" --wait
xcrun stapler staple "$application"
spctl --assess --type execute --verbose "$application"

ditto -c -k --keepParent "$application" "$archive"
echo "Prête : $archive"
