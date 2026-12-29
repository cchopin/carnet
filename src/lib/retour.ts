// Le bouton Retour d'Android : ferme ce qui est ouvert, puis ramène à la liste des notes.

import { ecran } from "./ecran.svelte";

declare global {
  interface Window {
    /** Appelée par `MainActivity.kt`. Faux : il n'y a plus rien à fermer, l'application s'efface. */
    carnetRetour?: () => boolean;
  }
}

/** Revient d'un pas en arrière. Renvoie faux s'il n'y a plus rien à fermer. */
export function revenir(): boolean {
  const ouverts = document.querySelectorAll<HTMLElement>(".voile, .menu-contextuel");
  const dernier = ouverts[ouverts.length - 1];
  if (dernier) {
    // Chaque dialogue sait se fermer par Échap, avec ses propres précautions.
    const actif = document.activeElement;
    const cible = actif && dernier.contains(actif) ? actif : dernier;
    cible.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    return true;
  }
  if (!ecran.etroit || ecran.liste) return false;
  ecran.liste = true;
  return true;
}

/** Met le bouton Retour en service. Renvoie de quoi l'arrêter. */
export function suivreRetour(): () => void {
  window.carnetRetour = revenir;
  return () => delete window.carnetRetour;
}
