/**
 * Shared class recipes for the primitives, so every control has the same height, border, focus and density.
 * Density: an ancestor with `data-density="compact"` (set by the profile setting) shrinks controls by 4 px.
 * Phones (< 768 px) always get 44 px touch targets.
 */

/** Box of a text-like control (input wrapper, select button). */
export const controlBox =
  "flex w-full min-w-0 items-center gap-2 rounded-control border bg-panel px-3 text-start text-[13.5px] text-ink transition-[border-color,box-shadow] duration-150 h-9 in-data-[density=compact]:h-8 max-md:h-11 pointer-coarse:h-11 max-md:in-data-[density=compact]:h-11 pointer-coarse:in-data-[density=compact]:h-11";

export const controlBorder = "border-control hover:border-ink-6";
export const controlInvalid = "border-block hover:border-block";
export const controlFocusWithin = "focus-within:border-action focus-within:ring-3 focus-within:ring-action/15";
export const controlFocus = "focus-visible:border-action focus-visible:ring-3 focus-visible:ring-action/15 focus-visible:outline-none";
export const controlDisabled = "aria-disabled:cursor-not-allowed aria-disabled:bg-subtle aria-disabled:text-ink-4";

/** The bare input inside a `controlBox`. */
export const bareInput =
  "h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13.5px] text-ink outline-none placeholder:text-ink-5 disabled:cursor-not-allowed";

/** Popover / menu surface. */
export const surface = "rounded-card border border-line bg-panel text-ink shadow-lift";

/** Menu / listbox row. */
export const menuItem =
  "relative flex min-h-8 cursor-default select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-ink-2 outline-none data-highlighted:bg-subtle data-highlighted:text-ink data-disabled:pointer-events-none data-disabled:opacity-50 max-md:min-h-11 pointer-coarse:min-h-11";

/** Small eyebrow heading. */
export const eyebrow = "text-[11px] font-medium uppercase tracking-[0.06em] text-ink-4";

/** Visually hidden but read by screen readers. */
export const srOnly = "sr-only";

/**
 * A 44 px hit area around a small control without changing how it looks: on phones and on any touch screen
 * (iPad portrait and landscape). The control must not clip overflow.
 */
export const touchTarget =
  "relative max-md:after:absolute max-md:after:left-1/2 max-md:after:top-1/2 max-md:after:h-11 max-md:after:w-full max-md:after:min-w-11 max-md:after:-translate-x-1/2 max-md:after:-translate-y-1/2 max-md:after:content-[''] pointer-coarse:after:absolute pointer-coarse:after:left-1/2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:w-full pointer-coarse:after:min-w-11 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']";

/** Mirrors a direction icon in right-to-left layouts. */
export const mirror = "rtl:-scale-x-100";
