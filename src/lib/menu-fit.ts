/**
 * Radix places a menu beside the press or its submenu trigger and may flip it,
 * but never slides it sideways. Slide an overflowing menu back on screen with a
 * 4px margin, as T3 Code's menus do; a submenu then covers part of its parent.
 * Put a panel's own classes after these so its max width wins.
 */
export const fitMenuOnScreen = [
  "max-w-[min(24rem,calc(100vw-0.5rem))]",
  "data-[side=right]:[translate:min(0px,calc(var(--radix-context-menu-content-available-width)_-_100%_-_4px))_0]",
  "data-[side=left]:[translate:max(0px,calc(100%_+_4px_-_var(--radix-context-menu-content-available-width)))_0]",
].join(" ");
