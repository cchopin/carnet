<script lang="ts">
  import { tick } from "svelte";
  import { jour } from "../actions";
  import { anneeEnCarres, notesParJour, premierJour } from "../annee";
  import * as api from "../api";
  import { nomDeBase, titre } from "../chemins";
  import { annuaire, etat, journal, ouvrirA } from "../etat.svelte";
  import { dateDe, decaler } from "../journal";
  import { locale, tr } from "../langue";

  const aujourdhui = jour(new Date());
  const debut = premierJour(aujourdhui);
  /** `null` tant que l'historique n'est pas lu : un compte partiel tromperait. */
  let activite = $state<api.JourActif[] | null>(null);
  let choisi = $state<string | null>(null);
  /** Jour qui porte le clavier : la grille ne compte que pour un arrêt de la touche Tab. */
  let vise = $state(aujourdhui);
  let grille: HTMLElement | undefined = $state();

  let zone: HTMLElement | undefined = $state();
  let largeur = $state(0);

  // Sur un écran étroit, l'année s'ouvre sur aujourd'hui. Sur un téléphone, la page est d'abord montée cachée, sans largeur.
  $effect(() => {
    if (zone && largeur > 0) zone.scrollLeft = zone.scrollWidth;
  });

  const parJour = $derived.by(() => {
    void etat.revision;
    return activite === null ? new Map<string, string[]>() : notesParJour(activite, etat.espaceActif ? annuaire(etat.espaceActif).chemins : []);
  });
  const annee = $derived(anneeEnCarres(parJour, aujourdhui));
  const duJour = $derived(choisi ? (parJour.get(choisi) ?? []) : []);
  const noteDuJournal = $derived(choisi ? `Journal/${choisi.slice(0, 4)}/${choisi}.md` : "");

  $effect(() => {
    void etat.revision;
    const espace = etat.espaceActif;
    if (!espace) return;
    let perime = false;
    // Sans historique lisible, les jours du journal suffisent.
    api.activite(espace, debut).then(
      (jours) => {
        if (!perime) activite = jours;
      },
      () => {
        if (!perime) activite = [];
      },
    );
    return () => {
      perime = true;
    };
  });

  const dateLongue = (j: string) => new Intl.DateTimeFormat(locale(), { dateStyle: "full" }).format(dateDe(j));
  const mois = (j: string) => new Intl.DateTimeFormat(locale(), { month: "short" }).format(dateDe(j)).replace(".", "");
  const compte = (n: number) => (n === 0 ? tr("aucune note") : n === 1 ? tr("1 note") : tr("{0} notes", n));

  const PAS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

  async function surTouche(e: KeyboardEvent) {
    const pas = PAS[e.key];
    if (!pas || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const suivant = decaler(vise, pas);
    if (suivant < debut || suivant > aujourdhui) return;
    vise = suivant;
    await tick();
    grille?.querySelector<HTMLElement>(`[data-jour="${suivant}"]`)?.focus();
  }
</script>

<section aria-labelledby="titre-annee">
  <h2 id="titre-annee">{tr("Votre année")}</h2>
  <div class="defile" bind:this={zone} bind:clientWidth={largeur}>
    <div class="mois" aria-hidden="true">
      {#each annee.mois as m (m.jour)}<span style:grid-column={m.colonne + 1}>{mois(m.jour)}</span>{/each}
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="grille" role="group" aria-label={tr("Notes écrites chaque jour")} bind:this={grille} onkeydown={(e) => void surTouche(e)}>
      {#each annee.semaines as semaine (semaine[0].jour)}
        <div class="semaine">
          {#each semaine as carre (carre.jour)}
            <button
              class="carre niveau-{carre.niveau}"
              class:choisi={carre.jour === choisi}
              data-jour={carre.jour}
              tabindex={carre.jour === vise ? 0 : -1}
              aria-label="{dateLongue(carre.jour)}, {compte(carre.notes)}"
              title="{dateLongue(carre.jour)}, {compte(carre.notes)}"
              aria-pressed={carre.jour === choisi}
              onclick={() => {
                vise = carre.jour;
                choisi = choisi === carre.jour ? null : carre.jour;
              }}
            ></button>
          {/each}
        </div>
      {/each}
    </div>
  </div>
  {#if choisi}
    <div class="jour">
      <strong>{dateLongue(choisi)}</strong>
      {#each duJour.slice(0, 12) as chemin (chemin)}
        <button onclick={() => etat.espaceActif && void ouvrirA(etat.espaceActif, chemin)}>
          {chemin === noteDuJournal ? tr("Journal") : titre(nomDeBase(chemin))}
        </button>
      {/each}
      {#if duJour.length > 12}<span>{tr("et {0} de plus", duJour.length - 12)}</span>{/if}
      {#if !duJour.includes(noteDuJournal)}
        <button class="discret" onclick={() => void journal(choisi)}>{tr("Écrire le journal de ce jour")}</button>
      {/if}
    </div>
  {:else}
    <p>
      {activite === null
        ? ""
        : annee.joursActifs === 0
        ? tr("Les jours où vous écrivez se colorent ici.")
        : annee.joursActifs === 1
          ? tr("1 jour d'écriture ces douze derniers mois. Choisissez un carré pour voir ses notes.")
          : tr("{0} jours d'écriture ces douze derniers mois. Choisissez un carré pour voir ses notes.", annee.joursActifs)}
    </p>
  {/if}
</section>

<style>
  section {
    min-width: 0;
  }
  h2 {
    margin: 0 0 10px;
    font-size: 13px;
  }
  .defile {
    --carre: 11px;
    --ecart: 3px;
    overflow-x: auto;
    padding: 2px 2px 4px;
  }
  .mois {
    display: grid;
    grid-template-columns: repeat(53, var(--carre));
    column-gap: var(--ecart);
    height: 16px;
    color: var(--texte-discret);
    font-size: 10.5px;
  }
  .mois span {
    grid-row: 1;
    white-space: nowrap;
  }
  .grille {
    display: flex;
    gap: var(--ecart);
  }
  .semaine {
    display: flex;
    flex-direction: column;
    gap: var(--ecart);
  }
  .carre {
    width: var(--carre);
    height: var(--carre);
    flex-shrink: 0;
    padding: 0;
    border: none;
    border-radius: 2.5px;
    background: var(--teinte);
  }
  .carre:hover {
    background: var(--teinte);
    outline: 1px solid var(--texte-discret);
  }
  .carre.choisi {
    outline: 2px solid var(--texte);
  }
  .niveau-0 {
    --teinte: var(--fond-survol);
  }
  .niveau-1 {
    --teinte: color-mix(in srgb, var(--accent) 35%, var(--fond));
  }
  .niveau-2 {
    --teinte: color-mix(in srgb, var(--accent) 56%, var(--fond));
  }
  .niveau-3 {
    --teinte: color-mix(in srgb, var(--accent) 78%, var(--fond));
  }
  .niveau-4 {
    --teinte: var(--accent);
  }
  .jour,
  p {
    min-height: 26px;
    margin: 8px 0 0;
    color: var(--texte-discret);
    font-size: 12px;
  }
  .jour {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .jour strong {
    margin-right: 4px;
    color: var(--texte);
    font-weight: 600;
  }
  .jour button {
    padding: 2px 8px;
    color: var(--texte);
  }
  .jour .discret {
    border-color: transparent;
    background: transparent;
    color: var(--accent);
  }
</style>
