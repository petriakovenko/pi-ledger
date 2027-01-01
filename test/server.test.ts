// Server tests for `petriakovenko.ledger.ledger`: permissions (Participant writes, Viewer reads) and live reactive state.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { computeNetWorth, getLatestFxRate } from "../accounting.ts";
import { LedgerKind } from "../contract.ts";
import { ledgerPlugin } from "../plugin.ts";
import ledgerServer from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof LedgerKind>;
beforeEach(async () => {
	k = await kindServer({ name: ledgerPlugin.name, root: ROOT, server: ledgerServer }, LedgerKind, context);
});
afterEach(() => k.close());

it("records accounts, spends, incomes, and updates live state for a Participant", async () => {
	const ann = await k.person("Ann");
	const ledger = await k.thingIn(k.pi);
	await k.role(k.pi, ledger, { kind: "person", person: ann.person }, "participant");

	await k.holding(ann, k.pi, ledger, async (ref, ctx) => {
		const { account } = await ref.addAccount!(
			{ name: "Checking", accountType: "asset", currency: "USD", openingBalance: "1000.00", date: "2026-12-01" },
			ctx,
		);
		await ref.recordSpend!(
			{ accountId: account.id, categoryId: "Groceries", amount: "42.50", payee: "Market", date: "2026-12-10" },
			ctx,
		);
		await until(
			ref.data!,
			(d) => d.accounts.length === 1 && d.transactions.length === 2,
			within("ledger state", ctx),
		);
		const nw = computeNetWorth(ref.data!.value, "2026-12-31");
		assert.equal(nw.netWorthBaseMinor, 95750n);
	});
});

/** Answers the two rate services; every other request goes through. */
function fakeRateServices(t: TestContext): void {
	const real = globalThis.fetch;
	t.mock.method(globalThis, "fetch", (input: string | URL | Request, init?: RequestInit) => {
		const url = input instanceof Request ? input.url : String(input);
		if (url.includes("open.er-api.com"))
			return Promise.resolve(Response.json({ rates: { USD: 1, EUR: 0.8, GBP: 0.5, RSD: 110.5 } }));
		if (url.includes("api.coingecko.com"))
			return Promise.resolve(Response.json({ bitcoin: { usd: 50000 }, ethereum: { usd: 1600 } }));
		return real(input, init);
	});
}

it("refreshes the rates for a Participant", async (t) => {
	fakeRateServices(t);
	const ann = await k.person("Ann");
	const ledger = await k.thingIn(k.pi);
	await k.role(k.pi, ledger, { kind: "person", person: ann.person }, "participant");

	await k.holding(ann, k.pi, ledger, async (ref, ctx) => {
		const { updated, missing } = await ref.refreshFxRates!({}, ctx);
		assert.deepEqual(missing, []);
		assert.ok(updated.includes("RSD") && updated.includes("BTC"), updated.join());
		await until(ref.data!, (d) => getLatestFxRate(d, "RSD")?.source === "auto", within("new rate", ctx));
		const rsd = getLatestFxRate(ref.data!.value, "RSD");
		assert.equal(`${rsd?.rateNum}/${rsd?.rateDen}`, "2/221");
	});
});

it("lets a Viewer read the ledger, not record transactions", async () => {
	const ann = await k.person("Ann");
	const ledger = await k.thingIn(k.pi);
	await k.role(k.pi, ledger, { kind: "person", person: ann.person }, "viewer");

	await k.holding(ann, k.pi, ledger, async (ref, ctx) => {
		assert.equal(ref.recordSpend, undefined);
		assert.equal(ref.addAccount, undefined);
		assert.equal(ref.refreshFxRates, undefined);
		await until(ref.data!, (d) => d.baseCurrency === "USD", within("ledger baseCurrency", ctx));
	});
});
