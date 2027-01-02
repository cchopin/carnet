// Annotation d'une image : flèches, cadres et zones masquées, posés sur une copie de l'image.
// Les coordonnées sont celles de l'image, pas de l'écran.

export type Outil = "fleche" | "cadre" | "masque";

export interface Point {
  x: number;
  y: number;
}

export interface Trace {
  outil: Outil;
  de: Point;
  a: Point;
  couleur: string;
}

export interface Rectangle {
  x: number;
  y: number;
  l: number;
  h: number;
}

export type Couleur = [number, number, number];

/** Couleurs proposées : lisibles sur une capture claire comme sur une sombre. */
export const COULEURS = ["#e5484d", "#f5a524", "#2f9e5b", "#2f7de1"] as const;

/** Zone d'une trace, arrondie au pixel et limitée à l'image. */
export function rectangle({ de, a }: Pick<Trace, "de" | "a">, largeur: number, hauteur: number): Rectangle {
  const borner = (valeur: number, max: number) => Math.max(0, Math.min(max, valeur));
  const x = Math.floor(borner(Math.min(de.x, a.x), largeur));
  const y = Math.floor(borner(Math.min(de.y, a.y), hauteur));
  return { x, y, l: Math.ceil(borner(Math.max(de.x, a.x), largeur)) - x, h: Math.ceil(borner(Math.max(de.y, a.y), hauteur)) - y };
}

/** Épaisseur des traits : la même à l'œil sur une petite capture et sur un grand écran. */
export const epaisseur = (largeur: number, hauteur: number) => Math.max(3, Math.round(Math.max(largeur, hauteur) / 260));

/** Une trace trop courte est un clic, pas un dessin. */
export function assezGrande({ outil, de, a }: Trace, seuil: number): boolean {
  const [l, h] = [Math.abs(a.x - de.x), Math.abs(a.y - de.y)];
  return outil === "fleche" ? Math.hypot(l, h) >= seuil : l >= seuil && h >= seuil;
}

/** Les deux ailes et le creux de la pointe d'une flèche, pour un trait d'épaisseur `trait`. */
export function pointe(de: Point, a: Point, trait: number): { ailes: [Point, Point]; creux: Point } {
  const longueur = Math.hypot(a.x - de.x, a.y - de.y) || 1;
  const taille = Math.min(trait * 5, longueur);
  const [ux, uy] = [(a.x - de.x) / longueur, (a.y - de.y) / longueur];
  const pied = { x: a.x - ux * taille, y: a.y - uy * taille };
  const demi = taille * 0.5;
  return {
    ailes: [
      { x: pied.x - uy * demi, y: pied.y + ux * demi },
      { x: pied.x + uy * demi, y: pied.y - ux * demi },
    ],
    creux: { x: a.x - ux * taille * 0.75, y: a.y - uy * taille * 0.75 },
  };
}

/** Bandes d'un pixel qui bordent la zone, à l'extérieur, quand l'image s'étend jusque-là. */
export function bordure({ x, y, l, h }: Rectangle, largeur: number, hauteur: number): Rectangle[] {
  return [
    ...(y > 0 ? [{ x, y: y - 1, l, h: 1 }] : []),
    ...(y + h < hauteur ? [{ x, y: y + h, l, h: 1 }] : []),
    ...(x > 0 ? [{ x: x - 1, y, l: 1, h }] : []),
    ...(x + l < largeur ? [{ x: x + l, y, l: 1, h }] : []),
  ];
}

const GRIS: Couleur = [128, 128, 128];

/** Couleur moyenne de bandes de pixels (rouge, vert, bleu, opacité à la suite). */
export function moyenne(bandes: ArrayLike<number>[]): Couleur {
  const somme = [0, 0, 0];
  let n = 0;
  for (const bande of bandes) {
    for (let i = 0; i + 3 < bande.length; i += 4, n++) {
      for (let canal = 0; canal < 3; canal++) somme[canal] += bande[i + canal];
    }
  }
  return n === 0 ? GRIS : (somme.map((s) => Math.round(s / n)) as Couleur);
}

const contient = (z: Rectangle, x: number, y: number) => x >= z.x && x < z.x + z.l && y >= z.y && y < z.y + z.h;

/**
 * Couleur du tour de chaque zone masquée. Un pixel du tour qu'une autre zone recouvre est caché lui
 * aussi : il n'entre pas dans le calcul.
 */
export function couleursDuTour(zones: Rectangle[], largeur: number, hauteur: number, lire: (bande: Rectangle) => ArrayLike<number>): Couleur[] {
  return zones.map((zone) => {
    const bandes = bordure(zone, largeur, hauteur).map((bande) => {
      const pixels = lire(bande);
      const visibles: number[] = [];
      for (let i = 0; i < bande.l * bande.h; i++) {
        const [x, y] = [bande.x + (i % bande.l), bande.y + Math.floor(i / bande.l)];
        if (!zones.some((z) => contient(z, x, y))) visibles.push(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3]);
      }
      return visibles;
    });
    return moyenne(bandes);
  });
}

