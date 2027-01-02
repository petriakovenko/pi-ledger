// Worker facet: registers agent tools for `petriakovenko.ledger.ledger` behind Code Mode.
import {
	agentKind,
	agentTool,
	arr,
	bool,
	defineFacet,
	int,
	obj,
	opt,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingHarness,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	computeCashflow,
	computeCategoryReport,
	computeMonthlyAvg,
	computeNetWorth,
	formatFxPair,
	formatMinor,
	monthBounds,
	todayIso,
} from "./accounting.ts";
import {
	AccountRecordSchema,
	AccountTypeSchema,
	CategoryColorSchema,
	CategoryKindSchema,
	CategoryRecordSchema,
	CurrencyConversionSchema,
	CurrencyKindSchema,
	CurrencyRecordSchema,
	FxRateRecordSchema,
	type LedgerData,
	LedgerDataSchema,
	LedgerKind,
	TransactionRecordSchema,
} from "./contract.ts";

const LEDGER_ID = str();
const LEDGER_FROM = `\`ledger\` from ${agentTool(Workspace.name, "things")} ({ kind: "${agentKind(LedgerKind.name)}" }) or a make's answer`;

const INSTRUCTIONS = `Personal multi-currency double-entry accounting ledger (BloodMoney-compatible).
- Find ledgers with ${agentTool(Workspace.name, "things")}({ kind: "${agentKind(LedgerKind.name)}" }).
- Amounts are plain decimal strings ("42.50", "2180.00"). Dates are YYYY-MM-DD (default today).
- Accounts and categories can be passed by exact id, name, unique partial name, or last4.
- Pass a unique \`idempotencyKey\` on spend, income, and transfer calls so retries never duplicate money movement.
- Cross-currency spends: pass \`amount\` in the currency actually paid (\`currency: "RSD"\` on a USD account) and never pre-convert by hand. The tool converts to the account's currency at the effective FX rate for \`date\` (newest rate with asOf <= date, rounded half away from zero), stores the transaction in the account's currency, prefixes the note with the original amount (do not repeat it), and answers \`conversion\` (formatted from/to amounts, \`rateFormatted\`, \`rateAsOf\`, \`rateSource\`). Tell the person the converted amount and the rate used.
- Cross-currency transfers convert at the stored FX rate for \`date\` unless \`toAmount\` gives the exact received amount; the answer carries \`conversion\` (\`rateSource: "implied"\` when \`toAmount\` is given).
- \`spend\` and \`transfer\` take \`dryRun: true\`: they answer the would-be \`transaction\` (with empty \`id\`) and \`conversion\` without recording anything. Commit by calling again without \`dryRun\` and with the same \`idempotencyKey\`.
- For \`set_balance\`, preview first with \`dryRun: true\` and commit only after the person confirms the delta.
- Voiding (\`void_tx\`) is append-only: it adds a reversal entry on the original date.`;

const toolName = (verb: string) => agentTool(LedgerKind.name, verb);

/**
 * What a session's agent gets from the ledgers it holds: nothing without one, so chats outside the ledger's project
 * carry no ledger tools and no line in their prompt; the write tools only where it may write.
 */
export function ledgerPart(
	things: readonly { readonly granted: ReadonlySet<string> }[],
	{ here }: Pick<SessionObjects, "here">,
) {
	if (things.length === 0) return {};
	const canWrite = things.some((t) => t.granted.has("write"));
	const readTools = [
		statusTool(),
		balancesTool(),
		txListTool(),
		reportCashflowTool(),
		reportCategoryTool(),
		reportMonthlyAvgTool(),
		categoriesListTool(),
		currenciesListTool(),
		fxListTool(),
	];
	const writeTools = [
		makeTool(here),
		spendTool(),
		incomeTool(),
		transferTool(),
		voidTxTool(),
		setBalanceTool(),
		reconcileTool(),
		accountAddTool(),
		accountRenameTool(),
		accountArchiveTool(),
		categoryAddTool(),
		categoryStyleTool(),
		currencyAddTool(),
		currencyRemoveTool(),
		fxSetTool(),
		importSnapshotTool(),
	];
	return {
		description:
			"Ledgers: personal multi-currency double-entry accounting — balances, net worth, spends, incomes, transfers, FX rates and reports.",
		instructions: INSTRUCTIONS,
		tools: canWrite ? [...readTools, ...writeTools] : readTools,
	};
}

