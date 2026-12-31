// Déroulement d'une procédure : une copie datée de la note, dont les étapes se cochent une à une
// avec leur heure. L'originale n'est jamais modifiée.

import { cle } from "./editeur/liens-internes";
import { langueActuelle } from "./langue";
import { champsDeclares, finEntete, remplirTrous, valeursDe } from "./trous";

export type EtatEtape = "afaire" | "faite" | "passee";

export interface Etape {
  /** Première et dernière ligne de l'étape dans la note, à partir de 0. */
  ligne: number;
  fin: number;
  texte: string;
  etat: EtatEtape;
  heure: string | null;
  /** Titre de la section où se trouve l'étape. */
  section: string;
}

export interface Suivi {
  etapes: Etape[];
  /** Rang de la première étape à faire, ou -1 quand tout est fait. */
  courante: number;
  debut: string | null;
  fin: string | null;
}

/** Remplacement à faire dans le texte d'une note. */
export interface Changement {
  from: number;
  to: number;
  insert: string;
}

/** Mots écrits dans les notes. Ils sont relus dans les deux langues : une note voyage entre appareils. */
const MOTS = {
  fr: { type: "déroulement", debut: "début", fin: "fin", passee: "passée à", procedure: "Procédure suivie :", bilan: "Bilan", a: "à", remarque: "Remarque :" },
  en: { type: "run", debut: "start", fin: "end", passee: "skipped at", procedure: "Procedure followed:", bilan: "Summary", a: "at", remarque: "Note:" },
};
const mots = () => MOTS[langueActuelle()];

const ETAPE = /^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]\s+(.*\S)\s*$/;
const NUMERO = /^(\d+[.)]\s+)(?!\[[ xX]\])(\S.*)$/;
const HEURE = /\s+\((?:(passée à|skipped at) )?(\d{1,2}:\d{2})\)$/;
const TITRE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
/** Sections de secours : leurs étapes ne servent que si l'opération tourne mal. */
const SECOURS = /^(retour arriere|annulation|rollback|roll back|back ?out)\b/;
/** Tableau des anciens déroulements, que le modèle de procédure contenait jusqu'à la 0.10. */
const DEROULEMENTS = /^(deroulements|runs)$/;

const deux = (n: number) => String(n).padStart(2, "0");
export const heureDe = (date: Date) => `${deux(date.getHours())}:${deux(date.getMinutes())}`;
const jourDe = (date: Date) => `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
const instant = (date: Date) => `${jourDe(date)} ${heureDe(date)}`;

/** « 31/12/2026 à 14:05 », depuis « 2026-12-31 14:05 ». */
function lisible(quand: string): string {
  const [jour, heure] = quand.split(" ");
  return `${jour.split("-").reverse().join("/")} ${mots().a} ${heure}`;
}

const valeur = (valeurs: Map<string, string>, genre: "debut" | "fin") => valeurs.get(MOTS.fr[genre]) || valeurs.get(MOTS.en[genre]) || null;

/** Vrai pour la copie datée d'une procédure. */
export function estDeroulement(texte: string): boolean {
  const type = cle(valeursDe(champsDeclares(texte)).get("type") ?? "");
  return type === "deroulement" || type === "run";
}

/** Vrai pour une note de type ou de tag « procédure », hors déroulements. */
export function estProcedure(texte: string): boolean {
  const entete = cle(texte.slice(0, finEntete(texte)));
  return /^type:\s*["']?procedure\b/m.test(entete) || (/^(tags?:.*|\s*-\s+["']?#?)\bprocedure\b/m.test(entete) && !estDeroulement(texte));
}

interface LigneLue {
  numero: number;
  texte: string;
  titre: { niveau: number; texte: string } | null;
  code: boolean;
}

/** Lignes du corps de la note : titres repérés, lignes de code signalées. */
function lire(texte: string): LigneLue[] {
  const lignes = texte.split("\n");
  const premiere = texte.slice(0, finEntete(texte)).split("\n").length - 1;
  let cloture: string | null = null;
  return lignes.slice(premiere).map((ligne, i) => {
    const barriere = /^\s*(`{3,}|~{3,})/.exec(ligne)?.[1];
    const code = cloture !== null || barriere !== undefined;
    if (barriere && !cloture) cloture = barriere;
    else if (barriere && cloture && barriere[0] === cloture[0] && barriere.length >= cloture.length) cloture = null;
    const titre = code ? null : TITRE.exec(ligne);
    return { numero: premiere + i, texte: ligne, code, titre: titre && { niveau: titre[1].length, texte: titre[2] } };
  });
}

/** Garde les lignes hors des sections dont le titre répond au motif, sous-sections comprises. */
function horsSections(lignes: LigneLue[], motif: RegExp): LigneLue[] {
  let ecartee: number | null = null;
  return lignes.filter(({ titre }) => {
    if (titre && (ecartee === null || titre.niveau <= ecartee)) ecartee = motif.test(cle(titre.texte)) ? titre.niveau : null;
    return ecartee === null;
  });
}

