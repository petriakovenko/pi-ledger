// Browser component test for `petriakovenko.ledger.ledger`: verifies Overview renders visibly at both desktop and narrow side-pane widths.
import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import { LedgerKind, LedgerView } from "../contract.ts";

it("renders Overview visibly at wide and narrow side-pane widths", async () => {
	const page = await componentPage({ as: "participant" });
	const ledger = await page.make(LedgerKind, { name: "Personal" });
	page.show(ledger, LedgerView);

	await page.screen.findByRole("heading", { name: "Overview" });

	const mainEl = document.querySelector("main");
	assert.ok(mainEl !== null, "main element should exist");

	// Wide check
	const wideRect = mainEl.getBoundingClientRect();
	assert.ok(wideRect.width > 300, `wide main width should be > 300, got ${wideRect.width}`);
	assert.ok(wideRect.height > 200, `wide main height should be > 200, got ${wideRect.height}`);

	// Narrow side-pane check (<= 820px triggers @container ledger-shell)
	const host = document.querySelector("[data-ledger-screen]")?.parentElement;
	assert.ok(host !== null && host !== undefined, "host wrapper should exist");
	host.style.maxWidth = "540px";
	host.style.height = "640px";
	await waitFor(() => {
		const narrowRect = mainEl.getBoundingClientRect();
		assert.ok(narrowRect.width > 400, `narrow main width should be > 400, got ${narrowRect.width}`);
		assert.ok(narrowRect.height > 200, `narrow main height should be > 200, got ${narrowRect.height}`);
	});

	const nw = document.querySelector("[data-ledger-networth]");
	assert.ok(nw !== null, "net worth KPI card should render");
	await waitFor(() => assert.match(nw.textContent ?? "", /\$0\.00/));
});

// The page's server runs in a process of its own and asks the real services, so this holds online and offline.
it("refreshes the rates from the Currencies screen", async () => {
	const page = await componentPage({ as: "participant" });
	const ledger = await page.make(LedgerKind, { name: "Personal" });
	page.show(ledger, LedgerView);

	(await page.screen.findAllByRole("button", { name: /Currencies/ }))[0].click();
	(await page.screen.findByRole("button", { name: "Refresh rates" })).click();

	await page.screen.findByText(/^Updated |^No new rate for /, {}, { timeout: 15_000 });
	await page.screen.findByRole("button", { name: "Refresh rates" });
});