/**
 * Carreaux d'une zone masquée. Leurs teintes ne viennent que de `fond`, la couleur du tour, et de
 * leur place : rien de ce qui est caché n'y entre. Un flou ou une mosaïque calculés sur le texte
 * lui-même se défont ; ceux-ci n'ont rien à rendre.
 */
export function carreaux({ x, y, l, h }: Rectangle, fond: Couleur, cote: number): (Rectangle & { couleur: string })[] {
  const sombre = fond[0] * 0.3 + fond[1] * 0.59 + fond[2] * 0.11 < 128;
  const liste: (Rectangle & { couleur: string })[] = [];
  for (let j = 0; j * cote < h; j++) {
    for (let i = 0; i * cote < l; i++) {
      const ecart = (10 + ((i * 2 + j * 3 + ((i * i + 3 * j * j + i * j) % 7)) % 5) * 9) * (sombre ? 1 : -1);
      const teinte = fond.map((canal) => Math.max(0, Math.min(255, canal + ecart)));
      liste.push({
        x: x + i * cote,
        y: y + j * cote,
        l: Math.min(cote, l - i * cote),
        h: Math.min(cote, h - j * cote),
        couleur: `rgb(${teinte.join(", ")})`,
      });
    }
  }
  return liste;
}

type Dessin = CanvasRenderingContext2D;

/** Masque les zones. Toutes les teintes sont relevées avant de peindre la première. */
function masquer(ctx: Dessin, zones: Rectangle[], trait: number) {
  const { width, height } = ctx.canvas;
  const fonds = couleursDuTour(zones, width, height, (b) => ctx.getImageData(b.x, b.y, b.l, b.h).data);
  zones.forEach((zone, i) => {
    for (const c of carreaux(zone, fonds[i], trait * 4)) {
      ctx.fillStyle = c.couleur;
      ctx.fillRect(c.x, c.y, c.l, c.h);
    }
  });
}

function encadrer(ctx: Dessin, trace: Trace, trait: number) {
  const { x, y, l, h } = rectangle(trace, ctx.canvas.width, ctx.canvas.height);
  ctx.strokeStyle = trace.couleur;
  ctx.lineWidth = trait;
  ctx.lineJoin = "round";
  ctx.strokeRect(x, y, l, h);
}

function flecher(ctx: Dessin, { de, a, couleur }: Trace, trait: number) {
  const { ailes, creux } = pointe(de, a, trait);
  ctx.strokeStyle = ctx.fillStyle = couleur;
  ctx.lineWidth = trait;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(de.x, de.y);
  ctx.lineTo(creux.x, creux.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(ailes[0].x, ailes[0].y);
  ctx.lineTo(creux.x, creux.y);
  ctx.lineTo(ailes[1].x, ailes[1].y);
  ctx.closePath();
  ctx.fill();
}

/** Dessine l'image et ses annotations. Les masques passent dessous : une flèche peut en montrer un. */
export function dessiner(ctx: Dessin, image: CanvasImageSource, traces: Trace[]) {
  const { width, height } = ctx.canvas;
  const trait = epaisseur(width, height);
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0);
  const zones = traces.filter((t) => t.outil === "masque").map((t) => rectangle(t, width, height));
  masquer(ctx, zones.filter((z) => z.l > 0 && z.h > 0), trait);
  for (const t of traces) {
    if (t.outil === "cadre") encadrer(ctx, t, trait);
    else if (t.outil === "fleche") flecher(ctx, t, trait);
  }
}

/** Formats qu'on peut annoter : une image animée perdrait son mouvement. */
export const annotable = (src: string) => /\.(png|jpe?g|webp)$/i.test(src.split(/[?#]/)[0]);

/** Nom et format de la copie annotée : une photo reste en JPEG, le reste devient du PNG. */
export function copieAnnotee(chemin: string, suffixe: string): { nom: string; type: string } {
  const fichier = chemin.slice(chemin.lastIndexOf("/") + 1);
  const point = fichier.lastIndexOf(".");
  const base = fichier.slice(0, point);
  const jpeg = /^jpe?g$/i.test(fichier.slice(point + 1));
  // Annoter une image déjà annotée n'allonge pas son nom.
  const nue = base.replace(new RegExp(`-${suffixe}(-\\d+)?$`), "");
  return { nom: `${nue}-${suffixe}.${jpeg ? "jpg" : "png"}`, type: jpeg ? "image/jpeg" : "image/png" };
}
