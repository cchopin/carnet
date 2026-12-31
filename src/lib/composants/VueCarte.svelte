<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { aplatir, enRetard, jour, type ActionSituee } from "../actions";
  import * as api from "../api";
  import { construireReseau, degres, JOURNAL, nomsVisibles, NOTES_MAX, placerTout, placerVoisines, rayon, type Reseau } from "../carte";
  import { nomDeBase, titre } from "../chemins";
  import { cle } from "../editeur/liens-internes";
  import { texteNu } from "../enligne";
  import { annuaire, etat, lierNotes, ongletActif, ouvrirA, signaler, viser } from "../etat.svelte";
  import { tr } from "../langue";

  const LISTE_MAX = 30;
  const LARGEUR_PASTILLE = 220;

  const espace = $derived(etat.espaceActif);
  const ouverte = ongletActif();
  let notes = $state.raw<api.NoteReliee[]>([]);
  let charge = $state(false);
  let retards = $state.raw<ActionSituee[]>([]);
  let centre = $state<string | null>(ouverte && ouverte.espace === etat.espaceActif ? ouverte.chemin : null);
  let mode = $state<"voisines" | "tout">(untrack(() => centre) ? "voisines" : "tout");
  let profondeur = $state<1 | 2>(1);
  let avecJournal = $state(false);
  let recherche = $state("");
  let survolee = $state<string | null>(null);
  /** Lien proposé après un glisser d'une note sur une autre. */
  let propose = $state<{ de: string; vers: string } | null>(null);

  const nomDe = (chemin: string) => titre(nomDeBase(chemin));
  const reseau = $derived.by<Reseau>(() => {
    const id = espace;
    if (!id) return { notes: [], aretes: [], casses: [], isolees: [] };
    return construireReseau(notes, (ecrite, source) => {
      const vise = viser(id, source, ecrite);
      return vise.espace === id ? annuaire(id).resoudre(vise.cible, vise.depuis) : undefined;
    });
  });
  /** La carte entière laisse le journal de côté, sauf demande. */
  const affiche = $derived<Reseau>(avecJournal ? reseau : { ...reseau, aretes: reseau.aretes.filter((a) => !JOURNAL.test(a.de) && !JOURNAL.test(a.vers)) });
  const places = $derived(mode === "voisines" && centre ? placerVoisines(reseau, centre, profondeur) : placerTout(affiche));
  const aretes = $derived(reseau.aretes.filter((a) => places.has(a.de) && places.has(a.vers)));
  const poids = $derived(degres(affiche.aretes));
  const enRetardPar = $derived(new Set(retards.map((a) => a.chemin)));
  const tagsDe = $derived(new Map(notes.map((n) => [n.chemin, n.tags])));
  const cachees = $derived(poids.size - NOTES_MAX);

  // Relu quand l'espace change et quand l'index bouge.
  $effect(() => {
    void etat.revision;
    const id = espace;
    if (!id) return;
    let perime = false;
    const aujourdhui = jour(new Date());
    Promise.all([api.liensDesNotes(id), api.listerActions()]).then(([liste, toutes]) => {
      if (perime) return;
      notes = liste;
      retards = aplatir(toutes).filter((a) => a.espace === id && enRetard(a, aujourdhui));
      if (centre && !liste.some((n) => n.chemin === centre)) {
        centre = null;
        mode = "tout";
      }
      charge = true;
    }, signaler);
    return () => {
      perime = true;
    };
  });

  /** Vrai si la note répond à la recherche : dans son nom, ou par un tag avec un dièse. */
  function repond(chemin: string): boolean {
    const voulu = cle(recherche.trim());
    if (voulu === "") return true;
    if (voulu.startsWith("#")) return (tagsDe.get(chemin) ?? []).some((t) => cle(t).startsWith(voulu.slice(1)));
    return cle(chemin).includes(voulu);
  }
  const touche = (chemin: string) => survolee === null || survolee === chemin || aretes.some((a) => (a.de === survolee && a.vers === chemin) || (a.vers === survolee && a.de === chemin));
  const couper = (texte: string) => (texte.length > 29 ? texte.slice(0, 28).trimEnd() + "…" : texte);
  const rayonDe = (chemin: string) => rayon(poids.get(chemin) ?? 0);

  // --- Cadrage ---

  let zone: HTMLElement;
  let largeur = $state(0);
  let hauteur = $state(0);
  let vue = $state({ x: 0, y: 0, echelle: 1 });

  const noms = $derived.by(() => {
    if (mode === "voisines") return new Set<string>();
    const cherchees = recherche.trim() === "" ? [] : [...places.keys()].filter(repond);
    return nomsVisibles(places, poids, vue.echelle, (c) => couper(nomDe(c)), new Set([...(centre ? [centre] : []), ...cherchees]));
  });
  /** Les notes de la carte entière gardent leur taille à l'écran quand on s'éloigne. */
  const taille = $derived(mode === "tout" ? 1 / vue.echelle : 1);

  function cadrer() {
    if (places.size === 0 || largeur === 0) return;
    const marge = mode === "voisines" ? LARGEUR_PASTILLE / 2 + 24 : 110;
    const xs = [...places.values()].map((p) => p.x);
    const ys = [...places.values()].map((p) => p.y);
    const [gauche, droite, haut, bas] = [Math.min(...xs) - marge, Math.max(...xs) + marge, Math.min(...ys) - 40, Math.max(...ys) + 40];
    const echelle = Math.max(0.15, Math.min(1.15, largeur / (droite - gauche), hauteur / (bas - haut)));
    vue = { echelle, x: largeur / 2 - ((gauche + droite) / 2) * echelle, y: hauteur / 2 - ((haut + bas) / 2) * echelle };
  }
  $effect(() => {
    void places;
    void largeur;
    void hauteur;
    untrack(cadrer);
  });

  function zoomer(facteur: number, x = largeur / 2, y = hauteur / 2) {
    const echelle = Math.max(0.15, Math.min(3, vue.echelle * facteur));
    const rapport = echelle / vue.echelle;
    vue = { echelle, x: x - (x - vue.x) * rapport, y: y - (y - vue.y) * rapport };
  }

  onMount(() => {
    const molette = (e: WheelEvent) => {
      e.preventDefault();
      const cadre = zone.getBoundingClientRect();
      // Pincement ou Cmd avec la molette : zoom ; deux doigts : déplacement.
      if (e.ctrlKey || e.metaKey) zoomer(Math.exp(-e.deltaY * 0.008), e.clientX - cadre.left, e.clientY - cadre.top);
      else vue = { ...vue, x: vue.x - e.deltaX, y: vue.y - e.deltaY };
    };
    zone.addEventListener("wheel", molette, { passive: false });
    return () => zone.removeEventListener("wheel", molette);
  });

  // --- Glisser : le fond déplace la carte, une note tire un lien ---

  let prise: { note: string | null; x: number; y: number; vueX: number; vueY: number; bouge: boolean } | null = null;
  let trait = $state<{ de: string; x: number; y: number; sur: string | null } | null>(null);

  const noteSous = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-chemin]")?.getAttribute("data-chemin") ?? null;

  function prendre(e: PointerEvent) {
    // Les boutons posés sur la carte gardent leur clic.
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest(".zoom, .proposition"))) return;
    prise = { note: noteSous(e), x: e.clientX, y: e.clientY, vueX: vue.x, vueY: vue.y, bouge: false };
    zone.setPointerCapture(e.pointerId);
  }

  function tirer(e: PointerEvent) {
    if (!prise) return;
    const [dx, dy] = [e.clientX - prise.x, e.clientY - prise.y];
    if (!prise.bouge && Math.hypot(dx, dy) < 5) return;
    prise.bouge = true;
    if (prise.note === null) {
      vue = { ...vue, x: prise.vueX + dx, y: prise.vueY + dy };
      return;
    }
    const cadre = zone.getBoundingClientRect();
    const sur = noteSous(e);
    trait = {
      de: prise.note,
      x: (e.clientX - cadre.left - vue.x) / vue.echelle,
      y: (e.clientY - cadre.top - vue.y) / vue.echelle,
      sur: sur === prise.note ? null : sur,
    };
  }

  function lacher() {
    if (prise && !prise.bouge && prise.note) choisir(prise.note);
    if (trait?.sur) propose = { de: trait.de, vers: trait.sur };
    abandonner();
  }

  function abandonner() {
    prise = null;
    trait = null;
  }

  /** Un clic centre la carte sur la note ; un clic sur la note du centre l'ouvre. */
  function choisir(chemin: string) {
    if (mode === "voisines" && chemin === centre) {
      if (espace) void ouvrirA(espace, chemin);
      return;
    }
    survolee = null;
    centre = chemin;
    mode = "voisines";
  }

  async function lier() {
    const lien = propose;
    propose = null;
    if (lien && espace) await lierNotes(espace, lien.de, lien.vers);
  }

  /** Trait d'une note à l'autre ; entre deux pastilles, il s'arrête au bord pour laisser voir la flèche. */
  function courbe(de: string, vers: string): string {
    const [a, b] = [places.get(de)!, places.get(vers)!];
    if (mode === "tout") {
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      return `M${a.x} ${a.y}l${dx} ${dy}`;
    }
    if (a.x === b.x) {
      const bord = a.x + (Math.sign(a.x) || 1) * (LARGEUR_PASTILLE / 2);
      const creux = bord + (Math.sign(a.x) || 1) * 34;
      return `M${bord} ${a.y}C${creux} ${a.y} ${creux} ${b.y} ${bord + Math.sign(a.x) * 5} ${b.y}`;
    }
    const sens = Math.sign(b.x - a.x);
    const [x1, x2] = [a.x + (sens * LARGEUR_PASTILLE) / 2, b.x - sens * (LARGEUR_PASTILLE / 2 + 5)];
    const milieu = (x1 + x2) / 2;
    return `M${x1} ${a.y}C${milieu} ${a.y} ${milieu} ${b.y} ${x2} ${b.y}`;
  }
