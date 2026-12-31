// Carte de tout l'espace : où chaque note se place, et quels noms s'affichent sans se gêner.

import { degres, type Place, type Reseau } from "./carte";

/** Au-delà, la carte entière deviendrait lente et illisible : seules les notes les plus reliées restent. */
export const NOTES_MAX = 800;
const ESPACEMENT = 90;
/** Écart entre deux groupes de notes sans lien entre eux. */
const ECART = 110;
/** Une carte plus étirée ne ressemblerait plus à rien. */
const ETIREMENT_MAX = 2;

type Lien = readonly [number, number];

/**
 * Place toutes les notes reliées. Chaque groupe de notes liées est placé seul, tourné dans le sens de
 * la zone, puis rangé à côté des autres. `rapport` est la largeur de la zone sur sa hauteur. Le calcul
 * part toujours des mêmes places, pour que la carte ne change pas d'une ouverture à l'autre.
 */
export function placerTout(reseau: Reseau, rapport = 1.5): Map<string, Place> {
  const poids = degres(reseau.aretes);
  const notes = [...poids.keys()].sort((a, b) => poids.get(b)! - poids.get(a)! || (a < b ? -1 : 1)).slice(0, NOTES_MAX);
  const rang = new Map(notes.map((c, i) => [c, i]));
  const liens = reseau.aretes.flatMap(({ de, vers }) => {
    const [a, b] = [rang.get(de), rang.get(vers)];
    return a === undefined || b === undefined ? [] : [[a, b] as const];
  });
  const membres = groupes(notes.length, liens);
  const formes = membres.map((groupe) => {
    const local = new Map(groupe.map((n, i) => [n, i]));
    const internes = liens.filter(([a]) => local.has(a)).map(([a, b]) => [local.get(a)!, local.get(b)!] as const);
    return tourner(placerGroupe(groupe.length, internes), rapport < 1);
  });
  ranger(formes, rapport);
  etirer(formes.flat(), rapport);
  return new Map(membres.flatMap((groupe, g) => groupe.map((n, i) => [notes[n], formes[g][i]] as const)));
}

/** Notes liées entre elles, de proche en proche : le plus grand groupe d'abord. */
function groupes(nombre: number, liens: Lien[]): number[][] {
  const chef = Array.from({ length: nombre }, (_, i) => i);
  const trouver = (n: number): number => {
    while (chef[n] !== n) n = chef[n] = chef[chef[n]];
    return n;
  };
  for (const [a, b] of liens) chef[trouver(a)] = trouver(b);
  const parChef = new Map<number, number[]>();
  chef.forEach((_, n) => parChef.set(trouver(n), [...(parChef.get(trouver(n)) ?? []), n]));
  return [...parChef.values()].sort((a, b) => b.length - a.length || a[0] - b[0]);
}

