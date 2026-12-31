// Trous `{{nom}}` dans l'éditeur : la valeur s'affiche à leur place, et l'en-tête qui les déclare
// devient un petit formulaire en haut de la note.

import { type EditorState, type Extension, Facet, type Range, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { tr } from "../langue";
import { type Champ, champsDeclares, champsEmployes, ecrireValeur, finEntete, type Rempli, remplirTrous, trousDe, valeursDe } from "../trous";

/** Montre un court message à l'utilisateur. */
export const annoncer = Facet.define<(message: string) => void, (message: string) => void>({
  combine: (valeurs) => valeurs[0] ?? (() => {}),
});

/** Remplit un passage de la note avec les valeurs de son en-tête. */
export function remplirDepuis(etat: EditorState, passage: string): Rempli {
  if (!passage.includes("{{")) return { texte: passage, manquants: [] };
  return remplirTrous(passage, valeursDe(champsDeclares(etat.doc.toString())));
}

/** Montre l'en-tête tel qu'il est écrit, jusqu'à ce que le curseur en sorte. */
const montrerEntete = StateEffect.define<boolean>();

interface Valeur {
  decos: DecorationSet;
  champs: Champ[];
  /** Fin de l'en-tête remplacé par le formulaire. */
  entete: number;
  brut: boolean;
}

/** Écrit la valeur d'un champ dans l'en-tête. */
function changer(vue: EditorView, nom: string, valeur: string) {
  const champ = champsDeclares(vue.state.doc.toString()).find((c) => c.nom === nom);
  if (!champ || vue.state.readOnly) return;
  const ecrite = ecrireValeur(valeur);
  vue.dispatch({ changes: { from: champ.debut, to: champ.fin, insert: ecrite ? ` ${ecrite}` : "" }, userEvent: "input.trou" });
}

class Formulaire extends WidgetType {
  constructor(readonly champs: Champ[]) {
    super();
  }
  override eq(autre: Formulaire) {
    return this.champs.length === autre.champs.length && this.champs.every((c, i) => c.nom === autre.champs[i].nom && c.valeur === autre.champs[i].valeur);
  }
  toDOM(vue: EditorView) {
    const cadre = document.createElement("div");
    cadre.className = "cm-formulaire";
    for (const { nom } of this.champs) cadre.append(this.ligne(vue, nom));
    const modifier = document.createElement("button");
    modifier.type = "button";
    modifier.textContent = tr("Modifier l'en-tête");
    modifier.addEventListener("click", () => {
      vue.dispatch({ effects: montrerEntete.of(true), selection: { anchor: vue.state.doc.line(2).from } });
      vue.focus();
    });
    cadre.append(modifier);
    this.remplir(cadre);
    return cadre;
  }
  private ligne(vue: EditorView, nom: string): HTMLElement {
    const ligne = document.createElement("label");
    const libelle = document.createElement("span");
    libelle.textContent = nom;
    const saisie = document.createElement("input");
    saisie.type = "text";
    saisie.dataset.champ = nom;
    saisie.placeholder = tr("à remplir");
    saisie.spellcheck = false;
    saisie.autocomplete = "off";
    saisie.setAttribute("autocapitalize", "off");
    saisie.setAttribute("autocorrect", "off");
    saisie.addEventListener("input", () => changer(vue, nom, saisie.value));
    saisie.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      const saisies = [...ligne.parentElement!.querySelectorAll("input")];
      const suivante = saisies[saisies.indexOf(saisie) + 1];
      if (suivante) suivante.focus();
      else vue.focus();
    });
    ligne.append(libelle, saisie);
    return ligne;
  }
  private remplir(cadre: HTMLElement) {
    const saisies = cadre.querySelectorAll("input");
    this.champs.forEach(({ valeur }, i) => {
      if (saisies[i].value !== valeur) saisies[i].value = valeur;
    });
  }
  /** Garde les champs en place pendant la frappe : ils ne perdent pas le clavier. */
  override updateDOM(cadre: HTMLElement) {
    const noms = [...cadre.querySelectorAll("input")].map((s) => s.dataset.champ);
    if (noms.length !== this.champs.length || this.champs.some((c, i) => c.nom !== noms[i])) return false;
    this.remplir(cadre);
    return true;
  }
  override ignoreEvent() {
    return true;
  }
}

class ValeurAffichee extends WidgetType {
  constructor(readonly valeur: string, readonly nom: string) {
    super();
  }
  override eq(autre: ValeurAffichee) {
    return autre.valeur === this.valeur && autre.nom === this.nom;
  }
  toDOM() {
    const texte = document.createElement("span");
    texte.className = "cm-trou";
    texte.textContent = this.valeur;
    texte.title = this.nom;
    return texte;
  }
  override ignoreEvent() {
    return false;
  }
}

