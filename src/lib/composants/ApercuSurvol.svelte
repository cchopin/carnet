<script lang="ts">
  import { untrack } from "svelte";
  import * as api from "../api";
  import { dossierParent, nomDeBase, titre } from "../chemins";
  import { classerLien } from "../editeur/liens";
  import { annuaire, etat, ongletActif, ouvrirA, pont, viser } from "../etat.svelte";
  import { tr } from "../langue";
  import { afficher } from "../rendu";
  import { debutDeNote, placer, type Cadre } from "../survol";

  const LARGEUR = 420;
  /** Temps d'arrêt sur le lien avant l'aperçu, et temps laissé pour rejoindre l'aperçu. */
  const ATTENTE = 350;
  const SURSIS = 220;

  interface Montre {
    espace: string;
    chemin: string;
    cadre: Cadre;
  }

  let montre = $state<Montre | null>(null);
  let absente = $state<{ cible: string; cadre: Cadre } | null>(null);
  let vide = $state(false);
  let lien: HTMLElement | null = null;
  let minuterie: ReturnType<typeof setTimeout> | undefined;

  function fermer() {
    clearTimeout(minuterie);
    lien = null;
    montre = null;
    absente = null;
  }

  /** Note visée par le lien survolé, ou `null` s'il mène ailleurs (web, pièce jointe). */
  function cibleDe(element: HTMLElement): { espace: string; chemin: string | null; nom: string } | null {
    const onglet = ongletActif();
    if (!onglet) return null;
    const { interne, url } = element.dataset;
    if (interne) {
      const visee = viser(onglet.espace, onglet.chemin, interne);
      return { espace: visee.espace, chemin: annuaire(visee.espace).resoudre(visee.cible, visee.depuis), nom: visee.cible };
    }
    const classe = url ? classerLien(url, dossierParent(onglet.chemin)) : null;
    return classe?.genre === "note" ? { espace: onglet.espace, chemin: classe.chemin, nom: titre(nomDeBase(classe.chemin)) } : null;
  }

  function montrer(element: HTMLElement) {
    if (!element.isConnected) return;
    const cible = cibleDe(element);
    if (!cible) return;
    const cadre = placer(element.getBoundingClientRect(), { largeur: window.innerWidth, hauteur: window.innerHeight }, LARGEUR);
    montre = cible.chemin ? { espace: cible.espace, chemin: cible.chemin, cadre } : null;
    absente = cible.chemin ? null : { cible: cible.nom, cadre };
  }

  function surSurvol(e: PointerEvent) {
    if (e.pointerType !== "mouse" || !(e.target instanceof Element)) return;
    if (e.target.closest(".apercu-survol")) {
      clearTimeout(minuterie);
      return;
    }
    const survole = e.buttons === 0 ? e.target.closest<HTMLElement>(".editeur [data-interne], .editeur [data-url]") : null;
    if (survole && survole === lien) {
      if (montre || absente) clearTimeout(minuterie);
      return;
    }
    clearTimeout(minuterie);
    if (!survole) {
      if (lien) minuterie = setTimeout(fermer, montre || absente ? SURSIS : 0);
      return;
    }
    lien = survole;
    minuterie = setTimeout(() => montrer(survole), ATTENTE);
  }

  /** Texte de la note : celui de son onglet si elle est ouverte, avec ce qui vient d'y être tapé. */
  async function lire(espace: string, chemin: string): Promise<string> {
    const ouvert = etat.onglets.find((o) => o.espace === espace && o.chemin === chemin);
    return (ouvert && pont.texte(ouvert.id)) ?? (await api.lireNote(espace, chemin));
  }

  function remplir(zone: HTMLElement, note: Montre) {
    let actuel = 0;
    const charger = async ({ espace, chemin }: Montre) => {
      const demande = ++actuel;
      const provisoire = document.createElement("div");
      try {
        const texte = await lire(espace, chemin);
        await afficher(provisoire, debutDeNote(texte), espace, chemin);
      } catch {
        // Note supprimée ou illisible : l'aperçu disparaît, le clic dira pourquoi.
        if (demande === actuel) fermer();
        return;
      }
      if (demande !== actuel) return;
      zone.replaceChildren(...provisoire.childNodes);
      vide = zone.childNodes.length === 0;
    };
    void charger(note);
    return { update: (suivante: Montre) => void charger(suivante), destroy: () => void actuel++ };
  }

  function ouvrir(e: MouseEvent) {
    // Les liens de l'aperçu ne se suivent pas ici : la page de Carnet ne doit pas être quittée.
    e.preventDefault();
    if (e.target instanceof Element && e.target.closest("summary")) return;
    const note = montre;
    fermer();
    if (note) void ouvrirA(note.espace, note.chemin);
  }

  // Changer de note ou de vue ferme l'aperçu.
  $effect(() => {
    void etat.actif;
    void etat.vue;
    untrack(fermer);
  });