export default defineFacet((_host, self) => {
	thingHarness(self, LedgerKind, ledgerPart);
});

async function readLedger(ledger: string, ctx: Parameters<typeof getThingWith>[3]): Promise<LedgerData> {
	const ref = await getThingWith(LedgerKind, ledger as never, "read", ctx);
	return ref.data.value;
}

function makeTool(here: SessionObjects["here"]) {
	return defineTool({
		name: toolName("make"),
		description: `Makes a new Ledger thing in your session, or in a place (${WORKSPACE_FROM}), with optional \`baseCurrency\` (default USD). Answers \`{ ledger }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: str({ min: 1, max: 200 }),
			baseCurrency: opt(str()),
		}),
		structuredOutputSchema: obj({ ledger: LEDGER_ID }),
		execute: async ({ workspace, name, ...input }, _api, context) =>
			answered({
				ledger: await chord((ctx) => makeAsAgents(here, workspace, LedgerKind, { name, input }, ctx), context),
			}),
	});
}

function statusTool() {
	return defineTool({
		name: toolName("status"),
		description: `Reads summary status of a ledger (${LEDGER_FROM}): base currency, today's date, account/category/tx counts, and current net worth.`,
		parameters: obj({ ledger: LEDGER_ID }),
		structuredOutputSchema: obj({
			baseCurrency: str(),
			today: str(),
			accountCount: int(),
			categoryCount: int(),
			txCount: int(),
			netWorthFormatted: str(),
			netWorthBaseMinor: str(),
			assetsBaseMinor: str(),
			liabilitiesBaseMinor: str(),
		}),
		replay: "safe",
		execute: async ({ ledger }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					const today = todayIso();
					const nw = computeNetWorth(data, today);
					const activeTxs = data.transactions.filter((t) => !t.voided && t.kind !== "reversal");
					return {
						baseCurrency: data.baseCurrency,
						today,
						accountCount: data.accounts.filter((a) => !a.archived).length,
						categoryCount: data.categories.filter((c) => !c.archived).length,
						txCount: activeTxs.length,
						netWorthFormatted: formatMinor(
							nw.netWorthBaseMinor,
							nw.baseCurrency.exponent,
							nw.baseCurrency.symbol,
							nw.baseCurrency.code,
						),
						netWorthBaseMinor: nw.netWorthBaseMinor.toString(),
						assetsBaseMinor: nw.assetsBaseMinor.toString(),
						liabilitiesBaseMinor: nw.liabilitiesBaseMinor.toString(),
					};
				}, context),
			),
	});
}

