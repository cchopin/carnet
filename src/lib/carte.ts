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

/** Au-delà, la carte entière deviendrait lente et illisible : seules les notes les plus reliées restent. */
export const NOTES_MAX = 800;
const ESPACEMENT = 90;

/**
 * Place toutes les notes reliées : elles se repoussent, leurs liens les rapprochent. Le calcul part
 * toujours des mêmes places, pour que la carte ne change pas d'une ouverture à l'autre.
 */
export function placerTout(reseau: Reseau): Map<string, Place> {
  const poids = degres(reseau.aretes);
  const notes = [...poids.keys()].sort((a, b) => poids.get(b)! - poids.get(a)! || (a < b ? -1 : 1)).slice(0, NOTES_MAX);
  const rang = new Map(notes.map((c, i) => [c, i]));
  const liens = reseau.aretes.flatMap(({ de, vers }) => {
    const [a, b] = [rang.get(de), rang.get(vers)];
    return a === undefined || b === undefined ? [] : [[a, b] as const];
  });
  // Spirale de tournesol : les notes les plus reliées partent du centre.
  const points = notes.map((_, i) => ({ x: ESPACEMENT * Math.sqrt(i) * Math.cos(i * 2.4), y: ESPACEMENT * Math.sqrt(i) * Math.sin(i * 2.4) }));
  const tours = notes.length > 300 ? 120 : 260;
  for (let tour = 0; tour < tours; tour++) avancer(points, liens, ESPACEMENT * (1 - tour / tours));
  return new Map(notes.map((c, i) => [c, points[i]]));
}

/** Un pas du calcul : aucune note ne bouge de plus de `limite`. */
function avancer(points: Place[], liens: (readonly [number, number])[], limite: number) {
  const forces = points.map(({ x, y }) => ({ x: -x * 0.12, y: -y * 0.12 }));
  const pousser = (a: number, b: number, force: number, dx: number, dy: number) => {
    forces[a].x += dx * force;
    forces[a].y += dy * force;
    forces[b].x -= dx * force;
    forces[b].y -= dy * force;
  };
  for (let a = 0; a < points.length; a++) {
    for (let b = a + 1; b < points.length; b++) {
      const dx = points[a].x - points[b].x;
      const dy = points[a].y - points[b].y;
      pousser(a, b, ESPACEMENT ** 2 / Math.max(dx * dx + dy * dy, 1), dx, dy);
    }
  }
  for (const [a, b] of liens) {
    const dx = points[a].x - points[b].x;
    const dy = points[a].y - points[b].y;
    pousser(a, b, -Math.hypot(dx, dy) / ESPACEMENT, dx, dy);
  }
  points.forEach((p, i) => {
    const norme = Math.hypot(forces[i].x, forces[i].y) || 1;
    const pas = Math.min(norme, limite) / norme;
    p.x += forces[i].x * pas;
    p.y += forces[i].y * pas;
  });
}

/** Rayon d'une note sur la carte entière, d'après son nombre de liens. */
export const rayon = (liens: number) => 5 + Math.min(11, Math.sqrt(liens) * 2);

/** Largeur moyenne d'une lettre et hauteur d'un nom sur la carte, en pixels. */
const LETTRE = 6.4;
const HAUTEUR_NOM = 15;

/**
 * Notes dont le nom s'affiche sans en recouvrir un autre, à cette échelle : les plus reliées
 * passent d'abord, `prioritaires` avant elles. `nom` donne le texte affiché.
 */
export function nomsVisibles(places: Map<string, Place>, poids: Map<string, number>, echelle: number, nom: (c: string) => string, prioritaires: Set<string>): Set<string> {
  const ordre = [...places.keys()].sort(
    (a, b) => Number(prioritaires.has(b)) - Number(prioritaires.has(a)) || (poids.get(b) ?? 0) - (poids.get(a) ?? 0),
  );
  const poses: { gauche: number; droite: number; y: number }[] = [];
  const visibles = new Set<string>();
  for (const chemin of ordre) {
    const place = places.get(chemin)!;
    const demi = (nom(chemin).length * LETTRE) / 2;
    const [x, y] = [place.x * echelle, place.y * echelle + rayon(poids.get(chemin) ?? 0)];
    const gene = poses.some((p) => Math.abs(p.y - y) < HAUTEUR_NOM && p.gauche < x + demi && p.droite > x - demi);
    if (gene && !prioritaires.has(chemin)) continue;
    poses.push({ gauche: x - demi, droite: x + demi, y });
    visibles.add(chemin);
  }
  return visibles;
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
