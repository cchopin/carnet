// Appui long sur la liste des notes : iOS n'envoie pas d'événement de clic droit aux pages, alors
// que les menus de Carnet s'ouvrent par lui. Celui-ci le remplace.

const DUREE = 500;
/** Déplacement du doigt, en pixels, à partir duquel il s'agit d'un défilement. */
const TOLERANCE = 10;

/** Traduit les appuis longs dans `zone` en clic droit. Renvoie de quoi arrêter. */
export function suivreAppuisLongs(zone: string): () => void {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  let depart = { x: 0, y: 0 };
  let ouvert = false;

  const annuler = () => clearTimeout(minuterie);
  const poser = (e: TouchEvent) => {
    annuler();
    ouvert = false;
    const cible = e.target as Element;
    if (e.touches.length !== 1 || !cible.closest(zone) || cible.closest("input")) return;
    const { clientX: x, clientY: y } = e.touches[0];
    depart = { x, y };
    minuterie = setTimeout(() => {
      ouvert = true;
      cible.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
    }, DUREE);
  };
  const bouger = (e: TouchEvent) => {
    const { clientX, clientY } = e.touches[0];
    if (Math.hypot(clientX - depart.x, clientY - depart.y) > TOLERANCE) annuler();
  };
  const lever = (e: TouchEvent) => {
    annuler();
    // Le doigt qui se lève ne doit ni ouvrir la note ni refermer le menu.
    if (ouvert && e.cancelable) e.preventDefault();
  };

  document.addEventListener("touchstart", poser, { passive: true });
  document.addEventListener("touchmove", bouger, { passive: true });
  document.addEventListener("touchend", lever, { passive: false });
  document.addEventListener("touchcancel", annuler);
  return () => {
    annuler();
    document.removeEventListener("touchstart", poser);
    document.removeEventListener("touchmove", bouger);
    document.removeEventListener("touchend", lever);
    document.removeEventListener("touchcancel", annuler);
  };
}
