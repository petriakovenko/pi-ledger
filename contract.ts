// The ledger kind (`petriakovenko.ledger.ledger`): personal multi-currency double-entry accounting ledger.
// Data only: every facet imports it.
import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	lit,
	method,
	obj,
	opt,
	participant,
	type Static,
	str,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { ledgerPlugin } from "./plugin.ts";

/** A ledger's main view (`petriakovenko.ledger.ledger`). */
export const LedgerView = ledgerPlugin.view("ledger");

export const CurrencyKindSchema = union([lit("fiat"), lit("crypto")]);
export type CurrencyKind = Static<typeof CurrencyKindSchema>;

export const CurrencyRecordSchema = obj({
	code: str(),
	name: str(),
	symbol: str(),
	exponent: int(),
	kind: CurrencyKindSchema,
});
export type CurrencyRecord = Static<typeof CurrencyRecordSchema>;

export const FxRateRecordSchema = obj({
	id: str(),
	quoteCurrency: str(),
	/** Exact numerator of `1 quoteCurrency = (rateNum / rateDen) baseCurrency` as decimal integer string. */
	rateNum: str(),
	/** Exact positive denominator as decimal integer string. */
	rateDen: str(),
	asOf: str(),
	source: str(),
});
export type FxRateRecord = Static<typeof FxRateRecordSchema>;

export const AccountTypeSchema = union([lit("asset"), lit("liability")]);
export type AccountType = Static<typeof AccountTypeSchema>;

export const AccountRecordSchema = obj({
	id: str(),
	name: str(),
	accountType: AccountTypeSchema,
	currency: str(),
	institution: str(),
	last4: str(),
	archived: bool(),
	lastReconciledAt: str(),
});
export type AccountRecord = Static<typeof AccountRecordSchema>;

export const CategoryKindSchema = union([lit("expense"), lit("income")]);
export type CategoryKind = Static<typeof CategoryKindSchema>;

export const CategoryColorSchema = union([
	lit("blue"),
	lit("teal"),
	lit("lime"),
	lit("yellow"),
	lit("orange"),
	lit("pink"),
	lit("violet"),
	lit("green"),
	lit("gray"),
]);
export type CategoryColor = Static<typeof CategoryColorSchema>;

export const CategoryRecordSchema = obj({
	id: str(),
	name: str(),
	kind: CategoryKindSchema,
	groupName: str(),
	icon: str(),
	color: CategoryColorSchema,
	archived: bool(),
});
export type CategoryRecord = Static<typeof CategoryRecordSchema>;

export const TxKindSchema = union([
	lit("spend"),
	lit("income"),
	lit("transfer"),
	lit("opening"),
	lit("adjustment"),
	lit("reversal"),
]);
export type TxKind = Static<typeof TxKindSchema>;

export const TransactionRecordSchema = obj({
	id: str(),
	seq: int(),
	date: str(),
	kind: TxKindSchema,
	/** Exact integer minor units in `currency` (signed for adjustment/opening/reversal, positive for spend/income/transfer). */
	amountMinor: str(),
	currency: str(),
	/** Exact integer minor units in base currency fixed at recording time. */
	baseAmountMinor: str(),
	accountId: str(),
	toAccountId: str(),
	toAmountMinor: str(),
	toCurrency: str(),
	categoryId: str(),
	payee: str(),
	note: str(),
	source: str(),
	actor: str(),
	reconciled: bool(),
	voided: bool(),
	voidsTxId: str(),
	idempotencyKey: str(),
});
export type TransactionRecord = Static<typeof TransactionRecordSchema>;

/** How a cross-currency amount was converted: the original amount, the account amount, and the rate used. */
export const CurrencyConversionSchema = obj({
	fromCurrency: str(),
	fromAmountMinor: str(),
	fromAmountFormatted: str(),
	toCurrency: str(),
	toAmountMinor: str(),
	toAmountFormatted: str(),
	/** The rate in natural orientation, e.g. `1 USD = 110.80 RSD`. */
	rateFormatted: str(),
	rateAsOf: str(),
	/** `auto`, `manual`, `seed`, `fixed` (base currency), or `implied` (from the given amounts). */
	rateSource: str(),
});
export type CurrencyConversion = Static<typeof CurrencyConversionSchema>;

export const BalanceSnapshotRecordSchema = obj({
	id: str(),
	accountId: str(),
	date: str(),
	targetMinor: str(),
	deltaMinor: str(),
	note: str(),
});
export type BalanceSnapshotRecord = Static<typeof BalanceSnapshotRecordSchema>;

export const LedgerDataSchema = obj({
	baseCurrency: str(),
	nextSeq: int(),
	currencies: arr(CurrencyRecordSchema),
	fxRates: arr(FxRateRecordSchema),
	accounts: arr(AccountRecordSchema),
	categories: arr(CategoryRecordSchema),
	transactions: arr(TransactionRecordSchema),
	snapshots: arr(BalanceSnapshotRecordSchema),
});
export type LedgerData = Static<typeof LedgerDataSchema>;

