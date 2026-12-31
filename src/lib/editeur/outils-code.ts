// Coin d'un bloc de code : le choix du langage et le bouton « Copier ».

import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { type EditorView, WidgetType } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { tr } from "../langue";
import { langagesProposes, motEtiquette, propositionPour } from "./langages";
import { annoncer, remplirDepuis } from "./trous";

export async function copier(texte: string) {
  try {
    await navigator.clipboard.writeText(texte);
  } catch {
    const zone = document.createElement("textarea");
    zone.value = texte;
    zone.style.position = "fixed";
    zone.style.opacity = "0";
    document.body.append(zone);
    zone.select();
    document.execCommand("copy");
    zone.remove();
  }
}

/** Contenu d'un bloc de code, sans ses clôtures. */
export function texteDuBloc(etat: EditorState, bloc: SyntaxNode): string {
  const morceaux = bloc.getChildren("CodeText");
  if (morceaux.length === 0) return "";
  return etat.sliceDoc(morceaux[0].from, morceaux[morceaux.length - 1].to);
}

/** Bloc de code dont les outils sont affichés. */
function blocDe(vue: EditorView, outils: HTMLElement): SyntaxNode | null {
  let noeud: SyntaxNode | null = syntaxTree(vue.state).resolveInner(vue.posAtDOM(outils), -1);
  while (noeud && noeud.name !== "FencedCode") noeud = noeud.parent;
  return noeud;
}

/** Écrit le langage choisi après les accents graves. Le reste de l'étiquette (« {1,3} ») est gardé. */
function changerLangage(vue: EditorView, outils: HTMLElement, nom: string) {
  const bloc = blocDe(vue, outils);
  const cloture = bloc?.getChild("CodeMark");
  if (!bloc || !cloture || vue.state.readOnly) return;
  const info = bloc.getChild("CodeInfo");
  const from = info?.from ?? cloture.to;
  const to = info ? from + motEtiquette(vue.state.sliceDoc(info.from, info.to)).length : from;
  vue.dispatch({ changes: { from, to, insert: nom }, userEvent: "input.langage" });
}

/** Met le nom affiché et la liste en accord avec l'étiquette du bloc. */
function remplir(outils: HTMLElement, etiquette: string) {
  const mot = motEtiquette(etiquette);
  const connu = propositionPour(mot);
  outils.querySelector(".cm-code-langue")!.textContent = connu?.nom ?? (mot || tr("Langage"));
  const choix = [{ nom: tr("Aucun"), etiquette: "" }, ...langagesProposes()];
  // Une étiquette que Carnet ne colore pas reste dans la liste, pour ne pas en afficher une autre.
  if (mot && !connu) choix.unshift({ nom: mot, etiquette: mot });
  const liste = outils.querySelector("select")!;
  liste.replaceChildren(...choix.map((c) => new Option(c.nom, c.etiquette)));
  liste.value = connu?.etiquette ?? mot;
}

const COPIER = "M9 9h11v11H9z M15 9V4H4v11h5";
const FAIT = "M5 12.5l4.5 4.5L19 7.5";

function icone(trace: string): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const chemin = document.createElementNS("http://www.w3.org/2000/svg", "path");
  chemin.setAttribute("d", trace);
  svg.append(chemin);
  return svg;
}

function boutonCopier(vue: EditorView, outils: HTMLElement): HTMLElement {
  const bouton = document.createElement("button");
  bouton.type = "button";
  const montrer = (trace: string, titre: string) => {
    bouton.replaceChildren(icone(trace));
    bouton.title = titre;
    bouton.setAttribute("aria-label", titre);
  };
  montrer(COPIER, tr("Copier le bloc de code"));
  bouton.addEventListener("mousedown", (e) => e.preventDefault());
  bouton.addEventListener("click", () => {
    const bloc = blocDe(vue, outils);
    if (!bloc) return;
    const { texte, manquants } = remplirDepuis(vue.state, texteDuBloc(vue.state, bloc));
    void copier(texte);
    if (manquants.length > 0) vue.state.facet(annoncer)(tr("Copié, mais il reste à remplir : {0}", manquants.join(", ")));
    montrer(FAIT, tr("Copié"));
    setTimeout(() => montrer(COPIER, tr("Copier le bloc de code")), 1500);
  });
  return bouton;
}

export class OutilsCode extends WidgetType {
  constructor(readonly etiquette: string) {
    super();
  }
  override eq(autre: OutilsCode) {
    return autre.etiquette === this.etiquette;
  }
  toDOM(vue: EditorView) {
    const outils = document.createElement("span");
    outils.className = "cm-code-outils";
    const choix = document.createElement("span");
    choix.className = "cm-code-choix";
    const nom = document.createElement("span");
    nom.className = "cm-code-langue";
    // La liste du système, transparente, couvre le nom : elle se parcourt au clavier et au doigt.
    const liste = document.createElement("select");
    liste.title = tr("Langage du bloc de code");
    liste.setAttribute("aria-label", liste.title);
    liste.addEventListener("change", () => changerLangage(vue, outils, liste.value));
    choix.append(nom, liste);
    outils.append(choix, boutonCopier(vue, outils));
    remplir(outils, this.etiquette);
    return outils;
  }
  /** Garde la liste en place quand le langage change : elle ne perd pas le clavier. */
  override updateDOM(outils: HTMLElement) {
    remplir(outils, this.etiquette);
    return true;
  }
}

export const stylesOutilsCode = {
  ".cm-code-outils": {
    position: "absolute",
    zIndex: "1", // la ligne suivante couvrirait le bas des outils
    top: "4px",
    right: "6px",
    display: "flex",
    alignItems: "center",
    gap: "2px",
    fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
    fontSize: "11px",
    lineHeight: "1",
    color: "var(--texte-discret)",
    userSelect: "none",
    "-webkit-user-select": "none",
  },
  ".cm-code-choix, .cm-code-outils button": {
    boxSizing: "border-box",
    display: "inline-flex",
    alignItems: "center",
    height: "20px",
    padding: "0 5px",
    border: "none",
    borderRadius: "5px",
    background: "none",
    color: "inherit",
    transition: "background-color 0.1s, color 0.1s",
  },
  ".cm-code-choix": { position: "relative", gap: "5px" },
  ".cm-code-choix::after": {
    content: "''",
    width: "4px",
    height: "4px",
    borderRight: "1px solid currentColor",
    borderBottom: "1px solid currentColor",
    transform: "translateY(-1px) rotate(45deg)",
  },
  ".cm-code-choix:hover, .cm-code-outils button:hover": {
    color: "var(--texte)",
    backgroundColor: "color-mix(in srgb, var(--texte) 9%, transparent)",
  },
  ".cm-code-choix:has(select:focus-visible)": { outline: "2px solid var(--accent)", outlineOffset: "-1px" },
  ".cm-code-choix select": {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    minHeight: "0",
    padding: "0",
    opacity: "0",
    cursor: "pointer",
    color: "var(--texte)",
    backgroundColor: "var(--fond-flottant)",
  },
  ".cm-code-outils button": { cursor: "pointer" },
  ".cm-code-outils svg": {
    width: "13px",
    height: "13px",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
};
