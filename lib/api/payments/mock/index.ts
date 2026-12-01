/** The money mock database with its demo seed registered (import this, not ./db, from adapters and tests). */
import "./seed";

export * from "./db";
export * from "./p1";
export { buildMoneySeed } from "./seed";
export * as directory from "./directory";

import { resetMoneyMock } from "./db";
import { resetMoneyP1Mock } from "./p1";

/** Tests: every money table back to the demo seed. */
export function resetAllMoneyMocks(): void {
  resetMoneyMock();
  resetMoneyP1Mock();
}
