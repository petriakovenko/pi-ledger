// Current market rates for a ledger's currencies, from two free services that need no key: fiat from open.er-api.com
// (ExchangeRate-API), crypto from CoinGecko. Quotes are in USD; the ledger converts them to its own base currency.
import { applySetFxRate, parseRateToFraction } from "./accounting.ts";
import type { CurrencyRecord, LedgerData } from "./contract.ts";

const FIAT_URL = "https://open.er-api.com/v6/latest/USD";
const CRYPTO_URL = "https://api.coingecko.com/api/v3/simple/price";
const TIMEOUT_MS = 10_000;

/** CoinGecko ids by currency code. A crypto currency that is not here keeps its rate. */
const COINGECKO_IDS: Record<string, string> = {
	BTC: "bitcoin",
	ETH: "ethereum",
	SOL: "solana",
	TRX: "tron",
	GRAM: "the-open-network",
	TON: "the-open-network",
	BNB: "binancecoin",
	XRP: "ripple",
	ADA: "cardano",
	DOGE: "dogecoin",
	LTC: "litecoin",
};

/** Dollar stablecoins count as exactly 1 USD. */
const USD_STABLECOINS = new Set(["USDT", "USDC"]);

/** What one unit of a currency is worth in USD, as an exact fraction (`1/110.796832`), by currency code. */
export type UsdQuotes = ReadonlyMap<string, string>;

type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** A positive price as a plain decimal string, or undefined for anything else. */
function decimal(value: unknown): string | undefined {
	if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return undefined;
	const text = String(value);
	if (!text.includes("e")) return text;
	const fixed = value.toFixed(18);
	return Number(fixed) > 0 && !fixed.includes("e") ? fixed : undefined;
}

async function getJson(fetcher: Fetch, url: string, signal: AbortSignal): Promise<Record<string, unknown>> {
	const response = await fetcher(url, { signal });
	if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
	const body: unknown = await response.json();
	if (!isObject(body)) throw new Error(`${new URL(url).host} answered no object`);
	return body;
}

async function fiatQuotes(fetcher: Fetch, signal: AbortSignal): Promise<[string, string][]> {
	const { rates } = await getJson(fetcher, FIAT_URL, signal);
	if (!isObject(rates)) return [];
	return Object.entries(rates).flatMap(([code, perUsd]): [string, string][] => {
		const text = decimal(perUsd);
		return text === undefined ? [] : [[code, `1/${text}`]];
	});
}

async function cryptoQuotes(fetcher: Fetch, codes: string[], signal: AbortSignal): Promise<[string, string][]> {
	const ids = [...new Set(codes.map((code) => COINGECKO_IDS[code]))];
	if (ids.length === 0) return [];
	const prices = await getJson(fetcher, `${CRYPTO_URL}?ids=${ids.join(",")}&vs_currencies=usd&precision=full`, signal);
	return codes.flatMap((code): [string, string][] => {
		const price = prices[COINGECKO_IDS[code]];
		const text = isObject(price) ? decimal(price.usd) : undefined;
		return text === undefined ? [] : [[code, text]];
	});
}

/** Fetches USD quotes for `currencies`. A service that fails or times out leaves its currencies out. */
export async function fetchUsdQuotes(
	currencies: readonly CurrencyRecord[],
	signal?: AbortSignal,
	fetcher: Fetch = fetch,
): Promise<UsdQuotes> {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	const limit = signal ? AbortSignal.any([signal, timeout]) : timeout;
	const crypto = currencies.filter((c) => c.kind === "crypto").map((c) => c.code);
	const settled = await Promise.allSettled([
		fiatQuotes(fetcher, limit),
		cryptoQuotes(
			fetcher,
			crypto.filter((code) => Object.hasOwn(COINGECKO_IDS, code)),
			limit,
		),
	]);
	signal?.throwIfAborted();
	if (settled.every((s) => s.status === "rejected")) return new Map();

	const quotes = new Map<string, string>([["USD", "1"]]);
	// Fiat and crypto codes may collide, so a quote is taken only for a currency of its own kind.
	const fiat = new Set(currencies.filter((c) => c.kind === "fiat").map((c) => c.code));
	if (settled[0].status === "fulfilled") {
		for (const [code, quote] of settled[0].value) if (fiat.has(code)) quotes.set(code, quote);
	}
	if (settled[1].status === "fulfilled") {
		for (const [code, quote] of settled[1].value) quotes.set(code, quote);
	}
	for (const code of crypto) if (USD_STABLECOINS.has(code)) quotes.set(code, "1");
	return quotes;
}

/** Records `quotes` as the ledger's rates for `asOf`. Currencies without a quote keep their rate (`missing`). */
export function applyUsdQuotes(
	data: LedgerData,
	quotes: UsdQuotes,
	asOf?: string,
): { next: LedgerData; updated: string[]; missing: string[] } {
	const updated: string[] = [];
	const missing: string[] = [];
	const baseQuote = quotes.get(data.baseCurrency);
	const base = baseQuote === undefined ? undefined : parseRateToFraction(baseQuote);
	let next = data;
	for (const { code } of data.currencies) {
		if (code === data.baseCurrency) continue;
		const quote = quotes.get(code);
		if (quote === undefined || base === undefined) {
			missing.push(code);
			continue;
		}
		const usd = parseRateToFraction(quote);
		const rate = `${usd.num * base.den}/${usd.den * base.num}`;
		next = applySetFxRate(next, { code, rate, source: "auto", ...(asOf !== undefined ? { asOf } : {}) }).next;
		updated.push(code);
	}
	return { next, updated, missing };
}
