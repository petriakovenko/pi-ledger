// Market rates: quotes from the two services (faked), converted and recorded in a ledger.
import assert from "node:assert/strict";
import { it } from "node:test";
import { createDefaultLedgerData, getEffectiveFxRate } from "../accounting.ts";
import type { CurrencyRecord, LedgerData } from "../contract.ts";
import { applyUsdQuotes, fetchUsdQuotes } from "../market-rates.ts";

const currency = (code: string, kind: "fiat" | "crypto"): CurrencyRecord => ({
	code,
	name: code,
	symbol: code,
	exponent: 2,
	kind,
});
const CURRENCIES = [
	currency("USD", "fiat"),
	currency("EUR", "fiat"),
	currency("RSD", "fiat"),
	currency("USDT", "crypto"),
	currency("BTC", "crypto"),
	currency("GRAM", "crypto"),
	currency("ODD", "crypto"),
];
const ledger = (base = "USD"): LedgerData => ({
	...createDefaultLedgerData(base),
	currencies: CURRENCIES,
	fxRates: [{ id: "old", quoteCurrency: "RSD", rateNum: "1", rateDen: "109", asOf: "2026-12-24", source: "manual" }],
});

const services =
	(down: "fiat" | "crypto" | "both" | "none" = "none") =>
	async (url: string) => {
		const fiat = url.includes("er-api");
		if (down === "both" || down === (fiat ? "fiat" : "crypto")) return new Response("busy", { status: 429 });
		return Response.json(
			fiat
				? { rates: { USD: 1, EUR: 0.8, RSD: 110.5, ODD: 3 } }
				: { bitcoin: { usd: 50000.5 }, "the-open-network": { usd: 0.7 } },
		);
	};
const rate = (data: LedgerData, code: string, asOf = "2027-01-01") => {
	const { num, den } = getEffectiveFxRate(data, code, asOf);
	return `${num}/${den}`;
};

it("records fiat and crypto rates in USD and keeps the history and unknown currencies", async () => {
	const res = applyUsdQuotes(ledger(), await fetchUsdQuotes(CURRENCIES, undefined, services()), "2027-01-01");
	assert.deepEqual(res.updated, ["EUR", "RSD", "USDT", "BTC", "GRAM"]);
	assert.deepEqual(res.missing, ["ODD"]);
	assert.equal(rate(res.next, "EUR"), "5/4");
	assert.equal(rate(res.next, "RSD"), "2/221");
	assert.equal(rate(res.next, "USDT"), "1/1");
	assert.equal(rate(res.next, "BTC"), "100001/2");
	assert.equal(rate(res.next, "GRAM"), "7/10");
	assert.equal(rate(res.next, "RSD", "2026-12-31"), "1/109");
});

it("converts through the base currency when it is not USD", async () => {
	const res = applyUsdQuotes(ledger("EUR"), await fetchUsdQuotes(CURRENCIES, undefined, services()), "2027-01-01");
	assert.equal(rate(res.next, "USD"), "4/5");
	assert.equal(rate(res.next, "GRAM"), "14/25");
});

it("updates what one service answers while the other is down", async () => {
	const noCrypto = applyUsdQuotes(ledger(), await fetchUsdQuotes(CURRENCIES, undefined, services("crypto")));
	assert.deepEqual(noCrypto.updated, ["EUR", "RSD", "USDT"]);
	const noFiat = applyUsdQuotes(ledger(), await fetchUsdQuotes(CURRENCIES, undefined, services("fiat")));
	assert.deepEqual(noFiat.missing, ["EUR", "RSD", "ODD"]);
});

it("changes nothing when both services are down, or the base currency has no quote", async () => {
	for (const [base, down] of [
		["USD", "both"],
		["EUR", "fiat"],
	] as const) {
		const data = ledger(base);
		const res = applyUsdQuotes(data, await fetchUsdQuotes(CURRENCIES, undefined, services(down)));
		assert.deepEqual(res.updated, []);
		assert.equal(res.next, data);
	}
});
