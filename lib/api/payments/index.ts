/**
 * Money: payments overview, ageing, settings, and the P1 resources (forward contracts, vendor bills, shipment
 * margin); shared exact decimals, dates and copy for the other money domains (invoices, receipts, proceeds,
 * incentives), and thin directory reads (customers, orders, shipments, bank accounts) for the money forms.
 */
import { registerPaymentsMockOps } from "./adapters";
import { registerMoneyStream } from "./stream";

registerPaymentsMockOps();
registerMoneyStream();

export type * from "./types";
export type * from "./api";
export { paymentsApi, paymentsMock, registerPaymentsMockOps } from "./adapters";
export { paymentsHttp } from "./http";
export * from "./hooks";
export * from "./logic";
export * as decimal from "./decimal";
export * from "./dates";
export { moneyCopy } from "./adapter";
export { MONEY_COPY, type MoneyCopyKey } from "./copy";
export { registerMoneyStream, moneyKeysFor } from "./stream";
export { moneyDirectory, useCustomers, useVendors, useSalesOrdersToInvoice, useShipmentRefs, useBankAccounts, type DirParty, type DirOrder, type DirShipment, type DirBankAccount } from "./directory";
