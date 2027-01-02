// Unit tests for exact BigInt multi-currency accounting, FX conversion, voiding, reconciliation, and reports.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	applyAddAccount,
	applyAddCurrency,
	applyReconcileBalance,
	applyRecordIncome,
	applyRecordSpend,
	applyRecordTransfer,
	applyRemoveCurrency,
	applySetBalance,
	applySetFxRate,
	applyVoidTx,
	computeCashflow,
	computeCategoryReport,
	computeMonthlyAvg,
	computeNetWorth,
	createDefaultLedgerData,
	formatFxPair,
	formatMinor,
	parseDecimalToMinor,
	parseRateToFraction,
} from "../accounting.ts";

describe("parsing & formatting", () => {
	it("parses exact decimals and rejects precision overflow", () => {
		assert.equal(parseDecimalToMinor("42.50", 2), 4250n);
		assert.equal(parseDecimalToMinor("1,234.50", 2), 123450n);
		assert.equal(parseDecimalToMinor("1 234,50", 2), 123450n);
		assert.equal(parseDecimalToMinor("0.04748588", 8), 4748588n);
		assert.throws(() => parseDecimalToMinor("10.123", 2), /too many decimal/);
		assert.throws(() => parseDecimalToMinor("1,234", 8), /Ambiguous/);
	});

	it("parses rates and formats weak currencies naturally", () => {
		const f1 = parseRateToFraction("1/109");
		assert.equal(f1.num, 1n);
		assert.equal(f1.den, 109n);
		assert.equal(formatFxPair("RSD", "USD", 100n, 11023n), "1 USD = 110.23 RSD");
		assert.equal(formatFxPair("EUR", "USD", 5339n, 5000n), "1 EUR = 1.0678 USD");
	});

	it("formats prefix and suffix currencies with tabular signs", () => {
		assert.equal(formatMinor(10677603n, 2, "$", "USD"), "$106,776.03");
		assert.equal(formatMinor(-1881n, 2, "USDT", "USDT"), "-18.81 USDT");
		assert.equal(formatMinor(740000n, 2, "€", "EUR", { showPlus: true }), "+€7,400.00");
		assert.equal(formatMinor(4748588n, 8, "₿", "BTC"), "₿0.04748588");
	});
});

