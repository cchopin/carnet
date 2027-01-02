<script lang="ts">
  import { jour } from "../actions";
  import { dossiers } from "../chemins";
  import { annuaire, etat, importerNotes, signaler } from "../etat.svelte";
  import { tr } from "../langue";
  import { lireScan, TAILLE_MAX, type Scan } from "../nmap";
  import { compter, interessantes, nommer, notesDuScan } from "../notes-nmap";

  /** Au-delà, le scan couvre trop de choses pour des notes qu'on lit une par une. */
  const NOTES_MAX = 2000;

  let champ: HTMLInputElement;
  let texte = $state("");
  let nomFichier = $state<string | null>(null);
  let dossier = $state(etat.dossierCourant);
  let enCours = $state(false);

  const lecture = $derived.by((): { scan: Scan } | { erreur: string } | null => {
    if (texte.trim() === "") return null;
    try {
      return { scan: lireScan(texte) };
    } catch (e) {
      return { erreur: e instanceof Error ? e.message : String(e) };
    }
  });
  const scan = $derived(lecture && "scan" in lecture ? lecture.scan : null);
  const machines = $derived(scan ? interessantes(scan) : []);
  const nombre = $derived(compter(machines));
  const tropDeNotes = $derived(nombre > NOTES_MAX);
  const noms = $derived(tropDeNotes ? [] : nommer(machines));
  const pris = $derived(new Set(etat.espaceActif && etat.revision >= 0 ? annuaire(etat.espaceActif).chemins.map((c) => c.toLowerCase()) : []));
  const resultat = $derived(scan && machines.length > 0 && !tropDeNotes ? notesDuScan(scan, dossier, jour(new Date()), pris) : null);

  function fermer() {
    if (!enCours) etat.dialogueNmap = false;
  }

  async function lire(fichier: File | undefined) {
    if (!fichier) return;
    try {
      if (fichier.size > TAILLE_MAX) throw new Error(tr("ce résultat est trop volumineux (30 Mo au plus)"));
      texte = await fichier.text();
      nomFichier = fichier.name;
    } catch (e) {
      signaler(e);
    }
  }

  async function valider(e: SubmitEvent) {
    e.preventDefault();
    if (!resultat || tropDeNotes || enCours) return;
    enCours = true;
    const fait = await importerNotes(resultat);
    enCours = false;
    if (fait) fermer();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape") fermer();
  }}
/>

<div class="voile" role="presentation">
  <form
    aria-labelledby="titre-dialogue-nmap"
    onsubmit={valider}
    ondragover={(e) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    }}
    ondrop={(e) => {
      e.preventDefault();
      void lire(e.dataTransfer?.files[0]);
    }}
  >
    <h2 id="titre-dialogue-nmap">{tr("Importer un scan nmap")}</h2>
    <p>{tr("Carnet crée une note par machine et une par port ouvert, avec des vérifications à faire, et les relie. Il ne lance jamais nmap.")}</p>
    <div class="source">
      <button type="button" onclick={() => champ.click()}>{tr("Choisir un fichier")}</button>
      <input bind:this={champ} type="file" accept=".xml,.nmap,.txt,text/xml,text/plain" hidden onchange={() => void lire(champ.files?.[0])} />
      <span>{nomFichier ?? tr("ou collez le résultat ci-dessous")}</span>
    </div>
    {#if nomFichier === null}
      <!-- svelte-ignore a11y_autofocus -->
      <textarea bind:value={texte} rows="6" autofocus spellcheck="false" autocomplete="off" aria-label={tr("Résultat de nmap")} placeholder={"PORT     STATE SERVICE  VERSION\n22/tcp   open  ssh      OpenSSH 8.2p1"}></textarea>
    {/if}
    {#if lecture && "erreur" in lecture}
      <p class="erreur" role="alert">{lecture.erreur}</p>
    {:else if scan && machines.length === 0}
      <p class="erreur" role="alert">{tr("Aucun port ouvert dans ce scan : il n'y a pas de note à créer.")}</p>
    {:else if scan}
      <ul class="machines">
        {#each machines as machine, i (i)}
          <li><strong>{noms[i]}</strong> <span>{machine.ports.map((p) => p.numero).join(", ")}</span></li>
        {/each}
      </ul>
    {/if}
    <label>
      {tr("Ranger dans")}
      <select bind:value={dossier}>
        <option value="">{tr("Racine de l'espace")}</option>
        {#each dossiers(etat.arbre) as chemin (chemin)}<option value={chemin}>{chemin}</option>{/each}
      </select>
    </label>
    {#if tropDeNotes}
      <p class="erreur" role="alert">{tr("Ce scan donnerait {0} notes. Découpez-le : {1} au plus par import.", nombre, NOTES_MAX)}</p>
    {:else}
      <p>{tr("Les notes vont dans les dossiers Scans, Machines et Ports. Celles qui existent déjà gardent leur texte : seul le lien vers ce scan est ajouté à la note de la machine.")}</p>
    {/if}
    <div class="boutons">
      <button type="button" onclick={fermer} disabled={enCours}>{tr("Annuler")}</button>
      <button type="submit" class="principal" disabled={!resultat || tropDeNotes || enCours}>
        {resultat ? tr("Créer {0} notes", resultat.notes.length) : tr("Créer les notes")}
      </button>
    </div>
  </form>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 12vh;
    background: rgba(0, 0, 0, 0.3);
  }
  form {
    width: 520px;
    max-height: 80vh;
    overflow-y: auto;
    padding: 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    background: var(--fond);
    border: 1px solid var(--bord);
    border-radius: 10px;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  p {
    margin: 0;
    color: var(--texte-discret);
    font-size: 12px;
    line-height: 1.5;
  }
  .source {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--texte-discret);
    overflow-wrap: anywhere;
  }
  .source button {
    flex-shrink: 0;
  }
  textarea {
    resize: vertical;
    padding: 7px 9px;
    border: 1px solid var(--bord);
    border-radius: 7px;
    background: var(--fond);
    color: var(--texte);
    font-family: var(--police-code);
    font-size: 12px;
  }
  .erreur {
    color: var(--erreur-texte);
  }
  .machines {
    max-height: 150px;
    overflow-y: auto;
    flex-shrink: 0;
    margin: 0;
    padding: 8px 12px;
    list-style: none;
    border: 1px solid var(--bord);
    border-radius: 8px;
  }
  .machines span {
    color: var(--texte-discret);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--texte-discret);
  }
  .boutons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
