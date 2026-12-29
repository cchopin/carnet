// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { suivreAppuisLongs } from "./appui-long";

let arreter: () => void;
const menu = vi.fn();

function toucher(genre: string, selecteur: string, x = 5, y = 5) {
  const e = new Event(genre, { bubbles: true, cancelable: true });
  Object.assign(e, { touches: genre === "touchend" ? [] : [{ clientX: x, clientY: y }] });
  document.querySelector(selecteur)!.dispatchEvent(e);
  return e;
}

beforeEach(() => {
  vi.useFakeTimers();
  menu.mockClear();
  document.body.innerHTML = "<aside><button id='note'>note</button><input id='nom' /></aside><main id='texte'></main>";
  document.body.addEventListener("contextmenu", menu);
  arreter = suivreAppuisLongs("aside");
});
afterEach(() => {
  arreter();
  document.body.removeEventListener("contextmenu", menu);
  vi.useRealTimers();
});

it("ouvre le menu après un appui long, sans ouvrir la note", () => {
  toucher("touchstart", "#note", 12, 34);
  vi.advanceTimersByTime(600);
  expect(menu).toHaveBeenCalledOnce();
  expect(menu.mock.calls[0][0]).toMatchObject({ clientX: 12, clientY: 34 });
  expect(toucher("touchend", "#note").defaultPrevented).toBe(true);
});

it("laisse passer un appui bref, un défilement, le texte de la note et la saisie d'un nom", () => {
  toucher("touchstart", "#note");
  vi.advanceTimersByTime(100);
  expect(toucher("touchend", "#note").defaultPrevented).toBe(false);
  toucher("touchstart", "#note");
  toucher("touchmove", "#note", 5, 60);
  vi.advanceTimersByTime(600);
  for (const ailleurs of ["#texte", "#nom"]) {
    toucher("touchstart", ailleurs);
    vi.advanceTimersByTime(600);
  }
  expect(menu).not.toHaveBeenCalled();
});