function balancesTool() {
	return defineTool({
		name: toolName("balances"),
		description: `Returns all account balances and net worth for a ledger (${LEDGER_FROM}) as of \`asOf\` (YYYY-MM-DD, default today).`,
		parameters: obj({
			ledger: LEDGER_ID,
			asOf: opt(str()),
			includeArchived: opt(bool()),
		}),
		structuredOutputSchema: obj({
			asOf: str(),
			baseCurrency: str(),
			assetsFormatted: str(),
			liabilitiesFormatted: str(),
			netWorthFormatted: str(),
			netWorthBaseMinor: str(),
			accounts: arr(
				obj({
					id: str(),
					name: str(),
					accountType: AccountTypeSchema,
					currency: str(),
					institution: str(),
					archived: bool(),
					balanceMinor: str(),
					balanceFormatted: str(),
					baseBalanceMinor: str(),
					baseBalanceFormatted: str(),
					lastReconciledAt: str(),
				}),
			),
		}),
		replay: "safe",
		execute: async ({ ledger, asOf, includeArchived }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					const nw = computeNetWorth(data, asOf ?? todayIso());
					const filtered = includeArchived ? nw.accounts : nw.accounts.filter((a) => !a.account.archived);
					return {
						asOf: nw.asOf,
						baseCurrency: nw.baseCurrency.code,
						assetsFormatted: formatMinor(
							nw.assetsBaseMinor,
							nw.baseCurrency.exponent,
							nw.baseCurrency.symbol,
							nw.baseCurrency.code,
						),
						liabilitiesFormatted: formatMinor(
							nw.liabilitiesBaseMinor,
							nw.baseCurrency.exponent,
							nw.baseCurrency.symbol,
							nw.baseCurrency.code,
						),
						netWorthFormatted: formatMinor(
							nw.netWorthBaseMinor,
							nw.baseCurrency.exponent,
							nw.baseCurrency.symbol,
							nw.baseCurrency.code,
						),
						netWorthBaseMinor: nw.netWorthBaseMinor.toString(),
						accounts: filtered.map((a) => ({
							id: a.account.id,
							name: a.account.name,
							accountType: a.account.accountType,
							currency: a.account.currency,
							institution: a.account.institution,
							archived: a.account.archived,
							balanceMinor: a.balanceMinor.toString(),
							balanceFormatted: formatMinor(
								a.balanceMinor,
								a.currency.exponent,
								a.currency.symbol,
								a.currency.code,
							),
							baseBalanceMinor: a.baseBalanceMinor.toString(),
							baseBalanceFormatted: formatMinor(
								a.baseBalanceMinor,
								nw.baseCurrency.exponent,
								nw.baseCurrency.symbol,
								nw.baseCurrency.code,
							),
							lastReconciledAt: a.account.lastReconciledAt,
						})),
					};
				}, context),
			),
	});
}

function spendTool() {
	return defineTool({
		name: toolName("spend"),
		description: `Records a spend transaction on a ledger (${LEDGER_FROM}). Cross-currency: pass \`amount\` in the currency actually paid (\`currency\`, when different from the account's) and never pre-convert — the tool converts to the account's currency at the effective FX rate for \`date\` (newest rate with asOf <= date, rounded half away from zero), stores \`amountMinor\` in the account's currency, prefixes the note with the original amount, and answers \`conversion\` (formatted from/to amounts, \`rateFormatted\`, \`rateAsOf\`, \`rateSource\`; absent when the currencies match). \`dryRun: true\` previews the transaction and conversion without recording anything (its \`id\` is empty); commit by calling again without \`dryRun\` and with the same \`idempotencyKey\`. Pass a unique \`idempotencyKey\`.`,
		parameters: obj({
			ledger: LEDGER_ID,
			account: str(),
			category: opt(str()),
			amount: str(),
			currency: opt(str()),
			payee: opt(str()),
			note: opt(str()),
			date: opt(str()),
			idempotencyKey: opt(str()),
			dryRun: opt(bool()),
		}),
		structuredOutputSchema: obj({
			transaction: TransactionRecordSchema,
			duplicated: bool(),
			dryRun: bool(),
			conversion: opt(CurrencyConversionSchema),
		}),
		execute: async (
			{ ledger, account, category, amount, currency, payee, note, date, idempotencyKey, dryRun },
			_api,
			context,
		) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.recordSpend(
						{
							accountId: account,
							...(category !== undefined ? { categoryId: category } : {}),
							amount,
							...(currency !== undefined ? { currency } : {}),
							...(payee !== undefined ? { payee } : {}),
							...(note !== undefined ? { note } : {}),
							...(date !== undefined ? { date } : {}),
							actor: "agent",
							...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
							...(dryRun !== undefined ? { dryRun } : {}),
						},
						ctx,
					);
				}, context),
			),
	});
}