/** Étapes de la note : ses cases, hors sections de secours. Ce qui suit une case lui appartient, jusqu'à la suivante ou au titre. */
export function etapesDe(texte: string): Etape[] {
  const etapes: Etape[] = [];
  let section = "";
  let ouverte: Etape | null = null;
  for (const ligne of horsSections(lire(texte), SECOURS)) {
    const trouve = ligne.code || ligne.titre ? null : ETAPE.exec(ligne.texte);
    if (ligne.titre) {
      section = ligne.titre.texte;
      ouverte = null;
    } else if (trouve) {
      const cochee = trouve[2] !== " ";
      const heure = cochee ? HEURE.exec(trouve[3]) : null;
      ouverte = {
        ligne: ligne.numero,
        fin: ligne.numero,
        texte: heure ? trouve[3].slice(0, heure.index) : trouve[3],
        etat: !cochee ? "afaire" : heure?.[1] ? "passee" : "faite",
        heure: heure?.[2] ?? null,
        section,
      };
      etapes.push(ouverte);
    } else if (ouverte && ligne.texte.trim() !== "") ouverte.fin = ligne.numero;
  }
  return etapes;
}

/** Avancement d'un déroulement, ou `null` si la note n'en est pas un. */
export function suivre(texte: string): Suivi | null {
  if (!estDeroulement(texte)) return null;
  const etapes = etapesDe(texte);
  const valeurs = valeursDe(champsDeclares(texte));
  return { etapes, courante: etapes.findIndex((e) => e.etat === "afaire"), debut: valeur(valeurs, "debut"), fin: valeur(valeurs, "fin") };
}

/** Markdown d'une étape, sans sa case ni le retrait de sa liste. */
export function corpsEtape(texte: string, etape: Etape): string {
  const [premiere, ...suite] = texte.split("\n").slice(etape.ligne, etape.fin + 1);
  const retrait = /^\s*(?:[-*+]|\d+[.)])\s+/.exec(premiere)?.[0].length ?? 0;
  const dedans = suite.map((ligne) => ligne.slice(Math.min(retrait, /^\s*/.exec(ligne)![0].length)));
  return [etape.texte, ...dedans].join("\n");
}

/** Champs que Carnet écrit dans l'en-tête d'un déroulement. */
const RESERVES = /^(type|début|debut|start|fin|end)$/i;

function enteteDeCopie(texte: string, debut: string): string {
  const lignes = texte.slice(0, finEntete(texte)).split("\n").slice(1, -1);
  if (/^(---|\.\.\.)\s*$/.test(lignes.at(-1) ?? "")) lignes.pop();
  const gardees = lignes
    .filter((ligne) => !RESERVES.test(ligne.split(":", 1)[0]))
    .map((ligne) => (/^(tags?:|\s*-\s)/.test(ligne) ? ligne.replace(/(?<![\p{L}\d_-])proc[eé]dure(?![\p{L}\d_-])/giu, mots().type) : ligne));
  return ["---", `type: ${mots().type}`, `${mots().debut}: ${debut}`, ...gardees, "---", ""].join("\n");
}

/** Copie datée d'une procédure : cases vidées, étapes numérotées changées en cases, renvoi vers l'originale. */
export function preparerDeroulement(procedure: string, titre: string, lien: string, date: Date): string {
  // Une note écrite sous Windows a d'autres fins de ligne, que les motifs ne lisent pas.
  const texte = procedure.replace(/\r\n/g, "\n");
  const debut = instant(date);
  const lignes = horsSections(lire(texte), DEROULEMENTS);
  const secours = new Set(lignes.map((l) => l.numero));
  for (const { numero } of horsSections(lignes, SECOURS)) secours.delete(numero);
  const corps = lignes.map((ligne) => {
    if (ligne.code || secours.has(ligne.numero)) return ligne.texte;
    if (ETAPE.test(ligne.texte)) return ligne.texte.replace(/\[[xX]\]/, "[ ]");
    return ligne.texte.replace(NUMERO, "$1[ ] $2");
  });
  const rang = lignes.findIndex((l) => l.titre?.niveau === 1);
  const nom = rang >= 0 ? lignes[rang].titre!.texte : titre;
  if (rang >= 0) corps.splice(rang, 1);
  while (corps[0]?.trim() === "") corps.shift();
  while (corps.at(-1)?.trim() === "") corps.pop();
  // Une valeur dont Carnet reprend le nom (« fin: 22:00 ») quitte l'en-tête : elle est écrite dans le texte.
  const reprises = new Map(champsDeclares(texte).flatMap((c) => (RESERVES.test(c.nom) ? [[c.nom, c.valeur]] : [])));
  const suite = remplirTrous(`# ${nom}, ${lisible(debut)}\n\n${mots().procedure} [[${lien}]]\n\n${corps.join("\n")}\n`, reprises).texte;
  return enteteDeCopie(texte, debut) + suite;
}

