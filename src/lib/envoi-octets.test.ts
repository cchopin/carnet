import { afterEach, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn(async () => "assets/a.png") }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  invoke.mockClear();
});

const octets = new Uint8Array([0, 159, 255]);

it.each([
  ["en texte sous Android", "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36", { base64: "AJ//" }],
  ["tels quels ailleurs", "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X)", octets],
])("envoie les octets %s", async (_cas, userAgent, attendu) => {
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 5, language: "fr" });
  const api = await import("./api");
  await api.enregistrerImage("e", "", "a.png", octets);
  await api.enregistrerPiece("e", "", "a.pdf", octets);
  for (const appel of invoke.mock.calls as unknown[][]) expect(appel[1]).toEqual(attendu);
  expect(invoke).toHaveBeenCalledTimes(2);
});