</script>

{#snippet liste(nom: string, total: number, vide: string, lignes: { cle: string; texte: string; detail: string; action: () => void }[])}
  <section>
    <h2>{nom} <span>{total}</span></h2>
    {#each lignes as l (l.cle)}
      <button class="ligne" onclick={l.action}><span>{l.texte}</span>{#if l.detail}<small>{l.detail}</small>{/if}</button>
    {:else}
      <p>{vide}</p>
    {/each}
    {#if total > lignes.length}<p>{tr("et {0} de plus", total - lignes.length)}</p>{/if}
  </section>
{/snippet}

<section class="vue" aria-labelledby="titre-carte">
  <header>
    <h1 id="titre-carte">{tr("Carte des notes")}</h1>
    <div class="choix" role="group" aria-label={tr("Notes affichées")}>
      <button aria-pressed={mode === "voisines"} disabled={!centre} onclick={() => (mode = "voisines")}>{tr("Autour d'une note")}</button>
      <button aria-pressed={mode === "tout"} onclick={() => (mode = "tout")}>{tr("Tout l'espace")}</button>
    </div>
    {#if mode === "voisines"}
      <label><input type="checkbox" checked={profondeur === 2} onchange={(e) => (profondeur = e.currentTarget.checked ? 2 : 1)} /> {tr("Un cran plus loin")}</label>
    {:else}
      <label><input type="checkbox" bind:checked={avecJournal} /> {tr("Avec le journal")}</label>
    {/if}
    <span class="pousse"></span>
    <input type="search" aria-label={tr("Mettre en avant")} placeholder={tr("Nom ou #tag à mettre en avant")} bind:value={recherche} />
  </header>

  <div class="corps">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="zone" bind:this={zone} bind:clientWidth={largeur} bind:clientHeight={hauteur} onpointerdown={prendre} onpointermove={tirer} onpointerup={lacher} onpointercancel={abandonner}>
      <svg width={largeur} height={hauteur} class:tire={trait !== null}>
        <defs>
          <marker id="fleche" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0.8L7 4L0 7.2z" /></marker>
        </defs>
        <g transform="translate({vue.x} {vue.y}) scale({vue.echelle})">
          {#each aretes as a (a.de + "\n" + a.vers)}
            <path class="lien" class:vif={survolee !== null && (a.de === survolee || a.vers === survolee)} class:pale={survolee !== null && a.de !== survolee && a.vers !== survolee} d={courbe(a.de, a.vers)} marker-end={mode === "voisines" ? "url(#fleche)" : undefined} />
          {/each}
          {#if trait}
            {@const depart = places.get(trait.de)}
            {#if depart}<path class="lien vif" d="M{depart.x} {depart.y}L{trait.x} {trait.y}" />{/if}
          {/if}
          {#each places as [chemin, p] (chemin)}
            <!-- svelte-ignore a11y_mouse_events_have_key_events -->
            <g
              class="note"
              class:centre={chemin === centre}
              class:visee={trait?.sur === chemin}
              class:pale={!repond(chemin) || !touche(chemin)}
              class:retard={enRetardPar.has(chemin)}
              data-chemin={chemin}
              transform="translate({p.x} {p.y}) scale({taille})"
              role="button"
              tabindex="0"
              aria-label={enRetardPar.has(chemin) ? tr("{0}, action en retard", nomDe(chemin)) : nomDe(chemin)}
              onpointerenter={() => (survolee = chemin)}
              onpointerleave={() => (survolee = null)}
              onkeydown={(e) => {
                if (e.key === "Enter") choisir(chemin);
              }}
            >
              <title>{chemin}</title>
              {#if mode === "voisines"}
                <rect x={-LARGEUR_PASTILLE / 2} y="-14" width={LARGEUR_PASTILLE} height="28" rx="8" />
                <text text-anchor="middle" dy="0.35em">{couper(nomDe(chemin))}</text>
                {#if enRetardPar.has(chemin)}<circle class="alerte" cx={LARGEUR_PASTILLE / 2 - 3} cy="-11" r="5" />{/if}
              {:else}
                <circle r={rayonDe(chemin)} />
                {#if chemin === survolee || noms.has(chemin)}
                  <text y={rayonDe(chemin) + 13} text-anchor="middle">{couper(nomDe(chemin))}</text>
                {/if}
              {/if}
            </g>
          {/each}
        </g>
      </svg>

      {#if charge && places.size === 0}
        <p class="rien">{tr("Aucune note n'en cite une autre pour l'instant. Écrivez [[ dans une note pour la relier à une autre.")}</p>
      {:else if mode === "voisines" && centre && places.size === 1}
        <p class="rien bas">{tr("Cette note n'est reliée à aucune autre.")}</p>
      {/if}
      {#if mode === "tout" && cachees > 0}<p class="rien bas">{tr("Les {0} notes les plus reliées sont affichées.", NOTES_MAX)}</p>{/if}

      <div class="zoom">
        <button aria-label={tr("Réduire la carte")} title={tr("Réduire la carte")} onclick={() => zoomer(1 / 1.3)}>-</button>
        <button onclick={cadrer}>{tr("Cadrer")}</button>
        <button aria-label={tr("Agrandir la carte")} title={tr("Agrandir la carte")} onclick={() => zoomer(1.3)}>+</button>
      </div>
      {#if propose}
        <div class="proposition" role="alertdialog" aria-label={tr("Relier deux notes")}>
          <span>{tr("Ajouter dans « {0} » un lien vers « {1} » ?", nomDe(propose.de), nomDe(propose.vers))}</span>
          <button onclick={() => (propose = null)}>{tr("Annuler")}</button>
          <button class="principal" onclick={() => void lier()}>{tr("Ajouter le lien")}</button>
        </div>
      {/if}
    </div>

    <div class="cote">
      {#if mode === "voisines" && centre}
        <section class="choisie">
          <h2>{nomDe(centre)}</h2>
          <p>{tr("À gauche, les notes qui la citent ; à droite, celles qu'elle cite.")}</p>
          <button class="principal" onclick={() => centre && espace && void ouvrirA(espace, centre)}>{tr("Ouvrir la note")}</button>
        </section>
      {:else}
        <p>{tr("Cliquez sur une note pour voir ses voisines. Glissez-la sur une autre pour les relier.")}</p>
      {/if}
      {@render liste(
        tr("Actions en retard"),
        retards.length,
        tr("Aucune."),
        retards.slice(0, LISTE_MAX).map((a) => ({ cle: `${a.chemin}:${a.ligne}`, texte: texteNu(a.texte), detail: nomDe(a.chemin), action: () => void ouvrirA(a.espace, a.chemin, a.ligne) })),
      )}
      {@render liste(
        tr("Liens sans note"),
        reseau.casses.length,
        tr("Tous les liens mènent quelque part."),
        reseau.casses.slice(0, LISTE_MAX).map((c, i) => ({ cle: `${c.chemin}:${c.ligne}:${i}`, texte: c.cible, detail: nomDe(c.chemin), action: () => espace && void ouvrirA(espace, c.chemin, c.ligne) })),
      )}
      {@render liste(
        tr("Notes isolées"),
        reseau.isolees.length,
        tr("Toutes les notes sont reliées."),
        reseau.isolees.slice(0, LISTE_MAX).map((c) => ({ cle: c, texte: nomDe(c), detail: "", action: () => espace && void ouvrirA(espace, c) })),
      )}
    </div>
  </div>
</section>

<style>
  .vue {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    padding: 12px 18px;
    border-bottom: 1px solid var(--bord);
  }
  h1 {
    margin: 0;
    font-size: 16px;
  }
  .choix {
    display: flex;
    gap: 2px;
  }
  .choix button {
    border-color: transparent;
    background: transparent;
  }
  .choix button[aria-pressed="true"] {
    background: var(--fond-actif);
  }
  label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
  }
  .pousse {
    flex: 1;
  }
  input[type="search"] {
    width: 260px;
  }
  .corps {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  .zone {
    position: relative;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    touch-action: none;
    cursor: grab;
    user-select: none;
    -webkit-user-select: none;
  }
  svg {
    display: block;
    position: absolute;
  }
  .lien {
    fill: none;
    stroke: var(--texte-discret);
    stroke-opacity: 0.45;
    stroke-width: 1.2;
    vector-effect: non-scaling-stroke;
  }
  .lien.vif {
    stroke: var(--accent);
    stroke-opacity: 1;
    stroke-width: 1.8;
  }
  .pale {
    opacity: 0.18;
  }
  marker path {
    fill: var(--texte-discret);
  }
  .note {
    cursor: pointer;
    outline: none;
  }
  .note rect {
    fill: var(--fond-lateral);
    stroke: var(--bord);
  }
  .note circle {
    fill: var(--texte-discret);
    stroke: var(--fond);
    stroke-width: 1.5;
  }
  .note text {
    paint-order: stroke;
    stroke: var(--fond);
    stroke-width: 3px;
    fill: var(--texte);
    font-size: 12px;
    pointer-events: none;
  }
  .note:is(:hover, :focus-visible, .visee) rect {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .note:is(:hover, :focus-visible, .visee) circle:not(.alerte) {
    stroke: var(--accent);
    stroke-width: 2.5;
  }
  .note rect + text {
    stroke: none;
  }
  .note.centre rect {
    fill: var(--accent-doux);
    stroke: var(--accent);
  }
  .note.centre:not(.retard) circle {
    fill: var(--accent);
  }
  .note.centre text {
    font-weight: 600;
  }
  .note.retard circle {
    fill: var(--erreur-texte);
  }
  .tire .note {
    cursor: crosshair;
  }
  .rien {
    position: absolute;
    inset: auto 40px;
    top: 42%;
    margin: 0;
    text-align: center;
    color: var(--texte-discret);
    pointer-events: none;
  }
  .rien.bas {
    top: auto;
    bottom: 22px;
  }
  .zoom {
    position: absolute;
    right: 12px;
    bottom: 12px;
    display: flex;
    gap: 4px;
  }
  .proposition {
    position: absolute;
    left: 50%;
    top: 16px;
    transform: translateX(-50%);
    width: max-content;
    max-width: calc(100% - 32px);
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 9px 10px 9px 14px;
    border: 1px solid var(--bord);
    border-radius: 10px;
    background: var(--fond-flottant);
    box-shadow: var(--ombre);
    cursor: default;
  }
  .cote {
    width: 250px;
    flex-shrink: 0;
    box-sizing: border-box;
    overflow-y: auto;
    padding: 14px;
    border-left: 1px solid var(--bord);
    font-size: 12.5px;
  }
  .cote p {
    margin: 0 0 8px;
    color: var(--texte-discret);
    line-height: 1.45;
  }
  .cote section {
    margin-bottom: 18px;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 12.5px;
  }
  h2 span {
    margin-left: 4px;
    color: var(--texte-discret);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  .ligne {
    width: calc(100% + 12px);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin: 0 -6px;
    padding: 4px 6px;
    border: none;
    background: transparent;
    text-align: left;
  }
  .ligne:hover {
    background: var(--fond-survol);
  }
  .ligne :is(span, small) {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--texte-discret);
    font-size: 11px;
  }
  @media (max-width: 760px) {
    .corps {
      flex-direction: column;
    }
    .cote {
      width: 100%;
      max-height: 40%;
      border-left: none;
      border-top: 1px solid var(--bord);
    }
  }
</style>
