// Disposition pour téléphone : la liste des notes et la note occupent chacune tout l'écran.

import { mobile } from "./plateforme";

const ETROIT = "(max-width: 700px)";
/** Hauteur, en pixels, au-delà de laquelle ce qui recouvre la page est un clavier. */
const CLAVIER = 120;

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
  racine.classList.add("tactile");
  const mesurer = () => {
    ecran.etroit = largeur.matches;
    racine.classList.toggle("etroit", largeur.matches);
    if (!zone) return;
    racine.style.setProperty("--hauteur-visible", `${zone.height}px`);
    racine.classList.toggle("clavier", window.innerHeight - zone.height > CLAVIER);
    // iOS fait glisser la page pour montrer le champ : la hauteur est déjà ajustée, elle revient en haut.
    if (zone.offsetTop > 0) window.scrollTo(0, 0);
  };
  mesurer();
  largeur.addEventListener("change", mesurer);
  zone?.addEventListener("resize", mesurer);
  zone?.addEventListener("scroll", mesurer);
  return () => {
    largeur.removeEventListener("change", mesurer);
    zone?.removeEventListener("resize", mesurer);
    zone?.removeEventListener("scroll", mesurer);
  };
}