function incomeTool() {
	return defineTool({
		name: toolName("income"),
		description: `Records an income transaction on a ledger (${LEDGER_FROM}). Pass a unique \`idempotencyKey\`.`,
		parameters: obj({
			ledger: LEDGER_ID,
			account: str(),
			category: opt(str()),
			amount: str(),
			currency: opt(str()),
			payee: opt(str()),
			note: opt(str()),
			date: opt(str()),
			idempotencyKey: opt(str()),
		}),
		structuredOutputSchema: obj({ transaction: TransactionRecordSchema, duplicated: bool() }),
		execute: async (
			{ ledger, account, category, amount, currency, payee, note, date, idempotencyKey },
			_api,
			context,
		) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.recordIncome(
						{
							accountId: account,
							...(category !== undefined ? { categoryId: category } : {}),
							amount,
							...(currency !== undefined ? { currency } : {}),
							...(payee !== undefined ? { payee } : {}),
							...(note !== undefined ? { note } : {}),
							...(date !== undefined ? { date } : {}),
							actor: "agent",
							...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
						},
						ctx,
					);
				}, context),
			),
	});
}

function transferTool() {
	return defineTool({
		name: toolName("transfer"),
		description: `Records a transfer between two distinct accounts on a ledger (${LEDGER_FROM}). For cross-currency transfers, pass \`toAmount\` if you know the exact received amount; otherwise converts at the stored FX rate for \`date\`. Answers \`conversion\` when the account currencies differ (with the implied rate and \`rateSource: "implied"\` when \`toAmount\` is given). \`dryRun: true\` previews the transaction and conversion without recording anything (its \`id\` is empty); commit by calling again without \`dryRun\`. Pass a unique \`idempotencyKey\`.`,
		parameters: obj({
			ledger: LEDGER_ID,
			fromAccount: str(),
			toAccount: str(),
			amount: str(),
			toAmount: opt(str()),
			payee: opt(str()),
			note: opt(str()),
			date: opt(str()),
			idempotencyKey: opt(str()),
			dryRun: opt(bool()),
		}),
		structuredOutputSchema: obj({
			transaction: TransactionRecordSchema,
			duplicated: bool(),
			dryRun: bool(),
			conversion: opt(CurrencyConversionSchema),
		}),
		execute: async (
			{ ledger, fromAccount, toAccount, amount, toAmount, payee, note, date, idempotencyKey, dryRun },
			_api,
			context,
		) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.recordTransfer(
						{
							fromAccountId: fromAccount,
							toAccountId: toAccount,
							amount,
							...(toAmount !== undefined ? { toAmount } : {}),
							...(payee !== undefined ? { payee } : {}),
							...(note !== undefined ? { note } : {}),
							...(date !== undefined ? { date } : {}),
							actor: "agent",
							...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
							...(dryRun !== undefined ? { dryRun } : {}),
						},
						ctx,
					);
				}, context),
			),
	});
}

function voidTxTool() {
	return defineTool({
		name: toolName("void-tx"),
		description: `Voids a transaction on a ledger (${LEDGER_FROM}) by appending an opposite reversal entry on the same date. Pass transaction \`id\` or sequence number.`,
		parameters: obj({
			ledger: LEDGER_ID,
			txId: str(),
			note: opt(str()),
		}),
		structuredOutputSchema: obj({ reversal: TransactionRecordSchema, voidedTxId: str() }),
		execute: async ({ ledger, txId, note }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.voidTx({ txId, ...(note !== undefined ? { note } : {}), actor: "agent" }, ctx);
				}, context),
			),
	});
}

function setBalanceTool() {
	return defineTool({
		name: toolName("set-balance"),
		description: `Sets an account's balance as of \`date\` (default today) by recording a snapshot and a labeled equity balance adjustment (never counts as spending). Always preview first with \`dryRun: true\`.`,
		parameters: obj({
			ledger: LEDGER_ID,
			account: str(),
			target: str(),
			date: opt(str()),
			note: opt(str()),
			dryRun: opt(bool()),
		}),
		structuredOutputSchema: obj({
			currentMinor: str(),
			targetMinor: str(),
			deltaMinor: str(),
			currency: str(),
			exponent: int(),
			symbol: str(),
			dryRun: bool(),
			adjustmentTx: opt(TransactionRecordSchema),
		}),
		execute: async ({ ledger, account, target, date, note, dryRun }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.setBalance(
						{
							accountId: account,
							target,
							...(date !== undefined ? { date } : {}),
							...(note !== undefined ? { note } : {}),
							actor: "agent",
							...(dryRun !== undefined ? { dryRun } : {}),
						},
						ctx,
					);
				}, context),
			),
	});
}