/** Les notes se repoussent, leurs liens les rapprochent. */
function placerGroupe(nombre: number, liens: Lien[]): Place[] {
  // Spirale de tournesol : les notes les plus reliées partent du centre.
  const points = Array.from({ length: nombre }, (_, i) => ({ x: ESPACEMENT * Math.sqrt(i) * Math.cos(i * 2.4), y: ESPACEMENT * Math.sqrt(i) * Math.sin(i * 2.4) }));
  const tours = nombre > 300 ? 120 : 260;
  for (let tour = 0; tour < tours; tour++) avancer(points, liens, ESPACEMENT * (1 - tour / tours));
  return points;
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

/** Tourne un groupe pour que sa plus grande longueur suive celle de la zone. */
function tourner(points: Place[], enHauteur: boolean): Place[] {
  const moyenne = (valeur: (p: Place) => number) => points.reduce((somme, p) => somme + valeur(p), 0) / points.length;
  const [mx, my] = [moyenne((p) => p.x), moyenne((p) => p.y)];
  const [xx, yy, xy] = [moyenne((p) => (p.x - mx) ** 2), moyenne((p) => (p.y - my) ** 2), moyenne((p) => (p.x - mx) * (p.y - my))];
  const angle = (enHauteur ? Math.PI / 2 : 0) - Math.atan2(2 * xy, xx - yy) / 2;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map(({ x, y }) => ({ x: (x - mx) * cos - (y - my) * sin, y: (x - mx) * sin + (y - my) * cos }));
}

/** Range les groupes en rangées, sur place, dans une forme proche de `rapport` (largeur sur hauteur). */
function ranger(formes: Place[][], rapport: number) {
  const boites = formes.map((points) => {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    const [gauche, haut] = [Math.min(...xs), Math.min(...ys)];
    return { points, gauche, haut, l: Math.max(...xs) - gauche, h: Math.max(...ys) - haut };
  });
  const surface = boites.reduce((somme, b) => somme + (b.l + ECART) * (b.h + ECART), 0);
  const largeur = Math.max(Math.sqrt(surface * rapport), ...boites.map((b) => b.l));
  let y = 0;
  while (boites.length > 0) {
    const rangee = [boites.shift()!];
    let prise = rangee[0].l;
    while (boites.length > 0 && prise + ECART + boites[0].l <= largeur) {
      prise += ECART + boites[0].l;
      rangee.push(boites.shift()!);
    }
    const hauteur = Math.max(...rangee.map((b) => b.h));
    let x = (largeur - prise) / 2;
    for (const b of rangee) {
      const [dx, dy] = [x - b.gauche, y + (hauteur - b.h) / 2 - b.haut];
      for (const p of b.points) [p.x, p.y] = [p.x + dx, p.y + dy];
      x += b.l + ECART;
    }
    y += hauteur + ECART;
  }
}

/** Écarte les notes dans le sens où la zone a encore de la place, sur place. */
function etirer(points: Place[], rapport: number) {
  const etendue = (axe: "x" | "y") => Math.max(...points.map((p) => p[axe])) - Math.min(...points.map((p) => p[axe])) + ESPACEMENT;
  const manque = (rapport * etendue("y")) / etendue("x");
  const [fx, fy] = [Math.min(ETIREMENT_MAX, Math.max(1, manque)), Math.min(ETIREMENT_MAX, Math.max(1, 1 / manque))];
  for (const p of points) [p.x, p.y] = [p.x * fx, p.y * fy];
}

/** Rayon d'une note à l'écran, d'après son nombre de liens. De loin, les notes rétrécissent un peu. */
export const rayon = (liens: number, echelle = 1) => (5 + Math.min(11, Math.sqrt(liens) * 2)) * Math.max(0.5, Math.min(1, echelle * 1.2));

/** Largeur moyenne d'une lettre et hauteur d'un nom sur la carte, en pixels. */
const LETTRE = 6.4;
const HAUTEUR_NOM = 15;

/** Où écrire un nom, à partir du centre de sa note. */
export interface PlaceNom {
  x: number;
  y: number;
  ancre: "middle" | "start" | "end";
}

interface Boite {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}
const seTouchent = (a: Boite, b: Boite) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

/** Les quatre places d'un nom autour d'une note de rayon `r` : dessous, dessus, à droite, à gauche. */
export function placesDuNom(r: number): PlaceNom[] {
  return [
    { x: 0, y: r + 13, ancre: "middle" },
    { x: 0, y: -r - 5, ancre: "middle" },
    { x: r + 5, y: 4, ancre: "start" },
    { x: -r - 5, y: 4, ancre: "end" },
  ];
}

function boiteDuNom(place: PlaceNom, largeur: number, cx: number, cy: number): Boite {
  const x1 = cx + place.x - { middle: largeur / 2, start: 0, end: largeur }[place.ancre];
  return { x1, x2: x1 + largeur, y1: cy + place.y - 11, y2: cy + place.y - 11 + HAUTEUR_NOM };
}

/**
 * Noms qui s'affichent à cette échelle sans recouvrir une note ni un autre nom, et leur place. Les
 * notes `urgentes` puis les plus reliées passent d'abord ; les `prioritaires` ont toujours leur nom.
 * `nom` donne le texte affiché, `marge` ce qu'un nom peut dépasser de chaque côté de la carte.
 */
export function nomsVisibles(places: Map<string, Place>, poids: Map<string, number>, echelle: number, nom: (c: string) => string, prioritaires: Set<string>, marge = Infinity, urgentes: Set<string> = new Set()): Map<string, PlaceNom> {
  const ordre = [...places.keys()].sort(
    (a, b) =>
      Number(prioritaires.has(b)) - Number(prioritaires.has(a)) || Number(urgentes.has(b)) - Number(urgentes.has(a)) || (poids.get(b) ?? 0) - (poids.get(a) ?? 0),
  );
  const points = new Map(
    [...places].map(([c, p]) => {
      const [x, y, r] = [p.x * echelle, p.y * echelle, rayon(poids.get(c) ?? 0, echelle)];
      return [c, { x, y, r, boite: { x1: x - r, x2: x + r, y1: y - r, y2: y + r } }];
    }),
  );
  const xs = [...points.values()].map((p) => p.x);
  const [gauche, droite] = [Math.min(...xs) - marge, Math.max(...xs) + marge];
  const obstacles = [...points.values()].map((p) => p.boite);
  const visibles = new Map<string, PlaceNom>();
  for (const chemin of ordre) {
    const { x, y, r } = points.get(chemin)!;
    const largeur = nom(chemin).length * LETTRE;
    const choix = placesDuNom(r).map((place) => ({ place, boite: boiteDuNom(place, largeur, x, y) }));
    const libre = choix.find(({ boite }) => boite.x1 >= gauche && boite.x2 <= droite && !obstacles.some((o) => seTouchent(boite, o)));
    const retenu = libre ?? (prioritaires.has(chemin) ? choix[0] : undefined);
    if (!retenu) continue;
    obstacles.push(retenu.boite);
    visibles.set(chemin, retenu.place);
  }
  return visibles;
}
