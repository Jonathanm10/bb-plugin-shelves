const advances = new WeakSet<Event>();

/**
 * Clicks a row's link so bb routes it as it routes a user's click, keeping the
 * thread's split and Full Screen. The row sees `isRowAdvance` and leaves the
 * mobile drawer open.
 */
export function advanceToRow(link: HTMLElement) {
  const click = new MouseEvent("click", { bubbles: true, cancelable: true, composed: true });
  advances.add(click);
  link.dispatchEvent(click);
}

/** True for the click `advanceToRow` sends: the row opens, but the user did not open it. */
export function isRowAdvance(event: Event) {
  return advances.has(event);
}