function reconcileTool() {
	return defineTool({
		name: toolName("reconcile"),
		description: `Strictly compares an account's book balance up to \`date\` against \`target\`. Marks entries reconciled only on exact match; never adjusts.`,
		parameters: obj({
			ledger: LEDGER_ID,
			account: str(),
			target: str(),
			date: opt(str()),
		}),
		structuredOutputSchema: obj({
			matched: bool(),
			bookMinor: str(),
			targetMinor: str(),
			diffMinor: str(),
			currency: str(),
			exponent: int(),
			symbol: str(),
			reconciledCount: int(),
		}),
		execute: async ({ ledger, account, target, date }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.reconcileBalance(
						{ accountId: account, target, ...(date !== undefined ? { date } : {}) },
						ctx,
					);
				}, context),
			),
	});
}

function txListTool() {
	return defineTool({
		name: toolName("tx-list"),
		description: `Lists and filters transactions in a ledger (${LEDGER_FROM}), newest first.`,
		parameters: obj({
			ledger: LEDGER_ID,
			search: opt(str()),
			account: opt(str()),
			category: opt(str()),
			kind: opt(str()),
			from: opt(str()),
			to: opt(str()),
			includeVoided: opt(bool()),
			limit: opt(int({ min: 1, max: 500 })),
		}),
		structuredOutputSchema: obj({
			total: int(),
			transactions: arr(
				obj({
					id: str(),
					seq: int(),
					date: str(),
					kind: str(),
					amountMinor: str(),
					currency: str(),
					baseAmountMinor: str(),
					accountName: str(),
					toAccountName: str(),
					categoryName: str(),
					payee: str(),
					note: str(),
					voided: bool(),
					reconciled: bool(),
				}),
			),
		}),
		replay: "safe",
		execute: async ({ ledger, search, account, category, kind, from, to, includeVoided, limit }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					const acctMap = new Map(data.accounts.map((a) => [a.id, a.name]));
					const catMap = new Map(data.categories.map((c) => [c.id, c.name]));
					const q = search?.trim().toLowerCase() ?? "";
					const acctQ = account?.trim().toLowerCase() ?? "";
					const catQ = category?.trim().toLowerCase() ?? "";

					const rows = data.transactions
						.filter((t) => {
							if (!includeVoided && (t.voided || t.kind === "reversal")) return false;
							if (kind && t.kind !== kind) return false;
							if (from && t.date < from) return false;
							if (to && t.date > to) return false;
							const aName = acctMap.get(t.accountId) ?? "";
							const toName = acctMap.get(t.toAccountId) ?? "";
							const cName = catMap.get(t.categoryId) ?? "";
							if (
								acctQ &&
								t.accountId !== account &&
								t.toAccountId !== account &&
								!aName.toLowerCase().includes(acctQ) &&
								!toName.toLowerCase().includes(acctQ)
							) {
								return false;
							}
							if (catQ && t.categoryId !== category && !cName.toLowerCase().includes(catQ)) return false;
							if (q) {
								const hay = `${t.payee} ${t.note} ${aName} ${toName} ${cName}`.toLowerCase();
								if (!hay.includes(q)) return false;
							}
							return true;
						})
						.sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.seq - a.seq));

					const max = limit ?? 50;
					return {
						total: rows.length,
						transactions: rows.slice(0, max).map((t) => ({
							id: t.id,
							seq: t.seq,
							date: t.date,
							kind: t.kind,
							amountMinor: t.amountMinor,
							currency: t.currency,
							baseAmountMinor: t.baseAmountMinor,
							accountName: acctMap.get(t.accountId) ?? "",
							toAccountName: acctMap.get(t.toAccountId) ?? "",
							categoryName: catMap.get(t.categoryId) ?? "",
							payee: t.payee,
							note: t.note,
							voided: t.voided,
							reconciled: t.reconciled,
						})),
					};
				}, context),
			),
	});
}

