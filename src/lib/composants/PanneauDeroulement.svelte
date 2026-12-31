<script lang="ts">
  import { corpsEtape, marquerEtape, terminer, type EtatEtape } from "../deroulement";
  import { blocsDeCode } from "../blocs";
  import { copier } from "../editeur/outils-code";
  import { etat, informer, ongletActif, pont, signaler } from "../etat.svelte";
  import { tr } from "../langue";
  import { afficher } from "../rendu";
  import { finEntete } from "../trous";
  import Icone from "./Icone.svelte";

  const onglet = $derived(ongletActif());
  const suivi = $derived(etat.deroulement);
  const etape = $derived(suivi && suivi.courante >= 0 ? suivi.etapes[suivi.courante] : null);
  const reglees = $derived(suivi ? suivi.etapes.filter((e) => e.etat !== "afaire").length : 0);
  /** Ce qui est affiché : l'étape en cours, avec l'en-tête qui porte ses valeurs. */
  const contenu = $derived.by(() => {
    if (!onglet || !etape) return "";
    const texte = pont.texte(onglet.id) ?? onglet.contenu;
    return texte.slice(0, finEntete(texte)) + corpsEtape(texte, etape);
  });
  const blocs = $derived(blocsDeCode(contenu));

  let remarque = $state("");
  let saisie = $state(false);
  let copie = $state(-1);

  function marquer(genre: EtatEtape) {
    const texte = onglet && pont.texte(onglet.id);
    if (!texte || !etape) return;
    pont.modifier(marquerEtape(texte, etape, genre, new Date(), remarque));
    remarque = "";
    saisie = false;
  }

  function finir() {
    const texte = onglet && pont.texte(onglet.id);
    if (texte) pont.modifier(terminer(texte, new Date()));
  }

  async function copierBloc(rang: number) {
    const { texte, manquants } = blocs[rang];
    await copier(texte);
    if (manquants.length > 0) informer(tr("Copié, mais il reste à remplir : {0}", manquants.join(", ")));
    copie = rang;
    setTimeout(() => (copie = -1), 1500);
  }

  function montrer(zone: HTMLElement, markdown: string) {
    let demande = 0;
    const rendre = async (texte: string) => {
      if (!onglet) return;
      const actuelle = ++demande;
      const provisoire = document.createElement("div");
      await afficher(provisoire, texte, onglet.espace, onglet.chemin).catch(signaler);
      if (actuelle === demande) zone.replaceChildren(...provisoire.childNodes);
    };
    void rendre(markdown);
    return { update: (texte: string) => void rendre(texte), destroy: () => void demande++ };
  }

  function preparer(champ: HTMLInputElement) {
    champ.focus();
  }
</script>

{#if suivi && !suivi.fin && suivi.etapes.length > 0}
  <section aria-label={tr("Déroulement de la procédure")}>
    <div class="avancement">
      <progress max={suivi.etapes.length} value={reglees} aria-label={tr("Avancement")}></progress>
      <span>
        {etape ? tr("Étape {0} sur {1}", suivi.courante + 1, suivi.etapes.length) : tr("Toutes les étapes sont réglées")}
      </span>
      {#if etape?.section}<span class="section">{etape.section}</span>{/if}
      <span class="pousse"></span>
      {#if etape}
        <button class="discret" onclick={() => pont.allerALigne(etape.ligne + 1)}>{tr("Voir dans la note")}</button>
        <button class="discret" title={tr("Écrit l'heure de fin et le bilan, même s'il reste des étapes")} onclick={finir}>{tr("Arrêter ici")}</button>
      {:else}
        <button class="principal" onclick={finir}>{tr("Terminer et écrire le bilan")}</button>
      {/if}
    </div>
    {#if etape}
      <!-- Un lien de l'étape ne doit pas quitter la page de Carnet. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="rendu-note" use:montrer={contenu} onclick={(e) => e.preventDefault()}></div>
      <div class="gestes">
        <button class="principal" onclick={() => marquer("faite")}>{tr("Fait")}</button>
        <button onclick={() => marquer("passee")}>{tr("Passer")}</button>
        {#each blocs as _, rang (rang)}
          <button onclick={() => void copierBloc(rang)}>
            <Icone nom={copie === rang ? "coche" : "copier"} taille={13} />
            {blocs.length > 1 ? tr("Copier le code {0}", rang + 1) : tr("Copier le code")}
          </button>
        {/each}
        {#if saisie}
          <input
            type="text"
            aria-label={tr("Remarque")}
            placeholder={tr("Remarque, écrite dans la note avec l'étape")}
            bind:value={remarque}
            use:preparer
            onkeydown={(e) => {
              if (e.key === "Enter" && !e.isComposing) marquer("faite");
              if (e.key === "Escape") saisie = false;
            }}
          />
        {:else}
          <button class="discret" onclick={() => (saisie = true)}>{tr("Ajouter une remarque")}</button>
        {/if}
      </div>
    {/if}
  </section>
{/if}

<style>
  section {
    flex-shrink: 0;
    max-height: 45%;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 18px 12px;
    border-bottom: 1px solid var(--bord);
    background: var(--fond-lateral);
  }
  .avancement,
  .gestes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    flex-shrink: 0;
  }
  .avancement {
    color: var(--texte-discret);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  progress {
    width: 120px;
    height: 6px;
    appearance: none;
    border: none;
    border-radius: 3px;
    overflow: hidden;
    background: var(--fond-actif);
  }
  progress::-webkit-progress-bar {
    background: var(--fond-actif);
  }
  progress::-webkit-progress-value {
    background: var(--accent);
  }
  .section::before {
    content: "·";
    margin-right: 10px;
  }
  .pousse {
    flex: 1;
  }
  .rendu-note {
    min-height: 0;
    overflow-y: auto;
    font-size: 14px;
    user-select: text;
    -webkit-user-select: text;
  }
  .gestes button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .discret {
    border-color: transparent;
    background: transparent;
    color: var(--texte-discret);
    font-size: 12px;
  }
  .discret:hover {
    color: var(--texte);
  }
  input {
    flex: 1;
    min-width: 180px;
  }
</style>