describe("double-entry multi-currency ledger", () => {
	it("computes multi-currency net worth, cross-currency spend, transfers, voiding, balance set & reconcile", () => {
		let data = createDefaultLedgerData("USD");
		data = applySetFxRate(data, { code: "EUR", rate: "5339/5000", asOf: "2026-12-01", source: "manual" }).next;
		data = applySetFxRate(data, { code: "RSD", rate: "100/11023", asOf: "2026-12-01", source: "manual" }).next;

		const eurRes = applyAddAccount(data, {
			name: "Bank EUR",
			accountType: "asset",
			currency: "EUR",
			openingBalance: "1000.00",
			date: "2026-12-01",
		});
		data = eurRes.next;

		const cardRes = applyAddAccount(data, {
			name: "Credit Card",
			accountType: "liability",
			currency: "USD",
			openingBalance: "100.00",
			date: "2026-12-01",
		});
		data = cardRes.next;

		// Cross-currency spend: 1102.30 RSD on USD credit card (= $10.00)
		const spendRes = applyRecordSpend(data, {
			accountId: cardRes.account.id,
			categoryId: "Dining",
			amount: "1102.30",
			currency: "RSD",
			payee: "Belgrade Bistro",
			date: "2026-12-10",
			idempotencyKey: "spend-1",
		});
		data = spendRes.next;
		assert.equal(spendRes.transaction.amountMinor, "1000");
		assert.equal(spendRes.transaction.currency, "USD");
		assert.match(spendRes.transaction.note, /1,102\.30 RSD/);

		// Idempotency returns same tx
		const dup = applyRecordSpend(data, {
			accountId: cardRes.account.id,
			categoryId: "Dining",
			amount: "1102.30",
			currency: "RSD",
			payee: "Belgrade Bistro",
			date: "2026-12-10",
			idempotencyKey: "spend-1",
		});
		assert.equal(dup.duplicated, true);
		assert.equal(dup.transaction.id, spendRes.transaction.id);

		// Income on EUR account
		data = applyRecordIncome(data, {
			accountId: eurRes.account.id,
			categoryId: "Salary",
			amount: "500.00",
			payee: "Acme",
			date: "2026-12-15",
		}).next;

		// Transfer EUR -> pay off Credit Card ($110.00)
		const xfer = applyRecordTransfer(data, {
			fromAccountId: eurRes.account.id,
			toAccountId: cardRes.account.id,
			amount: "100.00",
			toAmount: "110.00",
			date: "2026-12-20",
		});
		data = xfer.next;

		// Credit card balance is now $0.00 owed! Bank EUR is €1,400.00
		const nw = computeNetWorth(data, "2026-12-31");
		assert.equal(nw.liabilitiesBaseMinor, 0n);
		// 1400 * 5339 / 5000 = 1494.92 USD -> 149492
		assert.equal(nw.assetsBaseMinor, 149492n);
		assert.equal(nw.netWorthBaseMinor, 149492n);

		// Reconcile Credit Card at 0.00 succeeds
		const rec = applyReconcileBalance(data, {
			accountId: cardRes.account.id,
			target: "0.00",
			date: "2026-12-31",
		});
		assert.equal(rec.matched, true);
		data = rec.next;

		// Balance set adds equity adjustment, excluded from cashflow spending
		const adj = applySetBalance(data, {
			accountId: eurRes.account.id,
			target: "1450.00",
			date: "2026-12-25",
			note: "interest check",
		});
		assert.equal(adj.deltaMinor, 5000n);
		data = adj.next;

		const cf = computeCashflow(data, "2026-12-01", "2026-12-31");
		assert.equal(cf.expenseMinor, 1000n);
		assert.equal(cf.incomeMinor, 53390n);
		assert.equal(cf.txCount, 2);

		const catRep = computeCategoryReport(data, "expense", "2026-12-01", "2026-12-31");
		assert.equal(catRep.totalMinor, 1000n);
		assert.equal(catRep.rows[0].category.name, "Dining");

		const avg = computeMonthlyAvg(data, "2026-12-31");
		assert.equal(avg.partial, true);
		assert.equal(avg.avgMonthlyExpenseMinor, 1000n);

		// Void spend reverses it on the same date
		data = applyVoidTx(data, { txId: spendRes.transaction.id, note: "duplicate" }).next;
		const cfAfterVoid = computeCashflow(data, "2026-12-01", "2026-12-31");
		assert.equal(cfAfterVoid.expenseMinor, 0n);

		// Currency removal works for unused currency, refuses used currency
		data = applyAddCurrency(data, { code: "TRY", name: "Turkish Lira", symbol: "₺", exponent: 2, kind: "fiat" }).next;
		data = applyRemoveCurrency(data, "TRY");
		assert.throws(() => applyRemoveCurrency(data, "EUR"), /accounts use it/);
	});

	it("answers the conversion on cross-currency spends and transfers, and previews with dryRun", () => {
		let data = createDefaultLedgerData("USD");
		data = applySetFxRate(data, { code: "EUR", rate: "5339/5000", asOf: "2026-12-01", source: "manual" }).next;
		data = applySetFxRate(data, { code: "RSD", rate: "100/11023", asOf: "2026-12-01", source: "manual" }).next;
		const usd = applyAddAccount(data, {
			name: "Card USD",
			accountType: "asset",
			currency: "USD",
			openingBalance: "100.00",
			date: "2026-12-01",
		});
		data = usd.next;
		const eur = applyAddAccount(data, {
			name: "Bank EUR",
			accountType: "asset",
			currency: "EUR",
			openingBalance: "1000.00",
			date: "2026-12-01",
		});
		data = eur.next;

		// 1,102.30 RSD on the USD card = $10.00 at the manual RSD rate
		const spend = applyRecordSpend(data, {
			accountId: usd.account.id,
			categoryId: "Dining",
			amount: "1102.30",
			currency: "RSD",
			payee: "Belgrade Bistro",
			date: "2026-12-10",
		});
		assert.deepEqual(spend.conversion, {
			fromCurrency: "RSD",
			fromAmountMinor: "110230",
			fromAmountFormatted: "1,102.30 RSD",
			toCurrency: "USD",
			toAmountMinor: "1000",
			toAmountFormatted: "$10.00",
			rateFormatted: "1 USD = 110.23 RSD",
			rateAsOf: "2026-12-01",
			rateSource: "manual",
		});
		assert.equal(spend.dryRun, false);
		data = spend.next;

		// Same-currency spend answers no conversion
		const plain = applyRecordSpend(data, {
			accountId: usd.account.id,
			categoryId: "Dining",
			amount: "5.00",
			payee: "Kiosk",
			date: "2026-12-10",
		});
		assert.equal(plain.conversion, undefined);

		// dryRun previews the transaction and conversion without recording anything
		const before = data.transactions.length;
		const preview = applyRecordSpend(data, {
			accountId: usd.account.id,
			categoryId: "Dining",
			amount: "2204.60",
			currency: "RSD",
			payee: "Belgrade Bistro",
			date: "2026-12-10",
			dryRun: true,
		});
		assert.equal(preview.dryRun, true);
		assert.equal(preview.next, data);
		assert.equal(preview.next.transactions.length, before);
		assert.equal(preview.transaction.id, "");
		assert.equal(preview.transaction.amountMinor, "2000");
		assert.equal(preview.conversion?.fromAmountFormatted, "2,204.60 RSD");
		assert.equal(preview.conversion?.rateFormatted, "1 USD = 110.23 RSD");

		// Transfer without toAmount: converts at the stored FX rate
		const auto = applyRecordTransfer(data, {
			fromAccountId: eur.account.id,
			toAccountId: usd.account.id,
			amount: "100.00",
			date: "2026-12-20",
			dryRun: true,
		});
		assert.equal(auto.dryRun, true);
		assert.equal(auto.next, data);
		assert.equal(auto.transaction.toAmountMinor, "10678");
		assert.equal(auto.conversion?.rateFormatted, "1 EUR = 1.0678 USD");
		assert.equal(auto.conversion?.rateSource, "manual");
		assert.equal(auto.conversion?.rateAsOf, "2026-12-01");

		// Transfer with toAmount: the implied rate is reported
		const given = applyRecordTransfer(data, {
			fromAccountId: eur.account.id,
			toAccountId: usd.account.id,
			amount: "100.00",
			toAmount: "110.00",
			date: "2026-12-20",
			dryRun: true,
		});
		assert.equal(given.conversion?.rateFormatted, "1 EUR = 1.10 USD");
		assert.equal(given.conversion?.rateSource, "implied");
		assert.equal(given.conversion?.rateAsOf, "2026-12-20");
	});
});