function reportCashflowTool() {
	return defineTool({
		name: toolName("report-cashflow"),
		description: `Computes income, expenses, net cashflow, and adjustments for a date range (defaults to current calendar month). Excludes transfers and voided entries.`,
		parameters: obj({ ledger: LEDGER_ID, from: opt(str()), to: opt(str()) }),
		structuredOutputSchema: obj({
			from: str(),
			to: str(),
			baseCurrency: str(),
			incomeMinor: str(),
			expenseMinor: str(),
			netMinor: str(),
			adjustmentMinor: str(),
			incomeFormatted: str(),
			expenseFormatted: str(),
			netFormatted: str(),
			txCount: int(),
		}),
		replay: "safe",
		execute: async ({ ledger, from, to }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					const bounds = monthBounds(todayIso());
					const r = computeCashflow(data, from ?? bounds.from, to ?? bounds.to);
					const c = r.baseCurrency;
					return {
						from: r.from,
						to: r.to,
						baseCurrency: c.code,
						incomeMinor: r.incomeMinor.toString(),
						expenseMinor: r.expenseMinor.toString(),
						netMinor: r.netMinor.toString(),
						adjustmentMinor: r.adjustmentMinor.toString(),
						incomeFormatted: formatMinor(r.incomeMinor, c.exponent, c.symbol, c.code),
						expenseFormatted: formatMinor(r.expenseMinor, c.exponent, c.symbol, c.code),
						netFormatted: formatMinor(r.netMinor, c.exponent, c.symbol, c.code, { showPlus: true }),
						txCount: r.txCount,
					};
				}, context),
			),
	});
}

function reportCategoryTool() {
	return defineTool({
		name: toolName("report-category"),
		description: `Computes spending or income totals by category for a date range (defaults to current calendar month).`,
		parameters: obj({
			ledger: LEDGER_ID,
			kind: opt(CategoryKindSchema),
			from: opt(str()),
			to: opt(str()),
		}),
		structuredOutputSchema: obj({
			from: str(),
			to: str(),
			kind: CategoryKindSchema,
			baseCurrency: str(),
			totalMinor: str(),
			totalFormatted: str(),
			rows: arr(
				obj({
					categoryId: str(),
					categoryName: str(),
					groupName: str(),
					amountMinor: str(),
					amountFormatted: str(),
					shareBps: int(),
					txCount: int(),
				}),
			),
		}),
		replay: "safe",
		execute: async ({ ledger, kind, from, to }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					const bounds = monthBounds(todayIso());
					const r = computeCategoryReport(data, kind ?? "expense", from ?? bounds.from, to ?? bounds.to);
					const c = r.baseCurrency;
					return {
						from: r.from,
						to: r.to,
						kind: r.kind,
						baseCurrency: c.code,
						totalMinor: r.totalMinor.toString(),
						totalFormatted: formatMinor(r.totalMinor, c.exponent, c.symbol, c.code),
						rows: r.rows.map((row) => ({
							categoryId: row.category.id,
							categoryName: row.category.name,
							groupName: row.category.groupName,
							amountMinor: row.amountMinor.toString(),
							amountFormatted: formatMinor(row.amountMinor, c.exponent, c.symbol, c.code),
							shareBps: row.shareBps,
							txCount: row.txCount,
						})),
					};
				}, context),
			),
	});
}

