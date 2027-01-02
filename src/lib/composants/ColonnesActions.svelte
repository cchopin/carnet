<script lang="ts">
  import type { Etape } from "../api";
  import { cleAction, dateLisible, enRetard, ETAPES, repartir, type ActionSituee } from "../actions";
  import { texteNu, type LienEnLigne } from "../enligne";
  import { couleurEspace } from "../espaces";
  import { ouvrirMenu } from "../etat.svelte";
  import { tr } from "../langue";
  import { mobile } from "../plateforme";
  import Icone from "./Icone.svelte";
  import TexteEnLigne from "./TexteEnLigne.svelte";

  interface Props {
    actions: ActionSituee[];
    aujourdhui: string;
    nomNote: (chemin: string) => string;
    ouvrir: (action: ActionSituee) => void;
    suivre: (action: ActionSituee, lien: LienEnLigne) => void;
    /** Passe l'action à une autre étape ; vrai si sa note a pu être écrite. */
    changer: (action: ActionSituee, etape: Etape) => Promise<boolean>;
  }
  const { actions, aujourdhui, nomNote, ouvrir, suivre, changer }: Props = $props();

  /** Les actions faites s'accumulent au fil des mois : seules les dernières sont montrées. */
  const FAITES_MAX = 50;

  // Une action tout juste terminée reste en tête de sa colonne, même sans échéance.
  let recentes = $state.raw<ReadonlySet<string>>(new Set());
  let tenue = $state<ActionSituee | null>(null);
  let visee = $state<Etape | null>(null);
  const colonnes = $derived(repartir(actions, recentes));
  const titres: Record<Etape, string> = { todo: tr("À faire"), doing: tr("En cours"), done: tr("Fait") };
  const montrees = (etape: Etape) => (etape === "done" ? colonnes.done.slice(0, FAITES_MAX) : colonnes[etape]);

  async function deplacer(action: ActionSituee, etape: Etape) {
    if (action.etape === etape || !(await changer(action, etape))) return;
    if (etape === "done") recentes = new Set([...recentes, cleAction(action)]);
  }

  function menu(x: number, y: number, action: ActionSituee) {
    ouvrirMenu(x, y, [
      ...ETAPES.map((etape) => ({
        libelle: titres[etape],
        coche: action.etape === etape,
        action: () => void deplacer(action, etape),
      })),
      { libelle: tr("Ouvrir la note"), separateur: true, action: () => ouvrir(action) },
    ]);
  }

  function menuDuBouton(e: MouseEvent, action: ActionSituee) {
    // Ce même clic, arrivé à la fenêtre, refermerait le menu à peine ouvert.
    e.stopPropagation();
    const { left, bottom } = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu(left, bottom + 4, action);
  }

  function lacher(e: DragEvent, etape: Etape) {
    e.preventDefault();
    if (tenue) void deplacer(tenue, etape);
    tenue = visee = null;
  }
</script>

