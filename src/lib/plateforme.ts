// Ce qui change d'un système à l'autre dans l'interface : nom des touches, vocabulaire.

export type Systeme = "mac" | "windows" | "linux" | "mobile";

/** Système reconnu à la signature du navigateur. Ce qui n'est ni Windows ni Linux est un Mac. */
export function systemeDe(signature: string): Systeme {
  if (/Windows/.test(signature)) return "windows";
  return /Linux|X11/.test(signature) ? "linux" : "mac";
}

/** Vrai sur un téléphone ou une tablette. Un iPad se présente comme un Mac, mais il est tactile. */
export function appareilMobile(signature: string, contacts: number): boolean {
  return /iPhone|iPad|iPod|Android/.test(signature) || (/Macintosh/.test(signature) && contacts > 1);
}

export const SYSTEME: Systeme =
  typeof navigator === "undefined"
    ? "mac"
    : appareilMobile(navigator.userAgent, navigator.maxTouchPoints)
      ? "mobile"
      : systemeDe(navigator.userAgent);

/** Vrai dans l'application pour téléphone et tablette. */
export const mobile = SYSTEME === "mobile";

/** Vrai dans l'application Android, dont la vue web ne transmet pas d'octets bruts à Rust. */
export const android = typeof navigator !== "undefined" && /Android/.test(navigator.userAgent);

/** Hors d'un Mac, Ctrl tient le rôle de Cmd et le système dessine sa propre barre de titre. */
export const horsMac = SYSTEME === "windows" || SYSTEME === "linux";

/** Vrai si la touche principale des raccourcis est enfoncée : Cmd sur un Mac, Ctrl ailleurs. */
export function touchePrincipale(e: { metaKey: boolean; ctrlKey: boolean }, ctrl = horsMac): boolean {
  return ctrl ? e.ctrlKey : e.metaKey;
}

/** Ce qui se dit de la même façon sous Windows et sous Linux. */
const HORS_MAC: [RegExp, string][] = [
  [/vos autres Mac/g, "vos autres ordinateurs"],
  [/\b([cC])e Mac\b/g, "$1e PC"],
  [/barre de menus/g, "zone de notification"],
  [/your other Macs/g, "your other computers"],
  [/menu bar/g, "notification area"],
  [/\bMac\b/g, "PC"],
  [/\bCmd\b/g, "Ctrl"],
  [/\bOption\b/g, "Alt"],
];

/** Les textes sont écrits pour macOS ; voici ce qui se dit autrement ailleurs, en français puis en anglais. */
const VOCABULAIRE: Record<Exclude<Systeme, "mac">, [RegExp, string][]> = {
  windows: [
    [/Trousseau(?: de)? macOS/g, "Gestionnaire d'identification de Windows"],
    [/Trousseau/g, "Gestionnaire d'identification"],
    [/macOS Keychain/g, "Windows Credential Manager"],
    [/Keychain/g, "Credential Manager"],
    [/macOS/g, "Windows"],
    ...HORS_MAC,
  ],
  // Le coffre des secrets d'un bureau Linux s'appelle aussi un trousseau.
  linux: [
    [/Trousseau(?: de)? macOS/g, "Trousseau du système"],
    [/macOS Keychain/g, "system keyring"],
    [/Keychain/g, "keyring"],
    [/macOS/g, "Linux"],
    ...HORS_MAC,
  ],
  // Un téléphone n'a pas de corbeille : ce qui y irait est supprimé.
  mobile: [
    [/^Mettre (.*) à la corbeille/, "Supprimer définitivement $1"],
    [/^Mettre à la corbeille/, "Supprimer"],
    [/^Move (.*) to the trash/, "Permanently delete $1"],
    [/^Move to trash/, "Delete"],
    [/macOS Keychain/g, "Keychain of this device"],
    [/Trousseau de macOS/g, "Trousseau de cet appareil"],
    [/\b([cC])e Mac\b/g, "$1et appareil"],
    [/\b(votre|vos autres|un autre|aucun autre) Mac\b/g, "$1 appareil"],
    [/vos autres appareil\b/g, "vos autres appareils"],
    [/\bMac(s?)\b/g, "device$1"],
  ],
};

/** Texte d'interface tel qu'il se lit sur ce système. */
export function s(texte: string, systeme: Systeme = SYSTEME): string {
  if (systeme === "mac") return texte;
  return VOCABULAIRE[systeme].reduce((courant, [motif, remplacement]) => courant.replace(motif, remplacement), texte);
}
