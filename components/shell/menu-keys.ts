import type { KeyboardEvent } from "react";

/** Arrow keys, Home and End move focus across [role=menuitem] / [role=menuitemradio] / [data-menu-item] children. */
export function menuKeyDown(e: KeyboardEvent<HTMLElement>): void {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemradio], [data-menu-item]")].filter((el) => !el.hasAttribute("disabled"));
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
  items[next].focus();
}