function reportMonthlyAvgTool() {
	return defineTool({
		name: toolName("report-monthly-avg"),
		description: `Computes average monthly spend and income over finished months (up to 12; falls back to current month with \`partial: true\`).`,
		parameters: obj({ ledger: LEDGER_ID }),
		structuredOutputSchema: obj({
			fromMonth: str(),
			toMonth: str(),
			partial: bool(),
			monthsCounted: int(),
			baseCurrency: str(),
			avgMonthlyExpenseFormatted: str(),
			avgMonthlyIncomeFormatted: str(),
		}),
		replay: "safe",
		execute: async ({ ledger }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					const r = computeMonthlyAvg(data, todayIso());
					const c = r.baseCurrency;
					return {
						fromMonth: r.fromMonth,
						toMonth: r.toMonth,
						partial: r.partial,
						monthsCounted: r.monthsCounted,
						baseCurrency: c.code,
						avgMonthlyExpenseFormatted: formatMinor(r.avgMonthlyExpenseMinor, c.exponent, c.symbol, c.code),
						avgMonthlyIncomeFormatted: formatMinor(r.avgMonthlyIncomeMinor, c.exponent, c.symbol, c.code),
					};
				}, context),
			),
	});
}

function accountAddTool() {
	return defineTool({
		name: toolName("account-add"),
		description: `Adds a new asset or liability account to a ledger (${LEDGER_FROM}), optionally with an \`openingBalance\`.`,
		parameters: obj({
			ledger: LEDGER_ID,
			name: str(),
			accountType: AccountTypeSchema,
			currency: str(),
			institution: opt(str()),
			last4: opt(str()),
			openingBalance: opt(str()),
			date: opt(str()),
		}),
		structuredOutputSchema: obj({ account: AccountRecordSchema, openingTx: opt(TransactionRecordSchema) }),
		execute: async ({ ledger, ...rest }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.addAccount({ ...rest, actor: "agent" }, ctx);
				}, context),
			),
	});
}

function accountRenameTool() {
	return defineTool({
		name: toolName("account-rename"),
		description: `Renames an existing account while preserving its ID, balance, and history.`,
		parameters: obj({ ledger: LEDGER_ID, account: str(), name: str() }),
		structuredOutputSchema: obj({ account: AccountRecordSchema }),
		execute: async ({ ledger, account, name }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.renameAccount({ accountId: account, name }, ctx);
				}, context),
			),
	});
}

function accountArchiveTool() {
	return defineTool({
		name: toolName("account-archive"),
		description: `Archives or restores an account in a ledger (${LEDGER_FROM}). Archived accounts remain in net worth and history.`,
		parameters: obj({ ledger: LEDGER_ID, account: str(), archived: bool() }),
		structuredOutputSchema: obj({ account: AccountRecordSchema }),
		execute: async ({ ledger, account, archived }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.setAccountArchived({ accountId: account, archived }, ctx);
				}, context),
			),
	});
}

function categoriesListTool() {
	return defineTool({
		name: toolName("categories-list"),
		description: `Lists categories in a ledger (${LEDGER_FROM}), optionally filtered by \`kind\` ("expense" | "income").`,
		parameters: obj({ ledger: LEDGER_ID, kind: opt(CategoryKindSchema) }),
		structuredOutputSchema: obj({ categories: arr(CategoryRecordSchema) }),
		replay: "safe",
		execute: async ({ ledger, kind }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					return {
						categories: kind ? data.categories.filter((c) => c.kind === kind) : data.categories,
					};
				}, context),
			),
	});
}

function categoryAddTool() {
	return defineTool({
		name: toolName("category-add"),
		description: `Adds a new expense or income category to a ledger (${LEDGER_FROM}).`,
		parameters: obj({
			ledger: LEDGER_ID,
			name: str(),
			kind: CategoryKindSchema,
			groupName: opt(str()),
			icon: opt(str()),
			color: opt(CategoryColorSchema),
		}),
		structuredOutputSchema: obj({ category: CategoryRecordSchema }),
		execute: async ({ ledger, ...rest }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.addCategory(rest, ctx);
				}, context),
			),
	});
}

function categoryStyleTool() {
	return defineTool({
		name: toolName("category-style"),
		description: `Updates a category's icon, color, groupName, or name in a ledger (${LEDGER_FROM}).`,
		parameters: obj({
			ledger: LEDGER_ID,
			category: str(),
			name: opt(str()),
			groupName: opt(str()),
			icon: opt(str()),
			color: opt(CategoryColorSchema),
		}),
		structuredOutputSchema: obj({ category: CategoryRecordSchema }),
		execute: async ({ ledger, category, ...rest }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.styleCategory({ categoryId: category, ...rest }, ctx);
				}, context),
			),
	});
}