<div class="colonnes">
  {#each ETAPES as etape (etape)}
    <section
      class="colonne"
      class:visee={visee === etape && tenue?.etape !== etape}
      aria-label={titres[etape]}
      ondragover={(e) => {
        if (!tenue) return;
        e.preventDefault();
        visee = etape;
      }}
      ondragleave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) visee = null;
      }}
      ondrop={(e) => lacher(e, etape)}
    >
      <h2><span class="marque {etape}"></span>{titres[etape]} <span class="nombre">{colonnes[etape].length}</span></h2>
      <div class="cartes">
        {#each montrees(etape) as action (cleAction(action))}
          <div
            class="carte"
            class:tenue={tenue !== null && cleAction(tenue) === cleAction(action)}
            class:faite={etape === "done"}
            role="group"
            aria-label={texteNu(action.texte)}
            draggable={!mobile}
            ondragstart={(e) => {
              tenue = action;
              e.dataTransfer?.setData("text/plain", texteNu(action.texte));
              if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
            }}
            ondragend={() => (tenue = visee = null)}
            oncontextmenu={(e) => {
              e.preventDefault();
              menu(e.clientX, e.clientY, action);
            }}
          >
            <button class="ouvrir" title={tr("Ouvrir la note à cette ligne")} aria-label={texteNu(action.texte)} onclick={() => ouvrir(action)}></button>
            <span class="texte"><TexteEnLigne texte={action.texte} suivre={(lien) => suivre(action, lien)} /></span>
            <span class="pied">
              <span class="point" style:background={couleurEspace(action.espace)}></span>
              <span class="note">{nomNote(action.chemin)}</span>
              {#if action.echeance}
                <span class="echeance" class:retard={enRetard(action, aujourdhui)}>{dateLisible(action.echeance)}</span>
              {/if}
            </span>
            <button class="plus" title={tr("Changer de colonne")} aria-label={tr("Changer de colonne")} onclick={(e) => menuDuBouton(e, action)}>
              <Icone nom="points" taille={14} />
            </button>
          </div>
        {:else}
          <p class="vide">{etape === "done" ? tr("Rien de terminé ici.") : tr("Rien ici.")}</p>
        {/each}
        {#if etape === "done" && colonnes.done.length > FAITES_MAX}
          <p class="vide">{tr("Et {0} autres, plus anciennes.", colonnes.done.length - FAITES_MAX)}</p>
        {/if}
      </div>
    </section>
  {/each}
</div>

<style>
  .colonnes {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    padding: 12px 16px 16px;
  }
  .colonne {
    min-height: 0;
    display: flex;
    flex-direction: column;
    border: 1px solid transparent;
    border-radius: 10px;
    background: var(--fond-lateral);
  }
  .colonne.visee {
    border-color: var(--accent);
    background: var(--accent-doux);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0;
    padding: 11px 12px 7px;
    font-size: 12.5px;
  }
  .marque {
    width: 9px;
    height: 9px;
    border: 1.5px solid var(--accent);
    border-radius: 50%;
  }
  .marque.doing {
    background: linear-gradient(90deg, var(--accent) 50%, transparent 50%);
  }
  .marque.done {
    background: var(--accent);
  }
  .nombre {
    color: var(--texte-discret);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  .cartes {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 3px 8px 12px;
  }
  .carte {
    position: relative;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 9px 11px;
    border: 1px solid var(--bord);
    border-radius: 8px;
    background: var(--fond);
  }
  .carte:hover {
    border-color: var(--accent);
  }
  .carte.tenue {
    opacity: 0.45;
  }
  .carte > :not(button) {
    position: relative;
    pointer-events: none;
  }
  .texte :global(button) {
    pointer-events: auto;
  }
  .ouvrir {
    position: absolute;
    inset: 0;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
  }
  .texte {
    padding-right: 20px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .faite .texte {
    color: var(--texte-discret);
    text-decoration: line-through;
  }
  .plus {
    position: absolute;
    top: 5px;
    right: 5px;
    padding: 4px;
    border: none;
    background: transparent;
    color: var(--texte-discret);
  }
  .plus:hover {
    background: var(--fond-survol);
  }
  .pied {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--texte-discret);
    font-size: 11.5px;
  }
  .point {
    width: 7px;
    height: 7px;
    flex-shrink: 0;
    border-radius: 3px;
  }
  .note {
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
    font-variant-numeric: tabular-nums;
  }
  .echeance.retard {
    background: var(--erreur-fond);
    color: var(--erreur-texte);
  }
  .vide {
    margin: 10px 4px;
    color: var(--texte-discret);
    font-size: 12px;
  }
  /* Écran de téléphone : une colonne à la fois, les autres se glissent du doigt. */
  @media (max-width: 700px) {
    .colonnes {
      grid-template-columns: repeat(3, 86%);
      overflow-x: auto;
      scroll-snap-type: x proximity;
      scroll-padding: 12px;
      padding: 12px;
    }
    .colonne {
      scroll-snap-align: start;
    }
    .plus {
      padding: 9px;
      top: 0;
      right: 0;
    }
    .texte {
      padding-right: 26px;
    }
  }
</style>