const vide = Decoration.mark({ class: "cm-trou cm-trou-vide" });

/** Trous du texte. Sur les lignes en cours d'édition, ils restent écrits `{{nom}}`. */
function decorerTrous(etat: EditorState, texte: string, entete: number): Range<Decoration>[] {
  const valeurs = valeursDe(champsDeclares(texte));
  const actives = etat.selection.ranges.map((r) => [etat.doc.lineAt(r.from).from, etat.doc.lineAt(r.to).to]);
  return trousDe(texte.slice(entete), valeurs).map(({ nom, debut, fin }) => {
    const [from, to] = [entete + debut, entete + fin];
    const valeur = valeurs.get(nom)!;
    const enEdition = actives.some(([de, a]) => from <= a && to >= de);
    if (!valeur || enEdition) return vide.range(from, to);
    return Decoration.replace({ widget: new ValeurAffichee(valeur, nom) }).range(from, to);
  });
}

function calculer(etat: EditorState, brut: boolean): Valeur {
  const texte = etat.doc.toString();
  const champs = champsEmployes(texte);
  if (champs.length === 0) return { decos: Decoration.none, champs, entete: 0, brut: false };
  const suite = finEntete(texte);
  // Le saut de ligne final reste hors du bloc remplacé, qui couvre des lignes entières.
  const entete = texte[suite - 1] === "\n" ? suite - 1 : suite;
  const formulaire = brut ? [] : [Decoration.replace({ widget: new Formulaire(champs), block: true }).range(0, entete)];
  return { decos: Decoration.set([...formulaire, ...decorerTrous(etat, texte, suite)], true), champs, entete, brut };
}

const champ = StateField.define<Valeur>({
  create: (etat) => calculer(etat, false),
  update(valeur, transaction) {
    let brut = valeur.brut;
    for (const effet of transaction.effects) if (effet.is(montrerEntete)) brut = effet.value;
    const etat = transaction.state;
    if (brut && etat.selection.main.head > finEntete(etat.doc.toString())) brut = false;
    const rien = !transaction.docChanged && brut === valeur.brut && (!transaction.selection || valeur.champs.length === 0);
    return rien ? valeur : calculer(etat, brut);
  },
  provide: (f) => [
    EditorView.decorations.from(f, (v) => v.decos),
    // Les flèches passent par-dessus le formulaire, au lieu d'entrer dans l'en-tête caché.
    EditorView.atomicRanges.of((vue) => {
      const { champs, entete, brut } = vue.state.field(f);
      return champs.length > 0 && !brut ? Decoration.set(Decoration.replace({}).range(0, entete)) : Decoration.none;
    }),
  ],
});

/** Place du curseur à l'ouverture : sous le formulaire s'il y en a un, sinon au début. */
export function debutDeSaisie(texte: string): number {
  return champsEmployes(texte).length > 0 ? finEntete(texte) : 0;
}

const styles = EditorView.baseTheme({
  ".cm-formulaire": {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
    gap: "8px 18px",
    alignItems: "end",
    padding: "12px 14px",
    margin: "0 6px",
    border: "1px solid var(--bord)",
    borderRadius: "8px",
    backgroundColor: "var(--fond-lateral)",
    fontSize: "13px",
  },
  ".cm-formulaire label": { display: "flex", flexDirection: "column", gap: "3px", minWidth: "0" },
  ".cm-formulaire label span": { color: "var(--texte-discret)", fontSize: "12px" },
  ".cm-formulaire input": { width: "100%", boxSizing: "border-box", fontFamily: "var(--police-code)", fontSize: "13px" },
  ".cm-formulaire input:placeholder-shown": { borderColor: "var(--attente)" },
  ".cm-formulaire button": {
    justifySelf: "end",
    gridColumn: "-2 / -1",
    padding: "2px 4px",
    border: "none",
    background: "none",
    color: "var(--texte-discret)",
    fontSize: "12px",
    cursor: "pointer",
  },
  ".cm-formulaire button:hover": { color: "var(--texte)" },
  ".cm-trou": { borderRadius: "3px", backgroundColor: "var(--accent-doux)", boxShadow: "0 0 0 1px var(--accent-doux)" },
  ".cm-trou-vide": {
    backgroundColor: "color-mix(in srgb, var(--attente) 22%, transparent)",
    boxShadow: "0 0 0 1px color-mix(in srgb, var(--attente) 45%, transparent)",
  },
});

export const trous: Extension = [champ, styles];
