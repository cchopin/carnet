import { openUrl } from "@tauri-apps/plugin-opener";
import { langueActuelle } from "./langue";

const PAGES = "https://github.com/cchopin/carnet/blob/main/site/pages";

/** Page du dépôt, reprise par le site, qui dit ce que Carnet fait des données, dans la langue de l'interface. */
export const adresseConfidentialite = (): string => `${PAGES}/${langueActuelle() === "en" ? "privacy" : "confidentialite"}.md`;

export const ouvrirConfidentialite = (): Promise<void> => openUrl(adresseConfidentialite());
