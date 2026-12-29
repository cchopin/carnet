// Disposition pour téléphone : la liste des notes et la note occupent chacune tout l'écran.

import { appareilMobile } from "./plateforme";

const ETROIT = "(max-width: 700px)";
const mobile = typeof navigator !== "undefined" && appareilMobile(navigator.userAgent, navigator.maxTouchPoints);

export const ecran = $state({
  /** Téléphone, ou tablette dans une fenêtre étroite. Jamais sur un ordinateur, même zoomé. */
  etroit: mobile && window.matchMedia(ETROIT).matches,
  /** En disposition étroite : la liste est affichée, à la place de la note. */
  liste: true,
});

/**
 * Suit la largeur de l'écran, et la hauteur que le clavier laisse libre : sur iOS, il recouvre la
 * page sans la réduire. Renvoie de quoi arrêter.
 */
export function suivreEcran(): () => void {
  if (!mobile) return () => {};
  const racine = document.documentElement;
  const largeur = window.matchMedia(ETROIT);
  const zone = window.visualViewport;
  const mesurer = () => {
    ecran.etroit = largeur.matches;
    racine.classList.toggle("etroit", largeur.matches);
    if (zone) racine.style.setProperty("--hauteur-visible", `${zone.height}px`);
  };
  mesurer();
  largeur.addEventListener("change", mesurer);
  zone?.addEventListener("resize", mesurer);
  return () => {
    largeur.removeEventListener("change", mesurer);
    zone?.removeEventListener("resize", mesurer);
  };
}
