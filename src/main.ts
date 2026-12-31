import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { mount } from "svelte";
import "./app.css";
import "./rendu.css";
import { suivreApparence } from "./lib/apparence";
import { definirLangue } from "./lib/langue";
import { horsMac } from "./lib/plateforme";

// Windows et Linux dessinent leur propre barre de titre : pas de bandeau à réserver aux boutons de la fenêtre.
if (horsMac) document.documentElement.classList.add("titre-systeme");

suivreApparence();

// La même page sert la fenêtre principale et la petite fenêtre de capture rapide.
// La langue est fixée avant de charger l'interface : ses textes sont calculés dès le chargement.
async function demarrer() {
  try {
    definirLangue((await invoke<string>("langue_interface")) === "en" ? "en" : "fr");
  } catch {
    // Sans réponse, l'interface reste en français.
  }
  const target = document.getElementById("app")!;
  if (getCurrentWindow().label === "capture") mount((await import("./Capture.svelte")).default, { target });
  else mount((await import("./App.svelte")).default, { target });
}

void demarrer();
