// Clavier d'iOS : il ne s'ouvre que si un champ prend le curseur pendant le geste lui-même. Un champ
// affiché après une attente (créer la note, dessiner la fenêtre) a l'air actif, mais la frappe se perd.

import { mobile } from "./plateforme";

/** Au-delà, l'action n'a affiché aucun champ : le clavier se referme. */
const ATTENTE = 3000;

/**
 * À appeler dans le geste, avant toute attente : un champ invisible ouvre le clavier et le garde
 * jusqu'à ce que le vrai champ prenne le curseur.
 */
export function appelerLeClavier(actif: boolean = mobile) {
  if (!actif) return;
  const relais = document.createElement("input");
  relais.tabIndex = -1;
  relais.setAttribute("aria-hidden", "true");
  // 16 px : en dessous, iOS zoome sur la page.
  relais.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px";
  const minuterie = setTimeout(() => relais.blur(), ATTENTE);
  relais.addEventListener("blur", () => {
    clearTimeout(minuterie);
    relais.remove();
  });
  document.body.append(relais);
  relais.focus();
}
