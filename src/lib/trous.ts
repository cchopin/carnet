// Trous d'une note : `{{base}}` dans le texte prend la valeur de la ligne `base: ...` de l'en-tête.
// Seuls les noms déclarés dans l'en-tête sont des trous : un `{{ }}` d'Ansible ou de Helm reste tel quel.

const NOM = "[\\p{L}_][\\p{L}\\d_-]*";
const TROU = new RegExp(`\\{\\{[ \\t]*(${NOM})[ \\t]*\\}\\}`, "gu");
const DECLARATION = new RegExp(`^(${NOM}):(?:[ \\t]+(.*))?$`, "u");

export interface Champ {
  nom: string;
  /** Valeur lisible, sans guillemets. Vide tant que le trou n'est pas rempli. */
  valeur: string;
  /** Place de ce qui suit les deux-points, dans le texte de la note. */
  debut: number;
  fin: number;
}

export interface Trou {
  nom: string;
  debut: number;
  fin: number;
}

/** Fin de l'en-tête YAML dans le texte (début de la ligne qui suit sa clôture), ou 0 sans en-tête. */
export function finEntete(texte: string): number {
  return /^---[ \t]*\r?\n(?:[\s\S]*?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(texte)?.[0].length ?? 0;
}

/** Valeur d'une ligne d'en-tête, ou `null` si ce n'est pas un texte simple (liste, objet, bloc). */
function lireValeur(brut: string): string | null {
  const texte = brut.trim();
  if (texte.startsWith('"')) {
    try {
      const lu: unknown = JSON.parse(texte);
      return typeof lu === "string" ? lu : null;
    } catch {
      return null;
    }
  }
  if (/^'(?:[^']|'')*'$/.test(texte)) return texte.slice(1, -1).replace(/''/g, "'");
  if (/^[[{|>&*!%@`']/.test(texte)) return null;
  return texte.replace(/(?:^|\s+)#.*$/, "");
}

/** Valeur telle qu'elle s'écrit dans l'en-tête, entre guillemets quand le YAML l'exige. */
export function ecrireValeur(valeur: string): string {
  const simple = valeur === valeur.trim() && !/^[-?:,[\]{}#&*!|>'"%@`]|:(?:\s|$)|\s#|[\u0000-\u001f]/.test(valeur);
  return simple ? valeur : JSON.stringify(valeur);
}

/** Textes simples déclarés dans l'en-tête, dans l'ordre. */
export function champsDeclares(texte: string): Champ[] {
  const entete = finEntete(texte);
  if (entete === 0) return [];
  const champs: Champ[] = [];
  const lignes = texte.slice(0, entete).split("\n");
  let position = 0;
  lignes.forEach((ligne, i) => {
    const nue = ligne.replace(/\r$/, "");
    const trouve = DECLARATION.exec(nue);
    // Une ligne en retrait ou un tiret juste après : la clé porte une liste ou un objet.
    const composee = /^(?:\s+\S|-(?:\s|$))/.test(lignes[i + 1] ?? "");
    const valeur = trouve && !(composee && !trouve[2]) ? lireValeur(trouve[2] ?? "") : null;
    // `date: {{date}}` d'un modèle est à remplir par Carnet, pas une valeur.
    if (trouve && valeur !== null && !valeur.includes("{{") && !champs.some((c) => c.nom === trouve[1])) {
      champs.push({ nom: trouve[1], valeur, debut: position + trouve[1].length + 1, fin: position + nue.length });
    }
    position += ligne.length + 1;
  });
  return champs;
}

export const valeursDe = (champs: Champ[]): Map<string, string> => new Map(champs.map((c) => [c.nom, c.valeur]));

/** Trous d'un passage, parmi les noms connus. */
export function trousDe(texte: string, noms: { has(nom: string): boolean }): Trou[] {
  if (!texte.includes("{{")) return [];
  return [...texte.matchAll(TROU)]
    .filter((t) => noms.has(t[1]))
    .map((t) => ({ nom: t[1], debut: t.index, fin: t.index + t[0].length }));
}

/** Champs que le texte de la note emploie : ceux du formulaire. */
export function champsEmployes(texte: string): Champ[] {
  if (!texte.includes("{{")) return [];
  const champs = champsDeclares(texte);
  const employes = new Set(trousDe(texte.slice(finEntete(texte)), valeursDe(champs)).map((t) => t.nom));
  return champs.filter((c) => employes.has(c.nom));
}

export interface Rempli {
  texte: string;
  /** Noms des trous restés vides. */
  manquants: string[];
}

/** Remplit les trous d'un passage. Un trou sans valeur reste écrit `{{nom}}`. */
export function remplirTrous(texte: string, valeurs: Map<string, string>): Rempli {
  const manquants = new Set<string>();
  const rempli = texte.replace(TROU, (tout, nom: string) => {
    const valeur = valeurs.get(nom);
    if (valeur === "") manquants.add(nom);
    return valeur || tout;
  });
  return { texte: rempli, manquants: [...manquants] };
}

/** Note dont le texte est rempli avec les valeurs de son en-tête, qui reste tel quel. */
export function remplirNote(texte: string): string {
  if (!texte.includes("{{")) return texte;
  const entete = finEntete(texte);
  return texte.slice(0, entete) + remplirTrous(texte.slice(entete), valeursDe(champsDeclares(texte))).texte;
}
