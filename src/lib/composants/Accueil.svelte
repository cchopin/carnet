<script lang="ts">
  import { aplatir, dateLisible, enRetard, filtrer, filtresVides, jour, type ActionSituee } from "../actions";
  import * as api from "../api";
  import { dossierParent, nomDeBase, titre } from "../chemins";
  import { suivre } from "../deroulement";
  import { texteNu } from "../enligne";
  import { annuaire, commande, etat, journal, nouvelleNote, ouvrirA } from "../etat.svelte";
  import { joursDuJournal } from "../journal";
  import { locale, tr } from "../langue";
  import AnneeCarres from "./AnneeCarres.svelte";
  import Icone from "./Icone.svelte";

  const MAX = 6;
  const maintenant = new Date();
  const aujourdhui = jour(maintenant);
  const date = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(maintenant);

  interface EnCours {
    chemin: string;
    reglees: number;
    total: number;
  }

  let actions = $state<ActionSituee[]>([]);
  let enCours = $state<EnCours[]>([]);

  const espace = $derived(etat.espaceActif);
  const nom = $derived(etat.espaces.find((e) => e.id === espace)?.nom ?? "");
  const chemins = $derived.by(() => {
    void etat.revision;
    return espace ? annuaire(espace).chemins : [];
  });
  const journalEcrit = $derived(joursDuJournal(chemins).has(aujourdhui));
  const recentes = $derived(etat.recents.filter((r) => r.espace === espace && chemins.includes(r.chemin)).slice(0, MAX));

  async function lireDeroulement(espace: string, chemin: string): Promise<EnCours | null> {
    const suivi = await api.lireNote(espace, chemin).then(suivre, () => null);
    if (!suivi) return null;
    return { chemin, reglees: suivi.etapes.filter((e) => e.etat !== "afaire").length, total: suivi.etapes.length };
  }

  // Relu quand l'espace change et quand l'index bouge.
  $effect(() => {
    void etat.revision;
    const voulu = espace;
    if (!voulu) return;
    let perime = false;
    const charger = async () => {
      const [toutes, deroulements] = await Promise.all([
        api.listerActions().catch(() => []),
        api.listerDeroulements(voulu).then((liste) => Promise.all(liste.slice(-MAX).map((c) => lireDeroulement(voulu, c))), () => []),
      ]);
      if (perime) return;
      actions = filtrer(aplatir(toutes), { ...filtresVides(), espace: voulu, echeance: "afaire" }, aujourdhui);
      enCours = deroulements.flatMap((d) => (d ? [d] : []));
    };
    void charger();
    return () => {
      perime = true;
    };
  });
</script>

{#snippet note(chemin: string)}
  <button class="ligne" onclick={() => espace && void ouvrirA(espace, chemin)}>
    <Icone nom="note" taille={14} />
    <span class="texte">{titre(nomDeBase(chemin))}</span>
    <span class="detail">{dossierParent(chemin)}</span>
  </button>
{/snippet}

<div class="accueil-espace">
  <div class="page">
    <header>
      <div>
        <h1>{date.charAt(0).toUpperCase() + date.slice(1)}</h1>
        <p>{nom}</p>
      </div>
      <button class="principal" onclick={() => void journal()}>
        {journalEcrit ? tr("Reprendre le journal du jour") : tr("Commencer le journal du jour")}
      </button>
      <button onclick={() => void nouvelleNote("")}>{tr("Nouvelle note")}</button>
    </header>

    {#if enCours.length > 0}
      <section>
        <h2>{tr("Procédures en cours")}</h2>
        {#each enCours as d (d.chemin)}
          <button class="ligne" onclick={() => espace && void ouvrirA(espace, d.chemin)}>
            <Icone nom="lire" taille={13} />
            <span class="texte">{titre(nomDeBase(d.chemin))}</span>
            <span class="detail">{tr("{0} étapes sur {1}", d.reglees, d.total)}</span>
          </button>
        {/each}
      </section>
    {/if}

    <section>
      <h2>{tr("À faire aujourd'hui ou en retard")}</h2>
      {#each actions.slice(0, MAX) as action (action.chemin + ":" + action.ligne)}
        <button class="ligne" onclick={() => void ouvrirA(action.espace, action.chemin, action.ligne)}>
          <span class="case" aria-hidden="true"></span>
          <span class="texte">{texteNu(action.texte)}</span>
          <span class="detail" class:retard={enRetard(action, aujourdhui)}>
            {enRetard(action, aujourdhui) ? tr("en retard, {0}", dateLisible(action.echeance!)) : tr("aujourd'hui")}
          </span>
        </button>
      {:else}
        <p class="rien">{tr("Rien ne presse.")}</p>
      {/each}
      <button class="suite" onclick={() => commande("actions-ouvertes")}>
        {actions.length > MAX ? tr("Voir les {0} actions", actions.length) : tr("Toutes les actions ouvertes")}
      </button>
    </section>

    <div class="colonnes">
      <section>
        <h2>{tr("Notes récentes")}</h2>
        {#each recentes as r (r.chemin)}{@render note(r.chemin)}{:else}<p class="rien">{tr("Les notes que vous ouvrez se retrouvent ici.")}</p>{/each}
      </section>
      {#if etat.favoris.length > 0}
        <section>
          <h2>{tr("Favoris")}</h2>
          {#each etat.favoris.slice(0, MAX) as chemin (chemin)}{@render note(chemin)}{/each}
        </section>
      {/if}
    </div>

    <AnneeCarres />
  </div>
</div>

<style>
  .accueil-espace {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  .page {
    box-sizing: border-box;
    max-width: 820px;
    margin: 0 auto;
    padding: 34px 32px 60px;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  header div {
    flex: 1;
    min-width: 200px;
  }
  h1 {
    margin: 0;
    font-size: 22px;
  }
  p {
    margin: 2px 0 0;
    color: var(--texte-discret);
  }
  section {
    min-width: 0;
  }
  h2 {
    margin: 0 0 6px;
    font-size: 13px;
  }
  .colonnes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 28px 32px;
  }
  .ligne {
    width: calc(100% + 16px);
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 0 -8px;
    padding: 6px 8px;
    border: none;
    background: transparent;
    text-align: left;
  }
  .ligne:hover {
    background: var(--fond-survol);
  }
  .ligne :global(svg) {
    color: var(--texte-discret);
  }
  .texte {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .detail {
    flex-shrink: 0;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--texte-discret);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .detail.retard {
    color: var(--erreur-texte);
  }
  .case {
    width: 13px;
    height: 13px;
    flex-shrink: 0;
    box-sizing: border-box;
    border: 1.5px solid var(--texte-discret);
    border-radius: 4px;
  }
  .rien {
    padding: 4px 0;
    font-size: 12.5px;
  }
  .suite {
    margin: 2px -8px 0;
    padding: 4px 8px;
    border: none;
    background: transparent;
    color: var(--accent);
    font-size: 12.5px;
  }
  @media (max-width: 700px) {
    .page {
      padding: 20px 16px 40px;
    }
  }
</style>
