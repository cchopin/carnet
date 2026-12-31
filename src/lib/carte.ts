// Carte des notes : qui cite qui, où chaque note se place, et ce qui manque dans le réseau.

import type { NoteReliee } from "./api";
import { finEntete } from "./trous";

/** Lien d'une note vers une autre du même espace. */
export interface Arete {
  de: string;
  vers: string;
}

export interface LienCasse {
  chemin: string;
  ligne: number;
  cible: string;
}

export interface Reseau {
  notes: string[];
  aretes: Arete[];
  /** Liens qui ne mènent à aucune note. */
  casses: LienCasse[];
  /** Notes qu'aucun lien ne relie aux autres, hors journal. */
  isolees: string[];
}

export interface Place {
  x: number;
  y: number;
}

/** Note visée par un lien, `null` si elle n'existe pas, `undefined` si elle est dans un autre espace. */
export type Resolution = (cible: string, depuis: string) => string | null | undefined;

/** Note du jour : le journal cite tout, et couvrirait la carte. */
export const JOURNAL = /^Journal\/\d{4}\//;

export function construireReseau(notes: NoteReliee[], resoudre: Resolution): Reseau {
  const vues = new Set<string>();
  const aretes: Arete[] = [];
  const casses: LienCasse[] = [];
  for (const { chemin, liens } of notes) {
    for (const { ligne, cible } of liens) {
      const vers = resoudre(cible, chemin);
      if (vers === null) casses.push({ chemin, ligne, cible });
      if (!vers || vers === chemin) continue;
      const cle = `${chemin}\n${vers}`;
      if (vues.has(cle)) continue;
      vues.add(cle);
      aretes.push({ de: chemin, vers });
    }
  }
  const reliees = new Set(aretes.flatMap(({ de, vers }) => [de, vers]));
  const chemins = notes.map((n) => n.chemin);
  return { notes: chemins, aretes, casses, isolees: chemins.filter((c) => !reliees.has(c) && !JOURNAL.test(c)) };
}

/** Nombre de liens de chaque note, dans les deux sens. */
export function degres(aretes: Arete[]): Map<string, number> {
  const compte = new Map<string, number>();
  for (const { de, vers } of aretes) {
    compte.set(de, (compte.get(de) ?? 0) + 1);
    compte.set(vers, (compte.get(vers) ?? 0) + 1);
  }
  return compte;
}

const LARGEUR_COLONNE = 300;
const HAUTEUR_LIGNE = 38;
/** Au-delà, une colonne continue dans une autre, plus loin du centre : la carte reste lisible. */
const LIGNES_MAX = 14;

/**
 * Voisines d'une note, en colonnes : à gauche celles qui la citent, à droite celles qu'elle cite.
 * Avec une profondeur de 2, les voisines de ces voisines forment une colonne de plus de chaque côté.
 * Dans une zone étroite, tout s'empile : celles qui la citent au-dessus, celles qu'elle cite en dessous.
 */
export function placerVoisines(reseau: Reseau, centre: string, profondeur: 1 | 2, empile = false): Map<string, Place> {
  const places = new Map<string, Place>([[centre, { x: 0, y: 0 }]]);
  const citees = (c: string) => reseau.aretes.filter((a) => a.de === c).map((a) => a.vers);
  const citantes = (c: string) => reseau.aretes.filter((a) => a.vers === c).map((a) => a.de);
  const ranger = empile ? empiler : enColonnes;
  let gauche = [centre];
  let droite = [centre];
  for (let rang = 1; rang <= profondeur; rang++) {
    // La droite d'abord : une note liée dans les deux sens est rangée avec celles que l'on cite.
    droite = ranger(places, droite.flatMap(citees), 1);
    gauche = ranger(places, gauche.flatMap(citantes), -1);
  }
  return places;
}

/** Range les notes pas encore placées en colonnes centrées, au-delà de celles de ce côté, et les renvoie. */
function enColonnes(places: Map<string, Place>, candidates: string[], cote: 1 | -1): string[] {
  const nouvelles = [...new Set(candidates)].filter((c) => !places.has(c));
  const bord = Math.max(...[...places.values()].map((p) => p.x * cote));
  nouvelles.forEach((c, i) => {
    const colonne = Math.floor(i / LIGNES_MAX);
    const hauteur = Math.min(LIGNES_MAX, nouvelles.length - colonne * LIGNES_MAX);
    places.set(c, { x: cote * (bord + (colonne + 1) * LARGEUR_COLONNE), y: ((i % LIGNES_MAX) - (hauteur - 1) / 2) * HAUTEUR_LIGNE });
  });
  return nouvelles;
}

/** Empile les notes pas encore placées au-dessus ou au-dessous de celles qui le sont, et les renvoie. */
function empiler(places: Map<string, Place>, candidates: string[], cote: 1 | -1): string[] {
  const nouvelles = [...new Set(candidates)].filter((c) => !places.has(c));
  const bord = Math.max(...[...places.values()].map((p) => p.y * cote)) + HAUTEUR_LIGNE / 2;
  nouvelles.forEach((c, i) => places.set(c, { x: 0, y: cote * (bord + (i + 1) * HAUTEUR_LIGNE) }));
  return nouvelles;
}

const VOIR_AUSSI = /^#{1,6}\s+(voir aussi|see also)\s*#*\s*$/i;

/** Ajoute un lien à la section « Voir aussi » d'une note, créée à la fin si elle manque. */
export function ajouterLien(texte: string, lien: string, titreSection: string): string {
  const entree = `- [[${lien}]]`;
  // Une note écrite sous Windows garde ses fins de ligne.
  if (texte.includes("\r\n")) return ajouterLien(texte.replace(/\r\n/g, "\n"), lien, titreSection).replace(/\n/g, "\r\n");
  const lignes = texte.split("\n");
  const debut = texte.slice(0, finEntete(texte)).split("\n").length - 1;
  let code = false;
  let section = -1;
  let fin = lignes.length;
  for (let i = debut; i < lignes.length; i++) {
    if (/^\s*(```|~~~)/.test(lignes[i])) code = !code;
    if (code || !/^#{1,6}\s/.test(lignes[i])) continue;
    if (section >= 0) {
      fin = i;
      break;
    }
    if (VOIR_AUSSI.test(lignes[i])) section = i;
  }
  if (section < 0) {
    const corps = texte.trimEnd();
    return `${corps}${corps === "" ? "" : "\n\n"}## ${titreSection}\n\n${entree}\n`;
  }
  if (lignes.slice(section, fin).some((l) => l.trim() === entree)) return texte;
  let apres = fin;
  while (apres > section + 1 && lignes[apres - 1].trim() === "") apres--;
  const ajout = apres === section + 1 ? ["", entree] : [entree];
  lignes.splice(apres, 0, ...ajout);
  return lignes.join("\n").trimEnd() + "\n";
}