function currenciesListTool() {
	return defineTool({
		name: toolName("currencies-list"),
		description: `Lists all currencies configured in a ledger (${LEDGER_FROM}).`,
		parameters: obj({ ledger: LEDGER_ID }),
		structuredOutputSchema: obj({ baseCurrency: str(), currencies: arr(CurrencyRecordSchema) }),
		replay: "safe",
		execute: async ({ ledger }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					return { baseCurrency: data.baseCurrency, currencies: data.currencies };
				}, context),
			),
	});
}

function currencyAddTool() {
	return defineTool({
		name: toolName("currency-add"),
		description: `Adds a currency to a ledger (${LEDGER_FROM}).`,
		parameters: obj({
			ledger: LEDGER_ID,
			code: str(),
			name: str(),
			symbol: str(),
			exponent: int({ min: 0, max: 10 }),
			kind: CurrencyKindSchema,
		}),
		structuredOutputSchema: obj({ currency: CurrencyRecordSchema }),
		execute: async ({ ledger, ...rest }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.addCurrency(rest, ctx);
				}, context),
			),
	});
}

function currencyRemoveTool() {
	return defineTool({
		name: toolName("currency-remove"),
		description: `Removes an unused non-base currency and its FX rates from a ledger (${LEDGER_FROM}).`,
		parameters: obj({ ledger: LEDGER_ID, code: str() }),
		structuredOutputSchema: obj({ removed: bool() }),
		execute: async ({ ledger, code }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.removeCurrency({ code }, ctx);
				}, context),
			),
	});
}

function fxListTool() {
	return defineTool({
		name: toolName("fx-list"),
		description: `Lists all exchange rates in a ledger (${LEDGER_FROM}).`,
		parameters: obj({ ledger: LEDGER_ID }),
		structuredOutputSchema: obj({
			baseCurrency: str(),
			rates: arr(
				obj({
					id: str(),
					quoteCurrency: str(),
					rateNum: str(),
					rateDen: str(),
					asOf: str(),
					source: str(),
					formatted: str(),
				}),
			),
		}),
		replay: "safe",
		execute: async ({ ledger }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const data = await readLedger(ledger, ctx);
					return {
						baseCurrency: data.baseCurrency,
						rates: data.fxRates.map((r) => ({
							...r,
							formatted: formatFxPair(r.quoteCurrency, data.baseCurrency, BigInt(r.rateNum), BigInt(r.rateDen)),
						})),
					};
				}, context),
			),
	});
}

function fxSetTool() {
	return defineTool({
		name: toolName("fx-set"),
		description: `Sets an exchange rate on a ledger (${LEDGER_FROM}): 1 CODE = RATE in base currency (e.g. "1.08" or "1/109").`,
		parameters: obj({
			ledger: LEDGER_ID,
			code: str(),
			rate: str(),
			asOf: opt(str()),
		}),
		structuredOutputSchema: obj({ fxRate: FxRateRecordSchema }),
		execute: async ({ ledger, code, rate, asOf }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.setFxRate({ code, rate, ...(asOf !== undefined ? { asOf } : {}), source: "agent" }, ctx);
				}, context),
			),
	});
}

function importSnapshotTool() {
	return defineTool({
		name: toolName("import-snapshot"),
		description: `Imports a complete ledger snapshot (currencies, FX rates, accounts, categories, transactions) into a ledger (${LEDGER_FROM}). Used for migrating an existing BloodMoney ledger.`,
		parameters: obj({ ledger: LEDGER_ID, data: LedgerDataSchema }),
		structuredOutputSchema: obj({
			accounts: int(),
			currencies: int(),
			fxRates: int(),
			categories: int(),
			transactions: int(),
		}),
		execute: async ({ ledger, data }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const ref = await getThingWith(LedgerKind, ledger as never, "write", ctx);
					return ref.importSnapshot({ data }, ctx);
				}, context),
			),
	});
}
