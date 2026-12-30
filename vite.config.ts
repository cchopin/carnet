import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig(({ mode }) => ({
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  // Les tests montent de vrais composants : sans cela, Svelte leur donne sa version serveur.
  resolve: mode === "test" ? { conditions: ["browser"] } : undefined,
  // Vitest vide les fichiers CSS, sauf ceux qu'un test lit.
  test: { include: ["src/**/*.test.ts"], css: { include: [/app\.css/] } },
}));