/** A personal double-entry multi-currency ledger. */
export const LedgerKind = ledgerPlugin.thing("ledger", {
	version: 1,
	make: { atLeast: editor },
	state: {
		data: LedgerDataSchema,
	},
	methods: {
		recordSpend: method(
			obj({
				accountId: str(),
				categoryId: opt(str()),
				amount: str(),
				currency: opt(str()),
				payee: opt(str()),
				note: opt(str()),
				date: opt(str()),
				actor: opt(str()),
				idempotencyKey: opt(str()),
				dryRun: opt(bool()),
			}),
			obj({
				transaction: TransactionRecordSchema,
				duplicated: bool(),
				dryRun: bool(),
				conversion: opt(CurrencyConversionSchema),
			}),
		),
		recordIncome: method(
			obj({
				accountId: str(),
				categoryId: opt(str()),
				amount: str(),
				currency: opt(str()),
				payee: opt(str()),
				note: opt(str()),
				date: opt(str()),
				actor: opt(str()),
				idempotencyKey: opt(str()),
			}),
			obj({ transaction: TransactionRecordSchema, duplicated: bool() }),
		),
		recordTransfer: method(
			obj({
				fromAccountId: str(),
				toAccountId: str(),
				amount: str(),
				toAmount: opt(str()),
				payee: opt(str()),
				note: opt(str()),
				date: opt(str()),
				actor: opt(str()),
				idempotencyKey: opt(str()),
				dryRun: opt(bool()),
			}),
			obj({
				transaction: TransactionRecordSchema,
				duplicated: bool(),
				dryRun: bool(),
				conversion: opt(CurrencyConversionSchema),
			}),
		),
		voidTx: method(
			obj({
				txId: str(),
				note: opt(str()),
				actor: opt(str()),
			}),
			obj({ reversal: TransactionRecordSchema, voidedTxId: str() }),
		),
		setBalance: method(
			obj({
				accountId: str(),
				target: str(),
				date: opt(str()),
				note: opt(str()),
				actor: opt(str()),
				dryRun: opt(bool()),
			}),
			obj({
				currentMinor: str(),
				targetMinor: str(),
				deltaMinor: str(),
				currency: str(),
				exponent: int(),
				symbol: str(),
				dryRun: bool(),
				adjustmentTx: opt(TransactionRecordSchema),
			}),
		),
		reconcileBalance: method(
			obj({
				accountId: str(),
				target: str(),
				date: opt(str()),
			}),
			obj({
				matched: bool(),
				bookMinor: str(),
				targetMinor: str(),
				diffMinor: str(),
				currency: str(),
				exponent: int(),
				symbol: str(),
				reconciledCount: int(),
			}),
		),
		addAccount: method(
			obj({
				name: str(),
				accountType: AccountTypeSchema,
				currency: str(),
				institution: opt(str()),
				last4: opt(str()),
				openingBalance: opt(str()),
				date: opt(str()),
				actor: opt(str()),
			}),
			obj({ account: AccountRecordSchema, openingTx: opt(TransactionRecordSchema) }),
		),
		renameAccount: method(obj({ accountId: str(), name: str() }), obj({ account: AccountRecordSchema })),
		setAccountArchived: method(obj({ accountId: str(), archived: bool() }), obj({ account: AccountRecordSchema })),
		addCategory: method(
			obj({
				name: str(),
				kind: CategoryKindSchema,
				groupName: opt(str()),
				icon: opt(str()),
				color: opt(CategoryColorSchema),
			}),
			obj({ category: CategoryRecordSchema }),
		),
		styleCategory: method(
			obj({
				categoryId: str(),
				name: opt(str()),
				groupName: opt(str()),
				icon: opt(str()),
				color: opt(CategoryColorSchema),
			}),
			obj({ category: CategoryRecordSchema }),
		),
		addCurrency: method(
			obj({
				code: str(),
				name: str(),
				symbol: str(),
				exponent: int({ min: 0, max: 10 }),
				kind: CurrencyKindSchema,
			}),
			obj({ currency: CurrencyRecordSchema }),
		),
		removeCurrency: method(obj({ code: str() }), obj({ removed: bool() })),
		setFxRate: method(
			obj({
				code: str(),
				rate: str(),
				asOf: opt(str()),
				source: opt(str()),
			}),
			obj({ fxRate: FxRateRecordSchema }),
		),
		/** Fetches current market rates and records them for today; `missing` currencies kept their rate. */
		refreshFxRates: method(obj({}), obj({ updated: arr(str()), missing: arr(str()) })),
		importSnapshot: method(
			obj({ data: LedgerDataSchema }),
			obj({
				accounts: int(),
				currencies: int(),
				fxRates: int(),
				categories: int(),
				transactions: int(),
			}),
		),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["data"], atLeast: viewer },
		write: {
			label: messages.message("tickWrite"),
			gives: [
				"read",
				"recordSpend",
				"recordIncome",
				"recordTransfer",
				"voidTx",
				"setBalance",
				"reconcileBalance",
				"addAccount",
				"renameAccount",
				"setAccountArchived",
				"addCategory",
				"styleCategory",
				"addCurrency",
				"removeCurrency",
				"setFxRate",
				"refreshFxRates",
				"importSnapshot",
			],
			atLeast: participant,
		},
	},
	input: obj({
		baseCurrency: opt(str()),
	}),
});

export type LedgerId = IdOf<typeof LedgerKind>;
