<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { aplatir, enRetard, jour, type ActionSituee } from "../actions";
  import * as api from "../api";
  import { construireReseau, degres, JOURNAL, placerVoisines, type Reseau } from "../carte";
  import { nomsVisibles, NOTES_MAX, placerTout, placesDuNom, rayon, type PlaceNom } from "../carte-entiere";
  import { nomDeBase, titre } from "../chemins";
  import { cle } from "../editeur/liens-internes";
  import { texteNu } from "../enligne";
  import { annuaire, etat, informer, lierNotes, ongletActif, ouvrirA, signaler, viser } from "../etat.svelte";
  import { tr } from "../langue";
  import { mobile } from "../plateforme";

  const LISTE_MAX = 30;
  const LARGEUR_PASTILLE = 220;
  /** En dessous, trois colonnes ne tiennent pas : les voisines s'empilent. */
  const ZONE_ETROITE = 560;

  const espace = $derived(etat.espaceActif);
  const ouverte = ongletActif();
  let notes = $state.raw<api.NoteReliee[]>([]);
  let charge = $state(false);
  let retards = $state.raw<ActionSituee[]>([]);
  let centre = $state<string | null>(ouverte && ouverte.espace === etat.espaceActif ? ouverte.chemin : null);
  /** La carte s'ouvre sur tout l'espace, la note ouverte en évidence. */
  let mode = $state<"voisines" | "tout">("tout");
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
  let largeur = $state(0);
  let hauteur = $state(0);
  const empile = $derived(largeur > 0 && largeur < ZONE_ETROITE);
  /** Arrondi : la carte ne se replace pas à chaque pixel quand la fenêtre change de taille. */
  const rapport = $derived(hauteur > 0 ? Math.max(0.5, Math.min(2.5, Math.round((largeur / hauteur) * 4) / 4)) : 1.5);
  /** Le journal est laissé de côté, sauf demande. Une note du journal dont on regarde les voisines garde ses liens. */
  const gardee = $derived(mode === "voisines" ? centre : null);
  const affiche = $derived<Reseau>(avecJournal ? reseau : { ...reseau, aretes: reseau.aretes.filter((a) => (a.de === gardee || !JOURNAL.test(a.de)) && (a.vers === gardee || !JOURNAL.test(a.vers))) });
  const places = $derived(mode === "voisines" && centre ? placerVoisines(affiche, centre, profondeur, empile) : placerTout(affiche, rapport));
  const aretes = $derived(affiche.aretes.filter((a) => places.has(a.de) && places.has(a.vers)));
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
  const rayonDe = (chemin: string) => rayon(poids.get(chemin) ?? 0, vue.echelle);

  // --- Cadrage ---

  let zone: HTMLElement;
  let vue = $state({ x: 0, y: 0, echelle: 1 });
  /** Place gardée pour les noms, de chaque côté de la carte entière. */
  const margeCotes = $derived(empile ? 45 : 100);

  const noms = $derived.by(() => {
    if (mode === "voisines") return new Map<string, PlaceNom>();
    const cherchees = recherche.trim() === "" ? [] : [...places.keys()].filter(repond);
    return nomsVisibles(places, poids, vue.echelle, (c) => couper(nomDe(c)), new Set([...(centre ? [centre] : []), ...cherchees]), margeCotes - 6, enRetardPar);
  });
  /** Les notes de la carte entière gardent leur taille à l'écran quand on s'éloigne. */
  const taille = $derived(mode === "tout" ? 1 / vue.echelle : 1);

  function cadrer() {
    if (places.size === 0 || largeur === 0) return;
    // Marges en pixels d'écran : la place des pastilles, ou celle des noms sous les notes et des boutons en bas.
    const [cotes, haut, bas] = mode === "voisines" ? [empile ? 60 : 52, 24, 24] : [margeCotes, 24, 70];
    const demi = mode === "voisines" ? LARGEUR_PASTILLE / 2 : 0;
    const xs = [...places.values()].map((p) => p.x);
    const ys = [...places.values()].map((p) => p.y);
    const [x1, x2, y1, y2] = [Math.min(...xs) - demi, Math.max(...xs) + demi, Math.min(...ys) - 16, Math.max(...ys) + 16];
    const tient = Math.min((largeur - 2 * cotes) / Math.max(x2 - x1, 1), (hauteur - haut - bas) / Math.max(y2 - y1, 1));
    // Une pastille illisible ne sert à rien : mieux vaut une carte qui dépasse, centrée sur sa note.
    const echelle = Math.max(mode === "voisines" ? 0.6 : 0.12, Math.min(1.15, tient));
    const [cx, cy] = tient < echelle ? [0, 0] : [(x1 + x2) / 2, (y1 + y2) / 2];
    vue = { echelle, x: largeur / 2 - cx * echelle, y: (hauteur + (tient < echelle ? 0 : haut - bas)) / 2 - cy * echelle };
  }
  $effect(() => {
    void places;
    void largeur;
    void hauteur;
    untrack(cadrer);
  });

  function zoomer(facteur: number, x = largeur / 2, y = hauteur / 2) {
    const echelle = Math.max(0.12, Math.min(3, vue.echelle * facteur));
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
    if (trait?.sur) proposer(trait.de, trait.sur);
    abandonner();
  }

  function proposer(de: string, vers: string) {
    if (reseau.aretes.some((a) => a.de === de && a.vers === vers)) informer(tr("« {0} » cite déjà « {1} ».", nomDe(de), nomDe(vers)));
    else propose = { de, vers };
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
      const creux = bord + (Math.sign(a.x) || 1) * Math.min(80, 20 + Math.abs(b.y - a.y) * 0.2);
      return `M${bord} ${a.y}C${creux} ${a.y} ${creux} ${b.y} ${bord + (Math.sign(a.x) || 1) * 5} ${b.y}`;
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
    <h1 id="titre-carte" class:masque={mobile}>{tr("Carte des notes")}</h1>
    <div class="choix" role="group" aria-label={tr("Notes affichées")}>
      <button aria-pressed={mode === "tout"} onclick={() => (mode = "tout")}>{tr("Tout l'espace")}</button>
      <button aria-pressed={mode === "voisines"} disabled={!centre} onclick={() => (mode = "voisines")}>{tr("Autour d'une note")}</button>
    </div>
    {#if mode === "voisines"}
      <label><input type="checkbox" checked={profondeur === 2} onchange={(e) => (profondeur = e.currentTarget.checked ? 2 : 1)} /> {tr("Un cran plus loin")}</label>
    {/if}
    <label><input type="checkbox" bind:checked={avecJournal} /> {tr("Avec le journal")}</label>
    <span class="pousse"></span>
    <input type="text" aria-label={tr("Mettre en avant")} placeholder={tr("Nom ou #tag à mettre en avant")} bind:value={recherche} />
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
                <ellipse rx="14" ry="14" />
              {/if}
            </g>
          {/each}
          <!-- Les noms par-dessus toutes les notes : aucun point ne les cache. -->
          {#if mode === "tout"}
            {#each places as [chemin, p] (chemin)}
              {@const nom = noms.get(chemin) ?? (chemin === survolee ? placesDuNom(rayonDe(chemin))[0] : undefined)}
              {#if nom}
                <text class="nom" class:gras={chemin === centre} class:pale={!repond(chemin) || !touche(chemin)} transform="translate({p.x} {p.y}) scale({taille})" x={nom.x} y={nom.y} text-anchor={nom.ancre} aria-hidden="true">{couper(nomDe(chemin))}</text>
              {/if}
            {/each}
          {/if}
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
          <p>
            {empile
              ? tr("Au-dessus, les notes qui la citent ; en dessous, celles qu'elle cite.")
              : tr("À gauche, les notes qui la citent ; à droite, celles qu'elle cite.")}
          </p>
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
  /* Sur un téléphone, la barre du haut porte déjà ce titre : il ne reste que pour la lecture à voix haute. */
  .masque {
    position: absolute;
    clip-path: inset(50%);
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
  input[type="text"] {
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
  /* Un doigt trouve la note même quand son point est petit. */
  .note ellipse {
    fill: transparent;
  }
  :is(.note text, .nom) {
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
  :is(.note.centre text, .gras) {
    font-weight: 600;
  }
  /* Un vrai rouge dans les deux apparences : la couleur du texte d'erreur est pâle en sombre. */
  .note.retard circle {
    fill: color-mix(in srgb, var(--erreur-texte) 30%, #e5352b);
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
      max-height: 34%;
      border-left: none;
      border-top: 1px solid var(--bord);
    }
    input[type="text"] {
      flex: 1;
      width: 0;
      min-width: 150px;
    }
    .pousse {
      display: none;
    }
  }
</style>
