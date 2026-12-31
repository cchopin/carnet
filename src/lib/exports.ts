// Export de la note ouverte en page HTML autonome, en PDF ou en Markdown.

import * as api from "./api";
import { nomDeBase, titre } from "./chemins";
import { enregistrer, informer, ongletActif, pont, signaler } from "./etat.svelte";
import { corpsHtml, markdownAutonome, pageHtml, STYLES, titreDocument } from "./export";
import { tr } from "./langue";
import { poser, ressources } from "./rendu";

let enCours = false;

/** Imprime le corps de la note dans un PDF, par une zone que seule l'impression montre. */
async function enPdf(nom: string, corps: string): Promise<string | null> {
  const zone = document.createElement("div");
  zone.id = "impression";
  zone.className = "carnet-export";
  const styles = document.createElement("style");
  styles.textContent = STYLES;
  poser(zone, corps);
  // Sur le papier, rien ne se déplie : les blocs repliables sont imprimés ouverts.
  for (const bloc of zone.querySelectorAll("details")) bloc.open = true;
  zone.prepend(styles);
  document.body.append(zone);
  try {
    await Promise.all([...zone.querySelectorAll("img")].map((image) => image.decode().catch(() => {})));
    await new Promise((suite) => requestAnimationFrame(() => requestAnimationFrame(suite)));
    return await api.exporterPdf(`${nom}.pdf`);
  } finally {
    zone.remove();
  }
}

export async function exporterNote(format: "html" | "pdf" | "md") {
  const onglet = ongletActif();
  if (!onglet || enCours) return;
  enCours = true;
  try {
    await enregistrer(onglet.id);
    const texte = pont.texte(onglet.id) ?? onglet.contenu;
    const nom = titre(nomDeBase(onglet.chemin));
    const sources = ressources(onglet.espace, onglet.chemin);
    let chemin: string | null;
    if (format === "md") {
      chemin = await api.exporterFichier(`${nom}.md`, new TextEncoder().encode(await markdownAutonome(texte, sources)));
    } else {
      const corps = await corpsHtml(texte, sources);
      chemin =
        format === "pdf"
          ? await enPdf(nom, corps)
          : await api.exporterFichier(`${nom}.html`, new TextEncoder().encode(pageHtml(titreDocument(texte, nom), corps)));
    }
    if (chemin) informer(tr("Note exportée : {0}", chemin));
  } catch (e) {
    signaler(e);
  } finally {
    enCours = false;
  }
}
