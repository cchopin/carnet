<script lang="ts">
  import { tr } from "../langue";
  import { onMount, tick } from "svelte";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import * as api from "../api";
  import { aplatir, cleAction, compterDues, dateLisible, enRetard, filtrer, filtresVides, jour, personnes, type ActionSituee } from "../actions";
  import { dossierParent, titre } from "../chemins";
  import { classerLien } from "../editeur/liens";
  import { texteNu, type LienEnLigne } from "../enligne";
  import { couleurEspace } from "../espaces";
  import { changerEtapeAction, enregistrerTout, etat, ouvrirLienInterne, ouvrirNote, pont, signaler } from "../etat.svelte";
  import ColonnesActions from "./ColonnesActions.svelte";
  import Icone from "./Icone.svelte";
  import TexteEnLigne from "./TexteEnLigne.svelte";

  let toutes = $state<ActionSituee[]>([]);
  let charge = $state(false);
  const CLE_AFFICHAGE = "affichage-actions";
  const colonnesRetenues = localStorage.getItem(CLE_AFFICHAGE) === "colonnes";
  let enColonnes = $state(colonnesRetenues);
  // Ouverte depuis la pastille de la barre latérale, la liste montre d'abord ce qui presse. Le
  // tableau montre tout : ce qui avance s'y voit d'une colonne à l'autre.
  let filtres = $state({ ...filtresVides(), espace: etat.espaceActif, echeance: !colonnesRetenues && etat.actionsDues > 0 ? ("afaire" as const) : ("toutes" as const) });

  const aujourdhui = jour(new Date());
  // La vue suit l'espace affiché ; « Tous les espaces » reste au choix.
  $effect(() => {
    filtres.espace = etat.espaceActif;
  });
  const ouvertes = $derived(toutes.filter((a) => a.etape !== "done"));
  const visibles = $derived(filtrer(enColonnes ? toutes : ouvertes, filtres, aujourdhui));
  const ouvertesVisibles = $derived(visibles.filter((a) => a.etape !== "done").length);
  const dansLeFiltre = $derived(filtres.espace === null ? ouvertes.length : ouvertes.filter((a) => a.espace === filtres.espace).length);
  const noms = $derived(personnes(toutes));
  const nomEspace = (id: string) => etat.espaces.find((e) => e.id === id)?.nom ?? id;
  const nomNote = (chemin: string) => titre(chemin.split("/").pop() ?? chemin);

  async function charger() {
    try {
      // Les notes en cours de frappe sont écrites d'abord : le relevé lit les fichiers.
      await enregistrerTout();
      toutes = aplatir(await api.listerActions(true));
      etat.actionsDues = compterDues(toutes, aujourdhui, etat.espaceActif);
    } catch (e) {
      signaler(e);
    } finally {
      charge = true;
    }
  }

  function afficherEn(colonnes: boolean) {
    // Le filtre posé d'office pour la liste cacherait des cartes ; il se remet à la main.
    if (colonnes && !enColonnes && filtres.echeance === "afaire") filtres.echeance = "toutes";
    enColonnes = colonnes;
    localStorage.setItem(CLE_AFFICHAGE, colonnes ? "colonnes" : "liste");
  }

  async function changer(action: ActionSituee, etape: api.Etape): Promise<boolean> {
    const fait = await changerEtapeAction(action, etape);
    await charger();
    return fait;
  }

  async function ouvrir(action: ActionSituee) {
    await ouvrirNote(action.espace, action.chemin);
    await tick();
    pont.allerALigne(action.ligne);
  }

  /** Suit un lien écrit dans le texte d'une action, comme dans sa note. */
  function suivre(action: ActionSituee, lien: LienEnLigne) {
    if (lien.genre === "interne") {
      void ouvrirLienInterne(action.espace, action.chemin, lien.cible);
      return;
    }
    const cible = classerLien(lien.cible, dossierParent(action.chemin));
    if (cible.genre === "externe") openUrl(cible.url).catch(signaler);
    else if (cible.genre === "note") void ouvrirNote(action.espace, cible.chemin);
    else if (cible.genre === "fichier") api.ouvrirPiece(action.espace, cible.chemin).catch(signaler);
  }

  onMount(charger);
</script>

