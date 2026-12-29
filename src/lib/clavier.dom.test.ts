// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { appelerLeClavier } from "./clavier";

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = "<input id='nom' />";
});
afterEach(() => vi.useRealTimers());

const champs = () => document.querySelectorAll("input").length;

it("prend le curseur tout de suite, puis le cède au vrai champ", () => {
  appelerLeClavier(true);
  expect(champs()).toBe(2);
  expect(document.activeElement).toBe(document.querySelector("[aria-hidden]"));
  document.querySelector<HTMLInputElement>("#nom")!.focus();
  expect(champs()).toBe(1);
  vi.advanceTimersByTime(5000);
  expect(document.activeElement?.id).toBe("nom");
});

it("referme le clavier si aucun champ ne vient", () => {
  appelerLeClavier(true);
  vi.advanceTimersByTime(5000);
  expect(champs()).toBe(1);
  expect(document.activeElement).toBe(document.body);
});

it("ne fait rien sur un ordinateur", () => {
  appelerLeClavier();
  expect(champs()).toBe(1);
});
