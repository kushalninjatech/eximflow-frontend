/**
 * Mock mode only: outbox items created by sales' own send mocks (quotation send, proforma send when no messages
 * domain answers `send_message`). Undo for these is answered here, so it never depends on which module registered
 * the shared `undo` mock first (shipping instructions has its own, which only knows its own items).
 */
const items = new Set<string>();

export function rememberSalesOutboxItem(id: string): string {
  items.add(id);
  return id;
}

/** True once for an item sales created; the item leaves the outbox. */
export function takeSalesOutboxItem(id: string): boolean {
  return items.delete(id);
}