</script>

<svelte:window
  onpointerover={surSurvol}
  onpointerdown={(e) => {
    if (!(e.target instanceof Element && e.target.closest(".apercu-survol"))) fermer();
  }}
  onkeydowncapture={fermer}
  onwheel={(e) => {
    if (!(e.target instanceof Element && e.target.closest(".apercu-survol"))) fermer();
  }}
  onblur={fermer}
/>

{#if montre}
  {@const { cadre } = montre}
  <!-- Un raccourci de souris : au clavier, le lien s'ouvre depuis la note. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div
    class="apercu-survol"
    style:width="{LARGEUR}px"
    style:left="{cadre.gauche}px"
    style:top={cadre.haut === undefined ? null : `${cadre.haut}px`}
    style:bottom={cadre.bas === undefined ? null : `${cadre.bas}px`}
    style:max-height="{cadre.hauteurMax}px"
    onclick={ouvrir}
  >
    <header>
      <strong>{titre(nomDeBase(montre.chemin))}</strong>
      <span>{dossierParent(montre.chemin)}</span>
    </header>
    <div class="rendu-note" use:remplir={montre}></div>
    {#if vide}<p>{tr("Cette note est vide.")}</p>{/if}
  </div>
{:else if absente}
  <div
    class="apercu-survol absente"
    style:left="{absente.cadre.gauche}px"
    style:top={absente.cadre.haut === undefined ? null : `${absente.cadre.haut}px`}
    style:bottom={absente.cadre.bas === undefined ? null : `${absente.cadre.bas}px`}
  >
    {tr("« {0} » n'existe pas encore : ouvrir le lien la crée.", absente.cible)}
  </div>
{/if}

<style>
  .apercu-survol {
    position: fixed;
    z-index: 9;
    box-sizing: border-box;
    max-width: calc(100vw - 20px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--bord);
    border-radius: 10px;
    background: var(--fond-flottant);
    box-shadow: 0 10px 34px rgba(0, 0, 0, 0.24);
    cursor: pointer;
    animation: paraitre 0.12s ease-out;
  }
  @keyframes paraitre {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .apercu-survol {
      animation: none;
    }
  }
  .absente {
    padding: 8px 12px;
    color: var(--texte-discret);
    font-size: 12.5px;
    cursor: default;
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 9px 14px 8px;
    border-bottom: 1px solid var(--bord);
    white-space: nowrap;
  }
  strong,
  header span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  strong {
    flex-shrink: 0;
    max-width: 70%;
  }
  header span {
    color: var(--texte-discret);
    font-size: 11.5px;
  }
  .rendu-note {
    min-height: 0;
    overflow-y: auto;
    padding: 10px 14px 12px;
    font-size: 13px;
  }
  .rendu-note:empty {
    padding: 0;
  }
  p {
    margin: 0;
    padding: 10px 14px;
    color: var(--texte-discret);
    font-size: 12.5px;
  }
</style>
