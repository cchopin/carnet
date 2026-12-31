// L'année en carrés de la page d'accueil : une colonne par semaine, un carré par jour.

import type { JourActif } from "./api";
import { dateDe, decaler, joursDuJournal } from "./journal";

export interface Carre {
  jour: string;
  notes: number;
  /** Intensité, de 0 (rien) à 4. */
  niveau: 0 | 1 | 2 | 3 | 4;
}

export interface Annee {
  /** Semaines du lundi au dimanche ; la dernière s'arrête à aujourd'hui. */
  semaines: Carre[][];
  /** Colonnes où commence un mois. */
  mois: { colonne: number; jour: string }[];
  joursActifs: number;
}

const SEMAINES = 53;

/** Premier jour affiché : un lundi, cinquante-deux semaines avant celui de cette semaine. */
export function premierJour(aujourdhui: string): string {
  const depuisLundi = (dateDe(aujourdhui).getDay() + 6) % 7;
  return decaler(aujourdhui, -depuisLundi - 7 * (SEMAINES - 1));
}

const niveauDe = (notes: number): Carre["niveau"] => (notes === 0 ? 0 : notes === 1 ? 1 : notes <= 3 ? 2 : notes <= 6 ? 3 : 4);

/** Notes écrites chaque jour : celles de l'historique, et celle du journal si elle existe. */
export function notesParJour(activite: JourActif[], chemins: string[]): Map<string, string[]> {
  const existants = new Set(chemins);
  const jours = new Map(activite.map(({ jour, chemins }) => [jour, chemins.filter((c) => existants.has(c))]));
  for (const jour of joursDuJournal(chemins)) {
    const note = `Journal/${jour.slice(0, 4)}/${jour}.md`;
    const notes = jours.get(jour) ?? [];
    if (!notes.includes(note)) jours.set(jour, [...notes, note]);
  }
  return jours;
}

export function anneeEnCarres(parJour: Map<string, string[]>, aujourdhui: string): Annee {
  const semaines: Carre[][] = [];
  const mois: Annee["mois"] = [];
  let joursActifs = 0;
  for (let jour = premierJour(aujourdhui); jour <= aujourdhui; jour = decaler(jour, 1)) {
    if (semaines.length === 0 || semaines[semaines.length - 1].length === 7) semaines.push([]);
    const semaine = semaines[semaines.length - 1];
    const notes = parJour.get(jour)?.length ?? 0;
    if (notes > 0) joursActifs++;
    semaine.push({ jour, notes, niveau: niveauDe(notes) });
    // Le nom d'un mois se place sur la semaine qui contient son premier jour.
    if (jour.endsWith("-01")) mois.push({ colonne: semaines.length - 1, jour });
  }
  return { semaines, mois, joursActifs };
}