/** Nom de fichier d'un déroulement : les deux-points y sont interdits. */
export const nomDeroulement = (titre: string, date: Date) => `${titre} - ${jourDe(date)} ${heureDe(date).replace(":", "h")}`;

/** Position du début de chaque ligne. */
function debuts(lignes: string[]): number[] {
  let position = 0;
  return lignes.map((ligne) => (position += ligne.length + 1) - ligne.length - 1);
}

/** Ligne d'étape cochée avec son heure, ou décochée et rendue à son texte. */
export function ligneMarquee(ligne: string, etat: EtatEtape, heure: string): string {
  const trouve = ETAPE.exec(ligne);
  if (!trouve) return ligne;
  const texte = trouve[2] === " " ? trouve[3] : trouve[3].replace(HEURE, "");
  if (etat === "afaire") return `${trouve[1]}[ ] ${texte}`;
  return `${trouve[1]}[x] ${texte} (${etat === "passee" ? `${mots().passee} ` : ""}${heure})`;
}

/** Marque une étape faite, passée ou à refaire. Une remarque s'écrit dans l'étape, sous son texte. */
export function marquerEtape(texte: string, etape: Etape, etat: EtatEtape, date: Date, remarque = ""): Changement[] {
  const lignes = texte.split("\n");
  const places = debuts(lignes);
  const ligne = lignes[etape.ligne];
  const changements = [{ from: places[etape.ligne], to: places[etape.ligne] + ligne.length, insert: ligneMarquee(ligne, etat, heureDe(date)) }];
  if (remarque.trim() !== "") {
    const retrait = " ".repeat(/^\s*(?:[-*+]|\d+[.)])\s+/.exec(ligne)?.[0].length ?? 2);
    const fin = places[etape.fin] + lignes[etape.fin].length;
    changements.push({ from: fin, to: fin, insert: `\n\n${retrait}${mots().remarque} ${remarque.trim().replace(/\s*\n\s*/g, " ")}` });
  }
  return changements;
}

function duree(debut: string, fin: string): string {
  const minutes = Math.max(0, Math.round((Date.parse(fin.replace(" ", "T")) - Date.parse(debut.replace(" ", "T"))) / 60000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${deux(minutes % 60)}`;
}

function bilan(etapes: Etape[], debut: string, fin: string): string {
  const n = (etat: EtatEtape) => etapes.filter((e) => e.etat === etat).length;
  const lignes =
    langueActuelle() === "en"
      ? [`Start: ${lisible(debut)}`, `End: ${lisible(fin)}`, `Duration: ${duree(debut, fin)}`, `Steps done: ${n("faite")}`, `Steps skipped: ${n("passee")}`, `Steps left: ${n("afaire")}`]
      : [`Début : ${lisible(debut)}`, `Fin : ${lisible(fin)}`, `Durée : ${duree(debut, fin)}`, `Étapes faites : ${n("faite")}`, `Étapes passées : ${n("passee")}`, `Étapes laissées : ${n("afaire")}`];
  return [`## ${mots().bilan}`, "", ...lignes.map((l) => `- ${l}`), ""].join("\n");
}

/** Termine le déroulement : heure de fin dans l'en-tête, bilan sous le titre. */
export function terminer(texte: string, date: Date): Changement[] {
  const suivi = suivre(texte);
  if (!suivi || suivi.fin) return [];
  const fin = instant(date);
  const lignes = texte.split("\n");
  const places = debuts(lignes);
  const entete = finEntete(texte);
  const cloture = texte.slice(0, entete).trimEnd().lastIndexOf("\n") + 1;
  // Un « fin: » déjà écrit et vide est rempli, pas doublé.
  const vide = /^(?:fin|end):[ \t]*\r?\n/m.exec(texte.slice(0, entete));
  const [de, a] = vide ? [vide.index, vide.index + vide[0].length] : [cloture, cloture];
  const renvoi = lignes.findIndex((l) => l.startsWith(MOTS.fr.procedure) || l.startsWith(MOTS.en.procedure));
  const titre = lignes.findIndex((l, i) => places[i] >= entete && /^#\s/.test(l));
  const apres = Math.max(renvoi, titre);
  const place = apres >= 0 ? places[apres] + lignes[apres].length : entete;
  return [
    { from: de, to: a, insert: `${mots().fin}: ${fin}\n` },
    { from: place, to: place, insert: `${apres >= 0 ? "\n\n" : ""}${bilan(suivi.etapes, suivi.debut ?? fin, fin).trimEnd()}${apres >= 0 ? "" : "\n\n"}` },
  ];
}
