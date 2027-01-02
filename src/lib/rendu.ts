// Rendu d'une note hors de l'éditeur : export, aperçu d'un lien au survol, présentation.

import { highlightTree } from "@lezer/highlight";
import * as api from "./api";
import { enBase64 } from "./base64";
import { dossierParent } from "./chemins";
import { langageDuBloc } from "./editeur/langages";
import { cheminImage } from "./editeur/liens";
import { rendre } from "./editeur/mermaid";
import { couleurs } from "./editeur/theme";
import { corpsHtml, typeImage, type Ressources } from "./export";

/** Images et diagrammes d'une note. `clair` impose un fond blanc, pour un document à imprimer. */
export function ressources(espace: string, chemin: string, clair = true): Ressources {
  const dossier = dossierParent(chemin);
  return {
    async image(src) {
      const local = cheminImage(src, dossier);
      const type = local && typeImage(local);
      if (!local || !type) return null;
      return `data:${type};base64,${enBase64(new Uint8Array(await api.lireImage(espace, local)))}`;
    },
    diagramme: (code) => rendre(code, clair),
  };
}

/** Affiche un corps produit par `corpsHtml`, qui échappe le HTML écrit dans la note. Rien d'autre ne doit passer ici. */
export function poser(zone: HTMLElement, corps: string) {
  zone.innerHTML = corps;
}

/** Colore les blocs de code comme dans l'éditeur, qui fournit les styles. */
function colorer(zone: HTMLElement) {
  for (const bloc of zone.querySelectorAll<HTMLElement>("pre > code[class*='language-']")) {
    const etiquette = /language-(\S+)/.exec(bloc.className)?.[1] ?? "";
    const langage = langageDuBloc(etiquette);
    if (!langage) continue;
    const texte = bloc.textContent ?? "";
    const morceaux: (string | HTMLElement)[] = [];
    let position = 0;
    highlightTree(langage.parser.parse(texte), couleurs, (de, a, classes) => {
      const morceau = document.createElement("span");
      morceau.className = classes;
      morceau.textContent = texte.slice(de, a);
      morceaux.push(texte.slice(position, de), morceau);
      position = a;
    });
    bloc.replaceChildren(...morceaux, texte.slice(position));
  }
}

/** Affiche du Markdown dans `zone`, aux couleurs du thème. */
export async function afficher(zone: HTMLElement, markdown: string, espace: string, chemin: string) {
  poser(zone, await corpsHtml(markdown, ressources(espace, chemin, false)));
  colorer(zone);
}
