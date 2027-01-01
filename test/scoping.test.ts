// The ledger's agent tools reach only sessions that hold a ledger: nothing (no tools, no prompt line) without one, all
// of them with one, and a ledger in one place isn't given to a session in another.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { agentKind, agentTool, BACKGROUND_CONTEXT as context, toolOfAgent } from "@earendil-works/pi-roam/v1";
import { ids, kindServer } from "@earendil-works/pi-roam/v1/testing";
import type { SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { LedgerKind } from "../contract.ts";
import { ledgerPlugin } from "../plugin.ts";
import ledgerServer from "../server.ts";
import { ledgerPart } from "../worker.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** Building the tools only passes the session's workspace on; no call here reads it. */
const OBJECTS = { here: undefined as unknown as SessionObjects["here"] };

it("gives a session without a ledger nothing", () => {
	assert.deepEqual(ledgerPart([], OBJECTS), {});
});

it("gives a session with a ledger every tool, under names the harness installs", () => {
	const part = ledgerPart([{ granted: new Set(["read", "write"]) }], OBJECTS);
	const names = (part.tools ?? []).map((tool) => tool.name);
	assert.equal(new Set(names).size, 25);
	// The harness leaves out a tool whose name doesn't read back to its kind.
	for (const name of names) assert.equal(toolOfAgent(name)?.name, LedgerKind.name, name);
	assert.notEqual(part.description, undefined);
});

it("names the kind as agents must pass it", () => {
	const part = ledgerPart([{ granted: new Set(["read", "write"]) }], OBJECTS);
	const texts = [part.instructions ?? "", ...(part.tools ?? []).map((tool) => tool.description)].join("\n");
	assert.ok(texts.includes(`kind: "${agentKind(LedgerKind.name)}"`));
	assert.ok(!texts.includes(LedgerKind.name));
});

it("gives only the reading tools where the agent may only read", () => {
	const part = ledgerPart([{ granted: new Set(["read"]) }], OBJECTS);
	const names = (part.tools ?? []).map((tool) => tool.name);
	assert.equal(names.length, 9);
	assert.ok(names.includes(agentTool(LedgerKind.name, "balances")));
	assert.ok(!names.includes(agentTool(LedgerKind.name, "spend")));
});

it("gives a ledger to its own place's session, not to a session in another", async () => {
	const k = await kindServer({ name: ledgerPlugin.name, root: ROOT, server: ledgerServer }, LedgerKind, context);
	try {
		const [mine, other] = [ids.session("finance"), ids.session("other")];
		const finance = await k.workspace(mine);
		const elsewhere = await k.workspace(other);
		const ledger = await k.thingIn(finance, "Personal");
		assert.ok((await k.granted({ kind: "worker", session: mine }, finance, ledger)).includes("write"));
		const denied = (error: Error) => {
			assert.doesNotMatch(error.message, /failed to build/);
			return true;
		};
		await assert.rejects(k.granted({ kind: "worker", session: other }, elsewhere, ledger), denied);
		await assert.rejects(k.granted({ kind: "worker", session: other }, finance, ledger), denied);
	} finally {
		await k.close();
	}
});
