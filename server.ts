// The ledger kind on the server: atomic double-entry mutations over the ledger's persisted value.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	applyAddAccount,
	applyAddCategory,
	applyAddCurrency,
	applyReconcileBalance,
	applyRecordIncome,
	applyRecordSpend,
	applyRecordTransfer,
	applyRemoveCurrency,
	applyRenameAccount,
	applySetAccountArchived,
	applySetBalance,
	applySetFxRate,
	applyStyleCategory,
	applyVoidTx,
	createDefaultLedgerData,
} from "./accounting.ts";
import {
	type AccountRecord,
	type CategoryRecord,
	type CurrencyConversion,
	type CurrencyRecord,
	type FxRateRecord,
	type LedgerData,
	LedgerDataSchema,
	LedgerKind,
	type TransactionRecord,
} from "./contract.ts";
import { applyUsdQuotes, fetchUsdQuotes } from "./market-rates.ts";
import { ledgerPlugin } from "./plugin.ts";

const LedgerValue = ledgerPlugin.thingValue(LedgerKind, "data", {
	version: 1,
	schema: LedgerDataSchema,
	empty: createDefaultLedgerData("USD"),
});

export default defineFacet((host) => {
	thingServer(host, LedgerKind, {
		values: [LedgerValue],
		making: async ({ thing, input }, ctx) => {
			await LedgerValue.start(thing, createDefaultLedgerData(input.baseCurrency), ctx);
		},
		implement: ({ thing, self }) => {
			const ledger = LedgerValue.at(self, thing);
			return {
				data: () => ledger.value,

				recordSpend: async (args, ctx) => {
					let out!: {
						transaction: TransactionRecord;
						duplicated: boolean;
						dryRun: boolean;
						conversion?: CurrencyConversion;
					};
					await ledger.update((cur) => {
						const res = applyRecordSpend(cur, args);
						out = {
							transaction: res.transaction,
							duplicated: res.duplicated,
							dryRun: res.dryRun,
							...(res.conversion !== undefined ? { conversion: res.conversion } : {}),
						};
						return res.next;
					}, ctx);
					return out;
				},

				recordIncome: async (args, ctx) => {
					let out!: { transaction: TransactionRecord; duplicated: boolean };
					await ledger.update((cur) => {
						const res = applyRecordIncome(cur, args);
						out = { transaction: res.transaction, duplicated: res.duplicated };
						return res.next;
					}, ctx);
					return out;
				},

				recordTransfer: async (args, ctx) => {
					let out!: {
						transaction: TransactionRecord;
						duplicated: boolean;
						dryRun: boolean;
						conversion?: CurrencyConversion;
					};
					await ledger.update((cur) => {
						const res = applyRecordTransfer(cur, args);
						out = {
							transaction: res.transaction,
							duplicated: res.duplicated,
							dryRun: res.dryRun,
							...(res.conversion !== undefined ? { conversion: res.conversion } : {}),
						};
						return res.next;
					}, ctx);
					return out;
				},

				voidTx: async (args, ctx) => {
					let out!: { reversal: TransactionRecord; voidedTxId: string };
					await ledger.update((cur) => {
						const res = applyVoidTx(cur, args);
						out = { reversal: res.reversal, voidedTxId: res.voidedTxId };
						return res.next;
					}, ctx);
					return out;
				},

				setBalance: async (args, ctx) => {
					let out!: {
						currentMinor: string;
						targetMinor: string;
						deltaMinor: string;
						currency: string;
						exponent: number;
						symbol: string;
						dryRun: boolean;
						adjustmentTx?: TransactionRecord;
					};
					await ledger.update((cur) => {
						const res = applySetBalance(cur, args);
						out = {
							currentMinor: res.currentMinor.toString(),
							targetMinor: res.targetMinor.toString(),
							deltaMinor: res.deltaMinor.toString(),
							currency: res.currency.code,
							exponent: res.currency.exponent,
							symbol: res.currency.symbol,
							dryRun: res.dryRun,
							...(res.adjustmentTx ? { adjustmentTx: res.adjustmentTx } : {}),
						};
						return res.next;
					}, ctx);
					return out;
				},

				reconcileBalance: async (args, ctx) => {
					let out!: {
						matched: boolean;
						bookMinor: string;
						targetMinor: string;
						diffMinor: string;
						currency: string;
						exponent: number;
						symbol: string;
						reconciledCount: number;
					};
					await ledger.update((cur) => {
						const res = applyReconcileBalance(cur, args);
						out = {
							matched: res.matched,
							bookMinor: res.bookMinor.toString(),
							targetMinor: res.targetMinor.toString(),
							diffMinor: res.diffMinor.toString(),
							currency: res.currency.code,
							exponent: res.currency.exponent,
							symbol: res.currency.symbol,
							reconciledCount: res.reconciledCount,
						};
						return res.next;
					}, ctx);
					return out;
				},

				addAccount: async (args, ctx) => {
					let out!: { account: AccountRecord; openingTx?: TransactionRecord };
					await ledger.update((cur) => {
						const res = applyAddAccount(cur, args);
						out = { account: res.account, ...(res.openingTx ? { openingTx: res.openingTx } : {}) };
						return res.next;
					}, ctx);
					return out;
				},

				renameAccount: async (args, ctx) => {
					let out!: { account: AccountRecord };
					await ledger.update((cur) => {
						const res = applyRenameAccount(cur, args);
						out = { account: res.account };
						return res.next;
					}, ctx);
					return out;
				},

				setAccountArchived: async (args, ctx) => {
					let out!: { account: AccountRecord };
					await ledger.update((cur) => {
						const res = applySetAccountArchived(cur, args);
						out = { account: res.account };
						return res.next;
					}, ctx);
					return out;
				},

				addCategory: async (args, ctx) => {
					let out!: { category: CategoryRecord };
					await ledger.update((cur) => {
						const res = applyAddCategory(cur, args);
						out = { category: res.category };
						return res.next;
					}, ctx);
					return out;
				},

				styleCategory: async (args, ctx) => {
					let out!: { category: CategoryRecord };
					await ledger.update((cur) => {
						const res = applyStyleCategory(cur, args);
						out = { category: res.category };
						return res.next;
					}, ctx);
					return out;
				},

				addCurrency: async (args, ctx) => {
					let out!: { currency: CurrencyRecord };
					await ledger.update((cur) => {
						const res = applyAddCurrency(cur, args);
						out = { currency: res.currency };
						return res.next;
					}, ctx);
					return out;
				},

				removeCurrency: async (args, ctx) => {
					await ledger.update((cur) => applyRemoveCurrency(cur, args.code), ctx);
					return { removed: true };
				},

				setFxRate: async (args, ctx) => {
					let out!: { fxRate: FxRateRecord };
					await ledger.update((cur) => {
						const res = applySetFxRate(cur, args);
						out = { fxRate: res.fxRate };
						return res.next;
					}, ctx);
					return out;
				},

				refreshFxRates: async (_args, ctx) => {
					const quotes = await fetchUsdQuotes(ledger.value.value.currencies, ctx.abortSignal);
					let out!: { updated: string[]; missing: string[] };
					await ledger.update((cur) => {
						const res = applyUsdQuotes(cur, quotes);
						out = { updated: res.updated, missing: res.missing };
						return res.next;
					}, ctx);
					return out;
				},

				importSnapshot: async ({ data }: { data: LedgerData }, ctx) => {
					await ledger.update(() => data, ctx);
					return {
						accounts: data.accounts.length,
						currencies: data.currencies.length,
						fxRates: data.fxRates.length,
						categories: data.categories.length,
						transactions: data.transactions.length,
					};
				},
			};
		},
	});
});