<section class="vue" aria-labelledby="titre-actions">
  <header>
    <h1 id="titre-actions">{tr("Actions ouvertes")}</h1>
    <span class="compte">{ouvertesVisibles === dansLeFiltre ? ouvertesVisibles : tr("{0} sur {1}", ouvertesVisibles, dansLeFiltre)}</span>
    <div class="affichage" role="group" aria-label={tr("Affichage")}>
      <button class:actif={!enColonnes} aria-pressed={!enColonnes} onclick={() => afficherEn(false)}><Icone nom="liste" taille={14} />{tr("Liste")}</button>
      <button class:actif={enColonnes} aria-pressed={enColonnes} onclick={() => afficherEn(true)}><Icone nom="colonnes" taille={14} />{tr("Colonnes")}</button>
    </div>
    <span class="pousse"></span>
    <select aria-label={tr("Espace")} bind:value={filtres.espace}>
      <option value={null}>{tr("Tous les espaces")}</option>
      {#each etat.espaces as espace (espace.id)}
        <option value={espace.id}>{espace.nom}</option>
      {/each}
    </select>
    <select aria-label={tr("Personne")} bind:value={filtres.personne}>
      <option value={null}>{tr("Tout le monde")}</option>
      {#each noms as nom (nom)}
        <option value={nom}>@{nom}</option>
      {/each}
    </select>
    <select aria-label={tr("Échéance")} bind:value={filtres.echeance}>
      <option value="toutes">{tr("Toutes les échéances")}</option>
      <option value="afaire">{tr("Aujourd'hui et en retard")}</option>
      <option value="retard">{tr("En retard")}</option>
      <option value="aujourdhui">{tr("Aujourd'hui")}</option>
      <option value="semaine">{tr("Dans les 7 jours")}</option>
      <option value="sans">{tr("Sans échéance")}</option>
    </select>
    <button title={tr("Relire les notes")} onclick={() => void charger()}>{tr("Actualiser")}</button>
  </header>

  {#if enColonnes && charge && toutes.length > 0}
    <ColonnesActions actions={visibles} {aujourdhui} {nomNote} {suivre} {changer} ouvrir={(action) => void ouvrir(action)} />
  {:else}
    <div class="liste">
      {#each visibles as action (cleAction(action))}
        <div class="action">
          <!-- Le bouton couvre la ligne ; seuls les liens du texte passent au-dessus. -->
          <button class="ouvrir" title={tr("Ouvrir la note à cette ligne")} aria-label={texteNu(action.texte)} onclick={() => void ouvrir(action)}></button>
          <span class="case" class:en-cours={action.etape === "doing"} aria-hidden="true"></span>
          <span class="texte"><TexteEnLigne texte={action.texte} suivre={(lien) => suivre(action, lien)} /></span>
          {#if action.echeance}
            <span class="echeance" class:retard={enRetard(action, aujourdhui)}>{dateLisible(action.echeance)}</span>
          {/if}
          <span class="source">
            <span class="point" style:background={couleurEspace(action.espace)}></span>
            {nomEspace(action.espace)}
            <Icone nom="chevron-droit" taille={10} />
            {nomNote(action.chemin)}
          </span>
        </div>
      {:else}
        {#if charge}
          <div class="vide">
            <Icone nom="coche" taille={28} />
            <p>{toutes.length === 0 ? tr("Aucune action ouverte.") : tr("Aucune action ne correspond à ces filtres.")}</p>
            <p class="aide">{tr("Une action s'écrit")} <code>{tr("- [ ] @personne tâche (AAAA-MM-JJ)")}</code> {tr("dans une note.")}</p>
          </div>
        {/if}
      {/each}
    </div>
  {/if}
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
    align-items: center;
    gap: 8px;
    padding: 14px 20px 12px;
    border-bottom: 1px solid var(--bord);
  }
  h1 {
    white-space: nowrap;
    margin: 0;
    font-size: 16px;
  }
  .compte {
    flex-shrink: 0;
    white-space: nowrap;
    padding: 1px 7px;
    border-radius: 9px;
    background: var(--fond-survol);
    color: var(--texte-discret);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
  }
  .pousse {
    flex: 1;
  }
  .affichage {
    display: flex;
    margin-left: 6px;
    padding: 2px;
    border-radius: 8px;
    background: var(--fond-survol);
  }
  .affichage button {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--texte-discret);
  }
  .affichage .actif {
    background: var(--fond);
    color: var(--texte);
  }
  .liste {
    flex: 1;
    overflow-y: auto;
    padding: 8px 12px 20px;
  }
  .action {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border-radius: 7px;
  }
  .action:hover {
    background: var(--fond-survol);
  }
  .ouvrir {
    position: absolute;
    inset: 0;
    padding: 0;
    border: none;
    border-radius: 7px;
    background: transparent;
  }
  .action > :not(.ouvrir) {
    position: relative;
    pointer-events: none;
  }
  .texte :global(button) {
    pointer-events: auto;
  }
  .case {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    border: 1.5px solid var(--texte-discret);
    border-radius: 4px;
  }
  .case.en-cours {
    border-color: var(--accent);
    background: linear-gradient(135deg, var(--accent) 50%, transparent 50%);
  }
  .texte {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .echeance {
    flex-shrink: 0;
    padding: 1px 7px;
    border-radius: 9px;
    background: var(--fond-survol);
    color: var(--texte-discret);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
  }
  .echeance.retard {
    background: var(--erreur-fond);
    color: var(--erreur-texte);
  }
  .source {
    flex-shrink: 0;
    max-width: 38%;
    display: flex;
    align-items: center;
    gap: 5px;
    overflow: hidden;
    white-space: nowrap;
    color: var(--texte-discret);
    font-size: 11.5px;
  }
  .point {
    width: 7px;
    height: 7px;
    border-radius: 3px;
    flex-shrink: 0;
  }
  .vide {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding-top: 14vh;
    color: var(--texte-discret);
  }
  .vide p {
    margin: 0;
  }
  .aide {
    font-size: 12px;
  }
  /* Écran de téléphone, ou fenêtre étroite : le texte entier, puis l'échéance et la note dessous. */
  @media (max-width: 700px) {
    header {
      flex-wrap: wrap;
      padding: 12px 16px;
    }
    header select {
      max-width: 100%;
    }
    .action {
      flex-wrap: wrap;
      row-gap: 4px;
      padding: 9px 6px;
    }
    .texte {
      flex-basis: calc(100% - 24px);
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .echeance {
      margin-left: 24px;
    }
    .source {
      max-width: 100%;
    }
    .texte + .source {
      margin-left: 24px;
    }
  }
  code {
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--code-fond);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
  }
</style>
